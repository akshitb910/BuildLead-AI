import os from "node:os";
import { createNotification } from "@/src/lib/audit/log";
import { parseBusinessBlueprint } from "@/src/lib/business/blueprint";
import { pool } from "@/src/lib/db/pool";
import { runProjectDiscovery } from "@/src/lib/discovery/discover-opportunities";
import { hasFirecrawlApiKey } from "@/src/lib/firecrawl/client";
import { findAndPersistStakeholderContacts } from "@/src/lib/intelligence/find-contacts";
import {
  buildTimeBucketIdempotencyKey,
  claimNextBackgroundJob,
  completeBackgroundJob,
  enqueueBackgroundJob,
  failBackgroundJob,
  getBusinessProviderBudgetStatus,
  recordProviderUsage,
  recordWorkerHeartbeat,
  type BackgroundJobRecord,
} from "@/src/lib/jobs/queue";
import { ensureBackgroundWorkerSchema } from "@/src/lib/jobs/schema";
import { runDailyFollowUpSequence } from "@/src/lib/outreach/follow-up-sequence";
import { generateOutreachEmailDraft } from "@/src/lib/outreach/generate-email";
import { sendViaResendWithFallback } from "@/src/lib/outreach/resend-from";
import {
  isEmailDeliveryConfigured,
  sendApprovedEmailDraft,
} from "@/src/lib/outreach/send-email";

type ScheduleConfig = {
  businessId: number;
  userId: number;
  userEmail: string;
  userName: string | null;
  businessName: string;
  businessDescription: string | null;
  intervalMinutes: number;
  minNotifyScore: number;
  minContactScore: number;
  dailyBudgetUsd: number;
  monthlyBudgetUsd: number;
  notifyOnHighMatch: boolean;
  dailySummaryEnabled: boolean;
};

async function loadBusinessScheduleConfig(
  businessId: number
): Promise<ScheduleConfig | null> {
  await ensureBackgroundWorkerSchema();
  const res = await pool.query<ScheduleConfig>(
    `
    SELECT
      b."id" AS "businessId",
      b."userId",
      u."email" AS "userEmail",
      u."name" AS "userName",
      b."name" AS "businessName",
      b."description" AS "businessDescription",
      COALESCE(ds."intervalMinutes", 30) AS "intervalMinutes",
      COALESCE(ds."minNotifyScore", 70) AS "minNotifyScore",
      COALESCE(ds."minContactScore", 50) AS "minContactScore",
      COALESCE(ds."dailyBudgetUsd", 2.0)::float AS "dailyBudgetUsd",
      COALESCE(ds."monthlyBudgetUsd", 25.0)::float AS "monthlyBudgetUsd",
      COALESCE(ds."notifyOnHighMatch", true) AS "notifyOnHighMatch",
      COALESCE(ds."dailySummaryEnabled", true) AS "dailySummaryEnabled"
    FROM "business" b
    INNER JOIN "user" u ON u."id" = b."userId"
    LEFT JOIN "discoverySchedule" ds ON ds."businessId" = b."id"
    WHERE b."id" = $1
    LIMIT 1
    `,
    [businessId]
  );
  return res.rows[0] ?? null;
}

/**
 * Finds all opted-in businesses whose discovery schedule is due and enqueues
 * idempotent DISCOVERY jobs (protecting against overlapping active runs).
 */
