"use client";

import BusinessHeader from "@/components/layout/BusinessHeader";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";

type PlanTierKey = "FREE" | "PRO" | "ENTERPRISE";

type PlanLimit = {
  tier: PlanTierKey;
  displayName: string;
  dailyEmailLimit: number;
  maxBusinesses: number;
  monthlyDiscoveryRuns: number;
  monthlyAiEnrichments: number;
  monthlyAiEmails: number;
  maxProductsPerBusiness: number;
  monthlyPriceUsd: number;
};

type QuotaUsageItem = {
  used: number;
  limit: number;
  remaining: number;
  percentUsed: number;
  exceeded: boolean;
};

type BillingData = {
  business: { id: number; name: string };
  customer?: { email: string; name: string };
  subscription: {
    plan: PlanTierKey;
    status: string;
    billingProvider: string | null;
    stripeCustomerId: string | null;
    razorpaySubscriptionId: string | null;
    currentPeriodEnd: string | null;
    accessAllowed: boolean;
    isTrialing: boolean;
    trialExpired: boolean;
    trialEndsAt: string | null;
    trialDaysRemaining: number;
    blockReason: string | null;
  };
  usage: {
    plan: PlanTierKey;
    planDisplayName: string;
    dailyEmailLimit: number;
    maxBusinesses: number;
    dailyEmailsSent: QuotaUsageItem;
    businesses: QuotaUsageItem;
    discoveryRuns: QuotaUsageItem;
    aiEnrichments: QuotaUsageItem;
    aiEmails: QuotaUsageItem;
    products: QuotaUsageItem;
  };
  plans: Record<PlanTierKey, PlanLimit>;
  trialDurationDays: number;
  activeProvider: "RAZORPAY" | "STRIPE" | "NONE";
  razorpayConfigured: boolean;
  razorpayKeyId: string | null;
  razorpayPlansConfigured: Record<PlanTierKey, boolean>;
  stripeConfigured: boolean;
};

type RazorpayHandlerResponse = {
  razorpay_payment_id: string;
  razorpay_subscription_id: string;
  razorpay_signature: string;
};

type RazorpayOptions = {
  key: string;
  subscription_id: string;
  name: string;
  description: string;
  prefill?: {
    name?: string;
    email?: string;
  };
  theme?: {
    color?: string;
  };
  handler: (response: RazorpayHandlerResponse) => void;
  modal?: {
    ondismiss?: () => void;
  };
};

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => {
      open: () => void;
    };
  }
}

function loadRazorpayCheckoutScript(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);

  return new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(Boolean(window.Razorpay)));
      existing.addEventListener("error", () => resolve(false));
      return;
    }

    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

