import { describe, expect, it } from "vitest";
import {
  buildCleanGreeting,
  cleanProjectTitleForEmail,
  convertPlainEmailToCleanHtml,
  isGenericContactName,
  verifyAndPolishEmailContent,
} from "./email-quality";

describe("email quality verifier and sanitizer", () => {
  it("avoids robotic greetings for desk/department names and uses first name for real people", () => {
    expect(isGenericContactName("Procurement Desk")).toBe(true);
    expect(isGenericContactName("Corporate Contact Desk")).toBe(true);
    expect(isGenericContactName("Rajesh Sharma")).toBe(false);

    expect(buildCleanGreeting("Procurement Desk", "Prestige Group")).toBe(
      "Hello Prestige Group Team,"
    );
    expect(buildCleanGreeting("Mr. Rajesh Sharma", "Prestige Group")).toBe(
      "Hi Rajesh,"
    );
  });

  it("cleans scraped news titles and detects direct brand inquiries", () => {
    expect(
      cleanProjectTitleForEmail("Taj Hotels — Procurement & Purchase")
    ).toEqual({
      label: "Taj Hotels",
      isDirectBrandInquiry: true,
    });

    expect(
      cleanProjectTitleForEmail(
        "DLF launches luxury residences in Gurugram | Economic Times"
      )
    ).toEqual({
      label: "DLF launches luxury residences in Gurugram",
      isDirectBrandInquiry: false,
    });
  });

  it("strips markdown, placeholders, clichés, bad greetings, and leaked prompt notes", () => {
    const polished = verifyAndPolishEmailContent({
      subject: 'Subject: "**Porcelain Tiles** for Prestige"\n',
      body: [
        "Subject: Duplicate Subject",
        "",
        "Hi Procurement,",
        "",
        "I hope this email finds you well. We supply **porcelain slabs** for commercial projects.",
        "Address Rajesh Sharma (VP Procurement) at Prestige Group specifically regarding Procurement.",
        "",
        "Best regards,",
        "[Your Name]",
        "[Your Company]",
      ].join("\n"),
      senderName: "Akshit Bansal",
      businessName: "Elgres",
      organizationName: "Prestige Group",
    });

    expect(polished.subject).toBe("Porcelain Tiles for Prestige");
    expect(polished.body).toContain("Hello Prestige Group Team,");
    expect(polished.body).not.toContain("**");
    expect(polished.body).not.toContain("I hope this email finds you well");
    expect(polished.body).not.toContain("Address Rajesh Sharma");
    expect(polished.body).not.toContain("[Your Name]");
    expect(polished.body).toContain("Akshit Bansal");
    expect(polished.body).toContain("Elgres");
  });

  it("converts plain text to clean 1-to-1 HTML with safe escaping and clickable URLs", () => {
    const html = convertPlainEmailToCleanHtml(
      "Hi Rajesh,\n\nVisit https://elgres.com for specs.\n\nBest,\nAkshit"
    );
    expect(html).toContain("<p");
    expect(html).toContain('href="https://elgres.com"');
    expect(html).toContain("Best,<br/>Akshit");
  });
});
