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
  discoverIcpTargetBrands,
  findAndPersistStakeholderContacts,
  searchBrandDecisionMakers,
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
/** Total wall-clock budget for the entire cycle so Vercel's 60s maxDuration is never hit. */
const DEFAULT_TOTAL_BUDGET_MS = 44_000;
/** Hard cap for web project discovery so sending always has guaranteed time. */
const DISCOVERY_TIMEOUT_MS = 18_000;

async function persistAutopilotBrandLead(params: {
  businessId: number;
  brandName: string;
  responsibility: string;
  location: string | null;
  fullName: string;
  role: string;
  email: string;
  phone: string | null;
  linkedinUrl: string | null;
  website: string | null;
  sourceUrl: string;
}): Promise<{ opportunityId: number }> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const existingOrg = await client.query<{ id: number }>(
      `SELECT "id" FROM "organization" WHERE lower(trim("name")) = lower(trim($1)) LIMIT 1`,
      [params.brandName]
    );
    const organizationId =
      existingOrg.rows[0]?.id ??
      (
        await client.query<{ id: number }>(
          `
          INSERT INTO "organization" ("name", "website", "location", "industry")
          VALUES ($1, $2, $3, $4)
          RETURNING "id"
          `,
          [params.brandName, params.website, params.location, params.responsibility]
        )
      ).rows[0].id;

    const existingContact = await client.query<{ id: number }>(
      `
      SELECT "id"
      FROM "contact"
      WHERE "organizationId" = $1
        AND lower(COALESCE("email", '')) = lower($2)
      LIMIT 1
      `,
      [organizationId, params.email]
    );

    let contactId = existingContact.rows[0]?.id ?? null;
    if (!contactId) {
      const inserted = await client.query<{ id: number }>(
        `
        INSERT INTO "contact"
          ("organizationId", "fullName", "role", "email", "phone", "linkedinUrl")
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING "id"
        `,
        [
          organizationId,
          params.fullName,
          params.role,
          params.email,
          params.phone,
          params.linkedinUrl,
        ]
      );
      contactId = inserted.rows[0].id;
      await client.query(
        `
        INSERT INTO "contactSource" ("contactId", "url", "sourceType", "excerpt")
        VALUES ($1, $2, 'AUTOPILOT_ICP_DISCOVERY', $3)
        `,
        [
          contactId,
          params.sourceUrl || params.website || "https://buildlead.akshitb.com",
          `${params.fullName} (${params.role}) at ${params.brandName}`,
        ]
      );
    }

    const projectName = `${params.brandName} — ${params.responsibility}`.slice(0, 200);
    const existingOpp = await client.query<{ id: number }>(
      `
      SELECT o."id"
      FROM "opportunity" o
      INNER JOIN "project" p ON p."id" = o."projectId"
      WHERE o."businessId" = $1
        AND o."organizationId" = $2
        AND lower(trim(p."name")) = lower(trim($3))
      LIMIT 1
      `,
      [params.businessId, organizationId, projectName]
    );

    let opportunityId: number;
    if (existingOpp.rows[0]) {
      opportunityId = existingOpp.rows[0].id;
      await client.query(
        `UPDATE "opportunity" SET "contactId" = $1 WHERE "id" = $2 AND "businessId" = $3`,
        [contactId, opportunityId, params.businessId]
      );
    } else {
      const projRes = await client.query<{ id: number }>(
        `
        INSERT INTO "project"
          ("name", "description", "location", "projectType", "stage", "website", "confidenceScore")
        VALUES ($1, $2, $3, $4, 'Active Outreach', $5, 85)
        RETURNING "id"
        `,
        [
          projectName,
          `Autonomous ICP target outreach to ${params.fullName} (${params.role}) handling ${params.responsibility} at ${params.brandName}.`,
          params.location,
          params.responsibility,
          params.website,
        ]
      );
      const projectId = projRes.rows[0].id;
      await client.query(
        `
        INSERT INTO "projectSource" ("projectId", "url", "title", "sourceType", "excerpt")
        VALUES ($1, $2, $3, 'AUTOPILOT_ICP_DISCOVERY', $4)
        `,
        [
          projectId,
          params.sourceUrl || params.website || "https://buildlead.akshitb.com",
          `${params.brandName} — ${params.fullName}`,
          `Verified target contact: ${params.fullName}, ${params.role} (${params.email})`,
        ]
      );
      const oppRes = await client.query<{ id: number }>(
        `
        INSERT INTO "opportunity"
          ("businessId", "projectId", "organizationId", "contactId", "status", "relevanceScore", "qualificationReason")
        VALUES ($1, $2, $3, $4, 'QUALIFIED', 85, $5)
        RETURNING "id"
        `,
        [
          params.businessId,
          projectId,
          organizationId,
          contactId,
          JSON.stringify({
            reasons: [
              `Autonomous ICP brand match: ${params.brandName}`,
              `Decision-maker email identified: ${params.fullName} (${params.role})`,
            ],
            unknowns: [],
            matchedProducts: [],
            matchedCustomerSegments: [],
            algorithm: "AUTOPILOT_ICP_FALLBACK_V1",
          }),
        ]
      );
      opportunityId = oppRes.rows[0].id;
    }

    await client.query("COMMIT");
    return { opportunityId };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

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
 * 0. Priority immediate send for already-ready DRAFT emails (never blocked by slow discovery)
 * 1. Time-bounded worldwide + regional rotating project discovery & live project updates
 * 2. Gemini Lead Intelligence enrichment (budget, timeline, stakeholders, sales angle)
 * 3. Persistent responsible decision-maker & email discovery (retries every 2h until found)
 * 4. Blueprint-customized AI email writing + automatic live delivery + zero-unsent sweep
 * 5. Direct ICP Brand Discovery fallback when project articles lack emails
 * 6. Optional automatic ethical WhatsApp Business Cloud outreach
 * 7. 30-day automatic daily follow-ups until the receiver replies
 */
