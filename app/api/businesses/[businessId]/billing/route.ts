import { NextResponse } from "next/server";
import { requireOwnedBusiness } from "@/src/lib/auth/require-business";
import {
  createStripeBillingPortalSession,
  createStripeCheckoutSession,
  getStripePriceIdForPlan,
  isStripeConfigured,
} from "@/src/lib/billing/stripe";
import {
  getBusinessSubscription,
  getBusinessUsageSummary,
  getUserStripeCustomerId,
  PLAN_LIMITS,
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

    return NextResponse.json({
      business: {
        id: access.business.id,
        name: access.business.name,
      },
      subscription: {
        ...subscription,
        plan: usage.plan,
        stripeCustomerId:
          subscription.stripeCustomerId || userStripeCustomerId,
      },
      usage,
      plans: PLAN_LIMITS,
      stripeConfigured: isStripeConfigured(),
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

    const plan = body.plan === "ENTERPRISE" ? "ENTERPRISE" : "PRO";
    const session = await createStripeCheckoutSession({
      businessId: access.business.id,
      businessName: access.business.name,
      customerEmail: access.user.email,
      stripeCustomerId: effectiveCustomerId,
      plan,
      successUrl: `${billingUrl}?checkout=success`,
      cancelUrl: `${billingUrl}?checkout=canceled`,
    });

    return NextResponse.json({ url: session.url, sessionId: session.id });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Billing request failed";
    const status = message.includes("not configured") ? 503 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
