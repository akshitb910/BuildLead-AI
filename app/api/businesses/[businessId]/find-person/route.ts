import { NextResponse } from "next/server";
import { recordAuditLog } from "@/src/lib/audit/log";
import { requireOwnedBusiness } from "@/src/lib/auth/require-business";
import { parseBusinessBlueprint } from "@/src/lib/business/blueprint";
import { pool } from "@/src/lib/db/pool";
import { searchBrandDecisionMakers } from "@/src/lib/intelligence/find-contacts";
import { generateOutreachEmailDraft } from "@/src/lib/outreach/generate-email";
import {
  isEmailDeliveryConfigured,
  sendApprovedEmailDraft,
} from "@/src/lib/outreach/send-email";
import { getUserDailyEmailQuota } from "@/src/lib/quotas/usage";

type RouteContext = {
  params: Promise<{ businessId: string }>;
};

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const { businessId } = await params;
    const access = await requireOwnedBusiness(businessId);
    if (!access.ok) {
      return NextResponse.json(
        { error: access.error },
        { status: access.status }
      );
    }

    const [quota, contactsRes] = await Promise.all([
      getUserDailyEmailQuota(access.user.id),
      pool.query<{
        contactId: number;
        opportunityId: number;
        organizationName: string;
        fullName: string;
        role: string | null;
        email: string | null;
        phone: string | null;
        linkedinUrl: string | null;
        website: string | null;
        opportunityStatus: string;
        emailsSent: number;
        repliesCount: number;
        lastSentAt: string | null;
      }>(
        `
        SELECT
          c."id" AS "contactId",
          o."id" AS "opportunityId",
          COALESCE(org."name", p."name") AS "organizationName",
          c."fullName",
          c."role",
          c."email",
          c."phone",
          c."linkedinUrl",
          org."website",
          o."status" AS "opportunityStatus",
          (
            SELECT COUNT(*)::int FROM "email" e
            WHERE e."opportunityId" = o."id" AND e."status" = 'SENT'
          ) AS "emailsSent",
          (
            SELECT COUNT(*)::int
            FROM "emailReply" r
            INNER JOIN "email" e ON e."id" = r."emailId"
            WHERE e."opportunityId" = o."id"
          ) AS "repliesCount",
          (
            SELECT MAX(COALESCE(e."sentAt", e."createdAt"))
            FROM "email" e
            WHERE e."opportunityId" = o."id" AND e."status" = 'SENT'
          ) AS "lastSentAt"
        FROM "opportunity" o
        INNER JOIN "contact" c ON c."id" = o."contactId"
        INNER JOIN "project" p ON p."id" = o."projectId"
        LEFT JOIN "organization" org ON org."id" = COALESCE(o."organizationId", c."organizationId")
        WHERE o."businessId" = $1
        ORDER BY o."updatedAt" DESC NULLS LAST, o."id" DESC
        LIMIT 40
        `,
        [access.business.id]
      ),
    ]);

    return NextResponse.json({
      plan: quota.plan,
      planLimits: quota.limits,
      dailyQuota: quota.dailyEmailsSent,
      deliveryConfigured: isEmailDeliveryConfigured(),
      savedContacts: contactsRes.rows,
    });
  } catch (error) {
    console.error("Failed to load saved decision-makers:", error);
    return NextResponse.json(
      { error: "Failed to load saved decision-makers" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request, { params }: RouteContext) {
  try {
    const { businessId } = await params;
    const access = await requireOwnedBusiness(businessId);
    if (!access.ok) {
      return NextResponse.json(
        { error: access.error },
        { status: access.status }
      );
    }

    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const action = typeof body.action === "string" ? body.action : "search";

    // ACTION 1: Search LinkedIn + Official Website + Web for Responsible Decision-Makers
    if (action === "search") {
      const brandName =
        typeof body.brandName === "string" ? body.brandName.trim() : "";
      const responsibility =
        typeof body.responsibility === "string"
          ? body.responsibility.trim()
          : "";
      const location =
        typeof body.location === "string" ? body.location.trim() : "";

      if (!brandName || brandName.length < 2) {
        return NextResponse.json(
          { error: "Please enter a brand or company name." },
          { status: 400 }
        );
      }

      const rulesRes = await pool.query<{ targetRoles: string[] }>(
        `SELECT "targetRoles" FROM "targetRule" WHERE "businessId" = $1 LIMIT 1`,
        [access.business.id]
      );

      const result = await searchBrandDecisionMakers({
        brandName: brandName.slice(0, 160),
        responsibility: (responsibility || "Procurement").slice(0, 160),
        location: location ? location.slice(0, 120) : undefined,
        targetRoles: rulesRes.rows[0]?.targetRoles ?? [],
      });

      await recordAuditLog({
        userId: access.user.id,
        businessId: access.business.id,
        action: "BRAND_DECISION_MAKER_SEARCH",
        entityType: "Business",
        entityId: access.business.id,
        metadata: {
          brandName,
          responsibility,
          contactsFound: result.contacts.length,
          emailsFound: result.verifiedEmailsFound.length,
        },
      });

      return NextResponse.json({
        ...result,
        deliveryConfigured: isEmailDeliveryConfigured(),
      });
    }

    // ACTION 2: Save Decision-Maker as Lead, Generate Customized Email & Optionally Send Live Immediately
    if (action === "outreach") {
      const brandName =
        typeof body.brandName === "string" ? body.brandName.trim() : "";
      const responsibility =
        typeof body.responsibility === "string" && body.responsibility.trim()
          ? body.responsibility.trim()
          : "Vendor & Partnership Inquiry";
      const location =
        typeof body.location === "string" && body.location.trim()
          ? body.location.trim()
          : null;
      const sendNow = Boolean(body.sendNow);
      const confirmed = Boolean(body.confirmed);
      const customNotes =
        typeof body.customNotes === "string" ? body.customNotes.trim() : "";

      const contactInput =
        body.contact &&
        typeof body.contact === "object" &&
        !Array.isArray(body.contact)
          ? (body.contact as Record<string, unknown>)
          : null;

      if (!brandName || !contactInput) {
        return NextResponse.json(
          { error: "Brand name and contact details are required." },
          { status: 400 }
        );
      }

      const fullName =
        typeof contactInput.fullName === "string" && contactInput.fullName.trim()
          ? contactInput.fullName.trim().slice(0, 140)
          : `${brandName} Decision Maker`;
      const role =
        typeof contactInput.role === "string" && contactInput.role.trim()
          ? contactInput.role.trim().slice(0, 160)
          : responsibility;
      const email =
        typeof contactInput.email === "string" && contactInput.email.trim()
          ? contactInput.email.trim().toLowerCase().slice(0, 200)
          : null;
      const phone =
        typeof contactInput.phone === "string" && contactInput.phone.trim()
          ? contactInput.phone.trim().slice(0, 50)
          : null;
      const linkedinUrl =
        typeof contactInput.linkedinUrl === "string" &&
        contactInput.linkedinUrl.trim()
          ? contactInput.linkedinUrl.trim().slice(0, 500)
          : null;
      const website =
        typeof contactInput.website === "string" && contactInput.website.trim()
          ? contactInput.website.trim().slice(0, 500)
          : null;
      const sourceUrl =
        typeof contactInput.sourceUrl === "string" &&
        contactInput.sourceUrl.trim()
          ? contactInput.sourceUrl.trim().slice(0, 1000)
          : linkedinUrl || website || "https://buildlead.akshitb.com";

      if (sendNow && !confirmed) {
        return NextResponse.json(
          { error: "Explicit confirmation is required to send immediately." },
          { status: 400 }
        );
      }

      if (sendNow && (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
        return NextResponse.json(
          {
            error:
              "Please provide a valid recipient email address before sending.",
          },
          { status: 400 }
        );
      }

      const client = await pool.connect();
      let opportunityId: number;

      try {
        await client.query("BEGIN");

        // 1. Upsert Organization
        const existingOrg = await client.query<{ id: number }>(
          `SELECT "id" FROM "organization" WHERE lower(trim("name")) = lower(trim($1)) LIMIT 1`,
          [brandName]
        );
        const organizationId =
          existingOrg.rows[0]?.id ??
          (
            await client.query<{ id: number }>(
              `
              INSERT INTO "organization" ("name", "website", "location", "industry")
              VALUES ($1, $2, $3, $4)
              RETURNING "id"
              `,
              [brandName, website, location, responsibility]
            )
          ).rows[0].id;

        // 2. Upsert Contact + ContactSource
        const existingContact = email
          ? await client.query<{ id: number }>(
              `
              SELECT "id"
              FROM "contact"
              WHERE "organizationId" = $1
                AND lower(COALESCE("email", '')) = lower($2)
                AND lower(trim("fullName")) = lower(trim($3))
              LIMIT 1
              `,
              [organizationId, email, fullName]
            )
          : { rows: [] as Array<{ id: number }> };

        let contactId = existingContact.rows[0]?.id ?? null;
        if (!contactId) {
          const insertedContact = await client.query<{ id: number }>(
            `
            INSERT INTO "contact"
              ("organizationId", "fullName", "role", "email", "phone", "linkedinUrl")
            VALUES ($1, $2, $3, $4, $5, $6)
            RETURNING "id"
            `,
            [organizationId, fullName, role, email, phone, linkedinUrl]
          );
          contactId = insertedContact.rows[0].id;

          await client.query(
            `
            INSERT INTO "contactSource" ("contactId", "url", "sourceType", "excerpt")
            VALUES ($1, $2, $3, $4)
            `,
            [
              contactId,
              sourceUrl,
              linkedinUrl ? "LINKEDIN_PUBLIC_SEARCH" : "BRAND_DECISION_MAKER_FINDER",
              `${fullName} (${role}) at ${brandName}`,
            ]
          );
        }

        // 3. Create or reuse Project & Opportunity for this direct Brand outreach
        const projectName = `${brandName} — ${responsibility}`.slice(0, 200);
        const existingOpp = await client.query<{ id: number }>(
          `
          SELECT o."id"
          FROM "opportunity" o
          INNER JOIN "project" p ON p."id" = o."projectId"
          WHERE o."businessId" = $1
            AND o."organizationId" = $2
            AND lower(trim(p."name")) = lower(trim($3))
          LIMIT 1
          `,
          [access.business.id, organizationId, projectName]
        );

        if (existingOpp.rows[0]) {
          opportunityId = existingOpp.rows[0].id;
          await client.query(
            `UPDATE "opportunity" SET "contactId" = $1 WHERE "id" = $2`,
            [contactId, opportunityId]
          );
        } else {
          const projRes = await client.query<{ id: number }>(
            `
            INSERT INTO "project"
              ("name", "description", "location", "projectType", "stage", "website", "confidenceScore")
            VALUES ($1, $2, $3, $4, 'Tendering', $5, 90)
            RETURNING "id"
            `,
            [
              projectName,
              `Direct B2B decision-maker outreach targeting ${fullName} (${role}) responsible for ${responsibility} at ${brandName}.`,
              location,
              responsibility,
              website,
            ]
          );

          const projectId = projRes.rows[0].id;
          await client.query(
            `
            INSERT INTO "projectSource" ("projectId", "url", "title", "sourceType", "excerpt")
            VALUES ($1, $2, $3, 'BRAND_DECISION_MAKER_FINDER', $4)
            `,
            [
              projectId,
              sourceUrl,
              `${brandName} — ${fullName} (${role})`,
              `Verified target contact: ${fullName}, ${role}${email ? ` (${email})` : ""}`,
            ]
          );

          const oppRes = await client.query<{ id: number }>(
            `
            INSERT INTO "opportunity"
              ("businessId", "projectId", "organizationId", "contactId", "status", "relevanceScore", "qualificationReason")
            VALUES ($1, $2, $3, $4, 'QUALIFIED', 88, $5)
            RETURNING "id"
            `,
            [
              access.business.id,
              projectId,
              organizationId,
              contactId,
              JSON.stringify({
                reasons: [
                  `Direct brand target: ${brandName}`,
                  `Responsible person identified: ${fullName} (${role})`,
                ],
                unknowns: [],
                matchedProducts: [],
                matchedCustomerSegments: [],
                algorithm: "BRAND_PERSON_FINDER_V1",
              }),
            ]
          );
          opportunityId = oppRes.rows[0].id;
        }

        await client.query("COMMIT");
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      } finally {
        client.release();
      }

      // 4. Generate Customized AI Email tailored to this person + full Business Blueprint
      const blueprint = parseBusinessBlueprint(access.business.description);
      const roleNote = `Address ${fullName} (${role}) at ${brandName} specifically regarding ${responsibility}. ${customNotes}`.trim();

      const drafted = await generateOutreachEmailDraft({
        businessId: access.business.id,
        opportunityId,
        userId: access.user.id,
        userEmail: access.user.email,
        userName: blueprint.senderName || access.user.name,
        toEmail: email || undefined,
        tone: blueprint.brandVoice,
        customNotes: roleNote,
      });

      let sent = false;
      let messageId: string | null = null;
      let sendError: string | null = null;

      if (sendNow && confirmed) {
        try {
          const sendRes = await sendApprovedEmailDraft({
            businessId: access.business.id,
            emailId: drafted.email.id,
            userId: access.user.id,
            confirmed: true,
          });
          sent = sendRes.sent;
          messageId = sendRes.messageId;
        } catch (err) {
          sendError =
            err instanceof Error ? err.message : "Failed to send email";
        }
      }

      const refreshedQuota = await getUserDailyEmailQuota(access.user.id);

      return NextResponse.json(
        {
          opportunityId,
          email: {
            ...drafted.email,
            status: sent ? "SENT" : drafted.email.status,
          },
          modelUsed: drafted.modelUsed,
          sent,
          messageId,
          sendError,
          dailyQuota: refreshedQuota.dailyEmailsSent,
        },
        { status: 201 }
      );
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (error) {
    console.error("Brand person finder failed:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Decision-maker search failed",
      },
      { status: 500 }
    );
  }
}
