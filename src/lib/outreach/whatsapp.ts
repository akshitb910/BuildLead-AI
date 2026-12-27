import { recordAuditLog } from "@/src/lib/audit/log";
import { pool } from "@/src/lib/db/pool";
import {
  buildCleanGreeting,
  cleanProjectTitleForEmail,
} from "@/src/lib/outreach/email-quality";

export type WhatsAppProviderType = "meta" | "twilio" | "click_to_chat";

export type WhatsAppProviderStatus = {
  configured: boolean;
  provider: WhatsAppProviderType;
  label: string;
};

let whatsappTablesInitialized = false;

/**
 * Idempotently creates additive WhatsApp tracking & ethical suppression tables
 * so every automated WhatsApp message, queue item, reply, and STOP opt-out is
 * audited systematically without requiring manual migrations.
 */
export async function ensureWhatsAppTables(): Promise<void> {
  if (whatsappTablesInitialized) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS "whatsappMessage" (
      "id" serial PRIMARY KEY,
      "businessId" integer NOT NULL REFERENCES "business"("id") ON DELETE CASCADE ON UPDATE CASCADE,
      "opportunityId" integer REFERENCES "opportunity"("id") ON DELETE SET NULL ON UPDATE CASCADE,
      "contactId" integer REFERENCES "contact"("id") ON DELETE SET NULL ON UPDATE CASCADE,
      "toPhone" text NOT NULL,
      "fromNumber" text,
      "body" text NOT NULL,
      "status" text NOT NULL DEFAULT 'QUEUED',
      "provider" text,
      "providerMessageId" text,
      "followUpNumber" integer NOT NULL DEFAULT 0,
      "sentAt" timestamptz,
      "repliedAt" timestamptz,
      "replyText" text,
      "error" text,
      "createdAt" timestamptz NOT NULL DEFAULT now(),
      "updatedAt" timestamptz NOT NULL DEFAULT now()
    );
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS "idx_whatsappMessage_biz_status"
      ON "whatsappMessage" ("businessId", "status", "createdAt" DESC);
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS "idx_whatsappMessage_toPhone"
      ON "whatsappMessage" ("toPhone", "createdAt" DESC);
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS "whatsappSuppression" (
      "phone" text PRIMARY KEY,
      "reason" text NOT NULL DEFAULT 'USER_OPT_OUT',
      "businessId" integer REFERENCES "business"("id") ON DELETE SET NULL ON UPDATE CASCADE,
      "sourceMessage" text,
      "createdAt" timestamptz NOT NULL DEFAULT now()
    );
  `);
  whatsappTablesInitialized = true;
}

/**
 * Reports whether automated server-side WhatsApp sending is configured via
 * Meta WhatsApp Business Cloud API or Twilio WhatsApp API.
 * Even when unconfigured, messages queue cleanly & 1-click `wa.me` links work.
 */
export function getWhatsAppProviderStatus(): WhatsAppProviderStatus {
  const metaToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  const metaPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  if (metaToken && metaPhoneId) {
    return {
      configured: true,
      provider: "meta",
      label: "Meta WhatsApp Cloud API (Auto-Send Active)",
    };
  }

  const twilioSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const twilioAuth = process.env.TWILIO_AUTH_TOKEN?.trim();
  const twilioFrom = process.env.TWILIO_WHATSAPP_FROM?.trim();
  if (twilioSid && twilioAuth && twilioFrom) {
    return {
      configured: true,
      provider: "twilio",
      label: "Twilio WhatsApp API (Auto-Send Active)",
    };
  }

  return {
    configured: false,
    provider: "click_to_chat",
    label: "Auto-Queue + 1-Click WhatsApp Ready (add Meta/Twilio keys for 24/7 cloud auto-send)",
  };
}

export function isWhatsAppCloudConfigured(): boolean {
  return getWhatsAppProviderStatus().configured;
}

/**
 * Normalizes a phone string into E.164 digits without leading '+' for WhatsApp
 * (e.g. "9354032954" with defaultCountryCode "91" -> "919354032954";
 * "+971 50 123 4567" -> "971501234567").
 * Returns null if the number is invalid or looks like a toll-free/extension string.
 */
export function normalizeWhatsAppNumber(
  rawPhone: string | null | undefined,
  defaultCountryCode = "91"
): string | null {
  if (!rawPhone) return null;
  const trimmed = rawPhone.trim();
  if (!trimmed) return null;

  const hasExplicitPlus = trimmed.startsWith("+") || trimmed.startsWith("00");
  let digits = trimmed.replace(/\D/g, "");
  if (digits.startsWith("00")) {
    digits = digits.slice(2);
  }

  // Reject toll-free 1800 / 800 numbers that cannot receive WhatsApp
  if (/^(?:1800|0800|800|1860)/.test(digits)) {
    return null;
  }

  const cc = (defaultCountryCode || "91").replace(/\D/g, "") || "91";

  // Local 10-digit number (e.g. India 9354032954 or US 4155551234)
  if (!hasExplicitPlus && digits.length === 10) {
    digits = `${cc}${digits}`;
  } else if (!hasExplicitPlus && digits.length === 11 && digits.startsWith("0")) {
    // Strip leading trunk 0 (e.g. 09354032954 -> 919354032954)
    digits = `${cc}${digits.slice(1)}`;
  }

  if (digits.length < 10 || digits.length > 15) {
    return null;
  }

  return digits;
}

/**
 * Ethical opt-out detector: detects STOP / UNSUBSCRIBE / OPT OUT replies so
 * BuildLead AI immediately suppresses further outreach to that number.
 */
export function isWhatsAppOptOutText(text: string | null | undefined): boolean {
  if (!text) return false;
  const normalized = text.trim().toLowerCase().replace(/[.!,?]+$/g, "");
  if (!normalized) return false;
  return /^(?:stop|unsubscribe|opt\s*-?\s*out|cancel|remove|do\s+not\s+(?:message|contact|text)|dont\s+message|not\s+interested|block)$/i.test(
    normalized
  );
}

/**
 * Generates a crisp, polite, ethical B2B WhatsApp message tailored to the
 * decision-maker and project, including a clear opt-out line.
 */
export function composeWhatsAppOutreachMessage(params: {
  recipientName?: string | null;
  organizationName?: string | null;
  projectName?: string | null;
  businessName: string;
  businessIndustry?: string | null;
  usp?: string | null;
  salesOffer?: string | null;
  senderName?: string | null;
  senderEmail?: string | null;
  senderMobile?: string | null;
  includeOptOutFooter?: boolean;
}): string {
  const greeting = buildCleanGreeting(
    params.recipientName,
    params.organizationName
  );
  const { label: cleanProject, isDirectBrandInquiry: isDirectInquiry } =
    cleanProjectTitleForEmail(params.projectName || "");

  const introContext =
    !isDirectInquiry && cleanProject
      ? `regarding ${cleanProject}`
      : params.organizationName
        ? `regarding upcoming sourcing needs at ${params.organizationName}`
        : `regarding a B2B partnership opportunity`;

  const valueLine = params.usp?.trim()
    ? params.usp.trim().slice(0, 180)
    : `We specialize in ${params.businessIndustry?.trim() || "B2B commercial supply"} with reliable nationwide & export delivery.`;

  const ctaLine = params.salesOffer?.trim()
    ? params.salesOffer.trim().slice(0, 140)
    : "May I share our catalog and project pricing right here?";

  const sigParts = [
    params.senderName?.trim() || params.businessName,
    params.businessName !== params.senderName?.trim() ? params.businessName : null,
    params.senderMobile?.trim() ? `Ph: ${params.senderMobile.trim()}` : null,
    params.senderEmail?.trim() || null,
  ].filter(Boolean);

  const lines = [
    greeting,
    "",
    `I'm reaching out from ${params.businessName} ${introContext}. ${valueLine}`,
    "",
    ctaLine,
    "",
    `— ${sigParts.join(" | ")}`,
  ];

  if (params.includeOptOutFooter !== false) {
    lines.push("", "Reply STOP anytime if this isn't relevant.");
  }

  return lines.join("\n");
}

