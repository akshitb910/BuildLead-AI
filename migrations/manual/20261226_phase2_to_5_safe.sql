-- ============================================================================
-- BuildLead AI — Safe, Narrowly Scoped, Additive Migration (Phases 2–5)
-- Target: Neon PostgreSQL (database: buildlead, schema: public)
--
-- SAFETY GUARANTEES:
--   * Strictly additive (zero DROP TABLE, zero DROP COLUMN, zero TRUNCATE).
--   * Fully idempotent (safe to re-run; checks existence before altering).
--   * Matches Prisma 8 emitted contract.json (storageHash: c530066552...).
--
-- RECOMMENDED WORKFLOW:
--   1. Run the read-only pre-flight queries first in Neon SQL Editor.
--   2. Review this script line by line.
--   3. Execute inside a transaction (BEGIN; ... COMMIT;).
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Phase 2: Product.customerSegments (separate from Product.applications)
-- ----------------------------------------------------------------------------
ALTER TABLE "public"."product"
  ADD COLUMN IF NOT EXISTS "customerSegments" text[] NOT NULL DEFAULT ARRAY[]::text[];

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'product_customerSegments_elem_not_null_55458d6c'
      AND conrelid = '"public"."product"'::regclass
  ) THEN
    ALTER TABLE "public"."product"
      ADD CONSTRAINT "product_customerSegments_elem_not_null_55458d6c"
      CHECK (array_position("customerSegments", NULL) IS NULL);
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 2. Phase 3: Project Lead Intelligence columns (nullable, non-breaking)
-- ----------------------------------------------------------------------------
ALTER TABLE "public"."project"
  ADD COLUMN IF NOT EXISTS "estimatedBudget" text,
  ADD COLUMN IF NOT EXISTS "timeline" text,
  ADD COLUMN IF NOT EXISTS "confidenceScore" integer,
  ADD COLUMN IF NOT EXISTS "extractedMetadata" jsonb;

-- ----------------------------------------------------------------------------
-- 3. Phase 4: Direct Opportunity link on Email drafts & sent outreach
-- ----------------------------------------------------------------------------
ALTER TABLE "public"."email"
  ADD COLUMN IF NOT EXISTS "opportunityId" integer;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'email_opportunityId_fkey'
      AND conrelid = '"public"."email"'::regclass
  ) THEN
    ALTER TABLE "public"."email"
      ADD CONSTRAINT "email_opportunityId_fkey"
      FOREIGN KEY ("opportunityId") REFERENCES "public"."opportunity"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "email_opportunityId_idx"
  ON "public"."email" ("opportunityId");

-- ----------------------------------------------------------------------------
-- 4. Phase 3–5 Operational Tables (create only if not already present)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "public"."aIGeneration" (
  "id" serial PRIMARY KEY,
  "userId" integer REFERENCES "public"."user"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "opportunityId" integer REFERENCES "public"."opportunity"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "type" text NOT NULL,
  "model" text NOT NULL,
  "prompt" text NOT NULL,
  "output" text NOT NULL,
  "inputTokens" integer,
  "outputTokens" integer,
  "createdAt" timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "aIGeneration_opportunityId_idx"
  ON "public"."aIGeneration" ("opportunityId");

CREATE INDEX IF NOT EXISTS "aIGeneration_userId_type_createdAt_idx"
  ON "public"."aIGeneration" ("userId", "type", "createdAt");

CREATE TABLE IF NOT EXISTS "public"."agentRun" (
  "id" serial PRIMARY KEY,
  "userId" integer REFERENCES "public"."user"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "businessId" integer REFERENCES "public"."business"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "type" text NOT NULL,
  "status" text NOT NULL DEFAULT 'RUNNING',
  "startedAt" timestamptz NOT NULL DEFAULT now(),
  "completedAt" timestamptz,
  "error" text,
  "metadata" jsonb
);

CREATE INDEX IF NOT EXISTS "agentRun_businessId_type_startedAt_idx"
  ON "public"."agentRun" ("businessId", "type", "startedAt");

CREATE TABLE IF NOT EXISTS "public"."notification" (
  "id" serial PRIMARY KEY,
  "userId" integer NOT NULL REFERENCES "public"."user"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "type" text NOT NULL,
  "title" text NOT NULL,
  "message" text NOT NULL,
  "read" boolean NOT NULL DEFAULT false,
  "createdAt" timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "notification_userId_read_idx"
  ON "public"."notification" ("userId", "read");

CREATE TABLE IF NOT EXISTS "public"."auditLog" (
  "id" serial PRIMARY KEY,
  "userId" integer REFERENCES "public"."user"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "businessId" integer REFERENCES "public"."business"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "action" text NOT NULL,
  "entityType" text NOT NULL,
  "entityId" integer,
  "metadata" jsonb,
  "createdAt" timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "auditLog_businessId_createdAt_idx"
  ON "public"."auditLog" ("businessId", "createdAt");

-- Helpful index for source URL caching / deduplication in Phase 2 discovery
CREATE INDEX IF NOT EXISTS "projectSource_url_idx"
  ON "public"."projectSource" ("url");

COMMIT;
