import { pool } from "@/src/lib/db/pool";

export type PlanTier = "FREE" | "PRO" | "ENTERPRISE";

export type PlanLimits = {
  tier: PlanTier;
  displayName: string;
  dailyEmailLimit: number;
  maxBusinesses: number;
  monthlyDiscoveryRuns: number;
  monthlyAiEnrichments: number;
  monthlyAiEmails: number;
  maxProductsPerBusiness: number;
  monthlyPriceUsd: number;
};

export const PLAN_LIMITS: Record<PlanTier, PlanLimits> = {
  FREE: {
    tier: "FREE",
    displayName: "Starter",
    dailyEmailLimit: 20,
    maxBusinesses: 1,
    monthlyDiscoveryRuns: 60,
    monthlyAiEnrichments: 200,
    monthlyAiEmails: 600,
    maxProductsPerBusiness: 25,
    monthlyPriceUsd: 29.99,
  },
  PRO: {
    tier: "PRO",
    displayName: "Growth Pro",
    dailyEmailLimit: 50,
    maxBusinesses: 2,
    monthlyDiscoveryRuns: 250,
    monthlyAiEnrichments: 750,
    monthlyAiEmails: 1500,
    maxProductsPerBusiness: 150,
    monthlyPriceUsd: 49.99,
  },
  ENTERPRISE: {
    tier: "ENTERPRISE",
    displayName: "Multi-Business Scale",
    dailyEmailLimit: 100,
    maxBusinesses: 4,
    monthlyDiscoveryRuns: 1000,
    monthlyAiEnrichments: 2500,
    monthlyAiEmails: 3000,
    maxProductsPerBusiness: 500,
    monthlyPriceUsd: 79.99,
  },
};

const DEFAULT_ENTERPRISE_OWNER_EMAILS = ["akshit.bansal0910@gmail.com"];

/**
 * Checks whether an account email has owner/max-plan Scale Enterprise access
 * (100 emails/day, 4 businesses). Supports optional comma-separated
 * `BUILDLEAD_ENTERPRISE_EMAILS` env var in addition to the product owner account.
 */
export function isEnterpriseOwnerEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  const extra = (process.env.BUILDLEAD_ENTERPRISE_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return new Set([...DEFAULT_ENTERPRISE_OWNER_EMAILS, ...extra]).has(normalized);
}

const TIER_RANK: Record<PlanTier, number> = {
  FREE: 0,
  PRO: 1,
  ENTERPRISE: 2,
};

export type QuotaMetric = {
  used: number;
  limit: number;
  remaining: number;
  percentUsed: number;
  exceeded: boolean;
};

export type BusinessUsageSummary = {
  plan: PlanTier;
  planDisplayName: string;
  subscriptionStatus: string;
  periodStart: string;
  dailyEmailLimit: number;
  maxBusinesses: number;
  dailyEmailsSent: QuotaMetric;
  businesses: QuotaMetric;
  discoveryRuns: QuotaMetric;
  aiEnrichments: QuotaMetric;
  aiEmails: QuotaMetric;
  products: QuotaMetric;
};

export function normalizePlanTier(value: string | null | undefined): PlanTier {
  const upper = (value || "FREE").trim().toUpperCase();
  if (upper === "PRO" || upper === "ENTERPRISE") {
    return upper;
  }
  return "FREE";
}

export function computeQuotaMetric(used: number, limit: number): QuotaMetric {
  const safeUsed = Math.max(0, Math.floor(used));
  const safeLimit = Math.max(1, Math.floor(limit));
  const remaining = Math.max(0, safeLimit - safeUsed);
  const percentUsed = Math.min(100, Math.round((safeUsed / safeLimit) * 100));

  return {
    used: safeUsed,
    limit: safeLimit,
    remaining,
    percentUsed,
    exceeded: safeUsed >= safeLimit,
  };
}

export function resolveDefaultPlanTier(): PlanTier {
  return normalizePlanTier(process.env.BUILDLEAD_PLAN_TIER);
}

/**
 * Resolves the highest active subscription tier across a user's businesses
 * (so a Growth subscriber can add up to 2 businesses, and Scale up to 4).
 */
