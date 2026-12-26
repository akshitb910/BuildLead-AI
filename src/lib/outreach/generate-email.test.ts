import { describe, expect, it } from "vitest";
import {
  composeFallbackOutreachEmail,
  type EmailDraftContext,
} from "./generate-email";

describe("composeFallbackOutreachEmail", () => {
  const baseCtx: EmailDraftContext = {
    businessName: "Elgres Surfaces",
    businessIndustry: "Building Materials",
    businessLocation: "Bengaluru",
    businessWebsite: "https://elgres.example.com",
    senderName: "Akshit Bansal",
    projectName: "Grand Meridian Hotel",
    projectLocation: "Bengaluru",
    projectType: "Hospitality / Hotel",
    projectStage: "Tendering",
    estimatedBudget: "₹450 Cr",
    timeline: "Q4 2028",
    matchReasons: ["Customer segment match: Hotels"],
    products: [
      {
        name: "Porcelain Tiles",
        category: "Building Materials",
        applications: ["Flooring", "Commercial Interiors"],
        customerSegments: ["Hotels", "Real Estate Developers"],
      },
    ],
    recipientName: "Rohan Sharma",
    recipientRole: "Head of Procurement",
    organizationName: "Meridian Hospitality Group",
    tone: "consultative",
  };

  it("personalizes greeting, project, product applications, and customer segments", () => {
    const email = composeFallbackOutreachEmail(baseCtx);

    expect(email.subject).toContain("Grand Meridian Hotel");
    expect(email.subject).toContain("Porcelain Tiles");
    expect(email.body).toContain("Hi Rohan,");
    expect(email.body).toContain("Flooring, Commercial Interiors");
    expect(email.body).toContain("Hotels, Real Estate Developers");
    expect(email.body).toContain("https://elgres.example.com");
    expect(email.modelUsed).toBe("TEMPLATE_COMPOSER_V1");
  });

  it("adapts subject and body for direct tone and includes custom notes", () => {
    const email = composeFallbackOutreachEmail({
      ...baseCtx,
      recipientName: null,
      tone: "direct",
      customNotes: "We offer 7-day sample box dispatch across South India.",
    });

    expect(email.subject).toContain("Porcelain Tiles supply for Grand Meridian Hotel");
    expect(email.body).toContain("Hello Meridian Hospitality Group Team,");
    expect(email.body).toContain(
      "We offer 7-day sample box dispatch across South India."
    );
  });
});
