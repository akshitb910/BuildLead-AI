import { NextResponse } from "next/server";
import { recordAuditLog } from "@/src/lib/audit/log";
import {
  mapPriceIdToPlan,
  verifyStripeWebhookSignature,
} from "@/src/lib/billing/stripe";
import { pool } from "@/src/lib/db/pool";
import { normalizePlanTier } from "@/src/lib/quotas/usage";

type StripeEvent = {
  id: string;
  type: string;
  data?: {
    object?: Record<string, unknown>;
  };
};

export async function POST(request: Request) {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!webhookSecret) {
    return NextResponse.json(
      { error: "STRIPE_WEBHOOK_SECRET is not configured" },
      { status: 503 }
    );
  }

  const rawBody = await request.text();
  const signature = request.headers.get("stripe-signature");

  if (!verifyStripeWebhookSignature(rawBody, signature, webhookSecret)) {
    return NextResponse.json(
      { error: "Invalid Stripe webhook signature" },
      { status: 400 }
    );
  }

  let event: StripeEvent;
  try {
    event = JSON.parse(rawBody) as StripeEvent;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const obj = event.data?.object ?? {};

  try {
    if (event.type === "checkout.session.completed") {
      const metadata = (obj.metadata as Record<string, unknown>) ?? {};
      const businessId = Number(
        metadata.businessId ?? obj.client_reference_id ?? 0
      );
      const plan = normalizePlanTier(
        typeof metadata.plan === "string" ? metadata.plan : "PRO"
      );
      const stripeCustomerId =
        typeof obj.customer === "string" ? obj.customer : null;
      const stripeSubscriptionId =
        typeof obj.subscription === "string" ? obj.subscription : null;

      if (Number.isSafeInteger(businessId) && businessId > 0) {
        await pool.query(
          `
          INSERT INTO "subscription"
            ("businessId", "plan", "status", "stripeCustomerId", "stripeSubscriptionId", "updatedAt")
          VALUES ($1, $2, 'ACTIVE', $3, $4, NOW())
          ON CONFLICT ("businessId")
          DO UPDATE SET
            "plan" = EXCLUDED."plan",
            "status" = 'ACTIVE',
            "stripeCustomerId" = COALESCE(EXCLUDED."stripeCustomerId", "subscription"."stripeCustomerId"),
            "stripeSubscriptionId" = COALESCE(EXCLUDED."stripeSubscriptionId", "subscription"."stripeSubscriptionId"),
            "updatedAt" = NOW()
          `,
          [businessId, plan, stripeCustomerId, stripeSubscriptionId]
        );

        await recordAuditLog({
          businessId,
          action: "SUBSCRIPTION_ACTIVATED",
          entityType: "Subscription",
          metadata: { plan, stripeSubscriptionId },
        });
      }
    } else if (
      event.type === "customer.subscription.updated" ||
      event.type === "customer.subscription.deleted"
    ) {
      const stripeSubscriptionId =
        typeof obj.id === "string" ? obj.id : null;
      const rawStatus =
        typeof obj.status === "string" ? obj.status.toUpperCase() : "CANCELED";
      const status =
        event.type === "customer.subscription.deleted"
          ? "CANCELED"
          : rawStatus === "ACTIVE" ||
              rawStatus === "TRIALING" ||
              rawStatus === "PAST_DUE"
            ? rawStatus
            : "CANCELED";

      const itemsData = (
        obj.items as { data?: Array<{ price?: { id?: string } }> } | undefined
      )?.data;
      const priceId = itemsData?.[0]?.price?.id;
      const plan =
        status === "CANCELED" ? "FREE" : mapPriceIdToPlan(priceId);
      const periodEndUnix =
        typeof obj.current_period_end === "number"
          ? new Date(obj.current_period_end * 1000).toISOString()
          : null;

      if (stripeSubscriptionId) {
        const res = await pool.query<{ businessId: number }>(
          `
          UPDATE "subscription"
          SET
            "plan" = $1,
            "status" = $2,
            "currentPeriodEnd" = COALESCE($3::timestamptz, "currentPeriodEnd"),
            "updatedAt" = NOW()
          WHERE "stripeSubscriptionId" = $4
          RETURNING "businessId"
          `,
          [plan, status, periodEndUnix, stripeSubscriptionId]
        );

        if (res.rows[0]) {
          await recordAuditLog({
            businessId: res.rows[0].businessId,
            action: "SUBSCRIPTION_UPDATED",
            entityType: "Subscription",
            metadata: { plan, status, stripeSubscriptionId },
          });
        }
      }
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("Stripe webhook processing failed:", error);
    return NextResponse.json(
      { error: "Webhook processing failed" },
      { status: 500 }
    );
  }
}
