import { auth } from "@/auth";
import { isStripeConfigured } from "@/src/lib/billing/stripe";
import { getWhatsAppProviderStatus } from "@/src/lib/outreach/whatsapp";
import { PLAN_LIMITS } from "@/src/lib/quotas/usage";
import Link from "next/link";

export default async function HomePage() {
  const session = await auth();
  const isSignedIn = Boolean(session?.user?.email);
  const stripeActive = isStripeConfigured();
  const whatsappStatus = getWhatsAppProviderStatus();

  const structuredData = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "BuildLead AI",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web, Android, iOS",
    url: "https://buildlead.akshitb.com",
    description:
      "AI-powered B2B project intelligence and product-to-project matching platform for manufacturers and commercial suppliers.",
  };

  return (
    <div className="relative min-h-screen text-slate-100">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      {/* 1. NAVIGATION BAR */}
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#050811]/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 sm:px-8">
          <Link href="/" className="group flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-sky-400 text-white shadow-lg shadow-blue-600/20 transition duration-200 group-hover:scale-105">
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

          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-7 text-sm font-medium text-slate-300 lg:flex"
          >
            <a href="#how-it-works" className="transition hover:text-white">
              How it works
            </a>
            <a href="#matching" className="transition hover:text-white">
              Product Matching
            </a>
            <a href="#availability" className="transition hover:text-white">
              Capabilities
            </a>
            <Link href="/pricing" className="transition hover:text-white">
              Pricing
            </Link>
            <a href="#faq" className="transition hover:text-white">
              FAQ
            </a>
            <Link href="/contact" className="transition hover:text-white">
              Contact
            </Link>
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

      {/* 2 & 3. HERO + ILLUSTRATIVE DASHBOARD PREVIEW */}
      <section className="relative border-b border-white/[0.06]">
        <div className="mx-auto grid max-w-7xl items-center gap-14 px-5 py-20 sm:px-8 lg:grid-cols-12 lg:py-24">
          <div className="animate-fade-up lg:col-span-6">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky-400">
              B2B Project Intelligence &amp; Opportunity Matching
            </p>

            <h1 className="mt-4 text-4xl font-bold tracking-[-0.03em] text-white sm:text-5xl lg:text-[52px] lg:leading-[1.08]">
              Find projects that need your products. Discover opportunities.
              Reach potential customers.
            </h1>

            <p className="mt-6 max-w-xl text-base leading-7 text-slate-300 sm:text-lg">
              BuildLead AI helps manufacturers and B2B suppliers discover
              relevant projects, match their products with real opportunities,
              and identify businesses worth approaching—with source links,
              transparent relevance scoring, and human-controlled outreach.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <Link
                href={isSignedIn ? "/dashboard" : "/login"}
                className="btn-primary-pro rounded-xl px-7 py-3.5 text-sm font-semibold text-white"
              >
                {isSignedIn
                  ? "Open Your Workspace →"
                  : "Start Discovering Projects →"}
              </Link>
              <a
                href="#matching"
                className="rounded-xl border border-white/[0.14] bg-white/[0.04] px-6 py-3.5 text-sm font-semibold text-slate-200 transition hover:border-white/[0.24] hover:bg-white/[0.08]"
              >
                See Matching Example
              </a>
            </div>

            <div className="mt-10 grid grid-cols-3 gap-5 border-t border-white/[0.08] pt-6">
              <div>
                <p className="text-sm font-bold text-white">Source-Grounded</p>
                <p className="mt-0.5 text-xs text-slate-400">
                  Every lead links to its original public article or tender
                </p>
              </div>
              <div>
                <p className="text-sm font-bold text-white">Explainable Match</p>
                <p className="mt-0.5 text-xs text-slate-400">
                  Separate product applications &amp; buyer segments
                </p>
              </div>
              <div>
                <p className="text-sm font-bold text-white">Safe Outreach</p>
                <p className="mt-0.5 text-xs text-slate-400">
                  Review drafts, suppression lists &amp; 1-click opt-out
                </p>
              </div>
            </div>
          </div>

          {/* 4. ILLUSTRATIVE PRODUCT DASHBOARD PREVIEW */}
          <div className="animate-fade-up lg:col-span-6">
            <div className="card-elevated rounded-3xl p-6 sm:p-7">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-4">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-sky-400">
                    Workspace Preview
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-white">
                    Project Intelligence &amp; Product Match View
                  </p>
                </div>
                <span className="rounded-full border border-white/[0.12] bg-white/[0.04] px-2.5 py-0.5 text-[10px] font-medium text-slate-300">
                  Illustrative Example
                </span>
              </div>

              <div className="mt-5 space-y-3.5">
                <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white">
                      Commercial Hotel Development (Example)
                    </span>
                    <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                      84 / 100 · Excellent Match
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-400">
                    Hospitality · Under Construction · Public project source
                    preserved
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
                    <span className="rounded-lg bg-sky-500/15 px-2.5 py-1 font-medium text-sky-300">
                      Product: Porcelain Tiles
                    </span>
                    <span className="rounded-lg bg-white/[0.06] px-2.5 py-1 text-slate-300">
                      Application: Commercial Flooring
                    </span>
                    <span className="rounded-lg bg-emerald-500/15 px-2.5 py-1 font-medium text-emerald-300">
                      Segment: Hotels
                    </span>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Why It Matched
                    </p>
                    <ul className="mt-2 space-y-1 text-xs text-slate-300">
                      <li>• Customer segment match: Hotels</li>
                      <li>• Application match: Commercial Flooring</li>
                      <li>• Region &amp; project stage aligned</li>
                    </ul>
                  </div>
                  <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Next Actions in App
                    </p>
                    <ul className="mt-2 space-y-1 text-xs text-slate-300">
                      <li>• Inspect original source URL</li>
                      <li>• Find public stakeholder contacts</li>
                      <li>• Generate editable outreach draft</li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. WHO BUILDLEAD AI IS FOR */}
      <section className="mx-auto max-w-7xl px-5 py-16 sm:px-8 lg:py-20">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sky-400">
            Built For B2B Suppliers
          </p>
          <h2 className="mt-3 text-3xl font-bold tracking-[-0.02em] text-white sm:text-4xl">
            Designed for teams selling into real-world projects
          </h2>
          <p className="mt-3 text-sm leading-6 text-slate-400 sm:text-base">
            Unlike generic email-blasting tools, BuildLead AI starts from
            upcoming commercial, hospitality, infrastructure, and real-estate
            developments—and maps them back to your exact catalog.
          </p>
        </div>

        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              title: "Building Material Manufacturers",
              desc: "Tiles, marble, glass, cement, facades, sanitaryware, lighting, and architectural hardware.",
            },
            {
              title: "Construction & MEP Suppliers",
              desc: "HVAC, electrical panels, cabling, plumbing, elevators, fire-safety, and industrial systems.",
            },
            {
              title: "Commercial Interior Brands",
              desc: "Hospitality furniture, acoustic panels, modular fittings, flooring, and turnkey interiors.",
            },
            {
              title: "B2B Distributors & Wholesalers",
              desc: "Regional and pan-India suppliers targeting hotels, hospitals, airports, towers, and campuses.",
            },
          ].map((group) => (
            <div
              key={group.title}
              className="card-elevated rounded-2xl p-5"
            >
              <h3 className="text-sm font-bold text-white">{group.title}</h3>
              <p className="mt-2 text-xs leading-6 text-slate-400">
                {group.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 6. HOW IT WORKS */}
      <section
        id="how-it-works"
        className="border-y border-white/[0.06] bg-white/[0.015] py-20"
      >
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sky-400">
              Workflow
            </p>
            <h2 className="mt-3 text-3xl font-bold tracking-[-0.02em] text-white sm:text-4xl">
              From product catalog to qualified project outreach
            </h2>
          </div>

          <div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {[
              {
                step: "01",
                title: "Configure Business & Products",
                body: "Add your products with separate Applications (where/how used) and Customer Segments (who buys or specifies them).",
              },
              {
                step: "02",
                title: "Discover Real Projects",
                body: "Search public web announcements, tenders, and capex news with automatic duplicate detection and source URL caching.",
              },
              {
                step: "03",
                title: "Match & Score Opportunities",
                body: "Evaluate every project against your catalog with transparent scores and plain-English explanations for why it fits.",
              },
              {
                step: "04",
                title: "Identify Contacts & Reach Out",
                body: "Locate publicly listed company contacts, generate editable drafts, and send with explicit approval and opt-out safeguards.",
              },
            ].map((item) => (
              <div
                key={item.step}
                className="card-elevated rounded-2xl p-6"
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
        </div>
      </section>

      {/* 7, 8 & 9. PROJECT DISCOVERY, PRODUCT-TO-PROJECT MATCHING DEMO & SCORING */}
      <section
        id="matching"
        className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:py-24"
      >
        <div className="grid gap-10 lg:grid-cols-12 lg:items-start">
          <div className="lg:col-span-6">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sky-400">
              Core Differentiator · Product-to-Project Matching
            </p>
            <h2 className="mt-3 text-3xl font-bold tracking-[-0.02em] text-white sm:text-4xl">
              Applications and customer segments stay separate—so matches make
              sense
            </h2>
            <p className="mt-4 text-sm leading-7 text-slate-300">
              Most B2B tools lump keywords into one bucket. BuildLead AI models{" "}
              <strong className="text-white">Applications</strong> (where your
              product is used) separately from{" "}
              <strong className="text-white">Customer Segments</strong> (who
              buys or specifies it). Every opportunity is scored deterministically
              using your configured catalog—never invented fields.
            </p>

            {/* Illustrative matching demonstration */}
            <div className="card-elevated mt-6 rounded-2xl p-5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wider text-sky-300">
                  Matching Demonstration
                </p>
                <span className="rounded-full bg-white/[0.06] px-2.5 py-0.5 text-[10px] font-medium text-slate-300">
                  Illustrative Example
                </span>
              </div>
              <dl className="mt-4 grid gap-3 text-xs sm:grid-cols-2">
                <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                  <dt className="text-slate-400">Discovered Project</dt>
                  <dd className="mt-1 font-semibold text-white">
                    Commercial Hotel Development
                  </dd>
                </div>
                <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                  <dt className="text-slate-400">Matched Product</dt>
                  <dd className="mt-1 font-semibold text-white">
                    Porcelain Tiles
                  </dd>
                </div>
                <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                  <dt className="text-slate-400">Application Match</dt>
                  <dd className="mt-1 font-semibold text-sky-300">
                    Commercial Flooring
                  </dd>
                </div>
                <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                  <dt className="text-slate-400">Customer Segment Match</dt>
                  <dd className="mt-1 font-semibold text-emerald-300">
                    Hotels
                  </dd>
                </div>
              </dl>
              <p className="mt-3 text-xs leading-5 text-slate-400">
                <strong className="text-slate-200">Why it is relevant:</strong>{" "}
                The project falls under your configured{" "}
                <em>Hotels</em> segment and requires interior surfaces matching
                your <em>Commercial Flooring</em> application, while preserving
                the original public article URL for manual verification.
              </p>
            </div>
          </div>

          {/* 9. OPPORTUNITY SCORING + LEAD INTELLIGENCE */}
          <div className="space-y-6 lg:col-span-6">
            <div className="card-elevated rounded-2xl p-6">
              <h3 className="text-base font-bold text-white">
                Transparent Opportunity Scoring
              </h3>
              <p className="mt-1.5 text-xs leading-6 text-slate-400">
                Scores evaluate location, project type, product applications,
                configured customer segments, and keywords—showing both matched
                reasons and missing unknowns.
              </p>
              <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                {[
                  {
                    range: "80 – 100",
                    label: "Excellent Match",
                    tone: "text-emerald-300 bg-emerald-500/15",
                  },
                  {
                    range: "60 – 79",
                    label: "Strong Match",
                    tone: "text-sky-300 bg-sky-500/15",
                  },
                  {
                    range: "40 – 59",
                    label: "Possible Match",
                    tone: "text-amber-300 bg-amber-500/15",
                  },
                  {
                    range: "0 – 39",
                    label: "Low Relevance",
                    tone: "text-slate-300 bg-white/[0.06]",
                  },
                ].map((tier) => (
                  <div
                    key={tier.range}
                    className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3"
                  >
                    <span
                      className={`inline-block rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold ${tier.tone}`}
                    >
                      {tier.range}
                    </span>
                    <p className="mt-1.5 font-semibold text-white">
                      {tier.label}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="card-elevated rounded-2xl p-6">
              <h3 className="text-base font-bold text-white">
                Honest Contact Discovery &amp; Outreach Safeguards
              </h3>
              <ul className="mt-3 space-y-2.5 text-xs leading-6 text-slate-300">
                <li>
                  <strong className="text-white">No fabricated contacts:</strong>{" "}
                  Stakeholder names, roles, emails, and phones are sourced only
                  from public company pages and search results, with source URLs
                  attached.
                </li>
                <li>
                  <strong className="text-white">
                    Clear verification levels:
                  </strong>{" "}
                  We distinguish syntax/domain MX checks from publicly sourced
                  addresses and provider-confirmed deliveries.
                </li>
                <li>
                  <strong className="text-white">
                    Built-in opt-out &amp; suppression:
                  </strong>{" "}
                  Every sent email includes a one-click unsubscribe link and{" "}
                  <code className="rounded bg-white/[0.08] px-1">
                    List-Unsubscribe
                  </code>{" "}
                  headers. Bounces, complaints, and unsubscribes are permanently
                  suppressed.
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* 10 & 11. FEATURE AVAILABILITY TRANSPARENCY */}
      <section
        id="availability"
        className="border-y border-white/[0.06] bg-white/[0.015] py-20"
      >
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sky-400">
              Product Transparency
            </p>
            <h2 className="mt-3 text-3xl font-bold tracking-[-0.02em] text-white sm:text-4xl">
              What works today vs. optional integrations
            </h2>
            <p className="mt-3 text-sm text-slate-400">
              We separate core capabilities live in production today from
              provider-dependent features that require your own external API
              credentials.
            </p>
          </div>

          <div className="mt-10 grid gap-6 lg:grid-cols-3">
            <div className="card-elevated rounded-2xl p-6">
              <span className="inline-block rounded-full bg-emerald-500/15 px-3 py-1 text-[11px] font-semibold text-emerald-300">
                Available Now
              </span>
              <h3 className="mt-4 text-base font-bold text-white">
                Core Platform &amp; Email Workflows
              </h3>
              <ul className="mt-3 space-y-2 text-xs leading-6 text-slate-300">
                <li>✓ Google OAuth &amp; Email OTP sign-in</li>
                <li>✓ Multi-business &amp; product catalog management</li>
                <li>✓ Separate product Applications &amp; Customer Segments</li>
                <li>✓ Live web project discovery with source caching</li>
                <li>✓ Explainable product-to-project relevance scoring</li>
                <li>✓ AI lead enrichment &amp; public contact lookup</li>
                <li>✓ Editable AI email drafts, approval &amp; Resend delivery</li>
                <li>✓ One-click unsubscribe &amp; bounce suppression</li>
              </ul>
            </div>

            <div className="card-elevated rounded-2xl p-6">
              <span className="inline-block rounded-full bg-sky-500/15 px-3 py-1 text-[11px] font-semibold text-sky-300">
                Optional / Provider-Configured
              </span>
              <h3 className="mt-4 text-base font-bold text-white">
                Connected Channel Integrations
              </h3>
              <ul className="mt-3 space-y-2 text-xs leading-6 text-slate-300">
                <li>
                  • <strong>Custom Domain Email Sending:</strong> Send natively
                  from your @company.com after Resend DNS verification
                </li>
                <li>
                  • <strong>WhatsApp Outreach:</strong> 1-click{" "}
                  <code className="rounded bg-white/[0.08] px-1">wa.me</code>{" "}
                  works now; automated cloud delivery activates when{" "}
                  {whatsappStatus.configured
                    ? "connected (active)"
                    : "Meta Cloud API or Twilio WhatsApp keys are configured"}
                </li>
                <li>
                  • <strong>SMS / WhatsApp Phone OTP:</strong> Activates when
                  Fast2SMS, Twilio, MSG91, or WhatsApp Cloud API is configured
                </li>
                <li>
                  • <strong>Scheduled Recurring Runs:</strong> Runs via Vercel
                  Cron when <code className="rounded bg-white/[0.08] px-1">CRON_SECRET</code> is enabled
                </li>
              </ul>
            </div>

            <div className="card-elevated rounded-2xl p-6">
              <span className="inline-block rounded-full bg-white/[0.08] px-3 py-1 text-[11px] font-semibold text-slate-300">
                Planned
              </span>
              <h3 className="mt-4 text-base font-bold text-white">
                On the Roadmap
              </h3>
              <ul className="mt-3 space-y-2 text-xs leading-6 text-slate-300">
                <li>• CRM integrations (HubSpot, Zoho, Salesforce)</li>
                <li>• Team seats &amp; role-based workspace sharing</li>
                <li>• Approved WhatsApp Business template manager</li>
                <li>• Native tender portal &amp; RERA regional connectors</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* 12. PRICING */}
      <section
        id="pricing"
        className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:py-24"
      >
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sky-400">
            Transparent Plans
          </p>
          <h2 className="mt-3 text-3xl font-bold tracking-[-0.02em] text-white sm:text-4xl">
            Clear server-enforced limits as you grow
          </h2>
          <p className="mt-3 text-sm text-slate-400 sm:text-base">
            Every tier enforces business slots, monthly discovery runs, and
            daily email sending quotas on the server.
          </p>
          {!stripeActive && (
            <p className="mt-3 inline-block rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-200">
              Online card checkout is currently in setup — you can sign in and
              use your workspace right away without entering a credit card.
            </p>
          )}
        </div>

        <div className="mt-12 grid gap-6 lg:grid-cols-3">
          {[
            {
              key: "FREE" as const,
              title: "Starter",
              badge: "1 Business · 20/Day",
              highlighted: false,
            },
            {
              key: "PRO" as const,
              title: "Growth Pro",
              badge: "Most Popular · 50/Day",
              highlighted: true,
            },
            {
              key: "ENTERPRISE" as const,
              title: "Multi-Business Scale",
              badge: "4 Businesses · 100/Day",
              highlighted: false,
            },
          ].map((card) => {
            const plan = PLAN_LIMITS[card.key];
            return (
              <div
                key={card.key}
                className={`card-elevated flex flex-col rounded-2xl p-7 ${
                  card.highlighted ? "ring-1 ring-sky-400/50" : ""
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-lg font-bold text-white">{card.title}</h3>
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
                    {plan.monthlyDiscoveryRuns} project discovery runs / month
                  </li>
                  <li className="flex items-center gap-2.5">
                    <span className="text-emerald-400">✓</span>
                    Up to {plan.dailyEmailLimit} outreach emails / day
                  </li>
                  <li className="flex items-center gap-2.5">
                    <span className="text-emerald-400">✓</span>
                    Explainable matching, source links &amp; suppression safety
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
                  {isSignedIn
                    ? "View Plan in Dashboard →"
                    : stripeActive
                      ? `Get Started with ${card.title} →`
                      : "Create Workspace →"}
                </Link>
              </div>
            );
          })}
        </div>
      </section>

      {/* 13. FAQ */}
      <section
        id="faq"
        className="border-t border-white/[0.06] bg-white/[0.015] py-20"
      >
        <div className="mx-auto max-w-4xl px-5 sm:px-8">
          <div className="text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sky-400">
              FAQ
            </p>
            <h2 className="mt-3 text-3xl font-bold tracking-[-0.02em] text-white">
              Frequently asked questions
            </h2>
          </div>

          <div className="mt-10 space-y-4">
            {[
              {
                q: "Where do discovered projects come from?",
                a: "BuildLead AI searches publicly available web articles, capex announcements, and tender notices based on your products, target regions, and buyer segments. Every discovered opportunity retains its source URL so you can verify details before reaching out.",
              },
              {
                q: "Why are Product Applications and Customer Segments separate?",
                a: "Applications describe where or how a product is used (e.g., Commercial Flooring, Facades), while Customer Segments describe who buys or specifies it (e.g., Hotels, Hospitals, Real Estate Developers). Keeping them separate lets the matching engine produce transparent, accurate relevance explanations.",
              },
              {
                q: "Will BuildLead AI send emails without my permission?",
                a: "No. Drafts can be reviewed and edited before sending, and live sending requires explicit approval. Automatic sending is strictly opt-in, enforces daily quotas, and honors permanent bounce, complaint, and unsubscribe suppression lists.",
              },
              {
                q: "Are contact email addresses fabricated or guessed?",
                a: "Never. BuildLead AI only saves stakeholder contacts discovered from publicly available business pages and clearly distinguishes publicly sourced addresses, domain MX checks, and confirmed deliveries.",
              },
              {
                q: "How does WhatsApp outreach work?",
                a: "1-click WhatsApp links (wa.me) work immediately for contacts with mobile numbers. Fully automated server-side WhatsApp sending requires connecting your own Meta WhatsApp Business Cloud API or Twilio WhatsApp credentials and explicit sender permission.",
              },
            ].map((item) => (
              <details
                key={item.q}
                className="card-elevated group rounded-2xl p-5"
              >
                <summary className="cursor-pointer list-none text-sm font-semibold text-white">
                  {item.q}
                </summary>
                <p className="mt-3 text-sm leading-6 text-slate-400">
                  {item.a}
                </p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* 14. FOOTER */}
      <footer className="border-t border-white/[0.06] bg-[#04070f]/85 py-10">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-5 text-xs text-slate-500 sm:flex-row sm:px-8">
          <p className="font-medium text-slate-400">
            BuildLead AI — B2B Project Intelligence &amp; Product-to-Project
            Matching
          </p>
          <div className="flex flex-wrap items-center gap-6">
            <a href="#how-it-works" className="transition hover:text-slate-200">
              How it works
            </a>
            <a href="#matching" className="transition hover:text-slate-200">
              Matching
            </a>
            <Link href="/pricing" className="transition hover:text-slate-200">
              Pricing
            </Link>
            <Link href="/contact" className="transition hover:text-slate-200">
              Contact
            </Link>
            <Link href="/privacy" className="transition hover:text-slate-200">
              Privacy Policy
            </Link>
            <Link href="/terms" className="transition hover:text-slate-200">
              Terms of Service
            </Link>
            <Link href="/login" className="transition hover:text-slate-200">
              Sign in
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}