function BillingContent() {
  const params = useParams<{ businessId: string }>();
  const searchParams = useSearchParams();
  const businessId = String(params.businessId);
  const checkoutState = searchParams.get("checkout");

  const [data, setData] = useState<BillingData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyPlan, setBusyPlan] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadBilling = useCallback(async () => {
    try {
      const res = await fetch(`/api/businesses/${businessId}/billing`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load billing");
      setData(json as BillingData);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }, [businessId]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch(`/api/businesses/${businessId}/billing`, {
          cache: "no-store",
        });
        const json = await res.json();
        if (!active) return;
        if (!res.ok) throw new Error(json.error || "Failed to load billing");
        setData(json as BillingData);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Something went wrong");
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [businessId]);

  async function startCheckout(plan: PlanTierKey) {
    setBusyPlan(plan);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/businesses/${businessId}/billing`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Checkout failed");

      if (json.provider === "RAZORPAY" && json.subscriptionId && json.keyId) {
        const scriptLoaded = await loadRazorpayCheckoutScript();
        if (scriptLoaded && window.Razorpay) {
          const rzp = new window.Razorpay({
            key: json.keyId,
            subscription_id: json.subscriptionId,
            name: "BuildLead AI",
            description: `${json.planDisplayName} Plan ($${Number(json.amountUsd).toFixed(2)}/mo)`,
            prefill: {
              name: json.customerName || undefined,
              email: json.customerEmail || undefined,
            },
            theme: { color: "#5B8CFF" },
            handler: async (paymentResp) => {
              try {
                const verifyRes = await fetch(
                  `/api/businesses/${businessId}/billing`,
                  {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      action: "verify_razorpay",
                      ...paymentResp,
                    }),
                  }
                );
                const verifyJson = await verifyRes.json();
                if (!verifyRes.ok) {
                  throw new Error(
                    verifyJson.error || "Payment verification failed"
                  );
                }
                setNotice(
                  `Payment verified! Your ${json.planDisplayName} subscription is now active.`
                );
                await loadBilling();
              } catch (verifyErr) {
                setError(
                  verifyErr instanceof Error
                    ? verifyErr.message
                    : "Could not verify payment"
                );
              } finally {
                setBusyPlan(null);
              }
            },
            modal: {
              ondismiss: () => {
                setBusyPlan(null);
              },
            },
          });
          rzp.open();
          return;
        }

        if (json.shortUrl) {
          window.location.assign(json.shortUrl);
          return;
        }
      }

      if (json.url) {
        window.location.assign(json.url);
        return;
      }

      throw new Error("Could not launch payment checkout.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Checkout failed");
      setBusyPlan(null);
    }
  }

  async function cancelRazorpaySub() {
    if (
      !window.confirm(
        "Cancel your Razorpay subscription at the end of the current billing period? You will keep access until then."
      )
    ) {
      return;
    }
    setBusyPlan("CANCEL");
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/businesses/${businessId}/billing`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cancel_razorpay" }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not cancel subscription");
      setNotice(
        json.message ||
          "Subscription set to cancel at the end of your current cycle."
      );
      await loadBilling();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Cancellation failed");
    } finally {
      setBusyPlan(null);
    }
  }

  async function openPortal() {
    setBusyPlan("PORTAL");
    setError("");
    try {
      const res = await fetch(`/api/businesses/${businessId}/billing`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "portal" }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not open portal");
      if (json.url) {
        window.location.assign(json.url);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Portal failed");
    } finally {
      setBusyPlan(null);
    }
  }

  const isPaidActive =
    data?.subscription.status === "ACTIVE" &&
    Boolean(
      data?.subscription.razorpaySubscriptionId ||
        data?.subscription.stripeCustomerId ||
        data?.subscription.plan === "ENTERPRISE"
    );

  return (
    <div className="min-h-screen text-[#F1F5F9]">
      <BusinessHeader
        businessId={businessId}
        title="Plans & Billing"
        subtitle="3-day free preview on signup, then pick Starter ($29.99), Growth Pro ($49.99), or Multi-Business Scale ($79.99) via Razorpay (UPI, Indian cards, or international USD cards)."
        action={
          data?.subscription.razorpaySubscriptionId &&
          data.subscription.status === "ACTIVE" ? (
            <button
              type="button"
              onClick={cancelRazorpaySub}
              disabled={busyPlan === "CANCEL"}
              className="btn-secondary px-4 py-2 text-xs text-[#FB7185] hover:border-[#FB7185]/40 disabled:opacity-50"
            >
              {busyPlan === "CANCEL" ? "Canceling..." : "Cancel Subscription"}
            </button>
          ) : data?.subscription.stripeCustomerId ? (
            <button
              type="button"
              onClick={openPortal}
              disabled={busyPlan === "PORTAL"}
              className="btn-secondary px-4 py-2 text-xs disabled:opacity-50"
            >
              {busyPlan === "PORTAL" ? "Opening..." : "Manage Billing Portal"}
            </button>
          ) : undefined
        }
      />

      <main className="mx-auto max-w-7xl space-y-6 px-5 py-8 sm:px-8">
        {checkoutState === "success" && (
          <div className="rounded-xl border border-[#34D399]/30 bg-[#34D399]/10 px-4 py-3 text-sm font-medium text-[#6EE7B7]">
            Checkout completed! Your plan is active.
          </div>
        )}
        {checkoutState === "canceled" && (
          <div className="rounded-xl border border-[#FBBF24]/30 bg-[#FBBF24]/10 px-4 py-3 text-sm font-medium text-[#FDE68A]">
            Checkout was canceled — your current plan remains unchanged.
          </div>
        )}
        {notice && (
          <div className="rounded-xl border border-[#34D399]/30 bg-[#34D399]/10 px-4 py-3 text-sm font-medium text-[#6EE7B7]">
            {notice}
          </div>
        )}
        {error && (
          <div
            role="alert"
            className="rounded-xl border border-[#FB7185]/30 bg-[#FB7185]/10 px-4 py-3 text-sm font-medium text-[#FDA4AF]"
          >
            {error}
          </div>
        )}

        {!loading && data?.subscription.trialExpired && (
          <div className="rounded-xl border border-[#FB7185]/40 bg-[#FB7185]/10 p-4 text-sm text-[#FDA4AF]">
            <strong>3-Day Free Preview Ended:</strong>{" "}
            {data.subscription.blockReason ||
              "Choose a plan below to resume automated project discovery, contact research, and email outreach."}
          </div>
        )}

        {!loading && data?.subscription.isTrialing && (
          <div className="rounded-xl border border-[#5B8CFF]/35 bg-[#5B8CFF]/10 p-4 text-sm text-[#BFDBFE]">
            <strong>
              3-Day Free Preview Active ({data.subscription.trialDaysRemaining}{" "}
              day{data.subscription.trialDaysRemaining === 1 ? "" : "s"} left)
            </strong>{" "}
            — Explore project discovery, product matching, and outreach. Choose
            a plan below anytime to avoid interruption when your preview ends
            {data.subscription.trialEndsAt
              ? ` on ${new Date(data.subscription.trialEndsAt).toLocaleDateString("en-IN")}`
              : ""}
            . 24-hour full refund guarantee after purchase.
          </div>
        )}

        {loading && (
          <p className="py-12 text-center text-sm text-[#A1AEC2]">
            Loading subscription details...
          </p>
        )}

        {!loading && data && (
          <>
            <section className="surface-card p-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#718096]">
                    Current Subscription
                  </p>
                  <h2 className="mt-1 text-2xl font-semibold text-[#F1F5F9]">
                    {data.usage.planDisplayName || data.subscription.plan} Plan
                    <span className="ml-3 rounded-full border border-[#34D399]/30 bg-[#34D399]/10 px-3 py-0.5 text-xs font-semibold text-[#34D399]">
                      {data.subscription.status}
                    </span>
                  </h2>
                  <p className="mt-1 text-xs font-medium text-[#38BDF8]">
                    {data.usage.dailyEmailLimit} emails / day · Up to{" "}
                    {data.usage.maxBusinesses} business
                    {data.usage.maxBusinesses === 1 ? "" : "es"} on your account
                  </p>
                  {data.subscription.currentPeriodEnd && (
                    <p className="mt-1 text-xs text-[#A1AEC2]">
                      Current billing cycle ends{" "}
                      {new Date(
                        data.subscription.currentPeriodEnd
                      ).toLocaleDateString("en-IN")}
                    </p>
                  )}
                </div>

                {!data.razorpayConfigured && !data.stripeConfigured && (
                  <span className="rounded-xl border border-[#FBBF24]/30 bg-[#FBBF24]/10 px-3.5 py-2 text-xs font-medium text-[#FDE68A]">
                    Add RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, and your 3 plan
                    IDs in Vercel to activate live UPI/Card checkout
                  </span>
                )}
              </div>

              <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
                {[
                  {
                    label: "Today's Emails",
                    metric: data.usage.dailyEmailsSent,
                    bar: "bg-[#2DD4BF]",
                  },
                  {
                    label: "Business Slots",
                    metric: data.usage.businesses,
                    bar: "bg-[#8B5CF6]",
                  },
                  {
                    label: "Monthly Emails",
                    metric: data.usage.aiEmails,
                    bar: "bg-[#5B8CFF]",
                  },
                  {
                    label: "Discoveries / mo",
                    metric: data.usage.discoveryRuns,
                    bar: "bg-[#38BDF8]",
                  },
                  {
                    label: "AI Enrichments",
                    metric: data.usage.aiEnrichments,
                    bar: "bg-[#8B5CF6]",
                  },
                  {
                    label: "Products",
                    metric: data.usage.products,
                    bar: "bg-[#FBBF24]",
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="rounded-xl border border-[#263247] bg-[#0D1220] p-4"
                  >
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#718096]">
                      {item.label}
                    </p>
                    <p className="mt-1 text-lg font-semibold text-[#F1F5F9]">
                      {item.metric.used} / {item.metric.limit}
                    </p>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#151D2E]">
                      <div
                        className={`h-full rounded-full ${item.bar}`}
                        style={{ width: `${item.metric.percentUsed}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="grid gap-6 md:grid-cols-3">
              {(["FREE", "PRO", "ENTERPRISE"] as const).map((tier) => {
                const plan = data.plans[tier];
                const isCurrent =
                  isPaidActive && data.subscription.plan === tier;
                const badge =
                  tier === "FREE"
                    ? "Solo Manufacturer"
                    : tier === "PRO"
                      ? "Most Popular"
                      : "Multi-Brand Agency";

                return (
                  <div
                    key={tier}
                    className={`flex flex-col justify-between p-6 ${
                      tier === "PRO" ? "ai-surface" : "surface-card"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-lg font-semibold text-[#F1F5F9]">
                          {plan.displayName}
                        </h3>
                        <span className="rounded-full border border-[#263247] bg-[#0D1220] px-2.5 py-0.5 text-[11px] font-medium text-[#A1AEC2]">
                          {badge}
                        </span>
                      </div>

                      <p className="mt-3 text-3xl font-semibold text-[#F1F5F9]">
                        ${plan.monthlyPriceUsd.toFixed(2)}
                        <span className="text-xs font-normal text-[#718096]">
                          {" "}
                          / month
                        </span>
                      </p>
                      <p className="mt-1 text-[11px] text-[#718096]">
                        Includes 3-day free preview · 24-hour refund window
                      </p>

                      <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl border border-[#263247] bg-[#0D1220] p-3 text-center">
                        <div>
                          <p className="text-[10px] font-semibold uppercase text-[#718096]">
                            Daily Emails
                          </p>
                          <p className="text-lg font-semibold text-[#2DD4BF]">
                            {plan.dailyEmailLimit}/day
                          </p>
                        </div>
                        <div className="border-l border-[#263247]">
                          <p className="text-[10px] font-semibold uppercase text-[#718096]">
                            Businesses
                          </p>
                          <p className="text-lg font-semibold text-[#5B8CFF]">
                            {plan.maxBusinesses}
                          </p>
                        </div>
                      </div>
                    </div>

                    <ul className="mt-5 space-y-2 text-xs text-[#A1AEC2]">
                      <li>
                        ✓ Up to{" "}
                        <strong className="text-[#F1F5F9]">
                          {plan.dailyEmailLimit} outreach emails / day
                        </strong>
                      </li>
                      <li>
                        ✓ Up to{" "}
                        <strong className="text-[#F1F5F9]">
                          {plan.maxBusinesses} business
                          {plan.maxBusinesses === 1 ? "" : "es"}
                        </strong>{" "}
                        on one login ID
                      </li>
                      <li>
                        ✓ Automatic 30-day daily follow-ups until reply
                      </li>
                      <li>
                        ✓ {plan.monthlyDiscoveryRuns} automated project
                        discovery runs / mo
                      </li>
                      <li>
                        ✓ {plan.monthlyAiEnrichments} AI lead enrichments / mo
                      </li>
                      <li>
                        ✓ Up to {plan.maxProductsPerBusiness} catalog products
                        per business
                      </li>
                    </ul>

                    <button
                      type="button"
                      disabled={isCurrent || busyPlan === tier}
                      onClick={() => startCheckout(tier)}
                      className={`mt-6 w-full py-2.5 text-sm font-semibold disabled:opacity-50 ${
                        tier === "PRO" ? "btn-primary" : "btn-secondary"
                      }`}
                    >
                      {isCurrent
                        ? `Current Active Plan ($${plan.monthlyPriceUsd.toFixed(2)}/mo)`
                        : busyPlan === tier
                          ? "Opening Razorpay Checkout..."
                          : `Subscribe to ${plan.displayName} — $${plan.monthlyPriceUsd.toFixed(2)}/mo`}
                    </button>
                  </div>
                );
              })}
            </section>
          </>
        )}
      </main>
    </div>
  );
}

export default function BillingPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen p-12 text-center text-sm text-[#A1AEC2]">
          Loading billing...
        </div>
      }
    >
      <BillingContent />
    </Suspense>
  );
}
