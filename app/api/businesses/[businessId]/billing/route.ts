import { NextResponse } from "next/server";
import { recordAuditLog } from "@/src/lib/audit/log";
import { requireOwnedBusiness } from "@/src/lib/auth/require-business";
import {
  cancelRazorpaySubscription,
  createRazorpaySubscription,
  ensureRazorpayBillingColumns,
  fetchRazorpaySubscription,
  getRazorpayKeyId,
  getRazorpayPlanIdForTier,
  isRazorpayConfigured,
  mapRazorpayPlanIdToTier,
  verifyRazorpayPaymentSignature,
} from "@/src/lib/billing/razorpay";
import {
  createStripeBillingPortalSession,
  createStripeCheckoutSession,
  getStripePriceIdForPlan,
  isStripeConfigured,
} from "@/src/lib/billing/stripe";
import { pool } from "@/src/lib/db/pool";
import {
  getBusinessSubscription,
  getBusinessUsageSummary,
  getUserStripeCustomerId,
  normalizePlanTier,
  PLAN_LIMITS,
  TRIAL_DURATION_DAYS,
} from "@/src/lib/quotas/usage";

type RouteContext = {
  params: Promise<{ businessId: string }>;
};

export async function GET(
  _request: Request,
  { params }: RouteContext
) {
  try {
    const { businessId } = await params;
    const access = await requireOwnedBusiness(businessId);
    if (!access.ok) {
      return NextResponse.json(
        { error: access.error },
        { status: access.status }
      );
    }

    const [subscription, usage, userStripeCustomerId] = await Promise.all([
      getBusinessSubscription(access.business.id),
      getBusinessUsageSummary(access.business.id, access.user.id),
      getUserStripeCustomerId(access.user.id),
    ]);

    const razorpayConfigured = isRazorpayConfigured();
    const stripeConfigured = isStripeConfigured();

    return NextResponse.json({
      business: {
        id: access.business.id,
        name: access.business.name,
      },
      customer: {
        email: access.user.email,
        name: access.user.name || access.business.name,
      },
      subscription: {
        ...subscription,
        plan: usage.plan,
        stripeCustomerId:
          subscription.stripeCustomerId || userStripeCustomerId,
      },
      usage,
      plans: PLAN_LIMITS,
      trialDurationDays: TRIAL_DURATION_DAYS,
      activeProvider: razorpayConfigured
        ? "RAZORPAY"
        : stripeConfigured
          ? "STRIPE"
          : "NONE",
      razorpayConfigured,
      razorpayKeyId: getRazorpayKeyId(),
      razorpayPlansConfigured: {
        FREE: Boolean(getRazorpayPlanIdForTier("FREE")),
        PRO: Boolean(getRazorpayPlanIdForTier("PRO")),
        ENTERPRISE: Boolean(getRazorpayPlanIdForTier("ENTERPRISE")),
      },
      stripeConfigured,
      priceConfigured: {
        PRO: Boolean(getStripePriceIdForPlan("PRO")),
        ENTERPRISE: Boolean(getStripePriceIdForPlan("ENTERPRISE")),
      },
    });
  } catch (error) {
    console.error("Failed to fetch billing details:", error);
    return NextResponse.json(
      { error: "Failed to load billing details" },
      { status: 500 }
    );
  }
}

