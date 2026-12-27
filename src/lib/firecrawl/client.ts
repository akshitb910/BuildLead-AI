const FIRECRAWL_BASE_URL =
  process.env.FIRECRAWL_BASE_URL || "https://api.firecrawl.dev/v2";

export type FirecrawlSearchResult = {
  url: string;
  title: string;
  description: string;
  markdown?: string;
};

export type FirecrawlScrapeResult = {
  url: string;
  title: string;
  description: string;
  markdown: string;
  metadata: Record<string, unknown>;
};

type RawSearchItem = {
  url?: unknown;
  title?: unknown;
  description?: unknown;
  markdown?: unknown;
};

// When Firecrawl returns HTTP 402 (credits exhausted), pause Firecrawl calls
// for 15 minutes and seamlessly route through free search + direct page fetch.
let firecrawlCreditsExhaustedUntil = 0;

export function isFirecrawlConfigured(): boolean {
  // Always true because we have a built-in free web search + direct fetch fallback
  // whenever Firecrawl credits are exhausted or FIRECRAWL_API_KEY is unset.
  return true;
}

export function hasFirecrawlApiKey(): boolean {
  return Boolean(process.env.FIRECRAWL_API_KEY?.trim());
}

function shouldTryFirecrawl(): boolean {
  return (
    hasFirecrawlApiKey() && Date.now() > firecrawlCreditsExhaustedUntil
  );
}

/**
 * Normalizes Firecrawl search responses across both v2 (`data.web` / `data.news`)
 * and v1 (`data` array) payloads.
 */
export function extractFirecrawlSearchResults(
  payload: unknown
): FirecrawlSearchResult[] {
  if (!payload || typeof payload !== "object") {
    return [];
  }

  const data = (payload as { data?: unknown }).data;
  const rawItems: RawSearchItem[] = [];

  if (Array.isArray(data)) {
    rawItems.push(...(data as RawSearchItem[]));
  } else if (data && typeof data === "object") {
    const obj = data as { web?: unknown; news?: unknown };
    if (Array.isArray(obj.web)) {
      rawItems.push(...(obj.web as RawSearchItem[]));
    }
    if (Array.isArray(obj.news)) {
      rawItems.push(...(obj.news as RawSearchItem[]));
    }
  }

  const seen = new Set<string>();
  const results: FirecrawlSearchResult[] = [];

  for (const item of rawItems) {
    if (!item || typeof item !== "object") continue;
    if (typeof item.url !== "string" || !item.url.startsWith("http")) continue;
    if (seen.has(item.url)) continue;
    seen.add(item.url);

    results.push({
      url: item.url,
      title: typeof item.title === "string" ? item.title.trim() : "",
      description:
        typeof item.description === "string" ? item.description.trim() : "",
      markdown: typeof item.markdown === "string" ? item.markdown : undefined,
    });
  }

  return results;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, " ")
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/\s+/g, " ")
    .trim();
}

export function stripHtmlToText(html: string): {
  title: string;
  description: string;
  text: string;
} {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? decodeHtmlEntities(titleMatch[1]) : "";

  const descMatch =
    html.match(
      /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i
    ) ||
    html.match(
      /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i
    );
  const description = descMatch ? decodeHtmlEntities(descMatch[1]) : "";

  const cleaned = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
    .replace(/<\/(p|div|li|tr|h[1-6]|br|section|article)>/gi, "\n")
    .replace(/<[^>]+>/g, " ");

  const text = decodeHtmlEntities(cleaned).slice(0, 25_000);
  return { title, description, text };
}

/**
 * Parses DuckDuckGo HTML search results (0-credit free fallback).
 */
