import crypto from "node:crypto";
import { pool } from "@/src/lib/db/pool";
import type { PlanTier } from "@/src/lib/quotas/usage";

const RAZORPAY_API_BASE = "https://api.razorpay.com/v1";

let billingColumnsEnsured = false;

/**
 * Additive-only schema helper ensuring Razorpay columns exist on "subscription".
 * Safe to call repeatedly; memoized per warm container.
 */
export async function ensureRazorpayBillingColumns(): Promise<void> {
  if (billingColumnsEnsured) return;
  try {
    await pool.query(`
      ALTER TABLE "subscription"
        ADD COLUMN IF NOT EXISTS "billingProvider" TEXT NOT NULL DEFAULT 'STRIPE',
        ADD COLUMN IF NOT EXISTS "razorpaySubscriptionId" TEXT,
        ADD COLUMN IF NOT EXISTS "razorpayCustomerId" TEXT
    `);
    await pool.query(`
      CREATE INDEX IF NOT EXISTS "subscription_razorpay_sub_idx"
      ON "subscription" ("razorpaySubscriptionId")
    `);
    billingColumnsEnsured = true;
  } catch (error) {
    console.warn("Could not ensure Razorpay columns on subscription table:", error);
  }
}

export function isRazorpayConfigured(): boolean {
  return Boolean(
    process.env.RAZORPAY_KEY_ID?.trim() &&
      process.env.RAZORPAY_KEY_SECRET?.trim()
  );
}

export function getRazorpayKeyId(): string | null {
  return process.env.RAZORPAY_KEY_ID?.trim() || null;
}

export function getRazorpayPlanIdForTier(plan: PlanTier): string | null {
  if (plan === "ENTERPRISE") {
    return process.env.RAZORPAY_PLAN_ENTERPRISE?.trim() || null;
  }
  if (plan === "PRO") {
    return process.env.RAZORPAY_PLAN_PRO?.trim() || null;
  }
  return process.env.RAZORPAY_PLAN_STARTER?.trim() || null;
}

export function mapRazorpayPlanIdToTier(
  planId: string | null | undefined
): PlanTier {
  if (!planId) return "FREE";
  const trimmed = planId.trim();
  if (process.env.RAZORPAY_PLAN_ENTERPRISE?.trim() === trimmed) {
    return "ENTERPRISE";
  }
  if (process.env.RAZORPAY_PLAN_PRO?.trim() === trimmed) {
    return "PRO";
  }
  if (process.env.RAZORPAY_PLAN_STARTER?.trim() === trimmed) {
    return "FREE";
  }
  return "FREE";
}

function getRazorpayAuthHeader(): string {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keyId || !keySecret) {
    throw new Error(
      "RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are not configured. Add them in Vercel Environment Variables to activate live Razorpay subscriptions."
    );
  }
  return `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`;
}

export type RazorpaySubscriptionResponse = {
  id: string;
  plan_id?: string;
  customer_id?: string;
  status?: string;
  short_url?: string;
  current_end?: number;
  notes?: Record<string, string>;
};

export async function createRazorpaySubscription(params: {
  businessId: number;
  userId: number;
  businessName: string;
  customerEmail: string;
  plan: PlanTier;
}): Promise<{ id: string; shortUrl: string | null; status: string }> {
  const planId = getRazorpayPlanIdForTier(params.plan);
  if (!planId) {
    const envName =
      params.plan === "ENTERPRISE"
        ? "RAZORPAY_PLAN_ENTERPRISE"
        : params.plan === "PRO"
          ? "RAZORPAY_PLAN_PRO"
          : "RAZORPAY_PLAN_STARTER";
    throw new Error(
      `${envName} is not configured in Vercel Environment Variables.`
    );
  }

  const response = await fetch(`${RAZORPAY_API_BASE}/subscriptions`, {
    method: "POST",
    headers: {
      Authorization: getRazorpayAuthHeader(),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      plan_id: planId,
      total_count: 120,
      quantity: 1,
      customer_notify: 1,
      notes: {
        businessId: String(params.businessId),
        userId: String(params.userId),
        plan: params.plan,
        customerEmail: params.customerEmail,
        businessName: params.businessName.slice(0, 120),
      },
    }),
  });

  const data = (await response.json()) as RazorpaySubscriptionResponse & {
    error?: { description?: string; reason?: string };
  };

  if (!response.ok || !data.id) {
    throw new Error(
      data.error?.description ||
        data.error?.reason ||
        `Razorpay subscription creation failed (HTTP ${response.status})`
    );
  }

  return {
    id: data.id,
    shortUrl: data.short_url ?? null,
    status: data.status ?? "created",
  };
}

