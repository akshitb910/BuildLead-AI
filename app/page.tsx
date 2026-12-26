import { auth } from "@/auth";
import { PLAN_LIMITS } from "@/src/lib/quotas/usage";
import Link from "next/link";

export default async function HomePage() {
  let isSignedIn = false;
  try {
    const session = await auth();
    isSignedIn = Boolean(session?.user?.email);
  } catch {
    isSignedIn = false;
  }

  return (
    <div className="min-h-screen bg-[#f5f7fb] text-slate-900">
      {/* TOP NAV */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 sm:px-8">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white shadow-md shadow-blue-200">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className="h-5 w-5"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path
                  d="M3 21V9l9-6 9 6v12h-6v-7h-6v7H3Z"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <span className="text-lg font-bold tracking-tight text-slate-900">
              BuildLead <span className="text-blue-600">AI</span>
            </span>
          </Link>

          <nav className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex">
            <a href="#workflow" className="hover:text-slate-900">
              How it works
            </a>
            <a href="#features" className="hover:text-slate-900">
              Capabilities
            </a>
            <a href="#pricing" className="hover:text-slate-900">
              Pricing
            </a>
          </nav>

          <div className="flex items-center gap-3">
            {isSignedIn ? (
              <Link
                href="/dashboard"
                className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700"
              >
                Open Dashboard →
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="hidden rounded-xl px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 sm:inline-block"
                >
                  Sign in
                </Link>
                <Link
                  href="/login"
                  className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700"
                >
                  Start Free →
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* HERO */}
      <section className="bg-grid-subtle relative overflow-hidden border-b border-slate-200 bg-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 h-96 w-[760px] -translate-x-1/2 rounded-full bg-gradient-to-r from-blue-500/15 via-indigo-500/15 to-sky-400/15 blur-3xl"
        />
        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-5 py-16 sm:px-8 lg:grid-cols-12 lg:py-24">
          <div className="lg:col-span-6">
            <span className="inline-flex items-center gap-2 rounded-full border border-blue-200/80 bg-blue-50/90 px-3.5 py-1 text-xs font-semibold text-blue-700 shadow-xs">
              <span className="h-2 w-2 rounded-full bg-blue-600" />
              Firecrawl v2 + Gemini AI · B2B Project Intelligence
            </span>

            <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl lg:text-[54px] lg:leading-[1.08]">
              Turn upcoming projects into{" "}
              <span className="bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">
                qualified B2B pipeline
              </span>
            </h1>

            <p className="mt-5 max-w-xl text-base leading-7 text-slate-600 sm:text-lg">
              BuildLead AI discovers real commercial, hospitality, healthcare,
              residential, and infrastructure projects across the web, matches
              them to your exact products &amp; customer segments, finds
              official contacts, and drafts personalized outreach emails.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                href={isSignedIn ? "/dashboard" : "/login"}
                className="rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-blue-600/20 transition hover:from-blue-700 hover:to-indigo-700"
              >
                {isSignedIn
                  ? "Go to your workspace →"
                  : "Get started free with Google"}
              </Link>
              <a
                href="#workflow"
                className="rounded-xl border border-slate-200 bg-white px-6 py-3.5 text-sm font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
              >
                See how it works
              </a>
            </div>

            <div className="mt-8 flex flex-wrap gap-5 text-xs font-semibold text-slate-500">
              <span>✓ Live Firecrawl v2 discovery</span>
              <span>✓ Gemini AI lead intelligence</span>
              <span>✓ Human-approved outreach</span>
            </div>
          </div>

          {/* LIVE PRODUCT PREVIEW CARD */}
          <div className="lg:col-span-6">
            <div className="rounded-3xl border border-slate-200 bg-[#f5f7fb] p-5 shadow-xl shadow-slate-200/70 sm:p-6">
              <div className="flex items-center justify-between border-b border-slate-200 pb-4">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-blue-600">
                    Discovered &amp; Enriched Opportunity
                  </p>
                  <h2 className="mt-1 text-lg font-bold text-slate-900">
                    Grand Horizon 280-Key Luxury Hotel
                  </h2>
                  <p className="text-xs text-slate-500">
                    Bengaluru · Hospitality / Hotel · Tendering · Est. ₹450 Cr
                  </p>
                </div>
                <div className="rounded-2xl bg-emerald-50 px-4 py-2.5 text-center text-emerald-700">
                  <p className="text-2xl font-extrabold leading-none">94%</p>
                  <p className="mt-1 text-[10px] font-bold uppercase">Match</p>
                </div>
              </div>

              <div className="mt-4 space-y-2.5">
                <div className="rounded-xl border border-emerald-100 bg-white p-3.5 text-xs">
                  <p className="font-bold text-slate-800">
                    Why BuildLead AI matched this project
                  </p>
                  <ul className="mt-2 space-y-1 text-emerald-700">
                    <li>✓ Product match: Porcelain Tiles (Application: Flooring)</li>
                    <li>✓ Customer segment match: Hotels</li>
                    <li>✓ Location matches target: Bengaluru</li>
                    <li>✓ Active procurement stage: Tendering</li>
                  </ul>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs">
                    <p className="font-bold uppercase tracking-wider text-slate-400">
                      Stakeholder Identified
                    </p>
                    <p className="mt-1.5 font-semibold text-slate-900">
                      Horizon Hospitality Developers
                    </p>
                    <p className="text-slate-500">
                      Procurement · Public contact verified
                    </p>
                  </div>
                  <div className="rounded-xl border border-violet-200 bg-violet-50/50 p-3.5 text-xs">
                    <p className="font-bold uppercase tracking-wider text-violet-600">
                      AI Outreach Draft Ready
                    </p>
                    <p className="mt-1.5 font-semibold text-slate-900">
                      Porcelain Tiles supply for Grand Horizon
                    </p>
                    <p className="text-violet-700">
                      Saved as draft · Awaiting your approval
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* WORKFLOW */}
      <section id="workflow" className="mx-auto max-w-7xl px-5 py-20 sm:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-wider text-blue-600">
            End-to-End Revenue Workflow
          </p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
            From raw project news to personalized outreach in four steps
          </h2>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              step: "01",
              title: "Configure Catalog & Segments",
              desc: "Define products with separate Applications (where used) and Customer Segments (who buys/specifies), plus target locations and keywords.",
            },
            {
              step: "02",
              title: "Discover & Deduplicate",
              desc: "Run on-demand or scheduled Firecrawl web discovery to extract upcoming capex, hotel, hospital, and commercial projects with cached sources.",
            },
            {
              step: "03",
              title: "Score & Enrich Intelligence",
              desc: "Rank every project with explainable match reasons, extract budget/timeline/materials, and locate official stakeholder contacts.",
            },
            {
              step: "04",
              title: "Draft & Launch Outreach",
              desc: "Generate tailored B2B emails per opportunity or in bulk campaigns, edit every draft, and approve before sending or export to CSV.",
            },
          ].map((item) => (
            <div
              key={item.step}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
            >
              <span className="inline-block rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700">
                STEP {item.step}
              </span>
              <h3 className="mt-4 text-lg font-bold text-slate-900">
                {item.title}
              </h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                {item.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* FEATURES */}
      <section
        id="features"
        className="border-y border-slate-200 bg-white py-20"
      >
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-wider text-blue-600">
              Built for Manufacturers &amp; B2B Suppliers
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
              Everything your commercial sales team needs in one workspace
            </h2>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {[
              {
                title: "Precision Segment Matching",
                body: "Never confuse product applications with buyers again. Score leads against both how your product is used and who specifies it.",
              },
              {
                title: "Automated Contact Finder",
                body: "Search official company websites with Firecrawl to pull published procurement, sales, and project office contacts with full source URLs.",
              },
              {
                title: "Scheduled Auto-Discovery",
                body: "Configure daily or weekly discovery schedules and get notified automatically when high-relevance projects (70%+ fit) appear.",
              },
              {
                title: "Human-in-the-Loop AI Emails",
                body: "Generate personalized drafts referencing the project budget, stage, and your matching products — always reviewed and approved before sending.",
              },
              {
                title: "Campaigns & CSV Export",
                body: "Group qualified leads into targeted outreach campaigns, generate drafts in bulk, or export clean CSVs directly into your CRM.",
              },
              {
                title: "Multi-Tenant Security & Audit Logs",
                body: "Strict per-business data isolation, Google OAuth, monthly usage quotas, and complete audit trails for every discovery and email.",
              },
            ].map((feat) => (
              <div
                key={feat.title}
                className="rounded-2xl border border-slate-200 bg-[#f5f7fb]/60 p-6"
              >
                <h3 className="text-base font-bold text-slate-900">
                  {feat.title}
                </h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">
                  {feat.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* PRICING */}
      <section id="pricing" className="mx-auto max-w-7xl px-5 py-20 sm:px-8">
        <div className="text-center">
          <p className="text-xs font-bold uppercase tracking-wider text-blue-600">
            Simple SaaS Pricing
          </p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
            Start free, scale as your pipeline grows
          </h2>
          <p className="mx-auto mt-2 max-w-xl text-sm text-slate-500">
            Every plan includes Google OAuth, explainable matching, source
            traceability, and CSV exports.
          </p>
        </div>

        <div className="mt-12 grid gap-6 lg:grid-cols-3">
          {(
            [
              {
                tier: "FREE" as const,
                name: "Starter",
                badge: "Free Forever",
                highlight: false,
                cta: "Start Free",
              },
              {
                tier: "PRO" as const,
                name: "Growth Pro",
                badge: "Most Popular",
                highlight: true,
                cta: "Start with Pro",
              },
              {
                tier: "ENTERPRISE" as const,
                name: "Enterprise",
                badge: "High Volume",
                highlight: false,
                cta: "Upgrade to Enterprise",
              },
            ] as const
          ).map((card) => {
            const limits = PLAN_LIMITS[card.tier];
            return (
              <div
                key={card.tier}
                className={`flex flex-col rounded-2xl border p-7 shadow-sm ${
                  card.highlight
                    ? "border-blue-600 bg-white ring-2 ring-blue-600/15"
                    : "border-slate-200 bg-white"
                }`}
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-bold text-slate-900">
                    {card.name}
                  </h3>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold ${
                      card.highlight
                        ? "bg-blue-600 text-white"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {card.badge}
                  </span>
                </div>

                <p className="mt-5 flex items-baseline gap-1">
                  <span className="text-4xl font-extrabold text-slate-900">
                    ${limits.monthlyPriceUsd}
                  </span>
                  <span className="text-sm text-slate-500">/ month</span>
                </p>

                <ul className="mt-6 flex-1 space-y-3 text-sm text-slate-600">
                  <li>
                    ✓ <strong>{limits.monthlyDiscoveryRuns}</strong> web
                    discovery runs / mo
                  </li>
                  <li>
                    ✓ <strong>{limits.monthlyAiEnrichments}</strong> AI lead
                    enrichments / mo
                  </li>
                  <li>
                    ✓ <strong>{limits.monthlyAiEmails}</strong> AI outreach
                    email drafts / mo
                  </li>
                  <li>
                    ✓ Up to <strong>{limits.maxProductsPerBusiness}</strong>{" "}
                    catalog products
                  </li>
                  <li>✓ Stakeholder contact finder &amp; CSV export</li>
                  <li>✓ Scheduled auto-discovery &amp; campaigns</li>
                </ul>

                <Link
                  href={isSignedIn ? "/dashboard" : "/login"}
                  className={`mt-8 block rounded-xl px-5 py-3 text-center text-sm font-semibold transition ${
                    card.highlight
                      ? "bg-blue-600 text-white hover:bg-blue-700"
                      : "border border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100"
                  }`}
                >
                  {isSignedIn ? "Manage in Dashboard" : card.cta}
                </Link>
              </div>
            );
          })}
        </div>
      </section>

      {/* FOOTER */}
      <footer className="border-t border-slate-200 bg-white py-10">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 text-xs text-slate-500 sm:px-8">
          <p className="font-semibold text-slate-700">
            BuildLead AI · B2B Project Intelligence &amp; Sales Outreach
          </p>
          <div className="flex items-center gap-5">
            <Link href="/login" className="hover:text-slate-900">
              Sign in
            </Link>
            <Link href="/dashboard" className="hover:text-slate-900">
              Dashboard
            </Link>
            <a href="/api/health" className="hover:text-slate-900">
              System Status
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}