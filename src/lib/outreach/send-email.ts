import { recordAuditLog } from "@/src/lib/audit/log";
import { getUserContactProfile } from "@/src/lib/auth/verify-contact";
import { parseBusinessBlueprint } from "@/src/lib/business/blueprint";
import { pool } from "@/src/lib/db/pool";
import { getUserDailyEmailQuota } from "@/src/lib/quotas/usage";
import { isValidEmailAddress } from "@/src/lib/security/validation";

const FREE_PROVIDER_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "yahoo.co.in",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "icloud.com",
  "rediffmail.com",
  "proton.me",
  "protonmail.com",
]);

type ResendDomainRecord = {
  id: string;
  name: string;
  status: string;
  records?: Array<{
    record: string;
    name: string;
    type: string;
    value: string;
    priority?: number;
    status?: string;
  }>;
};

let verifiedDomainsCache: { domains: Set<string>; fetchedAt: number } | null =
  null;

export function isEmailDeliveryConfigured(): boolean {
  return Boolean(
    process.env.RESEND_API_KEY?.trim() && process.env.EMAIL_FROM?.trim()
  );
}

/** Extracts bare email address from "Name <email@domain.com>" or "email@domain.com". */
export function extractBareEmailAddress(fromHeader: string): string {
  const match = fromHeader.match(/<([^>]+)>/);
  return (match ? match[1] : fromHeader).trim().toLowerCase();
}

