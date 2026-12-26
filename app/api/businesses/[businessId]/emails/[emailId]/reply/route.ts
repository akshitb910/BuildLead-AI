import { NextResponse } from "next/server";
import { createNotification, recordAuditLog } from "@/src/lib/audit/log";
import { requireOwnedBusiness } from "@/src/lib/auth/require-business";
import { pool } from "@/src/lib/db/pool";

type RouteContext = {
  params: Promise<{ businessId: string; emailId: string }>;
};

/**
 * Records a receiver's reply against an outbound email, moves the linked
 * opportunity to REPLIED, and immediately halts the 30-day daily follow-up sequence.
 */
export async function POST(request: Request, { params }: RouteContext) {
  try {
    const { businessId, emailId } = await params;
    const access = await requireOwnedBusiness(businessId);
    if (!access.ok) {
      return NextResponse.json(
        { error: access.error },
        { status: access.status }
      );
    }

    const numericEmailId = Number(emailId);
    if (!Number.isSafeInteger(numericEmailId) || numericEmailId <= 0) {
      return NextResponse.json({ error: "Invalid email ID" }, { status: 400 });
    }

    const body = (await request.json().catch(() => ({}))) as {
      fromEmail?: string;
      subject?: string;
      replyBody?: string;
      classification?: string;
    };

    const emailRes = await pool.query<{
      id: number;
      toEmail: string;
      subject: string;
      opportunityId: number | null;
    }>(
      `
      SELECT e."id", e."toEmail", e."subject", e."opportunityId"
      FROM "email" e
      INNER JOIN "emailAccount" ea ON ea."id" = e."emailAccountId"
      WHERE e."id" = $1 AND ea."businessId" = $2
      LIMIT 1
      `,
      [numericEmailId, access.business.id]
    );

    const emailRow = emailRes.rows[0];
    if (!emailRow) {
      return NextResponse.json({ error: "Email not found" }, { status: 404 });
    }

    const fromEmail =
      (body.fromEmail || "").trim() || emailRow.toEmail || "client@company.com";
    const subject =
      (body.subject || "").trim() || `Re: ${emailRow.subject}`;
    const replyBody =
      (body.replyBody || "").trim() ||
      "Receiver replied — 30-day follow-up sequence stopped automatically.";
    const classification =
      (body.classification || "").trim().toUpperCase() || "INTERESTED";

    const inserted = await pool.query(
      `
      INSERT INTO "emailReply"
        ("emailId", "fromEmail", "subject", "body", "classification", "confidence")
      VALUES ($1, $2, $3, $4, $5, 100)
      RETURNING *
      `,
      [emailRow.id, fromEmail, subject, replyBody, classification]
    );

    if (emailRow.opportunityId) {
      await pool.query(
        `
        UPDATE "opportunity"
        SET "status" = 'REPLIED'
        WHERE "id" = $1 AND "businessId" = $2
        `,
        [emailRow.opportunityId, access.business.id]
      );
    }

    await recordAuditLog({
      userId: access.user.id,
      businessId: access.business.id,
      action: "EMAIL_REPLY_RECORDED",
      entityType: "Email",
      entityId: emailRow.id,
      metadata: {
        fromEmail,
        classification,
        opportunityId: emailRow.opportunityId,
      },
    });

    await createNotification({
      userId: access.user.id,
      type: "EMAIL_REPLY",
      title: `Reply received from ${fromEmail}`,
      message: `30-day daily follow-ups automatically stopped for ${subject}.`,
    });

    return NextResponse.json(
      { reply: inserted.rows[0], sequenceStopped: true },
      { status: 201 }
    );
  } catch (error) {
    console.error("Failed to record reply:", error);
    return NextResponse.json(
      { error: "Failed to record reply" },
      { status: 500 }
    );
  }
}
