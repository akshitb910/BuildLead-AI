import { recordAuditLog } from "@/src/lib/audit/log";
import { pool } from "@/src/lib/db/pool";
import { getUserDailyEmailQuota } from "@/src/lib/quotas/usage";
import { isValidEmailAddress } from "@/src/lib/security/validation";

export function isEmailDeliveryConfigured(): boolean {
  return Boolean(
    process.env.RESEND_API_KEY?.trim() && process.env.EMAIL_FROM?.trim()
  );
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
}> {
  if (!params.confirmed) {
    throw new Error(
      "Explicit user approval (confirmed: true) is required before sending any outreach email."
    );
  }

  if (!isEmailDeliveryConfigured()) {
    throw new Error(
      "Email delivery provider (RESEND_API_KEY and EMAIL_FROM) is not configured yet. Your draft is saved safely — you can copy it or open it in your email client, or add Resend credentials to send directly from BuildLead AI."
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
  }>(
    `
    UPDATE "email" e
    SET "status" = 'SENDING'
    FROM "emailAccount" ea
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
      ea."businessId"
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

  const payload: Record<string, unknown> = {
    from: process.env.EMAIL_FROM!.trim(),
    to: [normalizedTo],
    subject: draft.subject.replace(/[\r\n]+/g, " ").trim(),
    text: draft.body,
  };

  const replyTo = process.env.EMAIL_REPLY_TO?.trim();
  if (replyTo && isValidEmailAddress(replyTo)) {
    payload.reply_to = replyTo;
  }

  let resendResponse: Response;
  try {
    resendResponse = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY!.trim()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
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
    [draft.id, JSON.stringify({ provider: "resend", messageId })]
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
      opportunityId: draft.opportunityId,
      messageId,
    },
  });

  return {
    sent: true,
    messageId,
    status: "SENT",
  };
}
