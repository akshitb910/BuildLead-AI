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
                  Get Started →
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
              Universal Multi-Industry B2B AI · 20 / 50 / 100 Emails Per Day
            </span>

            <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-[54px] lg:leading-[1.08]">
              Explain your business once.{" "}
              <span className="bg-gradient-to-r from-blue-400 via-indigo-400 to-cyan-300 bg-clip-text text-transparent">
                Our AI finds decision-makers &amp; sends emails daily.
              </span>
            </h1>

            <p className="mt-5 max-w-xl text-base leading-7 text-slate-300 sm:text-lg">
              Choose your daily sending scale — from 1 business (20 emails/day)
              up to 4 businesses (100 emails/day). BuildLead AI discovers active
              projects, finds the exact responsible leader on LinkedIn &amp;
              company websites, writes custom pitches, and runs 30-day daily
              follow-ups automatically until they reply.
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
                href="#pricing"
                className="rounded-xl border border-slate-700 bg-slate-900/70 px-6 py-3.5 text-sm font-semibold text-slate-200 transition hover:border-slate-500 hover:bg-slate-800"
              >
                View 20 / 50 / 100 Daily Plans
              </a>
            </div>

            <div className="mt-8 flex flex-wrap gap-5 text-xs font-semibold text-slate-400">
              <span className="text-emerald-400">✓ 20 / 50 / 100 emails per day</span>
              <span className="text-blue-400">✓ LinkedIn &amp; Web Person Finder</span>
              <span className="text-violet-400">✓ 30-day auto follow-ups</span>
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
              desc: "Works for any B2B industry: define your role-model benchmarks, products/services, customer segments, target cities, goals, and custom email demands.",
            },
            {
              step: "02",
              title: "Automatic High-Volume Discovery",
              desc: "Firecrawl v2 + Gemini continuously scan the web for real upcoming projects matching your criteria while filtering out market reports.",
            },
            {
              step: "03",
              title: "LinkedIn & Web Person Finder",
              desc: "Enter any brand and department — 3-pass AI lookup discovers the responsible decision-maker on LinkedIn plus verified public emails and phone numbers.",
            },
            {
              step: "04",
              title: "30-Day Daily Follow-Up Autopilot",
              desc: "Gemini writes tailored pitches and follows up every day for up to 30 days, automatically pausing the instant the recipient replies.",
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
              Built for Every B2B Industry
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
                title: "Brand Decision-Maker Finder",
                body: "Search LinkedIn profiles, official company pages, and public web sources to locate the exact responsible person, email ID, and phone number.",
              },
              {
                title: "30-Day Daily Follow-Ups",
                body: "Automatically sends fresh, non-repetitive daily follow-ups for up to 30 days and stops immediately when the buyer replies.",
              },
              {
                title: "Outbox & Reply Analytics Board",
                body: "Inspect complete copies of every sent email, delivery status, reply rate, follow-up progress (Day X/30), and inbound replies.",
              },
              {
                title: "Multi-Business Scale Plans",
                body: "Run 1 business (20 emails/day), 2 businesses (50 emails/day), or 4 businesses (100 emails/day) seamlessly from a single account.",
              },
              {
                title: "Multi-Tenant Security & Audit Logs",
                body: "Strict per-business data isolation, Google OAuth, daily email quota enforcement, and complete audit trails for every run.",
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
            Simple Daily-Volume SaaS Pricing
          </p>
          <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-white">
            Scale by daily emails &amp; businesses on your account
          </h2>
          <p className="mx-auto mt-2 max-w-xl text-sm text-slate-400">
            Every plan includes LinkedIn &amp; web decision-maker search, 30-day
            daily follow-ups, full email analytics board, and hands-free AI
            Autopilot.
          </p>
        </div>

        <div className="mt-12 grid gap-6 lg:grid-cols-3">
          {(
            [
              {
                tier: "FREE" as const,
                badge: "20 Emails/Day · 1 Biz",
                highlight: false,
                cta: "Start Starter ($9.99/mo)",
              },
              {
                tier: "PRO" as const,
                badge: "Most Popular · 50/Day",
                highlight: true,
                cta: "Choose Growth Pro ($19.99/mo)",
              },
              {
                tier: "ENTERPRISE" as const,
                badge: "Max Scale · 100/Day",
                highlight: false,
                cta: "Choose Scale Enterprise ($39.99/mo)",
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
                  <h3 className="text-lg font-bold text-white">
                    {limits.displayName}
                  </h3>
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
                    ${limits.monthlyPriceUsd.toFixed(2)}
                  </span>
                  <span className="text-sm text-slate-400">/ month</span>
                </p>

                <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-center">
                  <div>
                    <p className="text-xl font-extrabold text-cyan-300">
                      {limits.dailyEmailLimit}
                    </p>
                    <p className="text-[11px] font-semibold text-slate-400">
                      Emails / Day
                    </p>
                  </div>
                  <div className="border-l border-slate-800">
                    <p className="text-xl font-extrabold text-emerald-300">
                      {limits.maxBusinesses}
                    </p>
                    <p className="text-[11px] font-semibold text-slate-400">
                      Business{limits.maxBusinesses === 1 ? "" : "es"}
                    </p>
                  </div>
                </div>

                <ul className="mt-6 flex-1 space-y-3 text-sm text-slate-300">
                  <li>
                    ✓{" "}
                    <strong className="text-white">
                      {limits.dailyEmailLimit} emails / day
                    </strong>{" "}
                    ({limits.monthlyAiEmails.toLocaleString()} / month)
                  </li>
                  <li>
                    ✓{" "}
                    <strong className="text-white">
                      Up to {limits.maxBusinesses} business
                      {limits.maxBusinesses === 1 ? "" : "es"}
                    </strong>{" "}
                    per subscription ID
                  </li>
                  <li>
                    ✓ LinkedIn &amp; web Brand Decision-Maker Finder
                  </li>
                  <li>
                    ✓ 30-day automatic daily follow-ups (stops on reply)
                  </li>
                  <li>
                    ✓ <strong>{limits.monthlyDiscoveryRuns}</strong> automated
                    discovery runs / mo
                  </li>
                  <li>
                    ✓ <strong>{limits.monthlyAiEnrichments}</strong> Gemini lead
                    enrichments / mo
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
                  {isSignedIn ? "Manage Plan in Dashboard" : card.cta}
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