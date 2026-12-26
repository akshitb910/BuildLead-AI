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
  customQuery?: string
): string[] {
  if (customQuery && customQuery.trim().length > 0) {
    return [customQuery.trim()];
  }

  const locations = uniqueNonEmpty([
    ...rules.locations,
    business.location,
  ]).slice(0, 2);

  const segments = uniqueNonEmpty([
    ...products.flatMap((p) => p.customerSegments),
    ...(rules.companyTypes ?? []),
  ]).slice(0, 3);

  const projectTypes = uniqueNonEmpty([
    ...rules.projectTypes,
    ...segments,
  ]).slice(0, 3);

  const productAngles = uniqueNonEmpty([
    ...rules.keywords,
    ...products.flatMap((p) => [p.category, p.name, ...p.applications]),
    business.industry,
  ]).slice(0, 2);

  const primaryLocation = locations[0] || "India";
  const queries: string[] = [];

  if (projectTypes.length > 0) {
    queries.push(
      `new ${projectTypes[0]} project "${primaryLocation}" (announces OR "under construction" OR groundbreaking OR crore OR tender) -"market size" -"market share" ${EXCLUDED_REPORT_SITES}`
    );
  }

  if (segments.length > 0) {
    queries.push(
      `"${segments[0]}" expansion OR new project "${primaryLocation}" (developer OR opens OR launches OR capex) -"market report" -"forecast" ${EXCLUDED_REPORT_SITES}`
    );
  }

  if (productAngles.length > 0) {
    const loc = locations[1] || primaryLocation;
    queries.push(
      `upcoming commercial OR hotel OR hospital project "${loc}" "${productAngles[0]}" (construction OR tender OR approved) -"market size" ${EXCLUDED_REPORT_SITES}`
    );
  }

  if (queries.length === 0) {
    queries.push(
      `new commercial construction OR hotel OR hospital project "${primaryLocation}" (announces OR crore OR tender OR groundbreaking) -"market size" ${EXCLUDED_REPORT_SITES}`
    );
  }

  return uniqueNonEmpty(queries).slice(0, 3);
}
