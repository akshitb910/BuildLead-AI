export type MatchingProject = {
  name: string;
  description: string | null;
  location: string | null;
  projectType: string | null;
  stage?: string | null;
};

export type MatchingProduct = {
  id?: number;
  name: string;
  category: string | null;
  description?: string | null;
  applications: string[];
  customerSegments: string[];
};

export type MatchingRules = {
  locations: string[];
  projectTypes: string[];
  keywords: string[];
  companyTypes?: string[];
};

export type MatchedProductSummary = {
  productName: string;
  matchedVia: string[];
};

export type MatchTier =
  | "EXCELLENT"
  | "STRONG"
  | "POSSIBLE"
  | "LOW"
  | "UNSCORED";

export function classifyMatchScore(score: number | null | undefined): {
  tier: MatchTier;
  label: string;
} {
  if (score == null || !Number.isFinite(score)) {
    return { tier: "UNSCORED", label: "Pending" };
  }
  if (score >= 80) return { tier: "EXCELLENT", label: "Excellent match" };
  if (score >= 60) return { tier: "STRONG", label: "Strong match" };
  if (score >= 40) return { tier: "POSSIBLE", label: "Possible match" };
  return { tier: "LOW", label: "Low relevance" };
}

export type MatchResult = {
  score: number | null;
  matchedPoints: number;
  availablePoints: number;
  reasons: string[];
  unknowns: string[];
  matchedProducts: MatchedProductSummary[];
  matchedCustomerSegments: string[];
  algorithm: "RULE_BASED_V2";
};

const STOP_WORDS = new Set([
  "and",
  "the",
  "for",
  "with",
  "from",
  "that",
  "this",
  "into",
  "over",
  "high",
  "best",
  "quality",
  "premium",
  "commercial",
  "projects",
  "project",
  "solutions",
  "products",
  "product",
  "services",
  "service",
  "used",
  "using",
  "ideal",
  "built",
  "grade",
]);

/**
 * Normalizes text to lowercase alphanumeric words separated by single spaces.
 */
export function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Generates simple singular/plural variants so configured terms like "Hotels"
 * match project text mentioning "hotel" (and vice versa).
 */
function buildTermVariants(term: string): string[] {
  const normalized = normalizeText(term);
  if (!normalized) return [];

  const variants = new Set<string>([normalized]);
  const words = normalized.split(" ");
  const last = words[words.length - 1];

  if (last.length > 3 && last.endsWith("ies")) {
    variants.add([...words.slice(0, -1), `${last.slice(0, -3)}y`].join(" "));
  } else if (last.length > 3 && last.endsWith("es") && !last.endsWith("ses")) {
    variants.add([...words.slice(0, -1), last.slice(0, -1)].join(" "));
    variants.add([...words.slice(0, -1), last.slice(0, -2)].join(" "));
  } else if (last.length > 2 && last.endsWith("s") && !last.endsWith("ss")) {
    variants.add([...words.slice(0, -1), last.slice(0, -1)].join(" "));
  } else if (last.length > 2 && !last.endsWith("s")) {
    variants.add([...words.slice(0, -1), `${last}s`].join(" "));
  }

  return [...variants];
}

/**
 * Checks whether a normalized term (or singular/plural variant) appears on
 * word boundaries inside the given text.
 */
export function containsTerm(text: string, term: string): boolean {
  const normalizedText = ` ${normalizeText(text)} `;
  if (normalizedText.trim().length === 0) return false;

  const variants = buildTermVariants(term);
  return variants.some(
    (variant) => variant.length > 0 && normalizedText.includes(` ${variant} `)
  );
}

/**
 * Extracts meaningful tokens from a product description for secondary matching.
 */
function extractDescriptionKeywords(description: string | null | undefined): string[] {
  if (!description) return [];
  const tokens = normalizeText(description).split(" ");
  return [
    ...new Set(
      tokens.filter((token) => token.length >= 4 && !STOP_WORDS.has(token))
    ),
  ];
}

function dedupeStrings(values: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of values) {
    const trimmed = raw.trim();
    const key = trimmed.toLowerCase();
    if (trimmed && !seen.has(key)) {
      seen.add(key);
      result.push(trimmed);
    }
  }
  return result;
}

/**
 * Evaluates how relevant a project opportunity is to a business's products
 * (including configured applications and customer segments) and targeting rules.
 *
 * Weights (out of 100 total evaluable points):
 * - Location match: 25 pts
 * - Project type match: 20 pts
 * - Product & application relevance: 25 pts
 * - Configured customer segment match: 15 pts
 * - Target keyword match: 10 pts
 * - Project stage readiness (Planning / Tendering / Under Construction): 5 pts
 */