/**
 * Polite, non-intrusive WhatsApp follow-up (Day 3 & Day 10 only; never daily spam).
 */
export function composeWhatsAppFollowUpMessage(params: {
  recipientName?: string | null;
  organizationName?: string | null;
  projectName?: string | null;
  businessName: string;
  senderName?: string | null;
  followUpNumber: number;
}): string {
  const greeting = buildCleanGreeting(
    params.recipientName,
    params.organizationName
  );
  const { label: cleanProject, isDirectBrandInquiry } =
    cleanProjectTitleForEmail(params.projectName || "");
  const ref =
    !isDirectBrandInquiry && cleanProject
      ? cleanProject
      : params.organizationName || "your upcoming requirements";

  const body =
    params.followUpNumber <= 1
      ? `Quick follow-up from ${params.businessName} on my earlier note regarding ${ref}. Happy to send over our product catalog, technical specs, or sample pricing whenever convenient.`
      : `Final brief check-in from ${params.businessName} regarding ${ref}. If another colleague handles sourcing for this, feel free to share their contact — otherwise I won't follow up again.`;

  return [
    greeting,
    "",
    body,
    "",
    `— ${params.senderName?.trim() || params.businessName}`,
    "Reply STOP anytime to opt out.",
  ].join("\n");
}

/**
 * Builds a zero-setup 1-click WhatsApp deep link (`https://wa.me/...`)
 * pre-populated with the customized outreach message.
 */
