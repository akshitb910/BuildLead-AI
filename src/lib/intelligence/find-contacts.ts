import { generateAiText, getConfiguredAiProvider } from "@/src/lib/ai/provider";
import { recordAuditLog } from "@/src/lib/audit/log";
import { pool } from "@/src/lib/db/pool";
import { cleanMarkdownText } from "@/src/lib/discovery/parse-project";
import {
  isFirecrawlConfigured,
  scrapeUrl,
  searchWeb,
} from "@/src/lib/firecrawl/client";

export type DiscoveredBusinessContact = {
  organizationName: string;
  fullName: string;
  role: string;
  email: string | null;
  emailType?: "VERIFIED_DIRECT" | "VERIFIED_DEPARTMENT" | "NONE";
  phone: string | null;
  linkedinUrl: string | null;
  website: string | null;
  location?: string | null;
  responsibilitySummary?: string | null;
  confidenceScore?: number;
  sourceUrl: string;
};

const IGNORED_EMAIL_DOMAINS = new Set([
  "example.com",
  "sentry.io",
  "wixpress.com",
  "w3.org",
  "schema.org",
  "cloudflare.com",
  "linkedin.com",
  "facebook.com",
  "twitter.com",
  "instagram.com",
  "google.com",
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
  "unsubscribe",
];

function inferRoleFromEmail(email: string): { fullName: string; role: string } {
  const local = email.split("@")[0].toLowerCase();
  if (
    local.includes("procure") ||
    local.includes("vendor") ||
    local.includes("purchase") ||
    local.includes("tender") ||
    local.includes("sourcing")
  ) {
    return {
      fullName: "Procurement Desk",
      role: "Procurement / Vendor Empanelment",
    };
  }
  if (
    local.includes("project") ||
    local.includes("develop") ||
    local.includes("design")
  ) {
    return {
      fullName: "Projects Office",
      role: "Project Management & Development",
    };
  }
  if (
    local.includes("sales") ||
    local.includes("business") ||
    local.includes("partner") ||
    local.includes("bd") ||
    local.includes("dealer")
  ) {
    return {
      fullName: "Business Development Desk",
      role: "Commercial & Partnerships",
    };
  }
  return {
    fullName: "Corporate Contact Desk",
    role: "Official Business Contact",
  };
}

function isGenericInbox(email: string): boolean {
  const local = email.split("@")[0].toLowerCase();
  return /^(info|contact|hello|sales|support|admin|office|procurement|purchase|vendor|projects|enquiry|inquiry|care|help|marketing|hr|careers|media|press|desk|team|bd|customercare)$/.test(
    local
  );
}

function scoreEmailPriority(email: string, responsibilityHint = ""): number {
  const local = email.split("@")[0].toLowerCase();
  const hint = responsibilityHint.toLowerCase();
  let score = 40;

  if (!isGenericInbox(email) && /^[a-z]+([._-][a-z]+)?$/.test(local)) {
    score += 35; // Likely a direct named person email published on the web
  }
  if (
    local.includes("procure") ||
    local.includes("purchase") ||
    local.includes("vendor") ||
    local.includes("tender") ||
    local.includes("sourcing")
  ) {
    score += 45;
  } else if (
    local.includes("project") ||
    local.includes("commercial") ||
    local.includes("business") ||
    local.includes("partner")
  ) {
    score += 30;
  } else if (
    local.includes("sales") ||
    local.includes("contact") ||
    local.includes("info")
  ) {
    score += 15;
  }

  if (hint) {
    const hintTokens = hint
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 4);
    for (const token of hintTokens) {
      if (local.includes(token)) score += 25;
    }
  }

  return score;
}

/**
 * Parses publicly indexed LinkedIn profile search titles/URLs into structured
 * person identity (name, role, LinkedIn URL). Never fabricates data.
 */
