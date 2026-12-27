import { pool } from "@/src/lib/db/pool";

let workerSchemaReady = false;

/**
 * Idempotently ensures all durable background intelligence tables and additive
 * discoverySchedule columns exist in PostgreSQL (never drops tables or columns).
 */
export async function ensureBackgroundWorkerSchema(): Promise<void> {
  if (workerSchemaReady) return;

  await pool.query(`
    CREATE TABLE IF NOT EXISTS "backgroundJob" (
      "id" SERIAL PRIMARY KEY,
      "businessId" INTEGER NOT NULL REFERENCES "business"("id") ON DELETE CASCADE,
      "userId" INTEGER NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
      "jobType" TEXT NOT NULL CHECK ("jobType" IN ('DISCOVERY', 'CONTACT_RESEARCH', 'OWNER_NOTIFY', 'DAILY_SUMMARY')),
      "status" TEXT NOT NULL DEFAULT 'PENDING' CHECK ("status" IN ('PENDING', 'RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED')),
      "priority" INTEGER NOT NULL DEFAULT 10,
      "idempotencyKey" TEXT NOT NULL UNIQUE,
      "payload" JSONB NOT NULL DEFAULT '{}'::jsonb,
      "result" JSONB,
      "attempts" INTEGER NOT NULL DEFAULT 0,
      "maxAttempts" INTEGER NOT NULL DEFAULT 4,
      "nextRetryAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      "lockedBy" TEXT,
      "lockedUntil" TIMESTAMPTZ,
      "startedAt" TIMESTAMPTZ,
      "completedAt" TIMESTAMPTZ,
      "durationMs" INTEGER,
      "lastError" TEXT,
      "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS "idx_backgroundJob_claim"
      ON "backgroundJob" ("status", "nextRetryAt", "priority" DESC, "id" ASC);
    CREATE INDEX IF NOT EXISTS "idx_backgroundJob_business_status"
      ON "backgroundJob" ("businessId", "status", "createdAt" DESC);

    CREATE TABLE IF NOT EXISTS "workerHeartbeat" (
      "workerId" TEXT PRIMARY KEY,
      "host" TEXT NOT NULL,
      "mode" TEXT NOT NULL DEFAULT 'DAEMON',
      "status" TEXT NOT NULL DEFAULT 'IDLE',
      "currentJobId" INTEGER,
      "jobsProcessed" INTEGER NOT NULL DEFAULT 0,
      "jobsFailed" INTEGER NOT NULL DEFAULT 0,
      "lastError" TEXT,
      "lastHeartbeatAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      "startedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS "discoveryRun" (
      "id" SERIAL PRIMARY KEY,
      "businessId" INTEGER NOT NULL REFERENCES "business"("id") ON DELETE CASCADE,
      "userId" INTEGER NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
      "jobId" INTEGER REFERENCES "backgroundJob"("id") ON DELETE SET NULL,
      "status" TEXT NOT NULL DEFAULT 'RUNNING',
      "queriesCount" INTEGER NOT NULL DEFAULT 0,
      "projectsDiscovered" INTEGER NOT NULL DEFAULT 0,
      "projectsUpdated" INTEGER NOT NULL DEFAULT 0,
      "opportunitiesMatched" INTEGER NOT NULL DEFAULT 0,
      "durationMs" INTEGER,
      "error" TEXT,
      "startedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      "completedAt" TIMESTAMPTZ
    );

    CREATE INDEX IF NOT EXISTS "idx_discoveryRun_business_started"
      ON "discoveryRun" ("businessId", "startedAt" DESC);

    CREATE TABLE IF NOT EXISTS "contactResearchRun" (
      "id" SERIAL PRIMARY KEY,
      "businessId" INTEGER NOT NULL REFERENCES "business"("id") ON DELETE CASCADE,
      "opportunityId" INTEGER REFERENCES "opportunity"("id") ON DELETE CASCADE,
      "jobId" INTEGER REFERENCES "backgroundJob"("id") ON DELETE SET NULL,
      "status" TEXT NOT NULL DEFAULT 'RUNNING',
      "contactsFound" INTEGER NOT NULL DEFAULT 0,
      "emailsFound" INTEGER NOT NULL DEFAULT 0,
      "mxVerifiedCount" INTEGER NOT NULL DEFAULT 0,
      "provider" TEXT,
      "durationMs" INTEGER,
      "error" TEXT,
      "startedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      "completedAt" TIMESTAMPTZ
    );

    CREATE INDEX IF NOT EXISTS "idx_contactResearchRun_business_started"
      ON "contactResearchRun" ("businessId", "startedAt" DESC);

    CREATE TABLE IF NOT EXISTS "providerUsage" (
      "id" SERIAL PRIMARY KEY,
      "businessId" INTEGER NOT NULL REFERENCES "business"("id") ON DELETE CASCADE,
      "userId" INTEGER NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
      "provider" TEXT NOT NULL,
      "operation" TEXT NOT NULL,
      "units" INTEGER NOT NULL DEFAULT 1,
      "estimatedCostUsd" DOUBLE PRECISION NOT NULL DEFAULT 0,
      "metadata" JSONB,
      "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS "idx_providerUsage_business_created"
      ON "providerUsage" ("businessId", "createdAt" DESC);

    ALTER TABLE "discoverySchedule"
      ADD COLUMN IF NOT EXISTS "intervalMinutes" INTEGER NOT NULL DEFAULT 30,
      ADD COLUMN IF NOT EXISTS "minContactScore" INTEGER NOT NULL DEFAULT 50,
      ADD COLUMN IF NOT EXISTS "dailyBudgetUsd" DOUBLE PRECISION NOT NULL DEFAULT 2.0,
      ADD COLUMN IF NOT EXISTS "monthlyBudgetUsd" DOUBLE PRECISION NOT NULL DEFAULT 25.0,
      ADD COLUMN IF NOT EXISTS "notifyOnHighMatch" BOOLEAN NOT NULL DEFAULT true,
      ADD COLUMN IF NOT EXISTS "dailySummaryEnabled" BOOLEAN NOT NULL DEFAULT true,
      ADD COLUMN IF NOT EXISTS "targetRegions" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
      ADD COLUMN IF NOT EXISTS "projectCategories" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
      ADD COLUMN IF NOT EXISTS "lastSuccessAt" TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS "lastError" TEXT;
  `);

  workerSchemaReady = true;
}
