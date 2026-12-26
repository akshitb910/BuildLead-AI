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
};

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
 * Builds focused B2B project discovery search queries from a business's
 * location, products (applications + customerSegments), and target rules.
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

  const segments = uniqueNonEmpty(
    products.flatMap((p) => p.customerSegments)
  ).slice(0, 3);

  const projectTypes = uniqueNonEmpty([
    ...rules.projectTypes,
    ...segments,
  ]).slice(0, 3);

  const productAngles = uniqueNonEmpty([
    ...rules.keywords,
    ...products.flatMap((p) => [p.category, p.name, ...p.applications]),
    business.industry,
  ]).slice(0, 3);

  const primaryLocation = locations[0] || "India";
  const queries: string[] = [];

  if (projectTypes.length > 0) {
    queries.push(
      `upcoming ${projectTypes[0]} construction project ${primaryLocation} capex expansion 2026 OR 2027`
    );
  }

  if (segments.length > 0) {
    queries.push(
      `new ${segments[0]} project announced ${primaryLocation} tender OR under construction`
    );
  }

  if (productAngles.length > 0) {
    const loc = locations[1] || primaryLocation;
    queries.push(
      `new commercial real estate OR infrastructure project ${loc} "${productAngles[0]}"`
    );
  }

  if (queries.length === 0) {
    queries.push(
      `upcoming commercial construction projects ${primaryLocation} capex investment`
    );
  }

  return uniqueNonEmpty(queries).slice(0, 3);
}
