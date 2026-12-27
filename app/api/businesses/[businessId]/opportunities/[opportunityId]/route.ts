import { NextResponse } from "next/server";
import { recordAuditLog } from "@/src/lib/audit/log";
import {
  parsePositiveInt,
  requireOwnedBusiness,
} from "@/src/lib/auth/require-business";
import { pool } from "@/src/lib/db/pool";

type RouteContext = {
  params: Promise<{ businessId: string; opportunityId: string }>;
};

const ALLOWED_STATUSES = new Set([
  "DISCOVERED",
  "QUALIFIED",
  "CONTACTED",
  "REPLIED",
  "WON",
  "REJECTED",
  "ARCHIVED",
]);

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

    const oppRes = await pool.query(
      `
      SELECT
        o."id",
        o."businessId",
        o."projectId",
        o."organizationId",
        o."contactId",
        o."status",
        o."relevanceScore",
        o."qualificationReason",
        o."discoveredAt",
        p."name" AS "projectName",
        p."description" AS "projectDescription",
        p."location" AS "projectLocation",
        p."address" AS "projectAddress",
        p."projectType" AS "projectType",
        p."stage" AS "projectStage",
        p."website" AS "projectWebsite",
        p."estimatedBudget" AS "estimatedBudget",
        p."timeline" AS "timeline",
        p."confidenceScore" AS "confidenceScore",
        p."extractedMetadata" AS "extractedMetadata",
        org."name" AS "organizationName",
        org."industry" AS "organizationIndustry",
        org."website" AS "organizationWebsite",
        org."location" AS "organizationLocation",
        c."fullName" AS "contactName",
        c."role" AS "contactRole",
        c."email" AS "contactEmail",
        c."phone" AS "contactPhone",
        c."linkedinUrl" AS "contactLinkedinUrl"
      FROM "opportunity" o
      INNER JOIN "project" p ON p."id" = o."projectId"
      LEFT JOIN "organization" org ON org."id" = o."organizationId"
      LEFT JOIN "contact" c ON c."id" = o."contactId"
      WHERE o."id" = $1 AND o."businessId" = $2
      LIMIT 1
      `,
      [oppId, access.business.id]
    );

    const opportunity = oppRes.rows[0];
    if (!opportunity) {
      return NextResponse.json(
        { error: "Opportunity not found" },
        { status: 404 }
      );
    }

    const [sourcesRes, contactsRes, emailsRes, generationsRes] =
      await Promise.all([
        pool.query(
          `
          SELECT "id", "url", "title", "sourceType", "publishedAt", "retrievedAt", "excerpt"
          FROM "projectSource"
          WHERE "projectId" = $1
          ORDER BY "retrievedAt" DESC, "id" DESC
          `,
          [opportunity.projectId]
        ),
        opportunity.organizationId
          ? pool.query(
              `
              SELECT "id", "fullName", "role", "email", "phone", "linkedinUrl", "createdAt"
              FROM "contact"
              WHERE "organizationId" = $1
              ORDER BY "createdAt" DESC
              `,
              [opportunity.organizationId]
            )
          : Promise.resolve({ rows: [] }),
        pool.query(
          `
          SELECT "id", "toEmail", "subject", "body", "direction", "status", "sentAt", "createdAt", "campaignId"
          FROM "email"
          WHERE "opportunityId" = $1
          ORDER BY "createdAt" DESC, "id" DESC
          `,
          [oppId]
        ),
        pool.query(
          `
          SELECT "id", "type", "model", "createdAt", "inputTokens", "outputTokens"
          FROM "aIGeneration"
          WHERE "opportunityId" = $1
          ORDER BY "createdAt" DESC
          LIMIT 10
          `,
          [oppId]
        ),
      ]);

    return NextResponse.json({
      opportunity: {
        ...opportunity,
        sourceUrl: sourcesRes.rows[0]?.url ?? null,
        sourceTitle: sourcesRes.rows[0]?.title ?? null,
      },
      sources: sourcesRes.rows,
      organizationContacts: contactsRes.rows,
      emails: emailsRes.rows,
      aiGenerations: generationsRes.rows,
    });
  } catch (error) {
    console.error("Failed to fetch opportunity details:", error);
    return NextResponse.json(
      { error: "Failed to load opportunity details" },
      { status: 500 }
    );
  }
}

