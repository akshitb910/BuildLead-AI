import { auth } from "@/auth";
import PublicFooter from "@/components/layout/PublicFooter";
import PublicHeader from "@/components/layout/PublicHeader";
import { PLAN_LIMITS } from "@/src/lib/quotas/usage";
import {
  ArrowRight,
  Check,
  ExternalLink,
  Layers,
  Radar,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "BuildLead AI — Find the Projects. Discover the Buyers.",
  description:
    "BuildLead AI automatically discovers relevant B2B projects, matches them with your products, and researches publicly available business contacts.",
  alternates: { canonical: "/" },
};

const ILLUSTRATIVE_OPPORTUNITIES = [
  {
    project: "420-Key Luxury Resort & Convention Expansion",
    category: "Hospitality",
    location: "Goa, India",
    stage: "Under Construction",
    score: 91,
    contact: "Procurement Lead (Public source)",
  },
  {
    project: "Multi-Specialty Hospital Wing — 300 Beds",
    category: "Healthcare",
    location: "Bengaluru, India",
    stage: "Tender / Design",
    score: 84,
    contact: "Project Director (Public source)",
  },
  {
    project: "Grade-A Commercial IT Park — Phase II",
    category: "Commercial",
    location: "Pune, India",
    stage: "Approved",
    score: 79,
    contact: "VP Development (Public source)",
  },
];

const PLANS_PREVIEW = [
  {
    key: "FREE" as const,
    name: PLAN_LIMITS.FREE.displayName,
    price: `$${PLAN_LIMITS.FREE.monthlyPriceUsd.toFixed(2)}`,
    summary: `${PLAN_LIMITS.FREE.maxBusinesses} business · ${PLAN_LIMITS.FREE.dailyEmailLimit} emails/day · ${PLAN_LIMITS.FREE.monthlyDiscoveryRuns} discovery runs/mo`,
  },
  {
    key: "PRO" as const,
    name: PLAN_LIMITS.PRO.displayName,
    price: `$${PLAN_LIMITS.PRO.monthlyPriceUsd.toFixed(2)}`,
    featured: true,
    summary: `${PLAN_LIMITS.PRO.maxBusinesses} businesses · ${PLAN_LIMITS.PRO.dailyEmailLimit} emails/day · ${PLAN_LIMITS.PRO.monthlyDiscoveryRuns} discovery runs/mo`,
  },
  {
    key: "ENTERPRISE" as const,
    name: PLAN_LIMITS.ENTERPRISE.displayName,
    price: `$${PLAN_LIMITS.ENTERPRISE.monthlyPriceUsd.toFixed(2)}`,
    summary: `${PLAN_LIMITS.ENTERPRISE.maxBusinesses} businesses · ${PLAN_LIMITS.ENTERPRISE.dailyEmailLimit} emails/day · ${PLAN_LIMITS.ENTERPRISE.monthlyDiscoveryRuns} discovery runs/mo`,
  },
];

const FAQS = [
  {
    q: "How does BuildLead AI match projects to my products?",
    a: "You define each product with separate Applications (where/how it is used) and Customer Segments (who specifies or buys it). Every discovered project is scored transparently against your catalog with written explanations.",
  },
  {
    q: "Does BuildLead AI fabricate contacts or auto-email prospects without approval?",
    a: "Never. Contact research only extracts publicly available business information with original source URLs, distinguishes MX checks from verified delivery, and keeps outreach drafts approval-based with permanent bounce and unsubscribe suppression.",
  },
  {
    q: "How does background discovery work when I close the app?",
    a: "When you enable Automation on a business, BuildLead AI runs a durable PostgreSQL job queue triggered on a server schedule—discovering projects, matching products, and researching public contacts in the background.",
  },
  {
    q: "How do trials, billing, and refunds work?",
    a: `Every new account starts with a 3-day free preview—no card required upfront. After preview, choose Starter ($${PLAN_LIMITS.FREE.monthlyPriceUsd.toFixed(2)}/mo), Growth Pro ($${PLAN_LIMITS.PRO.monthlyPriceUsd.toFixed(2)}/mo), or Multi-Business Scale ($${PLAN_LIMITS.ENTERPRISE.monthlyPriceUsd.toFixed(2)}/mo) via UPI, Indian cards, or international USD cards, backed by a 24-hour full refund window.`,
  },
];

