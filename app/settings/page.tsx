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
  title: "Account Settings & Integrations",
  description:
    "View your BuildLead AI plan limits, honest integration statuses, and manage your account privacy & deletion settings.",
};

type IntegrationState = "Active" | "Fallback Active" | "Not Configured" | "Planned";

export default async function SettingsPage() {
  const session = await auth();
  if (!session?.user?.email) {
    redirect("/login");
  }
  const user = await getUserByEmail(session.user.email);
  if (!user) {
    redirect("/login");
  }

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
          ? `Connected (${aiProvider.toUpperCase()}) for lead summaries, email drafting, and Personal AI Chat.`
          : "Add GEMINI_API_KEY or OPENAI_API_KEY in Vercel to enable AI generation.",
    },
    {
      name: "Web Project & Contact Discovery",
      state: firecrawlKey ? "Active" : "Fallback Active",
      detail: firecrawlKey
        ? "Firecrawl API key present with automatic 0-credit DuckDuckGo & Gemini grounding fallback."
        : "Running via built-in 0-credit DuckDuckGo & Gemini Search fallback (add FIRECRAWL_API_KEY for Firecrawl scraping).",
    },
    {
      name: "Outreach Email Delivery (Resend)",
      state: emailActive ? "Active" : "Not Configured",
      detail: emailActive
        ? "Resend API configured with Reply-To routing, List-Unsubscribe headers, and permanent bounce/opt-out suppression."
        : "Requires RESEND_API_KEY in server environment variables.",
    },
    {
      name: "24/7 Background Scheduled Discovery (Cron)",
      state: cronActive ? "Active" : "Not Configured",
      detail: cronActive
        ? "CRON_SECRET is configured for automated server-side recurring cycles."
        : "Set matching CRON_SECRET in Vercel & GitHub Actions Secrets to run automated discovery while the browser is closed.",
    },
    {
      name: "WhatsApp Outreach",
      state: waStatus.configured ? "Active" : "Fallback Active",
      detail: waStatus.configured
        ? `Cloud API connected (${waStatus.label}) with STOP opt-out protection.`
        : "1-click wa.me click-to-chat is active; automated cloud sending requires Meta WhatsApp Cloud API or Twilio credentials.",
    },
    {
      name: "SMS / WhatsApp Mobile OTP",
      state: smsStatus.configured ? "Active" : "Not Configured",
      detail: smsStatus.configured
        ? `Connected via ${smsStatus.provider}.`
        : "Email OTP is active; SMS mobile OTP requires Fast2SMS, Twilio, or MSG91 credentials.",
    },
    {
      name: "Online Card Billing (Stripe)",
      state: stripeActive ? "Active" : "Not Configured",
      detail: stripeActive
        ? "Stripe checkout & billing portal active."
        : "Beta mode — no card checkout active yet. Contact support to request higher plan limits.",
    },
    {
      name: "CRM Sync (HubSpot / Zoho / Salesforce)",
      state: "Planned",
      detail: "On the roadmap. CSV export is available today in Opportunities.",
    },
  ];

  const badgeStyle: Record<IntegrationState, string> = {
    Active: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    "Fallback Active": "bg-sky-500/15 text-sky-300 border-sky-500/30",
    "Not Configured": "bg-amber-500/15 text-amber-200 border-amber-500/30",
    Planned: "bg-white/[0.06] text-slate-300 border-white/[0.12]",
  };

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-5 py-10 pb-24 text-slate-100 sm:px-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/dashboard"
            className="text-xs font-semibold text-sky-400 hover:underline"
          >
            ← Back to Dashboard
          </Link>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Account Settings &amp; Integrations
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Manage your account, inspect real integration statuses, and control
            your data privacy.
          </p>
        </div>

        <Link
          href="/contact"
          className="rounded-xl border border-white/[0.12] bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/[0.08]"
        >
          Contact Support
        </Link>
      </header>

      {/* ACCOUNT & PLAN SUMMARY */}
      <section className="card-elevated rounded-2xl p-6">
        <h2 className="text-base font-bold text-white">Account &amp; Plan</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Signed-in Email
            </p>
            <p className="mt-1 truncate text-sm font-semibold text-white">
              {user.email}
            </p>
          </div>
          <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Active Plan Tier
            </p>
            <p className="mt-1 text-sm font-semibold text-sky-300">
              {dailyQuota.limits.displayName}
            </p>
          </div>
          <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Daily Email Quota
            </p>
            <p className="mt-1 text-sm font-semibold text-emerald-300">
              {dailyQuota.dailyEmailsSent.used} / {dailyQuota.dailyEmailsSent.limit} sent today
            </p>
          </div>
        </div>
      </section>

      {/* HONEST INTEGRATIONS STATUS MATRIX */}
      <section className="card-elevated rounded-2xl p-6">
        <h2 className="text-base font-bold text-white">
          Platform Integration Status
        </h2>
        <p className="mt-1 text-xs text-slate-400">
          Live server-side status of every integration — no simulated or
          placeholder badges.
        </p>

        <div className="mt-4 divide-y divide-white/[0.07]">
          {integrations.map((item) => (
            <div
              key={item.name}
              className="flex flex-wrap items-start justify-between gap-3 py-3.5 first:pt-0 last:pb-0"
            >
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-white">{item.name}</p>
                <p className="mt-0.5 text-xs leading-5 text-slate-400">
                  {item.detail}
                </p>
              </div>
              <span
                className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badgeStyle[item.state]}`}
              >
                {item.state}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* SELF-SERVICE ACCOUNT DELETION */}
      <AccountSettingsClient email={user.email} />
    </main>
  );
}
