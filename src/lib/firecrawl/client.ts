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

export function isFirecrawlConfigured(): boolean {
  return Boolean(process.env.FIRECRAWL_API_KEY?.trim());
}

function getApiKey(): string {
  const key = process.env.FIRECRAWL_API_KEY?.trim();
  if (!key) {
    throw new Error(
      "FIRECRAWL_API_KEY is not configured. Add it to your environment variables to enable live web discovery."
    );
  }
  return key;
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

export async function searchWeb(
  query: string,
  options?: { limit?: number; timeoutMs?: number }
): Promise<FirecrawlSearchResult[]> {
  const apiKey = getApiKey();
  const limit = Math.min(Math.max(options?.limit ?? 5, 1), 15);
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    options?.timeoutMs ?? 25_000
  );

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

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      throw new Error(
        `Firecrawl search failed (HTTP ${response.status})${text ? `: ${text.slice(0, 200)}` : ""}`
      );
    }

    const payload: unknown = await response.json();
    return extractFirecrawlSearchResults(payload);
  } finally {
    clearTimeout(timeout);
  }
}

export async function scrapeUrl(
  url: string,
  options?: { timeoutMs?: number }
): Promise<FirecrawlScrapeResult> {
  const apiKey = getApiKey();
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    options?.timeoutMs ?? 30_000
  );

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

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      throw new Error(
        `Firecrawl scrape failed (HTTP ${response.status})${text ? `: ${text.slice(0, 200)}` : ""}`
      );
    }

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
      typeof payload.data?.markdown === "string" ? payload.data.markdown : "";

    return {
      url,
      title,
      description,
      markdown,
      metadata,
    };
  } finally {
    clearTimeout(timeout);
  }
}
