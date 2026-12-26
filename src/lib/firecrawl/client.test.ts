import { describe, expect, it } from "vitest";
import { extractFirecrawlSearchResults } from "./client";

describe("extractFirecrawlSearchResults", () => {
  it("parses Firecrawl v2 data.web and data.news payloads and deduplicates URLs", () => {
    const payload = {
      success: true,
      data: {
        web: [
          {
            url: "https://example.com/hotel-project",
            title: " New Luxury Hotel ",
            description: " 250-key hotel in Bengaluru ",
            markdown: "# Hotel Project",
          },
        ],
        news: [
          {
            url: "https://example.com/hotel-project",
            title: "Duplicate",
            description: "Should be deduplicated",
          },
          {
            url: "https://example.com/hospital-project",
            title: "New Hospital Tower",
            description: "300-bed hospital in Mumbai",
          },
        ],
      },
    };

    const results = extractFirecrawlSearchResults(payload);
    expect(results).toHaveLength(2);
    expect(results[0]).toEqual({
      url: "https://example.com/hotel-project",
      title: "New Luxury Hotel",
      description: "250-key hotel in Bengaluru",
      markdown: "# Hotel Project",
    });
    expect(results[1].url).toBe("https://example.com/hospital-project");
  });

  it("supports Firecrawl v1 flat array data payloads", () => {
    const payload = {
      success: true,
      data: [
        {
          url: "https://example.com/mall",
          title: "City Mall Expansion",
          description: "Retail & commercial flooring tender",
        },
        {
          url: "invalid-url",
          title: "Ignored",
        },
      ],
    };

    const results = extractFirecrawlSearchResults(payload);
    expect(results).toHaveLength(1);
    expect(results[0].url).toBe("https://example.com/mall");
  });
});