export async function POST(
  request: Request,
  { params }: RouteContext
) {
  try {
    const { businessId } = await params;
    const access = await requireOwnedBusiness(businessId);
    if (!access.ok) {
      return NextResponse.json(
        { error: access.error },
        { status: access.status }
      );
    }

    let body: Record<string, unknown>;
    try {
      const parsed = await request.json();
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
      }
      body = parsed as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
    }

    const origin =
      process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ||
      new URL(request.url).origin;
    const billingUrl = `${origin}/businesses/${access.business.id}/billing`;

    const [subscription, userStripeCustomerId] = await Promise.all([
      getBusinessSubscription(access.business.id),
      getUserStripeCustomerId(access.user.id),
    ]);
    const effectiveCustomerId =
      subscription.stripeCustomerId || userStripeCustomerId;

    // 1. Instant server-side verification after Razorpay Checkout.js payment
    if (body.action === "verify_razorpay") {
      const paymentId =
        typeof body.razorpay_payment_id === "string"
          ? body.razorpay_payment_id.trim()
          : "";
      const subscriptionId =
        typeof body.razorpay_subscription_id === "string"
          ? body.razorpay_subscription_id.trim()
          : "";
      const signature =
        typeof body.razorpay_signature === "string"
          ? body.razorpay_signature.trim()
          : "";

      if (
        !verifyRazorpayPaymentSignature({
          paymentId,
          subscriptionId,
          signature,
        })
      ) {
        return NextResponse.json(
          { error: "Invalid Razorpay payment signature." },
          { status: 400 }
        );
      }

      const remoteSub = await fetchRazorpaySubscription(subscriptionId);
      const notesBusinessId = Number(remoteSub.notes?.businessId ?? 0);
      if (notesBusinessId > 0 && notesBusinessId !== access.business.id) {
        return NextResponse.json(
          { error: "Subscription does not belong to this business." },
          { status: 403 }
        );
      }

      const plan =
        typeof remoteSub.notes?.plan === "string"
          ? normalizePlanTier(remoteSub.notes.plan)
          : mapRazorpayPlanIdToTier(remoteSub.plan_id);
      const periodEndIso =
        typeof remoteSub.current_end === "number" && remoteSub.current_end > 0
          ? new Date(remoteSub.current_end * 1000).toISOString()
          : null;

      await ensureRazorpayBillingColumns();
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
        VALUES ($1, $2, 'ACTIVE', 'RAZORPAY', $3, $4, $5::timestamptz, NOW())
        ON CONFLICT ("businessId")
        DO UPDATE SET
          "plan" = EXCLUDED."plan",
          "status" = 'ACTIVE',
          "billingProvider" = 'RAZORPAY',
          "razorpaySubscriptionId" = EXCLUDED."razorpaySubscriptionId",
          "razorpayCustomerId" = COALESCE(EXCLUDED."razorpayCustomerId", "subscription"."razorpayCustomerId"),
          "currentPeriodEnd" = COALESCE(EXCLUDED."currentPeriodEnd", "subscription"."currentPeriodEnd"),
          "updatedAt" = NOW()
        `,
        [
          access.business.id,
          plan,
          subscriptionId,
          remoteSub.customer_id ?? null,
          periodEndIso,
        ]
      );

      await recordAuditLog({
        userId: access.user.id,
        businessId: access.business.id,
        action: "SUBSCRIPTION_ACTIVATED",
        entityType: "Subscription",
        metadata: {
          provider: "RAZORPAY",
          plan,
          razorpaySubscriptionId: subscriptionId,
          razorpayPaymentId: paymentId,
        },
      });

      return NextResponse.json({
        verified: true,
        plan,
        status: "ACTIVE",
      });
    }

    // 2. Cancel active Razorpay subscription at end of current billing cycle
    if (body.action === "cancel_razorpay") {
      if (!subscription.razorpaySubscriptionId) {
        return NextResponse.json(
          { error: "No active Razorpay subscription found for this business." },
          { status: 400 }
        );
      }

      await cancelRazorpaySubscription(subscription.razorpaySubscriptionId, true);
      await recordAuditLog({
        userId: access.user.id,
        businessId: access.business.id,
        action: "SUBSCRIPTION_CANCEL_REQUESTED",
        entityType: "Subscription",
        metadata: {
          provider: "RAZORPAY",
          razorpaySubscriptionId: subscription.razorpaySubscriptionId,
        },
      });

      return NextResponse.json({
        canceledAtCycleEnd: true,
        message:
          "Subscription set to cancel at the end of your current billing period.",
      });
    }

    // 3. Stripe Billing Portal fallback
    if (body.action === "portal") {
      if (!effectiveCustomerId) {
        return NextResponse.json(
          { error: "No active Stripe customer found for your account yet." },
          { status: 400 }
        );
      }
      const portal = await createStripeBillingPortalSession({
        stripeCustomerId: effectiveCustomerId,
        returnUrl: billingUrl,
      });
      return NextResponse.json({ url: portal.url });
    }

    // 4. Create checkout subscription (Razorpay primary for all 3 tiers; Stripe fallback)
    const requestedPlan = normalizePlanTier(
      typeof body.plan === "string" ? body.plan : "FREE"
    );

    if (isRazorpayConfigured()) {
      const rzpSub = await createRazorpaySubscription({
        businessId: access.business.id,
        userId: access.user.id,
        businessName: access.business.name,
        customerEmail: access.user.email,
        plan: requestedPlan,
      });

      return NextResponse.json({
        provider: "RAZORPAY",
        keyId: getRazorpayKeyId(),
        subscriptionId: rzpSub.id,
        shortUrl: rzpSub.shortUrl,
        plan: requestedPlan,
        planDisplayName: PLAN_LIMITS[requestedPlan].displayName,
        amountUsd: PLAN_LIMITS[requestedPlan].monthlyPriceUsd,
        businessName: access.business.name,
        customerEmail: access.user.email,
        customerName: access.user.name || access.business.name,
      });
    }

    if (isStripeConfigured()) {
      const stripePlan =
        requestedPlan === "ENTERPRISE" ? "ENTERPRISE" : "PRO";
      const session = await createStripeCheckoutSession({
        businessId: access.business.id,
        businessName: access.business.name,
        customerEmail: access.user.email,
        stripeCustomerId: effectiveCustomerId,
        plan: stripePlan,
        successUrl: `${billingUrl}?checkout=success`,
        cancelUrl: `${billingUrl}?checkout=canceled`,
      });

      return NextResponse.json({
        provider: "STRIPE",
        url: session.url,
        sessionId: session.id,
      });
    }

    return NextResponse.json(
      {
        error:
          "Razorpay is not configured yet. Add RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET, and your 3 plan IDs (RAZORPAY_PLAN_STARTER, RAZORPAY_PLAN_PRO, RAZORPAY_PLAN_ENTERPRISE) in Vercel Environment Variables.",
      },
      { status: 503 }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Billing request failed";
    const status = message.includes("not configured") ? 503 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