export function parseDuckDuckGoHtml(
  html: string,
  limit = 6
): FirecrawlSearchResult[] {
  const results: FirecrawlSearchResult[] = [];
  const seen = new Set<string>();

  const linkRegex =
    /<a[^>]+class=["'][^"']*result__a[^"']*["'][^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  const snippetRegex =
    /<(?:a|div)[^>]+class=["'][^"']*result__snippet[^"']*["'][^>]*>([\s\S]*?)<\/(?:a|div)>/gi;

  const snippets: string[] = [];
  let snipMatch: RegExpExecArray | null;
  while ((snipMatch = snippetRegex.exec(html)) !== null) {
    snippets.push(decodeHtmlEntities(snipMatch[1].replace(/<[^>]+>/g, " ")));
  }

  let match: RegExpExecArray | null;
  let idx = 0;
  while ((match = linkRegex.exec(html)) !== null && results.length < limit) {
    let rawHref = decodeHtmlEntities(match[1]);
    // DuckDuckGo wraps URLs in //duckduckgo.com/l/?uddg=<encoded>
    const uddgMatch = rawHref.match(/[?&]uddg=([^&]+)/i);
    if (uddgMatch) {
      try {
        rawHref = decodeURIComponent(uddgMatch[1]);
      } catch {
        // keep rawHref
      }
    }
    if (rawHref.startsWith("//")) rawHref = `https:${rawHref}`;

    const title = decodeHtmlEntities(match[2].replace(/<[^>]+>/g, " "));
    const description = snippets[idx] || "";
    idx += 1;

    if (!/^https?:\/\//i.test(rawHref) || seen.has(rawHref)) continue;
    seen.add(rawHref);

    results.push({
      url: rawHref,
      title,
      description,
      markdown: description,
    });
  }

  return results;
}

/**
 * Free fallback #1: DuckDuckGo HTML web search (no API key or credits needed).
 */
async function searchViaDuckDuckGo(
  query: string,
  limit: number,
  timeoutMs: number
): Promise<FirecrawlSearchResult[]> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), Math.min(timeoutMs, 12_000));
  try {
    const res = await fetch(
      `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`,
      {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
          Accept: "text/html",
        },
        signal: controller.signal,
      }
    );
    if (!res.ok) return [];
    const html = await res.text();
    return parseDuckDuckGoHtml(html, limit);
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Free fallback #2: Gemini 2.0 Flash with Google Search Grounding (uses existing
 * GEMINI_API_KEY, zero Firecrawl credits).
 */
