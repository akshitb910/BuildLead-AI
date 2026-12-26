import { NextResponse } from "next/server";
import { requireOwnedBusiness } from "@/src/lib/auth/require-business";
import { pool } from "@/src/lib/db/pool";
import { buildCsvDocument } from "@/src/lib/export/csv";

type RouteContext = {
  params: Promise<{ businessId: string }>;
};

export async function GET(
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

    const { searchParams } = new URL(request.url);
    const statusFilter = (searchParams.get("status") || "ALL").toUpperCase();
    const minScoreRaw = Number(searchParams.get("minScore") || "0");
    const minScore = Number.isFinite(minScoreRaw) ? minScoreRaw : 0;

    const result = await pool.query<{
      id: number;
      status: string;
      relevanceScore: number | null;
      qualificationReason: string | null;
      discoveredAt: string;
      projectName: string;
      projectLocation: string | null;
      projectType: string | null;
      projectStage: string | null;
      estimatedBudget: string | null;
      timeline: string | null;
      organizationName: string | null;
      contactName: string | null;
      contactRole: string | null;
      contactEmail: string | null;
      contactPhone: string | null;
      sourceUrl: string | null;
    }>(
      `
      SELECT
        o."id",
        o."status",
        o."relevanceScore",
        o."qualificationReason",
        o."discoveredAt",
        p."name" AS "projectName",
        p."location" AS "projectLocation",
        p."projectType" AS "projectType",
        p."stage" AS "projectStage",
        p."estimatedBudget" AS "estimatedBudget",
        p."timeline" AS "timeline",
        org."name" AS "organizationName",
        c."fullName" AS "contactName",
        c."role" AS "contactRole",
        c."email" AS "contactEmail",
        c."phone" AS "contactPhone",
        s."url" AS "sourceUrl"
      FROM "opportunity" o
      INNER JOIN "project" p ON p."id" = o."projectId"
      LEFT JOIN "organization" org ON org."id" = o."organizationId"
      LEFT JOIN "contact" c ON c."id" = o."contactId"
      LEFT JOIN LATERAL (
        SELECT "url"
        FROM "projectSource"
        WHERE "projectId" = p."id"
        ORDER BY "retrievedAt" DESC, "id" DESC
        LIMIT 1
      ) s ON TRUE
      WHERE o."businessId" = $1
        AND ($2 = 'ALL' OR o."status" = $2)
        AND ($3 <= 0 OR COALESCE(o."relevanceScore", 0) >= $3)
      ORDER BY o."relevanceScore" DESC NULLS LAST, o."discoveredAt" DESC
      `,
      [access.business.id, statusFilter, minScore]
    );

    const headers = [
      "Opportunity ID",
      "Project Name",
      "Status",
      "Match Score (%)",
      "Matched Customer Segments",
      "Matched Products",
      "Location",
      "Project Type",
      "Stage",
      "Estimated Budget",
      "Timeline",
      "Organization",
      "Contact Name",
      "Contact Role",
      "Contact Email",
      "Contact Phone",
      "Source URL",
      "Discovered At",
    ];

    const rows = result.rows.map((row) => {
      let segments = "";
      let matchedProds = "";
      if (row.qualificationReason) {
        try {
          const parsed = JSON.parse(row.qualificationReason) as {
            matchedCustomerSegments?: string[];
            matchedProducts?: Array<{ productName: string }>;
          };
          if (Array.isArray(parsed.matchedCustomerSegments)) {
            segments = parsed.matchedCustomerSegments.join("; ");
          }
          if (Array.isArray(parsed.matchedProducts)) {
            matchedProds = parsed.matchedProducts
              .map((p) => p.productName)
              .join("; ");
          }
        } catch {
          // Ignore legacy text
        }
      }

      return [
        row.id,
        row.projectName,
        row.status,
        row.relevanceScore ?? "",
        segments,
        matchedProds,
        row.projectLocation ?? "",
        row.projectType ?? "",
        row.projectStage ?? "",
        row.estimatedBudget ?? "",
        row.timeline ?? "",
        row.organizationName ?? "",
        row.contactName ?? "",
        row.contactRole ?? "",
        row.contactEmail ?? "",
        row.contactPhone ?? "",
        row.sourceUrl ?? "",
        row.discoveredAt ? new Date(row.discoveredAt).toISOString() : "",
      ];
    });

    const csv = buildCsvDocument(headers, rows);
    const safeSlug = access.business.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || `business-${access.business.id}`;

    return new Response(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="buildlead-${safeSlug}-leads.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("Failed to export CSV:", error);
    return NextResponse.json(
      { error: "Failed to export opportunities CSV" },
      { status: 500 }
    );
  }
}
