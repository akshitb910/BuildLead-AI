import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy Policy — BuildLead AI",
  description:
    "How BuildLead AI collects, processes, protects, and deletes account, business, project, and B2B contact data.",
};

export default function PrivacyPolicyPage() {
  return (
    <main className="mx-auto max-w-3xl px-5 py-16 text-slate-200 sm:px-8">
      <Link
        href="/"
        className="text-xs font-semibold text-sky-400 hover:underline"
      >
        ← Back to BuildLead AI
      </Link>

      <h1 className="mt-4 text-3xl font-bold tracking-tight text-white sm:text-4xl">
        Privacy Policy
      </h1>
      <p className="mt-2 text-xs text-slate-400">
        Last updated: December 2026
      </p>

      <div className="card-elevated mt-8 space-y-6 rounded-2xl p-6 text-sm leading-7 text-slate-300 sm:p-8">
        <section>
          <h2 className="text-base font-bold text-white">
            1. Information We Collect
          </h2>
          <p className="mt-2">
            When you create a BuildLead AI account, we collect your name,
            official business email address, optional mobile number for sender
            verification, and the business profiles, product catalogs,
            applications, and customer segments you configure.
          </p>
        </section>

        <section>
          <h2 className="text-base font-bold text-white">
            2. Publicly Sourced Project &amp; Business Contact Data
          </h2>
          <p className="mt-2">
            BuildLead AI indexes publicly accessible commercial project
            announcements, tenders, and official company contact pages. Source
            URLs are stored alongside extracted project records so users can
            independently verify every opportunity. BuildLead AI does not
            fabricate personal contact data.
          </p>
        </section>

        <section>
          <h2 className="text-base font-bold text-white">
            3. Outreach Suppression &amp; Recipient Rights
          </h2>
          <p className="mt-2">
            Every outreach email sent via BuildLead AI includes a one-click
            unsubscribe link and standard{" "}
            <code className="rounded bg-white/[0.08] px-1.5 py-0.5 text-xs">
              List-Unsubscribe
            </code>{" "}
            headers. Unsubscribed recipients, bounced addresses, and WhatsApp{" "}
            <code className="rounded bg-white/[0.08] px-1.5 py-0.5 text-xs">
              STOP
            </code>{" "}
            opt-outs are added to a permanent suppression list and excluded from
            future outreach.
          </p>
        </section>

        <section>
          <h2 className="text-base font-bold text-white">
            4. AI Processing &amp; Third-Party Infrastructure Providers
          </h2>
          <p className="mt-2">
            BuildLead AI uses vetted third-party service providers to operate
            the platform: PostgreSQL database hosting (Neon), application
            hosting (Vercel), authentication (Google OAuth / email OTP), live
            web search and extraction (Firecrawl and public search fallbacks),
            AI language processing for lead summaries, email drafts, and
            Personal AI responses (Google Gemini or OpenAI when configured), and
            transactional/outreach email delivery (Resend). We do not sell your
            account or customer data to third-party data brokers.
          </p>
        </section>

        <section>
          <h2 className="text-base font-bold text-white">
            5. Data Isolation &amp; Security
          </h2>
          <p className="mt-2">
            All business profiles, product catalogs, discovered opportunities,
            and outreach logs are strictly scoped to the authenticated account
            owner on the server. Credentials and API keys are never exposed in
            client-side code.
          </p>
        </section>

        <section>
          <h2 className="text-base font-bold text-white">
            6. Data Retention, User Rights &amp; Account Deletion
          </h2>
          <p className="mt-2">
            We retain your workspace data while your account remains active. You
            can permanently delete your account and associated business records
            at any time from{" "}
            <Link href="/settings" className="text-sky-400 hover:underline">
              Account Settings (/settings)
            </Link>{" "}
            while signed in, or by submitting a request through our{" "}
            <Link href="/contact?topic=privacy" className="text-sky-400 hover:underline">
              Contact &amp; Privacy page
            </Link>
            . Suppression records may be retained solely to honor opt-out
            requests. Users are responsible for complying with applicable data
            protection and commercial outreach laws in their operating
            jurisdictions (including India&apos;s DPDP Act, GDPR, and CAN-SPAM
            where applicable).
          </p>
        </section>
      </div>
    </main>
  );
}
