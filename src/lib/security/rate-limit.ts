import { pool } from "@/src/lib/db/pool";

let rateLimitTableReady = false;

async function ensureRateLimitTable(): Promise<void> {
  if (rateLimitTableReady) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS "rateLimitBucket" (
      "bucketKey" TEXT PRIMARY KEY,
      "count" INTEGER NOT NULL DEFAULT 1,
      "resetAt" TIMESTAMPTZ NOT NULL,
      "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  rateLimitTableReady = true;
}

export function extractClientIp(request: Request): string {
  const fwd = request.headers.get("x-forwarded-for");
  if (fwd) {
    const first = fwd.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  return realIp ? realIp.slice(0, 64) : "anonymous";
}

/**
 * Distributed PostgreSQL-backed sliding-window rate limiter that persists
 * across Vercel serverless cold starts and multiple instances.
 */
export async function checkPersistentRateLimit(params: {
  namespace: string;
  key: string;
  maxRequests: number;
  windowSeconds: number;
}): Promise<{ allowed: boolean; remaining: number; resetAt: string }> {
  const bucketKey = `${params.namespace}:${params.key.trim().toLowerCase()}`.slice(
    0,
    180
  );
  const maxReq = Math.max(1, Math.floor(params.maxRequests));
  const windowSec = Math.max(10, Math.floor(params.windowSeconds));

  try {
    await ensureRateLimitTable();
    const res = await pool.query<{ count: number; resetAt: string }>(
      `
      INSERT INTO "rateLimitBucket" ("bucketKey", "count", "resetAt", "updatedAt")
      VALUES ($1, 1, NOW() + ($2 || ' seconds')::interval, NOW())
      ON CONFLICT ("bucketKey")
      DO UPDATE SET
        "count" = CASE
          WHEN "rateLimitBucket"."resetAt" <= NOW() THEN 1
          ELSE "rateLimitBucket"."count" + 1
        END,
        "resetAt" = CASE
          WHEN "rateLimitBucket"."resetAt" <= NOW()
            THEN NOW() + ($2 || ' seconds')::interval
          ELSE "rateLimitBucket"."resetAt"
        END,
        "updatedAt" = NOW()
      RETURNING "count", "resetAt"
      `,
      [bucketKey, String(windowSec)]
    );

    const row = res.rows[0];
    const count = row?.count ?? 1;
    return {
      allowed: count <= maxReq,
      remaining: Math.max(0, maxReq - count),
      resetAt:
        row?.resetAt ??
        new Date(Date.now() + windowSec * 1000).toISOString(),
    };
  } catch {
    // Fail open only if DB is transiently unreachable so legitimate users aren't locked out
    return {
      allowed: true,
      remaining: maxReq,
      resetAt: new Date(Date.now() + windowSec * 1000).toISOString(),
    };
  }
}
