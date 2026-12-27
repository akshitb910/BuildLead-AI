import {
  completeAgentRun,
  createNotification,
  recordAuditLog,
  startAgentRun,
} from "@/src/lib/audit/log";
import { getUserContactProfile } from "@/src/lib/auth/verify-contact";
import {
  getAutopilotIntervalHours,
  parseBusinessBlueprint,
} from "@/src/lib/business/blueprint";
import { pool } from "@/src/lib/db/pool";
import { runProjectDiscovery } from "@/src/lib/discovery/discover-opportunities";
import { enrichOpportunityIntelligence } from "@/src/lib/intelligence/enrich-opportunity";
import {
  findAndPersistStakeholderContacts,
  type DiscoveredBusinessContact,
} from "@/src/lib/intelligence/find-contacts";
import { generateOutreachEmailDraft } from "@/src/lib/outreach/generate-email";
import { runDailyFollowUpSequence } from "@/src/lib/outreach/follow-up-sequence";
import { sendViaResendWithFallback } from "@/src/lib/outreach/resend-from";
import {
  isEmailDeliveryConfigured,
  sendApprovedEmailDraft,
} from "@/src/lib/outreach/send-email";
import {
  composeWhatsAppOutreachMessage,
  dispatchEthicalWhatsAppForLead,
  isWhatsAppCloudConfigured,
  sweepWhatsAppAutopilotForBusiness,
} from "@/src/lib/outreach/whatsapp";
import { getBusinessUsageSummary } from "@/src/lib/quotas/usage";

export type AutopilotLeadAction = {
  opportunityId: number;
  projectName: string;
  relevanceScore: number | null;
  enriched: boolean;
  contactEmail: string | null;
  emailId: number | null;
  emailStatus: "SENT" | "DRAFT" | "SKIPPED";
  whatsappSent?: boolean;
  whatsappQueued?: boolean;
  note: string;
};

