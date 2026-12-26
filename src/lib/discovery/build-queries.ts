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

/**
 * Builds high-signal B2B project discovery queries targeting real named
 * developments, capex announcements, and tenders while excluding generic
 * market-size research reports and listicles.
 */
export function buildDiscoveryQueries(
  business: DiscoveryBusinessContext,
  products: DiscoveryProductContext[],
  rules: DiscoveryRulesContext,
  customQuery?: string,
  maxQueries = 3
): string[] {
  if (customQuery && customQuery.trim().length > 0) {
    return [customQuery.trim()];
  }

  const targetCount = Math.min(Math.max(Math.round(maxQueries), 1), 6);

  const locations = uniqueNonEmpty([
    ...rules.locations,
    business.location,
  ]).slice(0, 4);

  const segments = uniqueNonEmpty([
    ...products.flatMap((p) => p.customerSegments),
    ...(rules.companyTypes ?? []),
  ]).slice(0, 4);

  const projectTypes = uniqueNonEmpty([
    ...rules.projectTypes,
    ...segments,
  ]).slice(0, 4);

  const productAngles = uniqueNonEmpty([
    ...rules.keywords,
    ...products.flatMap((p) => [p.category, p.name, ...p.applications]),
    business.industry,
  ]).slice(0, 4);

  const primaryLocation = locations[0] || "India";
  const industryTerm = business.industry.trim() || "B2B";
  const queries: string[] = [];

  if (projectTypes.length > 0) {
    queries.push(
      `new "${projectTypes[0]}" "${primaryLocation}" (announces OR launches OR expansion OR crore OR funding OR tender) -"market size" -"market share" ${EXCLUDED_REPORT_SITES}`
    );
  }

  if (segments.length > 0) {
    queries.push(
      `"${segments[0]}" expansion OR new project "${primaryLocation}" (launches OR investment OR opens OR capex OR sourcing) -"market report" -"forecast" ${EXCLUDED_REPORT_SITES}`
    );
  }

  if (productAngles.length > 0) {
    const loc = locations[1] || primaryLocation;
    queries.push(
      `upcoming "${industryTerm}" OR "${productAngles[0]}" "${loc}" (expansion OR tender OR launch OR contract OR approved) -"market size" ${EXCLUDED_REPORT_SITES}`
    );
  }

  // Additional high-yield queries for Autopilot volume mode
  if (targetCount > 3) {
    if (projectTypes[1]) {
      const loc = locations[1] || primaryLocation;
      queries.push(
        `new "${projectTypes[1]}" "${loc}" (launches OR investment OR crore OR tender OR expansion) -"market size" -"forecast" ${EXCLUDED_REPORT_SITES}`
      );
    }

    if (segments[1]) {
      const loc = locations[2] || locations[1] || primaryLocation;
      queries.push(
        `"${segments[1]}" upcoming project OR expansion "${loc}" (capex OR contract OR tender OR funding) -"market report" ${EXCLUDED_REPORT_SITES}`
      );
    }

    if (locations[2] || productAngles[1]) {
      const loc = locations[2] || primaryLocation;
      const angle = productAngles[1] || industryTerm;
      queries.push(
        `new "${angle}" tender OR expansion "${loc}" (company OR launches OR crore OR approved) -"market size" ${EXCLUDED_REPORT_SITES}`
      );
    }
  }

  if (queries.length === 0) {
    queries.push(
      `new "${industryTerm}" project OR expansion "${primaryLocation}" (announces OR launches OR investment OR tender) -"market size" ${EXCLUDED_REPORT_SITES}`
    );
  }

  return uniqueNonEmpty(queries).slice(0, targetCount);
}
