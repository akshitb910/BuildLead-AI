const FIRECRAWL_BASE_URL =
  process.env.FIRECRAWL_BASE_URL || "https://api.firecrawl.dev/v1";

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

    const payload = (await response.json()) as {
      success?: boolean;
      data?: Array<{
        url?: string;
        title?: string;
        description?: string;
        markdown?: string;
      }>;
    };

    if (!Array.isArray(payload.data)) {
      return [];
    }

    return payload.data
      .filter((item): item is { url: string; title?: string; description?: string; markdown?: string } =>
        typeof item?.url === "string" && item.url.startsWith("http")
      )
      .map((item) => ({
        url: item.url,
        title: (item.title || "").trim(),
        description: (item.description || "").trim(),
        markdown: typeof item.markdown === "string" ? item.markdown : undefined,
      }));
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
