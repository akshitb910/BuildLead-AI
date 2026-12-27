import { NextResponse } from "next/server";
import { recordAuditLog } from "@/src/lib/audit/log";
import { requireOwnedBusiness } from "@/src/lib/auth/require-business";
import { pickBestRecipient } from "@/src/lib/autopilot/run-autopilot";
import { parseBusinessBlueprint } from "@/src/lib/business/blueprint";
import { pool } from "@/src/lib/db/pool";
import {
  discoverIcpTargetBrands,
  findAndPersistStakeholderContacts,
  searchBrandDecisionMakers,
  type DiscoveredBusinessContact,
} from "@/src/lib/intelligence/find-contacts";
import { generateOutreachEmailDraft } from "@/src/lib/outreach/generate-email";
import {
  isEmailDeliveryConfigured,
  sendApprovedEmailDraft,
} from "@/src/lib/outreach/send-email";
import {
  buildWhatsAppClickToChatUrl,
  composeWhatsAppOutreachMessage,
  getWhatsAppProviderStatus,
} from "@/src/lib/outreach/whatsapp";
import { getUserDailyEmailQuota } from "@/src/lib/quotas/usage";
import {
  isValidEmailAddress,
  sanitizeHttpUrl,
} from "@/src/lib/security/validation";

export const maxDuration = 60;

type RouteContext = {
  params: Promise<{ businessId: string }>;
};

