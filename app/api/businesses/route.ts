import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { recordAuditLog } from "@/src/lib/audit/log";
import { getUserByEmail } from "@/src/lib/auth/sync-user";
import { pool } from "@/src/lib/db/pool";

function cleanList(value: unknown, maxItems = 40): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim();
    const key = trimmed.toLowerCase();
    if (trimmed && trimmed.length <= 200 && !seen.has(key) && out.length < maxItems) {
      seen.add(key);
      out.push(trimmed);
    }
  }
  return out;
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

    // Combine USP + exact requirement brief + budget/stage preferences into a crisp business description
    const baseDesc =
      typeof body.description === "string" ? body.description.trim() : "";
    const exactGoal =
      typeof body.exactGoal === "string" ? body.exactGoal.trim() : "";
    const dealSize =
      typeof body.dealSize === "string" ? body.dealSize.trim() : "";
    const preferredStages = cleanList(body.preferredStages, 10);

    const descriptionParts = [
      baseDesc,
      exactGoal ? `Exact Client Requirement: ${exactGoal}` : "",
      dealSize ? `Target Project / Deal Size: ${dealSize}` : "",
      preferredStages.length > 0
        ? `Preferred Project Stages: ${preferredStages.join(", ")}`
        : "",
    ].filter(Boolean);

    const combinedDescription =
      descriptionParts.length > 0
        ? descriptionParts.join("\n\n").slice(0, 5000)
        : null;

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      const businessRes = await client.query(
        `
        INSERT INTO "business" ("userId", "name", "website", "description", "location", "industry")
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING *
        `,
        [user.id, name, website, combinedDescription, location, industry]
      );

      const business = businessRes.rows[0];

      // Optional flagship product created atomically during detailed onboarding
      let product = null;
      if (body.product && typeof body.product === "object" && !Array.isArray(body.product)) {
        const p = body.product as Record<string, unknown>;
        const prodName = typeof p.name === "string" ? p.name.trim() : "";
        if (prodName) {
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
          product = prodRes.rows[0];
        }
      }

      // Optional detailed Client ICP / TargetRule saved atomically
      let targetRule = null;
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

        if (
          locations.length > 0 ||
          companyTypes.length > 0 ||
          projectTypes.length > 0 ||
          targetRoles.length > 0 ||
          keywords.length > 0
        ) {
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
      }

      await client.query("COMMIT");

      await recordAuditLog({
        userId: user.id,
        businessId: business.id,
        action: "BUSINESS_ONBOARDED",
        entityType: "Business",
        entityId: business.id,
        metadata: {
          hasProduct: Boolean(product),
          hasTargetRule: Boolean(targetRule),
        },
      });

      return NextResponse.json(
        { ...business, product, targetRule },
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