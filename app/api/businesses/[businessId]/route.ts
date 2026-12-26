import { NextResponse } from "next/server";
import { recordAuditLog } from "@/src/lib/audit/log";
import { requireOwnedBusiness } from "@/src/lib/auth/require-business";
import {
  normalizeBlueprint,
  parseBusinessBlueprint,
  serializeBusinessBlueprint,
} from "@/src/lib/business/blueprint";
import { pool } from "@/src/lib/db/pool";

type RouteContext = {
  params: Promise<{ businessId: string }>;
};

function cleanList(value: unknown, maxItems = 50): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim();
    const key = trimmed.toLowerCase();
    if (
      trimmed &&
      trimmed.length <= 200 &&
      !seen.has(key) &&
      out.length < maxItems
    ) {
      seen.add(key);
      out.push(trimmed);
    }
  }
  return out;
}

export async function GET(_request: Request, { params }: RouteContext) {
  const { businessId } = await params;
  const access = await requireOwnedBusiness(businessId);
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const [productsRes, rulesRes, schedRes] = await Promise.all([
    pool.query(
      `SELECT "id", "name", "category", "description", "applications", "customerSegments" FROM "product" WHERE "businessId" = $1 ORDER BY "id" ASC`,
      [access.business.id]
    ),
    pool.query(
      `SELECT "id", "locations", "companyTypes", "projectTypes", "targetRoles", "keywords" FROM "targetRule" WHERE "businessId" = $1 LIMIT 1`,
      [access.business.id]
    ),
    pool.query(
      `SELECT "id", "enabled", "frequency", "minNotifyScore", "lastRunAt", "nextRunAt" FROM "discoverySchedule" WHERE "businessId" = $1 LIMIT 1`,
      [access.business.id]
    ),
  ]);

  return NextResponse.json({
    business: access.business,
    blueprint: parseBusinessBlueprint(access.business.description),
    products: productsRes.rows,
    targetRule: rulesRes.rows[0] ?? null,
    schedule: schedRes.rows[0] ?? null,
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

    const name =
      typeof body.name === "string" && body.name.trim()
        ? body.name.trim().slice(0, 200)
        : access.business.name;
    const location =
      typeof body.location === "string" && body.location.trim()
        ? body.location.trim().slice(0, 200)
        : access.business.location;
    const industry =
      typeof body.industry === "string" && body.industry.trim()
        ? body.industry.trim().slice(0, 200)
        : access.business.industry;
    const website =
      typeof body.website === "string"
        ? body.website.trim().slice(0, 500) || null
        : access.business.website;

    const existingBlueprint = parseBusinessBlueprint(access.business.description);
    const incomingBlueprint =
      body.blueprint &&
      typeof body.blueprint === "object" &&
      !Array.isArray(body.blueprint)
        ? (body.blueprint as Record<string, unknown>)
        : {};

    const mergedBlueprint = normalizeBlueprint({
      ...existingBlueprint,
      ...incomingBlueprint,
    });

    const serializedDescription = serializeBusinessBlueprint(mergedBlueprint);

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      const updatedBiz = await client.query(
        `
        UPDATE "business"
        SET
          "name" = $1,
          "location" = $2,
          "industry" = $3,
          "website" = $4,
          "description" = $5
        WHERE "id" = $6 AND "userId" = $7
        RETURNING *
        `,
        [
          name,
          location,
          industry,
          website,
          serializedDescription,
          access.business.id,
          access.user.id,
        ]
      );

      // Optional new products added during profile update
      if (Array.isArray(body.newProducts)) {
        for (const item of body.newProducts.slice(0, 10)) {
          if (!item || typeof item !== "object" || Array.isArray(item)) continue;
          const p = item as Record<string, unknown>;
          const prodName = typeof p.name === "string" ? p.name.trim() : "";
          if (!prodName) continue;
          await client.query(
            `
            INSERT INTO "product"
              ("businessId", "name", "category", "description", "applications", "customerSegments")
            VALUES ($1, $2, $3, $4, $5::text[], $6::text[])
            `,
            [
              access.business.id,
              prodName.slice(0, 200),
              typeof p.category === "string" && p.category.trim()
                ? p.category.trim().slice(0, 200)
                : industry,
              typeof p.description === "string" && p.description.trim()
                ? p.description.trim().slice(0, 5000)
                : null,
              cleanList(p.applications, 30),
              cleanList(p.customerSegments, 30),
            ]
          );
        }
      }

      if (
        body.targetRules &&
        typeof body.targetRules === "object" &&
        !Array.isArray(body.targetRules)
      ) {
        const tr = body.targetRules as Record<string, unknown>;
        const locations = cleanList(tr.locations, 50);
        const companyTypes = cleanList(tr.companyTypes, 50);
        const projectTypes = cleanList(tr.projectTypes, 50);
        const targetRoles = cleanList(tr.targetRoles, 50);
        const keywords = cleanList(tr.keywords, 50);

        await client.query(
          `
          INSERT INTO "targetRule"
            ("businessId", "locations", "companyTypes", "projectTypes", "targetRoles", "keywords")
          VALUES ($1, $2::text[], $3::text[], $4::text[], $5::text[], $6::text[])
          ON CONFLICT ("businessId")
          DO UPDATE SET
            "locations" = EXCLUDED."locations",
            "companyTypes" = EXCLUDED."companyTypes",
            "projectTypes" = EXCLUDED."projectTypes",
            "targetRoles" = EXCLUDED."targetRoles",
            "keywords" = EXCLUDED."keywords"
          `,
          [
            access.business.id,
            locations.length > 0 ? locations : [location],
            companyTypes,
            projectTypes,
            targetRoles,
            keywords,
          ]
        );
      }

      // Keep discoverySchedule synced with Autopilot blueprint settings
      const nextRunAt = new Date();
      nextRunAt.setUTCDate(
        nextRunAt.getUTCDate() +
          (mergedBlueprint.autopilotFrequency === "DAILY" ? 1 : 7)
      );

      await client.query(
        `
        INSERT INTO "discoverySchedule"
          ("businessId", "enabled", "frequency", "minNotifyScore", "nextRunAt")
        VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT ("businessId")
        DO UPDATE SET
          "enabled" = EXCLUDED."enabled",
          "frequency" = EXCLUDED."frequency",
          "minNotifyScore" = EXCLUDED."minNotifyScore",
          "nextRunAt" = COALESCE("discoverySchedule"."nextRunAt", EXCLUDED."nextRunAt"),
          "updatedAt" = NOW()
        `,
        [
          access.business.id,
          mergedBlueprint.autopilotEnabled,
          mergedBlueprint.autopilotFrequency,
          mergedBlueprint.minAutopilotScore,
          mergedBlueprint.autopilotEnabled ? nextRunAt.toISOString() : null,
        ]
      );

      await client.query("COMMIT");

      await recordAuditLog({
        userId: access.user.id,
        businessId: access.business.id,
        action: "BUSINESS_BLUEPRINT_UPDATED",
        entityType: "Business",
        entityId: access.business.id,
        metadata: {
          autopilotEnabled: mergedBlueprint.autopilotEnabled,
          autopilotMode: mergedBlueprint.autopilotMode,
          autoSendAuthorized: mergedBlueprint.autoSendAuthorized,
        },
      });

      return NextResponse.json({
        business: updatedBiz.rows[0],
        blueprint: mergedBlueprint,
      });
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error("Failed to update business blueprint:", error);
    return NextResponse.json(
      { error: "Failed to update business profile" },
      { status: 500 }
    );
  }
}
