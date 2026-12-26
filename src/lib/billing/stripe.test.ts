import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyStripeWebhookSignature } from "./stripe";

describe("verifyStripeWebhookSignature", () => {
  const secret = "whsec_test_buildlead_signing_secret";

  it("accepts a valid HMAC-SHA256 Stripe signature within tolerance", () => {
    const payload = JSON.stringify({ id: "evt_123", type: "checkout.session.completed" });
    const ts = Math.floor(Date.now() / 1000);
    const sig = crypto
      .createHmac("sha256", secret)
      .update(`${ts}.${payload}`, "utf8")
      .digest("hex");

    expect(
      verifyStripeWebhookSignature(payload, `t=${ts},v1=${sig}`, secret)
    ).toBe(true);
  });

  it("rejects tampered payloads, wrong secrets, and expired timestamps", () => {
    const payload = JSON.stringify({ id: "evt_123" });
    const ts = Math.floor(Date.now() / 1000);
    const sig = crypto
      .createHmac("sha256", secret)
      .update(`${ts}.${payload}`, "utf8")
      .digest("hex");

    expect(
      verifyStripeWebhookSignature(`${payload} `, `t=${ts},v1=${sig}`, secret)
    ).toBe(false);

    expect(
      verifyStripeWebhookSignature(payload, `t=${ts},v1=${sig}`, "wrong_secret")
    ).toBe(false);

    const oldTs = ts - 600;
    const oldSig = crypto
      .createHmac("sha256", secret)
      .update(`${oldTs}.${payload}`, "utf8")
      .digest("hex");
    expect(
      verifyStripeWebhookSignature(payload, `t=${oldTs},v1=${oldSig}`, secret)
    ).toBe(false);
  });
});
