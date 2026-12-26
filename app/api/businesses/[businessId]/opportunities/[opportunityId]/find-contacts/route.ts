import { NextResponse } from "next/server";
import {
  parsePositiveInt,
  requireOwnedBusiness,
} from "@/src/lib/auth/require-business";
import { findAndPersistStakeholderContacts } from "@/src/lib/intelligence/find-contacts";

type RouteContext = {
  params: Promise<{ businessId: string; opportunityId: string }>;
};

export async function POST(
  request: Request,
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

    let targetCompany: string | undefined;
    try {
      const body = (await request.json()) as Record<string, unknown>;
      if (typeof body?.companyName === "string" && body.companyName.trim()) {
        targetCompany = body.companyName.trim().slice(0, 200);
      }
    } catch {
      // Optional body
    }

    const result = await findAndPersistStakeholderContacts({
      businessId: access.business.id,
      opportunityId: oppId,
      userId: access.user.id,
      targetCompany,
    });

    return NextResponse.json(result);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Contact discovery failed";
    const status = message.includes("FIRECRAWL_API_KEY")
      ? 503
      : message.includes("not found")
        ? 404
        : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
