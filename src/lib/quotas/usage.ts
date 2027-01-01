import {
  ensureRazorpayBillingColumns,
  isRazorpayConfigured,
} from "@/src/lib/billing/razorpay";
import { isStripeConfigured } from "@/src/lib/billing/stripe";
import { pool } from "@/src/lib/db/pool";

export type PlanTier = "FREE" | "PRO" | "ENTERPRISE";

export const TRIAL_DURATION_DAYS = 3;

export type TrialAccessStatus = {
  accessAllowed: boolean;
  status:
    | "ACTIVE"
    | "TRIALING"
    | "TRIAL_EXPIRED"
    | "PAST_DUE"
    | "CANCELED"
    | "FREE_BETA";
  isTrialing: boolean;
  trialExpired: boolean;
  trialEndsAt: string | null;
  trialDaysRemaining: number;
  trialHoursRemaining: number;
  blockReason: string | null;
};

export function isAnyBillingConfigured(): boolean {
  return isRazorpayConfigured() || isStripeConfigured();
}

export function computeTrialAccessStatus(params: {
  userCreatedAt: string | Date | null | undefined;
  subscriptionStatus: string | null | undefined;
  hasExternalSubscription: boolean;
  isOwner: boolean;
  billingConfigured: boolean;
  now?: Date;
}): TrialAccessStatus {
  if (params.isOwner) {
    return {
      accessAllowed: true,
      status: "ACTIVE",
      isTrialing: false,
      trialExpired: false,
      trialEndsAt: null,
      trialDaysRemaining: 0,
      trialHoursRemaining: 0,
      blockReason: null,
    };
  }

  const normalizedSubStatus = (params.subscriptionStatus || "")
    .trim()
    .toUpperCase();

  if (
    params.hasExternalSubscription &&
    (normalizedSubStatus === "ACTIVE" || normalizedSubStatus === "TRIALING")
  ) {
    return {
      accessAllowed: true,
      status: normalizedSubStatus === "TRIALING" ? "TRIALING" : "ACTIVE",
      isTrialing: normalizedSubStatus === "TRIALING",
      trialExpired: false,
      trialEndsAt: null,
      trialDaysRemaining: 0,
      trialHoursRemaining: 0,
      blockReason: null,
    };
  }

  if (
    params.billingConfigured &&
    params.hasExternalSubscription &&
    (normalizedSubStatus === "PAST_DUE" || normalizedSubStatus === "CANCELED")
  ) {
    return {
      accessAllowed: false,
      status: normalizedSubStatus === "PAST_DUE" ? "PAST_DUE" : "CANCELED",
      isTrialing: false,
      trialExpired: true,
      trialEndsAt: null,
      trialDaysRemaining: 0,
      trialHoursRemaining: 0,
      blockReason:
        normalizedSubStatus === "PAST_DUE"
          ? "Your subscription payment is past due. Update your subscription on Plans & Billing to continue."
          : "Your subscription is canceled. Subscribe to Starter ($29.99/mo), Growth Pro ($49.99/mo), or Multi-Business Scale ($79.99/mo) on Plans & Billing to continue.",
    };
  }

  const nowMs = (params.now ?? new Date()).getTime();
  const createdMs = params.userCreatedAt
    ? new Date(params.userCreatedAt).getTime()
    : nowMs;
  const safeCreatedMs = Number.isFinite(createdMs) ? createdMs : nowMs;
  const trialEndMs = safeCreatedMs + TRIAL_DURATION_DAYS * 24 * 60 * 60 * 1000;
  const remainingMs = trialEndMs - nowMs;

  if (remainingMs > 0) {
    return {
      accessAllowed: true,
      status: "TRIALING",
      isTrialing: true,
      trialExpired: false,
      trialEndsAt: new Date(trialEndMs).toISOString(),
      trialDaysRemaining: Math.max(1, Math.ceil(remainingMs / (24 * 60 * 60 * 1000))),
      trialHoursRemaining: Math.max(1, Math.ceil(remainingMs / (60 * 60 * 1000))),
      blockReason: null,
    };
  }

  if (!params.billingConfigured) {
    return {
      accessAllowed: true,
      status: "FREE_BETA",
      isTrialing: false,
      trialExpired: false,
      trialEndsAt: new Date(trialEndMs).toISOString(),
      trialDaysRemaining: 0,
      trialHoursRemaining: 0,
      blockReason: null,
    };
  }

  return {
    accessAllowed: false,
    status: "TRIAL_EXPIRED",
    isTrialing: false,
    trialExpired: true,
    trialEndsAt: new Date(trialEndMs).toISOString(),
    trialDaysRemaining: 0,
    trialHoursRemaining: 0,
    blockReason:
      "Your 3-day free preview has ended. Choose Starter ($29.99/mo), Growth Pro ($49.99/mo), or Multi-Business Scale ($79.99/mo) on Plans & Billing to continue.",
  };
}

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
  accessAllowed: boolean;
  isTrialing: boolean;
  trialExpired: boolean;
  trialEndsAt: string | null;
  trialDaysRemaining: number;
  blockReason: string | null;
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
  trialAccess: TrialAccessStatus;
}> {
  let highestPlan: PlanTier = resolveDefaultPlanTier();
  let businessCount = 0;
  let trialAccess = computeTrialAccessStatus({
    userCreatedAt: new Date(),
    subscriptionStatus: null,
    hasExternalSubscription: false,
    isOwner: false,
    billingConfigured: isAnyBillingConfigured(),
  });

  try {
    await ensureRazorpayBillingColumns();
    const [userRes, bizCountRes, subsRes] = await Promise.all([
      pool.query<{ email: string; createdAt: string | null }>(
        `SELECT "email", "createdAt" FROM "user" WHERE "id" = $1 LIMIT 1`,
        [userId]
      ),
      pool.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM "business" WHERE "userId" = $1`,
        [userId]
      ),
      pool.query<{
        plan: string;
        status: string;
        stripeSubscriptionId: string | null;
        razorpaySubscriptionId: string | null;
      }>(
        `
        SELECT s."plan", s."status", s."stripeSubscriptionId", s."razorpaySubscriptionId"
        FROM "subscription" s
        INNER JOIN "business" b ON b."id" = s."businessId"
        WHERE b."userId" = $1
        `,
        [userId]
      ),
    ]);

    businessCount = Number(bizCountRes.rows[0]?.count ?? 0);
    const owner = isEnterpriseOwnerEmail(userRes.rows[0]?.email);

    let hasActiveExternal = false;
    let latestExternalStatus: string | null = null;
    let anyExternal = false;

    if (owner) {
      highestPlan = "ENTERPRISE";
    } else {
      for (const row of subsRes.rows) {
        const isExternal = Boolean(
          row.razorpaySubscriptionId || row.stripeSubscriptionId
        );
        if (isExternal) {
          anyExternal = true;
          latestExternalStatus = row.status;
        }
        if (row.status === "ACTIVE" || row.status === "TRIALING") {
          if (isExternal) hasActiveExternal = true;
          const normalized = normalizePlanTier(row.plan);
          if (TIER_RANK[normalized] > TIER_RANK[highestPlan]) {
            highestPlan = normalized;
          }
        }
      }
    }

    trialAccess = computeTrialAccessStatus({
      userCreatedAt: userRes.rows[0]?.createdAt ?? null,
      subscriptionStatus: hasActiveExternal ? "ACTIVE" : latestExternalStatus,
      hasExternalSubscription: anyExternal,
      isOwner: owner,
      billingConfigured: isAnyBillingConfigured(),
    });
  } catch {
    // Graceful fallback if subscription table isn't ready
  }

  return {
    plan: highestPlan,
    limits: PLAN_LIMITS[highestPlan],
    businessCount,
    trialAccess,
  };
}

export async function getBusinessSubscription(businessId: number): Promise<{
  plan: PlanTier;
  status: string;
  billingProvider: string | null;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  razorpaySubscriptionId: string | null;
  razorpayCustomerId: string | null;
  currentPeriodEnd: string | null;
  accessAllowed: boolean;
  isTrialing: boolean;
  trialExpired: boolean;
  trialEndsAt: string | null;
  trialDaysRemaining: number;
  blockReason: string | null;
}> {
  try {
    await ensureRazorpayBillingColumns();
    const res = await pool.query<{
      plan: string | null;
      status: string | null;
      billingProvider: string | null;
      stripeCustomerId: string | null;
      stripeSubscriptionId: string | null;
      razorpaySubscriptionId: string | null;
      razorpayCustomerId: string | null;
      currentPeriodEnd: string | null;
      ownerEmail: string | null;
      userCreatedAt: string | null;
    }>(
      `
      SELECT
        s."plan",
        s."status",
        s."billingProvider",
        s."stripeCustomerId",
        s."stripeSubscriptionId",
        s."razorpaySubscriptionId",
        s."razorpayCustomerId",
        s."currentPeriodEnd",
        u."email" AS "ownerEmail",
        u."createdAt" AS "userCreatedAt"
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
      const owner = isEnterpriseOwnerEmail(row.ownerEmail);
      const hasExternal = Boolean(
        row.razorpaySubscriptionId || row.stripeSubscriptionId
      );
      const trial = computeTrialAccessStatus({
        userCreatedAt: row.userCreatedAt,
        subscriptionStatus: row.status,
        hasExternalSubscription: hasExternal,
        isOwner: owner,
        billingConfigured: isAnyBillingConfigured(),
      });

      if (owner) {
        return {
          plan: "ENTERPRISE",
          status: "ACTIVE",
          billingProvider: row.billingProvider,
          stripeCustomerId: row.stripeCustomerId,
          stripeSubscriptionId: row.stripeSubscriptionId,
          razorpaySubscriptionId: row.razorpaySubscriptionId,
          razorpayCustomerId: row.razorpayCustomerId,
          currentPeriodEnd: row.currentPeriodEnd,
          accessAllowed: true,
          isTrialing: false,
          trialExpired: false,
          trialEndsAt: null,
          trialDaysRemaining: 0,
          blockReason: null,
        };
      }

      const effectivePlan =
        row.plan && (row.status === "ACTIVE" || row.status === "TRIALING")
          ? normalizePlanTier(row.plan)
          : resolveDefaultPlanTier();

      return {
        plan: effectivePlan,
        status: trial.status,
        billingProvider: row.billingProvider,
        stripeCustomerId: row.stripeCustomerId,
        stripeSubscriptionId: row.stripeSubscriptionId,
        razorpaySubscriptionId: row.razorpaySubscriptionId,
        razorpayCustomerId: row.razorpayCustomerId,
        currentPeriodEnd: row.currentPeriodEnd,
        accessAllowed: trial.accessAllowed,
        isTrialing: trial.isTrialing,
        trialExpired: trial.trialExpired,
        trialEndsAt: trial.trialEndsAt,
        trialDaysRemaining: trial.trialDaysRemaining,
        blockReason: trial.blockReason,
      };
    }
  } catch {
    // Gracefully fall back if subscription table hasn't been migrated yet
  }

  return {
    plan: resolveDefaultPlanTier(),
    status: "TRIALING",
    billingProvider: null,
    stripeCustomerId: null,
    stripeSubscriptionId: null,
    razorpaySubscriptionId: null,
    razorpayCustomerId: null,
    currentPeriodEnd: null,
    accessAllowed: true,
    isTrialing: true,
    trialExpired: false,
    trialEndsAt: null,
    trialDaysRemaining: TRIAL_DURATION_DAYS,
    blockReason: null,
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
  accessAllowed: boolean;
  isTrialing: boolean;
  trialExpired: boolean;
  trialDaysRemaining: number;
  blockReason: string | null;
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
    accessAllowed: userPlan.trialAccess.accessAllowed,
    isTrialing: userPlan.trialAccess.isTrialing,
    trialExpired: userPlan.trialAccess.trialExpired,
    trialDaysRemaining: userPlan.trialAccess.trialDaysRemaining,
    blockReason: userPlan.trialAccess.blockReason,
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
  const accessAllowed = sub.accessAllowed || userPlan.trialAccess.accessAllowed;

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
    accessAllowed,
    isTrialing: sub.isTrialing,
    trialExpired: !accessAllowed && sub.trialExpired,
    trialEndsAt: sub.trialEndsAt,
    trialDaysRemaining: sub.trialDaysRemaining,
    blockReason: accessAllowed ? null : sub.blockReason,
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
