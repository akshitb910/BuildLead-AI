import { describe, expect, it } from "vitest";
import { buildDiscoveryQueries } from "./build-queries";
import {
  extractBudget,
  extractLocation,
  extractProjectType,
  extractStage,
  extractStakeholders,
  extractTimeline,
  isLikelyNonProjectSource,
  normalizeSourceUrl,
  parseProjectFromSource,
} from "./parse-project";

describe("project discovery parser", () => {
  it("filters out generic market-research reports and SEO listicles", () => {
    expect(
      isLikelyNonProjectSource({
        url: "https://www.mordorintelligence.com/industry-reports/india-residential-construction-market",
        title: "India Residential Construction Market Size & Share Analysis (2026 - 2031)",
        description: "Market size is estimated at USD 263.89 Billion.",
      })
    ).toBe(true);

    expect(
      isLikelyNonProjectSource({
        url: "https://blog.example.com/delhi-projects",
        title: "Upcoming Projects in Delhi NCR 2026: Living Database",
        description: "Top 10 upcoming real estate launches in Delhi NCR",
      })
    ).toBe(true);

    expect(
      parseProjectFromSource({
        url: "https://www.mordorintelligence.com/industry-reports/india-construction",
        title: "India Construction Market Size (2026",
        description: "Market share analysis and forecast 2026-2031",
      })
    ).toBeNull();
  });

  it("normalizes source URLs and strips hash & tracking params", () => {
    expect(
      normalizeSourceUrl(
        "https://news.example.com/project-1?utm_source=google&id=42#section"
      )
    ).toBe("https://news.example.com/project-1?id=42");
    expect(normalizeSourceUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeSourceUrl("not-a-url")).toBeNull();
  });

  it("extracts structured budget, timeline, location, type, stage, and stakeholders", () => {
    const article = `
      Prestige Developers Group announces ₹650 crore luxury hotel and commercial
      interiors project in Bangalore. Expected completion by Q4 2028.
      Construction begins next quarter with L&T Engineering EPC appointed as contractor.
    `;

    expect(extractBudget(article)).toMatch(/₹650 crore/i);
    expect(extractTimeline(article)).toMatch(/Q4 2028/i);
    expect(extractLocation(article)).toBe("Bengaluru");
    expect(extractProjectType(article)).toBe("Hospitality / Hotel");
    expect(extractStage(article)).toBe("Under Construction");

    const stakeholders = extractStakeholders(article);
    expect(stakeholders.length).toBeGreaterThan(0);
  });

  it("parses a full scraped source into a structured ParsedProject with confidence", () => {
    const parsed = parseProjectFromSource({
      url: "https://capex.example.com/taj-bengaluru-hotel",
      title: "Taj Group Plans Rs 450 Crore Luxury Hotel in Bengaluru | Capex News",
      description: "A 280-room hotel in Bengaluru scheduled for completion by 2028.",
      markdown:
        "## Project Overview\nTaj Hotels plans a Rs 450 Crore luxury hospitality development in Bengaluru with tender bids invited in Q2 2027. Flooring and interior packages open soon.",
    });

    expect(parsed).not.toBeNull();
    expect(parsed!.name).toBe(
      "Taj Group Plans Rs 450 Crore Luxury Hotel in Bengaluru"
    );
    expect(parsed!.location).toBe("Bengaluru");
    expect(parsed!.projectType).toBe("Hospitality / Hotel");
    expect(parsed!.stage).toBe("Tendering");
    expect(parsed!.estimatedBudget).toMatch(/450 Crore/i);
    expect(parsed!.confidenceScore).toBeGreaterThanOrEqual(75);
    expect(parsed!.inferredMaterials).toContain("Flooring & Porcelain Tiles");
  });
});

describe("buildDiscoveryQueries", () => {
  it("uses business location, customerSegments, and target rules to generate focused queries", () => {
    const queries = buildDiscoveryQueries(
      { name: "Elgres", industry: "Building Materials", location: "Bengaluru" },
      [
        {
          name: "Porcelain Tiles",
          category: "Flooring",
          applications: ["Commercial Interiors"],
          customerSegments: ["Hotels", "Hospitals"],
        },
      ],
      {
        locations: ["Bengaluru", "Mumbai"],
        projectTypes: ["Hospitality"],
        keywords: ["Flooring"],
      }
    );

    expect(queries.length).toBeGreaterThanOrEqual(2);
    expect(queries.length).toBeLessThanOrEqual(3);
    expect(queries[0]).toContain("Bengaluru");
    expect(queries[0]).toContain("-site:mordorintelligence.com");
    expect(queries.some((q) => q.includes("Hotels"))).toBe(true);
  });

  it("honors an explicit custom query directly", () => {
    const queries = buildDiscoveryQueries(
      { name: "Elgres", industry: "Materials", location: "Mumbai" },
      [],
      { locations: [], projectTypes: [], keywords: [] },
      "new 5-star hotel projects Goa 2027"
    );

    expect(queries).toEqual(["new 5-star hotel projects Goa 2027"]);
  });

  it("incorporates Client ICP companyTypes into generated queries", () => {
    const queries = buildDiscoveryQueries(
      { name: "Apex Systems", industry: "HVAC", location: "Hyderabad" },
      [],
      {
        locations: ["Hyderabad"],
        companyTypes: ["Hospital Chains", "EPC Contractors"],
        projectTypes: ["Hospitals"],
        keywords: ["Chillers"],
      }
    );

    expect(queries.some((q) => q.includes("Hospital Chains"))).toBe(true);
    expect(queries[0]).toContain("Hyderabad");
  });
});
