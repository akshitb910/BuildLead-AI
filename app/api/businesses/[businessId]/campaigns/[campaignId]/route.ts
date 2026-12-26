import { NextResponse } from "next/server";
import { recordAuditLog } from "@/src/lib/audit/log";
import {
  parsePositiveInt,
  requireOwnedBusiness,
} from "@/src/lib/auth/require-business";
import { pool } from "@/src/lib/db/pool";

type RouteContext = {
  params: Promise<{ businessId: string; campaignId: string }>;
};

const ALLOWED_CAMPAIGN_STATUSES = new Set([
  "DRAFT",
  "ACTIVE",
  "PAUSED",
  "COMPLETED",
]);

export async function PATCH(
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

    const id = parsePositiveInt(campaignId);
    if (!id) {
      return NextResponse.json(
        { error: "Invalid campaign ID" },
        { status: 400 }
      );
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

    const status =
      typeof body.status === "string" ? body.status.trim().toUpperCase() : null;
    const name = typeof body.name === "string" ? body.name.trim() : null;

    if (status && !ALLOWED_CAMPAIGN_STATUSES.has(status)) {
      return NextResponse.json(
        { error: "Invalid campaign status" },
        { status: 400 }
      );
    }

    const updated = await pool.query(
      `
      UPDATE "campaign"
      SET
        "name" = COALESCE($1, "name"),
        "status" = COALESCE($2, "status"),
        "updatedAt" = NOW()
      WHERE "id" = $3 AND "businessId" = $4
      RETURNING *
      `,
      [name, status, id, access.business.id]
    );

    if (updated.rowCount === 0) {
      return NextResponse.json(
        { error: "Campaign not found" },
        { status: 404 }
      );
    }

    if (Array.isArray(body.addOpportunityIds)) {
      const oppIds = body.addOpportunityIds.filter(
        (v): v is number =>
          typeof v === "number" && Number.isSafeInteger(v) && v > 0
      );
      if (oppIds.length > 0) {
        await pool.query(
          `
          INSERT INTO "campaignLead" ("campaignId", "opportunityId", "status")
          SELECT $1, o."id", 'PENDING'
          FROM "opportunity" o
          WHERE o."businessId" = $2 AND o."id" = ANY($3::int[])
          ON CONFLICT ("campaignId", "opportunityId") DO NOTHING
          `,
          [id, access.business.id, oppIds]
        );
      }
    }

    await recordAuditLog({
      userId: access.user.id,
      businessId: access.business.id,
      action: "CAMPAIGN_UPDATED",
      entityType: "Campaign",
      entityId: id,
    });

    return NextResponse.json({ campaign: updated.rows[0] });
  } catch (error) {
    console.error("Failed to update campaign:", error);
    return NextResponse.json(
      { error: "Failed to update campaign" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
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

    const id = parsePositiveInt(campaignId);
    if (!id) {
      return NextResponse.json(
        { error: "Invalid campaign ID" },
        { status: 400 }
      );
    }

    const check = await pool.query(
      `SELECT "id" FROM "campaign" WHERE "id" = $1 AND "businessId" = $2 LIMIT 1`,
      [id, access.business.id]
    );
    if (check.rowCount === 0) {
      return NextResponse.json(
        { error: "Campaign not found" },
        { status: 404 }
      );
    }

    await pool.query(`DELETE FROM "campaignLead" WHERE "campaignId" = $1`, [id]);
    await pool.query(
      `DELETE FROM "campaign" WHERE "id" = $1 AND "businessId" = $2`,
      [id, access.business.id]
    );

    return NextResponse.json({ deleted: true, id });
  } catch (error) {
    console.error("Failed to delete campaign:", error);
    return NextResponse.json(
      { error: "Failed to delete campaign" },
      { status: 500 }
    );
  }
}
