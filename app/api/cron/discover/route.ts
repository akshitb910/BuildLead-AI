import { NextResponse } from "next/server";
import { isCronSecretConfigured } from "@/src/lib/autopilot/diagnostics";
import { runAutopilotForBusiness } from "@/src/lib/autopilot/run-autopilot";
import { parseBusinessBlueprint } from "@/src/lib/business/blueprint";
import { pool } from "@/src/lib/db/pool";
import { timingSafeStringEqual } from "@/src/lib/security/validation";

/**
 * Automated background cron runner (Vercel Cron + GitHub Actions every 2h).
 * Runs the full hands-free AI Autopilot cycle (Immediate Ready Draft Send ->
 * Worldwide Discovery -> Enrich -> Find Responsible Contacts -> Write Customized
 * Emails -> Auto-Send -> ICP Brand Fallback -> 30-Day Follow-Ups) for every
 * enabled business without the user ever opening the app.
 */
export const maxDuration = 60;

// Stop starting new businesses after 42s so an in-flight run finishes safely
// inside the 60s serverless limit across all Vercel tiers. Deferred businesses
// remain due and execute on the next cron invocation.
const CRON_TIME_BUDGET_MS = 42_000;

async function handleCronRun(request: Request) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  const authHeader = request.headers.get("authorization") || "";

  if (!cronSecret || !timingSafeStringEqual(authHeader, `Bearer ${cronSecret}`)) {
    return NextResponse.json(
      {
        error: "Unauthorized",
        cronSecretConfigured: isCronSecretConfigured(),
      },
      { status: 401 }
    );
  }

  try {
    // Select BOTH:
    // 1. Businesses with a due discoverySchedule row (enabled = true & due now)
    // 2. Businesses with NO discoverySchedule row yet (auto-seed those whose blueprint enables autopilot)
    const dueRes = await pool.query<{
      scheduleId: number | null;
      businessId: number;
      userId: number;
      userEmail: string;
      userName: string | null;
      businessName: string;
      businessDescription: string | null;
    }>(
      `
      SELECT
        ds."id" AS "scheduleId",
        b."id" AS "businessId",
        b."userId",
        u."email" AS "userEmail",
        u."name" AS "userName",
        b."name" AS "businessName",
        b."description" AS "businessDescription"
      FROM "business" b
      INNER JOIN "user" u ON u."id" = b."userId"
      LEFT JOIN "discoverySchedule" ds ON ds."businessId" = b."id"
      WHERE (
        ds."id" IS NOT NULL
        AND ds."enabled" = true
        AND (ds."nextRunAt" IS NULL OR ds."nextRunAt" <= NOW())
      )
      OR ds."id" IS NULL
      ORDER BY ds."nextRunAt" ASC NULLS FIRST, b."id" ASC
      LIMIT 15
      `
    );

    const eligibleJobs = dueRes.rows.filter((row) => {
      if (row.scheduleId !== null) return true;
      const bp = parseBusinessBlueprint(row.businessDescription);
      return bp.autopilotEnabled;
    });

    const summary: Array<{
      businessId: number;
      businessName: string;
      projectsDiscovered: number;
      projectsUpdated: number;
      contactsFound: number;
      emailsDrafted: number;
      emailsSent: number;
      draftsSweptSent: number;
      whatsappSent: number;
      followUpsSent: number;
      autoSendAuthorized?: boolean;
      error?: string;
    }> = [];

    const startedAt = Date.now();
    let deferred = 0;

    for (const job of eligibleJobs) {
      const elapsed = Date.now() - startedAt;
      if (elapsed > CRON_TIME_BUDGET_MS) {
        deferred += 1;
        continue;
      }
      const remainingBudget = Math.max(15_000, CRON_TIME_BUDGET_MS - elapsed + 4_000);
      try {
        const result = await runAutopilotForBusiness({
          businessId: job.businessId,
          userId: job.userId,
          userEmail: job.userEmail,
          userName: job.userName,
          trigger: "CRON",
          timeBudgetMs: remainingBudget,
        });

        summary.push({
          businessId: job.businessId,
          businessName: job.businessName,
          projectsDiscovered: result.projectsDiscovered,
          projectsUpdated: result.projectsUpdated,
          contactsFound: result.contactsFound,
          emailsDrafted: result.emailsDrafted,
          emailsSent: result.emailsSent,
          draftsSweptSent: result.draftsSweptSent,
          whatsappSent: result.whatsappSent,
          followUpsSent: result.followUpsSent,
          autoSendAuthorized: result.autoSendAuthorized,
        });
      } catch (err) {
        console.error(`Cron autopilot failed for business ${job.businessId}:`, err);
        summary.push({
          businessId: job.businessId,
          businessName: job.businessName,
          projectsDiscovered: 0,
          projectsUpdated: 0,
          contactsFound: 0,
          emailsDrafted: 0,
          emailsSent: 0,
          draftsSweptSent: 0,
          whatsappSent: 0,
          followUpsSent: 0,
          error: err instanceof Error ? err.message : "Autopilot run failed",
        });
      }
    }

    return NextResponse.json({
      processed: summary.length,
      deferred,
      elapsedMs: Date.now() - startedAt,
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

export async function GET(request: Request) {
  return handleCronRun(request);
}

export async function POST(request: Request) {
  return handleCronRun(request);
}