export function buildWhatsAppClickToChatUrl(params: {
  phone: string | null | undefined;
  message: string;
  defaultCountryCode?: string;
}): string | null {
  const digits = normalizeWhatsAppNumber(
    params.phone,
    params.defaultCountryCode
  );
  if (!digits) return null;
  const text = encodeURIComponent(params.message.slice(0, 1200));
  return `https://wa.me/${digits}?text=${text}`;
}

export type WhatsAppSendResult = {
  ok: boolean;
  provider: WhatsAppProviderType;
  toDigits: string | null;
  messageId?: string;
  clickToChatUrl: string | null;
  error?: string;
};

/**
 * Sends a live WhatsApp message via Meta WhatsApp Business Cloud API or
 * Twilio WhatsApp API when configured. If neither API is configured, returns
 * a ready-to-use `clickToChatUrl` (`wa.me`) so the user can still send in 1 click.
 */
export async function sendWhatsAppOutreach(params: {
  phone: string | null | undefined;
  message: string;
  defaultCountryCode?: string;
}): Promise<WhatsAppSendResult> {
  const toDigits = normalizeWhatsAppNumber(
    params.phone,
    params.defaultCountryCode
  );
  if (!toDigits) {
    return {
      ok: false,
      provider: getWhatsAppProviderStatus().provider,
      toDigits: null,
      clickToChatUrl: null,
      error: "Contact does not have a valid WhatsApp-capable mobile number.",
    };
  }

  const clickToChatUrl = buildWhatsAppClickToChatUrl({
    phone: toDigits,
    message: params.message,
  });

  const status = getWhatsAppProviderStatus();

  if (status.provider === "meta") {
    const token = process.env.WHATSAPP_ACCESS_TOKEN!.trim();
    const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID!.trim();

    const response = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneId)}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: toDigits,
          type: "text",
          text: {
            preview_url: false,
            body: params.message.slice(0, 3800),
          },
        }),
        signal: AbortSignal.timeout(15_000),
      }
    );

    const payload = (await response.json().catch(() => ({}))) as {
      messages?: Array<{ id?: string }>;
      error?: { message?: string };
    };

    if (!response.ok) {
      return {
        ok: false,
        provider: "meta",
        toDigits,
        clickToChatUrl,
        error:
          payload.error?.message ||
          `Meta WhatsApp Cloud API failed (HTTP ${response.status})`,
      };
    }

    return {
      ok: true,
      provider: "meta",
      toDigits,
      messageId: payload.messages?.[0]?.id,
      clickToChatUrl,
    };
  }

  if (status.provider === "twilio") {
    const sid = process.env.TWILIO_ACCOUNT_SID!.trim();
    const auth = process.env.TWILIO_AUTH_TOKEN!.trim();
    const rawFrom = process.env.TWILIO_WHATSAPP_FROM!.trim();
    const from = rawFrom.startsWith("whatsapp:") ? rawFrom : `whatsapp:${rawFrom}`;

    const form = new URLSearchParams();
    form.set("From", from);
    form.set("To", `whatsapp:+${toDigits}`);
    form.set("Body", params.message.slice(0, 1500));

    const response = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${Buffer.from(`${sid}:${auth}`).toString("base64")}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: form.toString(),
        signal: AbortSignal.timeout(15_000),
      }
    );

    const payload = (await response.json().catch(() => ({}))) as {
      sid?: string;
      message?: string;
    };

    if (!response.ok) {
      return {
        ok: false,
        provider: "twilio",
        toDigits,
        clickToChatUrl,
        error:
          payload.message ||
          `Twilio WhatsApp API failed (HTTP ${response.status})`,
      };
    }

    return {
      ok: true,
      provider: "twilio",
      toDigits,
      messageId: payload.sid,
      clickToChatUrl,
    };
  }

  return {
    ok: false,
    provider: "click_to_chat",
    toDigits,
    clickToChatUrl,
    error:
      "WhatsApp Cloud API is not configured yet. Message queued for automatic delivery once WHATSAPP_ACCESS_TOKEN + WHATSAPP_PHONE_NUMBER_ID (or Twilio WhatsApp) are added in Vercel.",
  };
}

