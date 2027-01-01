export type ExtractedStakeholder = {
  name: string;
  role: string;
};

export type ParsedProject = {
  name: string;
  description: string;
  location: string | null;
  projectType: string | null;
  stage: string | null;
  estimatedBudget: string | null;
  timeline: string | null;
  confidenceScore: number;
  sourceUrl: string;
  sourceTitle: string | null;
  excerpt: string;
  stakeholders: ExtractedStakeholder[];
  inferredMaterials: string[];
};

const BLOCKED_NOISE_DOMAINS = [
  "mordorintelligence.com",
  "statista.com",
  "grandviewresearch.com",
  "fortunebusinessinsights.com",
  "imarcgroup.com",
  "researchandmarkets.com",
  "marketsandmarkets.com",
  "precedenceresearch.com",
  "alliedmarketresearch.com",
  "technavio.com",
  "kenresearch.com",
  "ibef.org",
  "wikipedia.org",
  "quora.com",
  "reddit.com",
  "youtube.com",
  "pinterest.com",
  // Lead-aggregator, tender-directory, marketplace & job portals (never real projects)
  "projectstoday.com",
  "tendersontime.com",
  "tenderdetail.com",
  "tendersinfo.com",
  "biddetail.com",
  "tendertiger.com",
  "opengov.com",
  "indiamart.com",
  "tradeindia.com",
  "justdial.com",
  "sulekha.com",
  "exportersindia.com",
  "yellowpages.com",
  "yelp.com",
  "naukri.com",
  "indeed.com",
  "glassdoor.com",
  "glassdoor.co.in",
  "ambitionbox.com",
  "zaubacorp.com",
  "tofler.in",
  "crunchbase.com",
  "zoominfo.com",
  "apollo.io",
  "rocketreach.co",
  "lusha.com",
  "dnb.com",
];