export type AutopilotRunSummary = {
  runId: number;
  businessId: number;
  businessName: string;
  trigger: "MANUAL" | "CRON";
  projectsDiscovered: number;
  projectsUpdated: number;
  projectsFiltered: number;
  leadsProcessed: number;
  leadsEnriched: number;
  contactsFound: number;
  emailsDrafted: number;
  emailsSent: number;
  draftsSweptSent: number;
  whatsappSent: number;
  whatsappQueued: number;
  whatsappFollowUpsSent: number;
  followUpsDrafted: number;
  followUpsSent: number;
  deliveryConfigured: boolean;
  whatsappConfigured: boolean;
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
const MAX_LEADS_PER_CYCLE = 14;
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
 * Autonomous Set-and-Forget Global AI Pipeline:
 * 1. Worldwide + regional rotating project discovery & live project updates
 * 2. Gemini Lead Intelligence enrichment (budget, timeline, stakeholders, sales angle)
 * 3. Persistent responsible decision-maker & email discovery (constantly retries missing emails)
 * 4. Blueprint-customized AI email writing + automatic live delivery + zero-unsent draft sweep
 * 5. Optional automatic WhatsApp Business Cloud outreach when mobile numbers are discovered
 * 6. 30-day automatic daily follow-ups until the receiver replies
 */
export async function runAutopilotForBusiness(params: {
  businessId: number;
  userId: number;
  userEmail: string;
  userName: string | null;
  trigger?: "MANUAL" | "CRON";
}): Promise<AutopilotRunSummary> {
  const trigger = params.trigger ?? "MANUAL";

  const [bizRes, contactProfile] = await Promise.all([
    pool.query<{
      id: number;
      name: string;
      industry: string;
      description: string | null;
    }>(
      `SELECT "id", "name", "industry", "description" FROM "business" WHERE "id" = $1 AND "userId" = $2 LIMIT 1`,
      [params.businessId, params.userId]
    ),
    getUserContactProfile(params.userId).catch(() => null),
  ]);

  const business = bizRes.rows[0];
  if (!business) {
    throw new Error("Business not found");
  }
  const senderMobile = contactProfile?.mobileNumber ?? null;

  const blueprint = parseBusinessBlueprint(business.description);
  const deliveryConfigured = isEmailDeliveryConfigured();
  const whatsappConfigured = isWhatsAppCloudConfigured();

  const runId = await startAgentRun({
    userId: params.userId,
    businessId: business.id,
    type: "AUTOPILOT_CYCLE",
    metadata: {
      trigger,
      autopilotMode: blueprint.autopilotMode,
      autoSendAuthorized: blueprint.autoSendAuthorized,
      worldwideDiscovery: blueprint.worldwideDiscovery,
      autopilotFrequency: blueprint.autopilotFrequency,
      minAutopilotScore: blueprint.minAutopilotScore,
      maxProjectsPerRun: blueprint.maxProjectsPerRun,
      maxEmailsPerRun: blueprint.maxEmailsPerRun,
    },
  });

  try {
    // Only treat a CRON tick within 2 hours as an immediate continuation burst
    // so every 6h / 12h / daily interval always discovers fresh global projects.
    const lastRunRes = await pool.query<{ recent: boolean }>(
      `SELECT ("lastRunAt" IS NOT NULL AND "lastRunAt" > NOW() - INTERVAL '2 hours') AS "recent"
       FROM "discoverySchedule" WHERE "businessId" = $1 LIMIT 1`,
      [business.id]
    );
    const isContinuation = trigger === "CRON" && Boolean(lastRunRes.rows[0]?.recent);

    // 1. High-yield worldwide rotating project discovery (up to 6 diverse queries)
    let projectsDiscovered = 0;
    let projectsUpdated = 0;
    let projectsFiltered = 0;
    if (!isContinuation) try {
      const discoveryResult = await runProjectDiscovery({
        businessId: business.id,
        userId: params.userId,
        maxQueries: 5,
        worldwideMode: blueprint.worldwideDiscovery,
        limit: Math.min(6, Math.max(3, Math.ceil(blueprint.maxProjectsPerRun / 3))),
      });
      projectsDiscovered =
        discoveryResult.discoveredCount + discoveryResult.reusedCount;
      projectsUpdated = discoveryResult.updatedCount ?? 0;
      projectsFiltered = discoveryResult.filteredOutCount;
    } catch (err) {
      // Continue processing existing un-emailed opportunities even if discovery quota hit or transient error
      console.warn("Autopilot discovery step warning:", err);
    }

    // 2. Select highest-scoring opportunities that have NOT been emailed yet,
    //    constantly retrying missing-email leads every 4 hours + sweeping all unsent drafts.
    const usage = await getBusinessUsageSummary(business.id, params.userId);
    let dailySendRemaining = usage.dailyEmailsSent.remaining;
    const fullAutoSend =
      blueprint.autopilotMode === "FULL_AUTOPILOT" &&
      blueprint.autoSendAuthorized &&
      deliveryConfigured;
    const maxToProcess = Math.min(
      Math.max(blueprint.maxEmailsPerRun, 10),
      Math.max(1, usage.aiEmails.remaining),
      MAX_LEADS_PER_CYCLE
    );

    const candidatesRes = await pool.query<{
      opportunityId: number;
      projectName: string;
      organizationName: string | null;
      relevanceScore: number | null;
      contactName: string | null;
      contactEmail: string | null;
      contactPhone: string | null;
      extractedMetadata: Record<string, unknown> | null;
      pendingDraftId: number | null;
      pendingDraftTo: string | null;
    }>(
      `
      WITH base AS (
        SELECT
          o."id" AS "opportunityId",
          p."name" AS "projectName",
          org."name" AS "organizationName",
          o."relevanceScore",
          o."discoveredAt",
          c."fullName" AS "contactName",
          c."email" AS "contactEmail",
          c."phone" AS "contactPhone",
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
        LEFT JOIN "organization" org ON org."id" = o."organizationId"
        LEFT JOIN "contact" c ON c."id" = o."contactId"
        LEFT JOIN LATERAL (
          SELECT e."id", e."toEmail"
          FROM "email" e
          WHERE e."opportunityId" = o."id" AND e."status" IN ('DRAFT', 'FAILED')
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
      SELECT "opportunityId", "projectName", "organizationName", "relevanceScore",
             "contactName", "contactEmail", "contactPhone",
             "extractedMetadata", "pendingDraftId", "pendingDraftTo"
      FROM base
      WHERE "pendingDraftId" IS NULL
         OR ($4::boolean AND "draftHasRecipient")
         OR (
           NOT COALESCE("draftHasRecipient", false)
           AND ("lastLookupAt" IS NULL OR "lastLookupAt" < NOW() - INTERVAL '4 hours')
         )
      ORDER BY
        ("pendingDraftId" IS NOT NULL AND COALESCE("draftHasRecipient", false)) DESC,
        ("contactEmail" IS NOT NULL AND "contactEmail" <> '' AND lower("contactEmail") <> 'recipient@example.com') DESC,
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
    let draftsSweptSent = 0;
    let whatsappSent = 0;
    let whatsappQueued = 0;
    let whatsappFollowUpsSent = 0;
    const whatsappPermitted =
      blueprint.whatsappAutoEnabled &&
      (blueprint.whatsappAuthorized || blueprint.autoSendAuthorized);
    const whatsappFromNumber =
      blueprint.whatsappSenderNumber || senderMobile || null;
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
      let recipientPhone = candidate.contactPhone;
      let recipientName = candidate.contactName;
      let emailId: number | null = candidate.pendingDraftId;
      let emailStatus: "SENT" | "DRAFT" | "SKIPPED" = candidate.pendingDraftId
        ? "DRAFT"
        : "SKIPPED";
      let leadWhatsappSent = false;
      let leadWhatsappQueued = false;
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

      // 3b. Persistent Responsible Person, Email & Phone Discovery (constantly retries every cycle until found)
      if (!isValidDeliverableEmail(recipientEmail)) {
        try {
          const contactRes = await findAndPersistStakeholderContacts({
            businessId: business.id,
            opportunityId: candidate.opportunityId,
            userId: params.userId,
          });
          const bestEmail = pickBestRecipient(contactRes.contactsFound);
          const withPhone = contactRes.contactsFound.find((c) => c.phone);
          if (!recipientPhone && withPhone?.phone) {
            recipientPhone = withPhone.phone;
          }
          if (!recipientName && contactRes.contactsFound[0]?.fullName) {
            recipientName = contactRes.contactsFound[0].fullName;
          }
          if (bestEmail) {
            recipientEmail = bestEmail;
            contactsFound += 1;
            notes.push(`Found decision-maker email ${bestEmail}`);
          } else {
            notes.push(
              "No verified public email found yet (will automatically retry next cycle)"
            );
          }
        } catch (err) {
          notes.push(
            `Contact lookup skipped: ${err instanceof Error ? err.message : "error"}`
          );
        }
      }

      // Pending draft/failed email that was waiting for a recipient: attach newly found email & reset to DRAFT
      if (candidate.pendingDraftId && isValidDeliverableEmail(recipientEmail)) {
        await pool.query(
          `UPDATE "email" SET "toEmail" = $1, "status" = 'DRAFT' WHERE "id" = $2 AND "status" IN ('DRAFT', 'FAILED')`,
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
              `Queued for retry (send skipped: ${
                sendErr instanceof Error ? sendErr.message : "error"
              })`
            );
          }
        } else if (!draftTo) {
          notes.push("Saved custom draft (constantly searching for email)");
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

      // 3e. Ethical Automatic WhatsApp Outreach (requires explicit customer permission,
      //     respects STOP opt-outs & daily plan limit, sends live or queues for Cloud delivery)
      if (whatsappPermitted && recipientPhone) {
        try {
          const waMessage = composeWhatsAppOutreachMessage({
            recipientName,
            organizationName: candidate.organizationName,
            projectName: candidate.projectName,
            businessName: business.name,
            businessIndustry: business.industry,
            usp: blueprint.usp || null,
            salesOffer: blueprint.salesOffer || null,
            senderName: blueprint.senderName || params.userName || business.name,
            senderEmail: params.userEmail,
            senderMobile: whatsappFromNumber,
            includeOptOutFooter: true,
          });
          const waDispatch = await dispatchEthicalWhatsAppForLead({
            businessId: business.id,
            userId: params.userId,
            opportunityId: candidate.opportunityId,
            phone: recipientPhone,
            fromNumber: whatsappFromNumber,
            defaultCountryCode: blueprint.whatsappDefaultCountryCode,
            message: waMessage,
            authorized: true,
            dailyLimit: usage.dailyEmailLimit,
            followUpNumber: 0,
          });
          if (waDispatch.outcome === "SENT") {
            leadWhatsappSent = true;
            whatsappSent += 1;
            notes.push(`WhatsApp sent to +${waDispatch.toDigits}`);
          } else if (waDispatch.outcome === "QUEUED") {
            leadWhatsappQueued = true;
            whatsappQueued += 1;
            notes.push(`WhatsApp queued for +${waDispatch.toDigits}`);
          }
        } catch (waErr) {
          console.warn("Autopilot WhatsApp warning:", waErr);
        }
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
        whatsappSent: leadWhatsappSent,
        whatsappQueued: leadWhatsappQueued,
        note: notes.join(" · ") || "Processed",
      });
    }

    // 3f. ZERO-UNSENT SWEEP: Send any remaining ready DRAFT emails across this business
    //     so zero eligible emails ever sit unsent while daily quota remains.
    if (
      fullAutoSend &&
      dailySendRemaining > 0 &&
      Date.now() - cycleStartedAt < CYCLE_TIME_BUDGET_MS + 5_000
    ) {
      try {
        const leftoverDrafts = await pool.query<{ id: number; toEmail: string }>(
          `
          SELECT e."id", e."toEmail"
          FROM "email" e
          INNER JOIN "emailAccount" ea ON ea."id" = e."emailAccountId"
          WHERE ea."businessId" = $1
            AND e."status" = 'DRAFT'
            AND e."toEmail" ~* '^[^[:space:]@]+@[^[:space:]@]+\\.[^[:space:]@]+$'
            AND lower(e."toEmail") <> 'recipient@example.com'
          ORDER BY e."createdAt" ASC
          LIMIT $2
          `,
          [business.id, Math.min(dailySendRemaining, 15)]
        );

        for (const draft of leftoverDrafts.rows) {
          if (dailySendRemaining <= 0) break;
          if (Date.now() - cycleStartedAt > CYCLE_TIME_BUDGET_MS + 10_000) {
            moreCandidatesRemain = true;
            break;
          }
          try {
            await sendApprovedEmailDraft({
              businessId: business.id,
              emailId: draft.id,
              userId: params.userId,
              confirmed: true,
            });
            draftsSweptSent += 1;
            emailsSent += 1;
            dailySendRemaining = Math.max(0, dailySendRemaining - 1);
          } catch {
            // Skip suppressed or invalid addresses without halting sweep
          }
        }
      } catch (sweepErr) {
        console.warn("Autopilot zero-unsent sweep warning:", sweepErr);
      }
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

    // 4b. Hands-Free Ethical WhatsApp Sweep & Polite Day 3 / Day 10 Follow-Ups
    if (whatsappPermitted && Date.now() - cycleStartedAt < CYCLE_TIME_BUDGET_MS + 12_000) {
      try {
        const waSweep = await sweepWhatsAppAutopilotForBusiness({
          businessId: business.id,
          userId: params.userId,
          businessName: business.name,
          businessIndustry: business.industry,
          usp: blueprint.usp || null,
          salesOffer: blueprint.salesOffer || null,
          senderName: blueprint.senderName || params.userName || business.name,
          senderEmail: params.userEmail,
          senderMobile: whatsappFromNumber,
          fromNumber: whatsappFromNumber,
          defaultCountryCode: blueprint.whatsappDefaultCountryCode,
          authorized: true,
          followUpEnabled: blueprint.whatsappFollowUpEnabled,
          dailyLimit: usage.dailyEmailLimit,
        });
        whatsappSent += waSweep.sent;
        whatsappQueued += waSweep.queued;
        whatsappFollowUpsSent += waSweep.followUpsSent;
      } catch (waSweepErr) {
        console.warn("Autopilot WhatsApp sweep warning:", waSweepErr);
      }
    }

    // Update schedule lastRunAt/nextRunAt based on configured recurring interval
    // (6h / 12h / 24h / weekly). When autopilot still has leads + daily quota left
    // during a CRON run, keep it immediately due for seamless continuation.
    const continueToday =
      trigger === "CRON" &&
      fullAutoSend &&
      emailsSent > 0 &&
      dailySendRemaining > 0 &&
      moreCandidatesRemain;
    const nextRun = new Date();
    if (!continueToday) {
      const intervalHours = getAutopilotIntervalHours(
        blueprint.autopilotFrequency
      );
      const marginMinutes = intervalHours >= 24 ? 60 : 15;
      nextRun.setTime(
        nextRun.getTime() + intervalHours * 3600_000 - marginMinutes * 60_000
      );
    }
    await pool.query(
      `
      INSERT INTO "discoverySchedule"
        ("businessId", "enabled", "frequency", "minNotifyScore", "lastRunAt", "nextRunAt")
      VALUES ($1, $2, $3, $4, NOW(), $5)
      ON CONFLICT ("businessId")
      DO UPDATE SET
        "frequency" = EXCLUDED."frequency",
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
      projectsUpdated,
      projectsFiltered,
      leadsProcessed: actions.length,
      leadsEnriched,
      contactsFound,
      emailsDrafted,
      emailsSent,
      draftsSweptSent,
      whatsappSent,
      whatsappQueued,
      whatsappFollowUpsSent,
      followUpsDrafted,
      followUpsSent,
      deliveryConfigured,
      whatsappConfigured,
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

    const totalWaOut = whatsappSent + whatsappFollowUpsSent;
    const totalEmailOut = emailsSent + followUpsSent;

    if (
      projectsDiscovered > 0 ||
      projectsUpdated > 0 ||
      emailsDrafted > 0 ||
      totalEmailOut > 0 ||
      totalWaOut > 0 ||
      whatsappQueued > 0
    ) {
      await createNotification({
        userId: params.userId,
        type: "AUTOPILOT_REPORT",
        title: `Global Autopilot: ${projectsDiscovered} new${projectsUpdated ? ` + ${projectsUpdated} updated` : ""} leads, ${totalEmailOut} emails${totalWaOut ? ` + ${totalWaOut} WhatsApp` : ""} sent`,
        message: `${business.name} cycle #${runId}: ${emailsSent} initial (${draftsSweptSent} drafts swept) + ${followUpsSent} follow-ups sent, ${contactsFound} new emails found${totalWaOut ? `, ${totalWaOut} WhatsApp sent` : ""}${whatsappQueued ? `, ${whatsappQueued} WhatsApp queued` : ""}.`,
      });
    }

    // 5. Hands-Free Owner Daily Digest (at most once per 24h during automated runs)
    //    so customers stay informed straight in their inbox without ever opening the app.
    if (
      trigger === "CRON" &&
      deliveryConfigured &&
      (totalEmailOut > 0 || totalWaOut > 0 || projectsDiscovered > 0)
    ) {
      try {
        const digestCheck = await pool.query<{ recent: boolean }>(
          `
          SELECT EXISTS (
            SELECT 1 FROM "auditLog"
            WHERE "businessId" = $1
              AND "action" = 'OWNER_DAILY_DIGEST_SENT'
              AND "createdAt" > NOW() - INTERVAL '20 hours'
          ) AS recent
          `,
          [business.id]
        );
        if (!digestCheck.rows[0]?.recent) {
          const recipientOwnerEmail =
            contactProfile?.officialEmail || params.userEmail;
          await sendViaResendWithFallback({
            to: recipientOwnerEmail,
            displayName: "BuildLead AI Autopilot",
            subject: `Daily Autopilot Summary — ${business.name} (${totalEmailOut} emails${totalWaOut ? `, ${totalWaOut} WhatsApp` : ""} sent)`,
            text: [
              `Hi ${blueprint.senderName || params.userName || "there"},`,
              "",
              `Your BuildLead AI Autopilot ran automatically for ${business.name}. Here is your hands-free summary:`,
              "",
              `• New Projects Discovered: ${projectsDiscovered}`,
              `• Existing Projects Updated: ${projectsUpdated}`,
              `• Decision-Maker Emails Found: ${contactsFound}`,
              `• Outreach Emails Sent Live: ${emailsSent} (plus ${followUpsSent} follow-ups)`,
              `• WhatsApp Messages Sent Automatically: ${totalWaOut}${whatsappQueued ? ` (${whatsappQueued} queued)` : ""}`,
              "",
              "All buyer replies go directly to your inbox/WhatsApp and automatically pause further follow-ups.",
              "You do not need to log in — your next global cycle is already scheduled.",
              "",
              "— BuildLead AI",
            ].join("\n"),
          });
          await recordAuditLog({
            userId: params.userId,
            businessId: business.id,
            action: "OWNER_DAILY_DIGEST_SENT",
            entityType: "Business",
            entityId: business.id,
            metadata: { totalEmailOut, totalWaOut, projectsDiscovered },
          });
        }
      } catch (digestErr) {
        console.warn("Owner daily digest warning:", digestErr);
      }
    }

    return {
      runId,
      businessId: business.id,
      businessName: business.name,
      trigger,
      projectsDiscovered,
      projectsUpdated,
      projectsFiltered,
      leadsProcessed: actions.length,
      leadsEnriched,
      contactsFound,
      emailsDrafted,
      emailsSent,
      draftsSweptSent,
      whatsappSent,
      whatsappQueued,
      whatsappFollowUpsSent,
      followUpsDrafted,
      followUpsSent,
      deliveryConfigured,
      whatsappConfigured,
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
