import { NextResponse } from "next/server";
import { recordAuditLog } from "@/src/lib/audit/log";
import { requireOwnedBusiness } from "@/src/lib/auth/require-business";
import { pool } from "@/src/lib/db/pool";

type RouteContext = {
  params: Promise<{ businessId: string }>;
};

export function computeNextRunAt(frequency: "DAILY" | "WEEKLY", from = new Date()): Date {
  const next = new Date(from.getTime());
  if (frequency === "DAILY") {
    next.setUTCDate(next.getUTCDate() + 1);
  } else {
    next.setUTCDate(next.getUTCDate() + 7);
  }
  return next;
}

export async function GET(
  _request: Request,
  { params }: RouteContext
) {
  try {
    const { businessId } = await params;
    const access = await requireOwnedBusiness(businessId);
    if (!access.ok) {
      return NextResponse.json(
        { error: access.error },
        { status: access.status }
      );
    }

    try {
      const res = await pool.query(
        `
        SELECT "id", "businessId", "enabled", "frequency", "minNotifyScore", "lastRunAt", "nextRunAt"
        FROM "discoverySchedule"
        WHERE "businessId" = $1
        LIMIT 1
        `,
        [access.business.id]
      );

      return NextResponse.json({
        schedule: res.rows[0] ?? {
          businessId: access.business.id,
          enabled: false,
          frequency: "WEEKLY",
          minNotifyScore: 70,
          lastRunAt: null,
          nextRunAt: null,
        },
      });
    } catch {
      return NextResponse.json({
        schedule: {
          businessId: access.business.id,
          enabled: false,
          frequency: "WEEKLY",
          minNotifyScore: 70,
          lastRunAt: null,
          nextRunAt: null,
        },
      });
    }
  } catch (error) {
    console.error("Failed to fetch discovery schedule:", error);
    return NextResponse.json(
      { error: "Failed to load discovery schedule" },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: Request,
  { params }: RouteContext
) {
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

    const enabled = Boolean(body.enabled);
    const frequency =
      typeof body.frequency === "string" &&
      body.frequency.toUpperCase() === "DAILY"
        ? "DAILY"
        : "WEEKLY";
    const minNotifyScore =
      typeof body.minNotifyScore === "number" &&
      Number.isFinite(body.minNotifyScore)
        ? Math.min(100, Math.max(0, Math.round(body.minNotifyScore)))
        : 70;

    const nextRunAt = enabled ? computeNextRunAt(frequency).toISOString() : null;

    const res = await pool.query(
      `
      INSERT INTO "discoverySchedule"
        ("businessId", "enabled", "frequency", "minNotifyScore", "nextRunAt", "updatedAt")
      VALUES ($1, $2, $3, $4, $5, NOW())
      ON CONFLICT ("businessId")
      DO UPDATE SET
        "enabled" = EXCLUDED."enabled",
        "frequency" = EXCLUDED."frequency",
        "minNotifyScore" = EXCLUDED."minNotifyScore",
        "nextRunAt" = EXCLUDED."nextRunAt",
        "updatedAt" = NOW()
      RETURNING *
      `,
      [access.business.id, enabled, frequency, minNotifyScore, nextRunAt]
    );

    await recordAuditLog({
      userId: access.user.id,
      businessId: access.business.id,
      action: "DISCOVERY_SCHEDULE_UPDATED",
      entityType: "DiscoverySchedule",
      entityId: res.rows[0].id,
      metadata: { enabled, frequency, minNotifyScore },
    });

    return NextResponse.json({ schedule: res.rows[0] });
  } catch (error) {
    console.error("Failed to save discovery schedule:", error);
    return NextResponse.json(
      { error: "Failed to save discovery schedule" },
      { status: 500 }
    );
  }
}
