import { resolveMx } from "node:dns/promises";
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
  mxVerified?: boolean;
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
  // Aggregators, tender portals, SaaS directories & news publishers (not project buyers)
  "opengov.com",
  "projectstoday.com",
  "tendersontime.com",
  "tenderdetail.com",
  "tendersinfo.com",
  "indiamart.com",
  "tradeindia.com",
  "justdial.com",
  "sulekha.com",
  "naukri.com",
  "indeed.com",
  "glassdoor.com",
  "reuters.com",
  "bloomberg.com",
  "indiatimes.com",
  "economictimes.indiatimes.com",
  "moneycontrol.com",
  "livemint.com",
  "business-standard.com",
  "thehindu.com",
  "ndtv.com",
  "hindustantimes.com",
  "indianexpress.com",
  "constructionweekonline.in",
  "constructionweekonline.com",
  "realtyplusmag.com",
]);

const IGNORED_EMAIL_PREFIXES = [
  "noreply",
  "no-reply",
  "donotreply",
  "mailer-daemon",
  "postmaster",
  "hostmaster",
  "webmaster",
  "abuse",
  "privacy",
  "gdpr",
  "dpo",
  "legal",
  "compliance",
  "security",
  "unsubscribe",
  // Non-buyer HR, recruiting, support, press & billing inboxes
  "careers",
  "career",
  "jobs",
  "job",
  "hr",
  "humanresources",
  "recruit",
  "recruiting",
  "recruitment",
  "talent",
  "hiring",
  "internship",
  "internships",
  "support",
  "help",
  "helpdesk",
  "customersupport",
  "customercare",
  "care",
  "billing",
  "accounts",
  "invoice",
  "press",
  "media",
  "pr",
  "editor",
  "editorial",
  "newsroom",
  "ads",
  "advertising",
  "feedback",
  "complaints",
  "grievance",
  "investor",
  "investors",
];

/**
 * Returns true if an email belongs to an HR/recruiting, support, legal,
 * automated mailer, or news/aggregator domain that should NEVER receive B2B
 * sales outreach.
 */
export function isNonBuyerEmailAddress(email: string | null | undefined): boolean {
  if (!email || typeof email !== "string") return true;
  const trimmed = email.trim().toLowerCase();
  const atIdx = trimmed.indexOf("@");
  if (atIdx <= 0 || atIdx === trimmed.length - 1) return true;

  const local = trimmed.slice(0, atIdx);
  const domain = trimmed.slice(atIdx + 1);

  if (
    IGNORED_EMAIL_DOMAINS.has(domain) ||
    Array.from(IGNORED_EMAIL_DOMAINS).some((d) => domain.endsWith(`.${d}`))
  ) {
    return true;
  }

  return IGNORED_EMAIL_PREFIXES.some(
    (prefix) =>
      local === prefix ||
      local.startsWith(`${prefix}.`) ||
      local.startsWith(`${prefix}-`) ||
      local.startsWith(`${prefix}_`) ||
      local.endsWith(`-${prefix}`) ||
      local.endsWith(`_${prefix}`)
  );
}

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

/** Hosts that list many companies and must never be treated as a brand's own site. */
const DIRECTORY_HOST_PATTERN =
  /linkedin\.com|facebook\.com|instagram\.com|youtube\.com|twitter\.com|wikipedia\.org|ambitionbox|glassdoor|zaubacorp|tofler|justdial|indiamart|tradeindia|crunchbase|zoominfo|rocketreach|apollo\.io|lusha|signalhire|dnb\.com|bloomberg|economictimes|timesofindia|moneycontrol|business-standard|thehindu|ndtv|livemint|reuters|yelp|yellowpages|exportersindia|sulekha|naukri|indeed/i;

const FREE_MAIL_DOMAINS = new Set([
  "gmail.com",
  "yahoo.com",
  "yahoo.co.in",
  "outlook.com",
  "hotmail.com",
  "rediffmail.com",
  "icloud.com",
  "proton.me",
  "protonmail.com",
]);

const BRAND_STOPWORDS = new Set([
  "the",
  "and",
  "group",
  "ltd",
  "limited",
  "pvt",
  "private",
  "inc",
  "llc",
  "llp",
  "corp",
  "corporation",
  "company",
  "india",
  "industries",
  "international",
  "co",
]);

