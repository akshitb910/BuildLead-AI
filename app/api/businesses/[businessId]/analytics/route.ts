import { NextResponse } from "next/server";
import { getConfiguredAiProvider } from "@/src/lib/ai/provider";
import { requireOwnedBusiness } from "@/src/lib/auth/require-business";
import { pool } from "@/src/lib/db/pool";
import { isFirecrawlConfigured } from "@/src/lib/firecrawl/client";
import { isEmailDeliveryConfigured } from "@/src/lib/outreach/send-email";
import { getBusinessUsageSummary } from "@/src/lib/quotas/usage";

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

    const id = access.business.id;

    const [
      usage,
      pipelineRes,
      scoreBandsRes,
      emailStatsRes,
      runsRes,
      auditRes,
      productsRes,
    ] = await Promise.all([
      getBusinessUsageSummary(id, access.user.id),
      pool.query<{ status: string; count: number }>(
        `
        SELECT "status", COUNT(*)::int AS count
        FROM "opportunity"
        WHERE "businessId" = $1
        GROUP BY "status"
        `,
        [id]
      ),
      pool.query<{
        high: number;
        medium: number;
        low: number;
        unscored: number;
        averageScore: number | null;
      }>(
        `
        SELECT
          COUNT(*) FILTER (WHERE "relevanceScore" >= 70)::int AS high,
          COUNT(*) FILTER (WHERE "relevanceScore" >= 40 AND "relevanceScore" < 70)::int AS medium,
          COUNT(*) FILTER (WHERE "relevanceScore" IS NOT NULL AND "relevanceScore" < 40)::int AS low,
          COUNT(*) FILTER (WHERE "relevanceScore" IS NULL)::int AS unscored,
          ROUND(AVG("relevanceScore"))::int AS "averageScore"
        FROM "opportunity"
        WHERE "businessId" = $1
        `,
        [id]
      ),
      pool.query<{ drafts: number; sent: number }>(
        `
        SELECT
          COUNT(*) FILTER (WHERE e."status" = 'DRAFT')::int AS drafts,
          COUNT(*) FILTER (WHERE e."status" = 'SENT')::int AS sent
        FROM "email" e
        INNER JOIN "emailAccount" ea ON ea."id" = e."emailAccountId"
        WHERE ea."businessId" = $1
        `,
        [id]
      ),
      pool.query(
        `
        SELECT "id", "type", "status", "startedAt", "completedAt", "error", "metadata"
        FROM "agentRun"
        WHERE "businessId" = $1
        ORDER BY "startedAt" DESC
        LIMIT 10
        `,
        [id]
      ),
      pool.query(
        `
        SELECT "id", "action", "entityType", "entityId", "metadata", "createdAt"
        FROM "auditLog"
        WHERE "businessId" = $1
        ORDER BY "createdAt" DESC
        LIMIT 20
        `,
        [id]
      ),
      pool.query<{
        id: number;
        name: string;
        applications: string[];
        customerSegments: string[];
      }>(
        `
        SELECT "id", "name", "applications", "customerSegments"
        FROM "product"
        WHERE "businessId" = $1
        `,
        [id]
      ),
    ]);

    const pipeline: Record<string, number> = {
      DISCOVERED: 0,
      QUALIFIED: 0,
      CONTACTED: 0,
      REPLIED: 0,
      WON: 0,
      REJECTED: 0,
      ARCHIVED: 0,
    };
    for (const row of pipelineRes.rows) {
      pipeline[row.status] = row.count;
    }

    const segmentCounts = new Map<string, number>();
    for (const prod of productsRes.rows) {
      for (const seg of prod.customerSegments ?? []) {
        segmentCounts.set(seg, (segmentCounts.get(seg) ?? 0) + 1);
      }
    }

    return NextResponse.json({
      business: {
        id: access.business.id,
        name: access.business.name,
        industry: access.business.industry,
        location: access.business.location,
      },
      usage,
      pipeline,
      scores: scoreBandsRes.rows[0] ?? {
        high: 0,
        medium: 0,
        low: 0,
        unscored: 0,
        averageScore: null,
      },
      emails: emailStatsRes.rows[0] ?? { drafts: 0, sent: 0 },
      topSegments: [...segmentCounts.entries()]
        .map(([segment, productCount]) => ({ segment, productCount }))
        .sort((a, b) => b.productCount - a.productCount)
        .slice(0, 8),
      integrations: {
        firecrawl: isFirecrawlConfigured(),
        aiProvider: getConfiguredAiProvider(),
        emailDelivery: isEmailDeliveryConfigured(),
      },
      recentRuns: runsRes.rows,
      auditLogs: auditRes.rows,
    });
  } catch (error) {
    console.error("Failed to fetch analytics:", error);
    return NextResponse.json(
      { error: "Failed to load analytics" },
      { status: 500 }
    );
  }
}