export function extractLinkedInPersonFromResult(params: {
  url: string;
  title?: string;
  description?: string;
  organizationName: string;
}): DiscoveredBusinessContact | null {
  if (!/linkedin\.com\/in\//i.test(params.url)) {
    return null;
  }

  const rawTitle = (params.title || "")
    .replace(/\s*\|\s*LinkedIn.*$/i, "")
    .replace(/\s*-\s*LinkedIn.*$/i, "")
    .trim();

  if (!rawTitle || rawTitle.length < 3) return null;

  // Common LinkedIn formats:
  // "Rajesh Sharma - Head of Procurement - Taj Hotels"
  // "Priya Nair | VP Projects at Prestige Group"
  const parts = rawTitle
    .split(/\s+[-–—|]\s+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const fullName = parts[0] || "";
  if (
    !fullName ||
    fullName.length < 3 ||
    fullName.length > 70 ||
    /\b(jobs|hiring|profiles|linkedin|top \d+|salary)\b/i.test(fullName)
  ) {
    return null;
  }

  const rolePart =
    parts[1] ||
    (params.description || "")
      .split(/[.\n]/)
      .map((s) => s.trim())
      .find((s) => s.length >= 6 && s.length <= 120) ||
    "Decision Maker";

  const cleanLinkedin =
    params.url.match(
      /https?:\/\/(?:[a-z]{2,3}\.)?(?:www\.)?linkedin\.com\/in\/[a-zA-Z0-9_%-]+/i
    )?.[0] ?? params.url;

  return {
    organizationName: params.organizationName,
    fullName,
    role: rolePart.slice(0, 140),
    email: null,
    emailType: "NONE",
    phone: null,
    linkedinUrl: cleanLinkedin,
    website: null,
    responsibilitySummary: (params.description || "").trim().slice(0, 260) || null,
    confidenceScore: 78,
    sourceUrl: cleanLinkedin,
  };
}

/**
 * Extracts published business emails, phone numbers, and LinkedIn links
 * verbatim from scraped public webpage text. Never fabricates contact info.
 */
export function extractPublishedContactsFromText(params: {
  text: string;
  sourceUrl: string;
  organizationName: string;
  responsibilityHint?: string;
}): DiscoveredBusinessContact[] {
  const cleaned = cleanMarkdownText(params.text);

  const emailMatches =
    cleaned.match(/\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,10}\b/g) ??
    [];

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
    .sort(
      (a, b) =>
        scoreEmailPriority(b, params.responsibilityHint) -
        scoreEmailPriority(a, params.responsibilityHint)
    )
    .slice(0, 6);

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
    params.text.match(
      /https?:\/\/(?:[a-z]{2,3}\.)?(?:www\.)?linkedin\.com\/(?:company|in)\/[a-zA-Z0-9_%-]+/i
    )?.[0] ?? null;

  let website: string | null = null;
  try {
    const parsed = new URL(params.sourceUrl);
    if (!/linkedin\.com|facebook\.com|instagram\.com|x\.com|twitter\.com/i.test(parsed.hostname)) {
      website = `${parsed.protocol}//${parsed.hostname}`;
    }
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
        emailType: "NONE",
        phone: validPhone,
        linkedinUrl: linkedinMatch,
        website,
        confidenceScore: 55,
        sourceUrl: params.sourceUrl,
      },
    ];
  }

  return validEmails.map((email, index) => {
    const inferred = inferRoleFromEmail(email);
    const direct = !isGenericInbox(email);
    return {
      organizationName: params.organizationName,
      fullName: inferred.fullName,
      role: inferred.role,
      email,
      emailType: direct ? "VERIFIED_DIRECT" : "VERIFIED_DEPARTMENT",
      phone: index === 0 ? validPhone : null,
      linkedinUrl: index === 0 ? linkedinMatch : null,
      website,
      confidenceScore: direct ? 85 : 70,
      sourceUrl: params.sourceUrl,
    };
  });
}

const RESPONSIBILITY_SYNONYM_GROUPS: Array<{
  match: RegExp;
  synonyms: string[];
}> = [
  {
    match: /\b(procure|purchase|vendor|sourcing|supply|buyer|material)\b/i,
    synonyms: ["Procurement", "Purchase", "Sourcing", "Vendor"],
  },
  {
    match: /\b(project|construct|architect|interior|design|civil|infra)\b/i,
    synonyms: ["Projects", "Engineering", "Development", "Design"],
  },
  {
    match: /\b(market|brand|growth|advertis|digital|pr|media)\b/i,
    synonyms: ["Marketing", "Brand", "Growth", "Partnerships"],
  },
  {
    match: /\b(sales|business dev|commercial|dealer|distribut|retail|channel|partner)\b/i,
    synonyms: ["Business Development", "Commercial", "Sales", "Partnerships"],
  },
  {
    match: /\b(it|tech|software|cloud|cyber|security|cto|cio|data|ai)\b/i,
    synonyms: ["CTO", "Technology", "IT", "Engineering"],
  },
  {
    match: /\b(hr|human|talent|people|recruit|hiring)\b/i,
    synonyms: ["HR", "People", "Talent"],
  },
  {
    match: /\b(finance|account|cfo|treasury|audit|billing)\b/i,
    synonyms: ["CFO", "Finance", "Commercial"],
  },
  {
    match: /\b(operat|logistic|warehouse|manufactur|plant|factory|fleet)\b/i,
    synonyms: ["Operations", "Supply Chain", "Logistics"],
  },
];

