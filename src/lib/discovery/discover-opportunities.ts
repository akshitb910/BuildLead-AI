import { generateAiText, getConfiguredAiProvider } from "@/src/lib/ai/provider";
import { parseBusinessBlueprint } from "@/src/lib/business/blueprint";
import { pool } from "@/src/lib/db/pool";
import {
  completeAgentRun,
  createNotification,
  recordAuditLog,
  startAgentRun,
} from "@/src/lib/audit/log";
import {
  isFirecrawlConfigured,
  scrapeUrl,
  searchWeb,
} from "@/src/lib/firecrawl/client";
import { buildDiscoveryQueries } from "@/src/lib/discovery/build-queries";
import {
  isLikelyNonProjectSource,
  normalizeSourceUrl,
  parseProjectFromSource,
  type ParsedProject,
} from "@/src/lib/discovery/parse-project";
import {
  scoreOpportunity,
  type MatchingProduct,
  type MatchingRules,
} from "@/src/lib/matching/score-opportunity";
import { getBusinessUsageSummary } from "@/src/lib/quotas/usage";

export type DiscoveryRequestOptions = {
  businessId: number;
  userId: number;
  customQuery?: string;
  targetUrl?: string;
  limit?: number;
  maxQueries?: number;
  worldwideMode?: boolean;
};

export type DiscoveredOpportunityItem = {
  opportunityId: number;
  projectId: number;
  projectName: string;
  location: string | null;
  projectType: string | null;
  stage: string | null;
  estimatedBudget: string | null;
  relevanceScore: number | null;
  sourceUrl: string;
  reused: boolean;
  updated?: boolean;
};

export type DiscoveryRunResult = {
  runId: number;
  queriesUsed: string[];
  discoveredCount: number;
  reusedCount: number;
  updatedCount: number;
  skippedDuplicateCount: number;
  filteredOutCount: number;
  cachedSourceCount: number;
  opportunities: DiscoveredOpportunityItem[];
  quotaRemaining: number;
};

type BusinessRow = {
  id: number;
  name: string;
  industry: string;
  location: string;
  description: string | null;
};

type DiscoveryRuleRow = MatchingRules & {
  companyTypes?: string[];
};

type ProductRow = MatchingProduct & { id: number };

async function persistParsedProject(
  businessId: number,
  parsed: ParsedProject,
  products: ProductRow[],
  rules: MatchingRules,
  sourceType: string
): Promise<
  | { outcome: "DUPLICATE" }
  | { outcome: "CREATED" | "REUSED" | "UPDATED"; item: DiscoveredOpportunityItem }
