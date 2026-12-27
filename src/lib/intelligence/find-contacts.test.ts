import { describe, expect, it } from "vitest";
import { pickBestRecipient } from "../autopilot/run-autopilot";
import {
  expandResponsibilitySynonyms,
  extractCleanCompanyName,
  extractLinkedInPersonFromResult,
  extractPublishedContactsFromText,
  filterTrustedEmails,
  hostMatchesBrand,
  pickOfficialWebsiteResult,
} from "./find-contacts";

describe("expandResponsibilitySynonyms", () => {
  it("expands procurement keywords into up to 4 deduplicated corporate title synonyms", () => {
    const roles = expandResponsibilitySynonyms("Vendor Procurement", [
      "Purchase Manager",
    ]);
    expect(roles[0]).toBe("Vendor Procurement");
    expect(roles.length).toBeLessThanOrEqual(4);
    expect(roles).toContain("Procurement");
    expect(roles).toContain("Purchase");
  });

  it("expands technology and IT queries for SaaS / enterprise sales", () => {
    const roles = expandResponsibilitySynonyms("Cloud IT Infrastructure");
    expect(roles).toContain("CTO");
    expect(roles).toContain("Technology");
  });
});

describe("extractPublishedContactsFromText", () => {
  it("extracts and prioritizes published procurement/project emails, phone, and LinkedIn", () => {
    const markdown = `
      Contact Horizon Hospitality Developers:
      General inquiries: info@horizonhotels.in
      Vendor & Procurement: procurement@horizonhotels.in
      Automated mailer: noreply@horizonhotels.in
      Phone: +91 80 4567 8901
      LinkedIn: https://www.linkedin.com/company/horizon-hospitality
    `;

    const contacts = extractPublishedContactsFromText({
      text: markdown,
      sourceUrl: "https://horizonhotels.in/contact",
      organizationName: "Horizon Hospitality Developers",
    });

    expect(contacts).toHaveLength(2);
    expect(contacts[0].email).toBe("procurement@horizonhotels.in");
    expect(contacts[0].role).toContain("Procurement");
    expect(contacts[0].phone).toContain("4567");
    expect(contacts[0].linkedinUrl).toBe(
      "https://www.linkedin.com/company/horizon-hospitality"
    );
    expect(contacts[0].website).toBe("https://horizonhotels.in");
    expect(contacts[1].email).toBe("info@horizonhotels.in");
  });

  it("ignores sentry, example, and image-like email strings", () => {
    const text =
      "logo@2x.png test@example.com err@sentry.io no-reply@company.com";
    const contacts = extractPublishedContactsFromText({
      text,
      sourceUrl: "https://company.com",
      organizationName: "Company",
    });
    expect(contacts).toEqual([]);
  });
});

describe("extractLinkedInPersonFromResult", () => {
  it("parses named decision-makers, exact title, and LinkedIn profile URL", () => {
    const person = extractLinkedInPersonFromResult({
      url: "https://in.linkedin.com/in/rajesh-sharma-procurement?trk=public",
      title: "Rajesh Sharma - Head of Procurement - Prestige Group | LinkedIn",
      description:
        "Leading vendor empanelment and building materials sourcing across South India.",
      organizationName: "Prestige Group",
    });

    expect(person).not.toBeNull();
    expect(person!.fullName).toBe("Rajesh Sharma");
    expect(person!.role).toBe("Head of Procurement");
    expect(person!.linkedinUrl).toBe(
      "https://in.linkedin.com/in/rajesh-sharma-procurement"
    );
    expect(person!.organizationName).toBe("Prestige Group");
  });

  it("ignores non-profile LinkedIn URLs", () => {
    const result = extractLinkedInPersonFromResult({
      url: "https://www.linkedin.com/company/prestige-group",
      title: "Prestige Group | LinkedIn",
      organizationName: "Prestige Group",
    });
    expect(result).toBeNull();
  });
});

describe("Apollo waterfall brand matching & trusted email filtering", () => {
  it("matches official brand hostnames and rejects directories/news portals", () => {
    expect(hostMatchesBrand("https://www.prestigeconstructions.com/contact", "Prestige Group")).toBe(true);
    expect(hostMatchesBrand("https://www.indiamart.com/prestige-group", "Prestige Group")).toBe(false);
    expect(hostMatchesBrand("https://economictimes.indiatimes.com/prestige", "Prestige Group")).toBe(false);

    const picked = pickOfficialWebsiteResult(
      [
        { url: "https://www.indiamart.com/prestige-group" },
        { url: "https://www.prestigeconstructions.com/contact" },
      ],
      "Prestige Group"
    );
    expect(picked?.url).toBe("https://www.prestigeconstructions.com/contact");
  });

  it("drops off-brand journalist emails and prioritizes official domain addresses", () => {
    const trusted = filterTrustedEmails({
      emails: [
        "editor@economictimes.com",
        "info@prestigeconstructions.com",
        "rajesh.sharma@prestigeconstructions.com",
      ],
      officialDomain: "prestigeconstructions.com",
      brandName: "Prestige Group",
      personNames: ["Rajesh Sharma"],
      responsibilityHint: "Procurement",
    });

    expect(trusted).not.toContain("editor@economictimes.com");
    expect(trusted[0]).toBe("rajesh.sharma@prestigeconstructions.com");
    expect(trusted).toContain("info@prestigeconstructions.com");
  });

  it("extracts clean company names from news-headline project titles", () => {
    expect(
      extractCleanCompanyName({
        projectName: "Prestige Group launches 500-acre luxury township in Bengaluru",
      })
    ).toBe("Prestige Group");

    expect(
      extractCleanCompanyName({
        organizationName: "Oberoi Realty",
        projectName: "New Worli Commercial Tower",
      })
    ).toBe("Oberoi Realty");
  });

  it("prefers MX-verified direct emails over department inboxes and skips invalid MX domains", () => {
    expect(
      pickBestRecipient([
        {
          email: "dead@invalid-mx-domain.test",
          emailType: "VERIFIED_DIRECT",
          confidenceScore: 98,
          mxVerified: false,
        },
        {
          email: "procurement@brand.com",
          emailType: "VERIFIED_DEPARTMENT",
          confidenceScore: 85,
          mxVerified: true,
        },
        {
          email: "anita.rao@brand.com",
          emailType: "VERIFIED_DIRECT",
          confidenceScore: 92,
          mxVerified: true,
        },
      ])
    ).toBe("anita.rao@brand.com");
  });
});
