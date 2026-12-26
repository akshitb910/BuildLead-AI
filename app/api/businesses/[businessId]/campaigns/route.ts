import { NextResponse } from "next/server";
import { recordAuditLog } from "@/src/lib/audit/log";
import { requireOwnedBusiness } from "@/src/lib/auth/require-business";
import { pool } from "@/src/lib/db/pool";
import { ensureDefaultEmailAccount } from "@/src/lib/outreach/generate-email";

type RouteContext = {
  params: Promise<{ businessId: string }>;
};

export async function GET(
  _request: Request,
  { params }: RouteContext
) {
  try {
    const { businessId } = await params;
    const access = await requireOwnedBusiness(businessId);
    if (!access.ok) {
      return NextResponse.json(
        { error: access.error },
        { status: access.status }
      );
    }

    const campaignsRes = await pool.query(
      `
      SELECT
        c."id",
        c."name",
        c."status",
        c."createdAt",
        c."updatedAt",
        COUNT(DISTINCT cl."id")::int AS "leadCount",
        COUNT(DISTINCT e."id") FILTER (WHERE e."status" = 'SENT')::int AS "sentCount",
        COUNT(DISTINCT e."id") FILTER (WHERE e."status" = 'DRAFT')::int AS "draftCount"
      FROM "campaign" c
      LEFT JOIN "campaignLead" cl ON cl."campaignId" = c."id"
      LEFT JOIN "email" e ON e."campaignId" = c."id"
      WHERE c."businessId" = $1
      GROUP BY c."id"
      ORDER BY c."createdAt" DESC, c."id" DESC
      `,
      [access.business.id]
    );

    const leadsRes = await pool.query(
      `
      SELECT
        cl."id",
        cl."campaignId",
        cl."opportunityId",
        cl."status",
        cl."addedAt",
        p."name" AS "projectName",
        p."location" AS "projectLocation",
        o."relevanceScore"
      FROM "campaignLead" cl
      INNER JOIN "campaign" c ON c."id" = cl."campaignId"
      INNER JOIN "opportunity" o ON o."id" = cl."opportunityId"
      INNER JOIN "project" p ON p."id" = o."projectId"
      WHERE c."businessId" = $1
      ORDER BY cl."addedAt" DESC
      `,
      [access.business.id]
    );

    return NextResponse.json({
      campaigns: campaignsRes.rows,
      leads: leadsRes.rows,
    });
  } catch (error) {
    console.error("Failed to fetch campaigns:", error);
    return NextResponse.json(
      { error: "Failed to load outreach campaigns" },
      { status: 500 }
    );
  }
}

export async function POST(
  request: Request,
  { params }: RouteContext
) {
  try {
    const { businessId } = await params;
    const access = await requireOwnedBusiness(businessId);
    if (!access.ok) {
      return NextResponse.json(
        { error: access.error },
        { status: access.status }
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

    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name || name.length > 200) {
      return NextResponse.json(
        { error: "Campaign name is required (max 200 chars)" },
        { status: 400 }
      );
    }

    const opportunityIds = Array.isArray(body.opportunityIds)
      ? body.opportunityIds.filter(
          (id): id is number =>
            typeof id === "number" && Number.isSafeInteger(id) && id > 0
        )
      : [];

    const emailAccountId = await ensureDefaultEmailAccount(
      access.business.id,
      access.user.email
    );

    const created = await pool.query(
      `
      INSERT INTO "campaign" ("businessId", "emailAccountId", "name", "status")
      VALUES ($1, $2, $3, 'DRAFT')
      RETURNING *
      `,
      [access.business.id, emailAccountId, name]
    );

    const campaign = created.rows[0];

    if (opportunityIds.length > 0) {
      // Only attach opportunities owned by this business
      await pool.query(
        `
        INSERT INTO "campaignLead" ("campaignId", "opportunityId", "status")
        SELECT $1, o."id", 'PENDING'
        FROM "opportunity" o
        WHERE o."businessId" = $2 AND o."id" = ANY($3::int[])
        ON CONFLICT ("campaignId", "opportunityId") DO NOTHING
        `,
        [campaign.id, access.business.id, opportunityIds]
      );
    }

    await recordAuditLog({
      userId: access.user.id,
      businessId: access.business.id,
      action: "CAMPAIGN_CREATED",
      entityType: "Campaign",
      entityId: campaign.id,
      metadata: { name, leadsAttached: opportunityIds.length },
    });

    return NextResponse.json({ campaign }, { status: 201 });
  } catch (error) {
    console.error("Failed to create campaign:", error);
    return NextResponse.json(
      { error: "Failed to create campaign" },
      { status: 500 }
    );
  }
}
