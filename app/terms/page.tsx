import PublicFooter from "@/components/layout/PublicFooter";
import PublicHeader from "@/components/layout/PublicHeader";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Terms of Service",
  description:
    "Terms of Service governing use of BuildLead AI B2B project intelligence, product matching, and outreach workflows.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#080B14] text-[#F1F5F9]">
      <PublicHeader />

      <main className="animate-page-in mx-auto w-full max-w-3xl flex-1 px-5 py-14 sm:px-8 sm:py-16">
        <p className="text-xs font-semibold uppercase tracking-wider text-[#5B8CFF]">
          Legal &amp; Terms
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#F1F5F9]">
          Terms of Service
        </h1>
        <p className="mt-2 text-xs text-[#718096]">
          Last updated: January 1, 2027
        </p>

        <div className="mt-6 rounded-xl border border-[#FBBF24]/30 bg-[#FBBF24]/10 p-4 text-xs leading-6 text-[#FDE68A]">
          <strong>Address &amp; Jurisdiction Pending Confirmation:</strong>{" "}
          Registered business address and governing jurisdiction below are
          marked for final owner confirmation prior to paid commercial billing.
        </div>

        <div className="surface-card mt-6 space-y-7 p-6 text-sm leading-7 text-[#A1AEC2] sm:p-8">
          <section>
            <h2 className="text-base font-semibold text-[#F1F5F9]">
              1. Operator Identity
            </h2>
            <p className="mt-2">
              BuildLead AI (<code className="text-[#38BDF8]">https://buildlead.akshitb.com</code>) is operated by{" "}
              <span className="font-medium text-[#F1F5F9]">Akshit Bansal</span>
              , located at{" "}
              <span className="text-[#F1F5F9]">
                [Registered Business Address — Owner to confirm]
              </span>
              .
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-[#F1F5F9]">
              2. Acceptable Use &amp; Responsible B2B Outreach
            </h2>
            <p className="mt-2">
              You agree to use BuildLead AI solely for lawful B2B project
              research and responsible commercial communication. You are
              responsible for reviewing AI-generated drafts before approval,
              verifying public source data, complying with applicable email and
              privacy laws (including CAN-SPAM, GDPR, and DPDP where
              applicable), and honoring all recipient opt-out requests.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-[#F1F5F9]">
              3. Public-Source Data &amp; AI-Generated Content
            </h2>
            <p className="mt-2">
              Project opportunities and business contact details are extracted
              from publicly accessible web sources and may change without
              notice. AI-generated summaries, match scores, and draft emails are
              provided as decision-support tools and must be reviewed for
              accuracy before relying on them.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-[#F1F5F9]">
              4. Subscriptions, Cancellation &amp; Refunds
            </h2>
            <p className="mt-2">
              Paid subscription plans renew monthly and may be canceled at any
              time prior to the next billing date to stop future charges.
              Subscribers are eligible for a full refund within a{" "}
              <span className="font-medium text-[#F1F5F9]">
                24-hour refund window
              </span>{" "}
              from the time of purchase by contacting support via{" "}
              <Link href="/contact" className="text-[#5B8CFF] hover:underline">
                /contact
              </Link>
              . Requests submitted after 24 hours are non-refundable, though
              plan access continues through the end of the active billing cycle.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-[#F1F5F9]">
              5. Account Termination &amp; Governing Law
            </h2>
            <p className="mt-2">
              You may delete your account at any time from{" "}
              <Link href="/settings" className="text-[#5B8CFF] hover:underline">
                Settings
              </Link>
              . We may suspend accounts that abuse quotas, attempt unauthorized
              access, or bypass suppression lists. These terms are governed by
              the laws of{" "}
              <span className="text-[#F1F5F9]">
                [Governing Jurisdiction — Owner to confirm]
              </span>
              .
            </p>
          </section>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}
