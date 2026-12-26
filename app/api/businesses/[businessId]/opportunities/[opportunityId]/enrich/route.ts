import { NextResponse } from "next/server";
import {
  parsePositiveInt,
  requireOwnedBusiness,
} from "@/src/lib/auth/require-business";
import { enrichOpportunityIntelligence } from "@/src/lib/intelligence/enrich-opportunity";

type RouteContext = {
  params: Promise<{ businessId: string; opportunityId: string }>;
};

export async function POST(
  _request: Request,
  { params }: RouteContext
) {
  try {
    const { businessId, opportunityId } = await params;
    const access = await requireOwnedBusiness(businessId);
    if (!access.ok) {
      return NextResponse.json(
        { error: access.error },
        { status: access.status }
      );
    }

    const oppId = parsePositiveInt(opportunityId);
    if (!oppId) {
      return NextResponse.json(
        { error: "Invalid opportunity ID" },
        { status: 400 }
      );
    }

    const intelligence = await enrichOpportunityIntelligence({
      businessId: access.business.id,
      opportunityId: oppId,
      userId: access.user.id,
    });

    return NextResponse.json({ intelligence });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to enrich opportunity";
    const status = message.includes("quota")
      ? 429
      : message.includes("not found")
        ? 404
        : 500;
    console.error("Enrichment error:", error);
    return NextResponse.json({ error: message }, { status });
  }
}
