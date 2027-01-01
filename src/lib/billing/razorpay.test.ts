import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from "./razorpay";
import { isNoiseOpportunityRecord } from "@/src/lib/discovery/parse-project";
import { computeTrialAccessStatus } from "@/src/lib/quotas/usage";

describe("Razorpay billing signatures, 3-day trial enforcement, and noise cleanup", () => {
  it("verifies valid Razorpay subscription payment signatures and rejects tampered payloads", () => {
    const secret = "rzp_test_secret_12345";
    const paymentId = "pay_Q1234567890";
    const subscriptionId = "sub_Q0987654321";
    const validSig = crypto
      .createHmac("sha256", secret)
      .update(`${paymentId}|${subscriptionId}`, "utf8")
      .digest("hex");

    expect(
      verifyRazorpayPaymentSignature({
        paymentId,
        subscriptionId,
        signature: validSig,
        keySecret: secret,
      })
    ).toBe(true);

    expect(
      verifyRazorpayPaymentSignature({
        paymentId: "pay_TAMPERED",
        subscriptionId,
        signature: validSig,
        keySecret: secret,
      })
    ).toBe(false);
  });

  it("verifies valid Razorpay webhook signatures and rejects modified bodies", () => {
    const webhookSecret = "whsec_rzp_live_abc";
    const body = JSON.stringify({
      event: "subscription.activated",
      payload: { subscription: { entity: { id: "sub_123" } } },
    });
    const validSig = crypto
      .createHmac("sha256", webhookSecret)
      .update(body, "utf8")
      .digest("hex");

    expect(verifyRazorpayWebhookSignature(body, validSig, webhookSecret)).toBe(
      true
    );
    expect(
      verifyRazorpayWebhookSignature(`${body} `, validSig, webhookSecret)
    ).toBe(false);
    expect(verifyRazorpayWebhookSignature(body, null, webhookSecret)).toBe(
      false
    );
  });

  it("enforces the 3-day free preview window when Razorpay billing is active", () => {
    const now = new Date("2027-01-10T12:00:00Z");

    // Day 2 new user -> allowed (TRIALING)
    const activeTrial = computeTrialAccessStatus({
      userCreatedAt: "2027-01-09T00:00:00Z",
      subscriptionStatus: null,
      hasExternalSubscription: false,
      isOwner: false,
      billingConfigured: true,
      now,
    });
    expect(activeTrial.accessAllowed).toBe(true);
    expect(activeTrial.isTrialing).toBe(true);
    expect(activeTrial.status).toBe("TRIALING");
    expect(activeTrial.trialDaysRemaining).toBe(2);

    // Day 5 unpaid user with Razorpay live -> blocked (TRIAL_EXPIRED)
    const expiredTrial = computeTrialAccessStatus({
      userCreatedAt: "2027-01-05T00:00:00Z",
      subscriptionStatus: null,
      hasExternalSubscription: false,
      isOwner: false,
      billingConfigured: true,
      now,
    });
    expect(expiredTrial.accessAllowed).toBe(false);
    expect(expiredTrial.trialExpired).toBe(true);
    expect(expiredTrial.status).toBe("TRIAL_EXPIRED");
    expect(expiredTrial.blockReason).toContain("$29.99");

    // Paid subscriber -> always allowed
    const paid = computeTrialAccessStatus({
      userCreatedAt: "2026-12-01T00:00:00Z",
      subscriptionStatus: "ACTIVE",
      hasExternalSubscription: true,
      isOwner: false,
      billingConfigured: true,
      now,
    });
    expect(paid.accessAllowed).toBe(true);
    expect(paid.status).toBe("ACTIVE");

    // Owner -> always allowed
    const owner = computeTrialAccessStatus({
      userCreatedAt: "2026-01-01T00:00:00Z",
      subscriptionStatus: null,
      hasExternalSubscription: false,
      isOwner: true,
      billingConfigured: true,
      now,
    });
    expect(owner.accessAllowed).toBe(true);
    expect(owner.status).toBe("ACTIVE");
  });

  it("identifies pre-filter aggregator/directory leads while preserving real projects", () => {
    expect(
      isNoiseOpportunityRecord(
        "Projects Today: Project Leads & Tender Intelligence India",
        "https://www.projectstoday.com/"
      )
    ).toBe(true);
    expect(
      isNoiseOpportunityRecord(
        "Some Listing",
        "https://www.indiamart.com/proddetail/tiles.html"
      )
    ).toBe(true);
    expect(
      isNoiseOpportunityRecord(
        "Westin Bengaluru Airport 250-Key Luxury Hotel Expansion",
        "https://hospitality.economictimes.indiatimes.com/news/hotels/westin-bengaluru"
      )
    ).toBe(false);
  });
});