export async function PATCH(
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

    const existing = await pool.query<{ id: number; projectId: number }>(
      `SELECT "id", "projectId" FROM "opportunity" WHERE "id" = $1 AND "businessId" = $2 LIMIT 1`,
      [oppId, access.business.id]
    );

    if (!existing.rows[0]) {
      return NextResponse.json(
        { error: "Opportunity not found" },
        { status: 404 }
      );
    }

    if (typeof body.status === "string") {
      const upper = body.status.trim().toUpperCase();
      if (!ALLOWED_STATUSES.has(upper)) {
        return NextResponse.json(
          { error: `Invalid status. Allowed: ${[...ALLOWED_STATUSES].join(", ")}` },
          { status: 400 }
        );
      }
      await pool.query(
        `UPDATE "opportunity" SET "status" = $1 WHERE "id" = $2 AND "businessId" = $3`,
        [upper, oppId, access.business.id]
      );
    }

    if (
      typeof body.estimatedBudget === "string" ||
      typeof body.timeline === "string" ||
      typeof body.stage === "string"
    ) {
      await pool.query(
        `
        UPDATE "project"
        SET
          "estimatedBudget" = COALESCE($1, "estimatedBudget"),
          "timeline" = COALESCE($2, "timeline"),
          "stage" = COALESCE($3, "stage")
        WHERE "id" = $4
        `,
        [
          typeof body.estimatedBudget === "string"
            ? body.estimatedBudget.trim() || null
            : null,
          typeof body.timeline === "string"
            ? body.timeline.trim() || null
            : null,
          typeof body.stage === "string" ? body.stage.trim() || null : null,
          existing.rows[0].projectId,
        ]
      );
    }

    await recordAuditLog({
      userId: access.user.id,
      businessId: access.business.id,
      action: "OPPORTUNITY_UPDATED",
      entityType: "Opportunity",
      entityId: oppId,
      metadata: { status: body.status ?? null },
    });

    return NextResponse.json({ updated: true, id: oppId });
  } catch (error) {
    console.error("Failed to update opportunity:", error);
    return NextResponse.json(
      { error: "Failed to update opportunity" },
      { status: 500 }
    );
  }
}

export async function DELETE(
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

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      const ownedCheck = await client.query<{ id: number }>(
        `SELECT "id" FROM "opportunity" WHERE "id" = $1 AND "businessId" = $2 LIMIT 1`,
        [oppId, access.business.id]
      );

      if (ownedCheck.rowCount === 0) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          { error: "Opportunity not found" },
          { status: 404 }
        );
      }

      // Remove dependent campaign leads only for verified owned opportunity
      await client.query(
        `
        DELETE FROM "campaignLead" cl
        USING "opportunity" o
        WHERE cl."opportunityId" = o."id"
          AND o."id" = $1
          AND o."businessId" = $2
        `,
        [oppId, access.business.id]
      );

      await client.query(
        `DELETE FROM "opportunity" WHERE "id" = $1 AND "businessId" = $2`,
        [oppId, access.business.id]
      );

      await client.query("COMMIT");
    } catch (txErr) {
      await client.query("ROLLBACK");
      throw txErr;
    } finally {
      client.release();
    }

    await recordAuditLog({
      userId: access.user.id,
      businessId: access.business.id,
      action: "OPPORTUNITY_DELETED",
      entityType: "Opportunity",
      entityId: oppId,
    });

    return NextResponse.json({ deleted: true, id: oppId });
  } catch (error) {
    console.error("Failed to delete opportunity:", error);
    return NextResponse.json(
      { error: "Failed to delete opportunity" },
      { status: 500 }
    );
  }
}
