import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { recordAuditLog } from "@/src/lib/audit/log";
import { getUserByEmail } from "@/src/lib/auth/sync-user";
import {
  normalizeBlueprint,
  parseBusinessBlueprint,
  serializeBusinessBlueprint,
  type BusinessBlueprint,
} from "@/src/lib/business/blueprint";
import { pool } from "@/src/lib/db/pool";
import {
  buildTimeBucketIdempotencyKey,
  enqueueBackgroundJob,
} from "@/src/lib/jobs/queue";
import {
  getBusinessSubscription,
  getUserEffectivePlan,
} from "@/src/lib/quotas/usage";

function cleanList(value: unknown, maxItems = 40): string[] {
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

/**
 * Returns the user's businesses (up to their plan's maxBusinesses: 1 / 2 / 4),
 * active plan limits, and detailed Blueprint for the requested (or primary) business.
 */
export async function GET(request: Request) {
  try {
    const session = await auth();
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const user = await getUserByEmail(session.user.email);
    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 403 });
    }

    const url = new URL(request.url);
    const requestedBizId = Number(url.searchParams.get("businessId") || "0");

    const [bizRes, userPlan] = await Promise.all([
      pool.query<{
        id: number;
        name: string;
        website: string | null;
        description: string | null;
        location: string;
        industry: string;
        createdAt: string;
      }>(
        `
        SELECT "id", "name", "website", "description", "location", "industry", "createdAt"
        FROM "business"
        WHERE "userId" = $1
        ORDER BY "createdAt" ASC, "id" ASC
        `,
        [user.id]
      ),
      getUserEffectivePlan(user.id),
    ]);

    const businesses = bizRes.rows;
    const selectedBusiness =
      (requestedBizId > 0
        ? businesses.find((b) => b.id === requestedBizId)
        : null) ??
      businesses[0] ??
      null;

    if (!selectedBusiness) {
      return NextResponse.json({
        business: null,
        businesses: [],
        blueprint: null,
        products: [],
        targetRule: null,
        schedule: null,
        subscription: null,
        plan: userPlan.plan,
        planLimits: userPlan.limits,
        canAddBusiness: true,
      });
    }

    const [productsRes, rulesRes, schedRes, subscription] = await Promise.all([
      pool.query(
        `
        SELECT "id", "name", "category", "description", "applications", "customerSegments"
        FROM "product"
        WHERE "businessId" = $1
        ORDER BY "id" ASC
        `,
        [selectedBusiness.id]
      ),
      pool.query(
        `
        SELECT "id", "locations", "companyTypes", "projectTypes", "targetRoles", "keywords"
        FROM "targetRule"
        WHERE "businessId" = $1
        LIMIT 1
        `,
        [selectedBusiness.id]
      ),
      pool.query(
        `
        SELECT "id", "enabled", "frequency", "minNotifyScore", "lastRunAt", "nextRunAt"
        FROM "discoverySchedule"
        WHERE "businessId" = $1
        LIMIT 1
        `,
        [selectedBusiness.id]
      ),
      getBusinessSubscription(selectedBusiness.id),
    ]);

    const blueprint = parseBusinessBlueprint(selectedBusiness.description);

    return NextResponse.json({
      business: selectedBusiness,
      businesses,
      blueprint,
      products: productsRes.rows,
      targetRule: rulesRes.rows[0] ?? null,
      schedule: schedRes.rows[0] ?? null,
      subscription,
      plan: userPlan.plan,
      planLimits: userPlan.limits,
      canAddBusiness: businesses.length < userPlan.limits.maxBusinesses,
    });
  } catch (error) {
    console.error("Failed to fetch business profile:", error);
    return NextResponse.json(
      { error: "Failed to load business profile" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const session = await auth();

    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const user = await getUserByEmail(session.user.email);

    if (!user) {
      return NextResponse.json(
        { error: "User account not found" },
        { status: 403 }
      );
    }

    // Enforce plan-based business limit (Starter: 1, Growth Pro: 2, Scale Enterprise: 4)
    const userPlan = await getUserEffectivePlan(user.id);
    if (userPlan.businessCount >= userPlan.limits.maxBusinesses) {
      return NextResponse.json(
        {
          error: `Your ${userPlan.limits.displayName} plan allows up to ${userPlan.limits.maxBusinesses} business${
            userPlan.limits.maxBusinesses === 1 ? "" : "es"
          } (${userPlan.limits.dailyEmailLimit} emails/day). Upgrade to Growth Pro (2 businesses · 50 emails/day) or Scale Enterprise (4 businesses · 100 emails/day) to add more.`,
          maxBusinesses: userPlan.limits.maxBusinesses,
          plan: userPlan.plan,
        },
        { status: 409 }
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

    if (
      typeof body.name !== "string" ||
      !body.name.trim() ||
      typeof body.location !== "string" ||
      !body.location.trim() ||
      typeof body.industry !== "string" ||
      !body.industry.trim()
    ) {
      return NextResponse.json(
        { error: "Business name, location, and industry are required" },
        { status: 400 }
      );
    }

    const name = body.name.trim().slice(0, 200);
    const location = body.location.trim().slice(0, 200);
    const industry = body.industry.trim().slice(0, 200);
    const website =
      typeof body.website === "string" && body.website.trim()
        ? body.website.trim().slice(0, 500)
        : null;

    const rawBlueprint =
      body.blueprint &&
      typeof body.blueprint === "object" &&
      !Array.isArray(body.blueprint)
        ? (body.blueprint as Record<string, unknown>)
        : {};

    const blueprint: BusinessBlueprint = normalizeBlueprint({
      ...rawBlueprint,
      usp:
        typeof rawBlueprint.usp === "string" && rawBlueprint.usp.trim()
          ? rawBlueprint.usp
          : typeof body.description === "string"
            ? body.description
            : "",
      primaryGoal:
        typeof rawBlueprint.primaryGoal === "string" &&
        rawBlueprint.primaryGoal.trim()
          ? rawBlueprint.primaryGoal
          : typeof body.exactGoal === "string"
            ? body.exactGoal
            : "",
      dealSize:
        typeof rawBlueprint.dealSize === "string" && rawBlueprint.dealSize.trim()
          ? rawBlueprint.dealSize
          : typeof body.dealSize === "string"
            ? body.dealSize
            : "",
      preferredStages:
        Array.isArray(rawBlueprint.preferredStages) &&
        rawBlueprint.preferredStages.length > 0
          ? rawBlueprint.preferredStages
          : cleanList(body.preferredStages, 10),
      senderName:
        typeof rawBlueprint.senderName === "string" &&
        rawBlueprint.senderName.trim()
          ? rawBlueprint.senderName
          : user.name || name,
    });

    const serializedDescription = serializeBusinessBlueprint(blueprint);

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      // Re-verify count inside transaction to prevent concurrent race
      const txCountRes = await client.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM "business" WHERE "userId" = $1`,
        [user.id]
      );
      if (Number(txCountRes.rows[0]?.count ?? 0) >= userPlan.limits.maxBusinesses) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          {
            error: `Business limit reached (${userPlan.limits.maxBusinesses} on ${userPlan.limits.displayName} plan). Upgrade your subscription to add another business.`,
          },
          { status: 409 }
        );
      }

      const businessRes = await client.query(
        `
        INSERT INTO "business" ("userId", "name", "website", "description", "location", "industry")
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING *
        `,
        [user.id, name, website, serializedDescription, location, industry]
      );

      const business = businessRes.rows[0];

      const rawProducts: Array<Record<string, unknown>> = [];
      if (Array.isArray(body.products)) {
        for (const item of body.products.slice(0, 10)) {
          if (item && typeof item === "object" && !Array.isArray(item)) {
            rawProducts.push(item as Record<string, unknown>);
          }
        }
      } else if (
        body.product &&
        typeof body.product === "object" &&
        !Array.isArray(body.product)
      ) {
        rawProducts.push(body.product as Record<string, unknown>);
      }

      const createdProducts = [];
      for (const p of rawProducts) {
        const prodName = typeof p.name === "string" ? p.name.trim() : "";
        if (!prodName) continue;
        const prodRes = await client.query(
          `
          INSERT INTO "product"
            ("businessId", "name", "category", "description", "applications", "customerSegments")
          VALUES ($1, $2, $3, $4, $5::text[], $6::text[])
          RETURNING *
          `,
          [
            business.id,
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
        createdProducts.push(prodRes.rows[0]);
      }

      let targetRule = null;
      const rawTargetRules =
        (body.targetRules &&
        typeof body.targetRules === "object" &&
        !Array.isArray(body.targetRules)
          ? body.targetRules
          : null) ??
        (body.targetRule &&
        typeof body.targetRule === "object" &&
        !Array.isArray(body.targetRule)
          ? body.targetRule
          : null);

      if (rawTargetRules) {
        const tr = rawTargetRules as Record<string, unknown>;
        const locations = cleanList(tr.locations, 50);
        const companyTypes = cleanList(tr.companyTypes, 50);
        const projectTypes = cleanList(tr.projectTypes, 50);
        const targetRoles = cleanList(tr.targetRoles, 50);
        const keywords = cleanList(tr.keywords, 50);

        const ruleRes = await client.query(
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
          RETURNING *
          `,
          [
            business.id,
            locations.length > 0 ? locations : [location],
            companyTypes,
            projectTypes,
            targetRoles,
            keywords,
          ]
        );
        targetRule = ruleRes.rows[0];
      }

      // Start immediately (nextRunAt = NOW()) so new businesses don't wait 1+ hour
      const immediateRunAt = new Date();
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
          "nextRunAt" = EXCLUDED."nextRunAt",
          "updatedAt" = NOW()
        `,
        [
          business.id,
          blueprint.autopilotEnabled,
          "EVERY_30_MIN",
          blueprint.minAutopilotScore,
          blueprint.autopilotEnabled ? immediateRunAt.toISOString() : null,
        ]
      );

      // Sync subscription row to the user's active plan
      await client.query(
        `
        INSERT INTO "subscription" ("businessId", "plan", "status")
        VALUES ($1, $2, 'ACTIVE')
        ON CONFLICT ("businessId") DO NOTHING
        `,
        [business.id, userPlan.plan]
      );

      await client.query("COMMIT");

      // Immediately enqueue a high-priority background discovery job so hands-free mode starts right away
      if (blueprint.autopilotEnabled) {
        await enqueueBackgroundJob({
          businessId: business.id,
          userId: user.id,
          jobType: "DISCOVERY",
          idempotencyKey: buildTimeBucketIdempotencyKey({
            jobType: "DISCOVERY",
            businessId: business.id,
            bucketMinutes: 15,
          }),
          priority: 25,
          maxAttempts: 4,
        }).catch(() => undefined);
      }

      await recordAuditLog({
        userId: user.id,
        businessId: business.id,
        action: "BUSINESS_BLUEPRINT_CREATED",
        entityType: "Business",
        entityId: business.id,
        metadata: {
          plan: userPlan.plan,
          productsCount: createdProducts.length,
          hasTargetRule: Boolean(targetRule),
          autopilotEnabled: blueprint.autopilotEnabled,
        },
      });

      return NextResponse.json(
        {
          ...business,
          business,
          blueprint,
          products: createdProducts,
          product: createdProducts[0] ?? null,
          targetRule,
        },
        { status: 201 }
      );
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error("Failed to create business:", error);

    return NextResponse.json(
      { error: "Failed to create business" },
      { status: 500 }
    );
  }
}