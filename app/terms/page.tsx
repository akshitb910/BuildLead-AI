import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Terms of Service",
  description:
    "Terms of Service, acceptable use, subscription terms, AI content disclosures, and outreach responsibilities for BuildLead AI.",
  alternates: {
    canonical: "/terms",
  },
};

export default function TermsOfServicePage() {
  return (
    <main className="mx-auto max-w-3xl px-5 py-14 text-slate-900 sm:px-8">
      <Link
        href="/"
        className="text-xs font-semibold text-blue-600 hover:underline"
      >
        ← Back to BuildLead AI
      </Link>

      <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900">
        Terms of Service
      </h1>
      <p className="mt-1.5 text-xs text-slate-500">
        Last updated: December 27, 2026
      </p>

      <div className="surface-card mt-6 space-y-6 p-6 text-sm leading-7 text-slate-600 sm:p-8">
        <section>
          <h2 className="text-base font-semibold text-slate-900">
            1. Operator Identity &amp; Jurisdiction
          </h2>
          <p className="mt-1.5">
            BuildLead AI is operated by{" "}
            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-700">
              [Legal Entity / Operator Name — Owner to confirm]
            </span>
            , with principal place of business at{" "}
            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-700">
              [Registered Business Address — Owner to confirm]
            </span>
            . These Terms are governed by the laws of{" "}
            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-700">
              [Governing Jurisdiction, e.g., India]
            </span>
            .
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-slate-900">
            2. Scope &amp; Acceptable Use
          </h2>
          <p className="mt-1.5">
            BuildLead AI provides B2B project discovery, product-to-project
            matching, public contact research, and outreach workflow software.
            You agree not to misuse the platform, attempt unauthorized access to
            other tenants&apos; data, scrape restricted sources unlawfully, or
            bypass server-enforced quotas.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-slate-900">
            3. Public-Source Data &amp; AI-Generated Content
          </h2>
          <p className="mt-1.5">
            Project intelligence is extracted from publicly accessible web pages
            with preserved source URLs. AI-generated summaries, match scores,
            and draft emails are provided to assist your team and may contain
            inaccuracies; you are responsible for reviewing source evidence and
            draft copy before sending.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-slate-900">
            4. Outreach Responsibilities
          </h2>
          <p className="mt-1.5">
            You are solely responsible for complying with applicable commercial
            messaging and data-protection laws (including India&apos;s DPDP Act,
            CAN-SPAM, GDPR, and WhatsApp Business policies). You must never
            impersonate another business, bypass unsubscribe or suppression
            lists, or send unsolicited bulk spam.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-slate-900">
            5. Subscriptions, Cancellation &amp; Refunds
          </h2>
          <p className="mt-1.5">
            Plan allowances (businesses, products, monthly discovery runs, and
            daily email caps) are enforced server-side. During beta, no card
            charges are collected unless a configured payment provider is
            explicitly activated. Once paid billing is enabled, subscriptions
            may be cancelled before the next billing cycle; refund terms will be
            governed by{" "}
            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-700">
              [Refund Policy — Owner to confirm]
            </span>
            .
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-slate-900">
            6. Account Termination
          </h2>
          <p className="mt-1.5">
            You may permanently delete your account at any time in{" "}
            <Link href="/settings" className="text-blue-600 hover:underline">
              Account Settings
            </Link>
            . We may suspend accounts that abuse sending limits, generate high
            bounce or complaint rates, or violate these Terms.
          </p>
        </section>
      </div>
    </main>
  );
}
