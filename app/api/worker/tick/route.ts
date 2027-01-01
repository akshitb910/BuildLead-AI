import { NextResponse } from "next/server";
import { isCronSecretConfigured } from "@/src/lib/autopilot/diagnostics";
import {
  enqueueDueDiscoveryJobs,
  processQueuedJobsBatch,
  runOptedInOutreachAndFollowUpCycle,
} from "@/src/lib/jobs/processor";
import { recordRuntimeError } from "@/src/lib/monitoring/report-error";
import { timingSafeStringEqual } from "@/src/lib/security/validation";

/**
 * Protected serverless queue scheduler & worker tick endpoint.
 * Triggered by Vercel Schedules / GitHub Actions every 30 minutes with `CRON_SECRET`.
 * 1. Enqueues due opted-in discovery schedules into `backgroundJob` (idempotent).
 * 2. Claims & executes queued discovery & contact research jobs atomically.
 * 3. Runs opted-in FULL_AUTOPILOT draft sweeps, new opportunity emails, and 30-day daily follow-ups.
 * 4. Records live `workerHeartbeat` telemetry.
 */
export const maxDuration = 60;

async function handleWorkerTick(request: Request) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  const authHeader = request.headers.get("authorization") || "";

  if (!cronSecret || !timingSafeStringEqual(authHeader, `Bearer ${cronSecret}`)) {
    return NextResponse.json(
      { error: "Unauthorized", cronSecretConfigured: isCronSecretConfigured() },
      { status: 401 }
    );
  }

  const startedAt = Date.now();
  try {
    const scheduled = await enqueueDueDiscoveryJobs();
    const batch = await processQueuedJobsBatch({
      workerId: "vercel-scheduler-tick",
      mode: "SERVERLESS_TICK",
      maxJobs: 2,
      timeBudgetMs: 18_000,
    });

    const elapsed = Date.now() - startedAt;
    const outreachBudgetMs = Math.max(8_000, 38_000 - elapsed);
    const outreach = await runOptedInOutreachAndFollowUpCycle({
      timeBudgetMs: outreachBudgetMs,
    });

    return NextResponse.json({
      ok: true,
      elapsedMs: Date.now() - startedAt,
      scheduled,
      batch,
      outreach,
    });
  } catch (error) {
    console.error("Worker tick failed:", error);
    await recordRuntimeError({
      source: "WORKER",
      route: "/api/worker/tick",
      message: error instanceof Error ? error.message : "Worker tick failed",
    });
    return NextResponse.json(
      { error: "Background worker tick failed" },
      { status: 500 }
    );
  }
}

export async function GET(request: Request) {
  return handleWorkerTick(request);
}

export async function POST(request: Request) {
  return handleWorkerTick(request);
}