const NOISE_TITLE_PATTERNS = [
  /\bmarket size\b/i,
  /\bmarket share\b/i,
  /\bmarket report\b/i,
  /\bmarket analysis\b/i,
  /\bmarket forecast\b/i,
  /\bindustry report\b/i,
  /\bgrowth trends?\b/i,
  /\bsize\s*&\s*share\b/i,
  /\bliving database\b/i,
  /\btop\s+\d+\s+(?:upcoming|best|new|construction|real estate)/i,
  /\bbest\s+\d+\s+/i,
  /\bcomplete guide\b/i,
  /\bhow to (?:buy|invest|choose|find)\b/i,
  /\bglobal\s+[\w\s]+market\b/i,
  /\bindia\s+[\w\s]+market\s*\(?\d{4}/i,
  /\bprojects?\s+today\b/i,
  /\bproject leads?\s*(?:&|and)\s*tender/i,
  /\btender intelligence\b/i,
  /\bdirectory of\b/i,
  /\bverified suppliers?\b/i,
  /\bjobs?\s+(?:in|at|near)\b/i,
  /\bcareers?\s+at\b/i,
  /\bwe(?:'re| are) hiring\b/i,
];

const NOISE_BODY_SIGNALS = [
  /segmented by type/i,
  /market size is estimated at/i,
  /cagr of \d/i,
  /forecast period \(?20\d\d/i,
  /table of contents\s+1\.\s+introduction/i,
  /download free sample report/i,
  /request sample report/i,
];

/**
 * Checks whether an existing saved opportunity looks like a directory,
 * tender portal, aggregator, job board, or market-research article rather
 * than a real project lead.
 */
export function isNoiseOpportunityRecord(
  projectName: string | null | undefined,
  sourceUrl: string | null | undefined
): boolean {
  const name = (projectName ?? "").trim();
  if (name && NOISE_TITLE_PATTERNS.some((pattern) => pattern.test(name))) {
    return true;
  }

  const rawUrl = (sourceUrl ?? "").trim();
  if (rawUrl) {
    try {
      const host = new URL(rawUrl).hostname.toLowerCase();
      if (
        BLOCKED_NOISE_DOMAINS.some(
          (domain) => host === domain || host.endsWith(`.${domain}`)
        )
      ) {
        return true;
      }
    } catch {
      // Non-URL strings ignored
    }
  }

  return false;
}

const KNOWN_LOCATIONS = [
  "Bengaluru",
  "Bangalore",
  "Mumbai",
  "Navi Mumbai",
  "Pune",
  "Delhi",
  "New Delhi",
  "NCR",
  "Gurugram",
  "Gurgaon",
  "Noida",
  "Hyderabad",
  "Chennai",
  "Kolkata",
  "Ahmedabad",
  "Surat",
  "Jaipur",
  "Kochi",
  "Goa",
  "Lucknow",
  "Indore",
  "Chandigarh",
  "Coimbatore",
  "Visakhapatnam",
  "Nagpur",
  "Dubai",
  "Abu Dhabi",
  "Riyadh",
  "Singapore",
  "London",
  "New York",
  "Texas",
  "California",
  "Maharashtra",
  "Karnataka",
  "Gujarat",
  "Tamil Nadu",
  "Telangana",
  "Rajasthan",
  "Uttar Pradesh",
];

const PROJECT_TYPE_PATTERNS: Array<{ type: string; pattern: RegExp }> = [
  {
    type: "Hospitality / Hotel",
    pattern:
      /\b(hotel|resort|hospitality|marriott|hilton|taj|oberoi|hyatt|radisson|itc hotels|keys)\b/i,
  },
  {
    type: "Healthcare / Hospital",
    pattern:
      /\b(hospital|medical center|healthcare|clinic|medical college|apollo|fortis|max healthcare|manipal)\b/i,
  },
  {
    type: "Residential",
    pattern:
      /\b(residential|township|apartments?|housing|villas?|condominium|luxury homes)\b/i,
  },
  {
    type: "Commercial / Office",
    pattern:
      /\b(commercial|office park|it park|tech park|business park|mall|retail|shopping center|plaza|coworking)\b/i,
  },
  {
    type: "Industrial / Manufacturing",
    pattern:
      /\b(factory|manufacturing|plant|industrial park|warehouse|logistics park|data center|semiconductor|gigafactory)\b/i,
  },
  {
    type: "Infrastructure",
    pattern:
      /\b(airport|metro|railway|highway|expressway|port|bridge|smart city|stadium|convention center|terminal)\b/i,
  },
  {
    type: "Mixed-Use",
    pattern: /\b(mixed[- ]use|integrated development)\b/i,
  },
];

const STAGE_PATTERNS: Array<{ stage: string; pattern: RegExp }> = [
  {
    stage: "Tendering",
    pattern:
      /\b(tender|rfp|rfq|bidding|bids? invited|e-procurement|contract award|epc bid)\b/i,
  },
  {
    stage: "Under Construction",
    pattern:
      /\b(under construction|groundbreaking|foundation stone|construction begins|work underway|civil works)\b/i,
  },
  {
    stage: "Planning",
    pattern:
      /\b(planned|proposed|announced|plans to build|earmarked|mou signed|approval|clearance|capex plan|upcoming|to set up|to invest|to develop)\b/i,
  },
  {
    stage: "Completed",
    pattern: /\b(inaugurated|opened|completed|commissioned|operational)\b/i,
  },
];

const MATERIAL_SIGNALS: Array<{ material: string; pattern: RegExp }> = [
  {
    material: "Flooring & Porcelain Tiles",
    pattern:
      /\b(flooring|tiles?|porcelain|marble|granite|ceramic|lobby|interiors?)\b/i,
  },
  {
    material: "Facade & Glazing",
    pattern: /\b(facade|glass|glazing|curtain wall|aluminium|cladding)\b/i,
  },
  {
    material: "HVAC & MEP Systems",
    pattern: /\b(hvac|chiller|cooling|mep|electrical|plumbing|fire safety)\b/i,
  },
  {
    material: "Structural Steel & Cement",
    pattern: /\b(steel|cement|concrete|precast|structural|rebar)\b/i,
  },
  {
    material: "Lighting & Automation",
    pattern: /\b(lighting|led|smart building|bms|automation|elevators?)\b/i,
  },
  {
    material: "Sanitaryware & Bath Fittings",
    pattern: /\b(sanitaryware|bathroom|faucets?|washrooms?|rooms|suites)\b/i,
  },
];

/**
 * Returns true if a scraped page is clearly a generic market-research report,
 * industry forecast, or SEO listicle rather than an actionable B2B project.
 */
export function isLikelyNonProjectSource(input: {
  url: string;
  title?: string | null;
  description?: string | null;
  markdown?: string | null;
}): boolean {
  try {
    const host = new URL(input.url).hostname.toLowerCase();
    if (
      BLOCKED_NOISE_DOMAINS.some(
        (blocked) => host === blocked || host.endsWith(`.${blocked}`)
      )
    ) {
      return true;
    }
  } catch {
    return true;
  }

  const titleAndDesc = `${input.title || ""} ${input.description || ""}`;
  if (NOISE_TITLE_PATTERNS.some((pattern) => pattern.test(titleAndDesc))) {
    return true;
  }

  const sampleBody = `${titleAndDesc} ${(input.markdown || "").slice(0, 2500)}`;
  const bodySignalHits = NOISE_BODY_SIGNALS.filter((p) =>
    p.test(sampleBody)
  ).length;
  if (bodySignalHits >= 2) {
    return true;
  }

  return false;
}

export function normalizeSourceUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    parsed.hash = "";
    const trackingParams = [
      "utm_source",
      "utm_medium",
      "utm_campaign",
      "utm_term",
      "utm_content",
      "fbclid",
      "gclid",
    ];
    for (const param of trackingParams) {
      parsed.searchParams.delete(param);
    }
    const normalized = parsed.toString();
    return normalized.length <= 2000 ? normalized : null;
  } catch {
    return null;
  }
}

export function cleanMarkdownText(markdown: string): string {
  return markdown
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[#>*_`~|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function extractBudget(text: string): string | null {
  const patterns = [
    /(?:rs\.?|inr|₹)\s?\d[\d,.]*(?:\s?(?:crore|cr|lakh|million|billion|mn|bn))?/i,
    /(?:\$|usd|us\$)\s?\d[\d,.]*(?:\s?(?:million|billion|mn|bn|m|b))?/i,
    /(?:€|eur|£|gbp)\s?\d[\d,.]*(?:\s?(?:million|billion|mn|bn|m|b))?/i,
    /\b\d[\d,.]*\s?(?:crore|cr)\b/i,
  ];

  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match?.[0]) {
      return match[0].replace(/\s+/g, " ").trim();
    }
  }
  return null;
}

