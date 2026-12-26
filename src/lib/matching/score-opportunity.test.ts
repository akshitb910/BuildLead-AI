import { describe, expect, it } from "vitest";
import {
  containsTerm,
  scoreOpportunity,
  type MatchingProduct,
  type MatchingProject,
  type MatchingRules,
} from "./score-opportunity";

describe("containsTerm", () => {
  it("matches exact words case-insensitively on word boundaries", () => {
    expect(containsTerm("Luxury Hotel in Bengaluru", "hotel")).toBe(true);
    expect(containsTerm("Porcelain Tiles for Commercial Interiors", "tiles")).toBe(true);
    expect(containsTerm("Residential building", "tile")).toBe(false);
  });

  it("matches singular and plural variants", () => {
    expect(containsTerm("New 250-key hotel development", "Hotels")).toBe(true);
    expect(containsTerm("Multi-specialty hospital tower", "Hospitals")).toBe(true);
    expect(containsTerm("Real estate developer announces township", "Real Estate Developers")).toBe(true);
  });
});

describe("scoreOpportunity", () => {
  const porcelainTiles: MatchingProduct = {
    name: "Porcelain Tiles",
    category: "Building Materials",
    description:
      "Premium porcelain tiles for commercial and residential construction projects.",
    applications: ["Flooring", "Commercial Interiors", "Residential Flooring"],
    customerSegments: ["Hotels", "Builders", "Hospitals", "Real Estate Developers"],
  };

  const baseRules: MatchingRules = {
    locations: ["Bengaluru", "Mumbai"],
    projectTypes: ["Hospitality", "Commercial"],
    keywords: ["luxury", "flooring", "interiors"],
  };

  it("produces 100% score when all dimensions match", () => {
    const project: MatchingProject = {
      name: "Prestige Luxury Hotel & Convention Center",
      description:
        "A 300-key luxury hotel with high-end commercial interiors and premium flooring.",
      location: "Bengaluru, Karnataka",
      projectType: "Hospitality / Hotel",
      stage: "Under Construction",
    };

    const result = scoreOpportunity(project, [porcelainTiles], baseRules);

    expect(result.score).toBe(100);
    expect(result.matchedPoints).toBe(100);
    expect(result.availablePoints).toBe(100);
    expect(result.algorithm).toBe("RULE_BASED_V2");
    expect(result.matchedCustomerSegments).toContain("Hotels");
    expect(result.reasons).toContain("Customer segment match: Hotels");
    expect(result.reasons).toContain("Location matches target: Bengaluru");
    expect(result.reasons).toContain("Project type matches target: Hospitality");
    expect(result.matchedProducts.length).toBe(1);
    expect(result.matchedProducts[0].productName).toBe("Porcelain Tiles");
  });

  it("matches configured customer segments independently of applications", () => {
    const segmentOnlyProduct: MatchingProduct = {
      name: "Acoustic Wall Panels",
      category: "Interior Systems",
      applications: ["Soundproofing"],
      customerSegments: ["Hotels", "Hospitals"],
    };

    const project: MatchingProject = {
      name: "Grand Riverside Hotel Expansion",
      description: "New 180-room hotel wing announced in Pune.",
      location: "Pune",
      projectType: "Hospitality",
    };

    const result = scoreOpportunity(
      project,
      [segmentOnlyProduct],
      { locations: [], projectTypes: [], keywords: [] }
    );

    expect(result.matchedCustomerSegments).toEqual(["Hotels"]);
    expect(result.reasons).toContain("Customer segment match: Hotels");
    expect(result.matchedPoints).toBe(15);
    expect(result.availablePoints).toBe(40); // 25 product + 15 customer segment
    expect(result.score).toBe(38);
  });

  it("does not award customer segment points when customerSegments are empty", () => {
    const noSegmentProduct: MatchingProduct = {
      name: "Porcelain Tiles",
      category: "Flooring",
      applications: ["Flooring"],
      customerSegments: [],
    };

    const project: MatchingProject = {
      name: "Grand Hotel",
      description: "Hotel development in Mumbai",
      location: "Mumbai",
      projectType: "Hospitality",
    };

    const result = scoreOpportunity(
      project,
      [noSegmentProduct],
      { locations: ["Mumbai"], projectTypes: [], keywords: [] }
    );

    expect(result.matchedCustomerSegments).toEqual([]);
    expect(result.unknowns).toContain("No product customer segments configured.");
  });

  it("matches product applications separately from customer segments", () => {
    const project: MatchingProject = {
      name: "Apex Tech Park Tower B",
      description: "Grade-A workspace requiring commercial interiors and flooring.",
      location: "Hyderabad",
      projectType: "Commercial",
    };

    const result = scoreOpportunity(
      project,
      [porcelainTiles],
      { locations: [], projectTypes: [], keywords: [] }
    );

    expect(result.matchedProducts[0].matchedVia).toContain("Application: Flooring");
    expect(result.matchedProducts[0].matchedVia).toContain(
      "Application: Commercial Interiors"
    );
    expect(result.matchedCustomerSegments).toEqual([]);
  });

  it("returns null score with unknowns when no rules or products are configured", () => {
    const project: MatchingProject = {
      name: "Mystery Project",
      description: null,
      location: null,
      projectType: null,
    };

    const result = scoreOpportunity(
      project,
      [],
      { locations: [], projectTypes: [], keywords: [] }
    );

    expect(result.score).toBeNull();
    expect(result.availablePoints).toBe(0);
    expect(result.unknowns.length).toBeGreaterThanOrEqual(4);
  });

  it("scores 0 when evaluable criteria are present but none match", () => {
    const project: MatchingProject = {
      name: "Solar Wind Farm",
      description: "Renewable energy generation plant.",
      location: "Jaisalmer",
      projectType: "Energy",
      stage: "Completed",
    };

    const result = scoreOpportunity(project, [porcelainTiles], baseRules);

    expect(result.score).toBe(0);
    expect(result.matchedPoints).toBe(0);
    expect(result.availablePoints).toBe(100);
    expect(result.reasons).toEqual([]);
  });

  it("rewards active procurement stages (Planning, Tendering, Under Construction) over Completed", () => {
    const baseProject: MatchingProject = {
      name: "Metro Hospital Wing",
      description: "New hospital wing.",
      location: null,
      projectType: null,
    };

    const tendering = scoreOpportunity(
      { ...baseProject, stage: "Tendering" },
      [porcelainTiles],
      { locations: [], projectTypes: [], keywords: [] }
    );

    const completed = scoreOpportunity(
      { ...baseProject, stage: "Completed" },
      [porcelainTiles],
      { locations: [], projectTypes: [], keywords: [] }
    );

    expect(tendering.matchedPoints).toBeGreaterThan(completed.matchedPoints);
    expect(tendering.reasons).toContain("Active procurement stage: Tendering");
  });

  it("attributes matches across multiple configured products", () => {
    const hvacProduct: MatchingProduct = {
      name: "Chiller HVAC Units",
      category: "MEP",
      applications: ["Cooling", "Ventilation"],
      customerSegments: ["Hospitals"],
    };

    const project: MatchingProject = {
      name: "City Multi-Specialty Hospital",
      description:
        "Modern hospital tower needing hospital-grade flooring and centralized cooling systems.",
      location: "Bengaluru",
      projectType: "Healthcare",
    };

    const result = scoreOpportunity(
      project,
      [porcelainTiles, hvacProduct],
      { locations: ["Bengaluru"], projectTypes: ["Healthcare"], keywords: [] }
    );

    expect(result.matchedProducts.map((p) => p.productName)).toEqual([
      "Porcelain Tiles",
      "Chiller HVAC Units",
    ]);
    expect(result.matchedCustomerSegments).toEqual(["Hospitals"]);
  });

  it("matches product description signals when product name/applications are indirect", () => {
    const specialtyProduct: MatchingProduct = {
      name: "UltraGrip X900",
      category: "Specialty",
      description: "Waterproof epoxy adhesive grout for swimming pools and wetrooms",
      applications: ["Industrial Bonding"],
      customerSegments: [],
    };

    const project: MatchingProject = {
      name: "Resort Spa Renovation",
      description:
        "Upgrading waterproof swimming pools with epoxy grout finishes.",
      location: null,
      projectType: null,
    };

    const result = scoreOpportunity(
      project,
      [specialtyProduct],
      { locations: [], projectTypes: [], keywords: [] }
    );

    expect(result.matchedProducts.length).toBe(1);
    expect(result.matchedProducts[0].matchedVia[0]).toContain(
      "Description signals:"
    );
  });

  it("handles sparse projects gracefully by reporting missing location/type unknowns", () => {
    const project: MatchingProject = {
      name: "Upcoming Commercial Complex",
      description: null,
      location: null,
      projectType: null,
    };

    const result = scoreOpportunity(project, [porcelainTiles], baseRules);

    expect(result.unknowns).toContain("Project location is unknown.");
    expect(result.unknowns).toContain("Project type is unknown.");
  });
});