export function scoreOpportunity(
  project: MatchingProject,
  products: MatchingProduct[],
  rules: MatchingRules
): MatchResult {
  let matchedPoints = 0;
  let availablePoints = 0;

  const reasons: string[] = [];
  const unknowns: string[] = [];
  const matchedProducts: MatchedProductSummary[] = [];
  const matchedCustomerSegments: string[] = [];

  const fullProjectText = [
    project.name,
    project.description ?? "",
    project.projectType ?? "",
    project.location ?? "",
  ].join(" ");

  // 1. Location: 25 points
  if (rules.locations.length === 0) {
    unknowns.push("No target locations configured.");
  } else if (!project.location) {
    unknowns.push("Project location is unknown.");
  } else {
    availablePoints += 25;

    const matchedLocation = rules.locations.find((location) =>
      containsTerm(project.location!, location)
    );

    if (matchedLocation) {
      matchedPoints += 25;
      reasons.push(`Location matches target: ${matchedLocation}`);
    }
  }

  // 2. Project type: 20 points
  if (rules.projectTypes.length === 0) {
    unknowns.push("No target project types configured.");
  } else if (!project.projectType) {
    unknowns.push("Project type is unknown.");
  } else {
    availablePoints += 20;

    const matchedType = rules.projectTypes.find(
      (type) =>
        containsTerm(project.projectType!, type) ||
        containsTerm(fullProjectText, type)
    );

    if (matchedType) {
      matchedPoints += 20;
      reasons.push(`Project type matches target: ${matchedType}`);
    }
  }

  // 3. Product & application relevance: 25 points
  const hasProjectContext = Boolean(
    (project.name && project.name.trim()) ||
      (project.description && project.description.trim())
  );

  if (products.length === 0) {
    unknowns.push("No products configured.");
  } else if (!hasProjectContext) {
    unknowns.push(
      "Project description is missing; product relevance cannot be assessed."
    );
  } else {
    availablePoints += 25;

    const productEvidence: string[] = [];

    for (const product of products) {
      const matchedVia: string[] = [];

      if (containsTerm(fullProjectText, product.name)) {
        matchedVia.push(`Product: ${product.name}`);
      }

      if (product.category && containsTerm(fullProjectText, product.category)) {
        matchedVia.push(`Category: ${product.category}`);
      }

      for (const app of product.applications ?? []) {
        if (containsTerm(fullProjectText, app)) {
          matchedVia.push(`Application: ${app}`);
        }
      }

      if (matchedVia.length === 0 && product.description) {
        const descHits = extractDescriptionKeywords(product.description).filter(
          (kw) => containsTerm(fullProjectText, kw)
        );
        if (descHits.length >= 2) {
          matchedVia.push(`Description signals: ${descHits.slice(0, 3).join(", ")}`);
        }
      }

      if (matchedVia.length > 0) {
        matchedProducts.push({
          productName: product.name,
          matchedVia: dedupeStrings(matchedVia),
        });
        productEvidence.push(`${product.name} (${matchedVia[0]})`);
      }
    }

    if (productEvidence.length > 0) {
      matchedPoints += 25;
      reasons.push(`Product match: ${productEvidence.slice(0, 3).join("; ")}`);
    } else if (!project.description) {
      unknowns.push(
        "Project description is sparse; add more details or run AI enrichment to improve product matching."
      );
    }
  }

  // 4. Configured customer segments: 15 points (kept strictly separate from applications)
  const configuredSegments = dedupeStrings(
    products.flatMap((product) => product.customerSegments ?? [])
  );

  if (configuredSegments.length === 0) {
    unknowns.push("No product customer segments configured.");
  } else {
    availablePoints += 15;

    for (const product of products) {
      for (const segment of product.customerSegments ?? []) {
        if (containsTerm(fullProjectText, segment)) {
          matchedCustomerSegments.push(segment);

          const existing = matchedProducts.find(
            (item) => item.productName === product.name
          );
          const tag = `Customer segment: ${segment}`;
          if (existing) {
            if (!existing.matchedVia.includes(tag)) {
              existing.matchedVia.push(tag);
            }
          } else {
            matchedProducts.push({
              productName: product.name,
              matchedVia: [tag],
            });
          }
        }
      }
    }

    const uniqueSegments = dedupeStrings(matchedCustomerSegments);
    matchedCustomerSegments.length = 0;
    matchedCustomerSegments.push(...uniqueSegments);

    if (uniqueSegments.length > 0) {
      matchedPoints += 15;
      reasons.push(`Customer segment match: ${uniqueSegments.join(", ")}`);
    }
  }

  // 5. Keywords: 10 points
  if (rules.keywords.length === 0) {
    unknowns.push("No opportunity keywords configured.");
  } else {
    availablePoints += 10;

    const matchedKeywords = rules.keywords.filter((keyword) =>
      containsTerm(fullProjectText, keyword)
    );

    if (matchedKeywords.length > 0) {
      matchedPoints += 10;
      reasons.push(
        `Project mentions target keyword: ${matchedKeywords.slice(0, 3).join(", ")}`
      );
    }
  }

  // 6. Active procurement stage readiness: 5 points
  if (project.stage && project.stage.trim()) {
    availablePoints += 5;
    const normalizedStage = normalizeText(project.stage);
    if (
      normalizedStage.includes("planning") ||
      normalizedStage.includes("tendering") ||
      normalizedStage.includes("tender") ||
      normalizedStage.includes("under construction") ||
      normalizedStage.includes("approved") ||
      normalizedStage.includes("pre construction")
    ) {
      matchedPoints += 5;
      reasons.push(`Active procurement stage: ${project.stage}`);
    }
  }

  // Score only the dimensions we can evaluate.
  const score =
    availablePoints === 0
      ? null
      : Math.round((matchedPoints / availablePoints) * 100);

  return {
    score,
    matchedPoints,
    availablePoints,
    reasons,
    unknowns,
    matchedProducts,
    matchedCustomerSegments,
    algorithm: "RULE_BASED_V2",
  };
}