export async function fetchRazorpaySubscription(
  subscriptionId: string
): Promise<RazorpaySubscriptionResponse> {
  const response = await fetch(
    `${RAZORPAY_API_BASE}/subscriptions/${encodeURIComponent(subscriptionId)}`,
    {
      method: "GET",
      headers: {
        Authorization: getRazorpayAuthHeader(),
      },
    }
  );

  const data = (await response.json()) as RazorpaySubscriptionResponse & {
    error?: { description?: string };
  };

  if (!response.ok || !data.id) {
    throw new Error(
      data.error?.description ||
        `Failed to fetch Razorpay subscription (HTTP ${response.status})`
    );
  }

  return data;
}

export async function cancelRazorpaySubscription(
  subscriptionId: string,
  cancelAtCycleEnd = true
): Promise<RazorpaySubscriptionResponse> {
  const response = await fetch(
    `${RAZORPAY_API_BASE}/subscriptions/${encodeURIComponent(subscriptionId)}/cancel`,
    {
      method: "POST",
      headers: {
        Authorization: getRazorpayAuthHeader(),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        cancel_at_cycle_end: cancelAtCycleEnd ? 1 : 0,
      }),
    }
  );

  const data = (await response.json()) as RazorpaySubscriptionResponse & {
    error?: { description?: string };
  };

  if (!response.ok || !data.id) {
    throw new Error(
      data.error?.description ||
        `Failed to cancel Razorpay subscription (HTTP ${response.status})`
    );
  }

  return data;
}

/**
 * Verifies the client-returned Razorpay subscription checkout signature:
 * HMAC_SHA256(razorpay_payment_id + "|" + razorpay_subscription_id, keySecret).
 */
export function verifyRazorpayPaymentSignature(params: {
  paymentId: string;
  subscriptionId: string;
  signature: string;
  keySecret?: string;
}): boolean {
  const secret = (
    params.keySecret ??
    process.env.RAZORPAY_KEY_SECRET ??
    ""
  ).trim();
  if (!secret || !params.paymentId || !params.subscriptionId || !params.signature) {
    return false;
  }

  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${params.paymentId}|${params.subscriptionId}`, "utf8")
    .digest("hex");

  const expectedBuf = Buffer.from(expected, "utf8");
  const actualBuf = Buffer.from(params.signature.trim(), "utf8");

  return (
    expectedBuf.length === actualBuf.length &&
    crypto.timingSafeEqual(expectedBuf, actualBuf)
  );
}

/**
 * Verifies a Razorpay webhook `x-razorpay-signature` header using HMAC-SHA256
 * and constant-time comparison.
 */
export function verifyRazorpayWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  webhookSecret: string
): boolean {
  if (!signatureHeader || !webhookSecret) {
    return false;
  }

  const expected = crypto
    .createHmac("sha256", webhookSecret.trim())
    .update(rawBody, "utf8")
    .digest("hex");

  const expectedBuf = Buffer.from(expected, "utf8");
  const actualBuf = Buffer.from(signatureHeader.trim(), "utf8");

  return (
    expectedBuf.length === actualBuf.length &&
    crypto.timingSafeEqual(expectedBuf, actualBuf)
  );
}
