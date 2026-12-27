export type DiscoveryBusinessContext = {
  name: string;
  industry: string;
  location: string;
};

export type DiscoveryProductContext = {
  name: string;
  category: string | null;
  applications: string[];
  customerSegments: string[];
};

export type DiscoveryRulesContext = {
  locations: string[];
  projectTypes: string[];
  keywords: string[];
  companyTypes?: string[];
};

export const GLOBAL_DISCOVERY_REGIONS = [
  "India",
  "Dubai UAE",
  "Saudi Arabia",
  "United States",
  "United Kingdom",
  "Europe",
  "Singapore",
  "Australia",
  "Qatar",
  "Canada",
];

const FRESHNESS_ANGLES = [
  "(announces OR launches OR tender OR groundbreaking)",
  "(expansion OR phase 2 OR new development OR investment)",
  "(contract awarded OR approved OR upcoming project OR capex)",
  "(construction begins OR procurement OR RFP OR new facility)",
];

const EXCLUDED_REPORT_SITES = [
  "-site:mordorintelligence.com",
  "-site:statista.com",
  "-site:grandviewresearch.com",
  "-site:fortunebusinessinsights.com",
  "-site:imarcgroup.com",
  "-site:researchandmarkets.com",
  "-site:marketsandmarkets.com",
].join(" ");

function uniqueNonEmpty(items: Array<string | null | undefined>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const trimmed = (item ?? "").trim();
    const key = trimmed.toLowerCase();
    if (trimmed && !seen.has(key)) {
      seen.add(key);
      out.push(trimmed);
    }
  }
  return out;
}

export type BuildQueryOptions = {
  maxQueries?: number;
  worldwideMode?: boolean;
  rotationIndex?: number;
  currentYear?: number;
};

/**
 * Builds high-signal B2B project discovery queries targeting real named
 * developments, capex announcements, and tenders while excluding generic
 * market-size research reports and listicles.
 *
 * When `worldwideMode` is enabled (or business location mentions Global/Worldwide),
 * queries rotate smoothly across major international regions + the user's primary
 * market so recurring runs continuously discover fresh projects worldwide.
 */
export function buildDiscoveryQueries(
  business: DiscoveryBusinessContext,
  products: DiscoveryProductContext[],
  rules: DiscoveryRulesContext,
  customQuery?: string,
  maxQueriesOrOptions: number | BuildQueryOptions = 3
): string[] {
  if (customQuery && customQuery.trim().length > 0) {
    return [customQuery.trim()];
  }

  const opts: BuildQueryOptions =
    typeof maxQueriesOrOptions === "number"
      ? { maxQueries: maxQueriesOrOptions }
      : maxQueriesOrOptions;

  const targetCount = Math.min(Math.max(Math.round(opts.maxQueries ?? 3), 1), 6);
  const year = opts.currentYear ?? new Date().getUTCFullYear();
  const rotation = Math.max(0, Math.floor(opts.rotationIndex ?? 0));

  const rawLocations = uniqueNonEmpty([
    ...rules.locations,
    business.location,
  ]);
  const explicitGlobal = rawLocations.some((l) =>
    /\b(global|worldwide|international|world|export|all countries)\b/i.test(l)
  );
  const isWorldwide = Boolean(opts.worldwideMode) || explicitGlobal;

  const coreLocations = rawLocations
    .filter(
      (l) => !/\b(global|worldwide|international|world|all countries)\b/i.test(l)
    )
    .slice(0, 4);

  const rotatedGlobalRegions: string[] = [];
  if (isWorldwide) {
    for (let i = 0; i < 4; i += 1) {
      const region =
        GLOBAL_DISCOVERY_REGIONS[
          (rotation * 2 + i) % GLOBAL_DISCOVERY_REGIONS.length
        ];
      rotatedGlobalRegions.push(region);
    }
  }

  const locations = uniqueNonEmpty([
    ...coreLocations,
    ...rotatedGlobalRegions,
  ]);

  const segments = uniqueNonEmpty([
    ...products.flatMap((p) => p.customerSegments),
    ...(rules.companyTypes ?? []),
  ]).slice(0, 5);

  const projectTypes = uniqueNonEmpty([
    ...rules.projectTypes,
    ...segments,
  ]).slice(0, 5);

  const productAngles = uniqueNonEmpty([
    ...rules.keywords,
    ...products.flatMap((p) => [p.category, p.name, ...p.applications]),
    business.industry,
  ]).slice(0, 5);

  const primaryLocation = locations[0] || "India";
  const industryTerm = business.industry.trim() || "B2B";
  const pickFresh = (offset: number) =>
    FRESHNESS_ANGLES[(rotation + offset) % FRESHNESS_ANGLES.length];

  const queries: string[] = [];

  if (projectTypes.length > 0) {
    const pt = projectTypes[rotation % projectTypes.length];
    queries.push(
      `new "${pt}" "${primaryLocation}" ${year} ${pickFresh(0)} -"market size" -"market share" ${EXCLUDED_REPORT_SITES}`
    );
  }

  if (segments.length > 0) {
    const seg = segments[rotation % segments.length];
    const loc = locations[1] || primaryLocation;
    queries.push(
      `"${seg}" expansion OR new project "${loc}" ${year} ${pickFresh(1)} -"market report" -"forecast" ${EXCLUDED_REPORT_SITES}`
    );
  }

  if (productAngles.length > 0) {
    const angle = productAngles[rotation % productAngles.length];
    const loc = locations[2] || locations[1] || primaryLocation;
    queries.push(
      `upcoming "${industryTerm}" OR "${angle}" "${loc}" ${year} ${pickFresh(2)} -"market size" ${EXCLUDED_REPORT_SITES}`
    );
  }

  // Additional high-yield + worldwide queries for Autopilot volume mode
  if (targetCount > 3) {
    const globalLoc1 =
      rotatedGlobalRegions[0] || locations[1] || primaryLocation;
    const pt2 =
      projectTypes[(rotation + 1) % Math.max(1, projectTypes.length)] ||
      industryTerm;
    queries.push(
      `new "${pt2}" "${globalLoc1}" ${year} ${pickFresh(3)} -"market size" -"forecast" ${EXCLUDED_REPORT_SITES}`
    );

    const globalLoc2 =
      rotatedGlobalRegions[1] || locations[2] || primaryLocation;
    const seg2 =
      segments[(rotation + 1) % Math.max(1, segments.length)] || industryTerm;
    queries.push(
      `"${seg2}" upcoming project OR tender "${globalLoc2}" ${year} ${pickFresh(0)} -"market report" ${EXCLUDED_REPORT_SITES}`
    );

    const globalLoc3 =
      rotatedGlobalRegions[2] || locations[3] || primaryLocation;
    const angle2 =
      productAngles[(rotation + 1) % Math.max(1, productAngles.length)] ||
      industryTerm;
    queries.push(
      `"${angle2}" new project OR expansion "${globalLoc3}" ${year} ${pickFresh(1)} -"market size" ${EXCLUDED_REPORT_SITES}`
    );
  }

  if (queries.length === 0) {
    queries.push(
      `new "${industryTerm}" project OR expansion "${primaryLocation}" ${year} ${pickFresh(0)} -"market size" ${EXCLUDED_REPORT_SITES}`
    );
  }

  return uniqueNonEmpty(queries).slice(0, targetCount);
}