/** Significant lowercase tokens of a brand name, e.g. "Prestige Group" -> ["prestige"]. */
export function brandTokens(brandName: string): string[] {
  return brandName
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3 && !BRAND_STOPWORDS.has(t));
}

/** True when the URL/hostname plausibly belongs to the brand itself (not a directory). */
export function hostMatchesBrand(urlOrHost: string, brandName: string): boolean {
  let host = urlOrHost.toLowerCase();
  try {
    host = new URL(urlOrHost.includes("://") ? urlOrHost : `https://${urlOrHost}`)
      .hostname.toLowerCase();
  } catch {
    // keep raw value
  }
  if (DIRECTORY_HOST_PATTERN.test(host)) return false;
  const tokens = brandTokens(brandName);
  if (tokens.length === 0) return false;
  const compactHost = host.replace(/[^a-z0-9]/g, "");
  // The first significant word is usually the distinctive brand name
  // ("Elgres" in "Elgres Tiles"); trailing generic words like "tiles" are not.
  return compactHost.includes(tokens[0]) || compactHost.includes(tokens.join(""));
}

export function pickOfficialWebsiteResult<T extends { url: string }>(
  results: T[],
  brandName: string
): T | undefined {
  const usable = results.filter(
    (r) => r.url && !DIRECTORY_HOST_PATTERN.test(r.url)
  );
  return (
    usable.find((r) => hostMatchesBrand(r.url, brandName)) ?? usable[0]
  );
}

export function isEmailOnDomain(email: string, domain: string): boolean {
  const emailDomain = email.split("@")[1]?.toLowerCase() ?? "";
  const d = domain.toLowerCase().replace(/^www\./, "");
  return emailDomain === d || emailDomain.endsWith(`.${d}`);
}

/**
 * Keeps only emails that genuinely belong to the target brand:
 * - addresses on the brand's official domain (or a domain matching the brand name), or
 * - named (non-generic) addresses that clearly contain a discovered decision-maker's name.
 * Off-brand addresses scraped from news/directories are discarded so the AI never
 * emails the wrong organisation. Results are ordered on-domain first.
 */
export function filterTrustedEmails(params: {
  emails: string[];
  officialDomain: string | null;
  brandName: string;
  personNames?: string[];
  responsibilityHint?: string;
}): string[] {
  const nameTokenSets = (params.personNames ?? []).map((n) =>
    n
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length >= 3)
  );
  const unique = [...new Set(params.emails.map((e) => e.trim().toLowerCase()))];

  const scored: Array<{ email: string; score: number }> = [];
  for (const email of unique) {
    const [local, domain] = email.split("@");
    if (!local || !domain) continue;

    const onOfficial =
      params.officialDomain !== null && isEmailOnDomain(email, params.officialDomain);
    const brandDomain = !FREE_MAIL_DOMAINS.has(domain) && hostMatchesBrand(domain, params.brandName);
    const namesPerson =
      !isGenericInbox(email) &&
      !DIRECTORY_HOST_PATTERN.test(domain) &&
      nameTokenSets.some((tokens) => {
        const matched = tokens.filter((tok) => local.includes(tok));
        return matched.length >= 2 || matched.some((tok) => tok.length >= 5);
      });

    if (!onOfficial && !brandDomain && !namesPerson) continue;

    let score = scoreEmailPriority(email, params.responsibilityHint);
    if (onOfficial) score += 60;
    else if (brandDomain) score += 40;
    if (namesPerson) score += 30;
    scored.push({ email, score });
  }

  return scored.sort((a, b) => b.score - a.score).map((s) => s.email);
}

const mxCache = new Map<string, boolean>();

/**
 * Apollo-style real-time DNS MX verification.
 * Returns true if the email domain publishes MX records, false if DNS
 * definitively reports ENOTFOUND/ENODATA, or undefined on transient timeout.
 */
