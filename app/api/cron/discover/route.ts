import { NextResponse } from "next/server";
import { runAutopilotForBusiness } from "@/src/lib/autopilot/run-autopilot";
import { pool } from "@/src/lib/db/pool";
import { timingSafeStringEqual } from "@/src/lib/security/validation";

/**
 * Automated background cron runner (Vercel Cron).
 * Runs the full hands-free AI Autopilot cycle (Discover -> Enrich -> Find Responsible
 * Contacts -> Write Customized Emails -> Auto-Send if authorized) for every scheduled business.
 */
export const maxDuration = 60;

// Stop starting new businesses after 45s so an in-flight run finishes safely
// inside the 60s serverless limit across all Vercel tiers. Deferred businesses
// remain due and execute on the next cron invocation.
const CRON_TIME_BUDGET_MS = 45_000;

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  const authHeader = request.headers.get("authorization") || "";

  if (!cronSecret || !timingSafeStringEqual(authHeader, `Bearer ${cronSecret}`)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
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
      LIMIT 10
      `
    );

    const summary: Array<{
      businessId: number;
      projectsDiscovered: number;
      projectsUpdated: number;
      contactsFound: number;
      emailsDrafted: number;
      emailsSent: number;
      draftsSweptSent: number;
      whatsappSent: number;
      followUpsSent: number;
      error?: string;
    }> = [];

    const startedAt = Date.now();
    let deferred = 0;

    for (const job of dueRes.rows) {
      if (Date.now() - startedAt > CRON_TIME_BUDGET_MS) {
        deferred += 1;
        continue;
      }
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
          projectsUpdated: result.projectsUpdated,
          contactsFound: result.contactsFound,
          emailsDrafted: result.emailsDrafted,
          emailsSent: result.emailsSent,
          draftsSweptSent: result.draftsSweptSent,
          whatsappSent: result.whatsappSent,
          followUpsSent: result.followUpsSent,
        });
      } catch (err) {
        console.error(`Cron autopilot failed for business ${job.businessId}:`, err);
        summary.push({
          businessId: job.businessId,
          projectsDiscovered: 0,
          projectsUpdated: 0,
          contactsFound: 0,
          emailsDrafted: 0,
          emailsSent: 0,
          draftsSweptSent: 0,
          whatsappSent: 0,
          followUpsSent: 0,
          error: "Autopilot run failed",
        });
      }
    }

    return NextResponse.json({
      processed: summary.length,
      deferred,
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