async function searchViaGeminiGrounding(
  query: string,
  limit: number,
  timeoutMs: number
): Promise<FirecrawlSearchResult[]> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return [];

  const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.0-flash";
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), Math.min(timeoutMs, 15_000));

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: `Search the web for: ${query}\nSummarize the top ${limit} factual findings including exact company names, project names, decision-maker names/titles, and any published public contact emails or websites.`,
                },
              ],
            },
          ],
          tools: [{ google_search: {} }],
        }),
        signal: controller.signal,
      }
    );
    if (!res.ok) return [];

    const data = (await res.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
        groundingMetadata?: {
          groundingChunks?: Array<{
            web?: { uri?: string; title?: string };
          }>;
        };
      }>;
    };

    const candidate = data.candidates?.[0];
    const summaryText =
      candidate?.content?.parts
        ?.map((p) => p.text || "")
        .join("\n")
        .trim() || "";
    const chunks = candidate?.groundingMetadata?.groundingChunks ?? [];

    const out: FirecrawlSearchResult[] = [];
    const seen = new Set<string>();
    for (const chunk of chunks) {
      const uri = chunk.web?.uri?.trim();
      const title = chunk.web?.title?.trim() || "";
      if (!uri || !/^https?:\/\//i.test(uri) || seen.has(uri)) continue;
      seen.add(uri);
      out.push({
        url: uri,
        title,
        description: summaryText.slice(0, 600),
        markdown: summaryText,
      });
      if (out.length >= limit) break;
    }

    return out;
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

function isSafePublicUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host.endsWith(".local") ||
      host.endsWith(".internal") ||
      /^(127\.|10\.|192\.168\.|169\.254\.|0\.|172\.(1[6-9]|2\d|3[01])\.)/.test(
        host
      )
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Free fallback for `scrapeUrl`: direct HTTP fetch + clean HTML-to-text extraction.
 */
async function scrapeViaDirectFetch(
  url: string,
  timeoutMs: number
): Promise<FirecrawlScrapeResult> {
  if (!isSafePublicUrl(url)) {
    throw new Error("Blocked non-public URL");
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), Math.min(timeoutMs, 12_000));
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; BuildLeadAI/1.0; +https://buildlead.akshitb.com)",
        Accept: "text/html,application/xhtml+xml,text/plain",
      },
      redirect: "follow",
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Direct fetch failed (HTTP ${res.status})`);
    }
    const html = await res.text();
    const { title, description, text } = stripHtmlToText(html);
    return {
      url,
      title,
      description,
      markdown: text,
      metadata: { title, description, provider: "direct_fetch" },
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function searchWeb(
  query: string,
  options?: { limit?: number; timeoutMs?: number }
): Promise<FirecrawlSearchResult[]> {
  const limit = Math.min(Math.max(options?.limit ?? 5, 1), 15);
  const timeoutMs = options?.timeoutMs ?? 25_000;

  // 1. Try Firecrawl first if key is present and credits aren't exhausted
  if (shouldTryFirecrawl()) {
    const apiKey = process.env.FIRECRAWL_API_KEY!.trim();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(`${FIRECRAWL_BASE_URL}/search`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          query,
          limit,
          scrapeOptions: {
            formats: ["markdown"],
            onlyMainContent: true,
          },
        }),
        signal: controller.signal,
      });

      if (response.ok) {
        const payload: unknown = await response.json();
        return extractFirecrawlSearchResults(payload);
      }

      if (response.status === 402 || response.status === 429) {
        firecrawlCreditsExhaustedUntil = Date.now() + 15 * 60_000;
        console.warn(
          `Firecrawl credits exhausted (HTTP ${response.status}) — switching to free web search fallback.`
        );
      }
    } catch {
      // Fall through to free web search fallback
    } finally {
      clearTimeout(timeout);
    }
  }

  // 2. Free Fallback A: DuckDuckGo live HTML search
  const ddgResults = await searchViaDuckDuckGo(query, limit, timeoutMs);
  if (ddgResults.length > 0) {
    return ddgResults;
  }

  // 3. Free Fallback B: Gemini Google Search Grounding (uses existing GEMINI_API_KEY)
  return searchViaGeminiGrounding(query, limit, timeoutMs);
}

export async function scrapeUrl(
  url: string,
  options?: { timeoutMs?: number }
): Promise<FirecrawlScrapeResult> {
  const timeoutMs = options?.timeoutMs ?? 30_000;

  // 1. Try Firecrawl first if key is present and credits aren't exhausted
  if (shouldTryFirecrawl()) {
    const apiKey = process.env.FIRECRAWL_API_KEY!.trim();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(`${FIRECRAWL_BASE_URL}/scrape`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          url,
          formats: ["markdown"],
          onlyMainContent: true,
        }),
        signal: controller.signal,
      });

      if (response.ok) {
        const payload = (await response.json()) as {
          success?: boolean;
          data?: {
            markdown?: string;
            metadata?: Record<string, unknown>;
          };
        };

        const metadata = payload.data?.metadata ?? {};
        const title =
          typeof metadata.title === "string" ? metadata.title.trim() : "";
        const description =
          typeof metadata.description === "string"
            ? metadata.description.trim()
            : "";
        const markdown =
          typeof payload.data?.markdown === "string"
            ? payload.data.markdown
            : "";

        return {
          url,
          title,
          description,
          markdown,
          metadata,
        };
      }

      if (response.status === 402 || response.status === 429) {
        firecrawlCreditsExhaustedUntil = Date.now() + 15 * 60_000;
        console.warn(
          `Firecrawl credits exhausted (HTTP ${response.status}) — switching to free direct page fetch.`
        );
      }
    } catch {
      // Fall through to direct HTTP fetch
    } finally {
      clearTimeout(timeout);
    }
  }

  // 2. Free Fallback: Direct HTTP fetch + HTML-to-text extraction
  return scrapeViaDirectFetch(url, timeoutMs);
}
