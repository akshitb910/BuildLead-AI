-- ============================================================================
-- BuildLead AI v3 — Safe, Additive Commercial SaaS Migration
-- Target: Neon PostgreSQL (database: buildlead, schema: public)
--
-- SAFETY GUARANTEES:
--   * Strictly additive (zero DROP TABLE, zero DROP COLUMN).
--   * Fully idempotent (CREATE TABLE IF NOT EXISTS / CREATE INDEX IF NOT EXISTS).
-- ============================================================================

BEGIN;

-- 1. Business Subscriptions (Stripe Billing + per-business plan quotas)
CREATE TABLE IF NOT EXISTS "public"."subscription" (
  "id" serial PRIMARY KEY,
  "businessId" integer NOT NULL UNIQUE REFERENCES "public"."business"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "plan" text NOT NULL DEFAULT 'FREE',
  "status" text NOT NULL DEFAULT 'ACTIVE',
  "stripeCustomerId" text,
  "stripeSubscriptionId" text,
  "currentPeriodEnd" timestamptz,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "subscription_stripeCustomerId_idx"
  ON "public"."subscription" ("stripeCustomerId");

CREATE INDEX IF NOT EXISTS "subscription_stripeSubscriptionId_idx"
  ON "public"."subscription" ("stripeSubscriptionId");

-- 2. Scheduled Auto-Discovery Preferences (Vercel Cron)
CREATE TABLE IF NOT EXISTS "public"."discoverySchedule" (
  "id" serial PRIMARY KEY,
  "businessId" integer NOT NULL UNIQUE REFERENCES "public"."business"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "enabled" boolean NOT NULL DEFAULT false,
  "frequency" text NOT NULL DEFAULT 'WEEKLY',
  "minNotifyScore" integer NOT NULL DEFAULT 70,
  "lastRunAt" timestamptz,
  "nextRunAt" timestamptz,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "discoverySchedule_due_idx"
  ON "public"."discoverySchedule" ("enabled", "nextRunAt");

COMMIT;
