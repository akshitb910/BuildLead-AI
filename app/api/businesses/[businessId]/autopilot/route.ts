import { NextResponse } from "next/server";
import { requireOwnedBusiness } from "@/src/lib/auth/require-business";
import { runAutopilotForBusiness } from "@/src/lib/autopilot/run-autopilot";
import { parseBusinessBlueprint } from "@/src/lib/business/blueprint";
import { pool } from "@/src/lib/db/pool";
import { isEmailDeliveryConfigured } from "@/src/lib/outreach/send-email";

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

  const [lastRunRes, scheduleRes] = await Promise.all([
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
  ]);

  return NextResponse.json({
    autopilot: {
      enabled: blueprint.autopilotEnabled,
      mode: blueprint.autopilotMode,
      autoSendAuthorized: blueprint.autoSendAuthorized,
      frequency: blueprint.autopilotFrequency,
      minAutopilotScore: blueprint.minAutopilotScore,
      maxProjectsPerRun: blueprint.maxProjectsPerRun,
      maxEmailsPerRun: blueprint.maxEmailsPerRun,
      deliveryConfigured: isEmailDeliveryConfigured(),
    },
    schedule: scheduleRes.rows[0] ?? null,
    recentRuns: lastRunRes.rows,
  });
}

export async function POST(_request: Request, { params }: RouteContext) {
  try {
    const { businessId } = await params;
    const access = await requireOwnedBusiness(businessId);
    if (!access.ok) {
      return NextResponse.json(
        { error: access.error },
        { status: access.status }
      );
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