export function extractTimeline(text: string): string | null {
  const patterns = [
    /\b(?:by|expected|completion|launch|opening|target|scheduled)\s+(?:in\s+)?(?:Q[1-4]\s+)?20[2-3]\d(?:\s*[-–]\s*(?:Q[1-4]\s+)?20[2-3]\d)?/i,
    /\bQ[1-4]\s+20[2-3]\d\b/i,
    /\bFY\s?20?[2-3]\d(?:[-–]2?[2-3]\d)?\b/i,
    /\b202[6-9]\s*[-–]\s*20[2-3]\d\b/,
  ];

  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match?.[0]) {
      return match[0].replace(/\s+/g, " ").trim();
    }
  }
  return null;
}

export function extractLocation(text: string): string | null {
  for (const loc of KNOWN_LOCATIONS) {
    const escaped = loc.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp(`\\b${escaped}\\b`, "i").test(text)) {
      return loc === "Bangalore" ? "Bengaluru" : loc;
    }
  }
  return null;
}

export function extractProjectType(text: string): string | null {
  for (const entry of PROJECT_TYPE_PATTERNS) {
    if (entry.pattern.test(text)) {
      return entry.type;
    }
  }
  return null;
}

export function extractStage(text: string): string | null {
  for (const entry of STAGE_PATTERNS) {
    if (entry.pattern.test(text)) {
      return entry.stage;
    }
  }
  return null;
}

export function extractStakeholders(text: string): ExtractedStakeholder[] {
  const results: ExtractedStakeholder[] = [];
  const seen = new Set<string>();

  const patterns: Array<{ role: string; regex: RegExp }> = [
    {
      role: "Developer",
      regex:
        /\b([A-Z][A-Za-z0-9&.\- ]{2,40}?(?:Group|Developers|Realty|Infra|Properties|Estates|Holdings|Hotels|Hospitality|Ltd|Limited|Corp))\b/g,
    },
    {
      role: "Contractor / EPC",
      regex:
        /\b([A-Z][A-Za-z0-9&.\- ]{2,40}?(?:Construction|Constructions|Engineering|EPC|Projects|Builders|Infrastructure))\b/g,
    },
    {
      role: "Architect / Consultant",
      regex:
        /\b([A-Z][A-Za-z0-9&.\- ]{2,40}?(?:Architects|Design|Associates|Consultants|Studio))\b/g,
    },
  ];

  for (const { role, regex } of patterns) {
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      const name = match[1].trim();
      const key = name.toLowerCase();
      if (
        name.length >= 4 &&
        !/^(india|global|market|residential|commercial|upcoming)/i.test(name) &&
        !seen.has(key) &&
        results.length < 5
      ) {
        seen.add(key);
        results.push({ name, role });
      }
    }
  }

  return results;
}

