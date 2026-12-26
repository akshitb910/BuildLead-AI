import { pool } from "@/src/lib/db/pool";

export type PlanTier = "FREE" | "PRO" | "ENTERPRISE";

export type PlanLimits = {
  tier: PlanTier;
  monthlyDiscoveryRuns: number;
  monthlyAiEnrichments: number;
  monthlyAiEmails: number;
  maxProductsPerBusiness: number;
};

export const PLAN_LIMITS: Record<PlanTier, PlanLimits> = {
  FREE: {
    tier: "FREE",
    monthlyDiscoveryRuns: 25,
    monthlyAiEnrichments: 50,
    monthlyAiEmails: 50,
    maxProductsPerBusiness: 25,
  },
  PRO: {
    tier: "PRO",
    monthlyDiscoveryRuns: 250,
    monthlyAiEnrichments: 500,
    monthlyAiEmails: 500,
    maxProductsPerBusiness: 200,
  },
  ENTERPRISE: {
    tier: "ENTERPRISE",
    monthlyDiscoveryRuns: 2500,
    monthlyAiEnrichments: 5000,
    monthlyAiEmails: 5000,
    maxProductsPerBusiness: 1000,
  },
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
  periodStart: string;
  discoveryRuns: QuotaMetric;
  aiEnrichments: QuotaMetric;
  aiEmails: QuotaMetric;
  products: QuotaMetric;
};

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

export function resolvePlanTier(): PlanTier {
  const envTier = (process.env.BUILDLEAD_PLAN_TIER || "FREE").toUpperCase();
  if (envTier === "PRO" || envTier === "ENTERPRISE") {
    return envTier;
  }
  return "FREE";
}

export async function getBusinessUsageSummary(
  businessId: number,
  userId: number
): Promise<BusinessUsageSummary> {
  const plan = resolvePlanTier();
  const limits = PLAN_LIMITS[plan];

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
    plan,
    periodStart: periodStart.toISOString(),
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
