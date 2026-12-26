import { generateAiText, logAiGeneration } from "@/src/lib/ai/provider";
import { recordAuditLog } from "@/src/lib/audit/log";
import { pool } from "@/src/lib/db/pool";
import {
  extractBudget,
  extractLocation,
  extractProjectType,
  extractStage,
  extractStakeholders,
  extractTimeline,
  inferMaterials,
  type ExtractedStakeholder,
} from "@/src/lib/discovery/parse-project";
import { getBusinessUsageSummary } from "@/src/lib/quotas/usage";

export type LeadIntelligenceResult = {
  estimatedBudget: string | null;
  timeline: string | null;
  stage: string | null;
  location: string | null;
  projectType: string | null;
  confidenceScore: number;
  materialsNeeded: string[];
  stakeholders: ExtractedStakeholder[];
  procurementWindow: string;
  recommendedAngle: string;
  qualificationSummary: string;
  modelUsed: string;
};

type OpportunityContextRow = {
  opportunityId: number;
  projectId: number;
  projectName: string;
  projectDescription: string | null;
  projectLocation: string | null;
  projectType: string | null;
  projectStage: string | null;
  estimatedBudget: string | null;
  timeline: string | null;
  businessName: string;
  businessIndustry: string;
  sourceExcerpt: string | null;
};

type ProductBriefRow = {
  name: string;
  category: string | null;
  applications: string[];
  customerSegments: string[];
};

function buildDeterministicIntelligence(
  ctx: OpportunityContextRow,
  products: ProductBriefRow[]
): LeadIntelligenceResult {
  const text = [
    ctx.projectName,
    ctx.projectDescription ?? "",
    ctx.sourceExcerpt ?? "",
  ].join(" ");

  const estimatedBudget = ctx.estimatedBudget || extractBudget(text);
  const timeline = ctx.timeline || extractTimeline(text);
  const location = ctx.projectLocation || extractLocation(text);
  const projectType = ctx.projectType || extractProjectType(text);
  const stage = ctx.projectStage || extractStage(text) || "Planning";
  const stakeholders = extractStakeholders(text);
  const materialsNeeded = inferMaterials(text, projectType);

  let confidenceScore = 50;
  if (location) confidenceScore += 10;
  if (projectType) confidenceScore += 10;
  if (estimatedBudget) confidenceScore += 12;
  if (timeline) confidenceScore += 8;
  if (stakeholders.length > 0) confidenceScore += 10;
  confidenceScore = Math.min(95, confidenceScore);

  const primaryProduct = products[0];
  const procurementWindow =
    stage === "Tendering"
      ? "Immediate (0–3 months): tender specification & vendor empanelment window"
      : stage === "Under Construction"
        ? "Near-term (2–6 months): finishing materials & subcontractor procurement"
        : "Early specification (3–9 months): ideal time to engage architects & developers";

  const recommendedAngle = primaryProduct
    ? `Position ${primaryProduct.name} for ${projectType || "this development"}${
        primaryProduct.customerSegments.length > 0
          ? ` tailored to ${primaryProduct.customerSegments.slice(0, 2).join(" & ")}`
          : ""
      }, emphasizing spec compliance, sample delivery, and bulk project pricing.`
    : `Reach out to the project procurement and design team with technical product specifications, project case studies, and sample kits.`;

  const qualificationSummary = `${ctx.projectName}${
    location ? ` in ${location}` : ""
  } is a ${stage.toLowerCase()}-stage ${
    projectType || "commercial"
  } opportunity${
    estimatedBudget ? ` (est. budget ${estimatedBudget})` : ""
  } aligned with ${ctx.businessName}'s ${ctx.businessIndustry} catalog.`;

  return {
    estimatedBudget,
    timeline,
    stage,
    location,
    projectType,
    confidenceScore,
    materialsNeeded,
    stakeholders,
    procurementWindow,
    recommendedAngle,
    qualificationSummary,
    modelUsed: "RULE_INTELLIGENCE_V1",
  };
}

