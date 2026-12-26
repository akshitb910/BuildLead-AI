import crypto from "node:crypto";
import type { PlanTier } from "@/src/lib/quotas/usage";

const STRIPE_API_BASE = "https://api.stripe.com/v1";

export function isStripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY?.trim());
}

export function getStripePriceIdForPlan(plan: "PRO" | "ENTERPRISE"): string | null {
  if (plan === "PRO") {
    return process.env.STRIPE_PRICE_PRO?.trim() || null;
  }
  return process.env.STRIPE_PRICE_ENTERPRISE?.trim() || null;
}

export function mapPriceIdToPlan(priceId: string | null | undefined): PlanTier {
  if (!priceId) return "FREE";
  if (process.env.STRIPE_PRICE_ENTERPRISE?.trim() === priceId) {
    return "ENTERPRISE";
  }
  if (process.env.STRIPE_PRICE_PRO?.trim() === priceId) {
    return "PRO";
  }
  return "PRO";
}

function getStripeKey(): string {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) {
    throw new Error(
      "STRIPE_SECRET_KEY is not configured. Add Stripe keys in Vercel Environment Variables to enable live checkout."
    );
  }
  return key;
}

export async function createStripeCheckoutSession(params: {
  businessId: number;
  businessName: string;
  customerEmail: string;
  stripeCustomerId?: string | null;
  plan: "PRO" | "ENTERPRISE";
  successUrl: string;
  cancelUrl: string;
}): Promise<{ id: string; url: string }> {
  const secretKey = getStripeKey();
  const priceId = getStripePriceIdForPlan(params.plan);

  if (!priceId) {
    throw new Error(
      `STRIPE_PRICE_${params.plan} is not configured in environment variables.`
    );
  }

  const form = new URLSearchParams();
  form.set("mode", "subscription");
  form.set("line_items[0][price]", priceId);
  form.set("line_items[0][quantity]", "1");
  form.set("success_url", params.successUrl);
  form.set("cancel_url", params.cancelUrl);
  form.set("client_reference_id", String(params.businessId));
  form.set("metadata[businessId]", String(params.businessId));
  form.set("metadata[plan]", params.plan);
  form.set("subscription_data[metadata][businessId]", String(params.businessId));
  form.set("subscription_data[metadata][plan]", params.plan);

  if (params.stripeCustomerId) {
    form.set("customer", params.stripeCustomerId);
  } else {
    form.set("customer_email", params.customerEmail);
  }

  const response = await fetch(`${STRIPE_API_BASE}/checkout/sessions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: form.toString(),
  });

  const data = (await response.json()) as {
    id?: string;
    url?: string;
    error?: { message?: string };
  };

  if (!response.ok || !data.url || !data.id) {
    throw new Error(
      data.error?.message || `Stripe checkout failed (HTTP ${response.status})`
    );
  }

  return { id: data.id, url: data.url };
}

export async function createStripeBillingPortalSession(params: {
  stripeCustomerId: string;
  returnUrl: string;
}): Promise<{ url: string }> {
  const secretKey = getStripeKey();
  const form = new URLSearchParams();
  form.set("customer", params.stripeCustomerId);
  form.set("return_url", params.returnUrl);

  const response = await fetch(`${STRIPE_API_BASE}/billing_portal/sessions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: form.toString(),
  });

  const data = (await response.json()) as {
    url?: string;
    error?: { message?: string };
  };

  if (!response.ok || !data.url) {
    throw new Error(
      data.error?.message ||
        `Stripe billing portal failed (HTTP ${response.status})`
    );
  }

  return { url: data.url };
}

/**
 * Verifies a Stripe webhook `Stripe-Signature` header using HMAC-SHA256
 * and constant-time comparison with replay-window protection (default 5 min).
 */
export function verifyStripeWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  webhookSecret: string,
  toleranceSeconds = 300
): boolean {
  if (!signatureHeader || !webhookSecret) {
    return false;
  }

  const parts = signatureHeader.split(",").map((part) => part.trim());
  let timestamp: string | null = null;
  const signatures: string[] = [];

  for (const part of parts) {
    const [key, value] = part.split("=");
    if (key === "t" && value) {
      timestamp = value;
    } else if (key === "v1" && value) {
      signatures.push(value);
    }
  }

  if (!timestamp || signatures.length === 0) {
    return false;
  }

  const parsedTs = Number(timestamp);
  if (!Number.isFinite(parsedTs)) {
    return false;
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSeconds - parsedTs) > toleranceSeconds) {
    return false;
  }

  const signedPayload = `${timestamp}.${rawBody}`;
  const expected = crypto
    .createHmac("sha256", webhookSecret)
    .update(signedPayload, "utf8")
    .digest("hex");

  const expectedBuf = Buffer.from(expected, "utf8");

  return signatures.some((sig) => {
    const sigBuf = Buffer.from(sig, "utf8");
    return (
      sigBuf.length === expectedBuf.length &&
      crypto.timingSafeEqual(sigBuf, expectedBuf)
    );
  });
}
