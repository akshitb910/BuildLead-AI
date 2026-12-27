import {
  completeAgentRun,
  createNotification,
  recordAuditLog,
  startAgentRun,
} from "@/src/lib/audit/log";
import { parseBusinessBlueprint } from "@/src/lib/business/blueprint";
import { pool } from "@/src/lib/db/pool";
import { runProjectDiscovery } from "@/src/lib/discovery/discover-opportunities";
import { enrichOpportunityIntelligence } from "@/src/lib/intelligence/enrich-opportunity";
import {
  findAndPersistStakeholderContacts,
  type DiscoveredBusinessContact,
} from "@/src/lib/intelligence/find-contacts";
import { generateOutreachEmailDraft } from "@/src/lib/outreach/generate-email";
import { runDailyFollowUpSequence } from "@/src/lib/outreach/follow-up-sequence";
import {
  isEmailDeliveryConfigured,
  sendApprovedEmailDraft,
} from "@/src/lib/outreach/send-email";
import { getBusinessUsageSummary } from "@/src/lib/quotas/usage";

export type AutopilotLeadAction = {
  opportunityId: number;
  projectName: string;
  relevanceScore: number | null;
  enriched: boolean;
  contactEmail: string | null;
  emailId: number | null;
  emailStatus: "SENT" | "DRAFT" | "SKIPPED";
  note: string;
};

export type AutopilotRunSummary = {
  runId: number;
  businessId: number;
  businessName: string;
  trigger: "MANUAL" | "CRON";
  projectsDiscovered: number;
  projectsFiltered: number;
  leadsProcessed: number;
  leadsEnriched: number;
  contactsFound: number;
  emailsDrafted: number;
  emailsSent: number;
  followUpsDrafted: number;
  followUpsSent: number;
  deliveryConfigured: boolean;
  autopilotMode: "FULL_AUTOPILOT" | "DRAFT_AND_NOTIFY";
  autoSendAuthorized: boolean;
  actions: AutopilotLeadAction[];
};

function isValidDeliverableEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const trimmed = email.trim().toLowerCase();
  if (!trimmed || trimmed === "recipient@example.com") return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

/** Upper bound of leads handled in one serverless cycle (cron chains more cycles). */
const MAX_LEADS_PER_CYCLE = 12;
/** Stop starting new leads after 42s so the function finishes safely within Vercel's 60s maxDuration. */
const CYCLE_TIME_BUDGET_MS = 42_000;

/**
 * Apollo-style recipient choice: a verified personal address of the responsible
 * person beats a department inbox; ties break on confidence score.
 */
export function pickBestRecipient(
  contacts: Array<
    Pick<
      DiscoveredBusinessContact,
      "email" | "emailType" | "confidenceScore" | "mxVerified"
    >
  >
): string | null {
  const ranked = contacts
    .filter((c) => isValidDeliverableEmail(c.email) && c.mxVerified !== false)
    .map((c) => ({
      email: c.email!.trim().toLowerCase(),
      rank:
        (c.emailType === "VERIFIED_DIRECT"
          ? 1000
          : c.emailType === "VERIFIED_DEPARTMENT"
            ? 500
            : 0) +
        (c.mxVerified === true ? 100 : 0) +
        (c.confidenceScore ?? 50),
    }))
    .sort((a, b) => b.rank - a.rank);
  return ranked[0]?.email ?? null;
}

/**
 * Autonomous Set-and-Forget AI Pipeline:
 * 1. High-yield Firecrawl + Gemini project discovery tailored to BusinessBlueprint & TargetRules
 * 2. Gemini Lead Intelligence enrichment (budget, timeline, stakeholders, sales angle)
 * 3. Responsible decision-maker & published business email discovery via Firecrawl
 * 4. Blueprint-customized AI email writing tailored to the owner's exact demands & benchmarks
 * 5. Automatic delivery when FULL_AUTOPILOT + owner autoSendAuthorized + Resend configured
 */
