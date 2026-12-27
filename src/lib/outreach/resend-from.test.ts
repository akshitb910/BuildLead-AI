import { describe, expect, it } from "vitest";
import {
  buildResendFromCandidates,
  formatResendFrom,
  parseEmailFromEnv,
  sanitizeResendDisplayName,
} from "./resend-from";

describe("Resend from-header sanitization and parsing", () => {
  it("cleans malformed EMAIL_FROM env values with quotes, escaped newlines, and missing brackets", () => {
    expect(
      parseEmailFromEnv('"BuildLead AI <hello@buildlead.akshitb.com>\\n"')
    ).toEqual({
      email: "hello@buildlead.akshitb.com",
      displayName: "BuildLead AI",
      bareDomain: "buildlead.akshitb.com",
    });

    expect(
      parseEmailFromEnv("BuildLead AI hello@akshitb.com\n")
    ).toEqual({
      email: "hello@akshitb.com",
      displayName: "BuildLead AI",
      bareDomain: "akshitb.com",
    });

    expect(parseEmailFromEnv("buildlead.akshitb.com")).toEqual({
      email: null,
      displayName: null,
      bareDomain: "buildlead.akshitb.com",
    });
  });

  it("strips punctuation/em-dashes/symbols from display names so Resend never returns HTTP 422", () => {
    expect(sanitizeResendDisplayName('Akshit — "Elgres, Pvt. Ltd."')).toBe(
      "Akshit Elgres Pvt Ltd"
    );
    expect(
      formatResendFrom("sales@elgres.com", "Akshit — Elgres (India)")
    ).toBe("Akshit Elgres India <sales@elgres.com>");
  });

  it("prioritizes verified official domain and falls back cleanly through verified domains", async () => {
    const candidates = await buildResendFromCandidates({
      preferredEmail: "sales@elgres.com",
      displayName: "Akshit Bansal",
      verifiedDomains: ["elgres.com", "akshitb.com"],
    });

    expect(candidates[0]).toBe("Akshit Bansal <sales@elgres.com>");
    expect(candidates).toContain("Akshit Bansal <noreply@akshitb.com>");
    expect(candidates[candidates.length - 1]).toBe(
      "Akshit Bansal <onboarding@resend.dev>"
    );
  });
});