function sanitizeDisplayName(name: string): string {
  return name.replace(/["<>\\\r\n]/g, "").trim().slice(0, 70);
}

function formatFromHeader(displayName: string, email: string): string {
  const cleanName = sanitizeDisplayName(displayName);
  return cleanName ? `${cleanName} <${email}>` : email;
}

/**
 * Fetches verified sending domains from Resend (cached for 5 minutes).
 * Never throws — gracefully falls back to EMAIL_FROM's domain.
 */
async function getVerifiedResendDomains(): Promise<Set<string>> {
  const now = Date.now();
  if (verifiedDomainsCache && now - verifiedDomainsCache.fetchedAt < 300_000) {
    return verifiedDomainsCache.domains;
  }

  const domains = new Set<string>();
  const systemFrom = process.env.EMAIL_FROM?.trim();
  if (systemFrom) {
    const bare = extractBareEmailAddress(systemFrom);
    const sysDomain = bare.split("@")[1]?.toLowerCase();
    if (sysDomain) domains.add(sysDomain);
  }

  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    return domains;
  }

  try {
    const res = await fetch("https://api.resend.com/domains", {
      headers: { Authorization: `Bearer ${apiKey}` },
      cache: "no-store",
    });
    if (res.ok) {
      const json = (await res.json()) as { data?: ResendDomainRecord[] };
      for (const item of json.data ?? []) {
        if (item.name && item.status?.toLowerCase() === "verified") {
          domains.add(item.name.toLowerCase());
        }
      }
    }
  } catch {
    // Non-fatal fallback to EMAIL_FROM domain
  }

  verifiedDomainsCache = { domains, fetchedAt: now };
  return domains;
}

export type SenderDomainStatus = {
  officialEmail: string | null;
  domain: string | null;
  deliveryMode: "DIRECT_OFFICIAL" | "VERIFIED_RELAY_WITH_REPLY_TO";
  domainVerifiedInResend: boolean;
  canVerifyCustomDomain: boolean;
  systemFromAddress: string | null;
  explanation: string;
};

export async function getSenderDomainStatus(
  officialEmail: string | null
): Promise<SenderDomainStatus> {
  const systemFrom = process.env.EMAIL_FROM?.trim()
    ? extractBareEmailAddress(process.env.EMAIL_FROM.trim())
    : null;

  if (!officialEmail || !isValidEmailAddress(officialEmail)) {
    return {
      officialEmail: null,
      domain: null,
      deliveryMode: "VERIFIED_RELAY_WITH_REPLY_TO",
      domainVerifiedInResend: false,
      canVerifyCustomDomain: false,
      systemFromAddress: systemFrom,
      explanation:
        "Verify your official email ID to send outreach with your sender identity and direct replies to your inbox.",
    };
  }

  const domain = officialEmail.trim().toLowerCase().split("@")[1] ?? null;
  const verifiedDomains = await getVerifiedResendDomains();
  const domainVerified = Boolean(domain && verifiedDomains.has(domain));
  const isCustomDomain = Boolean(domain && !FREE_PROVIDER_DOMAINS.has(domain));

  if (domainVerified) {
    return {
      officialEmail,
      domain,
      deliveryMode: "DIRECT_OFFICIAL",
      domainVerifiedInResend: true,
      canVerifyCustomDomain: false,
      systemFromAddress: systemFrom,
      explanation: `Emails send directly FROM ${officialEmail} (domain @${domain} is verified for native delivery).`,
    };
  }

  return {
    officialEmail,
    domain,
    deliveryMode: "VERIFIED_RELAY_WITH_REPLY_TO",
    domainVerifiedInResend: false,
    canVerifyCustomDomain: isCustomDomain,
    systemFromAddress: systemFrom,
    explanation: isCustomDomain
      ? `Emails send immediately with your business name and Reply-To: ${officialEmail} (so all replies land in your inbox). Verify @${domain} DNS records below to send natively FROM ${officialEmail}.`
      : `Emails send immediately with your name and Reply-To: ${officialEmail} (free providers like @${domain} require verified-relay delivery so your mail lands in primary inboxes, not spam).`,
  };
}

/**
 * Registers (or looks up) a customer's custom company domain in Resend so they
 * can copy the SPF/DKIM DNS records and send directly FROM their @company.com email.
 */
export async function registerSenderDomainInResend(domainRaw: string): Promise<{
  domain: string;
  status: string;
  records: Array<{
    record: string;
    name: string;
    type: string;
    value: string;
    priority?: number;
    status?: string;
  }>;
}> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("RESEND_API_KEY is not configured.");
  }

  const domain = domainRaw.trim().toLowerCase().replace(/^https?:\/\//, "").split("/")[0];
  if (!domain || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain) || FREE_PROVIDER_DOMAINS.has(domain)) {
    throw new Error("Please use a custom company domain (not Gmail/Yahoo) for native DNS verification.");
  }

  // Check if domain already exists in Resend
  const listRes = await fetch("https://api.resend.com/domains", {
    headers: { Authorization: `Bearer ${apiKey}` },
    cache: "no-store",
  });
  if (listRes.ok) {
    const listData = (await listRes.json()) as { data?: ResendDomainRecord[] };
    const existing = listData.data?.find(
      (d) => d.name.toLowerCase() === domain
    );
    if (existing) {
      // Trigger verification check + fetch DNS records
      await fetch(`https://api.resend.com/domains/${existing.id}/verify`, {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}` },
      }).catch(() => undefined);

      const detailRes = await fetch(
        `https://api.resend.com/domains/${existing.id}`,
        {
          headers: { Authorization: `Bearer ${apiKey}` },
          cache: "no-store",
        }
      );
      if (detailRes.ok) {
        const detail = (await detailRes.json()) as ResendDomainRecord;
        verifiedDomainsCache = null;
        return {
          domain: detail.name,
          status: detail.status,
          records: detail.records ?? [],
        };
      }
    }
  }

  const createRes = await fetch("https://api.resend.com/domains", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ name: domain }),
  });

  if (!createRes.ok) {
    const text = await createRes.text().catch(() => "");
    throw new Error(
      `Resend domain registration failed (HTTP ${createRes.status}): ${text.slice(0, 180)}`
    );
  }

  const created = (await createRes.json()) as ResendDomainRecord;
  verifiedDomainsCache = null;
  return {
    domain: created.name,
    status: created.status,
    records: created.records ?? [],
  };
}

