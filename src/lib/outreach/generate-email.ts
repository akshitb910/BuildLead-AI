import { generateAiText, logAiGeneration } from "@/src/lib/ai/provider";
import { recordAuditLog } from "@/src/lib/audit/log";
import { parseBusinessBlueprint } from "@/src/lib/business/blueprint";
import { pool } from "@/src/lib/db/pool";
import { getBusinessUsageSummary } from "@/src/lib/quotas/usage";

export type OutreachTone = "consultative" | "executive" | "direct";

export type EmailDraftContext = {
  businessName: string;
  businessIndustry: string;
  businessLocation: string;
  businessWebsite: string | null;
  businessUsp?: string;
  industryBenchmarks?: string[];
  certifications?: string[];
  primaryGoal?: string;
  salesOffer?: string;
  customOutreachDemands?: string;
  senderName: string;
  senderTitle?: string;
  projectName: string;
  projectLocation: string | null;
  projectType: string | null;
  projectStage: string | null;
  estimatedBudget: string | null;
  timeline: string | null;
  matchReasons: string[];
  products: Array<{
    name: string;
    category: string | null;
    applications: string[];
    customerSegments: string[];
  }>;
  recipientName: string | null;
  recipientRole: string | null;
  organizationName: string | null;
  tone: OutreachTone;
  customNotes?: string;
};

export type ComposedEmail = {
  subject: string;
  body: string;
  modelUsed: string;
};

/**
 * Deterministic high-quality B2B outreach email composer used when no external
 * LLM key is configured (or as a fallback). Never sends automatically.
 */
export function composeFallbackOutreachEmail(
  ctx: EmailDraftContext
): ComposedEmail {
  const greeting = ctx.recipientName
    ? `Hi ${ctx.recipientName.split(/\s+/)[0]},`
    : ctx.organizationName
      ? `Hello ${ctx.organizationName} Team,`
      : "Hello,";

  const topProducts = ctx.products.slice(0, 2);
  const productPhrase =
    topProducts.length > 0
      ? topProducts.map((p) => p.name).join(" and ")
      : `${ctx.businessIndustry} solutions`;

  const applications = [
    ...new Set(topProducts.flatMap((p) => p.applications)),
  ].slice(0, 3);

  const segments = [
    ...new Set(topProducts.flatMap((p) => p.customerSegments)),
  ].slice(0, 3);

  const locationPart = ctx.projectLocation ? ` in ${ctx.projectLocation}` : "";
  const stagePart = ctx.projectStage
    ? ` as it moves through the ${ctx.projectStage.toLowerCase()} phase`
    : "";

  const subject =
    ctx.tone === "direct"
      ? `${productPhrase} supply for ${ctx.projectName}`
      : ctx.tone === "executive"
        ? `Partnership inquiry: ${ctx.projectName} — ${ctx.businessName}`
        : `Supporting ${ctx.projectName}${locationPart} with ${productPhrase}`;

  const opener =
    ctx.tone === "direct"
      ? `I noticed the upcoming ${ctx.projectName}${locationPart}${stagePart} and wanted to introduce ${ctx.businessName}.`
      : ctx.tone === "executive"
        ? `We have been following the progress on ${ctx.projectName}${locationPart}${stagePart} and see strong alignment with the ${ctx.businessIndustry} supply capabilities we deliver at ${ctx.businessName}.`
        : `I came across the ${ctx.projectName} development${locationPart}${stagePart} and thought our team at ${ctx.businessName} could be a valuable specification and supply partner.`;

  const valueLines: string[] = [];
  if (ctx.businessUsp) {
    valueLines.push(ctx.businessUsp);
  } else if (applications.length > 0) {
    valueLines.push(
      `We specialize in ${productPhrase} engineered for ${applications.join(", ")}.`
    );
  } else {
    valueLines.push(
      `We supply ${productPhrase} tailored for large-scale ${ctx.projectType || "commercial"} projects.`
    );
  }

  if (segments.length > 0) {
    valueLines.push(
      `Our catalog is widely specified by ${segments.join(", ")} requiring reliable project timelines, consistent batch quality, and competitive commercial pricing.`
    );
  }

  if (ctx.certifications && ctx.certifications.length > 0) {
    valueLines.push(`Certified for ${ctx.certifications.slice(0, 3).join(", ")}.`);
  }

  if (ctx.customNotes?.trim()) {
    valueLines.push(ctx.customNotes.trim());
  }

  const cta = ctx.salesOffer?.trim()
    ? ctx.salesOffer.trim()
    : ctx.tone === "direct"
      ? "Would you be open to a brief 10-minute call next week, or should I send over our technical spec sheet and sample kit?"
      : "I would be glad to share our project specification brochure and physical sample kit for your evaluation team. Would you have 15 minutes next week for a quick introduction?";

  const websiteLine = ctx.businessWebsite ? `\n${ctx.businessWebsite}` : "";
  const senderLine = ctx.senderTitle
    ? `${ctx.senderName} · ${ctx.senderTitle}`
    : ctx.senderName;

  const body = [
    greeting,
    "",
    opener,
    "",
    valueLines.join(" "),
    "",
    cta,
    "",
    "Best regards,",
    senderLine,
    `${ctx.businessName} · ${ctx.businessLocation}${websiteLine}`,
  ].join("\n");

  return {
    subject: subject.slice(0, 200),
    body,
    modelUsed: "TEMPLATE_COMPOSER_V1",
  };
}