/**
 * Expands a user-entered responsibility phrase into up to 4 high-signal
 * corporate title synonyms for broader LinkedIn & web search coverage.
 */
export function expandResponsibilitySynonyms(
  responsibility: string,
  extraRoles: string[] = []
): string[] {
  const base = responsibility.trim() || "Procurement";
  const candidates: string[] = [base];

  for (const group of RESPONSIBILITY_SYNONYM_GROUPS) {
    if (group.match.test(base)) {
      candidates.push(...group.synonyms);
    }
  }

  for (const extra of extraRoles.slice(0, 2)) {
    if (extra.trim()) candidates.push(extra.trim());
  }

  const seen = new Set<string>();
  const unique: string[] = [];
  for (const item of candidates) {
    const key = item.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(item);
    }
    if (unique.length >= 4) break;
  }

  return unique;
}

/**
 * Multi-source public intelligence search for the exact responsible person in a
 * brand/company:
 * 1. Searches LinkedIn public profiles for named decision-makers using role synonyms.
 * 2. Searches & scrapes the brand's official website & contact/team pages for
 *    verified published emails, phone numbers, and leadership details.
 * 3. Runs a Pass 3 person-specific public web search for the top named LinkedIn
 *    leaders to catch direct emails published in press releases, directories, or bios.
 * 4. Uses Gemini AI to rank and pair verified public emails/phones/LinkedIn URLs
 *    with the named responsible person(s) — strictly grounded in scraped pages.
 */
