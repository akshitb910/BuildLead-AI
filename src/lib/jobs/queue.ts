import { pool, withTransaction } from "@/src/lib/db/pool";
import { ensureBackgroundWorkerSchema } from "@/src/lib/jobs/schema";
import { timingSafeStringEqual } from "@/src/lib/security/validation";

export type BackgroundJobType =
  | "DISCOVERY"
  | "CONTACT_RESEARCH"
  | "OWNER_NOTIFY"
  | "DAILY_SUMMARY";

export type BackgroundJobStatus =
  | "PENDING"
  | "RUNNING"
  | "COMPLETED"
  | "FAILED"
  | "CANCELLED";

export type BackgroundJobRecord = {
  id: number;
  businessId: number;
  userId: number;
  jobType: BackgroundJobType;
  status: BackgroundJobStatus;
  priority: number;
  idempotencyKey: string;
  payload: Record<string, unknown>;
  result: Record<string, unknown> | null;
  attempts: number;
  maxAttempts: number;
  nextRetryAt: string;
  lockedBy: string | null;
  lockedUntil: string | null;
  startedAt: string | null;
  completedAt: string | null;
  durationMs: number | null;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
};

export const SUPPORTED_INTERVAL_MINUTES = [15, 30, 60, 360, 720, 1440] as const;

export function normalizeIntervalMinutes(value: unknown): number {
  const num = Number(value);
  if (Number.isFinite(num) && SUPPORTED_INTERVAL_MINUTES.includes(num as (typeof SUPPORTED_INTERVAL_MINUTES)[number])) {
    return num;
  }
  return 30;
}

export function computeNextRunAt(
  intervalMinutes: number,
  from = new Date()
): Date {
  const safeMinutes = Math.max(15, intervalMinutes);
  return new Date(from.getTime() + safeMinutes * 60_000);
}

export function isAuthorizedWorkerRequest(
  authHeader: string | null,
  cronSecret: string | undefined
): boolean {
  const secret = cronSecret?.trim();
  if (!secret || !authHeader) return false;
  return timingSafeStringEqual(authHeader, `Bearer ${secret}`);
}

/**
 * Exponential retry backoff with cap:
 * Attempt 1 -> 1 min, Attempt 2 -> 2 min, Attempt 3 -> 4 min, ..., capped at 120 min.
 */
export function computeRetryBackoffMs(attempts: number): number {
  const safeAttempt = Math.max(1, Math.floor(attempts));
  const baseMs = 60_000;
  const maxMs = 120 * 60_000;
  return Math.min(maxMs, baseMs * Math.pow(2, safeAttempt - 1));
}

export function buildTimeBucketIdempotencyKey(params: {
  jobType: BackgroundJobType;
  businessId: number;
  entityId?: number | string | null;
  bucketMinutes?: number;
  now?: Date;
}): string {
  const bucketMinutes = Math.max(1, params.bucketMinutes ?? 15);
  const nowMs = (params.now ?? new Date()).getTime();
  const bucket = Math.floor(nowMs / (bucketMinutes * 60_000));
  const entityPart = params.entityId != null ? `:${params.entityId}` : "";
  return `${params.jobType}:biz:${params.businessId}${entityPart}:b${bucket}`;
}

export async function enqueueBackgroundJob(params: {
  businessId: number;
  userId: number;
  jobType: BackgroundJobType;
  idempotencyKey: string;
  payload?: Record<string, unknown>;
  priority?: number;
  maxAttempts?: number;
  delaySeconds?: number;
}): Promise<{ enqueued: boolean; jobId: number | null }> {
  await ensureBackgroundWorkerSchema();

  const nextRetry = new Date(Date.now() + Math.max(0, params.delaySeconds ?? 0) * 1000);
  const res = await pool.query<{ id: number }>(
    `
    INSERT INTO "backgroundJob"
      ("businessId", "userId", "jobType", "priority", "idempotencyKey", "payload", "maxAttempts", "nextRetryAt")
    VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8)
    ON CONFLICT ("idempotencyKey") DO NOTHING
    RETURNING "id"
    `,
    [
      params.businessId,
      params.userId,
      params.jobType,
      params.priority ?? 10,
      params.idempotencyKey,
      JSON.stringify(params.payload ?? {}),
      Math.min(8, Math.max(1, params.maxAttempts ?? 4)),
      nextRetry.toISOString(),
    ]
  );

  if (res.rows[0]?.id) {
    return { enqueued: true, jobId: res.rows[0].id };
  }
  return { enqueued: false, jobId: null };
}

/**
 * Recovers jobs whose worker lease expired (e.g. crash, deployment restart, SIGKILL).
 * Jobs under maxAttempts return to PENDING with exponential backoff; exhausted jobs move to FAILED.
 */
