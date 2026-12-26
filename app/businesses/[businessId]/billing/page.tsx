"use client";

import BusinessHeader from "@/components/layout/BusinessHeader";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

type PlanLimit = {
  tier: "FREE" | "PRO" | "ENTERPRISE";
  monthlyDiscoveryRuns: number;
  monthlyAiEnrichments: number;
  monthlyAiEmails: number;
  maxProductsPerBusiness: number;
  monthlyPriceUsd: number;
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
    discoveryRuns: { used: number; limit: number; percentUsed: number };
    aiEnrichments: { used: number; limit: number; percentUsed: number };
    aiEmails: { used: number; limit: number; percentUsed: number };
    products: { used: number; limit: number; percentUsed: number };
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
        subtitle="Manage your BuildLead AI subscription tier, monthly usage quotas, and Stripe billing."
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
                    {data.subscription.plan} Plan
                    <span className="ml-3 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-300">
                      {data.subscription.status}
                    </span>
                  </h2>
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

              <div className="mt-6 grid gap-4 sm:grid-cols-4">
                {[
                  ["Discoveries", data.usage.discoveryRuns],
                  ["AI Enrichments", data.usage.aiEnrichments],
                  ["AI Emails", data.usage.aiEmails],
                  ["Products", data.usage.products],
                ].map(([label, metric]) => {
                  const m = metric as {
                    used: number;
                    limit: number;
                    percentUsed: number;
                  };
                  return (
                    <div
                      key={String(label)}
                      className="rounded-xl border border-slate-800 bg-slate-900/70 p-4"
                    >
                      <p className="text-xs font-semibold text-slate-400">
                        {String(label)}
                      </p>
                      <p className="mt-1 text-lg font-bold text-white">
                        {m.used} / {m.limit}
                      </p>
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-blue-500 to-indigo-500"
                          style={{ width: `${m.percentUsed}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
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
                        : ""
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-bold text-white">
                        {tier === "FREE"
                          ? "Starter Free"
                          : tier === "PRO"
                            ? "Growth Pro"
                            : "Enterprise"}
                      </h3>
                      {isCurrent && (
                        <span className="rounded-full border border-blue-500/30 bg-blue-500/15 px-3 py-1 text-xs font-bold text-blue-300">
                          Current
                        </span>
                      )}
                    </div>

                    <p className="mt-4 flex items-baseline gap-1">
                      <span className="text-3xl font-extrabold text-white">
                        ${plan.monthlyPriceUsd}
                      </span>
                      <span className="text-sm text-slate-400">/ month</span>
                    </p>

                    <ul className="mt-5 flex-1 space-y-2.5 text-sm text-slate-300">
                      <li>✓ 1 dedicated business profile per subscription ID</li>
                      <li>✓ {plan.monthlyDiscoveryRuns} automated discovery runs / mo</li>
                      <li>✓ {plan.monthlyAiEnrichments} Gemini lead enrichments / mo</li>
                      <li>✓ {plan.monthlyAiEmails} customized AI outreach emails / mo</li>
                      <li>✓ Auto decision-maker email finder &amp; hands-free Autopilot</li>
                      <li>✓ Up to {plan.maxProductsPerBusiness} products &amp; CSV exports</li>
                    </ul>

                    {tier === "FREE" ? (
                      <div className="mt-6 rounded-xl border border-slate-800 bg-slate-900/70 py-2.5 text-center text-xs font-semibold text-slate-400">
                        {isCurrent ? "Active Free Plan" : "Default Base Plan"}
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isCurrent || busyPlan === tier}
                        onClick={() => startCheckout(tier)}
                        className={`mt-6 rounded-xl px-4 py-3 text-sm font-semibold transition disabled:opacity-50 ${
                          tier === "PRO"
                            ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-lg shadow-blue-600/25 hover:from-blue-500 hover:to-indigo-500"
                            : "border border-slate-700 bg-slate-800 text-white hover:bg-slate-700"
                        }`}
                      >
                        {isCurrent
                          ? "Current Plan"
                          : busyPlan === tier
                            ? "Redirecting to Stripe..."
                            : `Upgrade to ${tier === "PRO" ? "Pro" : "Enterprise"}`}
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