export async function isWhatsAppNumberSuppressed(
  phoneDigits: string
): Promise<boolean> {
  await ensureWhatsAppTables();
  const res = await pool.query<{ exists: boolean }>(
    `SELECT EXISTS (SELECT 1 FROM "whatsappSuppression" WHERE "phone" = $1) AS exists`,
    [phoneDigits]
  );
  return Boolean(res.rows[0]?.exists);
}

export async function suppressWhatsAppNumber(params: {
  phone: string;
  reason?: string;
  businessId?: number | null;
  sourceMessage?: string | null;
}): Promise<void> {
  await ensureWhatsAppTables();
  const digits = normalizeWhatsAppNumber(params.phone);
  if (!digits) return;
  await pool.query(
    `
    INSERT INTO "whatsappSuppression" ("phone", "reason", "businessId", "sourceMessage")
    VALUES ($1, $2, $3, $4)
    ON CONFLICT ("phone")
    DO UPDATE SET
      "reason" = EXCLUDED."reason",
      "sourceMessage" = COALESCE(EXCLUDED."sourceMessage", "whatsappSuppression"."sourceMessage")
    `,
    [
      digits,
      params.reason || "USER_OPT_OUT",
      params.businessId ?? null,
      params.sourceMessage?.slice(0, 500) ?? null,
    ]
  );
}

export async function getUserDailyWhatsAppSentCount(
  userId: number
): Promise<number> {
  await ensureWhatsAppTables();
  const now = new Date();
  const dayStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0)
  );
  const res = await pool.query<{ count: string }>(
    `
    SELECT COUNT(*)::text AS count
    FROM "whatsappMessage" w
    INNER JOIN "business" b ON b."id" = w."businessId"
    WHERE b."userId" = $1
      AND w."status" IN ('SENT', 'DELIVERED', 'REPLIED')
      AND COALESCE(w."sentAt", w."createdAt") >= $2
    `,
    [userId, dayStart.toISOString()]
  );
  return Number(res.rows[0]?.count ?? 0);
}

/**
 * Ethically dispatches (or queues if Cloud API keys aren't set yet) an automated
 * WhatsApp message for a lead. Enforces:
 * - Explicit customer permission (`authorized`)
 * - Permanent opt-out suppression check (`whatsappSuppression`)
 * - Strict deduplication per opportunity + followUpNumber
 * - Daily plan rate limit
 */
