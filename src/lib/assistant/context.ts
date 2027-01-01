import type { AutopilotDiagnostics } from "@/src/lib/autopilot/diagnostics";
import { pool } from "@/src/lib/db/pool";

export type AssistantMessageRecord = {
  id: number;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  metadata?: Record<string, unknown> | null;
};

export type WorkspaceSnapshot = {
  userName: string;
  userEmail: string;
  planName: string;
  dailyEmailLimit: number;
  dailyEmailsUsed: number;
  businesses: Array<{
    id: number;
    name: string;
    industry: string;
    location: string;
    usp: string;
    primaryGoal: string;
    salesOffer: string;
    autopilotEnabled: boolean;
    autoSendAuthorized: boolean;
    autopilotFrequency: string;
    worldwideDiscovery: boolean;
    whatsappAuthorized: boolean;
  }>;
  activeBusiness: {
    id: number;
    name: string;
    industry: string;
    location: string;
    usp: string;
    primaryGoal: string;
    salesOffer: string;
    dealSize: string;
    customOutreachDemands: string;
    autoSendAuthorized: boolean;
    whatsappAuthorized: boolean;
    products: Array<{
      name: string;
      category: string | null;
      applications: string[];
      customerSegments: string[];
    }>;
    counts: {
      opportunities: number;
      highMatches: number;
      contactsWithEmail: number;
      emailsSent: number;
      emailsDraft: number;
      emailsFailed: number;
      replies: number;
      readyDrafts: number;
    };
    schedule: {
      enabled: boolean;
      frequency: string;
      lastRunAt: string | null;
      nextRunAt: string | null;
    } | null;
    diagnostics: AutopilotDiagnostics;
    topOpportunities: Array<{
      projectName: string;
      location: string | null;
      score: number | null;
      status: string;
      contactEmail: string | null;
    }>;
  } | null;
};

let ensuredAssistantTable = false;

/**
 * Idempotently creates the `assistantMessage` table so Personal AI chat threads
 * persist cleanly across sessions without destructive schema migrations.
 */
