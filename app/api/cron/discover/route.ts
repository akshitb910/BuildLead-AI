import { NextResponse } from "next/server";
import { runAutopilotForBusiness } from "@/src/lib/autopilot/run-autopilot";
import { pool } from "@/src/lib/db/pool";
import { isFirecrawlConfigured } from "@/src/lib/firecrawl/client";

/**
 * Automated background cron runner (Vercel Cron).
 * Runs the full hands-free AI Autopilot cycle (Discover -> Enrich -> Find Responsible
 * Contacts -> Write Customized Emails -> Auto-Send if authorized) for every scheduled business.
 */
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
      userEmail: string;
      userName: string | null;
      businessName: string;
    }>(
      `
      SELECT
        ds."id" AS "scheduleId",
        ds."businessId",
        b."userId",
        u."email" AS "userEmail",
        u."name" AS "userName",
        b."name" AS "businessName"
      FROM "discoverySchedule" ds
      INNER JOIN "business" b ON b."id" = ds."businessId"
      INNER JOIN "user" u ON u."id" = b."userId"
      WHERE ds."enabled" = true
        AND (ds."nextRunAt" IS NULL OR ds."nextRunAt" <= NOW())
      ORDER BY ds."nextRunAt" ASC NULLS FIRST
      LIMIT 5
      `
    );

    const summary: Array<{
      businessId: number;
      projectsDiscovered: number;
      contactsFound: number;
      emailsDrafted: number;
      emailsSent: number;
      error?: string;
    }> = [];

    for (const job of dueRes.rows) {
      try {
        const result = await runAutopilotForBusiness({
          businessId: job.businessId,
          userId: job.userId,
          userEmail: job.userEmail,
          userName: job.userName,
          trigger: "CRON",
        });

        summary.push({
          businessId: job.businessId,
          projectsDiscovered: result.projectsDiscovered,
          contactsFound: result.contactsFound,
          emailsDrafted: result.emailsDrafted,
          emailsSent: result.emailsSent,
        });
      } catch (err) {
        summary.push({
          businessId: job.businessId,
          projectsDiscovered: 0,
          contactsFound: 0,
          emailsDrafted: 0,
          emailsSent: 0,
          error: err instanceof Error ? err.message : "Autopilot run failed",
        });
      }
    }

    return NextResponse.json({
      processed: summary.length,
      summary,
    });
  } catch (error) {
    console.error("Cron autopilot failed:", error);
    return NextResponse.json(
      { error: "Scheduled AI Autopilot execution failed" },
      { status: 500 }
    );
  }
}
