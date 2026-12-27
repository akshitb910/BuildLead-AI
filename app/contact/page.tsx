import { auth } from "@/auth";
import ContactForm from "@/components/contact/ContactForm";
import PublicFooter from "@/components/layout/PublicFooter";
import PublicHeader from "@/components/layout/PublicHeader";
import { Mail, Shield, Sparkles } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Contact & Support",
  description:
    "Contact BuildLead AI for beta access, product support, privacy requests, or enterprise onboarding.",
  alternates: { canonical: "/contact" },
};

export default async function ContactPage() {
  const session = await auth();
  const isSignedIn = Boolean(session?.user?.email);

  return (
    <div className="flex min-h-screen flex-col bg-[#080B14] text-[#F1F5F9]">
      <PublicHeader isSignedIn={isSignedIn} />

      <main className="animate-page-in mx-auto w-full max-w-5xl flex-1 px-5 py-14 sm:px-8 sm:py-20">
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#5B8CFF]">
              Contact &amp; Support
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#F1F5F9]">
              Talk to the BuildLead AI team
            </h1>
            <p className="mt-3 text-sm leading-6 text-[#A1AEC2]">
              Questions about project discovery, beta access, product matching,
              or data privacy? Send a message and we will respond directly.
            </p>

            <div className="mt-8 space-y-4">
              {[
                {
                  icon: Sparkles,
                  title: "Beta Access & Custom Volume",
                  desc: "Request higher discovery quotas or multi-brand workspace limits.",
                },
                {
                  icon: Mail,
                  title: "Technical & Outreach Support",
                  desc: "Help with Resend sender verification, webhooks, or Firecrawl setup.",
                },
                {
                  icon: Shield,
                  title: "Privacy & Opt-Out Requests",
                  desc: "Request data deletion, suppression confirmation, or security disclosures.",
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="surface-card flex items-start gap-3.5 p-4"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#263247] bg-[#0D1220] text-[#5B8CFF]">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div>
                      <h2 className="text-sm font-semibold text-[#F1F5F9]">
                        {item.title}
                      </h2>
                      <p className="mt-0.5 text-xs leading-5 text-[#A1AEC2]">
                        {item.desc}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="surface-elevated p-6 sm:p-8">
              <ContactForm />
            </div>
          </div>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}
