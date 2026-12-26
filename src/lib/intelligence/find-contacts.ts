import { recordAuditLog } from "@/src/lib/audit/log";
import { pool } from "@/src/lib/db/pool";
import { cleanMarkdownText } from "@/src/lib/discovery/parse-project";
import { isFirecrawlConfigured, searchWeb } from "@/src/lib/firecrawl/client";

export type DiscoveredBusinessContact = {
  organizationName: string;
  fullName: string;
  role: string;
  email: string | null;
  phone: string | null;
  linkedinUrl: string | null;
  website: string | null;
  sourceUrl: string;
};

const IGNORED_EMAIL_DOMAINS = new Set([
  "example.com",
  "sentry.io",
  "wixpress.com",
  "w3.org",
  "schema.org",
  "cloudflare.com",
]);

const IGNORED_EMAIL_PREFIXES = [
  "noreply",
  "no-reply",
  "donotreply",
  "mailer-daemon",
  "postmaster",
  "abuse",
  "privacy",
  "gdpr",
  "legal",
];

function inferRoleFromEmail(email: string): { fullName: string; role: string } {
  const local = email.split("@")[0].toLowerCase();
  if (local.includes("procure") || local.includes("vendor") || local.includes("purchase") || local.includes("tender")) {
    return { fullName: "Procurement Desk", role: "Procurement / Vendor Empanelment" };
  }
  if (local.includes("project") || local.includes("develop") || local.includes("design")) {
    return { fullName: "Projects Office", role: "Project Management & Development" };
  }
  if (local.includes("sales") || local.includes("business") || local.includes("partner") || local.includes("bd")) {
    return { fullName: "Business Development Desk", role: "Commercial & Partnerships" };
  }
  return { fullName: "Corporate Contact Desk", role: "Official Business Contact" };
}

function scoreEmailPriority(email: string): number {
  const local = email.split("@")[0].toLowerCase();
  if (local.includes("procure") || local.includes("purchase") || local.includes("vendor") || local.includes("tender")) {
    return 100;
  }
  if (local.includes("project") || local.includes("commercial") || local.includes("business")) {
    return 80;
  }
  if (local.includes("sales") || local.includes("contact") || local.includes("info")) {
    return 60;
  }
  return 40;
}

/**
 * Extracts published business emails, phone numbers, and LinkedIn links
 * verbatim from scraped public webpage text. Never fabricates contact info.
 */
export function extractPublishedContactsFromText(params: {
  text: string;
  sourceUrl: string;
  organizationName: string;
}): DiscoveredBusinessContact[] {
  const cleaned = cleanMarkdownText(params.text);

  const emailMatches =
    cleaned.match(/\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,10}\b/g) ?? [];

  const validEmails = [...new Set(emailMatches.map((e) => e.toLowerCase()))]
    .filter((email) => {
      const [local, domain] = email.split("@");
      if (!local || !domain) return false;
      if (IGNORED_EMAIL_DOMAINS.has(domain)) return false;
      if (/\.(png|jpg|jpeg|svg|webp|gif|css|js)$/i.test(domain)) return false;
      if (IGNORED_EMAIL_PREFIXES.some((prefix) => local.startsWith(prefix))) {
        return false;
      }
      return true;
    })
    .sort((a, b) => scoreEmailPriority(b) - scoreEmailPriority(a))
    .slice(0, 4);

  const phoneMatches =
    cleaned.match(
      /(?:\+91[\s-]?|\+1[\s-]?|\+\d{1,3}[\s-])?(?:\(?\d{2,4}\)?[\s-]?)?\d{3,5}[\s-]?\d{4,5}\b/g
    ) ?? [];
  const validPhone =
    phoneMatches
      .map((p) => p.trim())
      .find((p) => {
        const digits = p.replace(/\D/g, "");
        return digits.length >= 10 && digits.length <= 13;
      }) ?? null;

  const linkedinMatch =
    params.text.match(/https?:\/\/(?:www\.)?linkedin\.com\/(?:company|in)\/[a-zA-Z0-9_-]+/i)?.[0] ??
    null;

  let website: string | null = null;
  try {
    const parsed = new URL(params.sourceUrl);
    website = `${parsed.protocol}//${parsed.hostname}`;
  } catch {
    website = null;
  }

  if (validEmails.length === 0) {
    if (!validPhone && !linkedinMatch) {
      return [];
    }
    return [
      {
        organizationName: params.organizationName,
        fullName: `${params.organizationName} Office`,
        role: "Published Business Contact",
        email: null,
        phone: validPhone,
        linkedinUrl: linkedinMatch,
        website,
        sourceUrl: params.sourceUrl,
      },
    ];
  }

  return validEmails.map((email, index) => {
    const inferred = inferRoleFromEmail(email);
    return {
      organizationName: params.organizationName,
      fullName: inferred.fullName,
      role: inferred.role,
      email,
      phone: index === 0 ? validPhone : null,
      linkedinUrl: index === 0 ? linkedinMatch : null,
      website,
      sourceUrl: params.sourceUrl,
    };
  });
}

