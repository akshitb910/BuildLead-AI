import { NextResponse } from "next/server";
import { recordAuditLog } from "@/src/lib/audit/log";
import { requireOwnedBusiness } from "@/src/lib/auth/require-business";
import { pool } from "@/src/lib/db/pool";
import {
  scoreOpportunity,
  type MatchingProduct,
  type MatchingProject,
  type MatchingRules,
} from "@/src/lib/matching/score-opportunity";

type RouteContext = {
  params: Promise<{ businessId: string }>;
};

type OpportunityRow = MatchingProject & {
  id: number;
};

type TargetRuleRow = MatchingRules;

export async function POST(
  _request: Request,
  { params }: RouteContext
) {
  const { businessId } = await params;
  const access = await requireOwnedBusiness(businessId);

  if (!access.ok) {
    return NextResponse.json(
      { error: access.error },
      { status: access.status }
    );
  }

  const id = access.business.id;
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Lock the business row to prevent concurrent matching races
    await client.query(
      `SELECT "id" FROM "business" WHERE "id" = $1 FOR UPDATE`,
      [id]
    );

    // Load products including configured applications AND customerSegments
    const productResult = await client.query<MatchingProduct>(
      `
      SELECT
        "id",
        "name",
        "category",
        "description",
        "applications",
        "customerSegments"
      FROM "product"
      WHERE "businessId" = $1
      `,
      [id]
    );

    // Load saved target preferences
    const rulesResult = await client.query<TargetRuleRow>(
      `
      SELECT
        "locations",
        "projectTypes",
        "keywords",
        "companyTypes"
      FROM "targetRule"
      WHERE "businessId" = $1
      LIMIT 1
      `,
      [id]
    );

    const rules: MatchingRules = rulesResult.rows[0] ?? {
      locations: [],
      projectTypes: [],
      keywords: [],
      companyTypes: [],
    };

    // Load this business's opportunities and projects
    const opportunityResult = await client.query<OpportunityRow>(
      `
      SELECT
        o."id",
        p."name",
        p."description",
        p."location",
        p."projectType",
        p."stage"
      FROM "opportunity" o
      INNER JOIN "project" p
        ON p."id" = o."projectId"
      WHERE o."businessId" = $1
      ORDER BY o."id"
      `,
      [id]
    );

    const results = [];

    for (const opportunity of opportunityResult.rows) {
      const match = scoreOpportunity(
        {
          name: opportunity.name,
          description: opportunity.description,
          location: opportunity.location,
          projectType: opportunity.projectType,
          stage: opportunity.stage,
        },
        productResult.rows,
        rules
      );

      const reason = JSON.stringify({
        reasons: match.reasons,
        unknowns: match.unknowns,
        matchedPoints: match.matchedPoints,
        availablePoints: match.availablePoints,
        matchedProducts: match.matchedProducts,
        matchedCustomerSegments: match.matchedCustomerSegments,
        algorithm: match.algorithm,
      });

      await client.query(
        `
        UPDATE "opportunity"
        SET
          "relevanceScore" = $1,
          "qualificationReason" = $2
        WHERE "id" = $3
          AND "businessId" = $4
        `,
        [match.score, reason, opportunity.id, id]
      );

      results.push({
        opportunityId: opportunity.id,
        ...match,
      });
    }

    await client.query("COMMIT");

    await recordAuditLog({
      userId: access.user.id,
      businessId: id,
      action: "OPPORTUNITIES_MATCHED",
      entityType: "Business",
      entityId: id,
      metadata: {
        processed: results.length,
        algorithm: "RULE_BASED_V2",
      },
    });

    return NextResponse.json({
      businessId: id,
      processed: results.length,
      results,
    });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Opportunity matching failed:", error);

    return NextResponse.json(
      { error: "Failed to match opportunities" },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}