export async function ensureDefaultEmailAccount(
  businessId: number,
  userEmail: string
): Promise<number> {
  const existing = await pool.query<{ id: number }>(
    `
    SELECT "id"
    FROM "emailAccount"
    WHERE "businessId" = $1
    ORDER BY "id" ASC
    LIMIT 1
    `,
    [businessId]
  );

  if (existing.rows[0]) {
    return existing.rows[0].id;
  }

  const created = await pool.query<{ id: number }>(
    `
    INSERT INTO "emailAccount" ("businessId", "email", "provider")
    VALUES ($1, $2, 'BUILDLEAD_OUTREACH')
    RETURNING "id"
    `,
    [businessId, userEmail]
  );

  return created.rows[0].id;
}

export async function generateOutreachEmailDraft(params: {
  businessId: number;
  opportunityId: number;
  userId: number;
  userEmail: string;
  userName: string | null;
  toEmail?: string;
  tone?: OutreachTone;
  customNotes?: string;
  campaignId?: number | null;
}): Promise<{
  email: {
    id: number;
    toEmail: string;
    subject: string;
    body: string;
    status: string;
    createdAt: string;
  };
  modelUsed: string;
}> {
  const usage = await getBusinessUsageSummary(params.businessId, params.userId);
  if (usage.aiEmails.exceeded) {
    throw new Error(
      `Monthly AI email generation quota reached (${usage.aiEmails.used}/${usage.aiEmails.limit} on ${usage.plan} plan).`
    );
  }

  const oppRes = await pool.query<{
    opportunityId: number;
    qualificationReason: string | null;
    projectName: string;
    projectLocation: string | null;
    projectType: string | null;
    projectStage: string | null;
    estimatedBudget: string | null;
    timeline: string | null;
    businessName: string;
    businessIndustry: string;
    businessLocation: string;
    businessWebsite: string | null;
    businessDescription: string | null;
    organizationName: string | null;
    contactName: string | null;
    contactRole: string | null;
    contactEmail: string | null;
  }>(
    `
    SELECT
      o."id" AS "opportunityId",
      o."qualificationReason",
      p."name" AS "projectName",
      p."location" AS "projectLocation",
      p."projectType" AS "projectType",
      p."stage" AS "projectStage",
      p."estimatedBudget" AS "estimatedBudget",
      p."timeline" AS "timeline",
      b."name" AS "businessName",
      b."industry" AS "businessIndustry",
      b."location" AS "businessLocation",
      b."website" AS "businessWebsite",
      b."description" AS "businessDescription",
      org."name" AS "organizationName",
      c."fullName" AS "contactName",
      c."role" AS "contactRole",
      c."email" AS "contactEmail"
    FROM "opportunity" o
    INNER JOIN "business" b ON b."id" = o."businessId"
    INNER JOIN "project" p ON p."id" = o."projectId"
    LEFT JOIN "organization" org ON org."id" = o."organizationId"
    LEFT JOIN "contact" c ON c."id" = o."contactId"
    WHERE o."id" = $1 AND o."businessId" = $2
    LIMIT 1
    `,
    [params.opportunityId, params.businessId]
  );

  const row = oppRes.rows[0];
  if (!row) {
    throw new Error("Opportunity not found");
  }

  const blueprint = parseBusinessBlueprint(row.businessDescription);
  const resolvedTone: OutreachTone = params.tone || blueprint.brandVoice || "consultative";

  const productsRes = await pool.query<{
    name: string;
    category: string | null;
    applications: string[];
    customerSegments: string[];
  }>(
    `
    SELECT "name", "category", "applications", "customerSegments"
    FROM "product"
    WHERE "businessId" = $1
    ORDER BY "id" ASC
    LIMIT 8
    `,
    [params.businessId]
  );

  let matchReasons: string[] = [];
  if (row.qualificationReason) {
    try {
      const parsed = JSON.parse(row.qualificationReason) as {
        reasons?: unknown;
      };
      if (Array.isArray(parsed.reasons)) {
        matchReasons = parsed.reasons.filter(
          (r): r is string => typeof r === "string"
        );
      }
    } catch {
      // Ignore unparseable legacy strings
    }
  }

  const combinedNotes = [
    blueprint.customOutreachDemands,
    params.customNotes?.trim() || "",
  ]
    .filter(Boolean)
    .join(" | ");

  const ctx: EmailDraftContext = {
    businessName: row.businessName,
    businessIndustry: row.businessIndustry,
    businessLocation: row.businessLocation,
    businessWebsite: row.businessWebsite,
    businessUsp: blueprint.usp || undefined,
    industryBenchmarks:
      blueprint.industryBenchmarks.length > 0
        ? blueprint.industryBenchmarks
        : undefined,
    certifications:
      blueprint.certifications.length > 0
        ? blueprint.certifications
        : undefined,
    primaryGoal: blueprint.primaryGoal || undefined,
    salesOffer: blueprint.salesOffer || undefined,
    customOutreachDemands: blueprint.customOutreachDemands || undefined,
    senderName: blueprint.senderName || params.userName || row.businessName,
    senderTitle: blueprint.senderTitle || undefined,
    projectName: row.projectName,
    projectLocation: row.projectLocation,
    projectType: row.projectType,
    projectStage: row.projectStage,
    estimatedBudget: row.estimatedBudget,
    timeline: row.timeline,
    matchReasons,
    products: productsRes.rows,
    recipientName: row.contactName,
    recipientRole: row.contactRole,
    organizationName: row.organizationName,
    tone: resolvedTone,
    customNotes: combinedNotes || undefined,
  };

  let composed = composeFallbackOutreachEmail(ctx);
  let inputTokens: number | null = null;
  let outputTokens: number | null = null;

  const systemPrompt = `You are an elite B2B enterprise sales copywriter tailored to the seller's industry (${row.businessIndustry}).
Write a concise, genuine, high-converting cold outreach email (under 170 words) referencing the specific opportunity/project, location, and matching products or services.
Tone: ${resolvedTone}.
If the seller specified industryBenchmarks ("who they want to be positioned like"), match that level of brand authority and polish WITHOUT claiming to be that other company.
Follow any customOutreachDemands and salesOffer from the business blueprint faithfully.
Return strictly valid JSON with keys: { "subject": string, "body": string }.
Never invent fake case studies, fake discounts, or fake contact details.`;

  const userPrompt = JSON.stringify(ctx, null, 2);

  try {
    const aiResult = await generateAiText({
      systemPrompt,
      userPrompt,
      jsonMode: true,
      temperature: 0.5,
    });

    if (aiResult) {
      const parsed = JSON.parse(aiResult.text) as Record<string, unknown>;
      if (
        typeof parsed.subject === "string" &&
        parsed.subject.trim() &&
        typeof parsed.body === "string" &&
        parsed.body.trim()
      ) {
        composed = {
          subject: parsed.subject.trim().slice(0, 200),
          body: parsed.body.trim(),
          modelUsed: `${aiResult.provider}:${aiResult.model}`,
        };
        inputTokens = aiResult.inputTokens;
        outputTokens = aiResult.outputTokens;
      }
    }
  } catch (error) {
    console.warn("AI email generation fell back to template composer:", error);
  }

  const emailAccountId = await ensureDefaultEmailAccount(
    params.businessId,
    params.userEmail
  );

  const recipientEmail =
    params.toEmail?.trim() || row.contactEmail || "recipient@example.com";

  const saved = await pool.query<{
    id: number;
    toEmail: string;
    subject: string;
    body: string;
    status: string;
    createdAt: string;
  }>(
    `
    INSERT INTO "email" (
      "emailAccountId",
      "campaignId",
      "opportunityId",
      "toEmail",
      "subject",
      "body",
      "direction",
      "status"
    )
    VALUES ($1, $2, $3, $4, $5, $6, 'OUTBOUND', 'DRAFT')
    RETURNING "id", "toEmail", "subject", "body", "status", "createdAt"
    `,
    [
      emailAccountId,
      params.campaignId ?? null,
      params.opportunityId,
      recipientEmail,
      composed.subject,
      composed.body,
    ]
  );

  await logAiGeneration({
    userId: params.userId,
    opportunityId: params.opportunityId,
    type: "OUTREACH_EMAIL",
    model: composed.modelUsed,
    prompt: userPrompt,
    output: JSON.stringify(composed),
    inputTokens,
    outputTokens,
  });

  await recordAuditLog({
    userId: params.userId,
    businessId: params.businessId,
    action: "OUTREACH_DRAFT_CREATED",
    entityType: "Email",
    entityId: saved.rows[0].id,
    metadata: {
      opportunityId: params.opportunityId,
      modelUsed: composed.modelUsed,
      tone: resolvedTone,
    },
  });

  return {
    email: saved.rows[0],
    modelUsed: composed.modelUsed,
  };
}