export async function recoverExpiredJobLocks(): Promise<{
  requeued: number;
  failed: number;
}> {
  await ensureBackgroundWorkerSchema();

  const expired = await pool.query<{
    id: number;
    attempts: number;
    maxAttempts: number;
  }>(
    `
    SELECT "id", "attempts", "maxAttempts"
    FROM "backgroundJob"
    WHERE "status" = 'RUNNING'
      AND "lockedUntil" IS NOT NULL
      AND "lockedUntil" < NOW()
    LIMIT 25
    `
  );

  let requeued = 0;
  let failed = 0;

  for (const row of expired.rows) {
    if (row.attempts >= row.maxAttempts) {
      await pool.query(
        `
        UPDATE "backgroundJob"
        SET "status" = 'FAILED',
            "lockedBy" = NULL,
            "lockedUntil" = NULL,
            "completedAt" = NOW(),
            "lastError" = COALESCE("lastError", 'Worker lease expired after max retry attempts'),
            "updatedAt" = NOW()
        WHERE "id" = $1 AND "status" = 'RUNNING'
        `,
        [row.id]
      );
      failed += 1;
    } else {
      const nextRetry = new Date(Date.now() + computeRetryBackoffMs(row.attempts));
      await pool.query(
        `
        UPDATE "backgroundJob"
        SET "status" = 'PENDING',
            "lockedBy" = NULL,
            "lockedUntil" = NULL,
            "nextRetryAt" = $2,
            "lastError" = 'Recovered after worker restart or lease timeout',
            "updatedAt" = NOW()
        WHERE "id" = $1 AND "status" = 'RUNNING'
        `,
        [row.id, nextRetry.toISOString()]
      );
      requeued += 1;
    }
  }

  return { requeued, failed };
}

/**
 * Atomically claims the next eligible job using PostgreSQL `FOR UPDATE SKIP LOCKED`
 * while enforcing per-business concurrency fairness (max 1 RUNNING job per business).
 */
export async function claimNextBackgroundJob(params: {
  workerId: string;
  leaseSeconds?: number;
}): Promise<BackgroundJobRecord | null> {
  await ensureBackgroundWorkerSchema();
  await recoverExpiredJobLocks();

  const leaseSec = Math.min(600, Math.max(30, params.leaseSeconds ?? 120));

  return withTransaction(async (client) => {
    const candidate = await client.query<{ id: number }>(
      `
      SELECT j."id"
      FROM "backgroundJob" j
      WHERE j."status" = 'PENDING'
        AND j."nextRetryAt" <= NOW()
        AND NOT EXISTS (
          SELECT 1 FROM "backgroundJob" active
          WHERE active."businessId" = j."businessId"
            AND active."status" = 'RUNNING'
            AND active."lockedUntil" > NOW()
        )
      ORDER BY j."priority" DESC, j."nextRetryAt" ASC, j."id" ASC
      FOR UPDATE SKIP LOCKED
      LIMIT 1
      `
    );

    const jobId = candidate.rows[0]?.id;
    if (!jobId) return null;

    const updated = await client.query<BackgroundJobRecord>(
      `
      UPDATE "backgroundJob"
      SET "status" = 'RUNNING',
          "lockedBy" = $2,
          "lockedUntil" = NOW() + ($3 || ' seconds')::interval,
          "attempts" = "attempts" + 1,
          "startedAt" = NOW(),
          "updatedAt" = NOW()
      WHERE "id" = $1
      RETURNING *
      `,
      [jobId, params.workerId, String(leaseSec)]
    );

    return updated.rows[0] ?? null;
  });
}

export async function completeBackgroundJob(params: {
  jobId: number;
  durationMs: number;
  result?: Record<string, unknown>;
}): Promise<void> {
  await ensureBackgroundWorkerSchema();
  await pool.query(
    `
    UPDATE "backgroundJob"
    SET "status" = 'COMPLETED',
        "result" = $2::jsonb,
        "durationMs" = $3,
        "lockedBy" = NULL,
        "lockedUntil" = NULL,
        "completedAt" = NOW(),
        "lastError" = NULL,
        "updatedAt" = NOW()
    WHERE "id" = $1
    `,
    [params.jobId, JSON.stringify(params.result ?? {}), Math.max(0, Math.round(params.durationMs))]
  );
}

export async function failBackgroundJob(params: {
  jobId: number;
  attempts: number;
  maxAttempts: number;
  durationMs: number;
  error: string;
}): Promise<{ retrying: boolean; nextRetryAt: string | null }> {
  await ensureBackgroundWorkerSchema();
  const safeErr = params.error.slice(0, 1000);

  if (params.attempts < params.maxAttempts) {
    const nextRetry = new Date(Date.now() + computeRetryBackoffMs(params.attempts));
    await pool.query(
      `
      UPDATE "backgroundJob"
      SET "status" = 'PENDING',
          "nextRetryAt" = $2,
          "durationMs" = $3,
          "lockedBy" = NULL,
          "lockedUntil" = NULL,
          "lastError" = $4,
          "updatedAt" = NOW()
      WHERE "id" = $1
      `,
      [params.jobId, nextRetry.toISOString(), Math.max(0, Math.round(params.durationMs)), safeErr]
    );
    return { retrying: true, nextRetryAt: nextRetry.toISOString() };
  }

  await pool.query(
    `
    UPDATE "backgroundJob"
    SET "status" = 'FAILED',
        "durationMs" = $2,
        "lockedBy" = NULL,
        "lockedUntil" = NULL,
        "completedAt" = NOW(),
        "lastError" = $3,
        "updatedAt" = NOW()
    WHERE "id" = $1
    `,
    [params.jobId, Math.max(0, Math.round(params.durationMs)), safeErr]
  );
  return { retrying: false, nextRetryAt: null };
}