export async function findAndPersistStakeholderContacts(params: {
  businessId: number;
  opportunityId: number;
  userId: number;
  targetCompany?: string;
}): Promise<{
  searchedCompany: string;
  contactsFound: DiscoveredBusinessContact[];
  linkedContactId: number | null;
}> {
  if (!isFirecrawlConfigured()) {
    throw new Error(
      "FIRECRAWL_API_KEY is not configured. Add it in environment variables to run automated contact discovery."
    );
  }

  const oppRes = await pool.query<{
    opportunityId: number;
    organizationId: number | null;
    contactId: number | null;
    organizationName: string | null;
    projectName: string;
    projectLocation: string | null;
    extractedMetadata: {
      stakeholders?: Array<{ name: string; role: string }>;
    } | null;
  }>(
    `
    SELECT
      o."id" AS "opportunityId",
      o."organizationId",
      o."contactId",
      org."name" AS "organizationName",
      p."name" AS "projectName",
      p."location" AS "projectLocation",
      p."extractedMetadata"
    FROM "opportunity" o
    INNER JOIN "project" p ON p."id" = o."projectId"
    LEFT JOIN "organization" org ON org."id" = o."organizationId"
    WHERE o."id" = $1 AND o."businessId" = $2
    LIMIT 1
    `,
    [params.opportunityId, params.businessId]
  );

  const opp = oppRes.rows[0];
  if (!opp) {
    throw new Error("Opportunity not found");
  }

  const rulesRes = await pool.query<{ targetRoles: string[] }>(
    `SELECT "targetRoles" FROM "targetRule" WHERE "businessId" = $1 LIMIT 1`,
    [params.businessId]
  );
  const targetRoles = (rulesRes.rows[0]?.targetRoles ?? []).slice(0, 3);
  const roleHint =
    targetRoles.length > 0
      ? targetRoles.map((r) => `"${r}"`).join(" OR ")
      : "procurement OR projects OR sales";

  const searchedCompany =
    params.targetCompany?.trim() ||
    opp.organizationName ||
    opp.extractedMetadata?.stakeholders?.[0]?.name ||
    opp.projectName;

  const locationHint = opp.projectLocation ? ` ${opp.projectLocation}` : "";
  const query = `"${searchedCompany}"${locationHint} contact email (${roleHint} OR vendor) official website`;

  const searchResults = await searchWeb(query, { limit: 5 });
  const discovered: DiscoveredBusinessContact[] = [];
  const seenEmails = new Set<string>();

  for (const page of searchResults) {
    const combined = [page.title, page.description, page.markdown || ""].join(
      "\n"
    );
    const extracted = extractPublishedContactsFromText({
      text: combined,
      sourceUrl: page.url,
      organizationName: searchedCompany,
    });

    for (const item of extracted) {
      const dedupeKey = item.email || `${item.phone}-${item.sourceUrl}`;
      if (!seenEmails.has(dedupeKey)) {
        seenEmails.add(dedupeKey);
        discovered.push(item);
      }
    }
  }

  if (discovered.length === 0) {
    return {
      searchedCompany,
      contactsFound: [],
      linkedContactId: opp.contactId,
    };
  }

  // Persist Organization & best published Contacts with ContactSource provenance
  const client = await pool.connect();
  let linkedContactId: number | null = opp.contactId;

  try {
    await client.query("BEGIN");

    let organizationId = opp.organizationId;
    if (!organizationId) {
      const existingOrg = await client.query<{ id: number }>(
        `SELECT "id" FROM "organization" WHERE lower(trim("name")) = lower(trim($1)) LIMIT 1`,
        [searchedCompany]
      );
      organizationId =
        existingOrg.rows[0]?.id ??
        (
          await client.query<{ id: number }>(
            `
            INSERT INTO "organization" ("name", "website", "location")
            VALUES ($1, $2, $3)
            RETURNING "id"
            `,
            [searchedCompany, discovered[0].website, opp.projectLocation]
          )
        ).rows[0].id;
    }

    for (const candidate of discovered.slice(0, 4)) {
      const existingContact = candidate.email
        ? await client.query<{ id: number }>(
            `
            SELECT "id"
            FROM "contact"
            WHERE "organizationId" = $1 AND lower("email") = lower($2)
            LIMIT 1
            `,
            [organizationId, candidate.email]
          )
        : { rows: [] as Array<{ id: number }> };

      let contactId = existingContact.rows[0]?.id ?? null;

      if (!contactId) {
        const inserted = await client.query<{ id: number }>(
          `
          INSERT INTO "contact"
            ("organizationId", "fullName", "role", "email", "phone", "linkedinUrl")
          VALUES ($1, $2, $3, $4, $5, $6)
          RETURNING "id"
          `,
          [
            organizationId,
            candidate.fullName,
            candidate.role,
            candidate.email,
            candidate.phone,
            candidate.linkedinUrl,
          ]
        );
        contactId = inserted.rows[0].id;

        await client.query(
          `
          INSERT INTO "contactSource" ("contactId", "url", "sourceType", "excerpt")
          VALUES ($1, $2, 'FIRECRAWL_PUBLIC_PAGE', $3)
          `,
          [
            contactId,
            candidate.sourceUrl,
            `Published contact discovered for ${searchedCompany}`,
          ]
        );
      }

      if (!linkedContactId && contactId) {
        linkedContactId = contactId;
      }
    }

    await client.query(
      `
      UPDATE "opportunity"
      SET
        "organizationId" = COALESCE("organizationId", $1),
        "contactId" = COALESCE("contactId", $2)
      WHERE "id" = $3 AND "businessId" = $4
      `,
      [organizationId, linkedContactId, opp.opportunityId, params.businessId]
    );

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }

  await recordAuditLog({
    userId: params.userId,
    businessId: params.businessId,
    action: "STAKEHOLDER_CONTACTS_DISCOVERED",
    entityType: "Opportunity",
    entityId: params.opportunityId,
    metadata: {
      searchedCompany,
      count: discovered.length,
    },
  });

  return {
    searchedCompany,
    contactsFound: discovered.slice(0, 4),
    linkedContactId,
  };
}
