import { generateAiText, logAiGeneration } from "@/src/lib/ai/provider";
import { recordAuditLog } from "@/src/lib/audit/log";
import { getUserContactProfile } from "@/src/lib/auth/verify-contact";
import { parseBusinessBlueprint } from "@/src/lib/business/blueprint";
import { pool } from "@/src/lib/db/pool";
import {
  buildCleanGreeting,
  cleanProjectTitleForEmail,
  verifyAndPolishEmailContent,
} from "@/src/lib/outreach/email-quality";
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
  senderMobile?: string | null;
  senderEmail?: string | null;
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
 * Deterministic high-converting B2B outreach email composer used when no external
 * LLM key is configured (or as a fallback). Never leaks internal prompt notes or
 * robotic desk greetings.
 */
export function composeFallbackOutreachEmail(
  ctx: EmailDraftContext
): ComposedEmail {
  const greeting = buildCleanGreeting(ctx.recipientName, ctx.organizationName);
  const { label: cleanProject, isDirectBrandInquiry } =
    cleanProjectTitleForEmail(ctx.projectName);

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
  const stagePart =
    !isDirectBrandInquiry &&
    ctx.projectStage &&
    !/active outreach/i.test(ctx.projectStage)
      ? ` as it moves through the ${ctx.projectStage.toLowerCase()} phase`
      : "";

  const subject = isDirectBrandInquiry
    ? `${productPhrase} partnership for ${cleanProject} — ${ctx.businessName}`
    : ctx.tone === "direct"
      ? `${productPhrase} supply for ${cleanProject}`
      : ctx.tone === "executive"
        ? `Partnership inquiry: ${cleanProject} — ${ctx.businessName}`
        : `Supporting ${cleanProject}${locationPart} with ${productPhrase}`;

  const opener = isDirectBrandInquiry
    ? `I am reaching out to connect with the team overseeing ${ctx.recipientRole || ctx.projectType || "procurement"} at ${cleanProject}${locationPart}.`
    : ctx.tone === "direct"
      ? `I noticed the upcoming ${cleanProject}${locationPart}${stagePart} and wanted to briefly introduce ${ctx.businessName}.`
      : ctx.tone === "executive"
        ? `We have been following ${cleanProject}${locationPart}${stagePart} and see strong alignment with the ${ctx.businessIndustry} capabilities we deliver at ${ctx.businessName}.`
        : `I came across ${cleanProject}${locationPart}${stagePart} and believe ${ctx.businessName} could be a dependable specification and supply partner for your team.`;

  const valueLines: string[] = [];
  if (ctx.businessUsp) {
    valueLines.push(ctx.businessUsp);
  } else if (applications.length > 0) {
    valueLines.push(
      `We specialize in ${productPhrase} engineered for ${applications.join(", ")}.`
    );
  } else {
    valueLines.push(
      `We deliver ${productPhrase} built for reliable quality, timely fulfillment, and competitive commercial terms.`
    );
  }

  if (segments.length > 0) {
    valueLines.push(
      `Our range is trusted by ${segments.join(", ")} for consistent batch quality, on-schedule delivery, and transparent commercial pricing.`
    );
  }

  if (ctx.certifications && ctx.certifications.length > 0) {
    valueLines.push(
      `Certified to ${ctx.certifications.slice(0, 3).join(", ")} standards.`
    );
  }

  // Only include genuinely customer-facing custom notes (strip internal AI role directives)
  const cleanCustomNote = (ctx.customNotes || "")
    .split("|")
    .map((part) => part.trim())
    .filter(
      (part) =>
        part &&
        !/^Address\s+.+\s+at\s+.+\s+specifically regarding\s+/i.test(part)
    )
    .join(" ");
  if (cleanCustomNote) {
    valueLines.push(cleanCustomNote);
  }

  const cta = ctx.salesOffer?.trim()
    ? ctx.salesOffer.trim()
    : ctx.tone === "direct"
      ? "Would you be open to a quick 10-minute call this week, or should I share our rate card and digital catalog?"
      : "I would be glad to share our digital catalog, commercial rate card, or arrange a brief 10-minute introduction at your convenience. Would it be helpful if I sent that over?";

  const signatureLines = [
    "Best regards,",
    ctx.senderTitle
      ? `${ctx.senderName} · ${ctx.senderTitle}`
      : ctx.senderName,
    `${ctx.businessName} · ${ctx.businessLocation}`,
  ];
  if (ctx.senderMobile) {
    signatureLines.push(`Phone / WhatsApp: ${ctx.senderMobile}`);
  }
  if (ctx.businessWebsite) {
    signatureLines.push(ctx.businessWebsite);
  }

  const rawBody = [
    greeting,
    "",
    opener,
    "",
    valueLines.join(" "),
    "",
    cta,
    "",
    ...signatureLines,
  ].join("\n");

  const polished = verifyAndPolishEmailContent({
    subject,
    body: rawBody,
    senderName: ctx.senderName,
    businessName: ctx.businessName,
    organizationName: ctx.organizationName,
  });

  return {
    subject: polished.subject,
    body: polished.body,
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
  if (!usage.accessAllowed) {
    throw new Error(
      usage.blockReason ||
        "Your 3-day free preview has ended. Subscribe on Plans & Billing to generate AI emails."
    );
  }
  if (usage.aiEmails.exceeded) {
    throw new Error(
      `Monthly AI email generation quota reached (${usage.aiEmails.used}/${usage.aiEmails.limit} on ${usage.plan} plan).`
    );
  }

  const [oppRes, contactProfile] = await Promise.all([
    pool.query<{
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
    ),
    getUserContactProfile(params.userId).catch(() => null),
  ]);

  const row = oppRes.rows[0];
  if (!row) {
    throw new Error("Opportunity not found");
  }

  const blueprint = parseBusinessBlueprint(row.businessDescription);
  const resolvedTone: OutreachTone =
    params.tone || blueprint.brandVoice || "consultative";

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

  const resolvedSenderName =
    contactProfile?.senderDisplayName ||
    blueprint.senderName ||
    params.userName ||
    row.businessName;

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
    senderName: resolvedSenderName,
    senderTitle: blueprint.senderTitle || undefined,
    senderMobile: contactProfile?.mobileVerified
      ? contactProfile.mobileNumber
      : null,
    senderEmail: contactProfile?.emailVerified
      ? contactProfile.officialEmail
      : params.userEmail,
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

  const systemPrompt = `You are a senior B2B enterprise account executive writing on behalf of ${row.businessName} (${row.businessIndustry}).
Write a crisp, natural, high-reply-rate 1-to-1 cold email (90-145 words).

STRICT QUALITY RULES:
1. Subject line: short (4-9 words), specific, natural lowercase/sentence case, zero spammy words ("FREE", "URGENT", "!!!", "synergy").
2. Greeting: Use the recipient's real first name ONLY if recipientName is an actual person's name. If recipientName is a desk/office/team (e.g. "Procurement Desk", "Corporate Contact Desk"), write "Hello <Organization> Team," — NEVER "Hi Procurement," or "Dear Sir/Madam,".
3. Opening line: Jump straight into relevance (their company, role, or project). NEVER start with "I hope this email finds you well" or "My name is...".
4. Value body: 2-3 tight sentences connecting the seller's real products, USP, and certifications to the buyer's exact need. Never fabricate metrics, case studies, or claims.
5. Call to action: One frictionless question (e.g. asking permission to share catalog/rate card or a 10-minute call).
6. Signature: Clean sign-off with senderName, senderTitle (if provided), businessName, businessLocation, senderMobile (if provided), and businessWebsite (if provided).
7. ZERO markdown formatting (no **bold**, no bullet asterisks), ZERO square-bracket placeholders like [Your Name], and NEVER copy internal instruction notes verbatim.
8. Tone: ${resolvedTone}. If industryBenchmarks are provided, match that caliber of brand polish without claiming to be those companies.

Return strictly valid JSON: { "subject": string, "body": string }.`;

  const userPrompt = JSON.stringify(ctx, null, 2);

  try {
    const aiResult = await generateAiText({
      systemPrompt,
      userPrompt,
      jsonMode: true,
      temperature: 0.45,
    });

    if (aiResult) {
      const parsed = JSON.parse(aiResult.text) as Record<string, unknown>;
      if (
        typeof parsed.subject === "string" &&
        parsed.subject.trim() &&
        typeof parsed.body === "string" &&
        parsed.body.trim()
      ) {
        const polished = verifyAndPolishEmailContent({
          subject: parsed.subject,
          body: parsed.body,
          senderName: resolvedSenderName,
          businessName: row.businessName,
          organizationName: row.organizationName,
        });
        composed = {
          subject: polished.subject,
          body: polished.body,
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
    contactProfile?.officialEmail || params.userEmail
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