export async function dispatchEthicalWhatsAppForLead(params: {
  businessId: number;
  userId: number;
  opportunityId: number;
  contactId?: number | null;
  phone: string | null | undefined;
  fromNumber?: string | null;
  defaultCountryCode?: string;
  message: string;
  authorized: boolean;
  dailyLimit: number;
  followUpNumber?: number;
}): Promise<{
  outcome: "SENT" | "QUEUED" | "SKIPPED_SUPPRESSED" | "SKIPPED_DUPLICATE" | "SKIPPED_QUOTA" | "SKIPPED_UNAUTHORIZED" | "SKIPPED_INVALID" | "FAILED";
  toDigits: string | null;
  messageId?: string;
  error?: string;
}> {
  if (!params.authorized) {
    return { outcome: "SKIPPED_UNAUTHORIZED", toDigits: null };
  }

  const toDigits = normalizeWhatsAppNumber(
    params.phone,
    params.defaultCountryCode
  );
  if (!toDigits) {
    return { outcome: "SKIPPED_INVALID", toDigits: null };
  }

  await ensureWhatsAppTables();

  if (await isWhatsAppNumberSuppressed(toDigits)) {
    return { outcome: "SKIPPED_SUPPRESSED", toDigits };
  }

  const followUpNumber = params.followUpNumber ?? 0;

  // Deduplication: never send the same initial or follow-up step twice for one opportunity
  const dupRes = await pool.query<{ id: number; status: string }>(
    `
    SELECT "id", "status"
    FROM "whatsappMessage"
    WHERE "businessId" = $1
      AND "opportunityId" = $2
      AND "followUpNumber" = $3
      AND "status" IN ('SENT', 'DELIVERED', 'REPLIED', 'OPTED_OUT', 'QUEUED')
    LIMIT 1
    `,
    [params.businessId, params.opportunityId, followUpNumber]
  );

  if (dupRes.rows[0]) {
    // If previously QUEUED and Cloud API is NOW configured, deliver that queued row!
    if (dupRes.rows[0].status === "QUEUED" && isWhatsAppCloudConfigured()) {
      const sentToday = await getUserDailyWhatsAppSentCount(params.userId);
      if (sentToday >= params.dailyLimit) {
        return { outcome: "SKIPPED_QUOTA", toDigits };
      }
      const sendRes = await sendWhatsAppOutreach({
        phone: toDigits,
        message: params.message,
      });
      if (sendRes.ok) {
        await pool.query(
          `
          UPDATE "whatsappMessage"
          SET "status" = 'SENT', "provider" = $2, "providerMessageId" = $3,
              "sentAt" = NOW(), "error" = NULL, "updatedAt" = NOW()
          WHERE "id" = $1
          `,
          [dupRes.rows[0].id, sendRes.provider, sendRes.messageId ?? null]
        );
        return { outcome: "SENT", toDigits, messageId: sendRes.messageId };
      }
      await pool.query(
        `UPDATE "whatsappMessage" SET "error" = $2, "updatedAt" = NOW() WHERE "id" = $1`,
        [dupRes.rows[0].id, sendRes.error ?? "Delivery failed"]
      );
      return { outcome: "FAILED", toDigits, error: sendRes.error };
    }
    return { outcome: "SKIPPED_DUPLICATE", toDigits };
  }

  // If Cloud API is configured, check quota and send live automatically
  if (isWhatsAppCloudConfigured()) {
    const sentToday = await getUserDailyWhatsAppSentCount(params.userId);
    if (sentToday >= params.dailyLimit) {
      return { outcome: "SKIPPED_QUOTA", toDigits };
    }

    const sendRes = await sendWhatsAppOutreach({
      phone: toDigits,
      message: params.message,
    });

    if (sendRes.ok) {
      await pool.query(
        `
        INSERT INTO "whatsappMessage"
          ("businessId", "opportunityId", "contactId", "toPhone", "fromNumber", "body", "status", "provider", "providerMessageId", "followUpNumber", "sentAt")
        VALUES ($1, $2, $3, $4, $5, $6, 'SENT', $7, $8, $9, NOW())
        `,
        [
          params.businessId,
          params.opportunityId,
          params.contactId ?? null,
          toDigits,
          params.fromNumber ?? null,
          params.message,
          sendRes.provider,
          sendRes.messageId ?? null,
          followUpNumber,
        ]
      );

      await pool.query(
        `
        UPDATE "opportunity"
        SET "status" = 'CONTACTED'
        WHERE "id" = $1 AND "businessId" = $2 AND "status" IN ('DISCOVERED', 'QUALIFIED')
        `,
        [params.opportunityId, params.businessId]
      );

      await recordAuditLog({
        userId: params.userId,
        businessId: params.businessId,
        action:
          followUpNumber > 0
            ? "WHATSAPP_FOLLOWUP_SENT"
            : "WHATSAPP_OUTREACH_SENT",
        entityType: "Opportunity",
        entityId: params.opportunityId,
        metadata: {
          provider: sendRes.provider,
          toDigits,
          followUpNumber,
          messageId: sendRes.messageId ?? null,
        },
      });

      return { outcome: "SENT", toDigits, messageId: sendRes.messageId };
    }

    await pool.query(
      `
      INSERT INTO "whatsappMessage"
        ("businessId", "opportunityId", "contactId", "toPhone", "fromNumber", "body", "status", "provider", "followUpNumber", "error")
      VALUES ($1, $2, $3, $4, $5, $6, 'FAILED', $7, $8, $9)
      `,
      [
        params.businessId,
        params.opportunityId,
        params.contactId ?? null,
        toDigits,
        params.fromNumber ?? null,
        params.message,
        sendRes.provider,
        followUpNumber,
        sendRes.error ?? "Delivery failed",
      ]
    );
    return { outcome: "FAILED", toDigits, error: sendRes.error };
  }

  // Cloud API not configured yet -> save cleanly as QUEUED so the moment
  // Meta/Twilio keys are added, the automatic sweep sends every queued lead!
  await pool.query(
    `
    INSERT INTO "whatsappMessage"
      ("businessId", "opportunityId", "contactId", "toPhone", "fromNumber", "body", "status", "provider", "followUpNumber")
    VALUES ($1, $2, $3, $4, $5, $6, 'QUEUED', 'click_to_chat', $7)
    `,
    [
      params.businessId,
      params.opportunityId,
      params.contactId ?? null,
      toDigits,
      params.fromNumber ?? null,
      params.message,
      followUpNumber,
    ]
  );

  return { outcome: "QUEUED", toDigits };
}

