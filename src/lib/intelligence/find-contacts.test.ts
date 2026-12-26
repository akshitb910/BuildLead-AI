import { describe, expect, it } from "vitest";
import { extractPublishedContactsFromText } from "./find-contacts";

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
