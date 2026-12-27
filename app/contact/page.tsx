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
    <main className="mx-auto max-w-4xl px-5 py-14 text-slate-900 sm:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="text-xs font-semibold text-blue-600 hover:underline"
        >
          ← Back to BuildLead AI
        </Link>
        <div className="flex items-center gap-4 text-xs font-medium text-slate-600">
          <Link href="/pricing" className="hover:text-slate-900">
            Pricing
          </Link>
          <Link href="/privacy" className="hover:text-slate-900">
            Privacy
          </Link>
          <Link href="/login" className="font-semibold text-blue-600 hover:underline">
            Sign in
          </Link>
        </div>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <p className="text-xs font-semibold uppercase tracking-widest text-blue-600">
            Contact &amp; Support
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
            Talk to the BuildLead AI team
          </h1>
          <p className="mt-3 text-sm leading-6 text-slate-600">
            Need higher plan limits during beta, help configuring custom domain
            email sending, or assistance with your workspace? Send us a message
            and we&apos;ll reply by email.
          </p>

          <div className="surface-card mt-6 space-y-3 p-5 text-xs leading-6 text-slate-600">
            <div>
              <p className="font-semibold text-slate-900">Plan &amp; Sales Inquiries</p>
              <p>
                Request Growth Pro (50/day, 2 businesses) or Multi-Business
                Scale (100/day, 4 businesses) onboarding.
              </p>
            </div>
            <div>
              <p className="font-semibold text-slate-900">Privacy &amp; Data Deletion</p>
              <p>
                Signed-in users can permanently delete their account anytime in{" "}
                <Link href="/settings" className="text-blue-600 hover:underline">
                  Account Settings
                </Link>
                .
              </p>
            </div>
          </div>
        </div>

        <div className="surface-card p-6 sm:p-8 lg:col-span-7">
          <ContactForm initialTopic={initialTopic} initialPlan={initialPlan} />
        </div>
      </div>
    </main>
  );
}