/**
 * Hands-free WhatsApp Autopilot Sweep:
 * 1. Delivers any previously QUEUED WhatsApp messages if Cloud API is active.
 * 2. Sends (or queues) initial WhatsApp outreach for discovered leads that have
 *    a mobile number and haven't been messaged yet.
 * 3. Sends polite Day 3 & Day 10 ethical follow-ups only to non-replied,
 *    non-suppressed leads.
 */
export async function sweepWhatsAppAutopilotForBusiness(params: {
  businessId: number;
  userId: number;
  businessName: string;
  businessIndustry: string;
  usp: string | null;
  salesOffer: string | null;
  senderName: string;
  senderEmail: string;
  senderMobile: string | null;
  fromNumber: string | null;
  defaultCountryCode: string;
  authorized: boolean;
  followUpEnabled: boolean;
  dailyLimit: number;
}): Promise<{
  sent: number;
  queued: number;
  followUpsSent: number;
}> {
  if (!params.authorized) {
    return { sent: 0, queued: 0, followUpsSent: 0 };
  }

  await ensureWhatsAppTables();

  let sent = 0;
  let queued = 0;
  let followUpsSent = 0;

  // 1. Flush any QUEUED or retryable FAILED messages if Cloud API is configured
  if (isWhatsAppCloudConfigured()) {
    const queuedRows = await pool.query<{
      id: number;
      opportunityId: number | null;
      toPhone: string;
      body: string;
      followUpNumber: number;
    }>(
      `
      SELECT "id", "opportunityId", "toPhone", "body", "followUpNumber"
      FROM "whatsappMessage"
      WHERE "businessId" = $1
        AND "status" = 'QUEUED'
      ORDER BY "createdAt" ASC
      LIMIT 15
      `,
      [params.businessId]
    );

    for (const row of queuedRows.rows) {
      if (await isWhatsAppNumberSuppressed(row.toPhone)) {
        await pool.query(
          `UPDATE "whatsappMessage" SET "status" = 'OPTED_OUT', "updatedAt" = NOW() WHERE "id" = $1`,
          [row.id]
        );
        continue;
      }
      const sentToday = await getUserDailyWhatsAppSentCount(params.userId);
      if (sentToday >= params.dailyLimit) break;

      const sendRes = await sendWhatsAppOutreach({
        phone: row.toPhone,
        message: row.body,
      });
      if (sendRes.ok) {
        await pool.query(
          `
          UPDATE "whatsappMessage"
          SET "status" = 'SENT', "provider" = $2, "providerMessageId" = $3,
              "sentAt" = NOW(), "error" = NULL, "updatedAt" = NOW()
          WHERE "id" = $1
          `,
          [row.id, sendRes.provider, sendRes.messageId ?? null]
        );
        if (row.followUpNumber > 0) followUpsSent += 1;
        else sent += 1;
      }
    }
  }

  // 2. Find leads with a mobile number that have never received a WhatsApp message yet
  const unmessagedLeads = await pool.query<{
    opportunityId: number;
    contactId: number;
    projectName: string;
    organizationName: string | null;
    fullName: string | null;
    phone: string;
  }>(
    `
    SELECT
      o."id" AS "opportunityId",
      c."id" AS "contactId",
      p."name" AS "projectName",
      org."name" AS "organizationName",
      c."fullName",
      c."phone"
    FROM "opportunity" o
    INNER JOIN "project" p ON p."id" = o."projectId"
    INNER JOIN "contact" c ON c."id" = o."contactId"
    LEFT JOIN "organization" org ON org."id" = o."organizationId"
    WHERE o."businessId" = $1
      AND o."status" IN ('DISCOVERED', 'QUALIFIED', 'CONTACTED')
      AND c."phone" IS NOT NULL
      AND trim(c."phone") <> ''
      AND NOT EXISTS (
        SELECT 1 FROM "whatsappMessage" w
        WHERE w."opportunityId" = o."id"
          AND w."businessId" = $1
          AND w."followUpNumber" = 0
      )
    ORDER BY o."relevanceScore" DESC NULLS LAST, o."discoveredAt" DESC
    LIMIT 10
    `,
    [params.businessId]
  );

  for (const lead of unmessagedLeads.rows) {
    const message = composeWhatsAppOutreachMessage({
      recipientName: lead.fullName,
      organizationName: lead.organizationName,
      projectName: lead.projectName,
      businessName: params.businessName,
      businessIndustry: params.businessIndustry,
      usp: params.usp,
      salesOffer: params.salesOffer,
      senderName: params.senderName,
      senderEmail: params.senderEmail,
      senderMobile: params.senderMobile || params.fromNumber,
      includeOptOutFooter: true,
    });

    const res = await dispatchEthicalWhatsAppForLead({
      businessId: params.businessId,
      userId: params.userId,
      opportunityId: lead.opportunityId,
      contactId: lead.contactId,
      phone: lead.phone,
      fromNumber: params.fromNumber,
      defaultCountryCode: params.defaultCountryCode,
      message,
      authorized: true,
      dailyLimit: params.dailyLimit,
      followUpNumber: 0,
    });

    if (res.outcome === "SENT") sent += 1;
    else if (res.outcome === "QUEUED") queued += 1;
    else if (res.outcome === "SKIPPED_QUOTA") break;
  }

  // 3. Polite ethical follow-ups (Day 3 = #1, Day 10 = #2) — strictly skipped on reply or opt-out
  if (params.followUpEnabled && isWhatsAppCloudConfigured()) {
    const dueFollowUps = await pool.query<{
      opportunityId: number;
      contactId: number | null;
      toPhone: string;
      maxFollowUp: number;
      lastSentAt: string;
      projectName: string;
      organizationName: string | null;
      fullName: string | null;
    }>(
      `
      SELECT
        w."opportunityId",
        MAX(w."contactId") AS "contactId",
        MAX(w."toPhone") AS "toPhone",
        MAX(w."followUpNumber")::int AS "maxFollowUp",
        MAX(w."sentAt") AS "lastSentAt",
        p."name" AS "projectName",
        org."name" AS "organizationName",
        c."fullName"
      FROM "whatsappMessage" w
      INNER JOIN "opportunity" o ON o."id" = w."opportunityId"
      INNER JOIN "project" p ON p."id" = o."projectId"
      LEFT JOIN "organization" org ON org."id" = o."organizationId"
      LEFT JOIN "contact" c ON c."id" = o."contactId"
      WHERE w."businessId" = $1
        AND w."status" IN ('SENT', 'DELIVERED')
        AND o."status" NOT IN ('REPLIED', 'WON', 'LOST', 'IGNORED')
        AND NOT EXISTS (
          SELECT 1 FROM "whatsappMessage" w2
          WHERE w2."opportunityId" = w."opportunityId"
            AND w2."status" IN ('REPLIED', 'OPTED_OUT')
        )
      GROUP BY w."opportunityId", p."name", org."name", c."fullName"
      HAVING MAX(w."followUpNumber") < 2
        AND (
          (MAX(w."followUpNumber") = 0 AND MAX(w."sentAt") <= NOW() - INTERVAL '3 days')
          OR (MAX(w."followUpNumber") = 1 AND MAX(w."sentAt") <= NOW() - INTERVAL '7 days')
        )
      LIMIT 8
      `,
      [params.businessId]
    );

    for (const item of dueFollowUps.rows) {
      const nextStep = item.maxFollowUp + 1;
      const fuBody = composeWhatsAppFollowUpMessage({
        recipientName: item.fullName,
        organizationName: item.organizationName,
        projectName: item.projectName,
        businessName: params.businessName,
        senderName: params.senderName,
        followUpNumber: nextStep,
      });

      const res = await dispatchEthicalWhatsAppForLead({
        businessId: params.businessId,
        userId: params.userId,
        opportunityId: item.opportunityId,
        contactId: item.contactId,
        phone: item.toPhone,
        fromNumber: params.fromNumber,
        defaultCountryCode: params.defaultCountryCode,
        message: fuBody,
        authorized: true,
        dailyLimit: params.dailyLimit,
        followUpNumber: nextStep,
      });

      if (res.outcome === "SENT") followUpsSent += 1;
      else if (res.outcome === "SKIPPED_QUOTA") break;
    }
  }

  return { sent, queued, followUpsSent };
}

export async function getBusinessWhatsAppStats(businessId: number): Promise<{
  sentCount: number;
  queuedCount: number;
  repliedCount: number;
  optedOutCount: number;
}> {
  await ensureWhatsAppTables();
  const res = await pool.query<{
    sentCount: number;
    queuedCount: number;
    repliedCount: number;
    optedOutCount: number;
  }>(
    `
    SELECT
      COUNT(*) FILTER (WHERE "status" IN ('SENT', 'DELIVERED', 'REPLIED'))::int AS "sentCount",
      COUNT(*) FILTER (WHERE "status" = 'QUEUED')::int AS "queuedCount",
      COUNT(*) FILTER (WHERE "status" = 'REPLIED')::int AS "repliedCount",
      COUNT(*) FILTER (WHERE "status" = 'OPTED_OUT')::int AS "optedOutCount"
    FROM "whatsappMessage"
    WHERE "businessId" = $1
    `,
    [businessId]
  );
  return (
    res.rows[0] ?? {
      sentCount: 0,
      queuedCount: 0,
      repliedCount: 0,
      optedOutCount: 0,
    }
  );
}
