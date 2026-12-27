import { describe, expect, it } from "vitest";
import { buildDiscoveryQueries } from "./build-queries";

describe("worldwide rotating project discovery queries", () => {
  const business = {
    name: "Elgres",
    industry: "Porcelain Tiles & Building Materials",
    location: "India",
  };
  const products = [
    {
      name: "GVT Porcelain Slabs",
      category: "Tiles",
      applications: ["Hotels", "Airports"],
      customerSegments: ["Real Estate Developers", "Hospitality Chains"],
    },
  ];
  const rules = {
    locations: ["India"],
    projectTypes: ["Luxury Hotel", "Commercial Tower"],
    keywords: ["porcelain tiles", "flooring"],
    companyTypes: ["Developers", "Architects"],
  };

  it("rotates across worldwide regions and freshness angles across runs", () => {
    const run0 = buildDiscoveryQueries(business, products, rules, undefined, {
      maxQueries: 5,
      worldwideMode: true,
      rotationIndex: 0,
      currentYear: 2026,
    });
    const run1 = buildDiscoveryQueries(business, products, rules, undefined, {
      maxQueries: 5,
      worldwideMode: true,
      rotationIndex: 1,
      currentYear: 2026,
    });

    expect(run0).toHaveLength(5);
    expect(run1).toHaveLength(5);
    expect(run0.join(" ")).toContain("2026");
    expect(run0.join(" ")).not.toEqual(run1.join(" "));
    // Should include global regions beyond India
    expect(run1.join(" ")).toMatch(/Saudi Arabia|United States|United Kingdom|Dubai UAE|Europe/);
  });

  it("activates worldwide mode automatically when business location mentions Global", () => {
    const queries = buildDiscoveryQueries(
      { ...business, location: "Worldwide / Global Export" },
      products,
      { ...rules, locations: ["Global"] },
      undefined,
      { maxQueries: 4, rotationIndex: 2, currentYear: 2026 }
    );

    expect(queries.length).toBeGreaterThanOrEqual(3);
    expect(queries.join(" ")).toMatch(/United Kingdom|Europe|Singapore|Australia|Qatar/);
  });
});
