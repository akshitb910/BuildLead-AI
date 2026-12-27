import { NextResponse } from "next/server";
import { recordAuditLog } from "@/src/lib/audit/log";
import { requireOwnedBusiness } from "@/src/lib/auth/require-business";
import { pool } from "@/src/lib/db/pool";
import {
  buildTimeBucketIdempotencyKey,
  enqueueBackgroundJob,
  getBusinessProviderBudgetStatus,
  normalizeIntervalMinutes,
} from "@/src/lib/jobs/queue";
import { ensureBackgroundWorkerSchema } from "@/src/lib/jobs/schema";

type RouteContext = {
  params: Promise<{ businessId: string }>;
};

export function computeNextRunAt(
  intervalMinutes: number,
  from = new Date()
): Date {
  const safeMinutes = Math.max(15, intervalMinutes);
  return new Date(from.getTime() + safeMinutes * 60_000);
}

function cleanStringArray(value: unknown, max = 20): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim().slice(0, 120);
    const key = trimmed.toLowerCase();
    if (trimmed && !seen.has(key) && out.length < max) {
      seen.add(key);
      out.push(trimmed);
    }
  }
  return out;
}

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const { businessId } = await params;
    const access = await requireOwnedBusiness(businessId);
    if (!access.ok) {
      return NextResponse.json(
        { error: access.error },
        { status: access.status }
      );
    }

    await ensureBackgroundWorkerSchema();

    const [
      scheduleRes,
      workerRes,
      jobCountsRes,
      recentJobsRes,
      discoveryRunsRes,
      contactRunsRes,
      usageRes,
    ] = await Promise.all([
      pool.query<{
        id: number;
        businessId: number;
        enabled: boolean;
        frequency: string;
        intervalMinutes: number;
        minNotifyScore: number;
        minContactScore: number;
        dailyBudgetUsd: number;
        monthlyBudgetUsd: number;
        notifyOnHighMatch: boolean;
        dailySummaryEnabled: boolean;
        targetRegions: string[];
        projectCategories: string[];
        lastRunAt: string | null;
        lastSuccessAt: string | null;
        nextRunAt: string | null;
        lastError: string | null;
      }>(
        `
        SELECT
          "id", "businessId", "enabled", "frequency", "intervalMinutes",
          "minNotifyScore", "minContactScore", "dailyBudgetUsd", "monthlyBudgetUsd",
          "notifyOnHighMatch", "dailySummaryEnabled", "targetRegions",
          "projectCategories", "lastRunAt", "lastSuccessAt", "nextRunAt", "lastError"
        FROM "discoverySchedule"
        WHERE "businessId" = $1
        LIMIT 1
        `,
        [access.business.id]
      ),
      pool.query<{
        workerId: string;
        host: string;
        mode: string;
        status: string;
        currentJobId: number | null;
        jobsProcessed: number;
        jobsFailed: number;
        lastError: string | null;
        lastHeartbeatAt: string;
      }>(
        `
        SELECT "workerId", "host", "mode", "status", "currentJobId",
               "jobsProcessed", "jobsFailed", "lastError", "lastHeartbeatAt"
        FROM "workerHeartbeat"
        ORDER BY "lastHeartbeatAt" DESC
        LIMIT 5
        `
      ),
      pool.query<{
        pending: number;
        running: number;
        completed: number;
        failed: number;
        retrying: number;
        lastFailedAt: string | null;
      }>(
        `
        SELECT
          COUNT(*) FILTER (WHERE "status" = 'PENDING')::int AS "pending",
          COUNT(*) FILTER (WHERE "status" = 'RUNNING')::int AS "running",
          COUNT(*) FILTER (WHERE "status" = 'COMPLETED')::int AS "completed",
          COUNT(*) FILTER (WHERE "status" = 'FAILED')::int AS "failed",
          COUNT(*) FILTER (WHERE "status" = 'PENDING' AND "attempts" > 0)::int AS "retrying",
          MAX("completedAt") FILTER (WHERE "status" = 'FAILED') AS "lastFailedAt"
        FROM "backgroundJob"
        WHERE "businessId" = $1
        `,
        [access.business.id]
      ),
      pool.query(
        `
        SELECT "id", "jobType", "status", "attempts", "maxAttempts",
               "nextRetryAt", "durationMs", "lastError", "startedAt", "completedAt", "createdAt"
        FROM "backgroundJob"
        WHERE "businessId" = $1
        ORDER BY "createdAt" DESC
        LIMIT 10
        `,
        [access.business.id]
      ),
      pool.query<{
        totalDiscovered: number;
        totalMatched: number;
        recentCount: number;
      }>(
        `
        SELECT
          COALESCE(SUM("projectsDiscovered"), 0)::int AS "totalDiscovered",
          COALESCE(SUM("opportunitiesMatched"), 0)::int AS "totalMatched",
          COUNT(*)::int AS "recentCount"
        FROM "discoveryRun"
        WHERE "businessId" = $1
          AND "startedAt" >= NOW() - INTERVAL '30 days'
        `,
        [access.business.id]
      ),
      pool.query<{
        contactsFound: number;
        emailsFound: number;
        mxVerifiedCount: number;
      }>(
        `
        SELECT
          COALESCE(SUM("contactsFound"), 0)::int AS "contactsFound",
          COALESCE(SUM("emailsFound"), 0)::int AS "emailsFound",
          COALESCE(SUM("mxVerifiedCount"), 0)::int AS "mxVerifiedCount"
        FROM "contactResearchRun"
        WHERE "businessId" = $1
          AND "startedAt" >= NOW() - INTERVAL '30 days'
        `,
        [access.business.id]
      ),
      pool.query<{
        provider: string;
        units: number;
        costUsd: number;
      }>(
        `
        SELECT
          "provider",
          COALESCE(SUM("units"), 0)::int AS "units",
          COALESCE(SUM("estimatedCostUsd"), 0)::float AS "costUsd"
        FROM "providerUsage"
        WHERE "businessId" = $1
          AND "createdAt" >= date_trunc('month', NOW() AT TIME ZONE 'UTC')
        GROUP BY "provider"
        ORDER BY "costUsd" DESC
        `,
        [access.business.id]
      ),
    ]);

    const schedule = scheduleRes.rows[0] ?? {
      businessId: access.business.id,
      enabled: false,
      frequency: "EVERY_30_MIN",
      intervalMinutes: 30,
      minNotifyScore: 70,
      minContactScore: 50,
      dailyBudgetUsd: 2.0,
      monthlyBudgetUsd: 25.0,
      notifyOnHighMatch: true,
      dailySummaryEnabled: true,
      targetRegions: [],
      projectCategories: [],
      lastRunAt: null,
      lastSuccessAt: null,
      nextRunAt: null,
      lastError: null,
    };

    const budget = await getBusinessProviderBudgetStatus({
      businessId: access.business.id,
      dailyBudgetUsd: schedule.dailyBudgetUsd,
      monthlyBudgetUsd: schedule.monthlyBudgetUsd,
    });

    const latestWorker = workerRes.rows[0] ?? null;
    const workerHealthy =
      latestWorker != null &&
      Date.now() - new Date(latestWorker.lastHeartbeatAt).getTime() < 45 * 60_000;

    return NextResponse.json({
      schedule,
      worker: {
        healthy: workerHealthy,
        latest: latestWorker,
        activeWorkers: workerRes.rows,
      },
      jobs: {
        counts: {
          pending: jobCountsRes.rows[0]?.pending ?? 0,
          running: jobCountsRes.rows[0]?.running ?? 0,
          completed: jobCountsRes.rows[0]?.completed ?? 0,
          failed: jobCountsRes.rows[0]?.failed ?? 0,
          retrying: jobCountsRes.rows[0]?.retrying ?? 0,
        },
        lastFailedAt: jobCountsRes.rows[0]?.lastFailedAt ?? null,
        recent: recentJobsRes.rows,
      },
      metrics30d: {
        projectsDiscovered: discoveryRunsRes.rows[0]?.totalDiscovered ?? 0,
        opportunitiesMatched: discoveryRunsRes.rows[0]?.totalMatched ?? 0,
        discoveryRuns: discoveryRunsRes.rows[0]?.recentCount ?? 0,
        contactsFound: contactRunsRes.rows[0]?.contactsFound ?? 0,
        emailsFound: contactRunsRes.rows[0]?.emailsFound ?? 0,
        mxVerifiedCount: contactRunsRes.rows[0]?.mxVerifiedCount ?? 0,
      },
      providerUsage: {
        budget,
        byProvider: usageRes.rows,
      },
    });
  } catch (error) {
    console.error("Failed to fetch discovery schedule & activity:", error);
    return NextResponse.json(
      { error: "Failed to load discovery schedule" },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request, { params }: RouteContext) {
  try {
    const { businessId } = await params;
    const access = await requireOwnedBusiness(businessId);
    if (!access.ok) {
      return NextResponse.json(
        { error: access.error },
        { status: access.status }
      );
    }

    await ensureBackgroundWorkerSchema();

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

    const enabled = Boolean(body.enabled);
    const intervalMinutes = normalizeIntervalMinutes(
      body.intervalMinutes ??
        (body.frequency === "DAILY" ? 1440 : body.frequency === "WEEKLY" ? 1440 : 30)
    );
    const frequencyLabel =
      intervalMinutes <= 30
        ? `EVERY_${intervalMinutes}_MIN`
        : intervalMinutes === 60
          ? "HOURLY"
          : intervalMinutes < 1440
            ? `EVERY_${intervalMinutes / 60}_HOURS`
            : "DAILY";

    const minNotifyScore =
      typeof body.minNotifyScore === "number" && Number.isFinite(body.minNotifyScore)
        ? Math.min(100, Math.max(0, Math.round(body.minNotifyScore)))
        : 70;
    const minContactScore =
      typeof body.minContactScore === "number" && Number.isFinite(body.minContactScore)
        ? Math.min(100, Math.max(0, Math.round(body.minContactScore)))
        : 50;
    const dailyBudgetUsd =
      typeof body.dailyBudgetUsd === "number" && Number.isFinite(body.dailyBudgetUsd)
        ? Math.min(500, Math.max(0.25, Number(body.dailyBudgetUsd.toFixed(2))))
        : 2.0;
    const monthlyBudgetUsd =
      typeof body.monthlyBudgetUsd === "number" && Number.isFinite(body.monthlyBudgetUsd)
        ? Math.min(5000, Math.max(1, Number(body.monthlyBudgetUsd.toFixed(2))))
        : 25.0;
    const notifyOnHighMatch =
      typeof body.notifyOnHighMatch === "boolean" ? body.notifyOnHighMatch : true;
    const dailySummaryEnabled =
      typeof body.dailySummaryEnabled === "boolean" ? body.dailySummaryEnabled : true;
    const targetRegions = cleanStringArray(body.targetRegions, 20);
    const projectCategories = cleanStringArray(body.projectCategories, 20);

    const nextRunAt = enabled
      ? computeNextRunAt(intervalMinutes).toISOString()
      : null;

    const res = await pool.query(
      `
      INSERT INTO "discoverySchedule"
        ("businessId", "enabled", "frequency", "intervalMinutes", "minNotifyScore",
         "minContactScore", "dailyBudgetUsd", "monthlyBudgetUsd",
         "notifyOnHighMatch", "dailySummaryEnabled", "targetRegions",
         "projectCategories", "nextRunAt", "updatedAt")
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::text[], $12::text[], $13, NOW())
      ON CONFLICT ("businessId")
      DO UPDATE SET
        "enabled" = EXCLUDED."enabled",
        "frequency" = EXCLUDED."frequency",
        "intervalMinutes" = EXCLUDED."intervalMinutes",
        "minNotifyScore" = EXCLUDED."minNotifyScore",
        "minContactScore" = EXCLUDED."minContactScore",
        "dailyBudgetUsd" = EXCLUDED."dailyBudgetUsd",
        "monthlyBudgetUsd" = EXCLUDED."monthlyBudgetUsd",
        "notifyOnHighMatch" = EXCLUDED."notifyOnHighMatch",
        "dailySummaryEnabled" = EXCLUDED."dailySummaryEnabled",
        "targetRegions" = EXCLUDED."targetRegions",
        "projectCategories" = EXCLUDED."projectCategories",
        "nextRunAt" = EXCLUDED."nextRunAt",
        "updatedAt" = NOW()
      RETURNING *
      `,
      [
        access.business.id,
        enabled,
        frequencyLabel,
        intervalMinutes,
        minNotifyScore,
        minContactScore,
        dailyBudgetUsd,
        monthlyBudgetUsd,
        notifyOnHighMatch,
        dailySummaryEnabled,
        targetRegions,
        projectCategories,
        nextRunAt,
      ]
    );

    await recordAuditLog({
      userId: access.user.id,
      businessId: access.business.id,
      action: "DISCOVERY_SCHEDULE_UPDATED",
      entityType: "DiscoverySchedule",
      entityId: res.rows[0].id,
      metadata: {
        enabled,
        intervalMinutes,
        minContactScore,
        dailyBudgetUsd,
        monthlyBudgetUsd,
      },
    });

    return NextResponse.json({ schedule: res.rows[0] });
  } catch (error) {
    console.error("Failed to save discovery schedule:", error);
    return NextResponse.json(
      { error: "Failed to save discovery schedule" },
      { status: 500 }
    );
  }
}

/**
 * Manually enqueues a durable background DISCOVERY job for this business.
 */
export async function POST(_request: Request, { params }: RouteContext) {
  try {
    const { businessId } = await params;
    const access = await requireOwnedBusiness(businessId);
    if (!access.ok) {
      return NextResponse.json(
        { error: access.error },
        { status: access.status }
      );
    }

    const key = buildTimeBucketIdempotencyKey({
      jobType: "DISCOVERY",
      businessId: access.business.id,
      bucketMinutes: 5,
    });

    const job = await enqueueBackgroundJob({
      businessId: access.business.id,
      userId: access.user.id,
      jobType: "DISCOVERY",
      idempotencyKey: key,
      priority: 30,
      maxAttempts: 3,
      payload: { manualEnqueue: true },
    });

    return NextResponse.json(
      {
        enqueued: job.enqueued,
        jobId: job.jobId,
        message: job.enqueued
          ? "Discovery job queued for background worker execution."
          : "A discovery job was already queued in the last 5 minutes.",
      },
      { status: job.enqueued ? 201 : 200 }
    );
  } catch (error) {
    console.error("Failed to enqueue discovery job:", error);
    return NextResponse.json(
      { error: "Could not enqueue discovery job" },
      { status: 500 }
    );
  }
}
