import { NextResponse } from "next/server";
import { recordAuditLog } from "@/src/lib/audit/log";
import {
  parsePositiveInt,
  requireOwnedBusiness,
} from "@/src/lib/auth/require-business";
import { pool } from "@/src/lib/db/pool";
import {
  generateOutreachEmailDraft,
  type OutreachTone,
} from "@/src/lib/outreach/generate-email";

type RouteContext = {
  params: Promise<{ businessId: string; campaignId: string }>;
};

export async function POST(
  request: Request,
  { params }: RouteContext
) {
  try {
    const { businessId, campaignId } = await params;
    const access = await requireOwnedBusiness(businessId);
    if (!access.ok) {
      return NextResponse.json(
        { error: access.error },
        { status: access.status }
      );
    }

    const campId = parsePositiveInt(campaignId);
    if (!campId) {
      return NextResponse.json(
        { error: "Invalid campaign ID" },
        { status: 400 }
      );
    }

    let tone: OutreachTone = "consultative";
    let customNotes: string | undefined;
    try {
      const body = (await request.json()) as Record<string, unknown>;
      if (body?.tone === "executive" || body?.tone === "direct") {
        tone = body.tone;
      }
      if (typeof body?.customNotes === "string" && body.customNotes.trim()) {
        customNotes = body.customNotes.trim().slice(0, 1000);
      }
    } catch {
      // Optional body
    }

    const campCheck = await pool.query<{ id: number; name: string }>(
      `SELECT "id", "name" FROM "campaign" WHERE "id" = $1 AND "businessId" = $2 LIMIT 1`,
      [campId, access.business.id]
    );
    if (!campCheck.rows[0]) {
      return NextResponse.json(
        { error: "Campaign not found" },
        { status: 404 }
      );
    }

    const pendingLeads = await pool.query<{
      leadId: number;
      opportunityId: number;
    }>(
      `
      SELECT "id" AS "leadId", "opportunityId"
      FROM "campaignLead"
      WHERE "campaignId" = $1 AND "status" = 'PENDING'
      ORDER BY "addedAt" ASC
      LIMIT 10
      `,
      [campId]
    );

    if (pendingLeads.rows.length === 0) {
      return NextResponse.json({
        generated: 0,
        message: "All leads in this campaign already have drafts.",
      });
    }

    let generated = 0;
    const errors: string[] = [];

    for (const lead of pendingLeads.rows) {
      try {
        const draft = await generateOutreachEmailDraft({
          businessId: access.business.id,
          opportunityId: lead.opportunityId,
          userId: access.user.id,
          userEmail: access.user.email,
          userName: access.user.name,
          tone,
          customNotes,
          campaignId: campId,
        });

        await pool.query(
          `UPDATE "email" SET "campaignLeadId" = $1 WHERE "id" = $2`,
          [lead.leadId, draft.email.id]
        );
        await pool.query(
          `UPDATE "campaignLead" SET "status" = 'DRAFTED' WHERE "id" = $1`,
          [lead.leadId]
        );
        generated += 1;
      } catch (err) {
        errors.push(
          err instanceof Error ? err.message : "Failed to draft lead email"
        );
        if (err instanceof Error && err.message.includes("quota")) {
          break;
        }
      }
    }

    await recordAuditLog({
      userId: access.user.id,
      businessId: access.business.id,
      action: "CAMPAIGN_BULK_DRAFTS_GENERATED",
      entityType: "Campaign",
      entityId: campId,
      metadata: { generated, failed: errors.length },
    });

    return NextResponse.json({
      generated,
      failed: errors.length,
      errors,
    });
  } catch (error) {
    console.error("Bulk draft generation error:", error);
    return NextResponse.json(
      { error: "Failed to generate campaign drafts" },
      { status: 500 }
    );
  }
}
