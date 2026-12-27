import { auth } from "@/auth";
import { isStripeConfigured } from "@/src/lib/billing/stripe";
import { PLAN_LIMITS } from "@/src/lib/quotas/usage";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Pricing & Plans",
  description:
    "Transparent, server-enforced B2B project intelligence plans for manufacturers and suppliers. Compare Starter, Growth Pro, and Multi-Business Scale limits.",
  alternates: {
    canonical: "/pricing",
  },
};

export default async function PricingPage() {
  const session = await auth();
  const isSignedIn = Boolean(session?.user?.email);
  const stripeActive = isStripeConfigured();

  const tiers = [
    {
      key: "FREE" as const,
      badge: "1 Business · 20/Day",
      highlighted: false,
      description:
        "For single-brand manufacturers and suppliers starting structured project discovery and outreach.",
    },
    {
      key: "PRO" as const,
      badge: "Most Popular · 50/Day",
      highlighted: true,
      description:
        "For growing sales teams managing two brands or regional divisions with higher discovery volume.",
    },
    {
      key: "ENTERPRISE" as const,
      badge: "4 Businesses · 100/Day",
      highlighted: false,
      description:
        "For multi-brand manufacturers and distributors running high-volume B2B outreach across divisions.",
    },
  ];

  const comparisonRows = [
    {
      label: "Businesses per account",
      free: `${PLAN_LIMITS.FREE.maxBusinesses} business`,
      pro: `${PLAN_LIMITS.PRO.maxBusinesses} businesses`,
      ent: `${PLAN_LIMITS.ENTERPRISE.maxBusinesses} businesses`,
    },
    {
      label: "Products per business",
      free: `Up to ${PLAN_LIMITS.FREE.maxProductsPerBusiness}`,
      pro: `Up to ${PLAN_LIMITS.PRO.maxProductsPerBusiness}`,
      ent: `Up to ${PLAN_LIMITS.ENTERPRISE.maxProductsPerBusiness}`,
    },
    {
      label: "Project discovery runs / month",
      free: `${PLAN_LIMITS.FREE.monthlyDiscoveryRuns}`,
      pro: `${PLAN_LIMITS.PRO.monthlyDiscoveryRuns}`,
      ent: `${PLAN_LIMITS.ENTERPRISE.monthlyDiscoveryRuns}`,
    },
    {
      label: "AI lead enrichments / month",
      free: `${PLAN_LIMITS.FREE.monthlyAiEnrichments}`,
      pro: `${PLAN_LIMITS.PRO.monthlyAiEnrichments}`,
      ent: `${PLAN_LIMITS.ENTERPRISE.monthlyAiEnrichments}`,
    },
    {
      label: "Outreach emails / day (server-enforced)",
      free: `${PLAN_LIMITS.FREE.dailyEmailLimit} / day`,
      pro: `${PLAN_LIMITS.PRO.dailyEmailLimit} / day`,
      ent: `${PLAN_LIMITS.ENTERPRISE.dailyEmailLimit} / day`,
    },
    {
      label: "Separate Applications & Customer Segments",
      free: "Included",
      pro: "Included",
      ent: "Included",
    },
    {
      label: "Explainable scoring & original source URLs",
      free: "Included",
      pro: "Included",
      ent: "Included",
    },
    {
      label: "One-click unsubscribe & permanent suppression",
      free: "Included",
      pro: "Included",
      ent: "Included",
    },
  ];

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3.5 sm:px-8">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className="h-4 w-4"
                stroke="currentColor"
                strokeWidth="2.2"
                aria-hidden="true"
              >
                <path
                  d="M3 21V9l9-6 9 6v12h-6v-7h-6v7H3Z"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <span className="text-base font-bold tracking-tight text-slate-900">
              BuildLead <span className="text-blue-600">AI</span>
            </span>
          </Link>

          <nav className="flex items-center gap-5 text-sm font-medium text-slate-600">
            <Link href="/" className="hidden hover:text-slate-900 sm:inline">
              Product
            </Link>
            <Link href="/contact" className="hidden hover:text-slate-900 sm:inline">
              Contact
            </Link>
            <Link
              href={isSignedIn ? "/dashboard" : "/login"}
              className="btn-primary px-4 py-2 text-xs sm:text-sm"
            >
              {isSignedIn ? "Open Dashboard" : "Start Free"}
            </Link>
          </nav>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-5 py-14 sm:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-blue-600">
            {stripeActive ? "Subscription Plans" : "Beta & Planned Pricing"}
          </p>
          <h1 className="mt-2.5 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Simple, server-enforced plans
          </h1>
          <p className="mt-3 text-sm leading-6 text-slate-600 sm:text-base">
            Every allowance below is enforced directly on our backend so usage
            is predictable and transparent.
          </p>

          {!stripeActive && (
            <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-900">
              <strong>Beta Access Notice:</strong> Online card checkout is not
              yet active. No payment card is collected today. Sign in to use
              Starter limits right away, or{" "}
              <Link href="/contact?topic=plan-access" className="font-semibold text-blue-700 underline">
                request higher-tier access
              </Link>
              .
            </div>
          )}
        </div>

        <div className="mt-10 grid gap-6 lg:grid-cols-3">
          {tiers.map((tier) => {
            const plan = PLAN_LIMITS[tier.key];
            return (
              <div
                key={tier.key}
                className={`surface-card flex flex-col p-6 ${
                  tier.highlighted ? "border-blue-500 ring-1 ring-blue-500" : ""
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-slate-900">
                    {plan.displayName}
                  </h2>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      tier.highlighted
                        ? "bg-blue-50 text-blue-700"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {tier.badge}
                  </span>
                </div>

                <p className="mt-2 text-xs leading-5 text-slate-600">
                  {tier.description}
                </p>

                <div className="mt-5 flex items-baseline gap-1.5">
                  <span className="text-3xl font-bold text-slate-900">
                    ${plan.monthlyPriceUsd.toFixed(2)}
                  </span>
                  <span className="text-xs text-slate-500">
                    /month {!stripeActive && "(planned)"}
                  </span>
                </div>

                <ul className="mt-5 flex-1 space-y-2 text-sm text-slate-700">
                  <li>
                    ✓ Up to {plan.maxBusinesses}{" "}
                    {plan.maxBusinesses === 1 ? "business" : "businesses"}
                  </li>
                  <li>✓ Up to {plan.maxProductsPerBusiness} products / business</li>
                  <li>✓ {plan.monthlyDiscoveryRuns} discovery runs / month</li>
                  <li>✓ Up to {plan.dailyEmailLimit} outreach emails / day</li>
                  <li>✓ {plan.monthlyAiEnrichments} AI enrichments / month</li>
                </ul>

                <Link
                  href={
                    isSignedIn
                      ? "/dashboard"
                      : !stripeActive && tier.key !== "FREE"
                        ? `/contact?topic=plan-access&plan=${tier.key}`
                        : "/login"
                  }
                  className={`mt-6 py-2.5 text-center text-sm ${
                    tier.highlighted ? "btn-primary" : "btn-secondary"
                  }`}
                >
                  {isSignedIn
                    ? "Manage in Dashboard"
                    : stripeActive
                      ? `Choose ${plan.displayName}`
                      : tier.key === "FREE"
                        ? "Start Free Beta"
                        : `Request ${plan.displayName}`}
                </Link>
              </div>
            );
          })}
        </div>

        {/* COMPARISON TABLE */}
        <div className="mt-14">
          <h2 className="text-center text-xl font-bold text-slate-900">
            Full Plan &amp; Quota Comparison
          </h2>
          <div className="surface-card mt-6 overflow-x-auto">
            <table className="w-full min-w-[600px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-3">Capability / Limit</th>
                  <th className="px-5 py-3 text-slate-900">
                    {PLAN_LIMITS.FREE.displayName}
                  </th>
                  <th className="px-5 py-3 text-blue-700">
                    {PLAN_LIMITS.PRO.displayName}
                  </th>
                  <th className="px-5 py-3 text-slate-900">
                    {PLAN_LIMITS.ENTERPRISE.displayName}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-slate-700">
                {comparisonRows.map((row) => (
                  <tr key={row.label} className="hover:bg-slate-50">
                    <td className="px-5 py-3 font-medium text-slate-900">
                      {row.label}
                    </td>
                    <td className="px-5 py-3">{row.free}</td>
                    <td className="px-5 py-3 font-medium text-blue-700">
                      {row.pro}
                    </td>
                    <td className="px-5 py-3">{row.ent}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </main>
  );
}
