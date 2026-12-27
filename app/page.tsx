import { auth } from "@/auth";
import { isStripeConfigured } from "@/src/lib/billing/stripe";
import { PLAN_LIMITS } from "@/src/lib/quotas/usage";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  alternates: {
    canonical: "/",
  },
};

export default async function HomePage() {
  const session = await auth();
  const isSignedIn = Boolean(session?.user?.email);
  const stripeActive = isStripeConfigured();

  const structuredData = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "BuildLead AI",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web, Android, iOS",
    url: "https://buildlead.akshitb.com",
    description:
      "BuildLead AI automatically discovers relevant B2B projects, matches them with your products, and researches publicly available business contacts.",
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />

      {/* 1. CLEAN HEADER */}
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

          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex"
          >
            <a href="#how-it-works" className="transition hover:text-slate-900">
              Product
            </a>
            <Link href="/pricing" className="transition hover:text-slate-900">
              Pricing
            </Link>
            <Link href="/contact" className="transition hover:text-slate-900">
              Contact
            </Link>
          </nav>

          <div className="flex items-center gap-3">
            {isSignedIn ? (
              <Link
                href="/dashboard"
                className="btn-primary px-4 py-2 text-sm"
              >
                Open Dashboard
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="text-sm font-medium text-slate-600 transition hover:text-slate-900"
                >
                  Sign In
                </Link>
                <Link
                  href="/login"
                  className="btn-primary px-4 py-2 text-sm"
                >
                  Start Free
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* 2. HERO */}
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-5 py-16 sm:px-8 lg:py-22">
          <div className="mx-auto max-w-3xl text-center">
            <p className="text-xs font-semibold uppercase tracking-widest text-blue-600">
              B2B Project Intelligence
            </p>
            <h1 className="mt-3 text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
              Find the projects. Discover the buyers. Build your pipeline.
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-base leading-7 text-slate-600 sm:text-lg">
              BuildLead AI automatically discovers relevant B2B projects,
              matches them with your products, and researches publicly available
              business contacts.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link
                href={isSignedIn ? "/dashboard" : "/login"}
                className="btn-primary px-6 py-3 text-sm"
              >
                {isSignedIn ? "Open Dashboard" : "Start Free"}
              </Link>
              <a
                href="#how-it-works"
                className="btn-secondary px-6 py-3 text-sm"
              >
                See How It Works
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* 3. SIMPLE THREE-STEP EXPLANATION */}
      <section id="how-it-works" className="mx-auto max-w-6xl px-5 py-16 sm:px-8">
        <div className="max-w-2xl">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            From product catalog to qualified B2B pipeline
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Configure once and let scheduled discovery surface source-backed
            commercial, hospitality, industrial, and infrastructure projects.
          </p>
        </div>

        <div className="mt-8 grid gap-5 md:grid-cols-3">
          {[
            {
              step: "01",
              title: "Add your products",
              body: "Define each product's category, where it is used (Applications), and who buys or specifies it (Customer Segments).",
            },
            {
              step: "02",
              title: "Discover and match relevant projects",
              body: "Search public project announcements and tenders, detect duplicates, and score product fit with transparent explanations.",
            },
            {
              step: "03",
              title: "Find contacts and manage outreach",
              body: "Research publicly listed business stakeholders with source links, edit drafts, and approve sending with suppression safeguards.",
            },
          ].map((item) => (
            <div key={item.step} className="surface-card p-6">
              <span className="text-xs font-bold text-blue-600">{item.step}</span>
              <h3 className="mt-2 text-base font-semibold text-slate-900">
                {item.title}
              </h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">{item.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 4. REALISTIC PRODUCT PREVIEW (ILLUSTRATIVE EXAMPLE) */}
      <section className="border-y border-slate-200 bg-white py-16">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                Explainable opportunity matching
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Every discovered opportunity preserves its original source URL
                and clear product-match reasoning.
              </p>
            </div>
            <span className="rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
              Illustrative Example
            </span>
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-12">
            {/* Opportunities Table Preview */}
            <div className="surface-card overflow-x-auto lg:col-span-7">
              <table className="w-full min-w-[460px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
                    <th className="px-4 py-3">Project (Example)</th>
                    <th className="px-4 py-3">Segment</th>
                    <th className="px-4 py-3">Stage</th>
                    <th className="px-4 py-3 text-right">Match</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  <tr className="bg-blue-50/40">
                    <td className="px-4 py-3 font-medium text-slate-900">
                      Commercial Hotel Development
                    </td>
                    <td className="px-4 py-3 text-slate-600">Hotels</td>
                    <td className="px-4 py-3 text-slate-600">Construction</td>
                    <td className="px-4 py-3 text-right font-semibold text-blue-700">
                      84 / 100
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      Multi-Specialty Hospital Wing
                    </td>
                    <td className="px-4 py-3 text-slate-600">Hospitals</td>
                    <td className="px-4 py-3 text-slate-600">Tendering</td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-700">
                      76 / 100
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      Mixed-Use Commercial Tower
                    </td>
                    <td className="px-4 py-3 text-slate-600">Developers</td>
                    <td className="px-4 py-3 text-slate-600">Planning</td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-700">
                      68 / 100
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Matching Detail Panel */}
            <div className="surface-card p-5 lg:col-span-5">
              <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
                <p className="text-sm font-semibold text-slate-900">
                  Commercial Hotel Development
                </p>
                <span className="rounded-md bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700">
                  84 / 100
                </span>
              </div>
              <dl className="mt-4 space-y-2.5 text-xs">
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Matched Product</dt>
                  <dd className="font-medium text-slate-900">Porcelain Tiles</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Application Match</dt>
                  <dd className="font-medium text-slate-900">Commercial Flooring</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Customer Segment</dt>
                  <dd className="font-medium text-slate-900">Hotels</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Source Provenance</dt>
                  <dd className="font-medium text-blue-600">Original public URL stored</dd>
                </div>
              </dl>
            </div>
          </div>
        </div>
      </section>

      {/* 5. TRUST & SAFEGUARDS */}
      <section className="mx-auto max-w-6xl px-5 py-16 sm:px-8">
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">
          Built for transparency and responsible B2B outreach
        </h2>
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              title: "Source-backed projects",
              body: "Every opportunity retains its original public URL and distinguishes extracted facts from unknowns.",
            },
            {
              title: "Honest contact provenance",
              body: "Publicly sourced contacts, syntax checks, and domain MX checks are clearly separated. No fabricated emails.",
            },
            {
              title: "Approval by default",
              body: "Discovery and contact research run in the background without automatically emailing prospects unless you opt in.",
            },
            {
              title: "Permanent suppression",
              body: "One-click List-Unsubscribe links, bounces, and spam complaints are permanently suppressed across outreach.",
            },
          ].map((item) => (
            <div key={item.title} className="surface-card p-5">
              <h3 className="text-sm font-semibold text-slate-900">
                {item.title}
              </h3>
              <p className="mt-1.5 text-xs leading-6 text-slate-600">
                {item.body}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 6. PRICING PREVIEW */}
      <section className="border-t border-slate-200 bg-white py-16">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                Simple, server-enforced plans
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                {stripeActive
                  ? "Transparent quotas for single-brand and multi-business B2B teams."
                  : "Planned beta pricing — sign in and explore Starter limits today without entering a card."}
              </p>
            </div>
            <Link href="/pricing" className="btn-secondary px-4 py-2 text-sm">
              Compare All Plans →
            </Link>
          </div>

          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {(["FREE", "PRO", "ENTERPRISE"] as const).map((tierKey) => {
              const plan = PLAN_LIMITS[tierKey];
              return (
                <div key={tierKey} className="surface-card p-6">
                  <h3 className="text-base font-semibold text-slate-900">
                    {plan.displayName}
                  </h3>
                  <p className="mt-3 text-3xl font-bold text-slate-900">
                    ${plan.monthlyPriceUsd.toFixed(2)}
                    <span className="text-sm font-normal text-slate-500">
                      /mo {!stripeActive && "(planned)"}
                    </span>
                  </p>
                  <ul className="mt-4 space-y-1.5 text-xs text-slate-600">
                    <li>
                      • Up to {plan.maxBusinesses}{" "}
                      {plan.maxBusinesses === 1 ? "business" : "businesses"}
                    </li>
                    <li>• Up to {plan.maxProductsPerBusiness} products / business</li>
                    <li>• {plan.monthlyDiscoveryRuns} discovery runs / month</li>
                    <li>• Up to {plan.dailyEmailLimit} outreach emails / day</li>
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 7. SHORT FAQ & FOOTER */}
      <section className="mx-auto max-w-4xl px-5 py-16 sm:px-8">
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">
          Frequently asked questions
        </h2>
        <div className="mt-6 space-y-3">
          {[
            {
              q: "Where do project opportunities come from?",
              a: "BuildLead AI searches public web project announcements, capex news, and tender pages using your products, applications, and customer segments, keeping the original source URL on every record.",
            },
            {
              q: "Does automatic discovery email prospects without my approval?",
              a: "No. Background discovery and contact research save opportunities, matches, and editable drafts while notifying you. Live prospect sending requires explicit approval and respects suppression lists.",
            },
            {
              q: "Can I use BuildLead AI on my Android phone?",
              a: "Yes. BuildLead AI is an installable Android PWA and also provides a signed Android APK package on the /download page.",
            },
          ].map((faq) => (
            <details key={faq.q} className="surface-card p-5">
              <summary className="cursor-pointer list-none text-sm font-semibold text-slate-900">
                {faq.q}
              </summary>
              <p className="mt-2 text-sm leading-6 text-slate-600">{faq.a}</p>
            </details>
          ))}
        </div>
      </section>

      <footer className="border-t border-slate-200 bg-white py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 text-xs text-slate-500 sm:flex-row sm:px-8">
          <p className="font-medium text-slate-700">
            BuildLead AI — B2B Project Intelligence
          </p>
          <div className="flex flex-wrap items-center gap-5">
            <Link href="/pricing" className="hover:text-slate-900">Pricing</Link>
            <Link href="/contact" className="hover:text-slate-900">Contact</Link>
            <Link href="/download" className="hover:text-slate-900">Android App</Link>
            <Link href="/privacy" className="hover:text-slate-900">Privacy</Link>
            <Link href="/terms" className="hover:text-slate-900">Terms</Link>
            <Link href="/login" className="hover:text-slate-900">Sign In</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}