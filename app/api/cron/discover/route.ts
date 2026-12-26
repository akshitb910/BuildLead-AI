import { NextResponse } from "next/server";
import { createNotification } from "@/src/lib/audit/log";
import { pool } from "@/src/lib/db/pool";
import { runProjectDiscovery } from "@/src/lib/discovery/discover-opportunities";
import { isFirecrawlConfigured } from "@/src/lib/firecrawl/client";

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  const authHeader = request.headers.get("authorization") || "";

  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isFirecrawlConfigured()) {
    return NextResponse.json({
      skipped: true,
      reason: "FIRECRAWL_API_KEY not configured",
    });
  }

  try {
    const dueRes = await pool.query<{
      scheduleId: number;
      businessId: number;
      userId: number;
      businessName: string;
      frequency: string;
      minNotifyScore: number;
    }>(
      `
      SELECT
        ds."id" AS "scheduleId",
        ds."businessId",
        b."userId",
        b."name" AS "businessName",
        ds."frequency",
        ds."minNotifyScore"
      FROM "discoverySchedule" ds
      INNER JOIN "business" b ON b."id" = ds."businessId"
      WHERE ds."enabled" = true
        AND (ds."nextRunAt" IS NULL OR ds."nextRunAt" <= NOW())
      ORDER BY ds."nextRunAt" ASC NULLS FIRST
      LIMIT 5
      `
    );

    const summary: Array<{
      businessId: number;
      discovered: number;
      highMatches: number;
      error?: string;
    }> = [];

    for (const job of dueRes.rows) {
      try {
        const result = await runProjectDiscovery({
          businessId: job.businessId,
          userId: job.userId,
          limit: 3,
        });

        const highMatches = result.opportunities.filter(
          (opp) =>
            opp.relevanceScore !== null &&
            opp.relevanceScore >= job.minNotifyScore
        );

        if (highMatches.length > 0) {
          await createNotification({
            userId: job.userId,
            type: "HIGH_MATCH_ALERT",
            title: `${highMatches.length} high-match lead${
              highMatches.length === 1 ? "" : "s"
            } found for ${job.businessName}`,
            message: highMatches
              .slice(0, 3)
              .map((m) => `${m.projectName} (${m.relevanceScore}%)`)
              .join(" · "),
          });
        }

        const nextRun = new Date();
        nextRun.setUTCDate(
          nextRun.getUTCDate() + (job.frequency === "DAILY" ? 1 : 7)
        );

        await pool.query(
          `
          UPDATE "discoverySchedule"
          SET "lastRunAt" = NOW(), "nextRunAt" = $1, "updatedAt" = NOW()
          WHERE "id" = $2
          `,
          [nextRun.toISOString(), job.scheduleId]
        );

        summary.push({
          businessId: job.businessId,
          discovered: result.discoveredCount + result.reusedCount,
          highMatches: highMatches.length,
        });
      } catch (err) {
        summary.push({
          businessId: job.businessId,
          discovered: 0,
          highMatches: 0,
          error: err instanceof Error ? err.message : "Run failed",
        });
      }
    }

    return NextResponse.json({
      processed: summary.length,
      summary,
    });
  } catch (error) {
    console.error("Cron discovery failed:", error);
    return NextResponse.json(
      { error: "Scheduled discovery execution failed" },
      { status: 500 }
    );
  }
}
