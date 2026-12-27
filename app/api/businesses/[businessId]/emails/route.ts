import { NextResponse } from "next/server";
import { requireOwnedBusiness } from "@/src/lib/auth/require-business";
import { getUserContactProfile } from "@/src/lib/auth/verify-contact";
import { pickBestRecipient } from "@/src/lib/autopilot/run-autopilot";
import { parseBusinessBlueprint } from "@/src/lib/business/blueprint";
import { pool } from "@/src/lib/db/pool";
import { findAndPersistStakeholderContacts } from "@/src/lib/intelligence/find-contacts";
import {
  evaluateFollowUpEligibility,
  runDailyFollowUpSequence,
} from "@/src/lib/outreach/follow-up-sequence";
import {
  getSenderDomainStatus,
  isEmailDeliveryConfigured,
  sendApprovedEmailDraft,
} from "@/src/lib/outreach/send-email";
import { getUserDailyEmailQuota } from "@/src/lib/quotas/usage";

export const maxDuration = 60;

type RouteContext = {
  params: Promise<{ businessId: string }>;
};

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const { businessId } = await params;
    const access = await requireOwnedBusiness(businessId);
    if (!access.ok) {
      return NextResponse.json(
        { error: access.error },
        { status: access.status }
      );
    }

    const blueprint = parseBusinessBlueprint(access.business.description);

    const [emailsRes, repliesRes, eventsRes] = await Promise.all([
      pool.query<{
        id: number;
        opportunityId: number | null;
        toEmail: string;
        subject: string;
        body: string;
        status: string;
        messageId: string | null;
        sentAt: string | null;
        createdAt: string;
        projectName: string | null;
        projectLocation: string | null;
        relevanceScore: number | null;
        opportunityStatus: string | null;
        organizationName: string | null;
        contactName: string | null;
        contactRole: string | null;
      }>(
        `
        SELECT
          e."id",
          e."opportunityId",
          e."toEmail",
          e."subject",
          e."body",
          e."status",
          e."messageId",
          e."sentAt",
          e."createdAt",
          p."name" AS "projectName",
          p."location" AS "projectLocation",
          o."relevanceScore",
          o."status" AS "opportunityStatus",
          org."name" AS "organizationName",
          c."fullName" AS "contactName",
          c."role" AS "contactRole"
        FROM "email" e
        INNER JOIN "emailAccount" ea ON ea."id" = e."emailAccountId"
        LEFT JOIN "opportunity" o ON o."id" = e."opportunityId"
        LEFT JOIN "project" p ON p."id" = o."projectId"
        LEFT JOIN "organization" org ON org."id" = o."organizationId"
        LEFT JOIN "contact" c ON c."id" = o."contactId"
        WHERE ea."businessId" = $1
        ORDER BY COALESCE(e."sentAt", e."createdAt") DESC, e."id" DESC
        LIMIT 300
        `,
        [access.business.id]
      ),
      pool.query<{
        id: number;
        emailId: number;
        fromEmail: string;
        subject: string | null;
        body: string;
        receivedAt: string;
        classification: string | null;
      }>(
        `
        SELECT r."id", r."emailId", r."fromEmail", r."subject", r."body", r."receivedAt", r."classification"
        FROM "emailReply" r
        INNER JOIN "email" e ON e."id" = r."emailId"
        INNER JOIN "emailAccount" ea ON ea."id" = e."emailAccountId"
        WHERE ea."businessId" = $1
        ORDER BY r."receivedAt" DESC
        LIMIT 200
        `,
        [access.business.id]
      ),
      pool.query<{
        emailId: number;
        eventType: string;
        metadata: {
          stepNumber?: number;
          dayNumber?: number;
          durationDays?: number;
        } | null;
      }>(
        `
        SELECT ev."emailId", ev."eventType", ev."metadata"
        FROM "emailEvent" ev
        INNER JOIN "email" e ON e."id" = ev."emailId"
        INNER JOIN "emailAccount" ea ON ea."id" = e."emailAccountId"
        WHERE ea."businessId" = $1
          AND ev."eventType" = 'FOLLOW_UP_GENERATED'
        `,
        [access.business.id]
      ),
    ]);

    const repliesByEmail = new Map<
      number,
      Array<{
        id: number;
        fromEmail: string;
        subject: string | null;
        body: string;
        receivedAt: string;
        classification: string | null;
      }>
    >();
    for (const r of repliesRes.rows) {
      const list = repliesByEmail.get(r.emailId) ?? [];
      list.push(r);
      repliesByEmail.set(r.emailId, list);
    }

    const followUpMetaByEmail = new Map<
      number,
      { stepNumber: number; dayNumber: number }
    >();
    for (const ev of eventsRes.rows) {
      if (ev.metadata && typeof ev.metadata.stepNumber === "number") {
        followUpMetaByEmail.set(ev.emailId, {
          stepNumber: ev.metadata.stepNumber,
          dayNumber: ev.metadata.dayNumber ?? ev.metadata.stepNumber,
        });
      }
    }

    const enrichedEmails = emailsRes.rows.map((e) => {
      const fu = followUpMetaByEmail.get(e.id);
      const emailReplies = repliesByEmail.get(e.id) ?? [];
      return {
        ...e,
        sequenceStep: fu?.stepNumber ?? 1,
        dayNumber: fu?.dayNumber ?? 1,
        isFollowUp: Boolean(fu && fu.stepNumber > 1),
        replies: emailReplies,
      };
    });

    // Build per-opportunity 30-day sequence tracker
    type SeqBucket = {
      opportunityId: number;
      projectName: string;
      organizationName: string | null;
      contactName: string | null;
      toEmail: string;
      opportunityStatus: string;
      sentCount: number;
      draftCount: number;
      replyCount: number;
      firstSentAt: string | null;
      lastSentAt: string | null;
    };

    const seqMap = new Map<number, SeqBucket>();
    for (const e of enrichedEmails) {
      if (!e.opportunityId) continue;
      const existing = seqMap.get(e.opportunityId);
      const isSent = e.status === "SENT";
      const ts = e.sentAt || e.createdAt;
      if (!existing) {
        seqMap.set(e.opportunityId, {
          opportunityId: e.opportunityId,
          projectName: e.projectName || `Opportunity #${e.opportunityId}`,
          organizationName: e.organizationName,
          contactName: e.contactName,
          toEmail: e.toEmail,
          opportunityStatus: e.opportunityStatus || "DISCOVERED",
          sentCount: isSent ? 1 : 0,
          draftCount: e.status === "DRAFT" ? 1 : 0,
          replyCount: e.replies.length,
          firstSentAt: isSent ? ts : null,
          lastSentAt: isSent ? ts : null,
        });
      } else {
        if (isSent) {
          existing.sentCount += 1;
          if (!existing.firstSentAt || ts < existing.firstSentAt) {
            existing.firstSentAt = ts;
          }
          if (!existing.lastSentAt || ts > existing.lastSentAt) {
            existing.lastSentAt = ts;
          }
        } else if (e.status === "DRAFT") {
          existing.draftCount += 1;
        }
        existing.replyCount += e.replies.length;
      }
    }

    const sequences = [...seqMap.values()].map((seq) => {
      const check = evaluateFollowUpEligibility({
        opportunityStatus: seq.opportunityStatus,
        hasReply: seq.replyCount > 0,
        sentCount: seq.sentCount,
        firstSentAt: seq.firstSentAt,
        lastSentAt: seq.lastSentAt,
        durationDays: blueprint.followUpDurationDays,
        intervalDays: blueprint.followUpIntervalDays,
        stopOnReply: blueprint.stopOnReply,
      });

      const sequenceState =
        check.reason === "REPLIED_OR_CLOSED"
          ? "REPLIED"
          : check.reason === "SEQUENCE_COMPLETED"
            ? "COMPLETED"
            : seq.sentCount === 0
              ? "DRAFT_ONLY"
              : "ACTIVE";

      return {
        ...seq,
        dayNumber: check.dayNumber,
        durationDays: blueprint.followUpDurationDays,
        sequenceState,
        nextFollowUpAt: check.nextFollowUpAt,
      };
    });

    // 14-day daily activity chart series
    const dailyMap = new Map<
      string,
      { date: string; sent: number; drafts: number; replies: number }
    >();
    const today = new Date();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(
        Date.UTC(
          today.getUTCFullYear(),
          today.getUTCMonth(),
          today.getUTCDate() - i
        )
      );
      const key = d.toISOString().slice(0, 10);
      dailyMap.set(key, { date: key, sent: 0, drafts: 0, replies: 0 });
    }

    for (const e of enrichedEmails) {
      const dayKey = new Date(e.sentAt || e.createdAt).toISOString().slice(0, 10);
      const bucket = dailyMap.get(dayKey);
      if (bucket) {
        if (e.status === "SENT") bucket.sent += 1;
        else if (e.status === "DRAFT") bucket.drafts += 1;
      }
    }
    for (const r of repliesRes.rows) {
      const dayKey = new Date(r.receivedAt).toISOString().slice(0, 10);
      const bucket = dailyMap.get(dayKey);
      if (bucket) bucket.replies += 1;
    }

    const totalSent = enrichedEmails.filter((e) => e.status === "SENT").length;
    const totalDrafts = enrichedEmails.filter(
      (e) => e.status === "DRAFT"
    ).length;
    const repliedLeads = sequences.filter(
      (s) => s.sequenceState === "REPLIED" || s.replyCount > 0
    ).length;
    const contactedLeads = sequences.filter((s) => s.sentCount > 0).length;
    const uniqueRecipients = new Set(
      enrichedEmails
        .filter((e) => e.toEmail && e.toEmail !== "recipient@example.com")
        .map((e) => e.toEmail.toLowerCase())
    ).size;

    const replyRatePercent =
      contactedLeads > 0
        ? Math.round((repliedLeads / contactedLeads) * 100)
        : 0;

    const [dailyQuotaRes, contactProfile] = await Promise.all([
      getUserDailyEmailQuota(access.user.id),
      getUserContactProfile(access.user.id).catch(() => null),
    ]);
    const senderDomain = await getSenderDomainStatus(
      contactProfile?.officialEmail || access.user.email
    );

    const readyDraftsCount = enrichedEmails.filter(
      (e) =>
        e.status === "DRAFT" &&
        e.toEmail &&
        e.toEmail !== "recipient@example.com" &&
        e.toEmail.includes("@")
    ).length;
    const missingRecipientDraftsCount = Math.max(
      0,
      totalDrafts - readyDraftsCount
    );

    return NextResponse.json({
      plan: dailyQuotaRes.plan,
      planLimits: dailyQuotaRes.limits,
      dailyQuota: dailyQuotaRes.dailyEmailsSent,
      senderProfile: contactProfile,
      senderDomain,
      delivery: {
        configured: isEmailDeliveryConfigured(),
        provider: "resend",
        apiKeySet: Boolean(process.env.RESEND_API_KEY?.trim()),
        fromAddressSet: Boolean(process.env.EMAIL_FROM?.trim()),
      },
      sequenceConfig: {
        enabled: blueprint.followUpEnabled,
        durationDays: blueprint.followUpDurationDays,
        intervalDays: blueprint.followUpIntervalDays,
        stopOnReply: blueprint.stopOnReply,
        autopilotMode: blueprint.autopilotMode,
        autoSendAuthorized: blueprint.autoSendAuthorized,
      },
      summary: {
        totalEmails: enrichedEmails.length,
        totalSent,
        totalDrafts,
        readyDraftsCount,
        missingRecipientDraftsCount,
        totalReplies: repliesRes.rows.length,
        repliedLeads,
        contactedLeads,
        replyRatePercent,
        uniqueRecipients,
        activeSequences: sequences.filter((s) => s.sequenceState === "ACTIVE")
          .length,
        completedSequences: sequences.filter(
          (s) => s.sequenceState === "COMPLETED"
        ).length,
      },
      dailySeries: [...dailyMap.values()],
      sequences,
      emails: enrichedEmails,
    });
  } catch (error) {
    console.error("Failed to load email analytics:", error);
    return NextResponse.json(
      { error: "Failed to load email analytics board" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request, { params }: RouteContext) {
  try {
    const { businessId } = await params;
    const access = await requireOwnedBusiness(businessId);
    if (!access.ok) {
      return NextResponse.json(
        { error: access.error },
        { status: access.status }
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      action?: string;
      forceNow?: boolean;
      confirmed?: boolean;
    };

    if (body.action === "run_followups") {
      const result = await runDailyFollowUpSequence({
        businessId: access.business.id,
        userId: access.user.id,
        userEmail: access.user.email,
        userName: access.user.name,
        forceNow: Boolean(body.forceNow),
      });
      return NextResponse.json({ action: "run_followups", ...result });
    }

    if (
      body.action === "send_all_ready" ||
      body.action === "auto_find_and_send_drafts"
    ) {
      if (!body.confirmed) {
        return NextResponse.json(
          { error: "Explicit confirmation is required to send emails." },
          { status: 400 }
        );
      }

      if (!isEmailDeliveryConfigured()) {
        return NextResponse.json(
          {
            error:
              "Live email sending requires RESEND_API_KEY and EMAIL_FROM in Vercel Environment Variables. Add them in Vercel and redeploy to send emails directly.",
          },
          { status: 400 }
        );
      }

      const readyDrafts = await pool.query<{ id: number; toEmail: string; status: string }>(
        `
        SELECT e."id", e."toEmail", e."status"
        FROM "email" e
        INNER JOIN "emailAccount" ea ON ea."id" = e."emailAccountId"
        WHERE ea."businessId" = $1
          AND e."status" IN ('DRAFT', 'FAILED')
          AND e."toEmail" <> 'recipient@example.com'
          AND e."toEmail" LIKE '%@%.%'
        ORDER BY e."createdAt" ASC
        LIMIT 30
        `,
        [access.business.id]
      );

      let sentCount = 0;
      let enrichedAndSent = 0;
      let quotaHit = false;
      const errors: string[] = [];

      for (const draft of readyDrafts.rows) {
        try {
          if (draft.status === "FAILED") {
            await pool.query(
              `UPDATE "email" SET "status" = 'DRAFT' WHERE "id" = $1 AND "status" = 'FAILED'`,
              [draft.id]
            );
          }
          await sendApprovedEmailDraft({
            businessId: access.business.id,
            emailId: draft.id,
            userId: access.user.id,
            confirmed: true,
          });
          sentCount += 1;
        } catch (err) {
          const msg = err instanceof Error ? err.message : "send failed";
          errors.push(`Draft #${draft.id}: ${msg}`);
          if (msg.includes("Daily email limit")) {
            quotaHit = true;
            break;
          }
        }
      }

      // If requested (auto_find_and_send_drafts), also auto-discover recipient emails
      // for drafts/failed messages stuck without a verified address and send them live immediately.
      let missingAttempted = 0;
      if (body.action === "auto_find_and_send_drafts" && !quotaHit) {
        const missingDrafts = await pool.query<{
          id: number;
          opportunityId: number;
        }>(
          `
          SELECT e."id", e."opportunityId"
          FROM "email" e
          INNER JOIN "emailAccount" ea ON ea."id" = e."emailAccountId"
          WHERE ea."businessId" = $1
            AND e."status" IN ('DRAFT', 'FAILED')
            AND e."opportunityId" IS NOT NULL
            AND (e."toEmail" = 'recipient@example.com' OR e."toEmail" NOT LIKE '%@%.%')
          ORDER BY e."createdAt" DESC
          LIMIT 8
          `,
          [access.business.id]
        );

        const startedAt = Date.now();
        for (const draft of missingDrafts.rows) {
          if (Date.now() - startedAt > 42_000) break;
          missingAttempted += 1;
          try {
            const found = await findAndPersistStakeholderContacts({
              businessId: access.business.id,
              opportunityId: draft.opportunityId,
              userId: access.user.id,
            });
            const bestEmail = pickBestRecipient(found.contactsFound);
            if (!bestEmail) {
              continue;
            }
            await pool.query(
              `UPDATE "email" SET "toEmail" = $1, "status" = 'DRAFT' WHERE "id" = $2 AND "status" IN ('DRAFT', 'FAILED')`,
              [bestEmail, draft.id]
            );
            await sendApprovedEmailDraft({
              businessId: access.business.id,
              emailId: draft.id,
              userId: access.user.id,
              confirmed: true,
            });
            sentCount += 1;
            enrichedAndSent += 1;
          } catch (err) {
            const msg = err instanceof Error ? err.message : "send failed";
            errors.push(`Draft #${draft.id}: ${msg}`);
            if (msg.includes("Daily email limit")) {
              break;
            }
          }
        }
      }

      return NextResponse.json({
        action: body.action,
        attempted: readyDrafts.rows.length + missingAttempted,
        sentCount,
        enrichedAndSent,
        errors,
      });
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (error) {
    console.error("Email batch action failed:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Action failed" },
      { status: 500 }
    );
  }
}