async function persistDirectBrandLead(params: {
  businessId: number;
  brandName: string;
  responsibility: string;
  location: string | null;
  fullName: string;
  role: string;
  email: string | null;
  phone: string | null;
  linkedinUrl: string | null;
  website: string | null;
  sourceUrl: string;
}): Promise<{ opportunityId: number; contactId: number; organizationId: number }> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // 1. Upsert Organization
    const existingOrg = await client.query<{ id: number }>(
      `SELECT "id" FROM "organization" WHERE lower(trim("name")) = lower(trim($1)) LIMIT 1`,
      [params.brandName]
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
          [params.brandName, params.website, params.location, params.responsibility]
        )
      ).rows[0].id;

    // 2. Upsert Contact + ContactSource
    const existingContact = params.email
      ? await client.query<{ id: number }>(
          `
          SELECT "id"
          FROM "contact"
          WHERE "organizationId" = $1
            AND lower(COALESCE("email", '')) = lower($2)
            AND lower(trim("fullName")) = lower(trim($3))
          LIMIT 1
          `,
          [organizationId, params.email, params.fullName]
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
        [
          organizationId,
          params.fullName,
          params.role,
          params.email,
          params.phone,
          params.linkedinUrl,
        ]
      );
      contactId = insertedContact.rows[0].id;

      await client.query(
        `
        INSERT INTO "contactSource" ("contactId", "url", "sourceType", "excerpt")
        VALUES ($1, $2, $3, $4)
        `,
        [
          contactId,
          params.sourceUrl,
          params.linkedinUrl
            ? "LINKEDIN_PUBLIC_SEARCH"
            : "BRAND_DECISION_MAKER_FINDER",
          `${params.fullName} (${params.role}) at ${params.brandName}`,
        ]
      );
    }

    // 3. Create or reuse Project & Opportunity for this direct Brand outreach
    const projectName = `${params.brandName} — ${params.responsibility}`.slice(
      0,
      200
    );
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
      [params.businessId, organizationId, projectName]
    );

    let opportunityId: number;
    if (existingOpp.rows[0]) {
      opportunityId = existingOpp.rows[0].id;
      await client.query(
        `UPDATE "opportunity" SET "contactId" = $1 WHERE "id" = $2 AND "businessId" = $3`,
        [contactId, opportunityId, params.businessId]
      );
    } else {
      const projRes = await client.query<{ id: number }>(
        `
        INSERT INTO "project"
          ("name", "description", "location", "projectType", "stage", "website", "confidenceScore")
        VALUES ($1, $2, $3, $4, 'Active Outreach', $5, 90)
        RETURNING "id"
        `,
        [
          projectName,
          `Direct B2B decision-maker outreach targeting ${params.fullName} (${params.role}) responsible for ${params.responsibility} at ${params.brandName}.`,
          params.location,
          params.responsibility,
          params.website,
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
          params.sourceUrl,
          `${params.brandName} — ${params.fullName} (${params.role})`,
          `Verified target contact: ${params.fullName}, ${params.role}${params.email ? ` (${params.email})` : ""}`,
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
          params.businessId,
          projectId,
          organizationId,
          contactId,
          JSON.stringify({
            reasons: [
              `Direct brand target: ${params.brandName}`,
              `Responsible person identified: ${params.fullName} (${params.role})`,
            ],
            unknowns: [],
            matchedProducts: [],
            matchedCustomerSegments: [],
            algorithm: "APOLLO_WATERFALL_FINDER_V2",
          }),
        ]
      );
      opportunityId = oppRes.rows[0].id;
    }

    await client.query("COMMIT");
    return { opportunityId, contactId, organizationId };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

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

    const blueprint = parseBusinessBlueprint(access.business.description);

    const [quota, contactsRes, missingCountRes] = await Promise.all([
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
        ORDER BY COALESCE(c."updatedAt", o."discoveredAt", o."createdAt") DESC, o."id" DESC
        LIMIT 40
        `,
        [access.business.id]
      ),
      pool.query<{ count: string }>(
        `
        SELECT COUNT(*)::text AS count
        FROM "opportunity" o
        LEFT JOIN "contact" c ON c."id" = o."contactId"
        WHERE o."businessId" = $1
          AND o."status" IN ('DISCOVERED', 'QUALIFIED')
          AND (c."email" IS NULL OR c."email" = '' OR lower(c."email") = 'recipient@example.com')
        `,
        [access.business.id]
      ),
    ]);

    const savedContacts = contactsRes.rows.map((row) => {
      const whatsappUrl = row.phone
        ? buildWhatsAppClickToChatUrl({
            phone: row.phone,
            defaultCountryCode: blueprint.whatsappDefaultCountryCode,
            message: composeWhatsAppOutreachMessage({
              recipientName: row.fullName,
              organizationName: row.organizationName,
              businessName: access.business.name,
              businessIndustry: access.business.industry,
              usp: blueprint.usp || null,
              salesOffer: blueprint.salesOffer || null,
              senderName: blueprint.senderName || access.user.name || access.business.name,
              senderEmail: access.user.email,
            }),
          })
        : null;
      return {
        ...row,
        whatsappUrl,
      };
    });

    return NextResponse.json({
      plan: quota.plan,
      planLimits: quota.limits,
      dailyQuota: quota.dailyEmailsSent,
      deliveryConfigured: isEmailDeliveryConfigured(),
      whatsappStatus: getWhatsAppProviderStatus(),
      autopilot: {
        enabled: blueprint.autopilotEnabled,
        mode: blueprint.autopilotMode,
        autoSendAuthorized: blueprint.autoSendAuthorized,
        worldwideDiscovery: blueprint.worldwideDiscovery,
        frequency: blueprint.autopilotFrequency,
      },
      missingEmailLeadsCount: Number(missingCountRes.rows[0]?.count ?? 0),
      savedContacts,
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
    const blueprint = parseBusinessBlueprint(access.business.description);

    // ACTION 1: Search LinkedIn + Official Website + @Domain + MX Verification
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

    // ACTION 2 (Apollo-style Zero-Manual-Entry): Auto-Find Responsible Person,
    // Verify Email via Waterfall, Draft Tailored Email, and Send Automatically
    if (action === "auto_find_and_send") {
      const brandName =
        typeof body.brandName === "string" ? body.brandName.trim() : "";
      const responsibility =
        typeof body.responsibility === "string" && body.responsibility.trim()
          ? body.responsibility.trim()
          : "Procurement & Purchase";
      const location =
        typeof body.location === "string" && body.location.trim()
          ? body.location.trim()
          : access.business.location || "India";
      const customNotes =
        typeof body.customNotes === "string" ? body.customNotes.trim() : "";
      const sendAllowed =
        body.confirmed === true ||
        (blueprint.autopilotMode === "FULL_AUTOPILOT" &&
          blueprint.autoSendAuthorized);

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

      const searchResult = await searchBrandDecisionMakers({
        brandName: brandName.slice(0, 160),
        responsibility: responsibility.slice(0, 160),
        location: location.slice(0, 120),
        targetRoles: rulesRes.rows[0]?.targetRoles ?? [],
      });

      const bestEmail = pickBestRecipient(searchResult.contacts);
      const selectedContact: DiscoveredBusinessContact | null =
        (bestEmail
          ? searchResult.contacts.find(
              (c) => c.email?.toLowerCase() === bestEmail
            )
          : null) ??
        searchResult.contacts[0] ??
        null;

      if (!selectedContact) {
        return NextResponse.json(
          {
            error: `No publicly indexed decision-maker or verified business email was found for "${brandName}" yet. Try adding a location or a broader department responsibility.`,
            searchResult,
          },
          { status: 404 }
        );
      }

      const targetEmail =
        bestEmail ||
        (selectedContact.email && isValidEmailAddress(selectedContact.email)
          ? selectedContact.email.trim().toLowerCase()
          : null);

      const safeLinkedin = sanitizeHttpUrl(selectedContact.linkedinUrl, 500);
      const safeWebsite = sanitizeHttpUrl(
        selectedContact.website || searchResult.officialWebsite,
        500
      );
      const safeSource =
        sanitizeHttpUrl(selectedContact.sourceUrl, 1000) ||
        safeLinkedin ||
        safeWebsite ||
        "https://buildlead.akshitb.com";

      const { opportunityId } = await persistDirectBrandLead({
        businessId: access.business.id,
        brandName: brandName.slice(0, 160),
        responsibility: responsibility.slice(0, 160),
        location: location.slice(0, 120),
        fullName: selectedContact.fullName.slice(0, 140),
        role: selectedContact.role.slice(0, 160),
        email: targetEmail,
        phone: selectedContact.phone?.slice(0, 50) ?? null,
        linkedinUrl: safeLinkedin,
        website: safeWebsite,
        sourceUrl: safeSource,
      });

      const roleNote = `Address ${selectedContact.fullName} (${selectedContact.role}) at ${brandName} specifically regarding ${responsibility}. ${customNotes}`.trim();
      const drafted = await generateOutreachEmailDraft({
        businessId: access.business.id,
        opportunityId,
        userId: access.user.id,
        userEmail: access.user.email,
        userName: blueprint.senderName || access.user.name,
        toEmail: targetEmail || undefined,
        tone: blueprint.brandVoice,
        customNotes: roleNote,
      });

      let sent = false;
      let messageId: string | null = null;
      let sendError: string | null = null;

      if (sendAllowed && targetEmail && isEmailDeliveryConfigured()) {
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
      } else if (!targetEmail) {
        sendError =
          "Responsible person saved and custom email drafted — no verified public email was published yet, so Autopilot queued automatic retry.";
      } else if (!sendAllowed) {
        sendError =
          "Responsible person found & email drafted. Authorize Auto-Send to deliver automatically.";
      }

      const refreshedQuota = await getUserDailyEmailQuota(access.user.id);

      return NextResponse.json(
        {
          action: "auto_find_and_send",
          opportunityId,
          contact: selectedContact,
          searchResult,
          email: {
            ...drafted.email,
            status: sent ? "SENT" : drafted.email.status,
          },
          sent,
          messageId,
          sendError,
          dailyQuota: refreshedQuota.dailyEmailsSent,
        },
        { status: 201 }
      );
    }

    // ACTION 3 (Apollo-style Bulk Waterfall Enrichment): Automatically enrich
    // existing leads missing emails and auto-send if Full Autopilot is authorized.
    if (action === "enrich_missing") {
      const autoSend =
        (body.confirmed === true && body.sendNow === true) ||
        (blueprint.autopilotMode === "FULL_AUTOPILOT" &&
          blueprint.autoSendAuthorized);
      const deliveryConfigured = isEmailDeliveryConfigured();
      let quotaRemaining = (await getUserDailyEmailQuota(access.user.id))
        .dailyEmailsSent.remaining;

      const missingRes = await pool.query<{
        id: number;
        projectName: string;
      }>(
        `
        SELECT o."id", p."name" AS "projectName"
        FROM "opportunity" o
        INNER JOIN "project" p ON p."id" = o."projectId"
        LEFT JOIN "contact" c ON c."id" = o."contactId"
        WHERE o."businessId" = $1
          AND o."status" IN ('DISCOVERED', 'QUALIFIED')
          AND (c."email" IS NULL OR c."email" = '' OR lower(c."email") = 'recipient@example.com')
        ORDER BY o."relevanceScore" DESC NULLS LAST, o."discoveredAt" DESC
        LIMIT 4
        `,
        [access.business.id]
      );

      const results: Array<{
        opportunityId: number;
        projectName: string;
        searchedCompany: string;
        emailFound: string | null;
        sent: boolean;
        note: string;
      }> = [];

      const started = Date.now();
      for (const lead of missingRes.rows) {
        if (Date.now() - started > 42_000) break;
        try {
          const found = await findAndPersistStakeholderContacts({
            businessId: access.business.id,
            opportunityId: lead.id,
            userId: access.user.id,
          });
          const bestEmail = pickBestRecipient(found.contactsFound);
          let sent = false;
          let note = bestEmail
            ? `Verified ${bestEmail}`
            : "No public email published yet";

          if (bestEmail) {
            const drafted = await generateOutreachEmailDraft({
              businessId: access.business.id,
              opportunityId: lead.id,
              userId: access.user.id,
              userEmail: access.user.email,
              userName: blueprint.senderName || access.user.name,
              toEmail: bestEmail,
              tone: blueprint.brandVoice,
              customNotes: blueprint.customOutreachDemands || undefined,
            });

            if (autoSend && deliveryConfigured && quotaRemaining > 0) {
              try {
                await sendApprovedEmailDraft({
                  businessId: access.business.id,
                  emailId: drafted.email.id,
                  userId: access.user.id,
                  confirmed: true,
                });
                sent = true;
                quotaRemaining = Math.max(0, quotaRemaining - 1);
                note = `Auto-emailed ${bestEmail}`;
              } catch (sendErr) {
                note = `Drafted for ${bestEmail} (${sendErr instanceof Error ? sendErr.message : "send paused"})`;
              }
            } else {
              note = `Found ${bestEmail} & saved custom draft`;
            }
          }

          results.push({
            opportunityId: lead.id,
            projectName: lead.projectName,
            searchedCompany: found.searchedCompany,
            emailFound: bestEmail,
            sent,
            note,
          });
        } catch (err) {
          results.push({
            opportunityId: lead.id,
            projectName: lead.projectName,
            searchedCompany: lead.projectName,
            emailFound: null,
            sent: false,
            note: err instanceof Error ? err.message : "Enrichment failed",
          });
        }
      }

      const refreshedQuota = await getUserDailyEmailQuota(access.user.id);
      return NextResponse.json({
        action: "enrich_missing",
        processed: results.length,
        emailsFound: results.filter((r) => Boolean(r.emailFound)).length,
        emailsSent: results.filter((r) => r.sent).length,
        results,
        dailyQuota: refreshedQuota.dailyEmailsSent,
      });
    }

    // ACTION 4 (Apollo-style ICP Account Discovery): Suggest fresh un-contacted target brands
    if (action === "suggest_targets") {
      const [rulesRes, existingOrgsRes] = await Promise.all([
        pool.query<{
          locations: string[];
          companyTypes: string[];
          targetRoles: string[];
          keywords: string[];
        }>(
          `SELECT "locations", "companyTypes", "targetRoles", "keywords" FROM "targetRule" WHERE "businessId" = $1 LIMIT 1`,
          [access.business.id]
        ),
        pool.query<{ name: string }>(
          `
          SELECT DISTINCT org."name"
          FROM "opportunity" o
          INNER JOIN "organization" org ON org."id" = o."organizationId"
          WHERE o."businessId" = $1
          LIMIT 80
          `,
          [access.business.id]
        ),
      ]);

      const rules = rulesRes.rows[0];
      const brands = await discoverIcpTargetBrands({
        businessName: access.business.name,
        industry: access.business.industry,
        location: access.business.location,
        companyTypes: rules?.companyTypes ?? [],
        locations: rules?.locations ?? [],
        targetRoles: rules?.targetRoles ?? [],
        keywords: rules?.keywords ?? [],
        existingOrganizations: existingOrgsRes.rows.map((r) => r.name),
      });

      return NextResponse.json({
        action: "suggest_targets",
        brands,
      });
    }

    // ACTION 5: Save Decision-Maker as Lead, Generate Customized Email & Optionally Send Live Immediately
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
      const linkedinUrl = sanitizeHttpUrl(contactInput.linkedinUrl, 500);
      const website = sanitizeHttpUrl(contactInput.website, 500);
      const sourceUrl =
        sanitizeHttpUrl(contactInput.sourceUrl, 1000) ||
        linkedinUrl ||
        website ||
        "https://buildlead.akshitb.com";

      if (sendNow && !confirmed) {
        return NextResponse.json(
          { error: "Explicit confirmation is required to send immediately." },
          { status: 400 }
        );
      }

      if (email && !isValidEmailAddress(email)) {
        return NextResponse.json(
          { error: "Please provide a valid recipient email address." },
          { status: 400 }
        );
      }

      if (sendNow && !email) {
        return NextResponse.json(
          {
            error:
              "Please provide a valid recipient email address before sending.",
          },
          { status: 400 }
        );
      }

      const { opportunityId } = await persistDirectBrandLead({
        businessId: access.business.id,
        brandName: brandName.slice(0, 160),
        responsibility: responsibility.slice(0, 160),
        location,
        fullName,
        role,
        email,
        phone,
        linkedinUrl,
        website,
        sourceUrl,
      });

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
