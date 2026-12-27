import { NextResponse } from "next/server";
import { recordAuditLog } from "@/src/lib/audit/log";
import {
  parsePositiveInt,
  requireOwnedBusiness,
} from "@/src/lib/auth/require-business";
import { pool } from "@/src/lib/db/pool";

import {
  isValidEmailAddress,
  sanitizeHttpUrl,
} from "@/src/lib/security/validation";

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

    let body: Record<string, unknown>;
    try {
      const parsed = await request.json();
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return NextResponse.json({ error: "Invalid contact data" }, { status: 400 });
      }
      body = parsed as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
    }

    const organizationName =
      typeof body.organizationName === "string"
        ? body.organizationName.trim()
        : "";
    const fullName =
      typeof body.fullName === "string" ? body.fullName.trim() : "";
    const role = typeof body.role === "string" ? body.role.trim().slice(0, 160) || null : null;
    const email =
      typeof body.email === "string" ? body.email.trim().toLowerCase() || null : null;
    const phone =
      typeof body.phone === "string" ? body.phone.trim().slice(0, 50) || null : null;
    const linkedinUrl = sanitizeHttpUrl(body.linkedinUrl, 500);
    const sourceUrl = sanitizeHttpUrl(body.sourceUrl, 1000);
    const organizationIndustry =
      typeof body.organizationIndustry === "string"
        ? body.organizationIndustry.trim().slice(0, 120) || null
        : null;

    if (!organizationName || organizationName.length > 200) {
      return NextResponse.json(
        { error: "Organization / company name is required" },
        { status: 400 }
      );
    }

    if (!fullName || fullName.length > 200) {
      return NextResponse.json(
        { error: "Contact full name is required" },
        { status: 400 }
      );
    }

    if (email && !isValidEmailAddress(email)) {
      return NextResponse.json(
        { error: "Please provide a valid email address" },
        { status: 400 }
      );
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      const oppCheck = await client.query<{ id: number }>(
        `SELECT "id" FROM "opportunity" WHERE "id" = $1 AND "businessId" = $2 LIMIT 1`,
        [oppId, access.business.id]
      );
      if (!oppCheck.rows[0]) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          { error: "Opportunity not found" },
          { status: 404 }
        );
      }

      // Upsert / reuse Organization by normalized name
      const existingOrg = await client.query<{ id: number }>(
        `SELECT "id" FROM "organization" WHERE lower(trim("name")) = lower(trim($1)) LIMIT 1`,
        [organizationName]
      );

      const organizationId =
        existingOrg.rows[0]?.id ??
        (
          await client.query<{ id: number }>(
            `
            INSERT INTO "organization" ("name", "industry")
            VALUES ($1, $2)
            RETURNING "id"
            `,
            [organizationName, organizationIndustry]
          )
        ).rows[0].id;

      const nameParts = fullName.split(/\s+/);
      const firstName = nameParts[0] || null;
      const lastName = nameParts.length > 1 ? nameParts.slice(1).join(" ") : null;

      const contactRes = await client.query(
        `
        INSERT INTO "contact"
          ("organizationId", "firstName", "lastName", "fullName", "role", "email", "phone", "linkedinUrl")
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        RETURNING *
        `,
        [
          organizationId,
          firstName,
          lastName,
          fullName,
          role,
          email,
          phone,
          linkedinUrl,
        ]
      );

      const contact = contactRes.rows[0];

      if (sourceUrl) {
        try {
          const parsedUrl = new URL(sourceUrl);
          if (parsedUrl.protocol === "http:" || parsedUrl.protocol === "https:") {
            await client.query(
              `
              INSERT INTO "contactSource" ("contactId", "url", "sourceType")
              VALUES ($1, $2, 'USER_VERIFIED')
              `,
              [contact.id, parsedUrl.toString()]
            );
          }
        } catch {
          // Ignore malformed optional source URL
        }
      }

      // Link organization & primary contact to the opportunity
      await client.query(
        `
        UPDATE "opportunity"
        SET "organizationId" = $1, "contactId" = $2
        WHERE "id" = $3 AND "businessId" = $4
        `,
        [organizationId, contact.id, oppId, access.business.id]
      );

      await client.query("COMMIT");

      await recordAuditLog({
        userId: access.user.id,
        businessId: access.business.id,
        action: "CONTACT_LINKED",
        entityType: "Contact",
        entityId: contact.id,
        metadata: { opportunityId: oppId, organizationId },
      });

      return NextResponse.json(
        { organizationId, contact },
        { status: 201 }
      );
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error("Failed to link contact:", error);
    return NextResponse.json(
      { error: "Failed to save stakeholder contact" },
      { status: 500 }
    );
  }
}