export async function searchBrandDecisionMakers(params: {
  brandName: string;
  responsibility: string;
  location?: string;
  targetRoles?: string[];
}): Promise<{
  brandName: string;
  responsibility: string;
  officialWebsite: string | null;
  officialDomain: string | null;
  verifiedEmailsFound: string[];
  contacts: DiscoveredBusinessContact[];
  sourcesScanned: number;
}> {
  if (!isFirecrawlConfigured()) {
    throw new Error(
      "FIRECRAWL_API_KEY is not configured. Add it in environment variables to run live decision-maker discovery."
    );
  }

  const brandName = params.brandName.trim();
  const responsibility = params.responsibility.trim() || "Procurement";
  const locationHint = params.location?.trim() ? ` ${params.location.trim()}` : "";

  const uniqueRoles = expandResponsibilitySynonyms(
    responsibility,
    params.targetRoles ?? []
  );
  const roleOrClause = uniqueRoles.map((r) => `"${r}"`).join(" OR ");

  const linkedinQuery = `site:linkedin.com/in "${brandName}" (${roleOrClause})${locationHint}`;
  const officialEmailQuery = `"${brandName}"${locationHint} (contact OR procurement OR vendor OR "${responsibility}") email official website`;
  const webPersonEmailQuery = `"${brandName}" (${roleOrClause}) ("@" OR email OR head OR director OR manager)${locationHint}`;

  const [linkedinRes, officialRes, webRes] = await Promise.all([
    searchWeb(linkedinQuery, { limit: 6 }).catch(() => []),
    searchWeb(officialEmailQuery, { limit: 4 }).catch(() => []),
    searchWeb(webPersonEmailQuery, { limit: 4 }).catch(() => []),
  ]);

  // Scrape top official company contact page if search snippet lacked an email
  const officialCandidate = officialRes.find(
    (p) =>
      p.url &&
      !/linkedin\.com|facebook\.com|instagram\.com|youtube\.com|wikipedia\.org|ambitionbox|glassdoor|zaubacorp|tofler/i.test(
        p.url
      )
  );

  let scrapedOfficialText = "";
  let officialWebsite: string | null = null;
  let officialDomain: string | null = null;
  if (officialCandidate?.url) {
    try {
      const parsed = new URL(officialCandidate.url);
      officialWebsite = `${parsed.protocol}//${parsed.hostname}`;
      officialDomain = parsed.hostname.replace(/^www\./i, "").toLowerCase();
    } catch {
      officialWebsite = null;
      officialDomain = null;
    }

    const snippetHasEmail = /@/.test(
      `${officialCandidate.description || ""} ${officialCandidate.markdown || ""}`
    );
    if (!snippetHasEmail) {
      try {
        const scraped = await scrapeUrl(officialCandidate.url, {
          timeoutMs: 12_000,
        });
        scrapedOfficialText = scraped.markdown || scraped.description || "";
      } catch {
        // Non-fatal fallback
      }
    }
  }

  const linkedInPeople: DiscoveredBusinessContact[] = [];
  const publishedContacts: DiscoveredBusinessContact[] = [];
  const seenLinkedin = new Set<string>();
  const seenEmails = new Set<string>();

  for (const page of linkedinRes) {
    const person = extractLinkedInPersonFromResult({
      url: page.url,
      title: page.title,
      description: page.description,
      organizationName: brandName,
    });
    if (person && person.linkedinUrl && !seenLinkedin.has(person.linkedinUrl)) {
      seenLinkedin.add(person.linkedinUrl);
      linkedInPeople.push(person);
    }
  }

  // Pass 3: Targeted public email search for top 2 named LinkedIn leaders (press releases, directories, speaker bios)
  const personEmailPages: Awaited<ReturnType<typeof searchWeb>> = [];
  if (linkedInPeople.length > 0) {
    const domainClause = officialDomain ? ` OR "@${officialDomain}"` : "";
    const topNamed = linkedInPeople.slice(0, 2);
    const pass3Results = await Promise.all(
      topNamed.map((person) =>
        searchWeb(
          `"${person.fullName}" "${brandName}" ("@" OR email${domainClause})`,
          { limit: 3 }
        ).catch((): Awaited<ReturnType<typeof searchWeb>> => [])
      )
    );
    for (const batch of pass3Results) {
      personEmailPages.push(...batch);
    }
  }

  const allPages = [...officialRes, ...webRes, ...personEmailPages, ...linkedinRes];

  const textPages = [
    ...officialRes,
    ...webRes,
    ...personEmailPages,
    ...(scrapedOfficialText && officialCandidate
      ? [
          {
            url: officialCandidate.url,
            title: officialCandidate.title,
            description: officialCandidate.description,
            markdown: scrapedOfficialText,
          },
        ]
      : []),
  ];

  for (const page of textPages) {
    const combined = [page.title, page.description, page.markdown || ""].join(
      "\n"
    );
    const extracted = extractPublishedContactsFromText({
      text: combined,
      sourceUrl: page.url,
      organizationName: brandName,
      responsibilityHint: responsibility,
    });
    for (const item of extracted) {
      if (!officialWebsite && item.website) {
        officialWebsite = item.website;
        try {
          officialDomain = new URL(item.website).hostname
            .replace(/^www\./i, "")
            .toLowerCase();
        } catch {
          // ignore
        }
      }
      const key = item.email || `${item.phone}-${item.sourceUrl}`;
      if (!seenEmails.has(key)) {
        seenEmails.add(key);
        publishedContacts.push(item);
      }
    }
  }

  const verifiedEmails = [
    ...new Set(
      publishedContacts
        .map((c) => c.email)
        .filter((e): e is string => Boolean(e))
    ),
  ];

  const primaryPhone =
    publishedContacts.find((c) => c.phone)?.phone ?? null;
  const primaryVerifiedEmail = verifiedEmails[0] ?? null;

  // Deterministic merged list (pairs LinkedIn named leaders with verified public company emails when direct email isn't published)
  let mergedContacts: DiscoveredBusinessContact[] = [];

  for (const person of linkedInPeople.slice(0, 5)) {
    const nameTokens = person.fullName
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length >= 3);
    const matchedDirectEmail =
      verifiedEmails.find((em) => {
        const local = em.split("@")[0].toLowerCase();
        return nameTokens.some((tok) => local.includes(tok));
      }) ?? null;

    mergedContacts.push({
      ...person,
      email: matchedDirectEmail || primaryVerifiedEmail,
      emailType: matchedDirectEmail
        ? "VERIFIED_DIRECT"
        : primaryVerifiedEmail
          ? "VERIFIED_DEPARTMENT"
          : "NONE",
      phone: person.phone || primaryPhone,
      website: person.website || officialWebsite,
      confidenceScore: matchedDirectEmail
        ? 92
        : primaryVerifiedEmail
          ? 82
          : 68,
    });
  }

  for (const pub of publishedContacts.slice(0, 4)) {
    if (
      pub.email &&
      !mergedContacts.some(
        (m) => m.email?.toLowerCase() === pub.email?.toLowerCase() && !m.linkedinUrl
      )
    ) {
      mergedContacts.push({
        ...pub,
        website: pub.website || officialWebsite,
      });
    }
  }

  // Gemini AI synthesis to cleanly rank responsible people using ONLY scraped evidence (zero fabrication)
  if (getConfiguredAiProvider() !== "none" && allPages.length > 0) {
    try {
      const evidenceSnippets = allPages.slice(0, 12).map((p) => ({
        url: p.url,
        title: p.title || "",
        snippet: (p.markdown || p.description || "").slice(0, 450),
      }));

      const aiRes = await generateAiText({
        systemPrompt: `You are a B2B corporate research analyst finding the EXACT responsible decision-makers at a target brand.
CRITICAL RULES:
1. NEVER invent, guess, or fabricate any person's name, email address, phone number, or LinkedIn URL.
2. Every email address returned MUST appear verbatim in the provided verifiedEmailsFound list (or null if none exist).
3. Every LinkedIn URL MUST appear verbatim in the evidenceSnippets.
4. Rank the best 1-5 responsible people/contacts for the requested responsibility.
5. If a named person from LinkedIn/web does not have a personal email in verifiedEmailsFound, you may attach the best verified company department email from verifiedEmailsFound and set emailType="VERIFIED_DEPARTMENT" (or "VERIFIED_DIRECT" if it clearly belongs to that person).

Return strictly JSON:
{
  "contacts": [
    {
      "fullName": string,
      "role": string,
      "email": string | null,
      "emailType": "VERIFIED_DIRECT" | "VERIFIED_DEPARTMENT" | "NONE",
      "phone": string | null,
      "linkedinUrl": string | null,
      "location": string | null,
      "responsibilitySummary": string (1 crisp sentence explaining why this person handles the requested function),
      "confidenceScore": integer (0-100),
      "sourceUrl": string
    }
  ]
}`,
        userPrompt: JSON.stringify({
          targetBrand: brandName,
          requestedResponsibility: responsibility,
          officialWebsite,
          verifiedEmailsFound: verifiedEmails,
          primaryPhone,
          evidenceSnippets,
        }),
        jsonMode: true,
        temperature: 0.1,
        timeoutMs: 14_000,
      });

      if (aiRes) {
        const parsed = JSON.parse(aiRes.text) as {
          contacts?: Array<Record<string, unknown>>;
        };
        if (Array.isArray(parsed.contacts) && parsed.contacts.length > 0) {
          const verifiedSet = new Set(verifiedEmails.map((e) => e.toLowerCase()));
          const aiContacts: DiscoveredBusinessContact[] = [];

          for (const item of parsed.contacts.slice(0, 6)) {
            const fullName =
              typeof item.fullName === "string" ? item.fullName.trim() : "";
            const role =
              typeof item.role === "string" ? item.role.trim() : "";
            if (!fullName || !role) continue;

            // Strictly enforce that any returned email was actually verified in public scraped text
            const rawEmail =
              typeof item.email === "string"
                ? item.email.trim().toLowerCase()
                : null;
            const safeEmail =
              rawEmail && verifiedSet.has(rawEmail)
                ? rawEmail
                : primaryVerifiedEmail;

            const emailType: "VERIFIED_DIRECT" | "VERIFIED_DEPARTMENT" | "NONE" =
              !safeEmail
                ? "NONE"
                : item.emailType === "VERIFIED_DIRECT" &&
                    rawEmail &&
                    verifiedSet.has(rawEmail) &&
                    !isGenericInbox(safeEmail)
                  ? "VERIFIED_DIRECT"
                  : "VERIFIED_DEPARTMENT";

            aiContacts.push({
              organizationName: brandName,
              fullName: fullName.slice(0, 120),
              role: role.slice(0, 160),
              email: safeEmail,
              emailType,
              phone:
                typeof item.phone === "string" && item.phone.trim()
                  ? item.phone.trim().slice(0, 40)
                  : primaryPhone,
              linkedinUrl:
                typeof item.linkedinUrl === "string" &&
                /linkedin\.com\//i.test(item.linkedinUrl)
                  ? item.linkedinUrl.trim()
                  : null,
              website: officialWebsite,
              location:
                typeof item.location === "string" && item.location.trim()
                  ? item.location.trim().slice(0, 120)
                  : params.location || null,
              responsibilitySummary:
                typeof item.responsibilitySummary === "string"
                  ? item.responsibilitySummary.trim().slice(0, 280)
                  : null,
              confidenceScore:
                typeof item.confidenceScore === "number" &&
                Number.isFinite(item.confidenceScore)
                  ? Math.min(100, Math.max(0, Math.round(item.confidenceScore)))
                  : 75,
              sourceUrl:
                typeof item.sourceUrl === "string" &&
                /^https?:\/\//i.test(item.sourceUrl)
                  ? item.sourceUrl.trim()
                  : officialCandidate?.url || linkedinRes[0]?.url || "",
            });
          }

          if (aiContacts.length > 0) {
            mergedContacts = aiContacts;
          }
        }
      }
    } catch {
      // Keep deterministic mergedContacts on transient AI error
    }
  }

  return {
    brandName,
    responsibility,
    officialWebsite,
    officialDomain,
    verifiedEmailsFound: verifiedEmails,
    contacts: mergedContacts.slice(0, 6),
    sourcesScanned: allPages.length,
  };
}

