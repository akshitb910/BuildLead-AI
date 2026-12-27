import { NextResponse } from "next/server";
import { recordAuditLog } from "@/src/lib/audit/log";
import { requireOwnedBusiness } from "@/src/lib/auth/require-business";
import { runAutopilotForBusiness } from "@/src/lib/autopilot/run-autopilot";
import {
  parseBusinessBlueprint,
  serializeBusinessBlueprint,
} from "@/src/lib/business/blueprint";
import { pool } from "@/src/lib/db/pool";
import { isEmailDeliveryConfigured } from "@/src/lib/outreach/send-email";
import { getUserDailyEmailQuota } from "@/src/lib/quotas/usage";

export const maxDuration = 60;

type RouteContext = {
  params: Promise<{ businessId: string }>;
};

export async function GET(_request: Request, { params }: RouteContext) {
  const { businessId } = await params;
  const access = await requireOwnedBusiness(businessId);
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const blueprint = parseBusinessBlueprint(access.business.description);

  const [lastRunRes, scheduleRes, dailyQuotaRes, missingEmailsRes, draftStatsRes] =
    await Promise.all([
      pool.query(
        `
        SELECT "id", "status", "startedAt", "completedAt", "error", "metadata"
        FROM "agentRun"
        WHERE "businessId" = $1 AND "type" = 'AUTOPILOT_CYCLE'
        ORDER BY "startedAt" DESC
        LIMIT 5
        `,
        [access.business.id]
      ),
      pool.query(
        `
        SELECT "enabled", "frequency", "minNotifyScore", "lastRunAt", "nextRunAt"
        FROM "discoverySchedule"
        WHERE "businessId" = $1
        LIMIT 1
        `,
        [access.business.id]
      ),
      getUserDailyEmailQuota(access.user.id),
      pool.query<{ count: string }>(
        `
        SELECT COUNT(*)::text AS count
        FROM "opportunity" o
        LEFT JOIN "contact" c ON c."id" = o."contactId"
        WHERE o."businessId" = $1
          AND o."status" IN ('DISCOVERED', 'QUALIFIED')
          AND (c."email" IS NULL OR c."email" = '' OR lower(c."email") = 'recipient@example.com')
        `,
        [access.business.id]
      ),
      pool.query<{ readyCount: number; missingRecipientCount: number }>(
        `
        SELECT
          COUNT(*) FILTER (
            WHERE e."toEmail" <> 'recipient@example.com'
              AND e."toEmail" LIKE '%@%.%'
          )::int AS "readyCount",
          COUNT(*) FILTER (
            WHERE e."toEmail" = 'recipient@example.com'
              OR e."toEmail" NOT LIKE '%@%.%'
          )::int AS "missingRecipientCount"
        FROM "email" e
        INNER JOIN "emailAccount" ea ON ea."id" = e."emailAccountId"
        WHERE ea."businessId" = $1
          AND e."status" = 'DRAFT'
        `,
        [access.business.id]
      ),
    ]);

  return NextResponse.json({
    autopilot: {
      enabled: blueprint.autopilotEnabled,
      mode: blueprint.autopilotMode,
      autoSendAuthorized: blueprint.autoSendAuthorized,
      followUpEnabled: blueprint.followUpEnabled,
      followUpDurationDays: blueprint.followUpDurationDays,
      frequency: blueprint.autopilotFrequency,
      minAutopilotScore: blueprint.minAutopilotScore,
      maxProjectsPerRun: blueprint.maxProjectsPerRun,
      maxEmailsPerRun: blueprint.maxEmailsPerRun,
      deliveryConfigured: isEmailDeliveryConfigured(),
    },
    plan: dailyQuotaRes.plan,
    planLimits: dailyQuotaRes.limits,
    dailyQuota: dailyQuotaRes.dailyEmailsSent,
    missingEmailLeadsCount: Number(missingEmailsRes.rows[0]?.count ?? 0),
    readyDraftsCount: draftStatsRes.rows[0]?.readyCount ?? 0,
    missingRecipientDraftsCount:
      draftStatsRes.rows[0]?.missingRecipientCount ?? 0,
    schedule: scheduleRes.rows[0] ?? null,
    recentRuns: lastRunRes.rows,
  });
}

