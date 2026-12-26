import { NextResponse } from "next/server";
import { recordAuditLog } from "@/src/lib/audit/log";
import { requireOwnedBusiness } from "@/src/lib/auth/require-business";
import {
  getBusinessSummaryText,
  parseBusinessBlueprint,
  serializeBusinessBlueprint,
} from "@/src/lib/business/blueprint";
import { pool } from "@/src/lib/db/pool";

type RouteContext = {
  params: Promise<{ businessId: string }>;
};

type TargetRules = {
  locations: string[];
  companyTypes: string[];
  projectTypes: string[];
  targetRoles: string[];
  keywords: string[];
};

const fields: (keyof TargetRules)[] = [
  "locations",
  "companyTypes",
  "projectTypes",
  "targetRoles",
  "keywords",
];

// Retrieve the business's targeting profile AND detailed business brief.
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

    const result = await pool.query(
      `
      SELECT *
      FROM "targetRule"
      WHERE "businessId" = $1
      LIMIT 1
      `,
      [access.business.id]
    );

    const blueprint = parseBusinessBlueprint(access.business.description);

    return NextResponse.json({
      business: {
        id: access.business.id,
        name: access.business.name,
        industry: access.business.industry,
        location: access.business.location,
        website: access.business.website,
        description:
          blueprint.primaryGoal ||
          getBusinessSummaryText(access.business.description),
      },
      targetRules: result.rows[0] ?? null,
    });
  } catch (error) {
    console.error("Failed to load target rules:", error);
    return NextResponse.json(
      { error: "Failed to load target rules" },
      { status: 500 }
    );
  }
}

// Create or update the targeting profile AND optionally update the business requirement brief.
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

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { error: "Invalid targeting details" },
        { status: 400 }
      );
    }

    const input = body as Record<string, unknown>;
    const rules = {} as TargetRules;

    for (const field of fields) {
      const value = input[field];
      if (
        !Array.isArray(value) ||
        value.length > 50 ||
        !value.every(
          (item: unknown) =>
            typeof item === "string" &&
            item.trim().length > 0 &&
            item.length <= 200
        )
      ) {
        return NextResponse.json(
          { error: `Invalid ${field}` },
          { status: 400 }
        );
      }

      rules[field] = [
        ...new Set((value as string[]).map((item) => item.trim())),
      ];
    }

    const result = await pool.query(
      `
      INSERT INTO "targetRule"
        (
          "businessId",
          "locations",
          "companyTypes",
          "projectTypes",
          "targetRoles",
          "keywords"
        )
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
        access.business.id,
        rules.locations,
        rules.companyTypes,
        rules.projectTypes,
        rules.targetRoles,
        rules.keywords,
      ]
    );

    if (typeof input.businessBrief === "string") {
      const existingBlueprint = parseBusinessBlueprint(
        access.business.description
      );
      const updatedSerialized = serializeBusinessBlueprint({
        ...existingBlueprint,
        primaryGoal: input.businessBrief.trim().slice(0, 1500),
      });

      await pool.query(
        `
        UPDATE "business"
        SET "description" = $1
        WHERE "id" = $2 AND "userId" = $3
        `,
        [updatedSerialized, access.business.id, access.user.id]
      );
    }

    await recordAuditLog({
      userId: access.user.id,
      businessId: access.business.id,
      action: "CLIENT_ICP_UPDATED",
      entityType: "TargetRule",
      entityId: result.rows[0]?.id ?? null,
    });

    return NextResponse.json(
      { targetRules: result.rows[0] },
      { status: 200 }
    );
  } catch (error) {
    console.error("Failed to save target rules:", error);
    return NextResponse.json(
      { error: "Failed to save target rules" },
      { status: 500 }
    );
  }
}