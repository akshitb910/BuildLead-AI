import { auth } from "@/auth";
import { PLAN_LIMITS } from "@/src/lib/quotas/usage";
import Link from "next/link";

export default async function HomePage() {
  const session = await auth();
  const isSignedIn = Boolean(session?.user?.email);

  return (
    <div className="relative min-h-screen text-slate-100">
      {/* HEADER */}
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#050811]/75 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 sm:px-8">
          <Link href="/" className="group flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-sky-400 text-white shadow-lg shadow-blue-600/25 transition duration-300 group-hover:scale-105">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className="h-5 w-5"
                stroke="currentColor"
                strokeWidth="2.1"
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

          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-8 text-sm font-medium text-slate-300 md:flex"
          >
            <a href="#workflow" className="transition hover:text-white">
              How it works
            </a>
            <a href="#channels" className="transition hover:text-white">
              Email &amp; WhatsApp
            </a>
            <a href="#pricing" className="transition hover:text-white">
              Pricing
            </a>
          </nav>

          <div className="flex items-center gap-3">
            {isSignedIn ? (
              <Link
                href="/dashboard"
                className="btn-primary-pro rounded-xl px-5 py-2.5 text-sm font-semibold text-white"
              >
                Open Dashboard →
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="hidden rounded-xl px-4 py-2 text-sm font-medium text-slate-300 transition hover:bg-white/[0.06] hover:text-white sm:inline-block"
                >
                  Sign in
                </Link>
                <Link
                  href="/login"
                  className="btn-primary-pro rounded-xl px-5 py-2.5 text-sm font-semibold text-white"
                >
                  Get Started →
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* HERO */}
      <section className="relative border-b border-white/[0.06]">
        <div className="mx-auto grid max-w-7xl items-center gap-14 px-5 py-20 sm:px-8 lg:grid-cols-12 lg:py-28">
          <div className="animate-fade-up lg:col-span-6">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky-400">
              Worldwide Autonomous B2B Revenue Engine
            </p>

            <h1 className="mt-4 text-4xl font-bold tracking-[-0.03em] text-white sm:text-5xl lg:text-[56px] lg:leading-[1.06]">
              Discover active projects worldwide. Reach decision-makers automatically.
            </h1>

            <p className="mt-6 max-w-xl text-base leading-7 text-slate-300 sm:text-lg">
              Set up your business once in 60 seconds. BuildLead AI continuously
              scans global markets on a recurring schedule, tracks project
              updates, hunts verified decision-maker emails and phone numbers,
              and sends personalized Email &amp; WhatsApp outreach with 30-day
              follow-ups until they reply.
            </p>

            <div className="mt-9 flex flex-wrap items-center gap-3.5">
              <Link
                href={isSignedIn ? "/dashboard" : "/login"}
                className="btn-primary-pro rounded-xl px-7 py-3.5 text-sm font-semibold text-white"
              >
                {isSignedIn
                  ? "Open Your Workspace →"
                  : "Launch Autonomous Outreach →"}
              </Link>
              <a
                href="#pricing"
                className="rounded-xl border border-white/[0.14] bg-white/[0.04] px-6 py-3.5 text-sm font-semibold text-slate-200 transition hover:border-white/[0.24] hover:bg-white/[0.08]"
              >
                View Plans (From $9.99/mo)
              </a>
            </div>

            <div className="mt-10 grid grid-cols-3 gap-6 border-t border-white/[0.08] pt-6">
              <div>
                <p className="text-xl font-bold tracking-tight text-white">
                  24/7
                </p>
                <p className="mt-0.5 text-xs text-slate-400">
                  Rotating Global Radar
                </p>
              </div>
              <div>
                <p className="text-xl font-bold tracking-tight text-white">
                  Zero Unsent
                </p>
                <p className="mt-0.5 text-xs text-slate-400">
                  Auto-Retry &amp; Draft Sweep
                </p>
              </div>
              <div>
                <p className="text-xl font-bold tracking-tight text-white">
                  Email + WA
                </p>
                <p className="mt-0.5 text-xs text-slate-400">
                  Dual-Channel Outreach
                </p>
              </div>
            </div>
          </div>

          {/* LIVE SYSTEM OVERVIEW PANEL */}
          <div className="animate-fade-up lg:col-span-6">
            <div className="card-elevated rounded-3xl p-6 sm:p-7">
              <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-sky-400">
                    Continuous Global Cycle
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-white">
                    Automated Discovery → Email &amp; WhatsApp Delivery
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-[11px] font-semibold text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  Live Engine
                </span>
              </div>

              <div className="mt-5 space-y-3">
                {[
                  {
                    region: "India · UAE · Europe · US · APAC",
                    title: "Rotating Worldwide Project Discovery",
                    detail:
                      "Every 6 hours, scans fresh tenders, expansions & phase updates so new leads flow in continuously.",
                    tag: "Auto-Updated",
                    tagClass: "bg-sky-500/15 text-sky-300",
                  },
                  {
                    region: "4-Pass Verified Contact Waterfall",
                    title: "Persistent Decision-Maker Email Finder",
                    detail:
                      "Extracts real LinkedIn & corporate emails with live DNS MX checks and automatically retries missing leads.",
                    tag: "Zero Unsent",
                    tagClass: "bg-blue-500/15 text-blue-300",
                  },
                  {
                    region: "Official Sender Email + WhatsApp",
                    title: "Clean 1-to-1 Outreach & 30-Day Follow-Ups",
                    detail:
                      "Polished HTML emails + WhatsApp outreach sent automatically and halted the moment a buyer replies.",
                    tag: "Dual Channel",
                    tagClass: "bg-emerald-500/15 text-emerald-300",
                  },
                ].map((item) => (
                  <div
                    key={item.title}
                    className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4 transition duration-200 hover:border-white/[0.15] hover:bg-white/[0.045]"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-[11px] font-medium text-slate-400">
                        {item.region}
                      </p>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${item.tagClass}`}
                      >
                        {item.tag}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm font-semibold text-white">
                      {item.title}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-400">
                      {item.detail}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* WORKFLOW */}
      <section
        id="workflow"
        className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:py-24"
      >
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sky-400">
            Hands-Free Architecture
          </p>
          <h2 className="mt-3 text-3xl font-bold tracking-[-0.02em] text-white sm:text-4xl">
            Minimal setup. Continuous global execution.
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-400 sm:text-base">
            No complex menus or manual spreadsheet hunting. Enter your business
            once and let the recurring engine keep every opportunity moving from
            discovery to live conversation.
          </p>
        </div>

        <div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
          {[
            {
              step: "01",
              title: "4-Field Quick Setup",
              body: "Enter your business name, industry, region, and who you want to reach. Full autopilot and 30-day follow-ups activate immediately.",
            },
            {
              step: "02",
              title: "Worldwide Project Radar",
              body: "Rotates across global markets every 6–24 hours to discover new projects and attach fresh updates to existing opportunities.",
            },
            {
              step: "03",
              title: "Constant Email & Phone Discovery",
              body: "Automatically finds the responsible decision-maker's verified email and phone number, retrying un-emailed leads every cycle.",
            },
            {
              step: "04",
              title: "Zero-Unsent Email & WhatsApp",
              body: "Sweeps all ready drafts, delivers polished 1-to-1 emails and WhatsApp messages, and runs daily follow-ups until reply.",
            },
          ].map((item) => (
            <div
              key={item.step}
              className="card-elevated rounded-2xl p-6 transition hover:-translate-y-0.5"
            >
              <span className="font-mono text-xs font-semibold text-sky-400">
                {item.step}
              </span>
              <h3 className="mt-3 text-base font-bold text-white">
                {item.title}
              </h3>
              <p className="mt-2 text-sm leading-6 text-slate-400">
                {item.body}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* MULTI-CHANNEL SECTION */}
      <section
        id="channels"
        className="border-y border-white/[0.06] bg-white/[0.015] py-20"
      >
        <div className="mx-auto grid max-w-7xl gap-8 px-5 sm:px-8 lg:grid-cols-2">
          <div className="card-elevated rounded-2xl p-7">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-sky-400">
              Verified Official Email
            </p>
            <h3 className="mt-2.5 text-xl font-bold text-white">
              Executive-grade outreach that reads 100% human
            </h3>
            <p className="mt-3 text-sm leading-6 text-slate-300">
              Every message passes through our pre-flight content verifier to
              strip placeholders, robotic greetings, and spam triggers before
              sending clean HTML + plain-text emails from your verified sender
              identity—with every client reply routed directly to your inbox.
            </p>
          </div>

          <div className="card-elevated rounded-2xl p-7">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-400">
              WhatsApp Business Outreach
            </p>
            <h3 className="mt-2.5 text-xl font-bold text-white">
              Reach buyers faster on WhatsApp too
            </h3>
            <p className="mt-3 text-sm leading-6 text-slate-300">
              Whenever a decision-maker&apos;s phone number is discovered,
              BuildLead AI drafts a crisp, conversational WhatsApp pitch—ready
              for instant 1-click WhatsApp sending today or full hands-free
              delivery via Meta WhatsApp Cloud API or Twilio.
            </p>
          </div>
        </div>
      </section>

      {/* PRICING */}
      <section
        id="pricing"
        className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:py-24"
      >
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sky-400">
            Transparent Pricing
          </p>
          <h2 className="mt-3 text-3xl font-bold tracking-[-0.02em] text-white sm:text-4xl">
            Scale by daily emails &amp; businesses on your account
          </h2>
          <p className="mt-3 text-sm text-slate-400 sm:text-base">
            Every plan includes worldwide recurring project discovery, constant
            email finding, WhatsApp outreach, and 30-day automatic follow-ups.
          </p>
        </div>

        <div className="mt-12 grid gap-6 lg:grid-cols-3">
          {[
            {
              key: "FREE" as const,
              badge: "Starter · 20/Day",
              cta: "Choose Starter ($9.99/mo)",
              highlighted: false,
            },
            {
              key: "PRO" as const,
              badge: "Most Popular · 50/Day",
              cta: "Choose Growth Pro ($19.99/mo)",
              highlighted: true,
            },
            {
              key: "ENTERPRISE" as const,
              badge: "Max Scale · 100/Day",
              cta: "Choose Scale Enterprise ($39.99/mo)",
              highlighted: false,
            },
          ].map((card) => {
            const plan = PLAN_LIMITS[card.key];
            return (
              <div
                key={card.key}
                className={`card-elevated flex flex-col rounded-2xl p-7 ${
                  card.highlighted
                    ? "ring-1 ring-sky-400/50"
                    : ""
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-lg font-bold text-white">
                    {plan.displayName}
                  </h3>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      card.highlighted
                        ? "bg-sky-500/20 text-sky-300"
                        : "bg-white/[0.06] text-slate-300"
                    }`}
                  >
                    {card.badge}
                  </span>
                </div>

                <div className="mt-5 flex items-baseline gap-1">
                  <span className="text-4xl font-bold tracking-tight text-white">
                    ${plan.monthlyPriceUsd.toFixed(2)}
                  </span>
                  <span className="text-sm text-slate-400">/month</span>
                </div>

                <div className="mt-5 grid grid-cols-2 gap-2.5 rounded-xl border border-white/[0.08] bg-white/[0.025] p-3.5 text-center">
                  <div>
                    <p className="text-xl font-bold text-sky-300">
                      {plan.dailyEmailLimit}
                    </p>
                    <p className="text-[11px] font-medium text-slate-400">
                      Emails / Day
                    </p>
                  </div>
                  <div className="border-l border-white/[0.08]">
                    <p className="text-xl font-bold text-emerald-300">
                      {plan.maxBusinesses}
                    </p>
                    <p className="text-[11px] font-medium text-slate-400">
                      {plan.maxBusinesses === 1 ? "Business" : "Businesses"}
                    </p>
                  </div>
                </div>

                <ul className="mt-6 flex-1 space-y-2.5 text-sm text-slate-300">
                  <li className="flex items-center gap-2.5">
                    <span className="text-emerald-400">✓</span>
                    Up to {plan.dailyEmailLimit} automated emails/day
                  </li>
                  <li className="flex items-center gap-2.5">
                    <span className="text-emerald-400">✓</span>
                    Run up to {plan.maxBusinesses}{" "}
                    {plan.maxBusinesses === 1 ? "business" : "businesses"} on
                    one ID
                  </li>
                  <li className="flex items-center gap-2.5">
                    <span className="text-emerald-400">✓</span>
                    Worldwide recurring project &amp; update discovery
                  </li>
                  <li className="flex items-center gap-2.5">
                    <span className="text-emerald-400">✓</span>
                    Email + WhatsApp outreach &amp; 30-day follow-ups
                  </li>
                </ul>

                <Link
                  href={isSignedIn ? "/dashboard" : "/login"}
                  className={`mt-7 block rounded-xl px-4 py-3 text-center text-sm font-semibold transition ${
                    card.highlighted
                      ? "btn-primary-pro text-white"
                      : "border border-white/[0.14] bg-white/[0.05] text-white hover:bg-white/[0.1]"
                  }`}
                >
                  {isSignedIn ? "Manage Plan in Dashboard →" : card.cta}
                </Link>
              </div>
            );
          })}
        </div>
      </section>

      {/* FOOTER */}
      <footer className="border-t border-white/[0.06] bg-[#04070f]/80 py-10">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-5 text-xs text-slate-500 sm:flex-row sm:px-8">
          <p className="font-medium text-slate-400">
            BuildLead AI — Worldwide Autonomous B2B Project Discovery, Email &amp; WhatsApp Outreach
          </p>
          <div className="flex items-center gap-6">
            <a href="#workflow" className="transition hover:text-slate-200">
              How it works
            </a>
            <a href="#channels" className="transition hover:text-slate-200">
              Email &amp; WhatsApp
            </a>
            <a href="#pricing" className="transition hover:text-slate-200">
              Pricing
            </a>
            <Link href="/login" className="transition hover:text-slate-200">
              Sign in
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}