import { generateAiText, logAiGeneration } from "@/src/lib/ai/provider";
import { recordAuditLog } from "@/src/lib/audit/log";
import { parseBusinessBlueprint } from "@/src/lib/business/blueprint";
import { pool } from "@/src/lib/db/pool";
import { ensureDefaultEmailAccount } from "@/src/lib/outreach/generate-email";
import {
  isEmailDeliveryConfigured,
  sendApprovedEmailDraft,
} from "@/src/lib/outreach/send-email";
import { getBusinessUsageSummary } from "@/src/lib/quotas/usage";

export type FollowUpEligibility = {
  eligible: boolean;
  reason:
    | "DUE"
    | "REPLIED_OR_CLOSED"
    | "NO_INITIAL_EMAIL"
    | "SEQUENCE_COMPLETED"
    | "WAIT_INTERVAL";
  dayNumber: number;
  stepNumber: number;
  nextFollowUpAt: string | null;
};

const TERMINAL_STATUSES = new Set([
  "REPLIED",
  "WON",
  "REJECTED",
  "ARCHIVED",
]);

export function evaluateFollowUpEligibility(params: {
  opportunityStatus: string;
  hasReply: boolean;
  sentCount: number;
  firstSentAt: Date | string | null;
  lastSentAt: Date | string | null;
  durationDays: number;
  intervalDays: number;
  stopOnReply: boolean;
  now?: Date;
  forceNow?: boolean;
}): FollowUpEligibility {
  const now = params.now ?? new Date();
  const statusUpper = (params.opportunityStatus || "").toUpperCase();

  if (
    params.stopOnReply &&
    (params.hasReply || TERMINAL_STATUSES.has(statusUpper))
  ) {
    return {
      eligible: false,
      reason: "REPLIED_OR_CLOSED",
      dayNumber: params.sentCount,
      stepNumber: params.sentCount,
      nextFollowUpAt: null,
    };
  }

  if (params.sentCount <= 0 || !params.firstSentAt || !params.lastSentAt) {
    return {
      eligible: false,
      reason: "NO_INITIAL_EMAIL",
      dayNumber: 0,
      stepNumber: 0,
      nextFollowUpAt: null,
    };
  }

  const firstMs = new Date(params.firstSentAt).getTime();
  const lastMs = new Date(params.lastSentAt).getTime();
  const nowMs = now.getTime();

  const daysSinceFirst = Math.max(
    1,
    Math.floor((nowMs - firstMs) / 86_400_000) + 1
  );
  const safeDuration = Math.max(1, params.durationDays);
  const safeInterval = Math.max(1, params.intervalDays);

  if (daysSinceFirst > safeDuration || params.sentCount >= safeDuration) {
    return {
      eligible: false,
      reason: "SEQUENCE_COMPLETED",
      dayNumber: safeDuration,
      stepNumber: params.sentCount,
      nextFollowUpAt: null,
    };
  }

  const hoursSinceLast = (nowMs - lastMs) / 3_600_000;
  // Allow 2-hour cron window tolerance (22h for daily cadence)
  const requiredHours = Math.max(20, safeInterval * 24 - 2);

  if (!params.forceNow && hoursSinceLast < requiredHours) {
    const nextMs = lastMs + safeInterval * 86_400_000;
    return {
      eligible: false,
      reason: "WAIT_INTERVAL",
      dayNumber: daysSinceFirst,
      stepNumber: params.sentCount,
      nextFollowUpAt: new Date(nextMs).toISOString(),
    };
  }

  return {
    eligible: true,
    reason: "DUE",
    dayNumber: daysSinceFirst,
    stepNumber: params.sentCount + 1,
    nextFollowUpAt: now.toISOString(),
  };
}

export function getFollowUpAngle(
  stepNumber: number,
  durationDays: number
): string {
  if (stepNumber >= durationDays) {
    return "Polite final closing note (Day 30 wrap-up) leaving the door open whenever they need a supplier.";
  }
  if (stepNumber === 2) {
    return "Short friendly follow-up bumping the previous note and offering the digital catalog or quick spec overview.";
  }
  if (stepNumber <= 5) {
    return "Highlight core USP, quality consistency, and commercial/factory-direct pricing value.";
  }
  if (stepNumber <= 12) {
    return "Offer a complimentary sample kit, product demo, or custom quotation tailored to their project timeline.";
  }
  if (stepNumber <= 20) {
    return "Ultra-brief 2-3 sentence check-in asking if someone else on the procurement or project team handles this category.";
  }
  return "Concise, respectful value reminder checking if their requirement window is opening up soon.";
}