export default async function HomePage() {
  const session = await auth();
  const isSignedIn = Boolean(session?.user?.email);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "BuildLead AI",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web, Android",
    url: "https://buildlead.akshitb.com",
    description:
      "AI-powered B2B project intelligence, product-to-project matching, and public business contact research platform.",
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#080B14] text-[#F1F5F9]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <PublicHeader isSignedIn={isSignedIn} />

      <main className="animate-page-in flex-1">
        {/* HERO */}
        <section className="relative overflow-hidden border-b border-[#263247]/70">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 mx-auto h-72 max-w-4xl rounded-full bg-[radial-gradient(ellipse_at_center,rgba(91,140,255,0.16)_0%,rgba(139,92,246,0.08)_45%,transparent_72%)] blur-3xl"
          />

          <div className="relative mx-auto max-w-6xl px-5 pb-16 pt-16 sm:px-8 sm:pb-24 sm:pt-24">
            <div className="mx-auto max-w-3xl text-center">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#263247] bg-[#111827]/90 px-3.5 py-1 text-xs font-medium text-[#A1AEC2]">
                <Sparkles className="h-3.5 w-3.5 text-[#8B5CF6]" />
                <span>AI Project Intelligence for B2B Manufacturers &amp; Suppliers</span>
              </div>

              <h1 className="mt-6 text-4xl font-semibold tracking-tight text-[#F1F5F9] sm:text-5xl lg:text-[3.35rem] lg:leading-[1.08]">
                Find the projects.{" "}
                <span className="bg-gradient-to-r from-[#5B8CFF] via-[#38BDF8] to-[#8B5CF6] bg-clip-text text-transparent">
                  Discover the buyers.
                </span>{" "}
                Build your pipeline.
              </h1>

              <p className="mx-auto mt-5 max-w-2xl text-base leading-7 text-[#A1AEC2] sm:text-lg">
                BuildLead AI automatically discovers relevant B2B construction,
                hospitality, industrial, and infrastructure projects, matches
                them against your product catalog, and researches publicly
                available business contacts.
              </p>

              <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                <Link
                  href={isSignedIn ? "/dashboard" : "/login"}
                  className="btn-primary px-6 py-3 text-sm"
                >
                  {isSignedIn ? "Open Workspace" : "Start Free"}
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <a
                  href="#how-it-works"
                  className="btn-secondary px-6 py-3 text-sm"
                >
                  See How It Works
                </a>
              </div>
            </div>

            {/* PRODUCT PREVIEW */}
            <div className="surface-elevated mx-auto mt-14 max-w-5xl overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#263247] bg-[#0D1220] px-5 py-3">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#263247]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#263247]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#263247]" />
                  <span className="ml-2 text-xs font-medium text-[#A1AEC2]">
                    Workspace Preview · Opportunities &amp; Product Match
                  </span>
                </div>
                <span className="rounded-full border border-[#8B5CF6]/30 bg-[#8B5CF6]/10 px-2.5 py-0.5 text-[11px] font-medium text-[#C4B5FD]">
                  Illustrative Example
                </span>
              </div>

              <div className="grid divide-y divide-[#263247] lg:grid-cols-12 lg:divide-x lg:divide-y-0">
                <div className="overflow-x-auto lg:col-span-7">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#263247] bg-[#0D1220]/70 text-[11px] font-medium uppercase tracking-wider text-[#718096]">
                      <tr>
                        <th className="px-4 py-3">Project</th>
                        <th className="px-4 py-3">Stage</th>
                        <th className="px-4 py-3 text-right">Match</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#263247]/70">
                      {ILLUSTRATIVE_OPPORTUNITIES.map((item, idx) => (
                        <tr
                          key={item.project}
                          className={
                            idx === 0
                              ? "bg-[#5B8CFF]/[0.07]"
                              : "transition-colors hover:bg-[#151D2E]"
                          }
                        >
                          <td className="px-4 py-3.5">
                            <p className="font-medium text-[#F1F5F9]">
                              {item.project}
                            </p>
                            <p className="mt-0.5 text-[11px] text-[#718096]">
                              {item.category} · {item.location}
                            </p>
                          </td>
                          <td className="px-4 py-3.5 text-[#A1AEC2]">
                            {item.stage}
                          </td>
                          <td className="px-4 py-3.5 text-right">
                            <span className="inline-flex rounded-full border border-[#2DD4BF]/30 bg-[#2DD4BF]/10 px-2.5 py-0.5 font-semibold text-[#2DD4BF]">
                              {item.score}%
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="ai-surface m-4 p-4 lg:col-span-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#C4B5FD]">
                      <Sparkles className="h-3.5 w-3.5 text-[#8B5CF6]" />
                      Match Explanation
                    </span>
                    <span className="text-xs font-semibold text-[#34D399]">
                      91 / 100
                    </span>
                  </div>

                  <p className="mt-2.5 text-sm font-semibold text-[#F1F5F9]">
                    Porcelain Tiles · Commercial Flooring
                  </p>
                  <p className="mt-1 text-xs leading-5 text-[#A1AEC2]">
                    Matched configured Customer Segment{" "}
                    <span className="font-medium text-[#F1F5F9]">Hotels</span>{" "}
                    and Application{" "}
                    <span className="font-medium text-[#F1F5F9]">
                      Commercial Interiors
                    </span>{" "}
                    from the project scope.
                  </p>

                  <div className="mt-4 space-y-2 border-t border-[#263247] pt-3 text-[11px] text-[#A1AEC2]">
                    <div className="flex items-center justify-between">
                      <span>Source Provenance</span>
                      <span className="inline-flex items-center gap-1 text-[#38BDF8]">
                        Public article URL <ExternalLink className="h-3 w-3" />
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Contact Status</span>
                      <span className="text-[#F1F5F9]">
                        Publicly sourced · Approval required
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* HOW IT WORKS */}
        <section
          id="how-it-works"
          className="mx-auto max-w-6xl px-5 py-16 sm:px-8 sm:py-20"
        >
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#5B8CFF]">
              How It Works
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-[#F1F5F9] sm:text-3xl">
              Three focused steps from catalog to qualified buyers
            </h2>
          </div>

          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {[
              {
                icon: Layers,
                step: "01",
                title: "Define Products & Segments",
                desc: "Add your products with separate Applications (where they are used) and Customer Segments (who specifies or buys them), plus target regions.",
              },
              {
                icon: Radar,
                step: "02",
                title: "Discover & Match Projects",
                desc: "Run manual or scheduled background discovery across public project announcements. Every opportunity is deduplicated and scored transparently.",
              },
              {
                icon: Users,
                step: "03",
                title: "Research Contacts & Approve Outreach",
                desc: "Find publicly listed business contacts with source URLs, generate tailored AI drafts, and explicitly approve every outbound email.",
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="surface-card surface-interactive p-6"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#263247] bg-[#0D1220] text-[#5B8CFF]">
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="font-mono text-xs text-[#718096]">
                      {item.step}
                    </span>
                  </div>
                  <h3 className="mt-5 text-base font-semibold text-[#F1F5F9]">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-[#A1AEC2]">
                    {item.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* TRUST & SAFEGUARDS */}
        <section className="border-y border-[#263247]/70 bg-[#0D1220]/60">
          <div className="mx-auto max-w-6xl px-5 py-16 sm:px-8">
            <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-5">
                <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#2DD4BF]">
                  <ShieldCheck className="h-4 w-4" />
                  <span>Trust &amp; Outreach Safeguards</span>
                </div>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight text-[#F1F5F9]">
                  Built for responsible B2B intelligence
                </h2>
                <p className="mt-3 text-sm leading-6 text-[#A1AEC2]">
                  Every project record preserves its source URL, every contact
                  labels its verification level honestly, and automated
                  discovery never sends prospect emails without your explicit
                  approval.
                </p>
              </div>

              <div className="grid gap-3.5 sm:grid-cols-2 lg:col-span-7">
                {[
                  "Original source URLs saved on every discovered project",
                  "Publicly sourced contacts distinguished from MX checks",
                  "Approval-first email drafts with one-click unsubscribe",
                  "Permanent suppression on bounces, complaints & opt-outs",
                ].map((point) => (
                  <div
                    key={point}
                    className="surface-card flex items-start gap-3 p-4 text-sm text-[#F1F5F9]"
                  >
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#34D399]" />
                    <span>{point}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* PRICING PREVIEW */}
        <section className="mx-auto max-w-6xl px-5 py-16 sm:px-8 sm:py-20">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#5B8CFF]">
                Transparent Pricing · Currently Free Beta
              </p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-[#F1F5F9] sm:text-3xl">
                Simple plans with server-enforced quotas
              </h2>
            </div>
            <Link
              href="/pricing"
              className="btn-secondary px-4 py-2 text-xs"
            >
              Compare Full Plans
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {PLANS_PREVIEW.map((plan) => (
              <div
                key={plan.key}
                className={`p-6 ${
                  plan.featured ? "ai-surface" : "surface-card"
                }`}
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-semibold text-[#F1F5F9]">
                    {plan.name}
                  </h3>
                  {plan.featured && (
                    <span className="rounded-full border border-[#5B8CFF]/40 bg-[#5B8CFF]/15 px-2.5 py-0.5 text-[11px] font-medium text-[#93C5FD]">
                      Popular
                    </span>
                  )}
                </div>
                <p className="mt-3 text-3xl font-semibold tracking-tight text-[#F1F5F9]">
                  {plan.price}
                  <span className="text-sm font-normal text-[#718096]">
                    /month
                  </span>
                </p>
                <p className="mt-2 text-xs leading-5 text-[#A1AEC2]">
                  {plan.summary}
                </p>
                <Link
                  href="/pricing"
                  className={`mt-5 w-full py-2.5 text-xs ${
                    plan.featured ? "btn-primary" : "btn-secondary"
                  }`}
                >
                  View Plan Details
                </Link>
              </div>
            ))}
          </div>
        </section>

        {/* FAQ */}
        <section className="border-t border-[#263247]/70 bg-[#0D1220]/40">
          <div className="mx-auto max-w-4xl px-5 py-16 sm:px-8">
            <h2 className="text-2xl font-semibold tracking-tight text-[#F1F5F9]">
              Frequently Asked Questions
            </h2>
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              {FAQS.map((item) => (
                <div key={item.q} className="surface-card p-5">
                  <h3 className="text-sm font-semibold text-[#F1F5F9]">
                    {item.q}
                  </h3>
                  <p className="mt-2 text-xs leading-6 text-[#A1AEC2]">
                    {item.a}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}