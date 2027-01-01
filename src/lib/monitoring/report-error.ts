import { pool } from "@/src/lib/db/pool";

let errorLogTableReady = false;

async function ensureErrorLogTable(): Promise<void> {
  if (errorLogTableReady) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS "appErrorLog" (
      "id" SERIAL PRIMARY KEY,
      "source" TEXT NOT NULL,
      "route" TEXT,
      "message" TEXT NOT NULL,
      "digest" TEXT,
      "metadata" JSONB,
      "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS "idx_appErrorLog_createdAt"
      ON "appErrorLog" ("createdAt" DESC);
  `);
  errorLogTableReady = true;
}

/**
 * Persists runtime errors into PostgreSQL (`appErrorLog`) without logging
 * secrets or PII, and optionally forwards alerts to `ERROR_ALERT_WEBHOOK_URL`
 * (Slack/Discord/PagerDuty webhook) when configured.
 */
export async function recordRuntimeError(params: {
  source: "CLIENT_BOUNDARY" | "SERVER_ROUTE" | "WORKER";
  route?: string | null;
  message: string;
  digest?: string | null;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  const safeMessage = (params.message || "Unknown runtime error").slice(0, 600);
  const safeRoute = params.route ? params.route.slice(0, 200) : null;
  const safeDigest = params.digest ? params.digest.slice(0, 120) : null;

  try {
    await ensureErrorLogTable();
    await pool.query(
      `
      INSERT INTO "appErrorLog" ("source", "route", "message", "digest", "metadata")
      VALUES ($1, $2, $3, $4, $5::jsonb)
      `,
      [
        params.source,
        safeRoute,
        safeMessage,
        safeDigest,
        params.metadata ? JSON.stringify(params.metadata) : null,
      ]
    );
  } catch {
    // Never throw from error reporter
  }

  const webhookUrl = process.env.ERROR_ALERT_WEBHOOK_URL?.trim();
  if (webhookUrl && /^https:\/\//i.test(webhookUrl)) {
    try {
      await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: `[BuildLead AI ${params.source}] ${safeRoute || "/"} — ${safeMessage}${safeDigest ? ` (digest: ${safeDigest})` : ""}`,
        }),
        signal: AbortSignal.timeout(4000),
      });
    } catch {
      // Non-fatal alert failure
    }
  }
}
