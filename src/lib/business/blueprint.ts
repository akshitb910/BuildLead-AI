export type AutopilotMode = "FULL_AUTOPILOT" | "DRAFT_AND_NOTIFY";

export type BrandVoice =
  | "consultative"
  | "executive"
  | "direct";

export type AutopilotFrequency =
  | "EVERY_6_HOURS"
  | "EVERY_12_HOURS"
  | "DAILY"
  | "WEEKLY";

export function getAutopilotIntervalHours(freq: AutopilotFrequency): number {
  switch (freq) {
    case "EVERY_6_HOURS":
      return 6;
    case "EVERY_12_HOURS":
      return 12;
    case "WEEKLY":
      return 24 * 7;
    case "DAILY":
    default:
      return 24;
  }
}

export type BusinessBlueprint = {
  // 1. Identity & Positioning
  usp: string;
  companyScale: string;
  yearsInBusiness: string;
  industryBenchmarks: string[]; // "Who do you want to be like in your industry?"
  benchmarkTraits: string[]; // What traits from those benchmarks to emulate
  certifications: string[];
  brandVoice: BrandVoice;

  // 2. Goals & Offerings
  primaryGoal: string;
  dealSize: string;
  preferredStages: string[];
  typicalOrderValue: string;
  deliveryCapacity: string;
  exclusions: string;

  // 3. Outreach Demands
  salesOffer: string;
  customOutreachDemands: string;
  senderName: string;
  senderTitle: string;

  // 4. Hands-Free Global AI Autopilot, WhatsApp & 30-Day Follow-Up Controls
  autopilotEnabled: boolean;
  autopilotMode: AutopilotMode;
  autoSendAuthorized: boolean;
  autopilotFrequency: AutopilotFrequency;
  worldwideDiscovery: boolean;
  whatsappAutoEnabled: boolean;
  whatsappAuthorized: boolean;
  whatsappSenderNumber: string;
  whatsappConsentAt: string;
  whatsappFollowUpEnabled: boolean;
  whatsappDefaultCountryCode: string;
  minAutopilotScore: number;
  maxProjectsPerRun: number;
  maxEmailsPerRun: number;
  followUpEnabled: boolean;
  followUpDurationDays: number;
  followUpIntervalDays: number;
  stopOnReply: boolean;
};

export const DEFAULT_BUSINESS_BLUEPRINT: BusinessBlueprint = {
  usp: "",
  companyScale: "Growing B2B Supplier",
  yearsInBusiness: "",
  industryBenchmarks: [],
  benchmarkTraits: [],
  certifications: [],
  brandVoice: "consultative",
  primaryGoal: "",
  dealSize: "",
  preferredStages: [],
  typicalOrderValue: "",
  deliveryCapacity: "",
  exclusions: "",
  salesOffer: "",
  customOutreachDemands: "",
  senderName: "",
  senderTitle: "",
  autopilotEnabled: true,
  autopilotMode: "FULL_AUTOPILOT",
  autoSendAuthorized: false,
  autopilotFrequency: "EVERY_6_HOURS",
  worldwideDiscovery: true,
  whatsappAutoEnabled: true,
  whatsappAuthorized: false,
  whatsappSenderNumber: "",
  whatsappConsentAt: "",
  whatsappFollowUpEnabled: true,
  whatsappDefaultCountryCode: "91",
  minAutopilotScore: 45,
  maxProjectsPerRun: 14,
  maxEmailsPerRun: 20,
  followUpEnabled: true,
  followUpDurationDays: 30,
  followUpIntervalDays: 1,
  stopOnReply: true,
};

const BLUEPRINT_MARKER = "\n---BUILDLEAD_BLUEPRINT_V1---\n";

function cleanStrings(value: unknown, maxItems = 30, maxLen = 180): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim().slice(0, maxLen);
    const key = trimmed.toLowerCase();
    if (trimmed && !seen.has(key) && out.length < maxItems) {
      seen.add(key);
      out.push(trimmed);
    }
  }
  return out;
}

function cleanText(value: unknown, maxLen = 1200): string {
  return typeof value === "string" ? value.trim().slice(0, maxLen) : "";
}

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