export async function enrichOpportunityIntelligence(params: {
  businessId: number;
  opportunityId: number;
  userId: number;
}): Promise<LeadIntelligenceResult> {
  const usage = await getBusinessUsageSummary(params.businessId, params.userId);
  if (usage.aiEnrichments.exceeded) {
    throw new Error(
      `Monthly AI lead enrichment quota reached (${usage.aiEnrichments.used}/${usage.aiEnrichments.limit} on ${usage.plan} plan).`
    );
  }

  const ctxRes = await pool.query<OpportunityContextRow>(
    `
    SELECT
      o."id" AS "opportunityId",
      p."id" AS "projectId",
      p."name" AS "projectName",
      p."description" AS "projectDescription",
      p."location" AS "projectLocation",
      p."projectType" AS "projectType",
      p."stage" AS "projectStage",
      p."estimatedBudget" AS "estimatedBudget",
      p."timeline" AS "timeline",
      b."name" AS "businessName",
      b."industry" AS "businessIndustry",
      s."excerpt" AS "sourceExcerpt"
    FROM "opportunity" o
    INNER JOIN "business" b ON b."id" = o."businessId"
    INNER JOIN "project" p ON p."id" = o."projectId"
    LEFT JOIN LATERAL (
      SELECT "excerpt"
      FROM "projectSource"
      WHERE "projectId" = p."id"
      ORDER BY "retrievedAt" DESC, "id" DESC
      LIMIT 1
    ) s ON TRUE
    WHERE o."id" = $1 AND o."businessId" = $2
    LIMIT 1
    `,
    [params.opportunityId, params.businessId]
  );

  const ctx = ctxRes.rows[0];
  if (!ctx) {
    throw new Error("Opportunity not found");
  }

  const productsRes = await pool.query<ProductBriefRow>(
    `
    SELECT "name", "category", "applications", "customerSegments"
    FROM "product"
    WHERE "businessId" = $1
    ORDER BY "id" ASC
    LIMIT 10
    `,
    [params.businessId]
  );

  const fallback = buildDeterministicIntelligence(ctx, productsRes.rows);

  const systemPrompt = `You are a senior B2B construction and real-estate project intelligence analyst.
Return strictly valid JSON with keys:
- estimatedBudget (string or null)
- timeline (string or null)
- stage (one of: "Planning", "Tendering", "Under Construction", "Completed", or null)
- location (string or null)
- projectType (string or null)
- confidenceScore (integer 0-100)
- materialsNeeded (string[], up to 6 concise items)
- stakeholders (array of { "name": string, "role": string }, up to 5 real entities mentioned in text — never fabricate fake people)
- procurementWindow (concise string)
- recommendedAngle (1-2 sentence B2B sales angle)
- qualificationSummary (2 sentence executive summary)`;

  const userPrompt = JSON.stringify(
    {
      sellerBusiness: {
        name: ctx.businessName,
        industry: ctx.businessIndustry,
        products: productsRes.rows,
      },
      project: {
        name: ctx.projectName,
        location: ctx.projectLocation,
        type: ctx.projectType,
        stage: ctx.projectStage,
        budget: ctx.estimatedBudget,
        timeline: ctx.timeline,
        description: ctx.projectDescription,
        sourceExcerpt: ctx.sourceExcerpt,
      },
    },
    null,
    2
  );

  let intelligence: LeadIntelligenceResult = fallback;
  let inputTokens: number | null = null;
  let outputTokens: number | null = null;

  try {
    const aiResponse = await generateAiText({
      systemPrompt,
      userPrompt,
      jsonMode: true,
      temperature: 0.2,
    });

    if (aiResponse) {
      const parsed = JSON.parse(aiResponse.text) as Record<string, unknown>;
      inputTokens = aiResponse.inputTokens;
      outputTokens = aiResponse.outputTokens;

      const parsedStakeholders = Array.isArray(parsed.stakeholders)
        ? parsed.stakeholders
            .filter(
              (item): item is ExtractedStakeholder =>
                Boolean(item) &&
                typeof item === "object" &&
                typeof (item as Record<string, unknown>).name === "string" &&
                typeof (item as Record<string, unknown>).role === "string"
            )
            .slice(0, 5)
        : fallback.stakeholders;

      const parsedMaterials = Array.isArray(parsed.materialsNeeded)
        ? parsed.materialsNeeded
            .filter((item): item is string => typeof item === "string")
            .slice(0, 6)
        : fallback.materialsNeeded;

      intelligence = {
        estimatedBudget:
          typeof parsed.estimatedBudget === "string" && parsed.estimatedBudget.trim()
            ? parsed.estimatedBudget.trim()
            : fallback.estimatedBudget,
        timeline:
          typeof parsed.timeline === "string" && parsed.timeline.trim()
            ? parsed.timeline.trim()
            : fallback.timeline,
        stage:
          typeof parsed.stage === "string" && parsed.stage.trim()
            ? parsed.stage.trim()
            : fallback.stage,
        location:
          typeof parsed.location === "string" && parsed.location.trim()
            ? parsed.location.trim()
            : fallback.location,
        projectType:
          typeof parsed.projectType === "string" && parsed.projectType.trim()
            ? parsed.projectType.trim()
            : fallback.projectType,
        confidenceScore:
          typeof parsed.confidenceScore === "number" &&
          Number.isFinite(parsed.confidenceScore)
            ? Math.min(100, Math.max(0, Math.round(parsed.confidenceScore)))
            : fallback.confidenceScore,
        materialsNeeded:
          parsedMaterials.length > 0 ? parsedMaterials : fallback.materialsNeeded,
        stakeholders:
          parsedStakeholders.length > 0
            ? parsedStakeholders
            : fallback.stakeholders,
        procurementWindow:
          typeof parsed.procurementWindow === "string" &&
          parsed.procurementWindow.trim()
            ? parsed.procurementWindow.trim()
            : fallback.procurementWindow,
        recommendedAngle:
          typeof parsed.recommendedAngle === "string" &&
          parsed.recommendedAngle.trim()
            ? parsed.recommendedAngle.trim()
            : fallback.recommendedAngle,
        qualificationSummary:
          typeof parsed.qualificationSummary === "string" &&
          parsed.qualificationSummary.trim()
            ? parsed.qualificationSummary.trim()
            : fallback.qualificationSummary,
        modelUsed: `${aiResponse.provider}:${aiResponse.model}`,
      };
    }
  } catch (error) {
    console.warn("AI enrichment fell back to deterministic analysis:", error);
  }

  // Persist enriched intelligence on Project
  await pool.query(
    `
    UPDATE "project"
    SET
      "estimatedBudget" = COALESCE($1, "estimatedBudget"),
      "timeline" = COALESCE($2, "timeline"),
      "stage" = COALESCE($3, "stage"),
      "location" = COALESCE($4, "location"),
      "projectType" = COALESCE($5, "projectType"),
      "confidenceScore" = $6,
      "extractedMetadata" = $7::jsonb,
      "lastSeenAt" = NOW()
    WHERE "id" = $8
    `,
    [
      intelligence.estimatedBudget,
      intelligence.timeline,
      intelligence.stage,
      intelligence.location,
      intelligence.projectType,
      intelligence.confidenceScore,
      JSON.stringify({
        materialsNeeded: intelligence.materialsNeeded,
        stakeholders: intelligence.stakeholders,
        procurementWindow: intelligence.procurementWindow,
        recommendedAngle: intelligence.recommendedAngle,
        qualificationSummary: intelligence.qualificationSummary,
        modelUsed: intelligence.modelUsed,
        enrichedAt: new Date().toISOString(),
      }),
      ctx.projectId,
    ]
  );

  // If a primary stakeholder organization was discovered and opportunity has none, link it
  if (intelligence.stakeholders.length > 0) {
    const primary = intelligence.stakeholders[0];
    const orgCheck = await pool.query<{ organizationId: number | null }>(
      `SELECT "organizationId" FROM "opportunity" WHERE "id" = $1`,
      [ctx.opportunityId]
    );
    if (!orgCheck.rows[0]?.organizationId) {
      const existingOrg = await pool.query<{ id: number }>(
        `SELECT "id" FROM "organization" WHERE lower(trim("name")) = lower(trim($1)) LIMIT 1`,
        [primary.name]
      );
      const orgId =
        existingOrg.rows[0]?.id ??
        (
          await pool.query<{ id: number }>(
            `INSERT INTO "organization" ("name", "industry", "location") VALUES ($1, $2, $3) RETURNING "id"`,
            [primary.name, primary.role, intelligence.location]
          )
        ).rows[0].id;

      await pool.query(
        `UPDATE "opportunity" SET "organizationId" = $1 WHERE "id" = $2 AND "businessId" = $3`,
        [orgId, ctx.opportunityId, params.businessId]
      );
    }
  }

  await logAiGeneration({
    userId: params.userId,
    opportunityId: params.opportunityId,
    type: "LEAD_ENRICHMENT",
    model: intelligence.modelUsed,
    prompt: userPrompt,
    output: JSON.stringify(intelligence),
    inputTokens,
    outputTokens,
  });

  await recordAuditLog({
    userId: params.userId,
    businessId: params.businessId,
    action: "OPPORTUNITY_ENRICHED",
    entityType: "Opportunity",
    entityId: params.opportunityId,
    metadata: {
      modelUsed: intelligence.modelUsed,
      confidenceScore: intelligence.confidenceScore,
    },
  });

  return intelligence;
}
