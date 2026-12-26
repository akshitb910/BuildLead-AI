import { NextResponse } from "next/server";
import {
  parsePositiveInt,
  requireOwnedBusiness,
} from "@/src/lib/auth/require-business";
import { pool } from "@/src/lib/db/pool";
import {
  generateOutreachEmailDraft,
  type OutreachTone,
} from "@/src/lib/outreach/generate-email";
import { isEmailDeliveryConfigured } from "@/src/lib/outreach/send-email";

type RouteContext = {
  params: Promise<{ businessId: string; opportunityId: string }>;
};

export async function GET(
  _request: Request,
  { params }: RouteContext
) {
  try {
    const { businessId, opportunityId } = await params;
    const access = await requireOwnedBusiness(businessId);
    if (!access.ok) {
      return NextResponse.json(
        { error: access.error },
        { status: access.status }
      );
    }

    const oppId = parsePositiveInt(opportunityId);
    if (!oppId) {
      return NextResponse.json(
        { error: "Invalid opportunity ID" },
        { status: 400 }
      );
    }

    const emails = await pool.query(
      `
      SELECT e."id", e."toEmail", e."subject", e."body", e."status", e."sentAt", e."createdAt"
      FROM "email" e
      INNER JOIN "emailAccount" ea ON ea."id" = e."emailAccountId"
      WHERE e."opportunityId" = $1 AND ea."businessId" = $2
      ORDER BY e."createdAt" DESC, e."id" DESC
      `,
      [oppId, access.business.id]
    );

    return NextResponse.json({
      deliveryConfigured: isEmailDeliveryConfigured(),
      emails: emails.rows,
    });
  } catch (error) {
    console.error("Failed to fetch emails:", error);
    return NextResponse.json(
      { error: "Failed to load outreach emails" },
      { status: 500 }
    );
  }
}

export async function POST(
  request: Request,
  { params }: RouteContext
) {
  try {
    const { businessId, opportunityId } = await params;
    const access = await requireOwnedBusiness(businessId);
    if (!access.ok) {
      return NextResponse.json(
        { error: access.error },
        { status: access.status }
      );
    }

    const oppId = parsePositiveInt(opportunityId);
    if (!oppId) {
      return NextResponse.json(
        { error: "Invalid opportunity ID" },
        { status: 400 }
      );
    }

    let body: Record<string, unknown> = {};
    try {
      const parsed = await request.json();
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        body = parsed as Record<string, unknown>;
      }
    } catch {
      // Allow empty POST body with defaults
    }

    const rawTone = typeof body.tone === "string" ? body.tone.toLowerCase() : "";
    const tone: OutreachTone =
      rawTone === "executive" || rawTone === "direct"
        ? rawTone
        : "consultative";

    const result = await generateOutreachEmailDraft({
      businessId: access.business.id,
      opportunityId: oppId,
      userId: access.user.id,
      userEmail: access.user.email,
      userName: access.user.name,
      toEmail: typeof body.toEmail === "string" ? body.toEmail : undefined,
      tone,
      customNotes:
        typeof body.customNotes === "string"
          ? body.customNotes.slice(0, 1000)
          : undefined,
      campaignId:
        typeof body.campaignId === "number" && Number.isSafeInteger(body.campaignId)
          ? body.campaignId
          : null,
    });

    return NextResponse.json(
      {
        ...result,
        deliveryConfigured: isEmailDeliveryConfigured(),
      },
      { status: 201 }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to generate email draft";
    const status = message.includes("quota")
      ? 429
      : message.includes("not found")
        ? 404
        : 500;
    console.error("Email generation error:", error);
    return NextResponse.json({ error: message }, { status });
  }
}