export async function runAutopilotForBusiness(params: {
  businessId: number;
  userId: number;
  userEmail: string;
  userName: string | null;
  trigger?: "MANUAL" | "CRON";
}): Promise<AutopilotRunSummary> {
  const trigger = params.trigger ?? "MANUAL";

  const bizRes = await pool.query<{
    id: number;
    name: string;
    description: string | null;
  }>(
    `SELECT "id", "name", "description" FROM "business" WHERE "id" = $1 AND "userId" = $2 LIMIT 1`,
    [params.businessId, params.userId]
  );

  const business = bizRes.rows[0];
  if (!business) {
    throw new Error("Business not found");
  }

  const blueprint = parseBusinessBlueprint(business.description);
  const deliveryConfigured = isEmailDeliveryConfigured();

  const runId = await startAgentRun({
    userId: params.userId,
    businessId: business.id,
    type: "AUTOPILOT_CYCLE",
    metadata: {
      trigger,
      autopilotMode: blueprint.autopilotMode,
      autoSendAuthorized: blueprint.autoSendAuthorized,
      minAutopilotScore: blueprint.minAutopilotScore,
      maxProjectsPerRun: blueprint.maxProjectsPerRun,
      maxEmailsPerRun: blueprint.maxEmailsPerRun,
    },
  });

  try {
    // A CRON run within 12h of the previous run is a same-day continuation
    // (chained to keep sending toward the daily cap) — skip re-discovery.
    const lastRunRes = await pool.query<{ recent: boolean }>(
      `SELECT ("lastRunAt" IS NOT NULL AND "lastRunAt" > NOW() - INTERVAL '12 hours') AS "recent"
       FROM "discoverySchedule" WHERE "businessId" = $1 LIMIT 1`,
      [business.id]
    );
    const isContinuation = trigger === "CRON" && Boolean(lastRunRes.rows[0]?.recent);

    // 1. High-yield multi-query Firecrawl discovery (up to 5 diverse queries)
    let projectsDiscovered = 0;
    let projectsFiltered = 0;
    if (!isContinuation) try {
      const discoveryResult = await runProjectDiscovery({
        businessId: business.id,
        userId: params.userId,
        maxQueries: 5,
        limit: Math.min(6, Math.max(3, Math.ceil(blueprint.maxProjectsPerRun / 3))),
      });
      projectsDiscovered =
        discoveryResult.discoveredCount + discoveryResult.reusedCount;
      projectsFiltered = discoveryResult.filteredOutCount;
    } catch (err) {
      // Continue processing existing un-emailed opportunities even if discovery quota hit or transient error
      console.warn("Autopilot discovery step warning:", err);
    }

    // 2. Select highest-scoring opportunities that have NOT been emailed yet,
    //    plus unsent drafts that can now progress (recipient found / cap freed up).
    const usage = await getBusinessUsageSummary(business.id, params.userId);
    let dailySendRemaining = usage.dailyEmailsSent.remaining;
    const fullAutoSend =
      blueprint.autopilotMode === "FULL_AUTOPILOT" &&
      blueprint.autoSendAuthorized &&
      deliveryConfigured;
    const maxToProcess = Math.min(
      blueprint.maxEmailsPerRun,
      Math.max(1, usage.aiEmails.remaining),
      MAX_LEADS_PER_CYCLE
    );

    const candidatesRes = await pool.query<{
      opportunityId: number;
      projectName: string;
      relevanceScore: number | null;
      contactEmail: string | null;
      extractedMetadata: Record<string, unknown> | null;
      pendingDraftId: number | null;
      pendingDraftTo: string | null;
    }>(
      `
      WITH base AS (
        SELECT
          o."id" AS "opportunityId",
          p."name" AS "projectName",
          o."relevanceScore",
          o."discoveredAt",
          c."email" AS "contactEmail",
          p."extractedMetadata",
          d."id" AS "pendingDraftId",
          d."toEmail" AS "pendingDraftTo",
          (
            d."toEmail" ~* '^[^[:space:]@]+@[^[:space:]@]+\\.[^[:space:]@]+$'
            AND lower(d."toEmail") <> 'recipient@example.com'
          ) AS "draftHasRecipient",
          (
            SELECT MAX(a."createdAt") FROM "auditLog" a
            WHERE a."entityType" = 'Opportunity'
              AND a."entityId" = o."id"
              AND a."action" IN ('STAKEHOLDER_CONTACTS_NOT_FOUND', 'STAKEHOLDER_CONTACTS_DISCOVERED')
          ) AS "lastLookupAt"
        FROM "opportunity" o
        INNER JOIN "project" p ON p."id" = o."projectId"
        LEFT JOIN "contact" c ON c."id" = o."contactId"
        LEFT JOIN LATERAL (
          SELECT e."id", e."toEmail"
          FROM "email" e
          WHERE e."opportunityId" = o."id" AND e."status" = 'DRAFT'
          ORDER BY e."createdAt" DESC
          LIMIT 1
        ) d ON true
        WHERE o."businessId" = $1
          AND o."status" IN ('DISCOVERED', 'QUALIFIED')
          AND COALESCE(o."relevanceScore", 0) >= $2
          AND NOT EXISTS (
            SELECT 1 FROM "email" e
            WHERE e."opportunityId" = o."id" AND e."status" IN ('SENT', 'SENDING')
          )
      )
      SELECT "opportunityId", "projectName", "relevanceScore", "contactEmail",
             "extractedMetadata", "pendingDraftId", "pendingDraftTo"
      FROM base
      WHERE "pendingDraftId" IS NULL
         OR ($4::boolean AND "draftHasRecipient")
         OR (
           NOT COALESCE("draftHasRecipient", false)
           AND ("lastLookupAt" IS NULL OR "lastLookupAt" < NOW() - INTERVAL '3 days')
         )
      ORDER BY
        ("pendingDraftId" IS NOT NULL AND COALESCE("draftHasRecipient", false)) DESC,
        "relevanceScore" DESC NULLS LAST,
        "discoveredAt" DESC
      LIMIT $3
      `,
      [business.id, blueprint.minAutopilotScore, maxToProcess, fullAutoSend]
    );

    let leadsEnriched = 0;
    let contactsFound = 0;
    let emailsDrafted = 0;
    let emailsSent = 0;
    const actions: AutopilotLeadAction[] = [];

    const cycleStartedAt = Date.now();
    let moreCandidatesRemain = candidatesRes.rows.length >= maxToProcess;

    for (const candidate of candidatesRes.rows) {
      if (Date.now() - cycleStartedAt > CYCLE_TIME_BUDGET_MS) {
        moreCandidatesRemain = true;
        break;
      }

      let enriched = false;
      const draftHasRecipient = isValidDeliverableEmail(candidate.pendingDraftTo);
      let recipientEmail = draftHasRecipient
        ? candidate.pendingDraftTo
        : candidate.contactEmail;
      let emailId: number | null = candidate.pendingDraftId;
      let emailStatus: "SENT" | "DRAFT" | "SKIPPED" = candidate.pendingDraftId
        ? "DRAFT"
        : "SKIPPED";
      const notes: string[] = [];

      // 3a. AI Lead Intelligence enrichment if not enriched with AI yet
      const alreadyEnriched = Boolean(candidate.extractedMetadata?.enrichedAt);
      if (!alreadyEnriched && !candidate.pendingDraftId) {
        try {
          await enrichOpportunityIntelligence({
            businessId: business.id,
            opportunityId: candidate.opportunityId,
            userId: params.userId,
          });
          enriched = true;
          leadsEnriched += 1;
        } catch (err) {
          notes.push(
            `Enrich skipped: ${err instanceof Error ? err.message : "error"}`
          );
        }
      }

      // 3b. Automated Responsible Person & Email Discovery (no manual entry needed)
      if (!isValidDeliverableEmail(recipientEmail)) {
        try {
          const contactRes = await findAndPersistStakeholderContacts({
            businessId: business.id,
            opportunityId: candidate.opportunityId,
            userId: params.userId,
          });
          const bestEmail = pickBestRecipient(contactRes.contactsFound);
          if (bestEmail) {
            recipientEmail = bestEmail;
            contactsFound += 1;
            notes.push(`Found decision-maker email ${bestEmail}`);
          } else {
            notes.push("No verified public email found yet (will retry in 3 days)");
          }
        } catch (err) {
          notes.push(
            `Contact lookup skipped: ${err instanceof Error ? err.message : "error"}`
          );
        }
      }

      // Pending draft that was waiting for a recipient: attach the newly found email
      if (
        candidate.pendingDraftId &&
        !draftHasRecipient &&
        isValidDeliverableEmail(recipientEmail)
      ) {
        await pool.query(
          `UPDATE "email" SET "toEmail" = $1 WHERE "id" = $2 AND "status" = 'DRAFT'`,
          [recipientEmail!.trim().toLowerCase(), candidate.pendingDraftId]
        );
      }

      // 3c. Customized AI Outreach Email Generation using full BusinessBlueprint
      try {
        let draftId = candidate.pendingDraftId;
        let draftTo = isValidDeliverableEmail(recipientEmail)
          ? recipientEmail!.trim().toLowerCase()
          : null;

        if (!draftId) {
          const draftResult = await generateOutreachEmailDraft({
            businessId: business.id,
            opportunityId: candidate.opportunityId,
            userId: params.userId,
            userEmail: params.userEmail,
            userName: blueprint.senderName || params.userName,
            toEmail: draftTo ?? undefined,
            tone: blueprint.brandVoice,
            customNotes: blueprint.customOutreachDemands || undefined,
          });
          draftId = draftResult.email.id;
          draftTo = isValidDeliverableEmail(draftResult.email.toEmail)
            ? draftResult.email.toEmail
            : null;
          emailsDrafted += 1;
        }

        emailId = draftId;
        emailStatus = "DRAFT";

        // 3d. Auto-Send if Full Autopilot + Owner explicitly authorized + verified email + Resend configured + within daily cap
        const canAutoSend = fullAutoSend && dailySendRemaining > 0 && Boolean(draftTo);

        if (canAutoSend) {
          try {
            await sendApprovedEmailDraft({
              businessId: business.id,
              emailId: draftId,
              userId: params.userId,
              confirmed: true,
            });
            emailStatus = "SENT";
            emailsSent += 1;
            dailySendRemaining = Math.max(0, dailySendRemaining - 1);
            notes.push(`Auto-sent to ${draftTo}`);
          } catch (sendErr) {
            notes.push(
              `Saved as draft (send skipped: ${
                sendErr instanceof Error ? sendErr.message : "error"
              })`
            );
          }
        } else if (!draftTo) {
          notes.push("Saved custom draft (awaiting recipient email)");
        } else if (!deliveryConfigured) {
          notes.push("Saved custom draft (add RESEND_API_KEY + EMAIL_FROM to auto-send)");
        } else if (!blueprint.autoSendAuthorized || blueprint.autopilotMode !== "FULL_AUTOPILOT") {
          notes.push("Saved custom draft for review");
        } else if (dailySendRemaining <= 0) {
          notes.push(
            `Saved as draft (daily send cap of ${usage.dailyEmailsSent.limit}/day reached — sends automatically tomorrow)`
          );
        }
      } catch (emailErr) {
        notes.push(
          `Email draft skipped: ${
            emailErr instanceof Error ? emailErr.message : "error"
          }`
        );
      }

      actions.push({
        opportunityId: candidate.opportunityId,
        projectName: candidate.projectName,
        relevanceScore: candidate.relevanceScore,
        enriched,
        contactEmail: isValidDeliverableEmail(recipientEmail)
          ? recipientEmail
          : null,
        emailId,
        emailStatus,
        note: notes.join(" · ") || "Processed",
      });
    }

    // 4. Execute 30-Day Daily Follow-Up Sequence for previously contacted leads who haven't replied yet
    let followUpsDrafted = 0;
    let followUpsSent = 0;
    if (blueprint.followUpEnabled && !isContinuation) {
      try {
        const fuRes = await runDailyFollowUpSequence({
          businessId: business.id,
          userId: params.userId,
          userEmail: params.userEmail,
          userName: params.userName,
        });
        followUpsDrafted = fuRes.followUpsGenerated;
        followUpsSent = fuRes.followUpsSent;
      } catch (fuErr) {
        console.warn("Autopilot daily follow-up warning:", fuErr);
      }
    }

    // Update schedule lastRunAt/nextRunAt.
    // A 2h margin keeps the business due at the next daily cron tick (a run that
    // finishes at 06:03 must be due again before 06:00 tomorrow). When autopilot is
    // still making progress and daily quota + leads remain, re-queue immediately so
    // the cron chain keeps working toward the plan's daily email limit.
    const continueToday =
      trigger === "CRON" &&
      fullAutoSend &&
      emailsSent > 0 &&
      dailySendRemaining > 0 &&
      moreCandidatesRemain;
    const nextRun = new Date();
    if (!continueToday) {
      nextRun.setUTCDate(
        nextRun.getUTCDate() + (blueprint.autopilotFrequency === "DAILY" ? 1 : 7)
      );
      nextRun.setUTCHours(nextRun.getUTCHours() - 2);
    }
    await pool.query(
      `
      INSERT INTO "discoverySchedule"
        ("businessId", "enabled", "frequency", "minNotifyScore", "lastRunAt", "nextRunAt")
      VALUES ($1, $2, $3, $4, NOW(), $5)
      ON CONFLICT ("businessId")
      DO UPDATE SET
        "lastRunAt" = NOW(),
        "nextRunAt" = CASE WHEN "discoverySchedule"."enabled" THEN EXCLUDED."nextRunAt" ELSE NULL END,
        "updatedAt" = NOW()
      `,
      [
        business.id,
        blueprint.autopilotEnabled,
        blueprint.autopilotFrequency,
        blueprint.minAutopilotScore,
        nextRun.toISOString(),
      ]
    );

    const summaryPayload = {
      trigger,
      projectsDiscovered,
      projectsFiltered,
      leadsProcessed: actions.length,
      leadsEnriched,
      contactsFound,
      emailsDrafted,
      emailsSent,
      followUpsDrafted,
      followUpsSent,
      deliveryConfigured,
      autopilotMode: blueprint.autopilotMode,
      autoSendAuthorized: blueprint.autoSendAuthorized,
    };

    await completeAgentRun({
      runId,
      status: "COMPLETED",
      metadata: summaryPayload,
    });

    await recordAuditLog({
      userId: params.userId,
      businessId: business.id,
      action: "AUTOPILOT_CYCLE_COMPLETED",
      entityType: "AgentRun",
      entityId: runId,
      metadata: summaryPayload,
    });

    if (
      projectsDiscovered > 0 ||
      emailsDrafted > 0 ||
      emailsSent > 0 ||
      followUpsDrafted > 0 ||
      followUpsSent > 0
    ) {
      await createNotification({
        userId: params.userId,
        type: "AUTOPILOT_REPORT",
        title: `AI Autopilot: ${projectsDiscovered} leads, ${emailsSent + followUpsSent} sent, ${emailsDrafted + followUpsDrafted} drafted`,
        message: `${business.name} cycle #${runId}: ${emailsSent} initial + ${followUpsSent} follow-ups sent, ${emailsDrafted + followUpsDrafted} drafts prepared, ${contactsFound} emails found.`,
      });
    }

    return {
      runId,
      businessId: business.id,
      businessName: business.name,
      trigger,
      projectsDiscovered,
      projectsFiltered,
      leadsProcessed: actions.length,
      leadsEnriched,
      contactsFound,
      emailsDrafted,
      emailsSent,
      followUpsDrafted,
      followUpsSent,
      deliveryConfigured,
      autopilotMode: blueprint.autopilotMode,
      autoSendAuthorized: blueprint.autoSendAuthorized,
      actions,
    };
  } catch (error) {
    await completeAgentRun({
      runId,
      status: "FAILED",
      error: error instanceof Error ? error.message : "Autopilot cycle failed",
    });
    throw error;
  }
}