export async function enqueueDueDiscoveryJobs(): Promise<{
  checked: number;
  enqueued: number;
  skippedBudget: number;
  skippedOverlapping: number;
}> {
  await ensureBackgroundWorkerSchema();

  const dueRes = await pool.query<{
    businessId: number;
    userId: number;
    intervalMinutes: number;
    dailyBudgetUsd: number;
    monthlyBudgetUsd: number;
  }>(
    `
    SELECT
      ds."businessId",
      b."userId",
      COALESCE(ds."intervalMinutes", 30) AS "intervalMinutes",
      COALESCE(ds."dailyBudgetUsd", 2.0)::float AS "dailyBudgetUsd",
      COALESCE(ds."monthlyBudgetUsd", 25.0)::float AS "monthlyBudgetUsd"
    FROM "discoverySchedule" ds
    INNER JOIN "business" b ON b."id" = ds."businessId"
    WHERE ds."enabled" = true
      AND (ds."nextRunAt" IS NULL OR ds."nextRunAt" <= NOW())
    ORDER BY ds."nextRunAt" ASC NULLS FIRST
    LIMIT 25
    `
  );

  let enqueued = 0;
  let skippedBudget = 0;
  let skippedOverlapping = 0;

  for (const row of dueRes.rows) {
    // Prevent overlapping discovery runs for the same business
    const activeCheck = await pool.query<{ exists: boolean }>(
      `
      SELECT EXISTS (
        SELECT 1 FROM "backgroundJob"
        WHERE "businessId" = $1
          AND "jobType" = 'DISCOVERY'
          AND "status" IN ('PENDING', 'RUNNING')
      ) AS exists
      `,
      [row.businessId]
    );
    if (activeCheck.rows[0]?.exists) {
      skippedOverlapping += 1;
      continue;
    }

    const budget = await getBusinessProviderBudgetStatus({
      businessId: row.businessId,
      dailyBudgetUsd: row.dailyBudgetUsd,
      monthlyBudgetUsd: row.monthlyBudgetUsd,
    });
    if (budget.exceeded) {
      skippedBudget += 1;
      await pool.query(
        `UPDATE "discoverySchedule" SET "lastError" = $2, "nextRunAt" = NOW() + INTERVAL '6 hours', "updatedAt" = NOW() WHERE "businessId" = $1`,
        [row.businessId, budget.reason]
      );
      continue;
    }

    const intervalMinutes = Math.max(15, row.intervalMinutes || 30);
    const key = buildTimeBucketIdempotencyKey({
      jobType: "DISCOVERY",
      businessId: row.businessId,
      bucketMinutes: intervalMinutes,
    });

    const job = await enqueueBackgroundJob({
      businessId: row.businessId,
      userId: row.userId,
      jobType: "DISCOVERY",
      idempotencyKey: key,
      priority: 20,
      maxAttempts: 4,
    });

    const nextRun = new Date(Date.now() + intervalMinutes * 60_000);
    await pool.query(
      `
      UPDATE "discoverySchedule"
      SET "lastRunAt" = NOW(),
          "nextRunAt" = $2,
          "updatedAt" = NOW()
      WHERE "businessId" = $1
      `,
      [row.businessId, nextRun.toISOString()]
    );

    if (job.enqueued) enqueued += 1;
  }

  return {
    checked: dueRes.rows.length,
    enqueued,
    skippedBudget,
    skippedOverlapping,
  };
}