export async function getUserEffectivePlan(userId: number): Promise<{
  plan: PlanTier;
  limits: PlanLimits;
  businessCount: number;
}> {
  let highestPlan: PlanTier = resolveDefaultPlanTier();
  let businessCount = 0;

  try {
    const [userRes, bizCountRes, subsRes] = await Promise.all([
      pool.query<{ email: string }>(
        `SELECT "email" FROM "user" WHERE "id" = $1 LIMIT 1`,
        [userId]
      ),
      pool.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM "business" WHERE "userId" = $1`,
        [userId]
      ),
      pool.query<{ plan: string; status: string }>(
        `
        SELECT s."plan", s."status"
        FROM "subscription" s
        INNER JOIN "business" b ON b."id" = s."businessId"
        WHERE b."userId" = $1
          AND s."status" IN ('ACTIVE', 'TRIALING')
        `,
        [userId]
      ),
    ]);

    businessCount = Number(bizCountRes.rows[0]?.count ?? 0);

    if (isEnterpriseOwnerEmail(userRes.rows[0]?.email)) {
      highestPlan = "ENTERPRISE";
    } else {
      for (const row of subsRes.rows) {
        const normalized = normalizePlanTier(row.plan);
        if (TIER_RANK[normalized] > TIER_RANK[highestPlan]) {
          highestPlan = normalized;
        }
      }
    }
  } catch {
    // Graceful fallback if subscription table isn't ready
  }

  return {
    plan: highestPlan,
    limits: PLAN_LIMITS[highestPlan],
    businessCount,
  };
}

export async function getBusinessSubscription(businessId: number): Promise<{
  plan: PlanTier;
  status: string;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  currentPeriodEnd: string | null;
}> {
  try {
    const res = await pool.query<{
      plan: string | null;
      status: string | null;
      stripeCustomerId: string | null;
      stripeSubscriptionId: string | null;
      currentPeriodEnd: string | null;
      ownerEmail: string | null;
    }>(
      `
      SELECT
        s."plan",
        s."status",
        s."stripeCustomerId",
        s."stripeSubscriptionId",
        s."currentPeriodEnd",
        u."email" AS "ownerEmail"
      FROM "business" b
      INNER JOIN "user" u ON u."id" = b."userId"
      LEFT JOIN "subscription" s ON s."businessId" = b."id"
      WHERE b."id" = $1
      LIMIT 1
      `,
      [businessId]
    );

    const row = res.rows[0];
    if (row) {
      if (isEnterpriseOwnerEmail(row.ownerEmail)) {
        return {
          plan: "ENTERPRISE",
          status: "ACTIVE",
          stripeCustomerId: row.stripeCustomerId,
          stripeSubscriptionId: row.stripeSubscriptionId,
          currentPeriodEnd: row.currentPeriodEnd,
        };
      }

      if (row.plan && row.status) {
        const effectivePlan =
          row.status === "ACTIVE" || row.status === "TRIALING"
            ? normalizePlanTier(row.plan)
            : "FREE";
        return {
          plan: effectivePlan,
          status: row.status,
          stripeCustomerId: row.stripeCustomerId,
          stripeSubscriptionId: row.stripeSubscriptionId,
          currentPeriodEnd: row.currentPeriodEnd,
        };
      }
    }
  } catch {
    // Gracefully fall back if subscription table hasn't been migrated yet
  }

  return {
    plan: resolveDefaultPlanTier(),
    status: "ACTIVE",
    stripeCustomerId: null,
    stripeSubscriptionId: null,
    currentPeriodEnd: null,
  };
}

export async function getUserStripeCustomerId(
  userId: number
): Promise<string | null> {
  try {
    const res = await pool.query<{ stripeCustomerId: string }>(
      `
      SELECT s."stripeCustomerId"
      FROM "subscription" s
      INNER JOIN "business" b ON b."id" = s."businessId"
      WHERE b."userId" = $1
        AND s."stripeCustomerId" IS NOT NULL
        AND s."stripeCustomerId" <> ''
      ORDER BY s."updatedAt" DESC
      LIMIT 1
      `,
      [userId]
    );
    return res.rows[0]?.stripeCustomerId ?? null;
  } catch {
    return null;
  }
}

export async function getUserDailyEmailQuota(userId: number): Promise<{
  plan: PlanTier;
  limits: PlanLimits;
  dailyEmailsSent: QuotaMetric;
}> {
  const userPlan = await getUserEffectivePlan(userId);
  const now = new Date();
  const dayStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0)
  );

  const sentTodayRes = await pool.query<{ count: string }>(
    `
    SELECT COUNT(*)::text AS count
    FROM "email" e
    INNER JOIN "emailAccount" ea ON ea."id" = e."emailAccountId"
    INNER JOIN "business" b ON b."id" = ea."businessId"
    WHERE b."userId" = $1
      AND e."status" IN ('SENT', 'SENDING')
      AND COALESCE(e."sentAt", e."createdAt") >= $2
    `,
    [userId, dayStart.toISOString()]
  );

  return {
    plan: userPlan.plan,
    limits: userPlan.limits,
    dailyEmailsSent: computeQuotaMetric(
      Number(sentTodayRes.rows[0]?.count ?? 0),
      userPlan.limits.dailyEmailLimit
    ),
  };
}

export async function getBusinessUsageSummary(
  businessId: number,
  userId: number
): Promise<BusinessUsageSummary> {
  const [sub, userPlan, dailyQuota] = await Promise.all([
    getBusinessSubscription(businessId),
    getUserEffectivePlan(userId),
    getUserDailyEmailQuota(userId),
  ]);

  const effectivePlan =
    TIER_RANK[userPlan.plan] >= TIER_RANK[sub.plan] ? userPlan.plan : sub.plan;
  const limits = PLAN_LIMITS[effectivePlan];

  const now = new Date();
  const periodStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0)
  );

  const [discoveryRes, enrichRes, emailRes, productRes] = await Promise.all([
    pool.query<{ count: string }>(
      `
      SELECT COUNT(*)::text AS count
      FROM "agentRun"
      WHERE "businessId" = $1
        AND "type" = 'PROJECT_DISCOVERY'
        AND "startedAt" >= $2
      `,
      [businessId, periodStart.toISOString()]
    ),
    pool.query<{ count: string }>(
      `
      SELECT COUNT(*)::text AS count
      FROM "aIGeneration" g
      INNER JOIN "opportunity" o ON o."id" = g."opportunityId"
      WHERE o."businessId" = $1
        AND g."type" = 'LEAD_ENRICHMENT'
        AND g."createdAt" >= $2
      `,
      [businessId, periodStart.toISOString()]
    ),
    pool.query<{ count: string }>(
      `
      SELECT COUNT(*)::text AS count
      FROM "aIGeneration" g
      LEFT JOIN "opportunity" o ON o."id" = g."opportunityId"
      WHERE (o."businessId" = $1 OR (g."opportunityId" IS NULL AND g."userId" = $2))
        AND g."type" = 'OUTREACH_EMAIL'
        AND g."createdAt" >= $3
      `,
      [businessId, userId, periodStart.toISOString()]
    ),
    pool.query<{ count: string }>(
      `
      SELECT COUNT(*)::text AS count
      FROM "product"
      WHERE "businessId" = $1
      `,
      [businessId]
    ),
  ]);

  return {
    plan: effectivePlan,
    planDisplayName: limits.displayName,
    subscriptionStatus: sub.status,
    periodStart: periodStart.toISOString(),
    dailyEmailLimit: limits.dailyEmailLimit,
    maxBusinesses: limits.maxBusinesses,
    dailyEmailsSent: dailyQuota.dailyEmailsSent,
    businesses: computeQuotaMetric(userPlan.businessCount, limits.maxBusinesses),
    discoveryRuns: computeQuotaMetric(
      Number(discoveryRes.rows[0]?.count ?? 0),
      limits.monthlyDiscoveryRuns
    ),
    aiEnrichments: computeQuotaMetric(
      Number(enrichRes.rows[0]?.count ?? 0),
      limits.monthlyAiEnrichments
    ),
    aiEmails: computeQuotaMetric(
      Number(emailRes.rows[0]?.count ?? 0),
      limits.monthlyAiEmails
    ),
    products: computeQuotaMetric(
      Number(productRes.rows[0]?.count ?? 0),
      limits.maxProductsPerBusiness
    ),
  };
}
