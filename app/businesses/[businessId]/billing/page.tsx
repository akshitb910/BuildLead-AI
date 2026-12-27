"use client";

import BusinessHeader from "@/components/layout/BusinessHeader";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

type PlanLimit = {
  tier: "FREE" | "PRO" | "ENTERPRISE";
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
  subscription: {
    plan: "FREE" | "PRO" | "ENTERPRISE";
    status: string;
    stripeCustomerId: string | null;
    currentPeriodEnd: string | null;
  };
  usage: {
    plan: "FREE" | "PRO" | "ENTERPRISE";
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
  plans: Record<"FREE" | "PRO" | "ENTERPRISE", PlanLimit>;
  stripeConfigured: boolean;
};

function BillingContent() {
  const params = useParams<{ businessId: string }>();
  const searchParams = useSearchParams();
  const businessId = String(params.businessId);
  const checkoutState = searchParams.get("checkout");

  const [data, setData] = useState<BillingData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyPlan, setBusyPlan] = useState<string | null>(null);
  const [error, setError] = useState("");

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

  async function startCheckout(plan: "PRO" | "ENTERPRISE") {
    setBusyPlan(plan);
    setError("");
    try {
      const res = await fetch(`/api/businesses/${businessId}/billing`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Checkout failed");
      if (json.url) {
        window.location.assign(json.url);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Checkout failed");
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

  return (
    <div className="min-h-screen bg-[#080d18] text-slate-100">
      <BusinessHeader
        businessId={businessId}
        title="Plans & Billing"
        subtitle="Scale your daily automated email volume (20 / 50 / 100 emails per day) and business slots (1 / 2 / 4 businesses per account)."
        action={
          data?.subscription.stripeCustomerId ? (
            <button
              type="button"
              onClick={openPortal}
              disabled={busyPlan === "PORTAL"}
              className="rounded-xl border border-slate-700/80 bg-slate-800/80 px-4 py-2.5 text-sm font-semibold text-slate-200 transition hover:bg-slate-700/80 disabled:opacity-50"
            >
              {busyPlan === "PORTAL" ? "Opening..." : "Manage Billing Portal"}
            </button>
          ) : undefined
        }
      />

      <main className="mx-auto max-w-7xl space-y-6 px-5 py-8 sm:px-8">
        {checkoutState === "success" && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm font-medium text-emerald-300">
            Checkout completed! Your plan will activate automatically as soon as
            Stripe confirms the webhook.
          </div>
        )}
        {checkoutState === "canceled" && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm font-medium text-amber-300">
            Checkout was canceled — your current plan remains unchanged.
          </div>
        )}
        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm font-medium text-red-300"
          >
            {error}
          </div>
        )}

        {loading && (
          <p className="py-12 text-center text-sm text-slate-400">
            Loading subscription details...
          </p>
        )}

        {!loading && data && (
          <>
            <section className="card-elevated rounded-2xl p-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Current Subscription
                  </p>
                  <h2 className="mt-1 text-2xl font-bold text-white">
                    {data.usage.planDisplayName || data.subscription.plan} Plan
                    <span className="ml-3 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-300">
                      {data.subscription.status}
                    </span>
                  </h2>
                  <p className="mt-1 text-xs font-semibold text-cyan-300">
                    {data.usage.dailyEmailLimit} emails / day · Up to{" "}
                    {data.usage.maxBusinesses} business
                    {data.usage.maxBusinesses === 1 ? "" : "es"} on your account
                  </p>
                  {data.subscription.currentPeriodEnd && (
                    <p className="mt-1 text-xs text-slate-400">
                      Current period ends{" "}
                      {new Date(
                        data.subscription.currentPeriodEnd
                      ).toLocaleDateString("en-IN")}
                    </p>
                  )}
                </div>

                {!data.stripeConfigured && (
                  <span className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs font-medium text-amber-300">
                    Add STRIPE_SECRET_KEY + STRIPE_PRICE_PRO / ENTERPRISE in
                    Vercel to activate live card checkout
                  </span>
                )}
              </div>

              <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
                {[
                  {
                    label: "Today's Emails",
                    metric: data.usage.dailyEmailsSent,
                    bar: "from-emerald-400 to-cyan-400",
                  },
                  {
                    label: "Business Slots",
                    metric: data.usage.businesses,
                    bar: "from-indigo-400 to-violet-500",
                  },
                  {
                    label: "Monthly Emails",
                    metric: data.usage.aiEmails,
                    bar: "from-blue-500 to-cyan-500",
                  },
                  {
                    label: "Discoveries / mo",
                    metric: data.usage.discoveryRuns,
                    bar: "from-blue-500 to-indigo-500",
                  },
                  {
                    label: "AI Enrichments",
                    metric: data.usage.aiEnrichments,
                    bar: "from-violet-500 to-fuchsia-500",
                  },
                  {
                    label: "Products",
                    metric: data.usage.products,
                    bar: "from-amber-400 to-orange-500",
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="rounded-xl border border-slate-800 bg-slate-900/70 p-4"
                  >
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      {item.label}
                    </p>
                    <p className="mt-1 text-lg font-bold text-white">
                      {item.metric.used} / {item.metric.limit}
                    </p>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full rounded-full bg-gradient-to-r ${item.bar}`}
                        style={{ width: `${item.metric.percentUsed}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="grid gap-6 lg:grid-cols-3">
              {(["FREE", "PRO", "ENTERPRISE"] as const).map((tier) => {
                const plan = data.plans[tier];
                const isCurrent = data.subscription.plan === tier;
                return (
                  <div
                    key={tier}
                    className={`card-elevated flex flex-col rounded-2xl p-6 ${
                      tier === "PRO"
                        ? "border-blue-500/60 ring-1 ring-blue-500/30"
                        : tier === "ENTERPRISE"
                          ? "border-cyan-500/40"
                          : ""
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-bold text-white">
                        {plan.displayName}
                      </h3>
                      {isCurrent ? (
                        <span className="rounded-full border border-emerald-500/35 bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-300">
                          Current Plan
                        </span>
                      ) : tier === "PRO" ? (
                        <span className="rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 px-3 py-1 text-xs font-bold text-white">
                          Most Popular
                        </span>
                      ) : tier === "ENTERPRISE" ? (
                        <span className="rounded-full border border-cyan-500/35 bg-cyan-500/15 px-3 py-1 text-xs font-bold text-cyan-300">
                          Max Scale
                        </span>
                      ) : null}
                    </div>

                    <p className="mt-4 flex items-baseline gap-1">
                      <span className="text-4xl font-extrabold text-white">
                        ${plan.monthlyPriceUsd.toFixed(2)}
                      </span>
                      <span className="text-sm text-slate-400">/ month</span>
                    </p>

                    <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-center">
                      <div>
                        <p className="text-xl font-extrabold text-cyan-300">
                          {plan.dailyEmailLimit}
                        </p>
                        <p className="text-[11px] font-semibold text-slate-400">
                          Emails / Day
                        </p>
                      </div>
                      <div className="border-l border-slate-800">
                        <p className="text-xl font-extrabold text-emerald-300">
                          {plan.maxBusinesses}
                        </p>
                        <p className="text-[11px] font-semibold text-slate-400">
                          Business{plan.maxBusinesses === 1 ? "" : "es"}
                        </p>
                      </div>
                    </div>

                    <ul className="mt-5 flex-1 space-y-2.5 text-sm text-slate-300">
                      <li>
                        ✓{" "}
                        <strong className="text-white">
                          {plan.dailyEmailLimit} emails / day
                        </strong>{" "}
                        ({plan.monthlyAiEmails.toLocaleString()} / month)
                      </li>
                      <li>
                        ✓{" "}
                        <strong className="text-white">
                          Up to {plan.maxBusinesses} business
                          {plan.maxBusinesses === 1 ? "" : "es"}
                        </strong>{" "}
                        on one login ID
                      </li>
                      <li>
                        ✓ 30-day automatic daily follow-ups (auto-stops on
                        reply)
                      </li>
                      <li>
                        ✓ LinkedIn &amp; web Brand Decision-Maker Finder
                      </li>
                      <li>
                        ✓ {plan.monthlyDiscoveryRuns} automated project
                        discovery runs / mo
                      </li>
                      <li>
                        ✓ {plan.monthlyAiEnrichments} Gemini AI lead enrichments
                        / mo
                      </li>
                      <li>
                        ✓ Up to {plan.maxProductsPerBusiness} catalog products
                        per business
                      </li>
                    </ul>

                    {tier === "FREE" ? (
                      <div className="mt-6 rounded-xl border border-slate-800 bg-slate-900/70 py-2.5 text-center text-xs font-semibold text-slate-400">
                        {isCurrent
                          ? "Active Starter Plan ($9.99/mo)"
                          : "Starter Plan ($9.99/mo)"}
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isCurrent || busyPlan === tier}
                        onClick={() => startCheckout(tier)}
                        className={`mt-6 rounded-xl px-4 py-3 text-sm font-semibold transition disabled:opacity-50 ${
                          tier === "PRO"
                            ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-lg shadow-blue-600/25 hover:from-blue-500 hover:to-indigo-500"
                            : "bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-lg shadow-cyan-600/20 hover:brightness-110"
                        }`}
                      >
                        {isCurrent
                          ? "Current Plan"
                          : busyPlan === tier
                            ? "Redirecting to Stripe..."
                            : `Upgrade to ${plan.displayName} (${plan.dailyEmailLimit}/day · ${plan.maxBusinesses} Biz)`}
                      </button>
                    )}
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
        <div className="min-h-screen bg-[#080d18] py-12 text-center text-sm text-slate-400">
          Loading billing...
        </div>
      }
    >
      <BillingContent />
    </Suspense>
  );
}
