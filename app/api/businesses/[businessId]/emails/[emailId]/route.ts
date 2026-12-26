import { NextResponse } from "next/server";
import { recordAuditLog } from "@/src/lib/audit/log";
import {
  parsePositiveInt,
  requireOwnedBusiness,
} from "@/src/lib/auth/require-business";
import { pool } from "@/src/lib/db/pool";
import { sendApprovedEmailDraft } from "@/src/lib/outreach/send-email";

type RouteContext = {
  params: Promise<{ businessId: string; emailId: string }>;
};

export async function PATCH(
  request: Request,
  { params }: RouteContext
) {
  try {
    const { businessId, emailId } = await params;
    const access = await requireOwnedBusiness(businessId);
    if (!access.ok) {
      return NextResponse.json(
        { error: access.error },
        { status: access.status }
      );
    }

    const id = parsePositiveInt(emailId);
    if (!id) {
      return NextResponse.json({ error: "Invalid email ID" }, { status: 400 });
    }

    let body: Record<string, unknown>;
    try {
      const parsed = await request.json();
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
      }
      body = parsed as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
    }

    const toEmail = typeof body.toEmail === "string" ? body.toEmail.trim() : "";
    const subject = typeof body.subject === "string" ? body.subject.trim() : "";
    const emailBody = typeof body.body === "string" ? body.body.trim() : "";

    if (!toEmail || !subject || !emailBody) {
      return NextResponse.json(
        { error: "Recipient email, subject, and body are required" },
        { status: 400 }
      );
    }

    const updated = await pool.query(
      `
      UPDATE "email" e
      SET "toEmail" = $1, "subject" = $2, "body" = $3
      FROM "emailAccount" ea
      WHERE e."emailAccountId" = ea."id"
        AND e."id" = $4
        AND ea."businessId" = $5
        AND e."status" = 'DRAFT'
      RETURNING e."id", e."toEmail", e."subject", e."body", e."status", e."createdAt"
      `,
      [toEmail, subject.slice(0, 300), emailBody.slice(0, 10000), id, access.business.id]
    );

    if (updated.rowCount === 0) {
      return NextResponse.json(
        { error: "Draft email not found or already sent" },
        { status: 404 }
      );
    }

    await recordAuditLog({
      userId: access.user.id,
      businessId: access.business.id,
      action: "OUTREACH_DRAFT_UPDATED",
      entityType: "Email",
      entityId: id,
    });

    return NextResponse.json({ email: updated.rows[0] });
  } catch (error) {
    console.error("Failed to update draft email:", error);
    return NextResponse.json(
      { error: "Failed to save draft changes" },
      { status: 500 }
    );
  }
}

export async function POST(
  request: Request,
  { params }: RouteContext
) {
  try {
    const { businessId, emailId } = await params;
    const access = await requireOwnedBusiness(businessId);
    if (!access.ok) {
      return NextResponse.json(
        { error: access.error },
        { status: access.status }
      );
    }

    const id = parsePositiveInt(emailId);
    if (!id) {
      return NextResponse.json({ error: "Invalid email ID" }, { status: 400 });
    }

    let body: Record<string, unknown> = {};
    try {
      const parsed = await request.json();
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        body = parsed as Record<string, unknown>;
      }
    } catch {
      return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
    }

    const result = await sendApprovedEmailDraft({
      businessId: access.business.id,
      emailId: id,
      userId: access.user.id,
      confirmed: body.confirmed === true,
    });

    return NextResponse.json(result);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to send email";
    const status = message.includes("approval") || message.includes("valid recipient")
      ? 400
      : message.includes("not configured")
        ? 503
        : message.includes("not found")
          ? 404
          : 500;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function DELETE(
  _request: Request,
  { params }: RouteContext
) {
  try {
    const { businessId, emailId } = await params;
    const access = await requireOwnedBusiness(businessId);
    if (!access.ok) {
      return NextResponse.json(
        { error: access.error },
        { status: access.status }
      );
    }

    const id = parsePositiveInt(emailId);
    if (!id) {
      return NextResponse.json({ error: "Invalid email ID" }, { status: 400 });
    }

    const deleted = await pool.query(
      `
      DELETE FROM "email" e
      USING "emailAccount" ea
      WHERE e."emailAccountId" = ea."id"
        AND e."id" = $1
        AND ea."businessId" = $2
        AND e."status" = 'DRAFT'
      RETURNING e."id"
      `,
      [id, access.business.id]
    );

    if (deleted.rowCount === 0) {
      return NextResponse.json(
        { error: "Draft email not found or already sent" },
        { status: 404 }
      );
    }

    return NextResponse.json({ deleted: true, id });
  } catch (error) {
    console.error("Failed to delete draft:", error);
    return NextResponse.json(
      { error: "Failed to delete email draft" },
      { status: 500 }
    );
  }
}