export async function runAutopilotForBusiness(params: {
  businessId: number;
  userId: number;
  userEmail: string;
  userName: string | null;
  trigger?: "MANUAL" | "CRON";
  timeBudgetMs?: number;
}): Promise<AutopilotRunSummary> {
  const trigger = params.trigger ?? "MANUAL";
  const totalStartedAt = Date.now();
  const totalBudgetMs = Math.min(
    48_000,
    Math.max(20_000, params.timeBudgetMs ?? DEFAULT_TOTAL_BUDGET_MS)
  );
  const remainingMs = () => totalBudgetMs - (Date.now() - totalStartedAt);

  const [bizRes, contactProfile] = await Promise.all([
    pool.query<{
      id: number;
      name: string;
      industry: string;
      location: string;
      description: string | null;
    }>(
      `SELECT "id", "name", "industry", "location", "description" FROM "business" WHERE "id" = $1 AND "userId" = $2 LIMIT 1`,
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
    // Only treat a CRON tick within 90 minutes as an immediate continuation burst
    // so every 2h / 6h / 12h / daily interval always discovers fresh global projects.
    const lastRunRes = await pool.query<{ recent: boolean }>(
      `SELECT ("lastRunAt" IS NOT NULL AND "lastRunAt" > NOW() - INTERVAL '90 minutes') AS "recent"
       FROM "discoverySchedule" WHERE "businessId" = $1 LIMIT 1`,
      [business.id]
    );
    const isContinuation = trigger === "CRON" && Boolean(lastRunRes.rows[0]?.recent);

    const usage = await getBusinessUsageSummary(business.id, params.userId);
    if (!usage.accessAllowed) {
      throw new Error(
        usage.blockReason ||
          "Your 3-day free preview has ended. Subscribe on Plans & Billing to keep Autopilot running."
      );
    }
    let dailySendRemaining = usage.dailyEmailsSent.remaining;
    const fullAutoSend =
      blueprint.autopilotMode === "FULL_AUTOPILOT" &&
      blueprint.autoSendAuthorized &&
      deliveryConfigured;

    let leadsEnriched = 0;
    let contactsFound = 0;
    let emailsDrafted = 0;
    let emailsSent = 0;
    let draftsSweptSent = 0;
    let whatsappSent = 0;
    let whatsappQueued = 0;
    let whatsappFollowUpsSent = 0;

    // 0. PRIORITY IMMEDIATE SEND: Deliver any already-ready DRAFT emails FIRST
    //    before discovery consumes wall-clock budget, guaranteeing ready emails go out every cycle.
    if (fullAutoSend && dailySendRemaining > 0 && remainingMs() > 14_000) {
      try {
        const readyNow = await pool.query<{ id: number; toEmail: string }>(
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
          [business.id, Math.min(dailySendRemaining, 8)]
        );

        for (const draft of readyNow.rows) {
          if (dailySendRemaining <= 0 || remainingMs() < 16_000) break;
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
      } catch (preSweepErr) {
        console.warn("Autopilot priority pre-sweep warning:", preSweepErr);
      }
    }

    // 1. Time-bounded worldwide rotating project discovery (strict 18s ceiling so sending never times out)
    let projectsDiscovered = 0;
    let projectsUpdated = 0;
    let projectsFiltered = 0;
    if (!isContinuation && remainingMs() > 18_000) {
      try {
        let timer: ReturnType<typeof setTimeout> | undefined;
        const discoveryPromise = runProjectDiscovery({
          businessId: business.id,
          userId: params.userId,
          maxQueries: 3,
          worldwideMode: blueprint.worldwideDiscovery,
          limit: Math.min(5, Math.max(3, Math.ceil(blueprint.maxProjectsPerRun / 3))),
        });
        const timeoutPromise = new Promise<null>((resolve) => {
          timer = setTimeout(
            () => resolve(null),
            Math.min(DISCOVERY_TIMEOUT_MS, Math.max(8_000, remainingMs() - 16_000))
          );
        });
        const discoveryResult = await Promise.race([discoveryPromise, timeoutPromise]);
        if (timer) clearTimeout(timer);
        if (discoveryResult) {
          projectsDiscovered =
            discoveryResult.discoveredCount + discoveryResult.reusedCount;
          projectsUpdated = discoveryResult.updatedCount ?? 0;
          projectsFiltered = discoveryResult.filteredOutCount;
        }
      } catch (err) {
        // Continue processing existing un-emailed opportunities even if discovery quota hit or transient error
        console.warn("Autopilot discovery step warning:", err);
      }
    }

    // 2. Select highest-scoring opportunities that have NOT been emailed yet,
    //    constantly retrying missing-email leads every 2 hours + relaxing score cutoff
    //    so newly discovered projects never sit permanently ignored.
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
           AND ("lastLookupAt" IS NULL OR "lastLookupAt" < NOW() - INTERVAL '2 hours')
         )
      ORDER BY
        ("pendingDraftId" IS NOT NULL AND COALESCE("draftHasRecipient", false)) DESC,
        ("contactEmail" IS NOT NULL AND "contactEmail" <> '' AND lower("contactEmail") <> 'recipient@example.com') DESC,
        (COALESCE("relevanceScore", 0) >= $2) DESC,
        "relevanceScore" DESC NULLS LAST,
        "discoveredAt" DESC
      LIMIT $3
      `,
      [business.id, blueprint.minAutopilotScore, maxToProcess, fullAutoSend]
    );

    const whatsappPermitted =
      blueprint.whatsappAutoEnabled &&
      (blueprint.whatsappAuthorized || blueprint.autoSendAuthorized);
    const whatsappFromNumber =
      blueprint.whatsappSenderNumber || senderMobile || null;
    const actions: AutopilotLeadAction[] = [];

    let moreCandidatesRemain = candidatesRes.rows.length >= maxToProcess;

    for (const candidate of candidatesRes.rows) {
      if (remainingMs() < 8_000) {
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

    // 3e-2. AUTONOMOUS DIRECT ICP BRAND FALLBACK: If project news articles yielded 0 sent emails
    //       in this cycle, proactively discover real ICP target brands, find their decision-maker
    //       emails from official sites/LinkedIn, persist them, draft, and send live right now.
    if (
      emailsSent === 0 &&
      fullAutoSend &&
      dailySendRemaining > 0 &&
      remainingMs() > 10_000
    ) {
      try {
        const [ruleRes, productsRes, existingOrgsRes] = await Promise.all([
          pool.query<{
            companyTypes: string[];
            locations: string[];
            keywords: string[];
          }>(
            `SELECT "companyTypes", "locations", "keywords" FROM "targetRule" WHERE "businessId" = $1 LIMIT 1`,
            [business.id]
          ),
          pool.query<{ customerSegments: string[]; category: string | null }>(
            `SELECT "customerSegments", "category" FROM "product" WHERE "businessId" = $1 LIMIT 10`,
            [business.id]
          ),
          pool.query<{ name: string }>(
            `
            SELECT DISTINCT org."name"
            FROM "opportunity" o
            INNER JOIN "organization" org ON org."id" = o."organizationId"
            WHERE o."businessId" = $1
            LIMIT 40
            `,
            [business.id]
          ),
        ]);

        const rule = ruleRes.rows[0];
        const segs = productsRes.rows.flatMap((p) => p.customerSegments ?? []);
        const cats = productsRes.rows
          .map((p) => p.category)
          .filter((c): c is string => Boolean(c));

        const suggestedBrands = await discoverIcpTargetBrands({
          businessName: business.name,
          industry: business.industry,
          location: business.location || "India",
          companyTypes:
            rule?.companyTypes?.length ? rule.companyTypes : segs.slice(0, 6),
          locations: rule?.locations?.length
            ? rule.locations
            : [business.location || "India"],
          targetRoles: ["Procurement Head", "Purchase Manager", "Project Director"],
          keywords: rule?.keywords?.length ? rule.keywords : cats.slice(0, 5),
          existingOrganizations: existingOrgsRes.rows.map((r) => r.name),
        });

        for (const brand of suggestedBrands.slice(0, 3)) {
          if (dailySendRemaining <= 0 || remainingMs() < 7_000) break;
          try {
            const found = await searchBrandDecisionMakers({
              brandName: brand.brandName,
              responsibility: brand.responsibility,
              location: brand.location,
            });
            const bestEmail = pickBestRecipient(found.contacts);
            if (!bestEmail) continue;

            const primaryContact =
              found.contacts.find(
                (c) => c.email?.toLowerCase() === bestEmail.toLowerCase()
              ) ?? found.contacts[0];

            const persisted = await persistAutopilotBrandLead({
              businessId: business.id,
              brandName: brand.brandName,
              responsibility: brand.responsibility,
              location: brand.location || business.location || null,
              fullName: primaryContact?.fullName || "Procurement Desk",
              role: primaryContact?.role || brand.responsibility,
              email: bestEmail,
              phone: primaryContact?.phone ?? null,
              linkedinUrl: primaryContact?.linkedinUrl ?? null,
              website: found.officialWebsite || primaryContact?.website || null,
              sourceUrl:
                primaryContact?.sourceUrl ||
                brand.sourceUrl ||
                found.officialWebsite ||
                "https://buildlead.akshitb.com",
            });

            projectsDiscovered += 1;
            contactsFound += 1;

            const draftResult = await generateOutreachEmailDraft({
              businessId: business.id,
              opportunityId: persisted.opportunityId,
              userId: params.userId,
              userEmail: params.userEmail,
              userName: blueprint.senderName || params.userName,
              toEmail: bestEmail,
              tone: blueprint.brandVoice,
              customNotes: blueprint.customOutreachDemands || undefined,
            });
            emailsDrafted += 1;

            await sendApprovedEmailDraft({
              businessId: business.id,
              emailId: draftResult.email.id,
              userId: params.userId,
              confirmed: true,
            });
            emailsSent += 1;
            dailySendRemaining = Math.max(0, dailySendRemaining - 1);

            actions.push({
              opportunityId: persisted.opportunityId,
              projectName: `${brand.brandName} — ${brand.responsibility}`,
              relevanceScore: 85,
              enriched: true,
              contactEmail: bestEmail,
              emailId: draftResult.email.id,
              emailStatus: "SENT",
              note: `ICP Brand Auto-Discovery -> Auto-sent to ${bestEmail}`,
            });
          } catch {
            // Continue to next discovered brand
          }
        }
      } catch (icpErr) {
        console.warn("Autopilot ICP brand fallback warning:", icpErr);
      }
    }

    // 3f. ZERO-UNSENT SWEEP: Send any remaining ready DRAFT emails across this business
    //     so zero eligible emails ever sit unsent while daily quota remains.
    if (
      fullAutoSend &&
      dailySendRemaining > 0 &&
      remainingMs() > 5_000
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
          if (remainingMs() < 4_000) {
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
    if (blueprint.followUpEnabled && !isContinuation && remainingMs() > 4_000) {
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
    if (whatsappPermitted && remainingMs() > 3_500) {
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