export function composeFallbackFollowUpEmail(params: {
  businessName: string;
  senderName: string;
  senderTitle?: string;
  projectName: string;
  previousSubject: string;
  recipientName: string | null;
  organizationName: string | null;
  salesOffer?: string;
  usp?: string;
  stepNumber: number;
  dayNumber: number;
  durationDays: number;
}): { subject: string; body: string; modelUsed: string } {
  const greeting = params.recipientName
    ? `Hi ${params.recipientName.split(/\s+/)[0]},`
    : params.organizationName
      ? `Hello ${params.organizationName} Team,`
      : "Hello,";

  const cleanPrev = params.previousSubject.replace(/^re:\s*/i, "").trim();
  const subject = `Re: ${cleanPrev}`.slice(0, 200);
  const offer =
    params.salesOffer?.trim() ||
    "share our latest catalog, rate card, or arrange a quick 10-minute call";

  let middle = "";
  if (params.stepNumber >= params.durationDays) {
    middle = `I know schedules get busy, so this will be my final check-in regarding ${params.projectName}. Whenever you evaluate partners for this requirement, we would be glad to ${offer}.`;
  } else if (params.stepNumber % 3 === 0) {
    middle = `Just checking in again regarding ${params.projectName} — if another colleague on your procurement or projects team handles this category, I would appreciate a quick pointer so I reach the right person.`;
  } else if (params.usp) {
    middle = `Following up on my earlier note regarding ${params.projectName}. At ${params.businessName}, ${params.usp} Would you like me to ${offer}?`;
  } else {
    middle = `Wanted to briefly follow up on my note about ${params.projectName}. Happy to ${offer} whenever convenient for your team.`;
  }

  const signOff = params.senderTitle
    ? `${params.senderName} · ${params.senderTitle}`
    : params.senderName;

  const body = [
    greeting,
    "",
    middle,
    "",
    "Best regards,",
    signOff,
    params.businessName,
  ].join("\n");

  return { subject, body, modelUsed: "FOLLOWUP_TEMPLATE_V1" };
}

export type FollowUpRunSummary = {
  checkedLeads: number;
  followUpsGenerated: number;
  followUpsSent: number;
  stoppedByReply: number;
  completedSequences: number;
  waitingInterval: number;
};