async function processDiscoveryJob(
  job: BackgroundJobRecord,
  cfg: ScheduleConfig
): Promise<Record<string, unknown>> {
  const startedAt = Date.now();
  const budget = await getBusinessProviderBudgetStatus({
    businessId: cfg.businessId,
    dailyBudgetUsd: cfg.dailyBudgetUsd,
    monthlyBudgetUsd: cfg.monthlyBudgetUsd,
  });
  if (budget.exceeded) {
    return { skipped: true, reason: budget.reason };
  }

  const runRow = await pool.query<{ id: number }>(
    `
    INSERT INTO "discoveryRun" ("businessId", "userId", "jobId", "status")
    VALUES ($1, $2, $3, 'RUNNING')
    RETURNING "id"
    `,
    [cfg.businessId, cfg.userId, job.id]
  );
  const discoveryRunId = runRow.rows[0].id;

  try {
    const bp = parseBusinessBlueprint(cfg.businessDescription);
    const result = await runProjectDiscovery({
      businessId: cfg.businessId,
      userId: cfg.userId,
      maxQueries: 3,
      worldwideMode: bp.worldwideDiscovery,
      limit: 5,
    });

    const durationMs = Date.now() - startedAt;
    const queriesCount = result.queriesUsed?.length ?? 0;

    await pool.query(
      `
      UPDATE "discoveryRun"
      SET "status" = 'COMPLETED',
          "queriesCount" = $2,
          "projectsDiscovered" = $3,
          "projectsUpdated" = $4,
          "opportunitiesMatched" = $5,
          "durationMs" = $6,
          "completedAt" = NOW()
      WHERE "id" = $1
      `,
      [
        discoveryRunId,
        queriesCount,
        result.discoveredCount,
        result.updatedCount ?? 0,
        result.discoveredCount + result.reusedCount,
        durationMs,
      ]
    );

    await recordProviderUsage({
      businessId: cfg.businessId,
      userId: cfg.userId,
      provider: hasFirecrawlApiKey() ? "FIRECRAWL" : "DUCKDUCKGO",
      operation: "project_discovery",
      units: Math.max(1, queriesCount),
      estimatedCostUsd: hasFirecrawlApiKey() ? queriesCount * 0.008 : 0.001,
      metadata: { discoveryRunId, discovered: result.discoveredCount },
    });

    await pool.query(
      `
      UPDATE "discoverySchedule"
      SET "lastSuccessAt" = NOW(),
          "lastError" = NULL,
          "updatedAt" = NOW()
      WHERE "businessId" = $1
      `,
      [cfg.businessId]
    );

    // Enqueue public contact research for high-relevance opportunities without fresh contacts.
    // STRICT SAFEGUARD: Never auto-send prospect emails from background discovery jobs.
    const contactCandidates = await pool.query<{
      opportunityId: number;
      relevanceScore: number | null;
    }>(
      `
      SELECT o."id" AS "opportunityId", o."relevanceScore"
      FROM "opportunity" o
      LEFT JOIN "contact" c ON c."id" = o."contactId"
      WHERE o."businessId" = $1
        AND o."status" IN ('DISCOVERED', 'QUALIFIED')
        AND COALESCE(o."relevanceScore", 0) >= $2
        AND (c."email" IS NULL OR c."email" = '' OR lower(c."email") = 'recipient@example.com')
        AND NOT EXISTS (
          SELECT 1 FROM "contactResearchRun" cr
          WHERE cr."opportunityId" = o."id"
            AND cr."startedAt" > NOW() - INTERVAL '24 hours'
        )
      ORDER BY o."relevanceScore" DESC NULLS LAST, o."discoveredAt" DESC
      LIMIT 4
      `,
      [cfg.businessId, cfg.minContactScore]
    );

    let contactJobsEnqueued = 0;
    for (const cand of contactCandidates.rows) {
      const enq = await enqueueBackgroundJob({
        businessId: cfg.businessId,
        userId: cfg.userId,
        jobType: "CONTACT_RESEARCH",
        idempotencyKey: buildTimeBucketIdempotencyKey({
          jobType: "CONTACT_RESEARCH",
          businessId: cfg.businessId,
          entityId: cand.opportunityId,
          bucketMinutes: 24 * 60,
        }),
        payload: { opportunityId: cand.opportunityId },
        priority: 30,
        maxAttempts: 3,
      });
      if (enq.enqueued) contactJobsEnqueued += 1;
    }

    if (
      cfg.notifyOnHighMatch &&
      (result.discoveredCount > 0 || (result.updatedCount ?? 0) > 0)
    ) {
      await enqueueBackgroundJob({
        businessId: cfg.businessId,
        userId: cfg.userId,
        jobType: "OWNER_NOTIFY",
        idempotencyKey: buildTimeBucketIdempotencyKey({
          jobType: "OWNER_NOTIFY",
          businessId: cfg.businessId,
          entityId: discoveryRunId,
          bucketMinutes: 60,
        }),
        payload: {
          projectsDiscovered: result.discoveredCount,
          projectsUpdated: result.updatedCount ?? 0,
          contactJobsEnqueued,
        },
        priority: 5,
        maxAttempts: 2,
      });
    }

    return {
      discoveryRunId,
      projectsDiscovered: result.discoveredCount,
      projectsUpdated: result.updatedCount ?? 0,
      contactJobsEnqueued,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Discovery run failed";
    await pool.query(
      `
      UPDATE "discoveryRun"
      SET "status" = 'FAILED',
          "error" = $2,
          "durationMs" = $3,
          "completedAt" = NOW()
      WHERE "id" = $1
      `,
      [discoveryRunId, message.slice(0, 1000), Date.now() - startedAt]
    );
    await pool.query(
      `UPDATE "discoverySchedule" SET "lastError" = $2, "updatedAt" = NOW() WHERE "businessId" = $1`,
      [cfg.businessId, message.slice(0, 500)]
    );
    throw err;
  }
}

async function processContactResearchJob(
  job: BackgroundJobRecord,
  cfg: ScheduleConfig
): Promise<Record<string, unknown>> {
  const startedAt = Date.now();
  const opportunityId = Number(job.payload?.opportunityId);
  if (!Number.isInteger(opportunityId) || opportunityId <= 0) {
    return { skipped: true, reason: "Missing valid opportunityId" };
  }

  // Skip if a fresh public contact email is already attached
  const existing = await pool.query<{ email: string | null }>(
    `
    SELECT c."email"
    FROM "opportunity" o
    LEFT JOIN "contact" c ON c."id" = o."contactId"
    WHERE o."id" = $1 AND o."businessId" = $2
    LIMIT 1
    `,
    [opportunityId, cfg.businessId]
  );
  if (!existing.rows[0]) {
    return { skipped: true, reason: "Opportunity not found" };
  }
  const existingEmail = existing.rows[0].email?.trim().toLowerCase() ?? "";
  if (existingEmail && existingEmail.includes("@") && existingEmail !== "recipient@example.com") {
    return { skipped: true, reason: "Fresh contact already present" };
  }

  const runRow = await pool.query<{ id: number }>(
    `
    INSERT INTO "contactResearchRun" ("businessId", "opportunityId", "jobId", "status", "provider")
    VALUES ($1, $2, $3, 'RUNNING', $4)
    RETURNING "id"
    `,
    [
      cfg.businessId,
      opportunityId,
      job.id,
      hasFirecrawlApiKey() ? "firecrawl_public_web" : "public_web_fallback",
    ]
  );
  const researchRunId = runRow.rows[0].id;

  try {
    const res = await findAndPersistStakeholderContacts({
      businessId: cfg.businessId,
      opportunityId,
      userId: cfg.userId,
    });

    const contactsFound = res.contactsFound.length;
    const emailsFound = res.contactsFound.filter(
      (c) => c.email && c.email.includes("@")
    ).length;
    const mxVerifiedCount = res.contactsFound.filter(
      (c) => c.mxVerified === true
    ).length;

    await pool.query(
      `
      UPDATE "contactResearchRun"
      SET "status" = 'COMPLETED',
          "contactsFound" = $2,
          "emailsFound" = $3,
          "mxVerifiedCount" = $4,
          "durationMs" = $5,
          "completedAt" = NOW()
      WHERE "id" = $1
      `,
      [
        researchRunId,
        contactsFound,
        emailsFound,
        mxVerifiedCount,
        Date.now() - startedAt,
      ]
    );

    await recordProviderUsage({
      businessId: cfg.businessId,
      userId: cfg.userId,
      provider: hasFirecrawlApiKey() ? "FIRECRAWL" : "DUCKDUCKGO",
      operation: "contact_research",
      units: 1,
      estimatedCostUsd: hasFirecrawlApiKey() ? 0.005 : 0.001,
      metadata: { researchRunId, opportunityId, contactsFound, emailsFound },
    });

    return { researchRunId, opportunityId, contactsFound, emailsFound, mxVerifiedCount };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Contact research failed";
    await pool.query(
      `
      UPDATE "contactResearchRun"
      SET "status" = 'FAILED',
          "error" = $2,
          "durationMs" = $3,
          "completedAt" = NOW()
      WHERE "id" = $1
      `,
      [researchRunId, message.slice(0, 1000), Date.now() - startedAt]
    );
    throw err;
  }
}

async function processOwnerNotifyJob(
  job: BackgroundJobRecord,
  cfg: ScheduleConfig
): Promise<Record<string, unknown>> {
  const discovered = Number(job.payload?.projectsDiscovered ?? 0);
  const updated = Number(job.payload?.projectsUpdated ?? 0);
  const contactJobs = Number(job.payload?.contactJobsEnqueued ?? 0);

  await createNotification({
    userId: cfg.userId,
    type: "OPPORTUNITY_INTELLIGENCE",
    title: `${cfg.businessName}: ${discovered} new${updated ? ` + ${updated} updated` : ""} project opportunities`,
    message: `Background intelligence discovered ${discovered} new opportunity(s) and queued ${contactJobs} public contact research job(s). Review matches and drafts in your workspace.`,
  });

  let emailSent = false;
  if (cfg.dailySummaryEnabled && isEmailDeliveryConfigured() && discovered > 0) {
    const recentEmail = await pool.query<{ exists: boolean }>(
      `
      SELECT EXISTS (
        SELECT 1 FROM "providerUsage"
        WHERE "businessId" = $1
          AND "provider" = 'RESEND'
          AND "operation" = 'owner_intelligence_summary'
          AND "createdAt" > NOW() - INTERVAL '20 hours'
      ) AS exists
      `,
      [cfg.businessId]
    );

    if (!recentEmail.rows[0]?.exists) {
      await sendViaResendWithFallback({
        to: cfg.userEmail,
        displayName: "BuildLead AI Intelligence",
        subject: `New Project Opportunities — ${cfg.businessName} (${discovered} discovered)`,
        text: [
          `Hi ${cfg.userName || "there"},`,
          "",
          `BuildLead AI's background intelligence worker discovered ${discovered} new project opportunity(s) for ${cfg.businessName}${updated ? ` and updated ${updated} existing project(s)` : ""}.`,
          "",
          "Open your workspace to inspect source links, review product-match explanations, and approve any outreach drafts:",
          "https://buildlead.akshitb.com/dashboard",
          "",
          "(No prospect emails were sent automatically from this intelligence job.)",
          "— BuildLead AI",
        ].join("\n"),
      });
      await recordProviderUsage({
        businessId: cfg.businessId,
        userId: cfg.userId,
        provider: "RESEND",
        operation: "owner_intelligence_summary",
        units: 1,
        estimatedCostUsd: 0.001,
      });
      emailSent = true;
    }
  }

  return { notified: true, emailSent };
}

/**
 * Claims and processes up to `maxJobs` within `timeBudgetMs`, recording worker
 * heartbeats so live liveness status is always observable in the dashboard.
 */
export async function processQueuedJobsBatch(params: {
  workerId: string;
  mode: "DAEMON" | "SERVERLESS_TICK";
  maxJobs?: number;
  timeBudgetMs?: number;
  shouldStop?: () => boolean;
}): Promise<{
  processed: number;
  succeeded: number;
  failed: number;
  retrying: number;
  details: Array<{ jobId: number; jobType: string; businessId: number; outcome: string }>;
}> {
  const host = os.hostname() || "vercel-serverless";
  const maxJobs = Math.max(1, params.maxJobs ?? 5);
  const timeBudgetMs = Math.max(5_000, params.timeBudgetMs ?? 38_000);
  const startedAt = Date.now();

  let processed = 0;
  let succeeded = 0;
  let failed = 0;
  let retrying = 0;
  const details: Array<{ jobId: number; jobType: string; businessId: number; outcome: string }> = [];

  await recordWorkerHeartbeat({
    workerId: params.workerId,
    host,
    mode: params.mode,
    status: "IDLE",
    currentJobId: null,
  });

  while (processed < maxJobs && Date.now() - startedAt < timeBudgetMs) {
    if (params.shouldStop?.()) break;

    const job = await claimNextBackgroundJob({
      workerId: params.workerId,
      leaseSeconds: 120,
    });
    if (!job) break;

    processed += 1;
    const jobStart = Date.now();

    await recordWorkerHeartbeat({
      workerId: params.workerId,
      host,
      mode: params.mode,
      status: "BUSY",
      currentJobId: job.id,
    });

    try {
      const cfg = await loadBusinessScheduleConfig(job.businessId);
      if (!cfg) {
        await completeBackgroundJob({
          jobId: job.id,
          durationMs: Date.now() - jobStart,
          result: { skipped: true, reason: "Business no longer exists" },
        });
        succeeded += 1;
        details.push({
          jobId: job.id,
          jobType: job.jobType,
          businessId: job.businessId,
          outcome: "SKIPPED",
        });
        continue;
      }

      let result: Record<string, unknown> = {};
      if (job.jobType === "DISCOVERY") {
        result = await processDiscoveryJob(job, cfg);
      } else if (job.jobType === "CONTACT_RESEARCH") {
        result = await processContactResearchJob(job, cfg);
      } else if (job.jobType === "OWNER_NOTIFY" || job.jobType === "DAILY_SUMMARY") {
        result = await processOwnerNotifyJob(job, cfg);
      }

      await completeBackgroundJob({
        jobId: job.id,
        durationMs: Date.now() - jobStart,
        result,
      });
      await recordWorkerHeartbeat({
        workerId: params.workerId,
        host,
        mode: params.mode,
        status: "IDLE",
        currentJobId: null,
        incrementProcessed: 1,
      });
      succeeded += 1;
      details.push({
        jobId: job.id,
        jobType: job.jobType,
        businessId: job.businessId,
        outcome: "COMPLETED",
      });
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : "Job execution error";
      const failOutcome = await failBackgroundJob({
        jobId: job.id,
        attempts: job.attempts,
        maxAttempts: job.maxAttempts,
        durationMs: Date.now() - jobStart,
        error: errorMsg,
      });
      await recordWorkerHeartbeat({
        workerId: params.workerId,
        host,
        mode: params.mode,
        status: "IDLE",
        currentJobId: null,
        incrementFailed: 1,
        lastError: errorMsg,
      });
      if (failOutcome.retrying) {
        retrying += 1;
      } else {
        failed += 1;
      }
      details.push({
        jobId: job.id,
        jobType: job.jobType,
        businessId: job.businessId,
        outcome: failOutcome.retrying ? "RETRY_SCHEDULED" : "FAILED",
      });
    }
  }

  return { processed, succeeded, failed, retrying, details };
}

/**
 * Runs autonomous outreach & 30-day daily follow-ups ONLY for businesses whose
 * owner explicitly opted into FULL_AUTOPILOT + autoSendAuthorized.
 * 1. Recovers any stale SENDING emails (>5m old) back to DRAFT.
 * 2. Sweeps ready DRAFT emails (respecting daily quota & suppression).
 * 3. Drafts & sends emails for newly discovered opportunities with valid contacts.
 * 4. Runs the 30-day daily follow-up sequence until reply or Day 30.
 */
export async function runOptedInOutreachAndFollowUpCycle(params?: {
  timeBudgetMs?: number;
}): Promise<{
  staleRecovered: number;
  businessesChecked: number;
  draftsSweptSent: number;
  newEmailsSent: number;
  followUpsSent: number;
  errors: string[];
}> {
  const startedAt = Date.now();
  const timeBudgetMs = Math.max(5_000, params?.timeBudgetMs ?? 18_000);

  // 1. Recover any emails left stuck in SENDING after an earlier timeout
  const recoveredRes = await pool
    .query(
      `
      UPDATE "email"
      SET "status" = 'DRAFT'
      WHERE "status" = 'SENDING'
        AND "createdAt" < NOW() - INTERVAL '5 minutes'
      `
    )
    .catch(() => ({ rowCount: 0 }));
  const staleRecovered = recoveredRes.rowCount ?? 0;

  if (!isEmailDeliveryConfigured()) {
    return {
      staleRecovered,
      businessesChecked: 0,
      draftsSweptSent: 0,
      newEmailsSent: 0,
      followUpsSent: 0,
      errors: [],
    };
  }

  const bizRes = await pool.query<{
    businessId: number;
    userId: number;
    userEmail: string;
    userName: string | null;
    businessName: string;
    description: string | null;
    scheduleEnabled: boolean | null;
  }>(
    `
    SELECT
      b."id" AS "businessId",
      b."userId",
      u."email" AS "userEmail",
      u."name" AS "userName",
      b."name" AS "businessName",
      b."description",
      ds."enabled" AS "scheduleEnabled"
    FROM "business" b
    INNER JOIN "user" u ON u."id" = b."userId"
    LEFT JOIN "discoverySchedule" ds ON ds."businessId" = b."id"
    WHERE ds."enabled" IS DISTINCT FROM false
    ORDER BY b."id" ASC
    LIMIT 20
    `
  );

  let businessesChecked = 0;
  let draftsSweptSent = 0;
  let newEmailsSent = 0;
  let followUpsSent = 0;
  const errors: string[] = [];

  for (const biz of bizRes.rows) {
    if (Date.now() - startedAt >= timeBudgetMs) break;

    const bp = parseBusinessBlueprint(biz.description);
    // Strict safeguard: ONLY auto-send when owner explicitly opted into FULL_AUTOPILOT + autoSendAuthorized
    if (
      !bp.autopilotEnabled ||
      bp.autopilotMode !== "FULL_AUTOPILOT" ||
      bp.autoSendAuthorized !== true
    ) {
      continue;
    }

    businessesChecked += 1;

    // A. Sweep ready DRAFT emails (up to 6 per tick per business)
    try {
      const draftsRes = await pool.query<{ id: number }>(
        `
        SELECT e."id"
        FROM "email" e
        INNER JOIN "emailAccount" ea ON ea."id" = e."emailAccountId"
        WHERE ea."businessId" = $1
          AND e."status" = 'DRAFT'
          AND e."toEmail" IS NOT NULL
          AND e."toEmail" LIKE '%@%.%'
          AND lower(e."toEmail") <> 'recipient@example.com'
        ORDER BY e."createdAt" ASC
        LIMIT 6
        `,
        [biz.businessId]
      );

      for (const draft of draftsRes.rows) {
        if (Date.now() - startedAt >= timeBudgetMs) break;
        try {
          await sendApprovedEmailDraft({
            businessId: biz.businessId,
            userId: biz.userId,
            emailId: draft.id,
            confirmed: true,
          });
          draftsSweptSent += 1;
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Draft send failed";
          if (msg.toLowerCase().includes("daily email limit")) {
            errors.push(`biz ${biz.businessId}: daily email quota reached`);
            break;
          }
          if (errors.length < 5) {
            errors.push(`biz ${biz.businessId} draft #${draft.id}: ${msg}`);
          }
        }
      }
    } catch (err) {
      errors.push(
        `biz ${biz.businessId} draft sweep: ${err instanceof Error ? err.message : "error"}`
      );
    }

    // B. Draft & send for newly discovered opportunities with valid contact email and no emails yet
    if (Date.now() - startedAt < timeBudgetMs) {
      try {
        const newOppRes = await pool.query<{
          opportunityId: number;
          contactEmail: string;
        }>(
          `
          SELECT o."id" AS "opportunityId", c."email" AS "contactEmail"
          FROM "opportunity" o
          INNER JOIN "contact" c ON c."id" = o."contactId"
          WHERE o."businessId" = $1
            AND o."status" IN ('DISCOVERED', 'QUALIFIED')
            AND c."email" IS NOT NULL
            AND c."email" LIKE '%@%.%'
            AND lower(c."email") <> 'recipient@example.com'
            AND NOT EXISTS (
              SELECT 1 FROM "email" e WHERE e."opportunityId" = o."id"
            )
          ORDER BY o."relevanceScore" DESC NULLS LAST, o."discoveredAt" DESC
          LIMIT 3
          `,
          [biz.businessId]
        );

        for (const opp of newOppRes.rows) {
          if (Date.now() - startedAt >= timeBudgetMs) break;
          try {
            const generated = await generateOutreachEmailDraft({
              businessId: biz.businessId,
              opportunityId: opp.opportunityId,
              userId: biz.userId,
              userEmail: biz.userEmail,
              userName: biz.userName,
            });
            await sendApprovedEmailDraft({
              businessId: biz.businessId,
              userId: biz.userId,
              emailId: generated.email.id,
              confirmed: true,
            });
            newEmailsSent += 1;
          } catch (err) {
            const msg = err instanceof Error ? err.message : "New lead email failed";
            if (msg.toLowerCase().includes("daily email limit")) break;
            if (errors.length < 5) {
              errors.push(`biz ${biz.businessId} opp #${opp.opportunityId}: ${msg}`);
            }
          }
        }
      } catch (err) {
        errors.push(
          `biz ${biz.businessId} new outreach: ${err instanceof Error ? err.message : "error"}`
        );
      }
    }

    // C. Execute 30-day daily follow-ups for previously contacted leads (stops automatically on reply or Day 30)
    if (Date.now() - startedAt < timeBudgetMs && bp.followUpEnabled) {
      try {
        const fu = await runDailyFollowUpSequence({
          businessId: biz.businessId,
          userId: biz.userId,
          userEmail: biz.userEmail,
          userName: biz.userName,
        });
        followUpsSent += fu.followUpsSent;
      } catch (err) {
        errors.push(
          `biz ${biz.businessId} follow-up: ${err instanceof Error ? err.message : "error"}`
        );
      }
    }
  }

  return {
    staleRecovered,
    businessesChecked,
    draftsSweptSent,
    newEmailsSent,
    followUpsSent,
    errors: errors.slice(0, 5),
  };
}
