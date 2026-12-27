import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "How BuildLead AI collects, processes, protects, and deletes account, business, public project, and contact data.",
  alternates: {
    canonical: "/privacy",
  },
};

export default function PrivacyPolicyPage() {
  return (
    <main className="mx-auto max-w-3xl px-5 py-14 text-slate-900 sm:px-8">
      <Link
        href="/"
        className="text-xs font-semibold text-blue-600 hover:underline"
      >
        ← Back to BuildLead AI
      </Link>

      <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900">
        Privacy Policy
      </h1>
      <p className="mt-1.5 text-xs text-slate-500">
        Last updated: December 27, 2026
      </p>

      <div className="surface-card mt-6 space-y-6 p-6 text-sm leading-7 text-slate-600 sm:p-8">
        <section>
          <h2 className="text-base font-semibold text-slate-900">
            1. Information We Collect
          </h2>
          <p className="mt-1.5">
            When you create a BuildLead AI account, we collect your name,
            business email address, optional mobile number, and the business
            profiles, product catalogs, applications, and customer segments you
            configure.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-slate-900">
            2. Public Project &amp; Business Contact Data
          </h2>
          <p className="mt-1.5">
            BuildLead AI indexes publicly accessible project announcements,
            tenders, and official business contact pages. Original source URLs
            are preserved alongside extracted records so users can verify every
            opportunity. BuildLead AI does not fabricate personal contacts.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-slate-900">
            3. Outreach Suppression &amp; Recipient Rights
          </h2>
          <p className="mt-1.5">
            Outreach emails include one-click unsubscribe links and standard{" "}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-800">
              List-Unsubscribe
            </code>{" "}
            headers. Opt-outs, hard bounces, spam complaints, and WhatsApp{" "}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-800">
              STOP
            </code>{" "}
            requests are permanently suppressed from future sends.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-slate-900">
            4. AI Processing &amp; Infrastructure Providers
          </h2>
          <p className="mt-1.5">
            BuildLead AI relies on Neon (PostgreSQL hosting), Vercel
            (application hosting), Google OAuth / Email OTP (authentication),
            Firecrawl and public search fallbacks (web discovery), Google Gemini
            or OpenAI when configured (AI summaries and drafts), and Resend
            (email delivery). We do not sell customer data to data brokers.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-slate-900">
            5. Data Isolation, Retention &amp; Account Deletion
          </h2>
          <p className="mt-1.5">
            Workspace records are strictly scoped to the authenticated account
            owner on the server. You can permanently delete your account and
            associated records anytime in{" "}
            <Link href="/settings" className="text-blue-600 hover:underline">
              Account Settings (/settings)
            </Link>{" "}
            or request assistance via{" "}
            <Link href="/contact?topic=privacy" className="text-blue-600 hover:underline">
              Contact &amp; Support
            </Link>
            . Suppression entries may be retained solely to honor recipient
            opt-outs.
          </p>
        </section>
      </div>
    </main>
  );
}