export async function recordWorkerHeartbeat(params: {
  workerId: string;
  host: string;
  mode: "DAEMON" | "SERVERLESS_TICK";
  status: "IDLE" | "BUSY" | "STOPPING";
  currentJobId?: number | null;
  incrementProcessed?: number;
  incrementFailed?: number;
  lastError?: string | null;
}): Promise<void> {
  await ensureBackgroundWorkerSchema();
  await pool.query(
    `
    INSERT INTO "workerHeartbeat"
      ("workerId", "host", "mode", "status", "currentJobId", "jobsProcessed", "jobsFailed", "lastError", "lastHeartbeatAt")
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
    ON CONFLICT ("workerId")
    DO UPDATE SET
      "host" = EXCLUDED."host",
      "mode" = EXCLUDED."mode",
      "status" = EXCLUDED."status",
      "currentJobId" = EXCLUDED."currentJobId",
      "jobsProcessed" = "workerHeartbeat"."jobsProcessed" + EXCLUDED."jobsProcessed",
      "jobsFailed" = "workerHeartbeat"."jobsFailed" + EXCLUDED."jobsFailed",
      "lastError" = COALESCE(EXCLUDED."lastError", "workerHeartbeat"."lastError"),
      "lastHeartbeatAt" = NOW()
    `,
    [
      params.workerId,
      params.host.slice(0, 120),
      params.mode,
      params.status,
      params.currentJobId ?? null,
      params.incrementProcessed ?? 0,
      params.incrementFailed ?? 0,
      params.lastError ? params.lastError.slice(0, 500) : null,
    ]
  );
}

export async function recordProviderUsage(params: {
  businessId: number;
  userId: number;
  provider: "FIRECRAWL" | "DUCKDUCKGO" | "GEMINI" | "OPENAI" | "RESEND";
  operation: string;
  units?: number;
  estimatedCostUsd: number;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  await ensureBackgroundWorkerSchema();
  await pool.query(
    `
    INSERT INTO "providerUsage"
      ("businessId", "userId", "provider", "operation", "units", "estimatedCostUsd", "metadata")
    VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
    `,
    [
      params.businessId,
      params.userId,
      params.provider,
      params.operation,
      Math.max(1, Math.round(params.units ?? 1)),
      Math.max(0, Number(params.estimatedCostUsd) || 0),
      params.metadata ? JSON.stringify(params.metadata) : null,
    ]
  );
}

export async function getBusinessProviderBudgetStatus(params: {
  businessId: number;
  dailyBudgetUsd: number;
  monthlyBudgetUsd: number;
}): Promise<{
  dailySpentUsd: number;
  monthlySpentUsd: number;
  dailyBudgetUsd: number;
  monthlyBudgetUsd: number;
  exceeded: boolean;
  reason: string | null;
}> {
  await ensureBackgroundWorkerSchema();
  const res = await pool.query<{ dailySpent: number; monthlySpent: number }>(
    `
    SELECT
      COALESCE(SUM("estimatedCostUsd") FILTER (WHERE "createdAt" >= date_trunc('day', NOW() AT TIME ZONE 'UTC')), 0)::float AS "dailySpent",
      COALESCE(SUM("estimatedCostUsd") FILTER (WHERE "createdAt" >= date_trunc('month', NOW() AT TIME ZONE 'UTC')), 0)::float AS "monthlySpent"
    FROM "providerUsage"
    WHERE "businessId" = $1
    `,
    [params.businessId]
  );

  const dailySpentUsd = Number((res.rows[0]?.dailySpent ?? 0).toFixed(4));
  const monthlySpentUsd = Number((res.rows[0]?.monthlySpent ?? 0).toFixed(4));
  const dailyBudgetUsd = Math.max(0.1, Number(params.dailyBudgetUsd) || 2.0);
  const monthlyBudgetUsd = Math.max(1.0, Number(params.monthlyBudgetUsd) || 25.0);

  if (dailySpentUsd >= dailyBudgetUsd) {
    return {
      dailySpentUsd,
      monthlySpentUsd,
      dailyBudgetUsd,
      monthlyBudgetUsd,
      exceeded: true,
      reason: `Daily provider budget reached ($${dailySpentUsd.toFixed(2)}/$${dailyBudgetUsd.toFixed(2)})`,
    };
  }
  if (monthlySpentUsd >= monthlyBudgetUsd) {
    return {
      dailySpentUsd,
      monthlySpentUsd,
      dailyBudgetUsd,
      monthlyBudgetUsd,
      exceeded: true,
      reason: `Monthly provider budget reached ($${monthlySpentUsd.toFixed(2)}/$${monthlyBudgetUsd.toFixed(2)})`,
    };
  }

  return {
    dailySpentUsd,
    monthlySpentUsd,
    dailyBudgetUsd,
    monthlyBudgetUsd,
    exceeded: false,
    reason: null,
  };
}
