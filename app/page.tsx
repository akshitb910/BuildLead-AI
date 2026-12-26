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
    <div className="min-h-screen bg-[#080d18] text-slate-100">
      {/* TOP NAV */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#080d18]/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 sm:px-8">
          <Link href="/" className="group flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 via-indigo-500 to-cyan-500 text-white shadow-lg shadow-blue-500/30 transition group-hover:scale-105">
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
            <span className="text-lg font-extrabold tracking-tight text-white">
              BuildLead{" "}
              <span className="bg-gradient-to-r from-blue-400 to-cyan-300 bg-clip-text text-transparent">
                AI
              </span>
            </span>
          </Link>

          <nav className="hidden items-center gap-7 text-sm font-medium text-slate-400 md:flex">
            <a href="#workflow" className="transition hover:text-white">
              How it works
            </a>
            <a href="#features" className="transition hover:text-white">
              Capabilities
            </a>
            <a href="#pricing" className="transition hover:text-white">
              Pricing
            </a>
          </nav>

          <div className="flex items-center gap-3">
            {isSignedIn ? (
              <Link
                href="/dashboard"
                className="rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-blue-600/25 transition hover:brightness-110"
              >
                Open Dashboard →
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="hidden rounded-xl px-4 py-2 text-sm font-semibold text-slate-300 transition hover:bg-slate-800/80 hover:text-white sm:inline-block"
                >
                  Sign in
                </Link>
                <Link
                  href="/login"
                  className="rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-blue-600/30 transition hover:brightness-110"
                >
                  Start Free →
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* HERO */}
      <section className="bg-grid-subtle relative overflow-hidden border-b border-slate-800/80">
        <div
          aria-hidden="true"
          className="animate-pulse-glow pointer-events-none absolute -top-24 left-1/4 h-[420px] w-[520px] rounded-full bg-blue-600/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="animate-float-slow pointer-events-none absolute right-0 top-10 h-[360px] w-[460px] rounded-full bg-indigo-600/20 blur-3xl"
        />

        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-5 py-16 sm:px-8 lg:grid-cols-12 lg:py-24">
          <div className="lg:col-span-6">
            <span className="inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/10 px-3.5 py-1 text-xs font-semibold text-blue-300">
              <span className="h-2 w-2 animate-pulse rounded-full bg-cyan-400" />
              Single-ID Subscription · Hands-Free B2B AI Autopilot
            </span>

            <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-[54px] lg:leading-[1.08]">
              Explain your business once.{" "}
              <span className="bg-gradient-to-r from-blue-400 via-indigo-400 to-cyan-300 bg-clip-text text-transparent">
                Our AI finds clients &amp; sends emails.
              </span>
            </h1>

            <p className="mt-5 max-w-xl text-base leading-7 text-slate-300 sm:text-lg">
              One subscription ID powers one dedicated business autopilot. Tell
              BuildLead AI your industry, who you aspire to be like, your exact
              target clients, goals, and email demands — and our AI
              automatically discovers projects, pulls responsible decision-maker
              emails, writes custom pitches, and sends outreach hands-free.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                href={isSignedIn ? "/dashboard" : "/login"}
                className="rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-600 px-6 py-3.5 text-sm font-semibold text-white shadow-xl shadow-blue-600/30 transition hover:brightness-110"
              >
                {isSignedIn
                  ? "Open Your AI Autopilot →"
                  : "Activate Your AI Autopilot →"}
              </Link>
              <a
                href="#workflow"
                className="rounded-xl border border-slate-700 bg-slate-900/70 px-6 py-3.5 text-sm font-semibold text-slate-200 transition hover:border-slate-500 hover:bg-slate-800"
              >
                See how it works
              </a>
            </div>

            <div className="mt-8 flex flex-wrap gap-5 text-xs font-semibold text-slate-400">
              <span className="text-emerald-400">✓ 1 dedicated business per ID</span>
              <span className="text-blue-400">✓ Auto decision-maker emails</span>
              <span className="text-violet-400">✓ Set-and-forget AI outreach</span>
            </div>
          </div>

          {/* LIVE GLASS PRODUCT PREVIEW CARD */}
          <div className="lg:col-span-6">
            <div className="card-elevated relative rounded-3xl p-5 sm:p-6">
              <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                <div>
                  <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-cyan-400">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                    Autopilot Cycle · Gemini-Verified Lead
                  </p>
                  <h2 className="mt-1 text-lg font-bold text-white">
                    Grand Horizon 280-Key Luxury Hotel
                  </h2>
                  <p className="text-xs text-slate-400">
                    Bengaluru · Hospitality / Hotel · Tendering · Est. ₹450 Cr
                  </p>
                </div>
                <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/15 px-4 py-2.5 text-center text-emerald-300">
                  <p className="text-2xl font-extrabold leading-none">94%</p>
                  <p className="mt-1 text-[10px] font-bold uppercase">Match</p>
                </div>
              </div>

              <div className="mt-4 space-y-3">
                <div className="rounded-xl border border-emerald-500/20 bg-slate-950/60 p-3.5 text-xs">
                  <p className="font-bold text-slate-200">
                    Why BuildLead AI matched this project
                  </p>
                  <ul className="mt-2 space-y-1.5 text-emerald-300">
                    <li>✓ Product match: Porcelain Tiles (Application: Flooring)</li>
                    <li>✓ Customer segment match: Hotels</li>
                    <li>✓ Location matches target: Bengaluru</li>
                    <li>✓ Active procurement stage: Tendering</li>
                  </ul>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 text-xs">
                    <p className="font-bold uppercase tracking-wider text-slate-400">
                      Responsible Contact Found
                    </p>
                    <p className="mt-1.5 font-semibold text-white">
                      Horizon Hospitality Developers
                    </p>
                    <p className="text-cyan-300">
                      procurement@horizonhotels.in
                    </p>
                  </div>
                  <div className="rounded-xl border border-violet-500/30 bg-violet-500/10 p-3.5 text-xs">
                    <p className="font-bold uppercase tracking-wider text-violet-300">
                      Custom AI Email Dispatched
                    </p>
                    <p className="mt-1.5 font-semibold text-white">
                      Porcelain Tiles supply for Grand Horizon
                    </p>
                    <p className="text-emerald-300">
                      Customized to your brief &amp; offer · Sent on Autopilot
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
          <p className="text-xs font-bold uppercase tracking-wider text-blue-400">
            Set-and-Forget Revenue Workflow
          </p>
          <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-white">
            Configure your business blueprint once. Let AI run daily.
          </h2>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              step: "01",
              title: "Complete Your Business Blueprint",
              desc: "Elaborate your industry, role-model benchmarks, products, customer segments, target cities, goals, and custom email demands once.",
            },
            {
              step: "02",
              title: "Automatic High-Volume Discovery",
              desc: "Firecrawl v2 + Gemini continuously scan the web for real upcoming projects matching your criteria while filtering out market reports.",
            },
            {
              step: "03",
              title: "Auto-Find Responsible Contacts",
              desc: "AI enriches project budgets & stakeholders, then automatically discovers official procurement and project decision-maker emails.",
            },
            {
              step: "04",
              title: "Custom AI Emails on Autopilot",
              desc: "Gemini writes tailored outreach following your exact offers and tone, then auto-sends on schedule or saves drafts per your preference.",
            },
          ].map((item) => (
            <div key={item.step} className="card-elevated rounded-2xl p-6">
              <span className="inline-block rounded-lg border border-blue-500/30 bg-blue-500/10 px-2.5 py-1 text-xs font-bold text-blue-300">
                STEP {item.step}
              </span>
              <h3 className="mt-4 text-lg font-bold text-white">{item.title}</h3>
              <p className="mt-2 text-sm leading-6 text-slate-400">
                {item.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* FEATURES */}
      <section
        id="features"
        className="border-y border-slate-800/80 bg-[#0b1222]/80 py-20"
      >
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-wider text-cyan-400">
              Built for Manufacturers &amp; B2B Suppliers
            </p>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-white">
              Everything your commercial sales team needs in one command center
            </h2>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {[
              {
                title: "Deep Client & Segment Profiling",
                body: "Capture exact client types, deal sizes, preferred stages, decision-maker roles, and separate product applications from customer segments.",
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
                body: "Generate personalized Gemini drafts referencing project budget, stage, and matching products — always reviewed before sending.",
              },
              {
                title: "Campaigns & CRM CSV Export",
                body: "Group qualified leads into targeted outreach campaigns, generate drafts in bulk, or export clean CSVs into your CRM.",
              },
              {
                title: "Multi-Tenant Security & Audit Logs",
                body: "Strict per-business data isolation, Google OAuth, per-business plan quotas, and complete audit trails for every run.",
              },
            ].map((feat) => (
              <div key={feat.title} className="card-elevated rounded-2xl p-6">
                <h3 className="text-base font-bold text-white">{feat.title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-400">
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
          <p className="text-xs font-bold uppercase tracking-wider text-blue-400">
            Simple SaaS Pricing
          </p>
          <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-white">
            Start free, scale as your pipeline grows
          </h2>
          <p className="mx-auto mt-2 max-w-xl text-sm text-slate-400">
            Every plan includes Google OAuth, detailed Client ICP matching,
            source traceability, and CSV exports.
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
                className={`card-elevated flex flex-col rounded-2xl p-7 ${
                  card.highlight ? "ring-2 ring-blue-500/70" : ""
                }`}
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-bold text-white">{card.name}</h3>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold ${
                      card.highlight
                        ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white"
                        : "bg-slate-800 text-slate-300"
                    }`}
                  >
                    {card.badge}
                  </span>
                </div>

                <p className="mt-5 flex items-baseline gap-1">
                  <span className="text-4xl font-extrabold text-white">
                    ${limits.monthlyPriceUsd}
                  </span>
                  <span className="text-sm text-slate-400">/ month</span>
                </p>

                <ul className="mt-6 flex-1 space-y-3 text-sm text-slate-300">
                  <li>
                    ✓ <strong>1 dedicated business</strong> per subscription ID
                  </li>
                  <li>
                    ✓ <strong>{limits.monthlyDiscoveryRuns}</strong> automated
                    discovery runs / mo
                  </li>
                  <li>
                    ✓ <strong>{limits.monthlyAiEnrichments}</strong> Gemini lead
                    enrichments / mo
                  </li>
                  <li>
                    ✓ <strong>{limits.monthlyAiEmails}</strong> customized AI
                    outreach emails / mo
                  </li>
                  <li>✓ Auto decision-maker email finder &amp; hands-free Autopilot</li>
                  <li>
                    ✓ Up to <strong>{limits.maxProductsPerBusiness}</strong>{" "}
                    catalog products &amp; CSV exports
                  </li>
                </ul>

                <Link
                  href={isSignedIn ? "/dashboard" : "/login"}
                  className={`mt-8 block rounded-xl px-5 py-3 text-center text-sm font-semibold transition ${
                    card.highlight
                      ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-lg shadow-blue-600/25 hover:brightness-110"
                      : "border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800"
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
      <footer className="border-t border-slate-800/80 bg-[#060a13] py-10">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 text-xs text-slate-500 sm:px-8">
          <p className="font-semibold text-slate-300">
            BuildLead AI · B2B Project Intelligence &amp; Sales Outreach
          </p>
          <div className="flex items-center gap-5">
            <Link href="/login" className="hover:text-white">
              Sign in
            </Link>
            <Link href="/dashboard" className="hover:text-white">
              Dashboard
            </Link>
            <a href="/api/health" className="hover:text-white">
              System Status
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}