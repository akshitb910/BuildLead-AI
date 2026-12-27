import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Terms of Service — BuildLead AI",
  description:
    "Terms of Service and acceptable B2B outreach use policy for BuildLead AI.",
};

export default function TermsOfServicePage() {
  return (
    <main className="mx-auto max-w-3xl px-5 py-16 text-slate-200 sm:px-8">
      <Link
        href="/"
        className="text-xs font-semibold text-sky-400 hover:underline"
      >
        ← Back to BuildLead AI
      </Link>

      <h1 className="mt-4 text-3xl font-bold tracking-tight text-white sm:text-4xl">
        Terms of Service
      </h1>
      <p className="mt-2 text-xs text-slate-400">
        Last updated: December 2026
      </p>

      <div className="card-elevated mt-8 space-y-6 rounded-2xl p-6 text-sm leading-7 text-slate-300 sm:p-8">
        <section>
          <h2 className="text-base font-bold text-white">
            1. Scope of Service
          </h2>
          <p className="mt-2">
            BuildLead AI provides B2B project discovery, product-to-project
            matching, lead intelligence, and outreach workflow software for
            manufacturers, suppliers, and commercial B2B teams.
          </p>
        </section>

        <section>
          <h2 className="text-base font-bold text-white">
            2. Lawful &amp; Ethical Outreach
          </h2>
          <p className="mt-2">
            You are responsible for ensuring that all email and messaging
            outreach sent through your account complies with applicable laws
            (including CAN-SPAM, GDPR, India DPDP Act, and WhatsApp Business
            Platform policies). You may not impersonate another organization,
            bypass suppression lists, or send unsolicited spam.
          </p>
        </section>

        <section>
          <h2 className="text-base font-bold text-white">
            3. Source Verification &amp; AI Assistance
          </h2>
          <p className="mt-2">
            AI-generated opportunity summaries, relevance scores, and draft
            messages are provided to accelerate B2B research. Always review
            source links and draft copy before approving outreach or automated
            workflows.
          </p>
        </section>

        <section>
          <h2 className="text-base font-bold text-white">
            4. Usage Limits &amp; Plans
          </h2>
          <p className="mt-2">
            Account quotas (number of businesses, monthly discovery runs, and
            daily email sending limits) are enforced server-side according to
            your active subscription tier. Paid billing is activated only when a
            supported payment provider is configured and confirmed.
          </p>
        </section>

        <section>
          <h2 className="text-base font-bold text-white">
            5. Account Termination
          </h2>
          <p className="mt-2">
            You may stop using BuildLead AI or delete your account at any time.
            We reserve the right to suspend accounts that abuse sending limits,
            trigger excessive bounce/complaint rates, or violate these terms.
          </p>
        </section>
      </div>
    </main>
  );
}
