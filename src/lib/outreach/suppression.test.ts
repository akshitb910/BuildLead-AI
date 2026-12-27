import { describe, expect, it } from "vitest";
import {
  buildUnsubscribeUrl,
  createUnsubscribeToken,
  verifyUnsubscribeToken,
} from "./suppression";

describe("email unsubscribe token & suppression helpers", () => {
  it("generates and verifies HMAC-signed unsubscribe tokens safely", () => {
    const token = createUnsubscribeToken({
      businessId: 9,
      email: "Buyer@PrestigeGroup.com",
    });

    expect(token).toMatch(/^[a-f0-9]{64}$/);
    expect(
      verifyUnsubscribeToken({
        businessId: 9,
        email: "buyer@prestigegroup.com",
        token,
      })
    ).toBe(true);

    // Rejects tampered businessId, email, or token
    expect(
      verifyUnsubscribeToken({
        businessId: 10,
        email: "buyer@prestigegroup.com",
        token,
      })
    ).toBe(false);
    expect(
      verifyUnsubscribeToken({
        businessId: 9,
        email: "other@prestigegroup.com",
        token,
      })
    ).toBe(false);
    expect(
      verifyUnsubscribeToken({
        businessId: 9,
        email: "buyer@prestigegroup.com",
        token: "0".repeat(64),
      })
    ).toBe(false);
  });

  it("builds a properly encoded unsubscribe URL with business, email, and token", () => {
    const url = buildUnsubscribeUrl({
      businessId: 9,
      email: "procurement@example.org",
      baseUrl: "https://buildlead.akshitb.com",
    });

    const parsed = new URL(url);
    expect(parsed.origin).toBe("https://buildlead.akshitb.com");
    expect(parsed.pathname).toBe("/unsubscribe");
    expect(parsed.searchParams.get("b")).toBe("9");
    expect(parsed.searchParams.get("e")).toBe("procurement@example.org");
    expect(
      verifyUnsubscribeToken({
        businessId: 9,
        email: parsed.searchParams.get("e") || "",
        token: parsed.searchParams.get("t") || "",
      })
    ).toBe(true);
  });
});
