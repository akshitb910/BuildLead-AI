import { auth } from "@/auth";
import PublicFooter from "@/components/layout/PublicFooter";
import PublicHeader from "@/components/layout/PublicHeader";
import { PLAN_LIMITS } from "@/src/lib/quotas/usage";
import { Check, Info } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "Compare BuildLead AI plans (Starter, Growth Pro, Multi-Business Scale) with transparent server-enforced quotas and honest Free Beta status.",
  alternates: { canonical: "/pricing" },
};

const TIERS = [
  {
    key: "FREE" as const,
    name: PLAN_LIMITS.FREE.displayName,
    price: `$${PLAN_LIMITS.FREE.monthlyPriceUsd.toFixed(2)}`,
    badge: "Planned Tier",
    description:
      "For single-brand manufacturers validating project discovery and product-to-project matching.",
    features: [
      `${PLAN_LIMITS.FREE.maxBusinesses} business profile`,
      `${PLAN_LIMITS.FREE.monthlyDiscoveryRuns} discovery runs / month`,
      `${PLAN_LIMITS.FREE.dailyEmailLimit} approved emails / day`,
      `${PLAN_LIMITS.FREE.monthlyAiEmails} AI email drafts / month`,
      `${PLAN_LIMITS.FREE.monthlyAiEnrichments} AI enrichments / month`,
      "Public contact research with source URLs",
    ],
  },
  {
    key: "PRO" as const,
    name: PLAN_LIMITS.PRO.displayName,
    price: `$${PLAN_LIMITS.PRO.monthlyPriceUsd.toFixed(2)}`,
    badge: "Most Popular",
    featured: true,
    description:
      "For growing B2B sales teams tracking regional projects across two product lines or brands.",
    features: [
      `Up to ${PLAN_LIMITS.PRO.maxBusinesses} business profiles`,
      `${PLAN_LIMITS.PRO.monthlyDiscoveryRuns} discovery runs / month`,
      `${PLAN_LIMITS.PRO.dailyEmailLimit} approved emails / day`,
      `${PLAN_LIMITS.PRO.monthlyAiEmails} AI email drafts / month`,
      `${PLAN_LIMITS.PRO.monthlyAiEnrichments} AI enrichments / month`,
      "Scheduled background discovery & daily summaries",
    ],
  },
  {
    key: "ENTERPRISE" as const,
    name: PLAN_LIMITS.ENTERPRISE.displayName,
    price: `$${PLAN_LIMITS.ENTERPRISE.monthlyPriceUsd.toFixed(2)}`,
    badge: "Multi-Brand",
    description:
      "For multi-division suppliers and distributors managing up to four distinct businesses.",
    features: [
      `Up to ${PLAN_LIMITS.ENTERPRISE.maxBusinesses} business profiles`,
      `${PLAN_LIMITS.ENTERPRISE.monthlyDiscoveryRuns} discovery runs / month`,
      `${PLAN_LIMITS.ENTERPRISE.dailyEmailLimit} approved emails / day`,
      `${PLAN_LIMITS.ENTERPRISE.monthlyAiEmails} AI email drafts / month`,
      `${PLAN_LIMITS.ENTERPRISE.monthlyAiEnrichments} AI enrichments / month`,
      "Priority background queue & full CSV exports",
    ],
  },
];

export default async function PricingPage() {
  const session = await auth();
  const isSignedIn = Boolean(session?.user?.email);

  return (
    <div className="flex min-h-screen flex-col bg-[#080B14] text-[#F1F5F9]">
      <PublicHeader isSignedIn={isSignedIn} />

      <main className="animate-page-in mx-auto w-full max-w-6xl flex-1 px-5 py-14 sm:px-8 sm:py-20">
        <div className="mx-auto max-w-2xl text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#5B8CFF]/35 bg-[#5B8CFF]/10 px-3 py-1 text-xs font-medium text-[#93C5FD]">
            Free Beta · Planned Pricing
          </span>
          <h1 className="mt-4 text-3xl font-semibold tracking-tight text-[#F1F5F9] sm:text-4xl">
            Transparent plans aligned with server quotas
          </h1>
          <p className="mt-3 text-sm leading-6 text-[#A1AEC2] sm:text-base">
            Every allowance below matches the exact server-side limits enforced
            in BuildLead AI. Online checkout is not enabled during beta—start
            free or contact us for higher volume.
          </p>
        </div>

        <div className="mt-8 flex items-start gap-3 rounded-xl border border-[#38BDF8]/25 bg-[#0D1220] p-4 text-xs leading-5 text-[#A1AEC2]">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#38BDF8]" />
          <p>
            <strong className="text-[#F1F5F9]">Beta Billing Notice:</strong>{" "}
            Stripe checkout is currently disabled (`stripeBilling: false`). No
            credit card is collected, and no user is billed automatically. Paid
            subscriptions will require explicit opt-in when billing launches.
          </p>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {TIERS.map((tier) => (
            <div
              key={tier.key}
              className={`flex flex-col p-6 ${
                tier.featured ? "ai-surface" : "surface-card"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-semibold text-[#F1F5F9]">
                  {tier.name}
                </h2>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                    tier.featured
                      ? "border border-[#5B8CFF]/40 bg-[#5B8CFF]/15 text-[#93C5FD]"
                      : "border border-[#263247] bg-[#0D1220] text-[#A1AEC2]"
                  }`}
                >
                  {tier.badge}
                </span>
              </div>

              <p className="mt-4 text-4xl font-semibold tracking-tight text-[#F1F5F9]">
                {tier.price}
                <span className="text-sm font-normal text-[#718096]">
                  /month
                </span>
              </p>
              <p className="mt-2 text-xs leading-5 text-[#A1AEC2]">
                {tier.description}
              </p>

              <ul className="mt-6 flex-1 space-y-2.5 border-t border-[#263247] pt-5 text-xs text-[#F1F5F9]">
                {tier.features.map((feat) => (
                  <li key={feat} className="flex items-start gap-2.5">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#34D399]" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-6 flex flex-col gap-2">
                <Link
                  href={isSignedIn ? "/dashboard" : "/login"}
                  className={`w-full py-2.5 text-xs ${
                    tier.featured ? "btn-primary" : "btn-secondary"
                  }`}
                >
                  {isSignedIn ? "Open Workspace" : "Start Free Beta"}
                </Link>
                <Link
                  href="/contact"
                  className="text-center text-[11px] font-medium text-[#A1AEC2] transition-colors hover:text-[#F1F5F9]"
                >
                  Request Early Access / Sales →
                </Link>
              </div>
            </div>
          ))}
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}
