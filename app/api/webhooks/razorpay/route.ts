import { NextResponse } from "next/server";
import { recordAuditLog } from "@/src/lib/audit/log";
import {
  ensureRazorpayBillingColumns,
  mapRazorpayPlanIdToTier,
  verifyRazorpayWebhookSignature,
} from "@/src/lib/billing/razorpay";
import { pool } from "@/src/lib/db/pool";
import { recordRuntimeError } from "@/src/lib/monitoring/report-error";
import { normalizePlanTier } from "@/src/lib/quotas/usage";

type RazorpaySubscriptionEntity = {
  id?: string;
  plan_id?: string;
  customer_id?: string;
  status?: string;
  current_end?: number;
  notes?: Record<string, unknown>;
};

type RazorpayWebhookPayload = {
  event?: string;
  payload?: {
    subscription?: {
      entity?: RazorpaySubscriptionEntity;
    };
  };
};

export async function POST(request: Request) {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
  if (!webhookSecret) {
    return NextResponse.json(
      { error: "RAZORPAY_WEBHOOK_SECRET is not configured" },
      { status: 503 }
    );
  }

  const rawBody = await request.text();
  const signature = request.headers.get("x-razorpay-signature");

  if (!verifyRazorpayWebhookSignature(rawBody, signature, webhookSecret)) {
    return NextResponse.json(
      { error: "Invalid Razorpay webhook signature" },
      { status: 400 }
    );
  }

  let body: RazorpayWebhookPayload;
  try {
    body = JSON.parse(rawBody) as RazorpayWebhookPayload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const eventName = body.event ?? "";
  const sub = body.payload?.subscription?.entity;
  if (!sub?.id) {
    return NextResponse.json({ received: true, ignored: true });
  }

  try {
    await ensureRazorpayBillingColumns();

    const notes = sub.notes ?? {};
    let businessId = Number(notes.businessId ?? 0);
    const planFromNotes =
      typeof notes.plan === "string" ? normalizePlanTier(notes.plan) : null;
    const plan = planFromNotes ?? mapRazorpayPlanIdToTier(sub.plan_id);
    const periodEndIso =
      typeof sub.current_end === "number" && sub.current_end > 0
        ? new Date(sub.current_end * 1000).toISOString()
        : null;

    if (!Number.isSafeInteger(businessId) || businessId <= 0) {
      const existing = await pool.query<{ businessId: number }>(
        `SELECT "businessId" FROM "subscription" WHERE "razorpaySubscriptionId" = $1 LIMIT 1`,
        [sub.id]
      );
      businessId = existing.rows[0]?.businessId ?? 0;
    }

    if (!Number.isSafeInteger(businessId) || businessId <= 0) {
      return NextResponse.json({ received: true, unmatched: true });
    }

    let mappedStatus: string | null = null;
    if (
      eventName === "subscription.authenticated" ||
      eventName === "subscription.activated" ||
      eventName === "subscription.charged"
    ) {
      mappedStatus = "ACTIVE";
    } else if (
      eventName === "subscription.pending" ||
      eventName === "subscription.halted"
    ) {
      mappedStatus = "PAST_DUE";
    } else if (
      eventName === "subscription.cancelled" ||
      eventName === "subscription.completed" ||
      eventName === "subscription.expired"
    ) {
      mappedStatus = "CANCELED";
    }

    if (!mappedStatus) {
      return NextResponse.json({ received: true, ignoredEvent: eventName });
    }

    await pool.query(
      `
      INSERT INTO "subscription" (
        "businessId",
        "plan",
        "status",
        "billingProvider",
        "razorpaySubscriptionId",
        "razorpayCustomerId",
        "currentPeriodEnd",
        "updatedAt"
      )
      VALUES ($1, $2, $3, 'RAZORPAY', $4, $5, $6::timestamptz, NOW())
      ON CONFLICT ("businessId")
      DO UPDATE SET
        "plan" = EXCLUDED."plan",
        "status" = EXCLUDED."status",
        "billingProvider" = 'RAZORPAY',
        "razorpaySubscriptionId" = COALESCE(EXCLUDED."razorpaySubscriptionId", "subscription"."razorpaySubscriptionId"),
        "razorpayCustomerId" = COALESCE(EXCLUDED."razorpayCustomerId", "subscription"."razorpayCustomerId"),
        "currentPeriodEnd" = COALESCE(EXCLUDED."currentPeriodEnd", "subscription"."currentPeriodEnd"),
        "updatedAt" = NOW()
      `,
      [
        businessId,
        plan,
        mappedStatus,
        sub.id,
        sub.customer_id ?? null,
        periodEndIso,
      ]
    );

    await recordAuditLog({
      businessId,
      action:
        mappedStatus === "ACTIVE"
          ? "SUBSCRIPTION_ACTIVATED"
          : "SUBSCRIPTION_UPDATED",
      entityType: "Subscription",
      metadata: {
        provider: "RAZORPAY",
        event: eventName,
        plan,
        status: mappedStatus,
        razorpaySubscriptionId: sub.id,
      },
    });

    return NextResponse.json({ received: true, status: mappedStatus, plan });
  } catch (error) {
    console.error("Razorpay webhook processing failed:", error);
    await recordRuntimeError({
      source: "SERVER_ROUTE",
      route: "/api/webhooks/razorpay",
      message: error instanceof Error ? error.message : String(error),
      metadata: error instanceof Error && error.stack ? { stack: error.stack.slice(0, 1200) } : undefined,
    });
    return NextResponse.json(
      { error: "Webhook processing failed" },
      { status: 500 }
    );
  }
}