export async function sendApprovedEmailDraft(params: {
  businessId: number;
  emailId: number;
  userId: number;
  confirmed: boolean;
}): Promise<{
  sent: boolean;
  messageId: string | null;
  status: string;
  sentFrom?: string;
  replyTo?: string | null;
}> {
  if (!params.confirmed) {
    throw new Error(
      "Explicit user approval (confirmed: true) is required before sending any outreach email."
    );
  }

  if (!isEmailDeliveryConfigured()) {
    throw new Error(
      "Email delivery provider (RESEND_API_KEY and EMAIL_FROM) is not configured yet. Your draft is saved safely — add Resend credentials to send directly from BuildLead AI."
    );
  }

  const dailyQuota = await getUserDailyEmailQuota(params.userId);
  if (dailyQuota.dailyEmailsSent.exceeded) {
    throw new Error(
      `Daily email limit reached (${dailyQuota.dailyEmailsSent.used}/${dailyQuota.dailyEmailsSent.limit} emails today on ${dailyQuota.limits.displayName} plan). Upgrade your plan for 50 or 100 emails/day.`
    );
  }

  // Atomically claim the draft ('DRAFT' -> 'SENDING') to prevent duplicate sends
  // under concurrent clicks or overlapping autopilot runs.
  const claimRes = await pool.query<{
    id: number;
    toEmail: string;
    subject: string;
    body: string;
    opportunityId: number | null;
    campaignLeadId: number | null;
    businessId: number;
    businessName: string;
    businessDescription: string | null;
    accountEmail: string;
  }>(
    `
    UPDATE "email" e
    SET "status" = 'SENDING'
    FROM "emailAccount" ea
    INNER JOIN "business" b ON b."id" = ea."businessId"
    WHERE e."emailAccountId" = ea."id"
      AND e."id" = $1
      AND ea."businessId" = $2
      AND e."status" = 'DRAFT'
    RETURNING
      e."id",
      e."toEmail",
      e."subject",
      e."body",
      e."opportunityId",
      e."campaignLeadId",
      ea."businessId",
      b."name" AS "businessName",
      b."description" AS "businessDescription",
      ea."email" AS "accountEmail"
    `,
    [params.emailId, params.businessId]
  );

  const draft = claimRes.rows[0];
  if (!draft) {
    const existing = await pool.query<{ status: string }>(
      `
      SELECT e."status"
      FROM "email" e
      INNER JOIN "emailAccount" ea ON ea."id" = e."emailAccountId"
      WHERE e."id" = $1 AND ea."businessId" = $2
      LIMIT 1
      `,
      [params.emailId, params.businessId]
    );
    if (!existing.rows[0]) {
      throw new Error("Email draft not found");
    }
    if (existing.rows[0].status === "SENT") {
      throw new Error("This email has already been sent.");
    }
    throw new Error("This email is already being sent. Please wait a moment.");
  }

  const revertToDraft = async () => {
    await pool.query(
      `UPDATE "email" SET "status" = 'DRAFT' WHERE "id" = $1 AND "status" = 'SENDING'`,
      [draft.id]
    );
  };

  if (!isValidEmailAddress(draft.toEmail)) {
    await revertToDraft();
    throw new Error(
      "Please enter a valid recipient email address before sending."
    );
  }

  const normalizedTo = draft.toEmail.trim().toLowerCase();

  // Suppression guard: never send again to an address that previously bounced or complained
  const suppressedRes = await pool.query<{ eventType: string }>(
    `
    SELECT ev."eventType"
    FROM "emailEvent" ev
    INNER JOIN "email" e ON e."id" = ev."emailId"
    INNER JOIN "emailAccount" ea ON ea."id" = e."emailAccountId"
    WHERE ea."businessId" = $1
      AND lower(e."toEmail") = $2
      AND ev."eventType" IN ('EMAIL.BOUNCED', 'EMAIL.COMPLAINED')
    LIMIT 1
    `,
    [params.businessId, normalizedTo]
  );

  if (suppressedRes.rows[0]) {
    await revertToDraft();
    throw new Error(
      `Sending suppressed: ${normalizedTo} previously recorded ${suppressedRes.rows[0].eventType}.`
    );
  }

  // Resolve sender's official verified email & display name
  const blueprint = parseBusinessBlueprint(draft.businessDescription);
  const contactProfile = await getUserContactProfile(params.userId).catch(
    () => null
  );
  const officialEmail =
    contactProfile?.emailVerified &&
    contactProfile.officialEmail &&
    isValidEmailAddress(contactProfile.officialEmail)
      ? contactProfile.officialEmail.trim().toLowerCase()
      : isValidEmailAddress(draft.accountEmail)
        ? draft.accountEmail.trim().toLowerCase()
        : null;

  const displayName =
    contactProfile?.senderDisplayName?.trim() ||
    blueprint.senderName?.trim() ||
    draft.businessName;

  const systemFromRaw = process.env.EMAIL_FROM!.trim();
  const systemFromBare = extractBareEmailAddress(systemFromRaw);
  const fallbackFromHeader = formatFromHeader(displayName, systemFromBare);

  const verifiedDomains = await getVerifiedResendDomains();
  const officialDomain = officialEmail?.split("@")[1]?.toLowerCase() ?? null;
  const canSendDirectlyAsOfficial = Boolean(
    officialEmail && officialDomain && verifiedDomains.has(officialDomain)
  );

  let effectiveFrom = canSendDirectlyAsOfficial
    ? formatFromHeader(displayName, officialEmail!)
    : fallbackFromHeader;

  const envReplyTo = process.env.EMAIL_REPLY_TO?.trim();
  const replyToAddress =
    officialEmail ||
    (envReplyTo && isValidEmailAddress(envReplyTo) ? envReplyTo : null);

  const sendViaResend = async (fromHeader: string) => {
    const payload: Record<string, unknown> = {
      from: fromHeader,
      to: [normalizedTo],
      subject: draft.subject.replace(/[\r\n]+/g, " ").trim(),
      text: draft.body,
    };
    if (replyToAddress) {
      payload.reply_to = replyToAddress;
    }

    return fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY!.trim()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
  };

  let resendResponse: Response;
  try {
    resendResponse = await sendViaResend(effectiveFrom);

    // Self-healing fallback: if direct official domain was rejected by Resend (403),
    // automatically retry using the verified system From + Reply-To: officialEmail
    // so the message is delivered live immediately.
    if (
      !resendResponse.ok &&
      resendResponse.status === 403 &&
      effectiveFrom !== fallbackFromHeader
    ) {
      effectiveFrom = fallbackFromHeader;
      verifiedDomainsCache = null;
      resendResponse = await sendViaResend(effectiveFrom);
    }
  } catch (networkErr) {
    await revertToDraft();
    throw new Error(
      `Network error reaching email provider: ${
        networkErr instanceof Error ? networkErr.message : "connection failed"
      }`
    );
  }

  if (!resendResponse.ok) {
    await revertToDraft();
    const errBody = await resendResponse.text().catch(() => "");
    throw new Error(
      `Email provider rejected the message (HTTP ${resendResponse.status}): ${errBody.slice(0, 200)}`
    );
  }

  const resendData = (await resendResponse.json()) as { id?: string };
  const messageId = resendData.id ?? null;

  await pool.query(
    `
    UPDATE "email"
    SET "status" = 'SENT', "sentAt" = NOW(), "messageId" = $1
    WHERE "id" = $2
    `,
    [messageId, draft.id]
  );

  await pool.query(
    `
    INSERT INTO "emailEvent" ("emailId", "eventType", "metadata")
    VALUES ($1, 'SENT', $2::jsonb)
    `,
    [
      draft.id,
      JSON.stringify({
        provider: "resend",
        messageId,
        sentFrom: effectiveFrom,
        replyTo: replyToAddress,
      }),
    ]
  );

  if (draft.opportunityId) {
    await pool.query(
      `
      UPDATE "opportunity"
      SET "status" = 'CONTACTED'
      WHERE "id" = $1 AND "businessId" = $2 AND "status" IN ('DISCOVERED', 'QUALIFIED')
      `,
      [draft.opportunityId, params.businessId]
    );
  }

  if (draft.campaignLeadId) {
    await pool.query(
      `UPDATE "campaignLead" SET "status" = 'SENT' WHERE "id" = $1`,
      [draft.campaignLeadId]
    );
  }

  await recordAuditLog({
    userId: params.userId,
    businessId: params.businessId,
    action: "OUTREACH_EMAIL_SENT",
    entityType: "Email",
    entityId: draft.id,
    metadata: {
      toEmail: normalizedTo,
      sentFrom: effectiveFrom,
      replyTo: replyToAddress,
      opportunityId: draft.opportunityId,
      messageId,
    },
  });

  return {
    sent: true,
    messageId,
    status: "SENT",
    sentFrom: effectiveFrom,
    replyTo: replyToAddress,
  };
}