export function inferMaterials(
  text: string,
  projectType: string | null
): string[] {
  const materials = new Set<string>();

  for (const signal of MATERIAL_SIGNALS) {
    if (signal.pattern.test(text)) {
      materials.add(signal.material);
    }
  }

  if (projectType === "Hospitality / Hotel" || projectType === "Residential") {
    materials.add("Flooring & Porcelain Tiles");
    materials.add("Lighting & Automation");
  } else if (projectType === "Commercial / Office") {
    materials.add("Facade & Glazing");
    materials.add("HVAC & MEP Systems");
  }

  return [...materials];
}

function cleanProjectTitle(rawTitle: string, url: string): string {
  let cleaned = rawTitle
    .replace(/\s*[|\-–—]\s*[^|\-–—]{2,45}$/, "")
    .replace(/\.\.\.+$/, "")
    .replace(/\s+/g, " ")
    .trim();

  // Fix unbalanced trailing open parenthesis from truncated search titles
  const openCount = (cleaned.match(/\(/g) ?? []).length;
  const closeCount = (cleaned.match(/\)/g) ?? []).length;
  if (openCount > closeCount) {
    cleaned = cleaned.replace(/\s*\([^)]*$/, "").trim();
  }

  if (cleaned.length >= 6) {
    return cleaned.slice(0, 180);
  }

  try {
    const parsed = new URL(url);
    const slug = parsed.pathname
      .split("/")
      .filter(Boolean)
      .pop()
      ?.replace(/[-_]+/g, " ")
      .replace(/\.\w+$/, "");
    if (slug && slug.length >= 4) {
      return slug.charAt(0).toUpperCase() + slug.slice(1, 180);
    }
    return parsed.hostname;
  } catch {
    return "Discovered Project";
  }
}

/**
 * Extracts a structured B2B project opportunity from scraped webpage content.
 * Returns null if the URL is invalid, content is too thin, or the page is a
 * generic market-research report / SEO listicle (unless allowNoise is set).
 */
export function parseProjectFromSource(
  input: {
    url: string;
    title?: string | null;
    description?: string | null;
    markdown?: string | null;
  },
  options?: { allowNoise?: boolean }
): ParsedProject | null {
  const normalizedUrl = normalizeSourceUrl(input.url);
  if (!normalizedUrl) return null;

  if (!options?.allowNoise && isLikelyNonProjectSource(input)) {
    return null;
  }

  const plainBody = cleanMarkdownText(input.markdown || "");
  const combinedText = [
    input.title || "",
    input.description || "",
    plainBody.slice(0, 4000),
  ]
    .filter(Boolean)
    .join(" ");

  if (combinedText.trim().length < 20) {
    return null;
  }

  const name = cleanProjectTitle(
    input.title || input.description || "",
    normalizedUrl
  );
  const location = extractLocation(combinedText);
  const projectType = extractProjectType(combinedText);
  const stage = extractStage(combinedText);
  const estimatedBudget = extractBudget(combinedText);
  const timeline = extractTimeline(combinedText);
  const stakeholders = extractStakeholders(combinedText);
  const inferredMaterials = inferMaterials(combinedText, projectType);

  const excerptSource =
    (input.description && input.description.trim().length >= 40
      ? input.description.trim()
      : plainBody) || combinedText;
  const excerpt = excerptSource.slice(0, 500);
  const description = (plainBody || input.description || excerpt).slice(0, 1800);

  let confidence = 35;
  if (location) confidence += 15;
  if (projectType) confidence += 15;
  if (stage) confidence += 10;
  if (estimatedBudget) confidence += 10;
  if (timeline) confidence += 5;
  if (stakeholders.length > 0) confidence += 5;
  if (plainBody.length >= 300) confidence += 5;
  confidence = Math.min(100, confidence);

  return {
    name,
    description,
    location,
    projectType,
    stage,
    estimatedBudget,
    timeline,
    confidenceScore: confidence,
    sourceUrl: normalizedUrl,
    sourceTitle: input.title?.trim() || null,
    excerpt,
    stakeholders,
    inferredMaterials,
  };
}