export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    const { businessId } = await params;
    const access = await requireOwnedBusiness(businessId);
    if (!access.ok) {
      return NextResponse.json(
        { error: access.error },
        { status: access.status }
      );
    }

    let body: Record<string, unknown>;
    try {
      const parsed = await request.json();
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
      }
      body = parsed as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
    }

    const current = parseBusinessBlueprint(access.business.description);

    // Turning autoSendAuthorized ON requires explicit confirmation
    if (body.autoSendAuthorized === true && !current.autoSendAuthorized) {
      if (body.confirmed !== true) {
        return NextResponse.json(
          {
            error:
              "Explicit confirmation is required before authorizing automatic email sending.",
          },
          { status: 400 }
        );
      }
    }

    const nextMode: "FULL_AUTOPILOT" | "DRAFT_AND_NOTIFY" =
      body.autoSendAuthorized === true
        ? "FULL_AUTOPILOT"
        : body.autopilotMode === "FULL_AUTOPILOT" ||
            body.autopilotMode === "DRAFT_AND_NOTIFY"
          ? body.autopilotMode
          : current.autopilotMode;

    const updatedBlueprint = {
      ...current,
      ...(typeof body.autopilotEnabled === "boolean"
        ? { autopilotEnabled: body.autopilotEnabled }
        : {}),
      ...(body.autoSendAuthorized === true ? { autopilotEnabled: true } : {}),
      autopilotMode: nextMode,
      ...(typeof body.autoSendAuthorized === "boolean"
        ? { autoSendAuthorized: body.autoSendAuthorized }
        : {}),
      ...(typeof body.followUpEnabled === "boolean"
        ? { followUpEnabled: body.followUpEnabled }
        : {}),
    };

    const serialized = serializeBusinessBlueprint(updatedBlueprint);

    await pool.query(
      `UPDATE "business" SET "description" = $1 WHERE "id" = $2 AND "userId" = $3`,
      [serialized, access.business.id, access.user.id]
    );

    const nextRun = new Date();
    nextRun.setUTCDate(
      nextRun.getUTCDate() +
        (updatedBlueprint.autopilotFrequency === "DAILY" ? 1 : 7)
    );

    await pool.query(
      `
      INSERT INTO "discoverySchedule"
        ("businessId", "enabled", "frequency", "minNotifyScore", "nextRunAt", "updatedAt")
      VALUES ($1, $2, $3, $4, $5, NOW())
      ON CONFLICT ("businessId")
      DO UPDATE SET
        "enabled" = EXCLUDED."enabled",
        "nextRunAt" = CASE WHEN EXCLUDED."enabled" THEN COALESCE("discoverySchedule"."nextRunAt", EXCLUDED."nextRunAt") ELSE NULL END,
        "updatedAt" = NOW()
      `,
      [
        access.business.id,
        updatedBlueprint.autopilotEnabled,
        updatedBlueprint.autopilotFrequency,
        updatedBlueprint.minAutopilotScore,
        updatedBlueprint.autopilotEnabled ? nextRun.toISOString() : null,
      ]
    );

    await recordAuditLog({
      userId: access.user.id,
      businessId: access.business.id,
      action: "AUTOPILOT_SETTINGS_UPDATED",
      entityType: "Business",
      entityId: access.business.id,
      metadata: {
        autopilotEnabled: updatedBlueprint.autopilotEnabled,
        autopilotMode: updatedBlueprint.autopilotMode,
        autoSendAuthorized: updatedBlueprint.autoSendAuthorized,
        followUpEnabled: updatedBlueprint.followUpEnabled,
      },
    });

    return NextResponse.json({
      autopilot: {
        enabled: updatedBlueprint.autopilotEnabled,
        mode: updatedBlueprint.autopilotMode,
        autoSendAuthorized: updatedBlueprint.autoSendAuthorized,
        followUpEnabled: updatedBlueprint.followUpEnabled,
        followUpDurationDays: updatedBlueprint.followUpDurationDays,
        frequency: updatedBlueprint.autopilotFrequency,
        minAutopilotScore: updatedBlueprint.minAutopilotScore,
        maxProjectsPerRun: updatedBlueprint.maxProjectsPerRun,
        maxEmailsPerRun: updatedBlueprint.maxEmailsPerRun,
        deliveryConfigured: isEmailDeliveryConfigured(),
      },
    });
  } catch (error) {
    console.error("Failed to update autopilot settings:", error);
    return NextResponse.json(
      { error: "Failed to update autopilot settings" },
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
      enableAutoSend?: boolean;
      confirmed?: boolean;
    };

    // When the user explicitly clicks "Find & Send Emails Now", authorize Full Autopilot
    // so emails send live immediately instead of stopping as drafts.
    if (body.enableAutoSend === true && body.confirmed === true) {
      const current = parseBusinessBlueprint(access.business.description);
      if (!current.autoSendAuthorized || current.autopilotMode !== "FULL_AUTOPILOT") {
        const serialized = serializeBusinessBlueprint({
          ...current,
          autopilotEnabled: true,
          autopilotMode: "FULL_AUTOPILOT",
          autoSendAuthorized: true,
        });
        await pool.query(
          `UPDATE "business" SET "description" = $1 WHERE "id" = $2 AND "userId" = $3`,
          [serialized, access.business.id, access.user.id]
        );
      }
    }

    const summary = await runAutopilotForBusiness({
      businessId: access.business.id,
      userId: access.user.id,
      userEmail: access.user.email,
      userName: access.user.name,
      trigger: "MANUAL",
    });

    return NextResponse.json(summary, { status: 200 });
  } catch (error) {
    console.error("Manual AI Autopilot run failed:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "AI Autopilot run failed",
      },
      { status: 500 }
    );
  }
}
