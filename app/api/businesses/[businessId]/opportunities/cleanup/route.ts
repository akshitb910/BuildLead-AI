import { NextResponse } from "next/server";
import { recordAuditLog } from "@/src/lib/audit/log";
import { requireOwnedBusiness } from "@/src/lib/auth/require-business";
import { pool } from "@/src/lib/db/pool";
import { isNoiseOpportunityRecord } from "@/src/lib/discovery/parse-project";
import { isNonBuyerEmailAddress } from "@/src/lib/intelligence/find-contacts";

type RouteContext = {
  params: Promise<{ businessId: string }>;
};

type OpportunityScanRow = {
  id: number;
  projectName: string;
  sourceUrl: string | null;
};

type DraftScanRow = {
  id: number;
  toEmail: string;
  opportunityId: number | null;
};

async function scanBusinessCleanupCandidates(businessId: number) {
  const [oppRes, draftRes, totalEmailRes] = await Promise.all([
    pool.query<OpportunityScanRow>(
      `
      SELECT
        o."id",
        p."name" AS "projectName",
        (
          SELECT ps."url"
          FROM "projectSource" ps
          WHERE ps."projectId" = p."id"
          ORDER BY ps."createdAt" DESC, ps."id" DESC
          LIMIT 1
        ) AS "sourceUrl"
      FROM "opportunity" o
      INNER JOIN "project" p ON p."id" = o."projectId"
      WHERE o."businessId" = $1
      ORDER BY o."id" DESC
      `,
      [businessId]
    ),
    pool.query<DraftScanRow>(
      `
      SELECT e."id", e."toEmail", e."opportunityId"
      FROM "email" e
      INNER JOIN "emailAccount" ea ON ea."id" = e."emailAccountId"
      WHERE ea."businessId" = $1
        AND e."status" = 'DRAFT'
      `,
      [businessId]
    ),
    pool.query<{ count: string }>(
      `
      SELECT COUNT(*)::text AS count
      FROM "email" e
      INNER JOIN "emailAccount" ea ON ea."id" = e."emailAccountId"
      WHERE ea."businessId" = $1
      `,
      [businessId]
    ),
  ]);

  const noiseOpps = oppRes.rows.filter((row) =>
    isNoiseOpportunityRecord(row.projectName, row.sourceUrl)
  );
  const noiseOppIdSet = new Set(noiseOpps.map((r) => r.id));

  const blockedDrafts = draftRes.rows.filter(
    (d) =>
      isNonBuyerEmailAddress(d.toEmail) ||
      (d.opportunityId !== null && noiseOppIdSet.has(d.opportunityId))
  );

  return {
    totalOpportunities: oppRes.rows.length,
    noiseOpportunities: noiseOpps.length,
    noiseOpportunityIds: noiseOpps.map((r) => r.id),
    sampleNoiseNames: noiseOpps.slice(0, 5).map((r) => r.projectName),
    blockedDraftEmails: blockedDrafts.length,
    blockedDraftEmailIds: blockedDrafts.map((d) => d.id),
    totalEmails: Number(totalEmailRes.rows[0]?.count ?? 0),
  };
}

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

    const scan = await scanBusinessCleanupCandidates(access.business.id);
    return NextResponse.json({
      totalOpportunities: scan.totalOpportunities,
      noiseOpportunities: scan.noiseOpportunities,
      sampleNoiseNames: scan.sampleNoiseNames,
      blockedDraftEmails: scan.blockedDraftEmails,
      totalEmails: scan.totalEmails,
    });
  } catch (error) {
    console.error("Failed to scan leads for cleanup:", error);
    return NextResponse.json(
      { error: "Failed to scan leads for cleanup" },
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

    const mode = body.mode === "all" ? "all" : body.mode === "noise" ? "noise" : null;
    if (!mode) {
      return NextResponse.json(
        { error: 'Mode must be "noise" or "all".' },
        { status: 400 }
      );
    }

    if (mode === "all" && body.confirm !== "DELETE_ALL_LEADS") {
      return NextResponse.json(
        {
          error:
            'Explicit confirmation required: pass { "mode": "all", "confirm": "DELETE_ALL_LEADS" }.',
        },
        { status: 400 }
      );
    }

    const client = await pool.connect();
    let deletedOpportunities = 0;
    let deletedEmails = 0;

    try {
      await client.query("BEGIN");

      if (mode === "noise") {
        const scan = await scanBusinessCleanupCandidates(access.business.id);

        if (scan.blockedDraftEmailIds.length > 0) {
          const emailDel = await client.query(
            `
            DELETE FROM "email" e
            USING "emailAccount" ea
            WHERE e."emailAccountId" = ea."id"
              AND ea."businessId" = $1
              AND e."id" = ANY($2::int[])
            `,
            [access.business.id, scan.blockedDraftEmailIds]
          );
          deletedEmails += emailDel.rowCount ?? 0;
        }

        if (scan.noiseOpportunityIds.length > 0) {
          const linkedEmailDel = await client.query(
            `
            DELETE FROM "email" e
            USING "opportunity" o
            WHERE e."opportunityId" = o."id"
              AND o."businessId" = $1
              AND o."id" = ANY($2::int[])
            `,
            [access.business.id, scan.noiseOpportunityIds]
          );
          deletedEmails += linkedEmailDel.rowCount ?? 0;

          await client.query(
            `
            DELETE FROM "campaignLead" cl
            USING "opportunity" o
            WHERE cl."opportunityId" = o."id"
              AND o."businessId" = $1
              AND o."id" = ANY($2::int[])
            `,
            [access.business.id, scan.noiseOpportunityIds]
          );

          await client.query(
            `
            DELETE FROM "aIGeneration" g
            USING "opportunity" o
            WHERE g."opportunityId" = o."id"
              AND o."businessId" = $1
              AND o."id" = ANY($2::int[])
            `,
            [access.business.id, scan.noiseOpportunityIds]
          );

          const oppDel = await client.query(
            `
            DELETE FROM "opportunity"
            WHERE "businessId" = $1
              AND "id" = ANY($2::int[])
            `,
            [access.business.id, scan.noiseOpportunityIds]
          );
          deletedOpportunities = oppDel.rowCount ?? 0;
        }
      } else {
        // mode === "all": clean slate for opportunities & outreach records,
        // while preserving business profile, products, verification, subscription, and suppressions.
        const emailDel = await client.query(
          `
          DELETE FROM "email" e
          WHERE e."emailAccountId" IN (
            SELECT ea."id" FROM "emailAccount" ea WHERE ea."businessId" = $1
          )
          OR e."opportunityId" IN (
            SELECT o."id" FROM "opportunity" o WHERE o."businessId" = $1
          )
          `,
          [access.business.id]
        );
        deletedEmails = emailDel.rowCount ?? 0;

        await client.query(
          `
          DELETE FROM "campaignLead" cl
          USING "opportunity" o
          WHERE cl."opportunityId" = o."id"
            AND o."businessId" = $1
          `,
          [access.business.id]
        );

        await client.query(
          `
          DELETE FROM "aIGeneration" g
          USING "opportunity" o
          WHERE g."opportunityId" = o."id"
            AND o."businessId" = $1
          `,
          [access.business.id]
        );

        const oppDel = await client.query(
          `DELETE FROM "opportunity" WHERE "businessId" = $1`,
          [access.business.id]
        );
        deletedOpportunities = oppDel.rowCount ?? 0;
      }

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
      action: mode === "all" ? "ALL_TEST_LEADS_RESET" : "NOISE_LEADS_CLEANED",
      entityType: "Opportunity",
      metadata: { mode, deletedOpportunities, deletedEmails },
    });

    return NextResponse.json({
      ok: true,
      mode,
      deletedOpportunities,
      deletedEmails,
    });
  } catch (error) {
    console.error("Lead cleanup failed:", error);
    return NextResponse.json(
      { error: "Failed to clean up leads" },
      { status: 500 }
    );
  }
}
