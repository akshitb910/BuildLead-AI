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
    <div className="min-h-screen bg-[#f5f7fb] text-slate-900">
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
              className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              {busyPlan === "PORTAL" ? "Opening..." : "Manage Billing Portal"}
            </button>
          ) : undefined
        }
      />

      <main className="mx-auto max-w-7xl space-y-6 px-5 py-8 sm:px-8">
        {checkoutState === "success" && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
            Checkout completed! Your plan will activate automatically as soon as
            Stripe confirms the webhook.
          </div>
        )}
        {checkoutState === "canceled" && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800">
            Checkout was canceled — your current plan remains unchanged.
          </div>
        )}
        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
          >
            {error}
          </div>
        )}

        {loading && (
          <p className="py-12 text-center text-sm text-slate-500">
            Loading subscription details...
          </p>
        )}

        {!loading && data && (
          <>
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Current Subscription
                  </p>
                  <h2 className="mt-1 text-2xl font-bold text-slate-900">
                    {data.subscription.plan} Plan
                    <span className="ml-3 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
                      {data.subscription.status}
                    </span>
                  </h2>
                  {data.subscription.currentPeriodEnd && (
                    <p className="mt-1 text-xs text-slate-500">
                      Current period ends{" "}
                      {new Date(
                        data.subscription.currentPeriodEnd
                      ).toLocaleDateString("en-IN")}
                    </p>
                  )}
                </div>

                {!data.stripeConfigured && (
                  <span className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-800">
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
                      className="rounded-xl border border-slate-100 bg-slate-50 p-4"
                    >
                      <p className="text-xs font-semibold text-slate-500">
                        {String(label)}
                      </p>
                      <p className="mt-1 text-lg font-bold text-slate-900">
                        {m.used} / {m.limit}
                      </p>
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                        <div
                          className="h-full rounded-full bg-blue-600"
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
                    className={`flex flex-col rounded-2xl border bg-white p-6 shadow-sm ${
                      tier === "PRO"
                        ? "border-blue-600 ring-2 ring-blue-600/15"
                        : "border-slate-200"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-bold text-slate-900">
                        {tier === "FREE"
                          ? "Starter Free"
                          : tier === "PRO"
                            ? "Growth Pro"
                            : "Enterprise"}
                      </h3>
                      {isCurrent && (
                        <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">
                          Current
                        </span>
                      )}
                    </div>

                    <p className="mt-4 flex items-baseline gap-1">
                      <span className="text-3xl font-extrabold text-slate-900">
                        ${plan.monthlyPriceUsd}
                      </span>
                      <span className="text-sm text-slate-500">/ month</span>
                    </p>

                    <ul className="mt-5 flex-1 space-y-2.5 text-sm text-slate-600">
                      <li>✓ {plan.monthlyDiscoveryRuns} discovery runs / mo</li>
                      <li>✓ {plan.monthlyAiEnrichments} AI enrichments / mo</li>
                      <li>✓ {plan.monthlyAiEmails} AI outreach drafts / mo</li>
                      <li>✓ Up to {plan.maxProductsPerBusiness} products</li>
                      <li>✓ Stakeholder contact finder &amp; CSV exports</li>
                    </ul>

                    {tier === "FREE" ? (
                      <div className="mt-6 rounded-xl bg-slate-100 py-2.5 text-center text-xs font-semibold text-slate-500">
                        {isCurrent ? "Active Free Plan" : "Default Base Plan"}
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isCurrent || busyPlan === tier}
                        onClick={() => startCheckout(tier)}
                        className={`mt-6 rounded-xl px-4 py-3 text-sm font-semibold transition disabled:opacity-50 ${
                          tier === "PRO"
                            ? "bg-blue-600 text-white hover:bg-blue-700"
                            : "bg-slate-900 text-white hover:bg-slate-800"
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
        <p className="py-12 text-center text-sm text-slate-500">
          Loading billing...
        </p>
      }
    >
      <BillingContent />
    </Suspense>
  );
}