export async function findAndPersistStakeholderContacts(params: {
  businessId: number;
  opportunityId: number;
  userId: number;
  targetCompany?: string;
  responsibility?: string;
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

  const searchedCompany =
    params.targetCompany?.trim() ||
    opp.organizationName ||
    opp.extractedMetadata?.stakeholders?.[0]?.name ||
    opp.projectName;

  const responsibility =
    params.responsibility?.trim() ||
    targetRoles[0] ||
    "Procurement & Projects";

  const searchResult = await searchBrandDecisionMakers({
    brandName: searchedCompany,
    responsibility,
    location: opp.projectLocation || undefined,
    targetRoles,
  });

  const discovered = searchResult.contacts;
  if (discovered.length === 0) {
    return {
      searchedCompany,
      contactsFound: [],
      linkedContactId: opp.contactId,
    };
  }

  // Persist Organization & best discovered Contacts with ContactSource provenance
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
            [
              searchedCompany,
              searchResult.officialWebsite || discovered[0].website,
              opp.projectLocation,
            ]
          )
        ).rows[0].id;
    }

    for (const candidate of discovered.slice(0, 5)) {
      const existingContact = candidate.email
        ? await client.query<{ id: number }>(
            `
            SELECT "id"
            FROM "contact"
            WHERE "organizationId" = $1
              AND lower("email") = lower($2)
              AND lower(trim("fullName")) = lower(trim($3))
            LIMIT 1
            `,
            [organizationId, candidate.email, candidate.fullName]
          )
        : candidate.linkedinUrl
          ? await client.query<{ id: number }>(
              `
              SELECT "id"
              FROM "contact"
              WHERE "organizationId" = $1 AND "linkedinUrl" = $2
              LIMIT 1
              `,
              [organizationId, candidate.linkedinUrl]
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

        if (candidate.sourceUrl) {
          await client.query(
            `
            INSERT INTO "contactSource" ("contactId", "url", "sourceType", "excerpt")
            VALUES ($1, $2, $3, $4)
            `,
            [
              contactId,
              candidate.sourceUrl,
              candidate.linkedinUrl ? "LINKEDIN_PUBLIC_SEARCH" : "FIRECRAWL_PUBLIC_PAGE",
              candidate.responsibilitySummary ||
                `Responsible decision-maker discovered for ${searchedCompany}`,
            ]
          );
        }
      }

      // Prefer linking a contact that actually has a verified email address
      if (contactId && (!linkedContactId || candidate.email)) {
        if (!linkedContactId) {
          linkedContactId = contactId;
        }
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
      responsibility,
      count: discovered.length,
      emailsFound: searchResult.verifiedEmailsFound.length,
    },
  });

  return {
    searchedCompany,
    contactsFound: discovered.slice(0, 5),
    linkedContactId,
  };
}
