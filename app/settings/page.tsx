import { auth } from "@/auth";
import AccountSettingsClient from "@/components/settings/AccountSettingsClient";
import { getConfiguredAiProvider } from "@/src/lib/ai/provider";
import { getUserByEmail } from "@/src/lib/auth/sync-user";
import { getMessageOtpGatewayStatus } from "@/src/lib/auth/verify-contact";
import { isCronSecretConfigured } from "@/src/lib/autopilot/diagnostics";
import { isStripeConfigured } from "@/src/lib/billing/stripe";
import { hasFirecrawlApiKey } from "@/src/lib/firecrawl/client";
import { isEmailDeliveryConfigured } from "@/src/lib/outreach/send-email";
import { getWhatsAppProviderStatus } from "@/src/lib/outreach/whatsapp";
import { getUserDailyEmailQuota } from "@/src/lib/quotas/usage";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Settings & Integrations",
  description:
    "Manage your BuildLead AI account, view server-side integration status, and control data privacy.",
};

type IntegrationState = "Active" | "Fallback Active" | "Not Configured" | "Planned";

export default async function SettingsPage() {
  const session = await auth();
  if (!session?.user?.email) redirect("/login");
  const user = await getUserByEmail(session.user.email);
  if (!user) redirect("/login");

  const dailyQuota = await getUserDailyEmailQuota(user.id);
  const aiProvider = getConfiguredAiProvider();
  const emailActive = isEmailDeliveryConfigured();
  const cronActive = isCronSecretConfigured();
  const firecrawlKey = hasFirecrawlApiKey();
  const waStatus = getWhatsAppProviderStatus();
  const smsStatus = getMessageOtpGatewayStatus();
  const stripeActive = isStripeConfigured();

  const integrations: Array<{
    name: string;
    state: IntegrationState;
    detail: string;
  }> = [
    {
      name: "AI Intelligence & Personal AI",
      state: aiProvider !== "none" ? "Active" : "Not Configured",
      detail:
        aiProvider !== "none"
          ? `Connected (${aiProvider.toUpperCase()}) for lead summaries, email drafting, and Personal AI.`
          : "Add GEMINI_API_KEY or OPENAI_API_KEY to enable AI generation.",
    },
    {
      name: "Web Project & Contact Discovery",
      state: firecrawlKey ? "Active" : "Fallback Active",
      detail: firecrawlKey
        ? "Firecrawl API key configured with automatic 0-credit DuckDuckGo & Gemini fallback."
        : "Using built-in 0-credit DuckDuckGo & Gemini Search fallback.",
    },
    {
      name: "Outreach Email Delivery (Resend)",
      state: emailActive ? "Active" : "Not Configured",
      detail: emailActive
        ? "Resend configured with Reply-To routing, List-Unsubscribe headers, and permanent suppression."
        : "Requires RESEND_API_KEY in server environment variables.",
    },
    {
      name: "Inbound Reply & Bounce Webhooks (Resend)",
      state: process.env.RESEND_WEBHOOK_SECRET?.trim()
        ? "Active"
        : "Not Configured",
      detail: process.env.RESEND_WEBHOOK_SECRET?.trim()
        ? "Automatic reply stop-on-reply and hard-bounce permanent suppression active."
        : "Set RESEND_WEBHOOK_SECRET in Vercel and point Resend webhooks to https://buildlead.akshitb.com/api/webhooks/resend.",
    },
    {
      name: "Contact Form Support Inbox",
      state:
        process.env.SUPPORT_EMAIL?.trim() ||
        process.env.CONTACT_NOTIFICATION_EMAIL?.trim()
          ? "Active"
          : "Fallback Active",
      detail:
        process.env.SUPPORT_EMAIL?.trim() ||
        process.env.CONTACT_NOTIFICATION_EMAIL?.trim()
          ? "Contact page submissions save to PostgreSQL and forward straight to your configured support inbox."
          : "Submissions save to PostgreSQL; set SUPPORT_EMAIL in Vercel to receive instant email notifications.",
    },
    {
      name: "Background Scheduled Worker (Cron)",
      state: cronActive ? "Active" : "Not Configured",
      detail: cronActive
        ? "CRON_SECRET configured for 15-minute scheduled discovery, outreach, and 30-day follow-up ticks."
        : "Set CRON_SECRET in Vercel and GitHub Actions Secrets.",
    },
    {
      name: "WhatsApp Outreach",
      state: waStatus.configured ? "Active" : "Fallback Active",
      detail: waStatus.configured
        ? `Cloud API connected (${waStatus.label}) with STOP opt-out protection.`
        : "1-click wa.me links active; automated cloud sending requires Meta Cloud or Twilio credentials.",
    },
    {
      name: "SMS / WhatsApp Mobile OTP",
      state: smsStatus.configured ? "Active" : "Not Configured",
      detail: smsStatus.configured
        ? `Connected via ${smsStatus.provider}.`
        : "Email OTP is active; SMS OTP requires Fast2SMS, Twilio, or MSG91 keys.",
    },
    {
      name: "Online Card Billing (Stripe)",
      state: stripeActive ? "Active" : "Not Configured",
      detail: stripeActive
        ? "Stripe checkout & billing portal active."
        : "Beta mode — no card checkout active yet.",
    },
    {
      name: "CRM Sync (HubSpot / Zoho / Salesforce)",
      state: "Planned",
      detail: "On the roadmap. CSV export is available today in Opportunities.",
    },
  ];

  const badgeStyle: Record<IntegrationState, string> = {
    Active: "border-[#34D399]/35 bg-[#34D399]/10 text-[#6EE7B7]",
    "Fallback Active": "border-[#38BDF8]/35 bg-[#38BDF8]/10 text-[#7DD3FC]",
    "Not Configured": "border-[#FBBF24]/35 bg-[#FBBF24]/10 text-[#FDE68A]",
    Planned: "border-[#263247] bg-[#0D1220] text-[#A1AEC2]",
  };

  return (
    <main className="animate-page-in mx-auto max-w-4xl space-y-6 px-5 py-10 pb-24 text-[#F1F5F9] sm:px-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/dashboard"
            className="text-xs font-medium text-[#5B8CFF] transition-colors hover:text-[#93C5FD]"
          >
            ← Back to Overview
          </Link>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[#F1F5F9]">
            Settings &amp; Integrations
          </h1>
          <p className="mt-1 text-xs text-[#A1AEC2]">
            Account details, live server-side integration status, and data privacy controls.
          </p>
        </div>
        <Link href="/contact" className="btn-secondary px-3.5 py-2 text-xs">
          Contact Support
        </Link>
      </header>

      <section className="surface-card p-6">
        <h2 className="text-sm font-semibold text-[#F1F5F9]">Account &amp; Plan</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <div className="rounded-lg border border-[#263247] bg-[#0D1220] p-3.5">
            <p className="text-[11px] font-medium text-[#718096]">Email</p>
            <p className="mt-1 truncate text-sm font-semibold text-[#F1F5F9]">
              {user.email}
            </p>
          </div>
          <div className="rounded-lg border border-[#263247] bg-[#0D1220] p-3.5">
            <p className="text-[11px] font-medium text-[#718096]">Plan Tier</p>
            <p className="mt-1 text-sm font-semibold text-[#5B8CFF]">
              {dailyQuota.limits.displayName}
            </p>
          </div>
          <div className="rounded-lg border border-[#263247] bg-[#0D1220] p-3.5">
            <p className="text-[11px] font-medium text-[#718096]">Daily Email Quota</p>
            <p className="mt-1 text-sm font-semibold text-[#F1F5F9]">
              {dailyQuota.dailyEmailsSent.used} / {dailyQuota.dailyEmailsSent.limit} sent today
            </p>
          </div>
        </div>
      </section>

      <section className="surface-card p-6">
        <h2 className="text-sm font-semibold text-[#F1F5F9]">
          Platform Integration Status
        </h2>
        <p className="mt-1 text-xs text-[#A1AEC2]">
          Real server-side status of every integration.
        </p>

        <div className="mt-4 divide-y divide-[#263247]/80">
          {integrations.map((item) => (
            <div
              key={item.name}
              className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
            >
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-[#F1F5F9]">{item.name}</p>
                <p className="mt-0.5 text-xs leading-5 text-[#A1AEC2]">
                  {item.detail}
                </p>
              </div>
              <span
                className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${badgeStyle[item.state]}`}
              >
                {item.state}
              </span>
            </div>
          ))}
        </div>
      </section>

      <AccountSettingsClient
        email={user.email}
        initialName={user.name || ""}
      />
    </main>
  );
}