export async function verifyEmailDomainMx(
  email: string
): Promise<boolean | undefined> {
  const domain = email.split("@")[1]?.trim().toLowerCase();
  if (!domain || !domain.includes(".")) return false;
  if (mxCache.has(domain)) return mxCache.get(domain);

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const records = await Promise.race([
      resolveMx(domain),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), 2000);
      }),
    ]);
    if (records === null) return undefined;
    const valid = Array.isArray(records) && records.length > 0;
    mxCache.set(domain, valid);
    return valid;
  } catch (err) {
    const code =
      err && typeof err === "object" && "code" in err
        ? String((err as { code?: unknown }).code)
        : "";
    if (code === "ENOTFOUND" || code === "ENODATA" || code === "NXDOMAIN") {
      mxCache.set(domain, false);
      return false;
    }
    return undefined;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

const HEADLINE_SPLIT_PATTERN =
  /\s+(?:announces|launches|unveils|plans|breaks ground|starts|begins|opens|expands|invests|raises|secures|bags|wins|signs|acquires|to build|to develop|to set up|to invest|for|in|at)\b/i;

/**
 * Extracts a clean target company/brand name from opportunity metadata or a
 * news-headline project title so LinkedIn & domain searches find real people
 * instead of querying an entire news headline.
 */
export function extractCleanCompanyName(params: {
  targetCompany?: string | null;
  organizationName?: string | null;
  stakeholders?: Array<{ name?: string; role?: string }> | null;
  projectName: string;
}): string {
  const explicit = params.targetCompany?.trim() || params.organizationName?.trim();
  if (explicit && explicit.length >= 2) {
    return explicit.slice(0, 120);
  }

  const stakeholderName = params.stakeholders
    ?.map((s) => s.name?.trim() || "")
    .find((n) => n.length >= 2 && n.length <= 80);
  if (stakeholderName) {
    return stakeholderName;
  }

  const cleaned = params.projectName
    .replace(/\s*[—–|:]\s*.*$/, "")
    .trim();
  const splitIdx = cleaned.search(HEADLINE_SPLIT_PATTERN);
  if (splitIdx > 2) {
    const candidate = cleaned.slice(0, splitIdx).replace(/^new\s+/i, "").trim();
    if (candidate.length >= 2 && candidate.length <= 70) {
      return candidate;
    }
  }

  return cleaned.slice(0, 100) || params.projectName.slice(0, 100);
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
      if (/\.(png|jpg|jpeg|svg|webp|gif|css|js)$/i.test(domain)) return false;
      if (isNonBuyerEmailAddress(email)) return false;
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

  // Scrape top official company contact page if search snippet lacked an email.
  // Prefer a result whose hostname actually matches the brand name (the real
  // company website) over directories, aggregators, and news portals.
  const officialCandidate = pickOfficialWebsiteResult(officialRes, brandName);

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
      if (!officialWebsite && item.website && hostMatchesBrand(item.website, brandName)) {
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

  const personNameTokens = linkedInPeople.map((p) => p.fullName);
  let verifiedEmails = filterTrustedEmails({
    emails: publishedContacts
      .map((c) => c.email)
      .filter((e): e is string => Boolean(e)),
    officialDomain,
    brandName,
    personNames: personNameTokens,
  });

  // Pass 2B (Apollo-style Domain Email Sweep): when officialDomain is known and
  // we haven't found a direct named address on that domain yet, search the public
  // web specifically for `"@officialDomain"` (press releases, PDFs, tenders, RERA).
  const hasDirectOnDomain =
    officialDomain !== null &&
    verifiedEmails.some(
      (e) => isEmailOnDomain(e, officialDomain!) && !isGenericInbox(e)
    );
  if (officialDomain && !hasDirectOnDomain) {
    try {
      const domainSweepPages = await searchWeb(
        `"@${officialDomain}" (${roleOrClause} OR procurement OR vendor OR contact)`,
        { limit: 4 }
      ).catch((): Awaited<ReturnType<typeof searchWeb>> => []);

      for (const page of domainSweepPages) {
        allPages.push(page);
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
          const key = item.email || `${item.phone}-${item.sourceUrl}`;
          if (!seenEmails.has(key)) {
            seenEmails.add(key);
            publishedContacts.push(item);
          }
        }
      }
      verifiedEmails = filterTrustedEmails({
        emails: publishedContacts
          .map((c) => c.email)
          .filter((e): e is string => Boolean(e)),
        officialDomain,
        brandName,
        personNames: personNameTokens,
        responsibilityHint: responsibility,
      });
    } catch {
      // Non-fatal fallback
    }
  }

  // Apollo-style official website contact/vendor page scrape when still lacking an on-domain email.
  const hasOnDomainEmail =
    officialDomain !== null &&
    verifiedEmails.some((e) => isEmailOnDomain(e, officialDomain!));
  if (officialWebsite && officialDomain && !hasOnDomainEmail) {
    for (const path of ["/contact-us", "/contact", "/vendors", "/about"]) {
      try {
        const scraped = await scrapeUrl(`${officialWebsite}${path}`, {
          timeoutMs: 9_000,
        });
        const text = [scraped.title, scraped.description, scraped.markdown]
          .filter(Boolean)
          .join("\n");
        const extracted = extractPublishedContactsFromText({
          text,
          sourceUrl: `${officialWebsite}${path}`,
          organizationName: brandName,
          responsibilityHint: responsibility,
        });
        allPages.push({
          url: `${officialWebsite}${path}`,
          title: scraped.title,
          description: scraped.description,
          markdown: scraped.markdown,
        });
        for (const item of extracted) {
          const key = item.email || `${item.phone}-${item.sourceUrl}`;
          if (!seenEmails.has(key)) {
            seenEmails.add(key);
            publishedContacts.push(item);
          }
        }
        verifiedEmails = filterTrustedEmails({
          emails: publishedContacts
            .map((c) => c.email)
            .filter((e): e is string => Boolean(e)),
          officialDomain,
          brandName,
          personNames: personNameTokens,
          responsibilityHint: responsibility,
        });
        if (verifiedEmails.some((e) => isEmailOnDomain(e, officialDomain!))) {
          break;
        }
      } catch {
        // Contact page may not exist at this path; try the next one.
      }
    }
  }

  // Drop published contacts whose email is untrusted (off-brand domains)
  const trustedSet = new Set(verifiedEmails);
  for (let i = publishedContacts.length - 1; i >= 0; i -= 1) {
    const email = publishedContacts[i].email;
    if (email && !trustedSet.has(email.toLowerCase())) {
      publishedContacts.splice(i, 1);
    }
  }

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
          const knownLinkedinSet = new Set(
            [
              ...linkedInPeople.map((p) => p.linkedinUrl),
              ...publishedContacts.map((p) => p.linkedinUrl),
            ]
              .filter((u): u is string => Boolean(u))
              .map((u) => u.toLowerCase())
          );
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

            // Strictly enforce LinkedIn URL grounding (zero fabrication)
            const rawLinkedin =
              typeof item.linkedinUrl === "string"
                ? item.linkedinUrl.trim()
                : null;
            const safeLinkedin =
              rawLinkedin && knownLinkedinSet.has(rawLinkedin.toLowerCase())
                ? rawLinkedin
                : linkedInPeople.find(
                    (p) =>
                      p.fullName.toLowerCase() === fullName.toLowerCase() &&
                      p.linkedinUrl
                  )?.linkedinUrl ?? null;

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
              linkedinUrl: safeLinkedin,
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

  // Pass 4 (Apollo-style real-time deliverability check): verify MX records for
  // discovered email domains and rank MX-verified direct emails highest.
  const uniqueEmailsToCheck = [
    ...new Set(
      mergedContacts
        .map((c) => c.email)
        .filter((e): e is string => Boolean(e))
    ),
  ];
  const mxMap = new Map<string, boolean | undefined>();
  await Promise.all(
    uniqueEmailsToCheck.map(async (em) => {
      mxMap.set(em.toLowerCase(), await verifyEmailDomainMx(em));
    })
  );

  const rankedContacts = mergedContacts
    .map((c) => {
      const mx = c.email ? mxMap.get(c.email.toLowerCase()) : undefined;
      const baseConfidence = c.confidenceScore ?? 70;
      const adjustedConfidence =
        mx === true
          ? Math.min(99, baseConfidence + 5)
          : mx === false
            ? Math.max(15, baseConfidence - 30)
            : baseConfidence;
      return {
        ...c,
        mxVerified: mx,
        confidenceScore: adjustedConfidence,
      };
    })
    .sort((a, b) => {
      const aDeliverable = a.email && a.mxVerified !== false ? 1 : 0;
      const bDeliverable = b.email && b.mxVerified !== false ? 1 : 0;
      if (bDeliverable !== aDeliverable) return bDeliverable - aDeliverable;
      const aDirect = a.emailType === "VERIFIED_DIRECT" ? 1 : 0;
      const bDirect = b.emailType === "VERIFIED_DIRECT" ? 1 : 0;
      if (bDirect !== aDirect) return bDirect - aDirect;
      return (b.confidenceScore ?? 0) - (a.confidenceScore ?? 0);
    })
    .slice(0, 6);

  return {
    brandName,
    responsibility,
    officialWebsite,
    officialDomain,
    verifiedEmailsFound: verifiedEmails,
    contacts: rankedContacts,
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

  const searchedCompany = extractCleanCompanyName({
    targetCompany: params.targetCompany,
    organizationName: opp.organizationName,
    stakeholders: opp.extractedMetadata?.stakeholders,
    projectName: opp.projectName,
  });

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
    await recordAuditLog({
      userId: params.userId,
      businessId: params.businessId,
      action: "STAKEHOLDER_CONTACTS_NOT_FOUND",
      entityType: "Opportunity",
      entityId: params.opportunityId,
      metadata: { searchedCompany, responsibility, sourcesScanned: searchResult.sourcesScanned },
    });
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

    let firstContactId: number | null = null;
    let bestEmailContactId: number | null = null;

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
      if (contactId) {
        if (!firstContactId) firstContactId = contactId;
        if (candidate.email && !bestEmailContactId) bestEmailContactId = contactId;
      }
    }

    linkedContactId = bestEmailContactId ?? linkedContactId ?? firstContactId;

    await client.query(
      `
      UPDATE "opportunity" o
      SET
        "organizationId" = COALESCE(o."organizationId", $1),
        "contactId" = CASE
          WHEN o."contactId" IS NOT NULL AND EXISTS (
            SELECT 1 FROM "contact" c
            WHERE c."id" = o."contactId" AND c."email" IS NOT NULL AND c."email" <> ''
          ) THEN o."contactId"
          ELSE COALESCE($2, o."contactId", $5)
        END
      WHERE o."id" = $3 AND o."businessId" = $4
      `,
      [organizationId, bestEmailContactId, opp.opportunityId, params.businessId, firstContactId]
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

export type SuggestedTargetBrand = {
  brandName: string;
  responsibility: string;
  location: string;
  reason: string;
  sourceUrl: string;
};

/**
 * Apollo-style ICP Account Discovery: uses the business's saved industry,
 * target company types, geographies, and target roles to discover fresh,
 * un-contacted target brands via Firecrawl + Gemini (strictly grounded in
 * live web results, never fabricated).
 */
export async function discoverIcpTargetBrands(params: {
  businessName: string;
  industry: string;
  location: string;
  companyTypes: string[];
  locations: string[];
  targetRoles: string[];
  keywords: string[];
  existingOrganizations: string[];
}): Promise<SuggestedTargetBrand[]> {
  if (!isFirecrawlConfigured()) {
    throw new Error(
      "FIRECRAWL_API_KEY is not configured. Add it in environment variables to discover target accounts."
    );
  }

  const primaryLocation =
    params.locations[0]?.trim() || params.location.trim() || "India";
  const primaryType =
    params.companyTypes[0]?.trim() ||
    params.keywords[0]?.trim() ||
    params.industry.trim() ||
    "enterprise companies";
  const secondaryType = params.companyTypes[1]?.trim() || "";
  const defaultRole = params.targetRoles[0]?.trim() || "Procurement & Purchase";

  const queries = [
    `top "${primaryType}" companies "${primaryLocation}" (projects OR expansion OR procurement OR headquarters)`,
    secondaryType
      ? `leading "${secondaryType}" brands "${primaryLocation}" official website`
      : `"${primaryType}" "${primaryLocation}" new project expansion OR vendor empanelment`,
  ];

  const batches = await Promise.all(
    queries.map((q) =>
      searchWeb(q, { limit: 6 }).catch(
        (): Awaited<ReturnType<typeof searchWeb>> => []
      )
    )
  );

  const pages = batches.flat();
  if (pages.length === 0) return [];

  const existingSet = new Set(
    params.existingOrganizations.map((n) => n.trim().toLowerCase())
  );
  const selfName = params.businessName.trim().toLowerCase();

  if (getConfiguredAiProvider() !== "none") {
    try {
      const snippets = pages.slice(0, 12).map((p) => ({
        url: p.url,
        title: p.title || "",
        description: (p.description || p.markdown || "").slice(0, 350),
      }));

      const aiRes = await generateAiText({
        systemPrompt: `You are an Apollo.io-style B2B outbound account researcher.
Extract 5-8 REAL target companies/brands mentioned verbatim in the provided web search snippets that match the seller's Ideal Customer Profile (ICP).
RULES:
1. Only output companies/brands explicitly named in the snippets. NEVER invent company names.
2. Exclude the seller's own brand and any company in existingOrganizations.
3. Exclude directories, news portals, Wikipedia, LinkedIn, or generic category labels.
4. For each brand, recommend the exact decision-maker responsibility to target (e.g. "${defaultRole}").
Return strictly JSON:
{
  "brands": [
    {
      "brandName": string,
      "responsibility": string,
      "location": string,
      "reason": string (1 short sentence why this brand fits the ICP),
      "sourceUrl": string
    }
  ]
}`,
        userPrompt: JSON.stringify({
          sellerBusiness: params.businessName,
          sellerIndustry: params.industry,
          targetCompanyTypes: params.companyTypes,
          targetLocations: params.locations,
          targetRoles: params.targetRoles,
          existingOrganizations: params.existingOrganizations.slice(0, 30),
          snippets,
        }),
        jsonMode: true,
        temperature: 0.2,
        timeoutMs: 12_000,
      });

      if (aiRes) {
        const parsed = JSON.parse(aiRes.text) as {
          brands?: Array<Record<string, unknown>>;
        };
        if (Array.isArray(parsed.brands)) {
          const out: SuggestedTargetBrand[] = [];
          const seen = new Set<string>();
          for (const item of parsed.brands) {
            const brandName =
              typeof item.brandName === "string" ? item.brandName.trim() : "";
            const key = brandName.toLowerCase();
            if (
              !brandName ||
              brandName.length < 2 ||
              key === selfName ||
              existingSet.has(key) ||
              seen.has(key)
            ) {
              continue;
            }
            seen.add(key);
            out.push({
              brandName: brandName.slice(0, 120),
              responsibility:
                typeof item.responsibility === "string" &&
                item.responsibility.trim()
                  ? item.responsibility.trim().slice(0, 140)
                  : defaultRole,
              location:
                typeof item.location === "string" && item.location.trim()
                  ? item.location.trim().slice(0, 100)
                  : primaryLocation,
              reason:
                typeof item.reason === "string" && item.reason.trim()
                  ? item.reason.trim().slice(0, 200)
                  : `High-fit ${primaryType} target in ${primaryLocation}`,
              sourceUrl:
                typeof item.sourceUrl === "string" &&
                /^https?:\/\//i.test(item.sourceUrl)
                  ? item.sourceUrl.trim()
                  : pages[0]?.url || "",
            });
            if (out.length >= 8) break;
          }
          if (out.length > 0) return out;
        }
      }
    } catch {
      // Fall back to deterministic extraction below
    }
  }

  // Deterministic fallback from non-directory page titles
  const out: SuggestedTargetBrand[] = [];
  const seen = new Set<string>();
  for (const page of pages) {
    if (!page.url || DIRECTORY_HOST_PATTERN.test(page.url)) continue;
    const candidate = extractCleanCompanyName({ projectName: page.title || "" });
    const key = candidate.toLowerCase();
    if (
      !candidate ||
      candidate.length < 2 ||
      key === selfName ||
      existingSet.has(key) ||
      seen.has(key)
    ) {
      continue;
    }
    seen.add(key);
    out.push({
      brandName: candidate,
      responsibility: defaultRole,
      location: primaryLocation,
      reason: `Discovered ${primaryType} brand matching your ${primaryLocation} ICP`,
      sourceUrl: page.url,
    });
    if (out.length >= 6) break;
  }

  return out;
}

