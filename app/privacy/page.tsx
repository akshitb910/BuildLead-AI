import PublicFooter from "@/components/layout/PublicFooter";
import PublicHeader from "@/components/layout/PublicHeader";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "How BuildLead AI collects, processes, stores, and deletes account, project intelligence, and public business contact data.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#080B14] text-[#F1F5F9]">
      <PublicHeader />

      <main className="animate-page-in mx-auto w-full max-w-3xl flex-1 px-5 py-14 sm:px-8 sm:py-16">
        <p className="text-xs font-semibold uppercase tracking-wider text-[#5B8CFF]">
          Legal &amp; Privacy
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#F1F5F9]">
          Privacy Policy
        </h1>
        <p className="mt-2 text-xs text-[#718096]">
          Last updated: December 27, 2026
        </p>

        <div className="surface-card mt-8 space-y-7 p-6 text-sm leading-7 text-[#A1AEC2] sm:p-8">
          <section>
            <h2 className="text-base font-semibold text-[#F1F5F9]">
              1. Information We Collect
            </h2>
            <p className="mt-2">
              We collect account information you provide (name, email address,
              and optional sender identity details), business and product
              catalog records you create, and publicly available project and
              business contact records discovered during workspace research.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-[#F1F5F9]">
              2. Public Project &amp; Business Contact Data
            </h2>
            <p className="mt-2">
              BuildLead AI discovers publicly published commercial, hospitality,
              infrastructure, and industrial project announcements and
              associated publicly listed business contact details, preserving
              the original source URL for verification. We do not sell personal
              consumer lists.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-[#F1F5F9]">
              3. Infrastructure &amp; Third-Party Processors
            </h2>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>Vercel — application hosting and edge delivery</li>
              <li>Neon PostgreSQL — primary relational database storage</li>
              <li>Google OAuth — optional authentication sign-in</li>
              <li>Firecrawl — public web search and page extraction</li>
              <li>Google Gemini — AI opportunity parsing, matching &amp; drafting</li>
              <li>Resend — transactional OTP and user-approved email delivery</li>
            </ul>
          </section>

          <section>
            <h2 className="text-base font-semibold text-[#F1F5F9]">
              4. Email Opt-Out &amp; Permanent Suppression
            </h2>
            <p className="mt-2">
              Every outreach email supports one-click unsubscribe via{" "}
              <Link href="/unsubscribe" className="text-[#5B8CFF] hover:underline">
                /unsubscribe
              </Link>
              . Opt-out requests, hard bounces, and spam complaints are stored
              in a permanent suppression list so suppressed recipients are not
              contacted again.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-[#F1F5F9]">
              5. Account &amp; Data Deletion
            </h2>
            <p className="mt-2">
              Authenticated users can permanently delete their account and
              associated workspace data directly from{" "}
              <Link href="/settings" className="text-[#5B8CFF] hover:underline">
                Settings
              </Link>{" "}
              or submit a privacy request via our{" "}
              <Link href="/contact" className="text-[#5B8CFF] hover:underline">
                Contact page
              </Link>
              . Suppression entries required to honor recipient opt-outs may be
              retained as permitted by law.
            </p>
          </section>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}
