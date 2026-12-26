import { describe, expect, it } from "vitest";
import {
  getBusinessSummaryText,
  parseBusinessBlueprint,
  serializeBusinessBlueprint,
} from "./blueprint";

describe("business blueprint serialization", () => {
  it("round-trips full detailed blueprint fields and preserves clean UI summary text", () => {
    const serialized = serializeBusinessBlueprint({
      usp: "ISO 9001 Italian-finish architectural porcelain slabs",
      companyScale: "Established Manufacturer",
      industryBenchmarks: ["Kajaria Ceramics", "Saint-Gobain"],
      benchmarkTraits: ["Architect Preference", "Luxury Positioning"],
      certifications: ["ISO 9001", "GreenPro"],
      brandVoice: "executive",
      primaryGoal: "Win 15 luxury hotel projects worth Rs 50L+ in Bengaluru and Goa",
      dealSize: "Rs 50L - Rs 5 Cr",
      preferredStages: ["Tendering", "Under Construction"],
      salesOffer: "Free architectural sample kit and 15-minute BOQ review",
      customOutreachDemands: "Always highlight 14-day pan-India delivery and mock-up room support",
      exclusions: "Avoid small residential villas",
      autopilotEnabled: true,
      autopilotMode: "FULL_AUTOPILOT",
      autoSendAuthorized: true,
      autopilotFrequency: "DAILY",
      minAutopilotScore: 55,
      maxProjectsPerRun: 15,
      maxEmailsPerRun: 20,
    });

    const parsed = parseBusinessBlueprint(serialized);
    expect(parsed.industryBenchmarks).toEqual(["Kajaria Ceramics", "Saint-Gobain"]);
    expect(parsed.brandVoice).toBe("executive");
    expect(parsed.primaryGoal).toContain("15 luxury hotel projects");
    expect(parsed.customOutreachDemands).toContain("14-day pan-India delivery");
    expect(parsed.autoSendAuthorized).toBe(true);
    expect(parsed.maxProjectsPerRun).toBe(15);
    expect(parsed.maxEmailsPerRun).toBe(20);

    const summary = getBusinessSummaryText(serialized);
    expect(summary).toContain("ISO 9001 Italian-finish");
    expect(summary).not.toContain("BUILDLEAD_BLUEPRINT_V1");
    expect(summary).not.toContain("{");
  });

  it("gracefully parses legacy plain-text business descriptions", () => {
    const legacy = "Premium tiles manufacturer targeting hotels in Mumbai";
    const parsed = parseBusinessBlueprint(legacy);
    expect(parsed.usp).toBe(legacy);
    expect(parsed.autoSendAuthorized).toBe(false);
    expect(getBusinessSummaryText(legacy)).toBe(legacy);
  });
});
