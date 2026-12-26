import { recordAuditLog } from "@/src/lib/audit/log";
import { pool } from "@/src/lib/db/pool";
import { getUserDailyEmailQuota } from "@/src/lib/quotas/usage";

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

  const dailyQuota = await getUserDailyEmailQuota(params.userId);
  if (dailyQuota.dailyEmailsSent.exceeded) {
    throw new Error(
      `Daily email limit reached (${dailyQuota.dailyEmailsSent.used}/${dailyQuota.dailyEmailsSent.limit} emails today on ${dailyQuota.limits.displayName} plan). Upgrade your plan for 50 or 100 emails/day.`
    );
  }

  const emailRes = await pool.query<{
    id: number;
    toEmail: string;
    subject: string;
    body: string;
    status: string;
    opportunityId: number | null;
    campaignLeadId: number | null;
    businessId: number;
  }>(
    `
    SELECT
      e."id",
      e."toEmail",
      e."subject",
      e."body",
      e."status",
      e."opportunityId",
      e."campaignLeadId",
      ea."businessId"
    FROM "email" e
    INNER JOIN "emailAccount" ea ON ea."id" = e."emailAccountId"
    WHERE e."id" = $1 AND ea."businessId" = $2
    LIMIT 1
    `,
    [params.emailId, params.businessId]
  );

  const draft = emailRes.rows[0];
  if (!draft) {
    throw new Error("Email draft not found");
  }

  if (draft.status === "SENT") {
    throw new Error("This email has already been sent.");
  }

  if (
    !draft.toEmail ||
    draft.toEmail === "recipient@example.com" ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.toEmail)
  ) {
    throw new Error(
      "Please enter a valid recipient email address before sending."
    );
  }

  if (!isEmailDeliveryConfigured()) {
    throw new Error(
      "Email delivery provider (RESEND_API_KEY and EMAIL_FROM) is not configured yet. Your draft is saved safely — you can copy it or open it in your email client, or add Resend credentials to send directly from BuildLead AI."
    );
  }

  const resendResponse = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY!.trim()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM!.trim(),
      to: [draft.toEmail],
      subject: draft.subject,
      text: draft.body,
    }),
  });

  if (!resendResponse.ok) {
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
      toEmail: draft.toEmail,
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
