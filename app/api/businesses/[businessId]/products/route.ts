import { NextResponse } from "next/server";
import { recordAuditLog } from "@/src/lib/audit/log";
import { requireOwnedBusiness } from "@/src/lib/auth/require-business";
import { pool } from "@/src/lib/db/pool";
import { getBusinessUsageSummary } from "@/src/lib/quotas/usage";

type RouteContext = {
  params: Promise<{ businessId: string }>;
};

function validateStringList(
  value: unknown,
  maxItems: number
): string[] | null {
  if (value == null) return [];
  if (!Array.isArray(value) || value.length > maxItems) return null;

  const cleaned: string[] = [];
  const seen = new Set<string>();

  for (const item of value) {
    if (
      typeof item !== "string" ||
      item.trim().length === 0 ||
      item.length > 200
    ) {
      return null;
    }
    const trimmed = item.trim();
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      cleaned.push(trimmed);
    }
  }

  return cleaned;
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

    const result = await pool.query(
      `
      SELECT
        "id",
        "businessId",
        "name",
        "category",
        "description",
        "applications",
        "customerSegments",
        "createdAt"
      FROM "product"
      WHERE "businessId" = $1
      ORDER BY "createdAt" DESC, "id" DESC
      `,
      [access.business.id]
    );

    return NextResponse.json({ products: result.rows });
  } catch (error) {
    console.error("Failed to fetch products:", error);
    return NextResponse.json(
      { error: "Failed to fetch products" },
      { status: 500 }
    );
  }
}

export async function POST(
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

    const usage = await getBusinessUsageSummary(
      access.business.id,
      access.user.id
    );
    if (usage.products.exceeded) {
      return NextResponse.json(
        {
          error: `Product limit reached (${usage.products.used}/${usage.products.limit} on ${usage.plan} plan).`,
        },
        { status: 429 }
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
        { error: "Invalid product details" },
        { status: 400 }
      );
    }

    const input = body as Record<string, unknown>;
    const applications = validateStringList(input.applications, 30);
    const customerSegments = validateStringList(input.customerSegments, 30);

    if (
      typeof input.name !== "string" ||
      !input.name.trim() ||
      input.name.length > 200 ||
      (input.category != null &&
        (typeof input.category !== "string" || input.category.length > 200)) ||
      (input.description != null &&
        (typeof input.description !== "string" ||
          input.description.length > 5000)) ||
      applications === null ||
      customerSegments === null
    ) {
      return NextResponse.json(
        { error: "Invalid product details" },
        { status: 400 }
      );
    }

    const result = await pool.query(
      `
      INSERT INTO "product"
        ("businessId", "name", "category", "description", "applications", "customerSegments")
      VALUES ($1, $2, $3, $4, $5::text[], $6::text[])
      RETURNING *
      `,
      [
        access.business.id,
        input.name.trim(),
        typeof input.category === "string"
          ? input.category.trim() || null
          : null,
        typeof input.description === "string"
          ? input.description.trim() || null
          : null,
        applications,
        customerSegments,
      ]
    );

    const created = result.rows[0];

    await recordAuditLog({
      userId: access.user.id,
      businessId: access.business.id,
      action: "PRODUCT_CREATED",
      entityType: "Product",
      entityId: created.id,
      metadata: {
        name: created.name,
        applicationsCount: applications.length,
        customerSegmentsCount: customerSegments.length,
      },
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    console.error("Failed to create product:", error);

    return NextResponse.json(
      { error: "Failed to create product" },
      { status: 500 }
    );
  }
}