export async function runDailyFollowUpSequence(params: {
  businessId: number;
  userId: number;
  userEmail: string;
  userName: string | null;
  forceNow?: boolean;
}): Promise<FollowUpRunSummary> {
  const bizRes = await pool.query<{
    id: number;
    name: string;
    industry: string;
    location: string;
    website: string | null;
    description: string | null;
  }>(
    `SELECT "id", "name", "industry", "location", "website", "description" FROM "business" WHERE "id" = $1 AND "userId" = $2 LIMIT 1`,
    [params.businessId, params.userId]
  );

  const business = bizRes.rows[0];
  if (!business) {
    throw new Error("Business not found");
  }

  const blueprint = parseBusinessBlueprint(business.description);
  if (!blueprint.followUpEnabled) {
    return {
      checkedLeads: 0,
      followUpsGenerated: 0,
      followUpsSent: 0,
      stoppedByReply: 0,
      completedSequences: 0,
      waitingInterval: 0,
    };
  }

  const usage = await getBusinessUsageSummary(business.id, params.userId);
  if (usage.aiEmails.exceeded) {
    return {
      checkedLeads: 0,
      followUpsGenerated: 0,
      followUpsSent: 0,
      stoppedByReply: 0,
      completedSequences: 0,
      waitingInterval: 0,
    };
  }

  const leadsRes = await pool.query<{
    opportunityId: number;
    status: string;
    projectName: string;
    projectLocation: string | null;
    organizationName: string | null;
    contactName: string | null;
    contactRole: string | null;
    toEmail: string;
    firstSubject: string;
    sentCount: number;
    draftCount: number;
    replyCount: number;
    bounceCount: number;
    firstSentAt: string | null;
    lastSentAt: string | null;
  }>(
    `
    SELECT
      o."id" AS "opportunityId",
      o."status",
      p."name" AS "projectName",
      p."location" AS "projectLocation",
      org."name" AS "organizationName",
      c."fullName" AS "contactName",
      c."role" AS "contactRole",
      (
        SELECT e2."toEmail"
        FROM "email" e2
        WHERE e2."opportunityId" = o."id" AND e2."status" = 'SENT'
        ORDER BY e2."sentAt" DESC NULLS LAST, e2."id" DESC
        LIMIT 1
      ) AS "toEmail",
      (
        SELECT e3."subject"
        FROM "email" e3
        WHERE e3."opportunityId" = o."id" AND e3."status" = 'SENT'
        ORDER BY e3."sentAt" ASC NULLS LAST, e3."id" ASC
        LIMIT 1
      ) AS "firstSubject",
      COUNT(e."id") FILTER (WHERE e."status" = 'SENT')::int AS "sentCount",
      COUNT(e."id") FILTER (WHERE e."status" = 'DRAFT')::int AS "draftCount",
      (
        SELECT COUNT(*)::int
        FROM "emailReply" r
        INNER JOIN "email" er ON er."id" = r."emailId"
        WHERE er."opportunityId" = o."id"
      ) AS "replyCount",
      (
        SELECT COUNT(*)::int
        FROM "emailEvent" ev
        INNER JOIN "email" eb ON eb."id" = ev."emailId"
        WHERE eb."opportunityId" = o."id"
          AND ev."eventType" IN ('EMAIL.BOUNCED', 'EMAIL.COMPLAINED')
      ) AS "bounceCount",
      MIN(COALESCE(e."sentAt", e."createdAt")) FILTER (WHERE e."status" = 'SENT') AS "firstSentAt",
      MAX(COALESCE(e."sentAt", e."createdAt")) FILTER (WHERE e."status" = 'SENT') AS "lastSentAt"
    FROM "opportunity" o
    INNER JOIN "project" p ON p."id" = o."projectId"
    INNER JOIN "email" e ON e."opportunityId" = o."id"
    LEFT JOIN "organization" org ON org."id" = o."organizationId"
    LEFT JOIN "contact" c ON c."id" = o."contactId"
    WHERE o."businessId" = $1
    GROUP BY o."id", p."id", org."id", c."id"
    HAVING COUNT(e."id") FILTER (WHERE e."status" = 'SENT') > 0
    ORDER BY MAX(COALESCE(e."sentAt", e."createdAt")) ASC
    LIMIT 30
    `,
    [business.id]
  );

  const deliveryConfigured = isEmailDeliveryConfigured();
  const emailAccountId = await ensureDefaultEmailAccount(
    business.id,
    params.userEmail
  );

  let followUpsGenerated = 0;
  let followUpsSent = 0;
  let stoppedByReply = 0;
  let completedSequences = 0;
  let waitingInterval = 0;
  let dailySendRemaining = usage.dailyEmailsSent.remaining;

  const maxThisCycle = Math.min(
    blueprint.maxEmailsPerRun,
    usage.aiEmails.remaining,
    Math.max(1, dailySendRemaining),
    12
  );

  for (const lead of leadsRes.rows) {
    if (followUpsGenerated >= maxThisCycle) break;
    // Skip if a follow-up draft is already queued or address bounced/complained
    if (lead.draftCount > 0 || lead.bounceCount > 0) continue;

    const check = evaluateFollowUpEligibility({
      opportunityStatus: lead.status,
      hasReply: lead.replyCount > 0,
      sentCount: lead.sentCount,
      firstSentAt: lead.firstSentAt,
      lastSentAt: lead.lastSentAt,
      durationDays: blueprint.followUpDurationDays,
      intervalDays: blueprint.followUpIntervalDays,
      stopOnReply: blueprint.stopOnReply,
      forceNow: params.forceNow,
    });

    if (!check.eligible) {
      if (check.reason === "REPLIED_OR_CLOSED") stoppedByReply += 1;
      else if (check.reason === "SEQUENCE_COMPLETED") completedSequences += 1;
      else if (check.reason === "WAIT_INTERVAL") waitingInterval += 1;
      continue;
    }

    const angle = getFollowUpAngle(
      check.stepNumber,
      blueprint.followUpDurationDays
    );

    let composed = composeFallbackFollowUpEmail({
      businessName: business.name,
      senderName: blueprint.senderName || params.userName || business.name,
      senderTitle: blueprint.senderTitle || undefined,
      projectName: lead.projectName,
      previousSubject: lead.firstSubject || lead.projectName,
      recipientName: lead.contactName,
      organizationName: lead.organizationName,
      salesOffer: blueprint.salesOffer || undefined,
      usp: blueprint.usp || undefined,
      stepNumber: check.stepNumber,
      dayNumber: check.dayNumber,
      durationDays: blueprint.followUpDurationDays,
    });

    const userPrompt = JSON.stringify({
      businessName: business.name,
      industry: business.industry,
      usp: blueprint.usp,
      salesOffer: blueprint.salesOffer,
      customOutreachDemands: blueprint.customOutreachDemands,
      senderName: blueprint.senderName || params.userName || business.name,
      senderTitle: blueprint.senderTitle,
      projectName: lead.projectName,
      projectLocation: lead.projectLocation,
      organizationName: lead.organizationName,
      recipientName: lead.contactName,
      previousSubject: lead.firstSubject,
      followUpStepNumber: check.stepNumber,
      dayNumber: check.dayNumber,
      totalSequenceDays: blueprint.followUpDurationDays,
      requiredAngle: angle,
    });

    let inputTokens: number | null = null;
    let outputTokens: number | null = null;

    try {
      const aiRes = await generateAiText({
        systemPrompt: `You are a concise B2B sales specialist writing Follow-Up #${check.stepNumber} (Day ${check.dayNumber} of ${blueprint.followUpDurationDays}) for ${business.name} (${business.industry}).
Keep the email very short (60-110 words), courteous, non-pushy, and distinctly phrased from earlier follow-ups.
Follow the requiredAngle and keep the subject prefixed with "Re: ".
Return strictly JSON: { "subject": string, "body": string }.`,
        userPrompt,
        jsonMode: true,
        temperature: 0.6,
      });

      if (aiRes) {
        const parsed = JSON.parse(aiRes.text) as Record<string, unknown>;
        if (
          typeof parsed.subject === "string" &&
          parsed.subject.trim() &&
          typeof parsed.body === "string" &&
          parsed.body.trim()
        ) {
          composed = {
            subject: parsed.subject.trim().slice(0, 200),
            body: parsed.body.trim(),
            modelUsed: `${aiRes.provider}:${aiRes.model}`,
          };
          inputTokens = aiRes.inputTokens;
          outputTokens = aiRes.outputTokens;
        }
      }
    } catch {
      // Keep fallback follow-up template on transient AI error
    }

    const inserted = await pool.query<{ id: number }>(
      `
      INSERT INTO "email" (
        "emailAccountId",
        "opportunityId",
        "toEmail",
        "subject",
        "body",
        "direction",
        "status"
      )
      VALUES ($1, $2, $3, $4, $5, 'OUTBOUND', 'DRAFT')
      RETURNING "id"
      `,
      [
        emailAccountId,
        lead.opportunityId,
        lead.toEmail,
        composed.subject,
        composed.body,
      ]
    );

    const newEmailId = inserted.rows[0].id;
    followUpsGenerated += 1;

    await pool.query(
      `
      INSERT INTO "emailEvent" ("emailId", "eventType", "metadata")
      VALUES ($1, 'FOLLOW_UP_GENERATED', $2::jsonb)
      `,
      [
        newEmailId,
        JSON.stringify({
          stepNumber: check.stepNumber,
          dayNumber: check.dayNumber,
          durationDays: blueprint.followUpDurationDays,
        }),
      ]
    );

    await logAiGeneration({
      userId: params.userId,
      opportunityId: lead.opportunityId,
      type: "OUTREACH_EMAIL",
      model: composed.modelUsed,
      prompt: userPrompt,
      output: JSON.stringify(composed),
      inputTokens,
      outputTokens,
    });

    const canAutoSend =
      blueprint.autopilotMode === "FULL_AUTOPILOT" &&
      blueprint.autoSendAuthorized &&
      deliveryConfigured &&
      dailySendRemaining > 0 &&
      Boolean(lead.toEmail) &&
      lead.toEmail !== "recipient@example.com";

    if (canAutoSend) {
      try {
        await sendApprovedEmailDraft({
          businessId: business.id,
          emailId: newEmailId,
          userId: params.userId,
          confirmed: true,
        });
        followUpsSent += 1;
        dailySendRemaining = Math.max(0, dailySendRemaining - 1);
      } catch (err) {
        console.warn("Follow-up auto-send failed:", err);
      }
    }
  }

  if (followUpsGenerated > 0 || followUpsSent > 0) {
    await recordAuditLog({
      userId: params.userId,
      businessId: business.id,
      action: "DAILY_FOLLOWUP_SEQUENCE_RUN",
      entityType: "Business",
      entityId: business.id,
      metadata: {
        checkedLeads: leadsRes.rows.length,
        followUpsGenerated,
        followUpsSent,
        stoppedByReply,
        completedSequences,
      },
    });
  }

  return {
    checkedLeads: leadsRes.rows.length,
    followUpsGenerated,
    followUpsSent,
    stoppedByReply,
    completedSequences,
    waitingInterval,
  };
}
