import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  isValidEmailAddress,
  sanitizeHttpUrl,
  timingSafeStringEqual,
  verifyResendWebhookRequest,
} from "./validation";

describe("security validation helpers", () => {
  it("validates deliverable emails and rejects CRLF header injection and placeholders", () => {
    expect(isValidEmailAddress("procurement@prestigegroup.com")).toBe(true);
    expect(isValidEmailAddress("recipient@example.com")).toBe(false);
    expect(isValidEmailAddress("victim@co.com\r\nBcc:evil@attacker.com")).toBe(false);
    expect(isValidEmailAddress("not-an-email")).toBe(false);
  });

  it("sanitizes HTTP(S) URLs and blocks javascript:/data: XSS vectors", () => {
    expect(sanitizeHttpUrl("https://prestigegroup.com/projects")).toBe(
      "https://prestigegroup.com/projects"
    );
    expect(sanitizeHttpUrl("prestigegroup.com")).toBe("https://prestigegroup.com/");
    expect(sanitizeHttpUrl("javascript:alert(1)")).toBeNull();
    expect(sanitizeHttpUrl("data:text/html,<script>alert(1)</script>")).toBeNull();
    expect(sanitizeHttpUrl("ftp://internal.local/file")).toBeNull();
  });

  it("compares secrets in constant time", () => {
    expect(timingSafeStringEqual("abc123", "abc123")).toBe(true);
    expect(timingSafeStringEqual("abc123", "abc124")).toBe(false);
    expect(timingSafeStringEqual("short", "longer-secret")).toBe(false);
  });

  it("verifies Svix/Resend HMAC-SHA256 webhook signatures and rejects expired/forged payloads", () => {
    const rawKey = Buffer.from("super-secret-signing-key-32bytes").toString("base64");
    const whsec = `whsec_${rawKey}`;
    const svixId = "msg_2abc123";
    const ts = 1700000000;
    const rawBody = JSON.stringify({ type: "email.bounced", data: { email_id: "em_1" } });

    const sig = crypto
      .createHmac("sha256", Buffer.from(rawKey, "base64"))
      .update(`${svixId}.${ts}.${rawBody}`, "utf8")
      .digest("base64");

    expect(
      verifyResendWebhookRequest({
        rawBody,
        secret: whsec,
        svixId,
        svixTimestamp: String(ts),
        svixSignature: `v1,${sig}`,
        headerSecret: null,
        nowSeconds: ts + 30,
      })
    ).toBe(true);

    // Expired timestamp rejected
    expect(
      verifyResendWebhookRequest({
        rawBody,
        secret: whsec,
        svixId,
        svixTimestamp: String(ts),
        svixSignature: `v1,${sig}`,
        headerSecret: null,
        nowSeconds: ts + 600,
      })
    ).toBe(false);

    // Tampered body rejected
    expect(
      verifyResendWebhookRequest({
        rawBody: rawBody + " ",
        secret: whsec,
        svixId,
        svixTimestamp: String(ts),
        svixSignature: `v1,${sig}`,
        headerSecret: null,
        nowSeconds: ts + 30,
      })
    ).toBe(false);

    // Custom header secret fallback works
    expect(
      verifyResendWebhookRequest({
        rawBody,
        secret: "my-bridge-secret",
        svixId: null,
        svixTimestamp: null,
        svixSignature: null,
        headerSecret: "my-bridge-secret",
      })
    ).toBe(true);
  });
});