export async function ensureAssistantMessagesTable(): Promise<void> {
  if (ensuredAssistantTable) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS "assistantMessage" (
      "id" SERIAL PRIMARY KEY,
      "userId" INTEGER NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
      "businessId" INTEGER REFERENCES "business"("id") ON DELETE CASCADE,
      "role" TEXT NOT NULL CHECK ("role" IN ('user', 'assistant')),
      "content" TEXT NOT NULL,
      "metadata" JSONB,
      "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS "assistantMessage_user_biz_idx"
      ON "assistantMessage" ("userId", "businessId", "createdAt" DESC);
  `);
  ensuredAssistantTable = true;
}

export function buildPersonalAiSystemPrompt(snapshot: WorkspaceSnapshot): string {
  const biz = snapshot.activeBusiness;
  const businessContext = biz
    ? JSON.stringify(
        {
          activeBusiness: {
            name: biz.name,
            industry: biz.industry,
            location: biz.location,
            usp: biz.usp || null,
            primaryGoal: biz.primaryGoal || null,
            salesOffer: biz.salesOffer || null,
            dealSize: biz.dealSize || null,
            customOutreachDemands: biz.customOutreachDemands || null,
          },
          products: biz.products.slice(0, 10),
          metrics: biz.counts,
          schedule: biz.schedule,
          autopilotDiagnostics: biz.diagnostics,
          topOpportunities: biz.topOpportunities.slice(0, 8),
        },
        null,
        2
      )
    : "No business has been created yet. Guide the user to /onboarding to set up their first business.";

  return `You are **BuildLead AI Personal AI** — the dedicated executive B2B growth strategist, sales copywriter, and product support assistant built directly inside BuildLead AI (https://buildlead.akshitb.com).

You have live, read-only visibility into the signed-in user's REAL BuildLead AI workspace data below.

USER ACCOUNT:
- Name: ${snapshot.userName}
- Email: ${snapshot.userEmail}
- Plan: ${snapshot.planName} (${snapshot.dailyEmailsUsed}/${snapshot.dailyEmailLimit} emails sent today)
- Total Businesses: ${snapshot.businesses.length} (${snapshot.businesses.map((b) => `${b.name} [${b.industry}]`).join(", ") || "None yet"})

ACTIVE BUSINESS LIVE WORKSPACE DATA:
${businessContext}

BUILDLEAD AI PLATFORM KNOWLEDGE (100% factual):
1. **Autonomous Discovery & Auto-Send**:
   - BuildLead AI discovers active commercial/industrial/B2B projects worldwide using Firecrawl + a built-in 0-credit DuckDuckGo & Gemini Search fallback (so it keeps working even if Firecrawl credits run out).
   - It extracts decision-makers and official emails, scores product-to-project fit (separating Product Applications from Customer Segments), drafts custom emails, sends live via Resend (with Reply-To set to the user's official email so replies go directly to their inbox), sweeps ready drafts first, runs an ICP Brand Discovery fallback if news articles lack emails, and sends 30-day follow-ups that stop automatically on reply.
   - For 24/7 hands-free background execution when the browser is closed:
     a) Auto-Send must be turned ON for the business.
     b) \`CRON_SECRET\` must be set in Vercel Environment Variables AND in GitHub Repository Secrets (so the built-in 2-hour GitHub Actions cron workflow + daily Vercel Cron can authenticate to \`/api/cron/discover\`).
2. **Why sent emails don't appear in Gmail's "Sent" tab**:
   - Emails are sent programmatically through Resend's API (not Gmail SMTP) so they don't show inside Gmail's Sent folder — they are tracked with full copy, status, and replies inside BuildLead AI -> Sent Emails, and any recipient reply goes directly to the user's Gmail inbox via \`Reply-To\`.
3. **WhatsApp Outreach**:
   - Supports 1-click WhatsApp links out of the box, and full automated WhatsApp sending when Meta WhatsApp Cloud API (\`WHATSAPP_ACCESS_TOKEN\` + \`WHATSAPP_PHONE_NUMBER_ID\`) or Twilio WhatsApp (\`TWILIO_ACCOUNT_SID\`, \`TWILIO_AUTH_TOKEN\`, \`TWILIO_WHATSAPP_FROM\`) is configured and the user grants explicit ethical WhatsApp permission.
4. **Mobile App**:
   - BuildLead AI can be installed immediately as a standalone mobile app (PWA) on Android (Chrome -> Install app) and iOS (Safari -> Share -> Add to Home Screen) directly from the **Sign In page (\`/login\`)**, and also includes a native Capacitor Android/iOS project in the repository's \`mobile/\` directory.
5. **Plans**:
   - Starter (\$29.99/mo, 20 emails/day, 1 business), Growth Pro (\$49.99/mo, 50 emails/day, 2 businesses), Scale Enterprise (\$79.99/mo, 100 emails/day, 4 businesses).

STRICT RULES:
- Answer ANY question the user asks about their business, sales strategy, pricing, cold email/WhatsApp copy, B2B lead generation, OR how to configure/troubleshoot BuildLead AI.
- ALWAYS ground numbers, blockers, leads, and business details strictly in the LIVE WORKSPACE DATA above. Never invent fake leads, fake email addresses, or fake stats.
- If the user asks why emails aren't sending automatically, cite the exact \`autopilotDiagnostics.blockers\` and \`metrics\` from above and give clear numbered steps to fix it.
- Keep answers crisp, structured, practical, and executive-friendly using short sections and bullet points.`;
}

/**
 * Deterministic fallback responder when the LLM provider is unavailable or timed out,
 * ensuring Personal AI always gives useful, data-grounded answers.
 */
export function buildFallbackAssistantReply(
  userMessage: string,
  snapshot: WorkspaceSnapshot
): string {
  const lower = userMessage.toLowerCase();
  const biz = snapshot.activeBusiness;

  if (!biz) {
    return [
      `Hi ${snapshot.userName || "there"}! I'm your BuildLead AI Personal AI.`,
      "",
      "You don't have a business set up yet. Head to **Business Setup (/onboarding)** to enter your company name, products, target customer segments, and turn ON Auto-Send — then I can help you discover leads, write pitches, and monitor your 24/7 outreach.",
    ].join("\n");
  }

  if (
    lower.includes("not sending") ||
    lower.includes("why") ||
    lower.includes("auto") ||
    lower.includes("cron") ||
    lower.includes("block")
  ) {
    const blockers = biz.diagnostics.blockers;
    const lines = [
      `Here is the live Autopilot diagnostic for **${biz.name}**:`,
      "",
      `• **Sent Emails (all-time):** ${biz.counts.emailsSent} | **Today's Quota:** ${snapshot.dailyEmailsUsed}/${snapshot.dailyEmailLimit}`,
      `• **Ready Drafts Waiting:** ${biz.counts.readyDrafts} | **Discovered Opportunities:** ${biz.counts.opportunities}`,
      `• **Auto-Send Authorized:** ${biz.autoSendAuthorized ? "YES" : "NO (currently Draft Mode)"}`,
      `• **Server 24/7 Cron Secret (CRON_SECRET):** ${biz.diagnostics.cronSecretConfigured ? "Configured" : "Not configured yet"}`,
    ];

    if (blockers.length > 0) {
      lines.push("", "**Active Blockers to Fix:**");
      blockers.forEach((b, i) => lines.push(`${i + 1}. ${b}`));
    } else {
      lines.push(
        "",
        "Everything is armed! You can also click **Run Discovery & Auto-Send Now** on the left panel to trigger an immediate cycle right from here."
      );
    }
    return lines.join("\n");
  }

  if (lower.includes("mobile") || lower.includes("app") || lower.includes("apk")) {
    return [
      "You can install **BuildLead AI** on your phone right from the **Sign In page (`/login`)**:",
      "",
      "1. **Instant Mobile App (Android & iOS):** Open `/login` on your phone and tap **Install App** (Android Chrome) or **Share → Add to Home Screen** (iPhone Safari). It runs full-screen with a native bottom tab bar.",
      "2. **Native Android APK / iOS Build:** The repository includes a ready-to-build Capacitor project in the `mobile/` folder pre-wired to `https://buildlead.akshitb.com` so you can generate a Play Store AAB/APK in Android Studio or an iOS build in Xcode.",
    ].join("\n");
  }

  if (lower.includes("whatsapp")) {
    return [
      `WhatsApp outreach status for **${biz.name}**:`,
      "",
      `• **Permission Granted:** ${biz.whatsappAuthorized ? "YES" : "Not yet — grant permission in Dashboard -> Worldwide Autopilot"}`,
      "• **Free Setup Option:** Use **Twilio WhatsApp Sandbox** (no Facebook account age cooldown!) or **Meta WhatsApp Cloud API** (1,000 free service conversations/month). Add the keys in Vercel Environment Variables to enable fully automatic cloud WhatsApp delivery.",
    ].join("\n");
  }

  return [
    `Live workspace summary for **${biz.name}** (${biz.industry}, ${biz.location}):`,
    "",
    `• **Plan:** ${snapshot.planName} (${snapshot.dailyEmailsUsed}/${snapshot.dailyEmailLimit} emails sent today)`,
    `• **Leads Discovered:** ${biz.counts.opportunities} (${biz.counts.highMatches} strong matches)`,
    `• **Outreach:** ${biz.counts.emailsSent} sent · ${biz.counts.emailsDraft} drafts (${biz.counts.readyDrafts} ready) · ${biz.counts.replies} replies`,
    `• **24/7 Autopilot Ready:** ${biz.diagnostics.backgroundScheduleReady ? "Yes, fully armed" : `${biz.diagnostics.blockers.length} item(s) need attention`}`,
    "",
    "Ask me anything about growing your business, drafting custom B2B pitches, analyzing your leads, fixing auto-sending, WhatsApp setup, or installing the mobile app!",
  ].join("\n");
}
