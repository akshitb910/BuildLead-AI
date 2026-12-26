import { NextResponse } from "next/server";
import { recordAuditLog } from "@/src/lib/audit/log";
import {
  parsePositiveInt,
  requireOwnedBusiness,
} from "@/src/lib/auth/require-business";
import { pool } from "@/src/lib/db/pool";

type RouteContext = {
  params: Promise<{ businessId: string; productId: string }>;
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

export async function PATCH(
  request: Request,
  { params }: RouteContext
) {
  try {
    const { businessId, productId } = await params;
    const access = await requireOwnedBusiness(businessId);
    if (!access.ok) {
      return NextResponse.json(
        { error: access.error },
        { status: access.status }
      );
    }

    const id = parsePositiveInt(productId);
    if (!id) {
      return NextResponse.json(
        { error: "Invalid product ID" },
        { status: 400 }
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
      UPDATE "product"
      SET
        "name" = $1,
        "category" = $2,
        "description" = $3,
        "applications" = $4::text[],
        "customerSegments" = $5::text[]
      WHERE "id" = $6 AND "businessId" = $7
      RETURNING *
      `,
      [
        input.name.trim(),
        typeof input.category === "string"
          ? input.category.trim() || null
          : null,
        typeof input.description === "string"
          ? input.description.trim() || null
          : null,
        applications,
        customerSegments,
        id,
        access.business.id,
      ]
    );

    if (result.rowCount === 0) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    await recordAuditLog({
      userId: access.user.id,
      businessId: access.business.id,
      action: "PRODUCT_UPDATED",
      entityType: "Product",
      entityId: id,
    });

    return NextResponse.json({ product: result.rows[0] });
  } catch (error) {
    console.error("Failed to update product:", error);
    return NextResponse.json(
      { error: "Failed to update product" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  { params }: RouteContext
) {
  try {
    const { businessId, productId } = await params;
    const access = await requireOwnedBusiness(businessId);
    if (!access.ok) {
      return NextResponse.json(
        { error: access.error },
        { status: access.status }
      );
    }

    const id = parsePositiveInt(productId);
    if (!id) {
      return NextResponse.json(
        { error: "Invalid product ID" },
        { status: 400 }
      );
    }

    const result = await pool.query(
      `
      DELETE FROM "product"
      WHERE "id" = $1 AND "businessId" = $2
      RETURNING "id", "name"
      `,
      [id, access.business.id]
    );

    if (result.rowCount === 0) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    await recordAuditLog({
      userId: access.user.id,
      businessId: access.business.id,
      action: "PRODUCT_DELETED",
      entityType: "Product",
      entityId: id,
      metadata: { name: result.rows[0].name },
    });

    return NextResponse.json({ deleted: true, id });
  } catch (error) {
    console.error("Failed to delete product:", error);
    return NextResponse.json(
      { error: "Failed to delete product" },
      { status: 500 }
    );
  }
}