> {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    await client.query(
      `SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))`,
      ["BUILDLEAD_SOURCE", parsed.sourceUrl]
    );

    // 1. Source URL caching & reuse check
    const existingSource = await client.query<{ id: number; projectId: number }>(
      `
      SELECT "id", "projectId"
      FROM "projectSource"
      WHERE "url" = $1
      ORDER BY "id" ASC
      LIMIT 1
      `,
      [parsed.sourceUrl]
    );

    let projectId: number;
    let reused = false;

    if (existingSource.rows[0]) {
      projectId = existingSource.rows[0].projectId;
      reused = true;

      const existingOpp = await client.query<{ id: number }>(
        `
        SELECT "id"
        FROM "opportunity"
        WHERE "businessId" = $1 AND "projectId" = $2
        LIMIT 1
        `,
        [businessId, projectId]
      );

      if (existingOpp.rows[0]) {
        await client.query("ROLLBACK");
        return { outcome: "DUPLICATE" };
      }
    } else {
      // 2. Name + Location check within the business — if found via a NEW source URL,
      //    refresh the project with the latest stage, budget, timeline & news source!
      const nameDup = await client.query<{
        opportunityId: number;
        projectId: number;
        relevanceScore: number | null;
      }>(
        `
        SELECT
          o."id" AS "opportunityId",
          p."id" AS "projectId",
          o."relevanceScore"
        FROM "opportunity" o
        INNER JOIN "project" p ON p."id" = o."projectId"
        WHERE o."businessId" = $1
          AND lower(trim(p."name")) = lower(trim($2::text))
          AND lower(trim(COALESCE(p."location", ''))) = lower(trim(COALESCE($3::text, '')))
        LIMIT 1
        `,
        [businessId, parsed.name, parsed.location]
      );

      if (nameDup.rows[0]) {
        const existing = nameDup.rows[0];
        await client.query(
          `
          UPDATE "project"
          SET
            "description" = COALESCE(NULLIF($2, ''), "description"),
            "stage" = COALESCE(NULLIF($3, ''), "stage"),
            "estimatedBudget" = COALESCE(NULLIF($4, ''), "estimatedBudget"),
            "timeline" = COALESCE(NULLIF($5, ''), "timeline"),
            "extractedMetadata" = COALESCE("extractedMetadata", '{}'::jsonb) || $6::jsonb
          WHERE "id" = $1
          `,
          [
            existing.projectId,
            parsed.description,
            parsed.stage,
            parsed.estimatedBudget,
            parsed.timeline,
            JSON.stringify({
              lastRefreshedAt: new Date().toISOString(),
              latestSourceUrl: parsed.sourceUrl,
              latestSourceTitle: parsed.sourceTitle,
            }),
          ]
        );

        await client.query(
          `
          INSERT INTO "projectSource" (
            "projectId",
            "url",
            "title",
            "sourceType",
            "excerpt",
            "metadata"
          )
          VALUES ($1, $2, $3, $4, $5, $6::jsonb)
          `,
          [
            existing.projectId,
            parsed.sourceUrl,
            parsed.sourceTitle,
            sourceType,
            parsed.excerpt,
            JSON.stringify({
              updateRefresh: true,
              confidenceScore: parsed.confidenceScore,
            }),
          ]
        );

        await client.query("COMMIT");
        return {
          outcome: "UPDATED",
          item: {
            opportunityId: existing.opportunityId,
            projectId: existing.projectId,
            projectName: parsed.name,
            location: parsed.location,
            projectType: parsed.projectType,
            stage: parsed.stage,
            estimatedBudget: parsed.estimatedBudget,
            relevanceScore: existing.relevanceScore,
            sourceUrl: parsed.sourceUrl,
            reused: false,
            updated: true,
          },
        };
      }

      // 3. Create new Project with Phase 3 intelligence columns
      const projectInsert = await client.query<{ id: number }>(
        `
        INSERT INTO "project" (
          "name",
          "description",
          "location",
          "projectType",
          "stage",
          "estimatedBudget",
          "timeline",
          "confidenceScore",
          "extractedMetadata"
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)
        RETURNING "id"
        `,
        [
          parsed.name,
          parsed.description,
          parsed.location,
          parsed.projectType,
          parsed.stage,
          parsed.estimatedBudget,
          parsed.timeline,
          parsed.confidenceScore,
          JSON.stringify({
            stakeholders: parsed.stakeholders,
            inferredMaterials: parsed.inferredMaterials,
            extractedBy: "RULE_PARSER_V2",
          }),
        ]
      );

      projectId = projectInsert.rows[0].id;

      // 4. Persist cached ProjectSource
      await client.query(
        `
        INSERT INTO "projectSource" (
          "projectId",
          "url",
          "title",
          "sourceType",
          "excerpt",
          "metadata"
        )
        VALUES ($1, $2, $3, $4, $5, $6::jsonb)
        `,
        [
          projectId,
          parsed.sourceUrl,
          parsed.sourceTitle,
          sourceType,
          parsed.excerpt,
          JSON.stringify({
            confidenceScore: parsed.confidenceScore,
            stakeholders: parsed.stakeholders,
          }),
        ]
      );
    }

    // 5. Optionally create/link primary stakeholder Organization
    let organizationId: number | null = null;
    if (parsed.stakeholders.length > 0) {
      const primaryOrg = parsed.stakeholders[0];
      const existingOrg = await client.query<{ id: number }>(
        `
        SELECT "id"
        FROM "organization"
        WHERE lower(trim("name")) = lower(trim($1))
        LIMIT 1
        `,
        [primaryOrg.name]
      );

      if (existingOrg.rows[0]) {
        organizationId = existingOrg.rows[0].id;
      } else {
        const orgInsert = await client.query<{ id: number }>(
          `
          INSERT INTO "organization" ("name", "industry", "location", "description")
          VALUES ($1, $2, $3, $4)
          RETURNING "id"
          `,
          [
            primaryOrg.name,
            primaryOrg.role,
            parsed.location,
            `Identified as ${primaryOrg.role} for ${parsed.name}`,
          ]
        );
        organizationId = orgInsert.rows[0].id;
      }
    }

    // 6. Score opportunity immediately using upgraded matching engine
    const match = scoreOpportunity(
      {
        name: parsed.name,
        description: parsed.description,
        location: parsed.location,
        projectType: parsed.projectType,
        stage: parsed.stage,
      },
      products,
      rules
    );

    const status =
      match.score !== null && match.score >= 65 ? "QUALIFIED" : "DISCOVERED";

    const qualificationReason = JSON.stringify({
      reasons: match.reasons,
      unknowns: match.unknowns,
      matchedPoints: match.matchedPoints,
      availablePoints: match.availablePoints,
      matchedProducts: match.matchedProducts,
      matchedCustomerSegments: match.matchedCustomerSegments,
      algorithm: match.algorithm,
    });

    const oppInsert = await client.query<{ id: number }>(
      `
      INSERT INTO "opportunity" (
        "businessId",
        "projectId",
        "organizationId",
        "status",
        "relevanceScore",
        "qualificationReason"
      )
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING "id"
      `,
      [
        businessId,
        projectId,
        organizationId,
        status,
        match.score,
        qualificationReason,
      ]
    );

    await client.query("COMMIT");

    return {
      outcome: reused ? "REUSED" : "CREATED",
      item: {
        opportunityId: oppInsert.rows[0].id,
        projectId,
        projectName: parsed.name,
        location: parsed.location,
        projectType: parsed.projectType,
        stage: parsed.stage,
        estimatedBudget: parsed.estimatedBudget,
        relevanceScore: match.score,
        sourceUrl: parsed.sourceUrl,
        reused,
      },
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function runProjectDiscovery(
  options: DiscoveryRequestOptions
): Promise<DiscoveryRunResult> {
  if (!isFirecrawlConfigured()) {
    throw new Error(
      "FIRECRAWL_API_KEY is not configured. Set FIRECRAWL_API_KEY in your environment variables to run live project discovery."
    );
  }

  const usage = await getBusinessUsageSummary(options.businessId, options.userId);
  if (!usage.accessAllowed) {
    throw new Error(
      usage.blockReason ||
        "Your 3-day free preview has ended. Subscribe on Plans & Billing to continue discovering projects."
    );
  }
  if (usage.discoveryRuns.exceeded) {
    throw new Error(
      `Monthly project discovery quota reached (${usage.discoveryRuns.used}/${usage.discoveryRuns.limit} on ${usage.plan} plan).`
    );
  }

  const [businessRes, productsRes, rulesRes, runCountRes] = await Promise.all([
    pool.query<BusinessRow>(
      `SELECT "id", "name", "industry", "location", "description" FROM "business" WHERE "id" = $1 LIMIT 1`,
      [options.businessId]
    ),
    pool.query<ProductRow>(
      `
      SELECT "id", "name", "category", "description", "applications", "customerSegments"
      FROM "product"
      WHERE "businessId" = $1
      `,
      [options.businessId]
    ),
    pool.query<DiscoveryRuleRow>(
      `
      SELECT "locations", "companyTypes", "projectTypes", "keywords"
      FROM "targetRule"
      WHERE "businessId" = $1
      LIMIT 1
      `,
      [options.businessId]
    ),
    pool.query<{ count: string }>(
      `
      SELECT COUNT(*)::text AS count
      FROM "agentRun"
      WHERE "businessId" = $1 AND "type" = 'PROJECT_DISCOVERY'
      `,
      [options.businessId]
    ),
  ]);

  const business = businessRes.rows[0];
  if (!business) {
    throw new Error("Business not found");
  }

  const blueprint = parseBusinessBlueprint(business.description);
  const rotationIndex = Number(runCountRes.rows[0]?.count ?? 0);
  const worldwideMode =
    typeof options.worldwideMode === "boolean"
      ? options.worldwideMode
      : blueprint.worldwideDiscovery;

  const products = productsRes.rows;
  const rules: DiscoveryRuleRow = rulesRes.rows[0] ?? {
    locations: [],
    companyTypes: [],
    projectTypes: [],
    keywords: [],
  };

  const queriesUsed = options.targetUrl
    ? [`URL: ${options.targetUrl}`]
    : buildDiscoveryQueries(
        business,
        products,
        rules,
        options.customQuery,
        {
          maxQueries: options.maxQueries ?? 4,
          worldwideMode,
          rotationIndex,
        }
      );

  const runId = await startAgentRun({
    userId: options.userId,
    businessId: options.businessId,
    type: "PROJECT_DISCOVERY",
    metadata: {
      queriesUsed,
      worldwideMode,
      rotationIndex,
      targetUrl: options.targetUrl ?? null,
    },
  });

  try {
    const candidates: Array<{
      url: string;
      title?: string;
      description?: string;
      markdown?: string;
      sourceType: string;
    }> = [];

    let cachedSourceCount = 0;

    if (options.targetUrl) {
      const normalized = normalizeSourceUrl(options.targetUrl);
      if (!normalized) {
        throw new Error("Please provide a valid HTTP or HTTPS URL.");
      }

      // Check source cache before calling Firecrawl scrape
      const cached = await pool.query<{
        projectId: number;
        title: string | null;
        excerpt: string | null;
      }>(
        `SELECT "projectId", "title", "excerpt" FROM "projectSource" WHERE "url" = $1 LIMIT 1`,
        [normalized]
      );

      if (cached.rows[0]) {
        cachedSourceCount += 1;
        candidates.push({
          url: normalized,
          title: cached.rows[0].title ?? undefined,
          description: cached.rows[0].excerpt ?? undefined,
          sourceType: "FIRECRAWL_SCRAPE",
        });
      } else {
        const scraped = await scrapeUrl(normalized);
        candidates.push({
          url: normalized,
          title: scraped.title,
          description: scraped.description,
          markdown: scraped.markdown,
          sourceType: "FIRECRAWL_SCRAPE",
        });
      }
    } else {
      const limitPerQuery = Math.min(Math.max(options.limit ?? 4, 1), 8);
      const seenUrls = new Set<string>();

      for (const query of queriesUsed) {
        const searchResults = await searchWeb(query, { limit: limitPerQuery });

        for (const item of searchResults) {
          const normalized = normalizeSourceUrl(item.url);
          if (!normalized || seenUrls.has(normalized)) continue;
          seenUrls.add(normalized);

          // Check cache in DB to avoid redundant scraping
          const cached = await pool.query<{ id: number }>(
            `SELECT "id" FROM "projectSource" WHERE "url" = $1 LIMIT 1`,
            [normalized]
          );

          if (cached.rows[0]) {
            cachedSourceCount += 1;
            candidates.push({
              url: normalized,
              title: item.title,
              description: item.description,
              markdown: item.markdown,
              sourceType: "FIRECRAWL_SEARCH",
            });
            continue;
          }

          let markdown = item.markdown;
          let title = item.title;
          let description = item.description;

          if (!markdown || markdown.length < 150) {
            try {
              const scraped = await scrapeUrl(normalized, { timeoutMs: 15_000 });
              markdown = scraped.markdown || markdown;
              title = scraped.title || title;
              description = scraped.description || description;
            } catch {
              // Fall back to search snippet if individual page scrape fails
            }
          }

          candidates.push({
            url: normalized,
            title,
            description,
            markdown,
            sourceType: "FIRECRAWL_SEARCH",
          });
        }
      }
    }

    let discoveredCount = 0;
    let reusedCount = 0;
    let updatedCount = 0;
    let skippedDuplicateCount = 0;
    let filteredOutCount = 0;
    const opportunities: DiscoveredOpportunityItem[] = [];
    const aiAvailable = getConfiguredAiProvider() !== "none";

    for (const candidate of candidates) {
      if (!options.targetUrl && isLikelyNonProjectSource(candidate)) {
        filteredOutCount += 1;
        continue;
      }

      let parsed = parseProjectFromSource(candidate, {
        allowNoise: Boolean(options.targetUrl),
      });
      if (!parsed) {
        filteredOutCount += 1;
        continue;
      }

      // When Gemini/OpenAI is configured, validate & refine project extraction
      if (aiAvailable && !options.targetUrl) {
        try {
          const aiRes = await generateAiText({
            systemPrompt: `You extract structured B2B business opportunities, expansions, capex investments, launches, funding rounds, or procurement tenders from articles for any industry.
Return strictly JSON:
{
  "isRealProject": boolean (false for generic market-size reports, industry forecasts, SEO listicles, or how-to guides; true for a specific named company launch, expansion, capex project, new facility/outlet, funding round, or tender),
  "name": string (clean concise opportunity/project name, max 120 chars),
  "summary": string (2-3 sentence factual opportunity summary),
  "location": string | null,
  "projectType": string | null,
  "stage": "Planning" | "Tendering" | "Under Construction" | "Completed" | null,
  "estimatedBudget": string | null,
  "timeline": string | null,
  "developer": string | null
}`,
            userPrompt: JSON.stringify({
              businessIndustry: business.industry,
              businessGoalBrief: business.description || "",
              targetClientTypes: rules.companyTypes ?? [],
              url: candidate.url,
              title: candidate.title || "",
              excerpt: (candidate.markdown || candidate.description || "").slice(
                0,
                2500
              ),
            }),
            jsonMode: true,
            temperature: 0.1,
            timeoutMs: 12_000,
          });

          if (aiRes) {
            const refined = JSON.parse(aiRes.text) as Record<string, unknown>;
            if (refined.isRealProject === false) {
              filteredOutCount += 1;
              continue;
            }
            parsed = {
              ...parsed,
              name:
                typeof refined.name === "string" && refined.name.trim().length >= 5
                  ? refined.name.trim().slice(0, 180)
                  : parsed.name,
              description:
                typeof refined.summary === "string" &&
                refined.summary.trim().length >= 25
                  ? refined.summary.trim().slice(0, 1800)
                  : parsed.description,
              location:
                typeof refined.location === "string" && refined.location.trim()
                  ? refined.location.trim()
                  : parsed.location,
              projectType:
                typeof refined.projectType === "string" &&
                refined.projectType.trim()
                  ? refined.projectType.trim()
                  : parsed.projectType,
              stage:
                typeof refined.stage === "string" && refined.stage.trim()
                  ? refined.stage.trim()
                  : parsed.stage,
              estimatedBudget:
                typeof refined.estimatedBudget === "string" &&
                refined.estimatedBudget.trim()
                  ? refined.estimatedBudget.trim()
                  : parsed.estimatedBudget,
              timeline:
                typeof refined.timeline === "string" && refined.timeline.trim()
                  ? refined.timeline.trim()
                  : parsed.timeline,
              stakeholders:
                typeof refined.developer === "string" && refined.developer.trim()
                  ? [
                      { name: refined.developer.trim(), role: "Developer" },
                      ...parsed.stakeholders.filter(
                        (s) =>
                          s.name.toLowerCase() !==
                          (refined.developer as string).trim().toLowerCase()
                      ),
                    ].slice(0, 5)
                  : parsed.stakeholders,
              confidenceScore: Math.min(100, parsed.confidenceScore + 10),
            };
          }
        } catch {
          // Keep deterministic parser result on transient AI error
        }
      }

      const persisted = await persistParsedProject(
        options.businessId,
        parsed,
        products,
        rules,
        candidate.sourceType
      );

      if (persisted.outcome === "DUPLICATE") {
        skippedDuplicateCount += 1;
      } else if (persisted.outcome === "UPDATED") {
        updatedCount += 1;
        opportunities.push(persisted.item);
      } else if (persisted.outcome === "REUSED") {
        reusedCount += 1;
        opportunities.push(persisted.item);
      } else {
        discoveredCount += 1;
        opportunities.push(persisted.item);
      }
    }

    await completeAgentRun({
      runId,
      status: "COMPLETED",
      metadata: {
        queriesUsed,
        discoveredCount,
        reusedCount,
        updatedCount,
        skippedDuplicateCount,
        filteredOutCount,
        cachedSourceCount,
      },
    });

    await recordAuditLog({
      userId: options.userId,
      businessId: options.businessId,
      action: "PROJECT_DISCOVERY_COMPLETED",
      entityType: "AgentRun",
      entityId: runId,
      metadata: {
        discoveredCount,
        reusedCount,
        updatedCount,
        skippedDuplicateCount,
        filteredOutCount,
        cachedSourceCount,
      },
    });

    if (discoveredCount + reusedCount + updatedCount > 0) {
      await createNotification({
        userId: options.userId,
        type: "DISCOVERY_COMPLETE",
        title: `Discovered ${discoveredCount + reusedCount} new & ${updatedCount} updated project opportunities`,
        message: `Discovery run #${runId} for ${business.name} found ${discoveredCount} new, ${updatedCount} updated, and ${reusedCount} reused projects (${filteredOutCount} non-project pages filtered).`,
      });
    }

    return {
      runId,
      queriesUsed,
      discoveredCount,
      reusedCount,
      updatedCount,
      skippedDuplicateCount,
      filteredOutCount,
      cachedSourceCount,
      opportunities,
      quotaRemaining: Math.max(0, usage.discoveryRuns.remaining - 1),
    };
  } catch (error) {
    await completeAgentRun({
      runId,
      status: "FAILED",
      error: error instanceof Error ? error.message : "Discovery failed",
    });
    throw error;
  }
}
