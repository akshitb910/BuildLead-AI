import ContactForm from "@/components/contact/ContactForm";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Contact & Support",
  description:
    "Contact BuildLead AI for plan access, onboarding help, technical support, or data privacy requests.",
  alternates: {
    canonical: "/contact",
  },
};

export default async function ContactPage({
  searchParams,
}: {
  searchParams: Promise<{ topic?: string; plan?: string }>;
}) {
  const params = await searchParams;
  const initialTopic =
    typeof params?.topic === "string" ? params.topic : "general";
  const initialPlan = typeof params?.plan === "string" ? params.plan : "";

  return (
    <main className="mx-auto max-w-4xl px-5 py-14 text-slate-100 sm:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="text-xs font-semibold text-sky-400 hover:underline"
        >
          ← Back to BuildLead AI
        </Link>
        <div className="flex items-center gap-4 text-xs font-semibold text-slate-400">
          <Link href="/pricing" className="hover:text-white">
            Pricing
          </Link>
          <Link href="/privacy" className="hover:text-white">
            Privacy
          </Link>
          <Link href="/login" className="text-sky-300 hover:underline">
            Sign in
          </Link>
        </div>
      </div>

      <div className="mt-6 grid gap-8 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sky-400">
            Contact &amp; Support
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-white">
            Talk to the BuildLead AI team
          </h1>
          <p className="mt-3 text-sm leading-6 text-slate-300">
            Need higher plan limits during beta, help configuring custom domain
            email sending, or assistance with your workspace? Send us a message
            and we&apos;ll reply directly by email.
          </p>

          <div className="mt-6 space-y-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-5 text-xs leading-6 text-slate-300">
            <div>
              <p className="font-semibold text-white">Plan &amp; Sales Inquiries</p>
              <p className="text-slate-400">
                Request Growth Pro (50/day, 2 businesses) or Multi-Business
                Scale (100/day, 4 businesses) onboarding.
              </p>
            </div>
            <div>
              <p className="font-semibold text-white">Privacy &amp; Opt-Out Requests</p>
              <p className="text-slate-400">
                Signed-in users can also delete their account anytime in{" "}
                <Link href="/settings" className="text-sky-300 hover:underline">
                  Account Settings
                </Link>
                .
              </p>
            </div>
          </div>
        </div>

        <div className="card-elevated rounded-2xl p-6 sm:p-8 lg:col-span-7">
          <ContactForm initialTopic={initialTopic} initialPlan={initialPlan} />
        </div>
      </div>
    </main>
  );
}
