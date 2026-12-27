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
    {
      label: "BuildLead Personal AI Chat",
      free: "Included",
      pro: "Included",
      ent: "Included",
    },
  ];

  return (
    <main className="min-h-screen text-slate-100">
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#050811]/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 sm:px-8">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-sky-400 text-white shadow-lg shadow-blue-600/20">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className="h-5 w-5"
                stroke="currentColor"
                strokeWidth="2.1"
                aria-hidden="true"
              >
                <path
                  d="M3 21V9l9-6 9 6v12h-6v-7h-6v7H3Z"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <span className="text-lg font-bold tracking-tight text-white">
              BuildLead <span className="text-sky-400">AI</span>
            </span>
          </Link>

          <nav className="flex items-center gap-4 text-sm font-medium text-slate-300">
            <Link href="/" className="hidden transition hover:text-white sm:inline">
              Home
            </Link>
            <Link href="/contact" className="hidden transition hover:text-white sm:inline">
              Contact
            </Link>
            <Link
              href={isSignedIn ? "/dashboard" : "/login"}
              className="btn-primary-pro rounded-xl px-4 py-2 text-xs font-semibold text-white sm:text-sm"
            >
              {isSignedIn ? "Open Dashboard →" : "Sign In →"}
            </Link>
          </nav>
        </div>
      </header>

      <section className="mx-auto max-w-7xl px-5 py-16 sm:px-8 lg:py-20">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sky-400">
            {stripeActive ? "Subscription Plans" : "Beta & Planned Pricing"}
          </p>
          <h1 className="mt-3 text-4xl font-bold tracking-[-0.03em] text-white sm:text-5xl">
            Simple, server-enforced plans for B2B suppliers
          </h1>
          <p className="mt-4 text-base leading-7 text-slate-300">
            Every limit below — businesses, products, monthly discovery runs,
            and daily email caps — is enforced directly on our backend so usage
            is predictable and transparent.
          </p>

          {!stripeActive && (
            <div className="mt-6 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-5 py-3.5 text-left text-xs leading-6 text-amber-100 sm:text-center">
              <strong className="text-amber-200">
                Beta Access Notice — Online Card Checkout Not Yet Active:
              </strong>{" "}
              Prices shown below are planned monthly tiers. No payment card is
              collected today. You can sign in to test Starter workspace limits
              right now, or{" "}
              <Link href="/contact?topic=plan-access" className="font-semibold text-sky-300 underline">
                request higher-tier access from our team
              </Link>
              .
            </div>
          )}
        </div>

        <div className="mt-12 grid gap-6 lg:grid-cols-3">
          {tiers.map((tier) => {
            const plan = PLAN_LIMITS[tier.key];
            return (
              <div
                key={tier.key}
                className={`card-elevated flex flex-col rounded-2xl p-7 ${
                  tier.highlighted ? "ring-1 ring-sky-400/50" : ""
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-lg font-bold text-white">
                    {plan.displayName}
                  </h2>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      tier.highlighted
                        ? "bg-sky-500/20 text-sky-300"
                        : "bg-white/[0.06] text-slate-300"
                    }`}
                  >
                    {tier.badge}
                  </span>
                </div>

                <p className="mt-2.5 text-xs leading-5 text-slate-400">
                  {tier.description}
                </p>

                <div className="mt-5 flex items-baseline gap-1.5">
                  <span className="text-4xl font-bold tracking-tight text-white">
                    ${plan.monthlyPriceUsd.toFixed(2)}
                  </span>
                  <span className="text-sm text-slate-400">
                    /month {!stripeActive && "(planned)"}
                  </span>
                </div>

                <ul className="mt-6 flex-1 space-y-2.5 text-sm text-slate-300">
                  <li className="flex items-center gap-2.5">
                    <span className="text-emerald-400">✓</span>
                    Up to {plan.maxBusinesses}{" "}
                    {plan.maxBusinesses === 1 ? "business" : "businesses"}
                  </li>
                  <li className="flex items-center gap-2.5">
                    <span className="text-emerald-400">✓</span>
                    Up to {plan.maxProductsPerBusiness} products per business
                  </li>
                  <li className="flex items-center gap-2.5">
                    <span className="text-emerald-400">✓</span>
                    {plan.monthlyDiscoveryRuns} discovery runs / month
                  </li>
                  <li className="flex items-center gap-2.5">
                    <span className="text-emerald-400">✓</span>
                    Up to {plan.dailyEmailLimit} outreach emails / day
                  </li>
                  <li className="flex items-center gap-2.5">
                    <span className="text-emerald-400">✓</span>
                    {plan.monthlyAiEnrichments} AI lead enrichments / month
                  </li>
                </ul>

                <div className="mt-7 space-y-2">
                  <Link
                    href={
                      isSignedIn
                        ? "/dashboard"
                        : !stripeActive && tier.key !== "FREE"
                          ? `/contact?topic=plan-access&plan=${tier.key}`
                          : "/login"
                    }
                    className={`block rounded-xl px-4 py-3 text-center text-sm font-semibold transition ${
                      tier.highlighted
                        ? "btn-primary-pro text-white"
                        : "border border-white/[0.14] bg-white/[0.05] text-white hover:bg-white/[0.1]"
                    }`}
                  >
                    {isSignedIn
                      ? "Manage in Dashboard →"
                      : stripeActive
                        ? `Choose ${plan.displayName} →`
                        : tier.key === "FREE"
                          ? "Start Free Beta Workspace →"
                          : `Request ${plan.displayName} Access →`}
                  </Link>
                </div>
              </div>
            );
          })}
        </div>

        {/* FULL SERVER-ENFORCED FEATURE COMPARISON */}
        <div className="mt-16">
          <h2 className="text-center text-2xl font-bold text-white">
            Full Plan &amp; Quota Comparison
          </h2>
          <p className="mt-2 text-center text-sm text-slate-400">
            Exact figures enforced by BuildLead AI&apos;s backend quota engine.
          </p>

          <div className="card-elevated mt-8 overflow-x-auto rounded-2xl">
            <table className="w-full min-w-[600px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-white/[0.08] bg-white/[0.03] text-xs uppercase tracking-wider text-slate-400">
                  <th className="px-5 py-3.5 font-semibold">Capability / Limit</th>
                  <th className="px-5 py-3.5 font-semibold text-white">
                    {PLAN_LIMITS.FREE.displayName}
                  </th>
                  <th className="px-5 py-3.5 font-semibold text-sky-300">
                    {PLAN_LIMITS.PRO.displayName}
                  </th>
                  <th className="px-5 py-3.5 font-semibold text-white">
                    {PLAN_LIMITS.ENTERPRISE.displayName}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-slate-300">
                {comparisonRows.map((row) => (
                  <tr key={row.label} className="hover:bg-white/[0.02]">
                    <td className="px-5 py-3.5 font-medium text-slate-200">
                      {row.label}
                    </td>
                    <td className="px-5 py-3.5">{row.free}</td>
                    <td className="px-5 py-3.5 font-medium text-sky-200">
                      {row.pro}
                    </td>
                    <td className="px-5 py-3.5">{row.ent}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <footer className="border-t border-white/[0.06] bg-[#04070f]/85 py-8">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 text-xs text-slate-500 sm:px-8">
          <p className="text-slate-400">BuildLead AI — Transparent B2B Project Intelligence</p>
          <div className="flex flex-wrap gap-5">
            <Link href="/" className="hover:text-slate-200">Home</Link>
            <Link href="/contact" className="hover:text-slate-200">Contact &amp; Support</Link>
            <Link href="/privacy" className="hover:text-slate-200">Privacy</Link>
            <Link href="/terms" className="hover:text-slate-200">Terms</Link>
          </div>
        </div>
      </footer>
    </main>
  );
}