export function normalizeBlueprint(
  input: Partial<BusinessBlueprint> | Record<string, unknown> | null | undefined
): BusinessBlueprint {
  const raw = (input ?? {}) as Record<string, unknown>;
  const voiceRaw = cleanText(raw.brandVoice, 40).toLowerCase();
  const brandVoice: BrandVoice =
    voiceRaw === "executive" || voiceRaw === "direct" ? voiceRaw : "consultative";

  const modeRaw = cleanText(raw.autopilotMode, 40).toUpperCase();
  const autopilotMode: AutopilotMode =
    modeRaw === "DRAFT_AND_NOTIFY" ? "DRAFT_AND_NOTIFY" : "FULL_AUTOPILOT";

  const freqRaw = cleanText(raw.autopilotFrequency, 24).toUpperCase();
  const autopilotFrequency: AutopilotFrequency =
    freqRaw === "WEEKLY"
      ? "WEEKLY"
      : freqRaw === "DAILY"
        ? "DAILY"
        : freqRaw === "EVERY_12_HOURS"
          ? "EVERY_12_HOURS"
          : "EVERY_6_HOURS";

  const countryDigits = cleanText(raw.whatsappDefaultCountryCode, 6).replace(
    /\D/g,
    ""
  );

  return {
    usp: cleanText(raw.usp, 1000),
    companyScale: cleanText(raw.companyScale, 120) || DEFAULT_BUSINESS_BLUEPRINT.companyScale,
    yearsInBusiness: cleanText(raw.yearsInBusiness, 60),
    industryBenchmarks: cleanStrings(raw.industryBenchmarks, 15),
    benchmarkTraits: cleanStrings(raw.benchmarkTraits, 15),
    certifications: cleanStrings(raw.certifications, 20),
    brandVoice,
    primaryGoal: cleanText(raw.primaryGoal, 1500),
    dealSize: cleanText(raw.dealSize, 160),
    preferredStages: cleanStrings(raw.preferredStages, 10),
    typicalOrderValue: cleanText(raw.typicalOrderValue, 160),
    deliveryCapacity: cleanText(raw.deliveryCapacity, 240),
    exclusions: cleanText(raw.exclusions, 600),
    salesOffer: cleanText(raw.salesOffer, 600),
    customOutreachDemands: cleanText(raw.customOutreachDemands, 1500),
    senderName: cleanText(raw.senderName, 120),
    senderTitle: cleanText(raw.senderTitle, 120),
    autopilotEnabled:
      typeof raw.autopilotEnabled === "boolean"
        ? raw.autopilotEnabled
        : DEFAULT_BUSINESS_BLUEPRINT.autopilotEnabled,
    autopilotMode,
    autoSendAuthorized:
      typeof raw.autoSendAuthorized === "boolean" ? raw.autoSendAuthorized : false,
    autopilotFrequency,
    worldwideDiscovery:
      typeof raw.worldwideDiscovery === "boolean"
        ? raw.worldwideDiscovery
        : DEFAULT_BUSINESS_BLUEPRINT.worldwideDiscovery,
    whatsappAutoEnabled:
      typeof raw.whatsappAutoEnabled === "boolean"
        ? raw.whatsappAutoEnabled
        : DEFAULT_BUSINESS_BLUEPRINT.whatsappAutoEnabled,
    whatsappAuthorized:
      typeof raw.whatsappAuthorized === "boolean"
        ? raw.whatsappAuthorized
        : false,
    whatsappSenderNumber: cleanText(raw.whatsappSenderNumber, 32),
    whatsappConsentAt: cleanText(raw.whatsappConsentAt, 64),
    whatsappFollowUpEnabled:
      typeof raw.whatsappFollowUpEnabled === "boolean"
        ? raw.whatsappFollowUpEnabled
        : DEFAULT_BUSINESS_BLUEPRINT.whatsappFollowUpEnabled,
    whatsappDefaultCountryCode: countryDigits || "91",
    minAutopilotScore: clampInt(raw.minAutopilotScore, 45, 0, 95),
    maxProjectsPerRun: clampInt(raw.maxProjectsPerRun, 14, 3, 25),
    maxEmailsPerRun: clampInt(raw.maxEmailsPerRun, 20, 1, 50),
    followUpEnabled:
      typeof raw.followUpEnabled === "boolean"
        ? raw.followUpEnabled
        : DEFAULT_BUSINESS_BLUEPRINT.followUpEnabled,
    followUpDurationDays: clampInt(raw.followUpDurationDays, 30, 1, 60),
    followUpIntervalDays: clampInt(raw.followUpIntervalDays, 1, 1, 7),
    stopOnReply:
      typeof raw.stopOnReply === "boolean" ? raw.stopOnReply : true,
  };
}

/**
 * Serializes a human-readable executive summary plus the lossless structured
 * BusinessBlueprint JSON into `business.description` so zero DB schema migrations
 * are required and all legacy readers still see clean text.
 */
export function serializeBusinessBlueprint(
  blueprintInput: Partial<BusinessBlueprint>
): string {
  const bp = normalizeBlueprint(blueprintInput);

  const summaryLines: string[] = [];
  if (bp.usp) summaryLines.push(bp.usp);
  if (bp.primaryGoal) summaryLines.push(`Growth Goal: ${bp.primaryGoal}`);
  if (bp.industryBenchmarks.length > 0) {
    summaryLines.push(
      `Industry Benchmarks: ${bp.industryBenchmarks.join(", ")}`
    );
  }
  if (bp.dealSize) summaryLines.push(`Target Project Scale: ${bp.dealSize}`);
  if (bp.salesOffer) summaryLines.push(`Offer / CTA: ${bp.salesOffer}`);

  const summary = summaryLines.join("\n").slice(0, 1800);
  return `${summary}${BLUEPRINT_MARKER}${JSON.stringify(bp)}`;
}

/**
 * Extracts the structured BusinessBlueprint from `business.description`.
 * Gracefully falls back to plain-text description for legacy businesses.
 */
export function parseBusinessBlueprint(
  description: string | null | undefined
): BusinessBlueprint {
  if (!description || !description.trim()) {
    return { ...DEFAULT_BUSINESS_BLUEPRINT };
  }

  const markerIndex = description.indexOf(BLUEPRINT_MARKER);
  if (markerIndex !== -1) {
    const jsonPart = description.slice(markerIndex + BLUEPRINT_MARKER.length).trim();
    try {
      const parsed = JSON.parse(jsonPart) as Record<string, unknown>;
      return normalizeBlueprint(parsed);
    } catch {
      // Fall through to legacy plain-text parsing
    }
  }

  return normalizeBlueprint({
    usp: description.trim().slice(0, 1000),
    primaryGoal: description.trim().slice(0, 1200),
  });
}

/**
 * Returns only the clean human-readable summary portion of `business.description`
 * (never exposing the embedded blueprint JSON marker in UI cards).
 */
export function getBusinessSummaryText(
  description: string | null | undefined
): string {
  if (!description) return "";
  const markerIndex = description.indexOf(BLUEPRINT_MARKER);
  const raw =
    markerIndex !== -1 ? description.slice(0, markerIndex) : description;
  return raw.trim();
}
