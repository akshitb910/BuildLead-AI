import crypto from "node:crypto";
import { pool } from "@/src/lib/db/pool";
import {
  isValidEmailAddress,
  timingSafeStringEqual,
} from "@/src/lib/security/validation";

let suppressionTableReady = false;

/**
 * Idempotently ensures the per-business email suppression table exists so
 * unsubscribed or opted-out recipients are never emailed again.
 */
export async function ensureEmailSuppressionTable(): Promise<void> {
  if (suppressionTableReady) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS "emailSuppression" (
      "id" serial PRIMARY KEY,
      "businessId" integer NOT NULL REFERENCES "business"("id") ON DELETE CASCADE ON UPDATE CASCADE,
      "email" text NOT NULL,
      "reason" text NOT NULL DEFAULT 'UNSUBSCRIBED',
      "createdAt" timestamptz NOT NULL DEFAULT now(),
      UNIQUE ("businessId", "email")
    );
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS "idx_emailSuppression_biz_email"
      ON "emailSuppression" ("businessId", "email");
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS "retainedEmailSuppression" (
      "id" serial PRIMARY KEY,
      "email" text NOT NULL UNIQUE,
      "reason" text NOT NULL DEFAULT 'UNSUBSCRIBED',
      "retainedAt" timestamptz NOT NULL DEFAULT now()
    );
  `);
  suppressionTableReady = true;
}

function getUnsubscribeSecret(): string {
  return (
    process.env.AUTH_SECRET?.trim() ||
    process.env.CRON_SECRET?.trim() ||
    "buildlead-dev-unsubscribe-secret"
  );
}

/**
 * Generates an HMAC-SHA256 signed token authorizing a recipient to unsubscribe
 * from a specific business's outreach emails without logging in.
 */
export function createUnsubscribeToken(params: {
  businessId: number;
  email: string;
}): string {
  const normalizedEmail = params.email.trim().toLowerCase();
  const payload = `${params.businessId}:${normalizedEmail}`;
  return crypto
    .createHmac("sha256", getUnsubscribeSecret())
    .update(payload, "utf8")
    .digest("hex");
}

export function verifyUnsubscribeToken(params: {
  businessId: number;
  email: string;
  token: string;
}): boolean {
  if (!Number.isInteger(params.businessId) || params.businessId <= 0) {
    return false;
  }
  const normalizedEmail = params.email.trim().toLowerCase();
  if (!isValidEmailAddress(normalizedEmail)) return false;
  const provided = params.token.trim();
  if (!/^[a-f0-9]{64}$/i.test(provided)) return false;
  const expected = createUnsubscribeToken({
    businessId: params.businessId,
    email: normalizedEmail,
  });
  return timingSafeStringEqual(provided.toLowerCase(), expected);
}

export function buildUnsubscribeUrl(params: {
  businessId: number;
  email: string;
  baseUrl?: string;
}): string {
  const origin = (
    params.baseUrl ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "https://buildlead.akshitb.com"
  ).replace(/\/$/, "");
  const normalizedEmail = params.email.trim().toLowerCase();
  const token = createUnsubscribeToken({
    businessId: params.businessId,
    email: normalizedEmail,
  });
  const qs = new URLSearchParams({
    b: String(params.businessId),
    e: normalizedEmail,
    t: token,
  });
  return `${origin}/unsubscribe?${qs.toString()}`;
}

export async function isEmailSuppressed(
  businessId: number,
  email: string
): Promise<{ suppressed: boolean; reason: string | null }> {
  await ensureEmailSuppressionTable();
  const normalized = email.trim().toLowerCase();
  const res = await pool.query<{ reason: string }>(
    `
    SELECT "reason"
    FROM "emailSuppression"
    WHERE "businessId" = $1 AND "email" = $2
    UNION ALL
    SELECT "reason"
    FROM "retainedEmailSuppression"
    WHERE "email" = $2
    LIMIT 1
    `,
    [businessId, normalized]
  );
  if (res.rows[0]) {
    return { suppressed: true, reason: res.rows[0].reason };
  }
  return { suppressed: false, reason: null };
}

export async function suppressEmailAddress(params: {
  businessId: number;
  email: string;
  reason?: string;
}): Promise<void> {
  await ensureEmailSuppressionTable();
  const normalized = params.email.trim().toLowerCase();
  if (!isValidEmailAddress(normalized)) return;
  await pool.query(
    `
    INSERT INTO "emailSuppression" ("businessId", "email", "reason")
    VALUES ($1, $2, $3)
    ON CONFLICT ("businessId", "email")
    DO UPDATE SET "reason" = EXCLUDED."reason"
    `,
    [params.businessId, normalized, params.reason || "UNSUBSCRIBED"]
  );
}

/**
 * Copies all recipient opt-out, bounce, and complaint suppressions owned by
 * `userId`'s businesses into the non-cascading `retainedEmailSuppression`
 * table before account deletion so opt-outs remain permanently honored.
 */
export async function archiveUserSuppressionsBeforeDelete(
  userId: number,
  queryFn: typeof pool.query = pool.query.bind(pool)
): Promise<number> {
  await ensureEmailSuppressionTable();
  const res = await queryFn(
    `
    INSERT INTO "retainedEmailSuppression" ("email", "reason")
    SELECT DISTINCT lower(es."email"), es."reason"
    FROM "emailSuppression" es
    INNER JOIN "business" b ON b."id" = es."businessId"
    WHERE b."userId" = $1
    ON CONFLICT ("email")
    DO UPDATE SET "reason" = EXCLUDED."reason", "retainedAt" = NOW()
    `,
    [userId]
  );
  return res.rowCount ?? 0;
}
