"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState, type FormEvent } from "react";
import type { AutopilotMode, BrandVoice } from "@/src/lib/business/blueprint";
import {
  getIndustryPresetPack,
  INDUSTRY_PACKS,
} from "@/src/lib/business/industry-presets";

type PlanLimitsBadge = {
  tier: "FREE" | "PRO" | "ENTERPRISE";
  displayName: string;
  dailyEmailLimit: number;
  maxBusinesses: number;
};

const BENCHMARK_TRAIT_PRESETS = [
  "Market-Leading Quality & Reliability",
  "Luxury / Premium Positioning",
  "Fast Nationwide Delivery & SLA",
  "Competitive Factory / Bulk Pricing",
  "Innovation & Modern Design",
  "Strong Partner & Dealer Support",
  "ESG / Sustainable Operations",
];

const CERTIFICATION_PRESETS = [
  "ISO 9001",
  "ISO 14001",
  "SOC 2 / ISO 27001",
  "FSSAI / GMP",
  "BIS / CE / UL Listed",
  "GreenPro / LEED / IGBC",
  "Make in India",
  "MSME / Startup India",
];

const SCALE_OPTIONS = [
  "Startup / New Brand",
  "Growing B2B Supplier / Agency",
  "Established Regional Leader",
  "Pan-India Manufacturer / Vendor",
  "Global / Enterprise Organization",
];

const CITY_PRESETS = [
  "Bengaluru",
  "Mumbai",
  "Delhi NCR",
  "Hyderabad",
  "Pune",
  "Chennai",
  "Ahmedabad",
  "Kolkata",
  "Jaipur",
  "Surat",
  "Pan-India",
  "Middle East / UAE",
  "USA / Global",
];

const STAGE_PRESETS = [
  "Early Planning / Expansion",
  "Tendering / RFP / Sourcing",
  "Active Rollout / Execution",
  "Upgrade / Renewal / Fit-Out",
];

const DEAL_SIZES = [
  "Any B2B Commercial Scale",
  "₹5L – ₹25L Deals / Retainers",
  "₹25L – ₹1 Cr Orders",
  "₹1 Cr – ₹5 Cr Contracts",
  "₹5 Cr+ Enterprise Accounts",
];

type ProductDraft = {
  name: string;
  category: string;
  description: string;
  applications: string[];
  customerSegments: string[];
};

type ExistingProduct = {
  id: number;
  name: string;
  category: string | null;
  applications: string[];
  customerSegments: string[];
};

function toggleList(list: string[], value: string): string[] {
  const exists = list.some((i) => i.toLowerCase() === value.toLowerCase());
  if (exists) {
    return list.filter((i) => i.toLowerCase() !== value.toLowerCase());
  }
  return [...list, value];
}

function appendCsvValues(list: string[], csv: string): string[] {
  const extras = csv
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const next = [...list];
  for (const item of extras) {
    if (!next.some((existing) => existing.toLowerCase() === item.toLowerCase())) {
      next.push(item);
    }
  }
  return next;
}

function OnboardingContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const modeParam = searchParams.get("mode");
  const businessIdParam = searchParams.get("businessId");

  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [initializing, setInitializing] = useState(true);
  const [existingBusinessId, setExistingBusinessId] = useState<number | null>(
    null
  );
  const [existingProducts, setExistingProducts] = useState<ExistingProduct[]>(
    []
  );
  const [planLimits, setPlanLimits] = useState<PlanLimitsBadge>({
    tier: "FREE",
    displayName: "Starter",
    dailyEmailLimit: 20,
    maxBusinesses: 1,
  });
  const [businessCount, setBusinessCount] = useState(0);

  // Step 1: Business Identity & Industry Role Models
  const [name, setName] = useState("");
  const [industry, setIndustry] = useState("");
  const [location, setLocation] = useState("");
  const [website, setWebsite] = useState("");
  const [companyScale, setCompanyScale] = useState("Growing B2B Supplier / Agency");
  const [yearsInBusiness, setYearsInBusiness] = useState("");
  const [usp, setUsp] = useState("");
  const [industryBenchmarks, setIndustryBenchmarks] = useState<string[]>([]);
  const [customBenchmark, setCustomBenchmark] = useState("");
  const [benchmarkTraits, setBenchmarkTraits] = useState<string[]>([
    "Market-Leading Quality & Reliability",
  ]);
  const [certifications, setCertifications] = useState<string[]>([]);
  const [brandVoice, setBrandVoice] = useState<BrandVoice>("consultative");

  // Step 2: Products / Services (Applications + Customer Segments strictly separate)
  const [productDraft, setProductDraft] = useState<ProductDraft>({
    name: "",
    category: "",
    description: "",
    applications: [],
    customerSegments: [],
  });
  const [extraProducts, setExtraProducts] = useState<ProductDraft[]>([]);
  const [customApp, setCustomApp] = useState("");
  const [customSegment, setCustomSegment] = useState("");
  const [typicalOrderValue, setTypicalOrderValue] = useState("");
  const [deliveryCapacity, setDeliveryCapacity] = useState("");

  // Step 3: Exact Target Clients, Projects & Geography
  const [companyTypes, setCompanyTypes] = useState<string[]>([]);
  const [customClientType, setCustomClientType] = useState("");
  const [projectTypes, setProjectTypes] = useState<string[]>([]);
  const [customProjectType, setCustomProjectType] = useState("");
  const [targetLocations, setTargetLocations] = useState<string[]>([]);
  const [customCity, setCustomCity] = useState("");
  const [dealSize, setDealSize] = useState("Any B2B Commercial Scale");
  const [preferredStages, setPreferredStages] = useState<string[]>([
    "Early Planning / Expansion",
    "Tendering / RFP / Sourcing",
  ]);
  const [exclusions, setExclusions] = useState("");

  // Step 4: Decision Makers, Growth Goal & Email Demands
  const [targetRoles, setTargetRoles] = useState<string[]>([]);
  const [customRole, setCustomRole] = useState("");
  const [keywords, setKeywords] = useState<string[]>([]);
  const [customKeyword, setCustomKeyword] = useState("");
  const [primaryGoal, setPrimaryGoal] = useState("");
  const [salesOffer, setSalesOffer] = useState("");
  const [customOutreachDemands, setCustomOutreachDemands] = useState("");
  const [senderName, setSenderName] = useState("");
  const [senderTitle, setSenderTitle] = useState("");

  // Step 5: Hands-Free AI Autopilot + 30-Day Daily Follow-Up Sequence
  const [autopilotEnabled, setAutopilotEnabled] = useState(true);
  const [autopilotMode, setAutopilotMode] =
    useState<AutopilotMode>("FULL_AUTOPILOT");
  const [autoSendAuthorized, setAutoSendAuthorized] = useState(false);
  const [autopilotFrequency, setAutopilotFrequency] = useState<
    "DAILY" | "WEEKLY"
  >("DAILY");
  const [minAutopilotScore, setMinAutopilotScore] = useState(45);
  const [maxProjectsPerRun, setMaxProjectsPerRun] = useState(15);
  const [maxEmailsPerRun, setMaxEmailsPerRun] = useState(25);
  const [followUpEnabled, setFollowUpEnabled] = useState(true);
  const [followUpDurationDays, setFollowUpDurationDays] = useState(30);
  const [followUpIntervalDays, setFollowUpIntervalDays] = useState(1);
  const [stopOnReply, setStopOnReply] = useState(true);
  const [launchAutopilotNow, setLaunchAutopilotNow] = useState(false);

  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [error, setError] = useState("");

  // Dynamic presets tailored to whichever industry the user selects or types!
  const pack = useMemo(() => getIndustryPresetPack(industry), [industry]);

  // Load account plan limits and existing business (unless ?mode=new with available slot)
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const url = businessIdParam
          ? `/api/businesses?businessId=${encodeURIComponent(businessIdParam)}`
          : "/api/businesses";
        const res = await fetch(url, { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        if (!active) return;

        if (data.planLimits) {
          setPlanLimits(data.planLimits as PlanLimitsBadge);
        }
        const totalBiz = Array.isArray(data.businesses)
          ? data.businesses.length
          : data.business
            ? 1
            : 0;
        setBusinessCount(totalBiz);

        // If user explicitly clicked "+ Add Business" and has a free slot on their plan, start blank!
        if (modeParam === "new") {
          if (data.canAddBusiness) {
            setExistingBusinessId(null);
            return;
          }
          setError(
            `Your ${data.planLimits?.displayName || "current"} plan allows up to ${data.planLimits?.maxBusinesses ?? 1} business${data.planLimits?.maxBusinesses === 1 ? "" : "es"}. Upgrade to Growth Pro (2 businesses · 50 emails/day) or Scale Enterprise (4 businesses · 100 emails/day) in Plans & Billing to add more.`
          );
        }

        if (!data.business) return;

        const biz = data.business;
        const bp = data.blueprint || {};
        const tr = data.targetRule || {};

        setExistingBusinessId(biz.id);
        setName(biz.name || "");
        setIndustry(biz.industry || "");
        setLocation(biz.location || "");
        setWebsite(biz.website || "");
        setExistingProducts(data.products || []);

        setUsp(bp.usp || "");
        setCompanyScale(bp.companyScale || "Growing B2B Supplier / Agency");
        setYearsInBusiness(bp.yearsInBusiness || "");
        setIndustryBenchmarks(bp.industryBenchmarks || []);
        setBenchmarkTraits(bp.benchmarkTraits || []);
        setCertifications(bp.certifications || []);
        setBrandVoice(bp.brandVoice || "consultative");
        setPrimaryGoal(bp.primaryGoal || "");
        setDealSize(bp.dealSize || "Any B2B Commercial Scale");
        setPreferredStages(bp.preferredStages || []);
        setTypicalOrderValue(bp.typicalOrderValue || "");
        setDeliveryCapacity(bp.deliveryCapacity || "");
        setExclusions(bp.exclusions || "");
        setSalesOffer(bp.salesOffer || "");
        setCustomOutreachDemands(bp.customOutreachDemands || "");
        setSenderName(bp.senderName || "");
        setSenderTitle(bp.senderTitle || "");
        setAutopilotEnabled(
          typeof bp.autopilotEnabled === "boolean" ? bp.autopilotEnabled : true
        );
        setAutopilotMode(bp.autopilotMode || "FULL_AUTOPILOT");
        setAutoSendAuthorized(Boolean(bp.autoSendAuthorized));
        setAutopilotFrequency(bp.autopilotFrequency || "DAILY");
        setMinAutopilotScore(Number(bp.minAutopilotScore ?? 45));
        setMaxProjectsPerRun(Number(bp.maxProjectsPerRun ?? 15));
        setMaxEmailsPerRun(Number(bp.maxEmailsPerRun ?? 25));
        setFollowUpEnabled(
          typeof bp.followUpEnabled === "boolean" ? bp.followUpEnabled : true
        );
        setFollowUpDurationDays(Number(bp.followUpDurationDays ?? 30));
        setFollowUpIntervalDays(Number(bp.followUpIntervalDays ?? 1));
        setStopOnReply(
          typeof bp.stopOnReply === "boolean" ? bp.stopOnReply : true
        );

        if (Array.isArray(tr.companyTypes)) setCompanyTypes(tr.companyTypes);
        if (Array.isArray(tr.projectTypes)) setProjectTypes(tr.projectTypes);
        if (Array.isArray(tr.locations)) setTargetLocations(tr.locations);
        if (Array.isArray(tr.targetRoles)) setTargetRoles(tr.targetRoles);
        if (Array.isArray(tr.keywords)) setKeywords(tr.keywords);
      } catch {
        // Ignore if not signed in yet
      } finally {
        if (active) setInitializing(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [businessIdParam, modeParam]);

  function selectIndustryPreset(selectedLabel: string) {
    setIndustry(selectedLabel);
    const matched = getIndustryPresetPack(selectedLabel);
    // For fresh setup (no existing selections), smartly seed defaults from this industry
    if (!existingBusinessId) {
      if (companyTypes.length === 0) setCompanyTypes(matched.clientTypes.slice(0, 2));
      if (projectTypes.length === 0) setProjectTypes(matched.projectTypes.slice(0, 2));
      if (targetRoles.length === 0) setTargetRoles(matched.roles.slice(0, 3));
      if (keywords.length === 0) setKeywords(matched.keywords.slice(0, 3));
    }
  }

  function addCurrentDraftToList() {
    if (!productDraft.name.trim()) return;
    setExtraProducts((prev) => [
      ...prev,
      {
        ...productDraft,
        name: productDraft.name.trim(),
        category: productDraft.category.trim() || industry,
        description: productDraft.description.trim(),
        applications: appendCsvValues(productDraft.applications, customApp),
        customerSegments: appendCsvValues(
          productDraft.customerSegments,
          customSegment
        ),
      },
    ]);
    setProductDraft({
      name: "",
      category: "",
      description: "",
      applications: [],
      customerSegments: [],
    });
    setCustomApp("");
    setCustomSegment("");
  }

  function nextStep() {
    if (step === 1 && (!name.trim() || !industry.trim() || !location.trim())) {
      setError("Please fill in your Business Name, Industry, and HQ Location.");
      return;
    }
    setError("");
    if (step < 5) {
      setStep((s) => (s + 1) as 1 | 2 | 3 | 4 | 5);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    if (!name.trim() || !industry.trim() || !location.trim()) {
      setError("Business Name, Industry, and HQ Location are required.");
      setStep(1);
      return;
    }

    setSaving(true);
    setError("");
    setStatusMessage("Saving your complete AI Business Blueprint...");

    const finalBenchmarks = appendCsvValues(industryBenchmarks, customBenchmark);
    const finalCompanyTypes = appendCsvValues(companyTypes, customClientType);
    const finalProjectTypes = appendCsvValues(projectTypes, customProjectType);
    const finalLocations = appendCsvValues(
      targetLocations.length > 0 ? targetLocations : [location.trim()],
      customCity
    );
    const finalRoles = appendCsvValues(targetRoles, customRole);
    const finalKeywords = appendCsvValues(keywords, customKeyword);

    const pendingProducts: ProductDraft[] = [...extraProducts];
    if (productDraft.name.trim()) {
      pendingProducts.push({
        name: productDraft.name.trim(),
        category: productDraft.category.trim() || industry.trim(),
        description: productDraft.description.trim(),
        applications: appendCsvValues(productDraft.applications, customApp),
        customerSegments: appendCsvValues(
          productDraft.customerSegments,
          customSegment
        ),
      });
    }

    const blueprintPayload = {
      usp: usp.trim(),
      companyScale,
      yearsInBusiness: yearsInBusiness.trim(),
      industryBenchmarks: finalBenchmarks,
      benchmarkTraits,
      certifications,
      brandVoice,
      primaryGoal: primaryGoal.trim(),
      dealSize,
      preferredStages,
      typicalOrderValue: typicalOrderValue.trim(),
      deliveryCapacity: deliveryCapacity.trim(),
      exclusions: exclusions.trim(),
      salesOffer: salesOffer.trim(),
      customOutreachDemands: customOutreachDemands.trim(),
      senderName: senderName.trim(),
      senderTitle: senderTitle.trim(),
      autopilotEnabled,
      autopilotMode,
      autoSendAuthorized:
        autopilotMode === "FULL_AUTOPILOT" ? autoSendAuthorized : false,
      autopilotFrequency,
      minAutopilotScore,
      maxProjectsPerRun,
      maxEmailsPerRun,
      followUpEnabled,
      followUpDurationDays,
      followUpIntervalDays,
      stopOnReply,
    };

    const targetRulesPayload = {
      locations: finalLocations,
      companyTypes: finalCompanyTypes,
      projectTypes: finalProjectTypes,
      targetRoles: finalRoles,
      keywords: finalKeywords,
    };

    try {
      let savedBusinessId = existingBusinessId;

      if (existingBusinessId) {
        const res = await fetch(`/api/businesses/${existingBusinessId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: name.trim(),
            industry: industry.trim(),
            location: location.trim(),
            website: website.trim(),
            blueprint: blueprintPayload,
            targetRules: targetRulesPayload,
            newProducts: pendingProducts,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Failed to update business blueprint");
        }
      } else {
        const res = await fetch("/api/businesses", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: name.trim(),
            industry: industry.trim(),
            location: location.trim(),
            website: website.trim(),
            blueprint: blueprintPayload,
            products: pendingProducts,
            targetRules: targetRulesPayload,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Failed to save business blueprint");
        }
        savedBusinessId = data.id;
      }

      if (launchAutopilotNow && savedBusinessId) {
        setStatusMessage(
          "Blueprint saved! Running your first Autonomous AI Autopilot cycle (discovering opportunities, finding emails, writing custom pitches)..."
        );
        await fetch(`/api/businesses/${savedBusinessId}/autopilot`, {
          method: "POST",
        }).catch(() => null);
      }

      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setStatusMessage("");
    } finally {
      setSaving(false);
    }
  }

  const stepsMeta = [
    { num: 1, label: "Industry & Role Models" },
    { num: 2, label: "Offerings & Segments" },
    { num: 3, label: "Ideal Clients & Regions" },
    { num: 4, label: "Goals & Email Demands" },
    { num: 5, label: "30-Day AI Autopilot" },
  ] as const;

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#080d18] px-5 py-10 text-slate-100 sm:px-8">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div className="animate-float-slow absolute -top-32 left-1/4 h-96 w-96 rounded-full bg-blue-600/20 blur-3xl" />
        <div className="animate-pulse-glow absolute bottom-0 right-1/5 h-96 w-96 rounded-full bg-indigo-600/18 blur-3xl" />
      </div>

      <div className="relative z-10 mx-auto max-w-4xl">
        {/* Top bar */}
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-lg shadow-blue-600/30">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className="h-4 w-4"
                stroke="currentColor"
                strokeWidth="2.2"
              >
                <path
                  d="M3 21V9l9-6 9 6v12h-6v-7h-6v7H3Z"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <span className="text-base font-extrabold text-white">
              BuildLead{" "}
              <span className="bg-gradient-to-r from-blue-400 to-cyan-300 bg-clip-text text-transparent">
                AI
              </span>
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <span className="rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 text-[11px] font-bold text-cyan-300">
              {planLimits.displayName}: {businessCount}/{planLimits.maxBusinesses}{" "}
              Biz · {planLimits.dailyEmailLimit} Emails/Day
            </span>
            <Link
              href="/dashboard"
              className="rounded-xl border border-slate-700/80 bg-slate-800/70 px-3.5 py-2 text-xs font-semibold text-slate-300 transition hover:bg-slate-700/80 hover:text-white"
            >
              ← Dashboard
            </Link>
          </div>
        </div>

        {/* Hero Heading */}
        <div className="mb-8">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-400">
            {existingBusinessId
              ? "Edit Your Universal AI Business Blueprint"
              : "Set-and-Forget Multi-Industry AI Business Blueprint"}
          </p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
            Explain your business once — for any B2B industry.
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
            Select your industry (or type any niche) and all suggestions adapt
            automatically. Define who you want to be like, your products, ideal
            clients, goals, email demands, and 30-day daily follow-up autopilot.
          </p>
        </div>

        {/* 5-Step Progress Stepper */}
        <div className="mb-8 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          {stepsMeta.map((s) => {
            const active = step === s.num;
            const completed = step > s.num;
            return (
              <button
                key={s.num}
                type="button"
                onClick={() => {
                  if (
                    s.num === 1 ||
                    (name.trim() && industry.trim() && location.trim())
                  ) {
                    setStep(s.num);
                  }
                }}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left transition ${
                  active
                    ? "border-blue-500/60 bg-blue-500/15 text-white shadow-md shadow-blue-600/15"
                    : completed
                      ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                      : "border-slate-800 bg-slate-900/60 text-slate-400 hover:border-slate-700"
                }`}
              >
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    active
                      ? "bg-blue-500 text-white"
                      : completed
                        ? "bg-emerald-500/25 text-emerald-300"
                        : "bg-slate-800 text-slate-400"
                  }`}
                >
                  {completed ? "✓" : s.num}
                </span>
                <span className="text-[11px] font-bold leading-tight">
                  {s.label}
                </span>
              </button>
            );
          })}
        </div>

        {initializing ? (
          <div className="card-elevated rounded-2xl p-12 text-center text-sm text-slate-400">
            Loading your business blueprint...
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="card-elevated rounded-2xl p-6 sm:p-8"
          >
            {/* STEP 1 */}
            {step === 1 && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-xl font-bold text-white">
                    1. Business Identity &amp; Industry Role Models
                  </h2>
                  <p className="mt-1 text-xs text-slate-400">
                    Works for every B2B business — pick any industry below or
                    type your own custom niche. Steps 2–4 adapt automatically.
                  </p>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                      Business Name *
                    </label>
                    <input
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g., Elgres, Apex Packaging, NovaCloud SaaS"
                      className="input-dark mt-2 w-full rounded-xl px-4 py-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                      Headquarters City / Region *
                    </label>
                    <input
                      required
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="e.g., Mumbai, Bengaluru, Delhi NCR, Global"
                      className="input-dark mt-2 w-full rounded-xl px-4 py-3 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                    Your Industry * (Choose a pack or type ANY industry)
                  </label>
                  <input
                    required
                    value={industry}
                    onChange={(e) => setIndustry(e.target.value)}
                    placeholder="Type ANY industry (e.g., Packaging, SaaS, Textiles, Solar, Building Materials, Pharma, Agency...)"
                    className="input-dark mt-2 w-full rounded-xl px-4 py-3 text-sm"
                  />
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {INDUSTRY_PACKS.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => selectIndustryPreset(item.label)}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                          pack.id === item.id && industry.trim()
                            ? "border-blue-500 bg-blue-500/20 text-blue-200"
                            : "border-slate-700/80 bg-slate-900/70 text-slate-300 hover:border-slate-600"
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                      Website URL
                    </label>
                    <input
                      value={website}
                      onChange={(e) => setWebsite(e.target.value)}
                      placeholder="https://yourcompany.com"
                      className="input-dark mt-2 w-full rounded-xl px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                      Company Scale
                    </label>
                    <select
                      value={companyScale}
                      onChange={(e) => setCompanyScale(e.target.value)}
                      className="input-dark mt-2 w-full rounded-xl px-3.5 py-2.5 text-sm"
                    >
                      {SCALE_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                      Years in Business
                    </label>
                    <input
                      value={yearsInBusiness}
                      onChange={(e) => setYearsInBusiness(e.target.value)}
                      placeholder="e.g., 8 years"
                      className="input-dark mt-2 w-full rounded-xl px-3.5 py-2.5 text-sm"
                    />
                  </div>
                </div>

                {/* Dynamic Industry Role Models */}
                <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 p-4">
                  <label className="block text-xs font-bold uppercase tracking-wider text-indigo-300">
                    Who do you want to be like in {industry || "your industry"}? (Role Models / Benchmarks)
                  </label>
                  <p className="mt-1 text-xs text-slate-300">
                    Suggestions below adapt automatically to{" "}
                    <strong className="text-white">{pack.label}</strong>. Add any
                    company you admire.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {pack.benchmarks.map((brand) => {
                      const active = industryBenchmarks.includes(brand);
                      return (
                        <button
                          key={brand}
                          type="button"
                          onClick={() =>
                            setIndustryBenchmarks((prev) =>
                              toggleList(prev, brand)
                            )
                          }
                          className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                            active
                              ? "border-indigo-400 bg-indigo-500/30 text-white"
                              : "border-slate-700 bg-slate-900/70 text-slate-300 hover:border-indigo-400/50"
                          }`}
                        >
                          {active ? "✓ " : "+ "}
                          {brand}
                        </button>
                      );
                    })}
                  </div>
                  <input
                    value={customBenchmark}
                    onChange={(e) => setCustomBenchmark(e.target.value)}
                    placeholder="Add any role-model companies in your industry (comma-separated)"
                    className="input-dark mt-3 w-full rounded-xl px-3.5 py-2.5 text-xs"
                  />

                  <p className="mt-4 text-[11px] font-bold uppercase tracking-wider text-indigo-300">
                    What benchmark traits should our AI reflect?
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {BENCHMARK_TRAIT_PRESETS.map((trait) => {
                      const active = benchmarkTraits.includes(trait);
                      return (
                        <button
                          key={trait}
                          type="button"
                          onClick={() =>
                            setBenchmarkTraits((prev) =>
                              toggleList(prev, trait)
                            )
                          }
                          className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                            active
                              ? "border-cyan-400/60 bg-cyan-500/20 text-cyan-200"
                              : "border-slate-700/80 bg-slate-900/70 text-slate-400 hover:text-slate-200"
                          }`}
                        >
                          {active ? "✓ " : "+ "}
                          {trait}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                    Your Unique Selling Proposition (Why should clients choose you?)
                  </label>
                  <textarea
                    rows={3}
                    value={usp}
                    onChange={(e) => setUsp(e.target.value)}
                    placeholder={pack.exampleUsp}
                    className="input-dark mt-2 w-full rounded-xl px-4 py-3 text-sm"
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                      Certifications &amp; Credentials
                    </label>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {CERTIFICATION_PRESETS.map((cert) => {
                        const active = certifications.includes(cert);
                        return (
                          <button
                            key={cert}
                            type="button"
                            onClick={() =>
                              setCertifications((prev) =>
                                toggleList(prev, cert)
                              )
                            }
                            className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                              active
                                ? "border-emerald-500/60 bg-emerald-500/20 text-emerald-200"
                                : "border-slate-700/80 bg-slate-900/70 text-slate-400 hover:text-slate-200"
                            }`}
                          >
                            {active ? "✓ " : "+ "}
                            {cert}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                      AI Brand Voice &amp; Email Tone
                    </label>
                    <div className="mt-2 grid grid-cols-3 gap-2">
                      {(
                        [
                          ["consultative", "Consultative"],
                          ["executive", "Executive"],
                          ["direct", "Direct ROI"],
                        ] as const
                      ).map(([val, label]) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setBrandVoice(val)}
                          className={`rounded-xl border px-2.5 py-2 text-xs font-semibold transition ${
                            brandVoice === val
                              ? "border-blue-500 bg-blue-500/20 text-blue-200"
                              : "border-slate-700/80 bg-slate-900/70 text-slate-400 hover:text-slate-200"
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 2 */}
            {step === 2 && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-xl font-bold text-white">
                    2. Offerings, Use-Cases &amp; Customer Segments ({pack.label})
                  </h2>
                  <p className="mt-1 text-xs text-slate-400">
                    Applications (WHERE/HOW used) and Customer Segments (WHO
                    buys) are kept strictly separate for precision scoring.
                  </p>
                </div>

                {existingProducts.length > 0 && (
                  <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
                    <p className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                      Saved Catalog Offerings ({existingProducts.length})
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {existingProducts.map((p) => (
                        <span
                          key={p.id}
                          className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1 text-xs font-semibold text-slate-200"
                        >
                          {p.name}
                          {p.customerSegments?.length > 0
                            ? ` (${p.customerSegments.slice(0, 2).join(", ")})`
                            : ""}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {extraProducts.length > 0 && (
                  <div className="rounded-xl border border-blue-500/30 bg-blue-500/10 p-4">
                    <p className="text-xs font-bold uppercase tracking-wider text-blue-300">
                      Queued New Offerings ({extraProducts.length})
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {extraProducts.map((p, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-2 rounded-lg border border-blue-500/40 bg-slate-900/80 px-3 py-1 text-xs font-semibold text-blue-200"
                        >
                          {p.name}
                          <button
                            type="button"
                            onClick={() =>
                              setExtraProducts((prev) =>
                                prev.filter((_, i) => i !== idx)
                              )
                            }
                            className="text-red-400 hover:text-red-300"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-4 rounded-xl border border-slate-800 bg-slate-900/50 p-5">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                        {existingProducts.length > 0
                          ? "Add Another Product or Service (Optional)"
                          : "Flagship Product or Service"}
                      </label>
                      <input
                        value={productDraft.name}
                        onChange={(e) =>
                          setProductDraft((p) => ({ ...p, name: e.target.value }))
                        }
                        placeholder={pack.exampleProduct}
                        className="input-dark mt-2 w-full rounded-xl px-4 py-2.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                        Category
                      </label>
                      <input
                        value={productDraft.category}
                        onChange={(e) =>
                          setProductDraft((p) => ({
                            ...p,
                            category: e.target.value,
                          }))
                        }
                        placeholder={industry || pack.label}
                        className="input-dark mt-2 w-full rounded-xl px-4 py-2.5 text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                      Product / Service Specifications &amp; Highlights
                    </label>
                    <textarea
                      rows={2}
                      value={productDraft.description}
                      onChange={(e) =>
                        setProductDraft((p) => ({
                          ...p,
                          description: e.target.value,
                        }))
                      }
                      placeholder="Key specs, performance, SLA, warranty, MOQ, or unique capabilities..."
                      className="input-dark mt-2 w-full rounded-xl px-4 py-2.5 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-blue-300">
                      Applications / Use-Cases (WHERE or HOW it is used)
                    </label>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {pack.applications.map((app) => {
                        const active = productDraft.applications.includes(app);
                        return (
                          <button
                            key={app}
                            type="button"
                            onClick={() =>
                              setProductDraft((p) => ({
                                ...p,
                                applications: toggleList(p.applications, app),
                              }))
                            }
                            className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                              active
                                ? "border-blue-500 bg-blue-500/20 text-blue-200"
                                : "border-slate-700 bg-slate-900/70 text-slate-400 hover:text-slate-200"
                            }`}
                          >
                            {active ? "✓ " : "+ "}
                            {app}
                          </button>
                        );
                      })}
                    </div>
                    <input
                      value={customApp}
                      onChange={(e) => setCustomApp(e.target.value)}
                      placeholder="Add any custom applications (comma-separated)"
                      className="input-dark mt-2 w-full rounded-xl px-3.5 py-2 text-xs"
                    />
                  </div>

                  <div className="rounded-xl border border-violet-500/25 bg-violet-500/10 p-4">
                    <label className="block text-xs font-bold uppercase tracking-wider text-violet-300">
                      Customer Segments (WHO buys or specifies this)
                    </label>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {pack.segments.map((seg) => {
                        const active =
                          productDraft.customerSegments.includes(seg);
                        return (
                          <button
                            key={seg}
                            type="button"
                            onClick={() =>
                              setProductDraft((p) => ({
                                ...p,
                                customerSegments: toggleList(
                                  p.customerSegments,
                                  seg
                                ),
                              }))
                            }
                            className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                              active
                                ? "border-violet-400 bg-violet-500/30 text-white"
                                : "border-violet-500/30 bg-slate-900/70 text-violet-300 hover:bg-violet-500/20"
                            }`}
                          >
                            {active ? "✓ " : "+ "}
                            {seg}
                          </button>
                        );
                      })}
                    </div>
                    <input
                      value={customSegment}
                      onChange={(e) => setCustomSegment(e.target.value)}
                      placeholder="Add any custom customer segments (comma-separated)"
                      className="input-dark mt-2 w-full rounded-xl px-3.5 py-2 text-xs"
                    />
                  </div>

                  {productDraft.name.trim() && (
                    <button
                      type="button"
                      onClick={addCurrentDraftToList}
                      className="rounded-xl border border-blue-500/40 bg-blue-500/15 px-4 py-2 text-xs font-semibold text-blue-300 transition hover:bg-blue-500/25"
                    >
                      + Save &amp; Add Another Product/Service
                    </button>
                  )}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                      Typical Order Value / Retainer / MOQ
                    </label>
                    <input
                      value={typicalOrderValue}
                      onChange={(e) => setTypicalOrderValue(e.target.value)}
                      placeholder="e.g., ₹10L+ contract, $2,500/mo, or 5,000 units MOQ"
                      className="input-dark mt-2 w-full rounded-xl px-4 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                      Delivery Capacity &amp; Turnaround
                    </label>
                    <input
                      value={deliveryCapacity}
                      onChange={(e) => setDeliveryCapacity(e.target.value)}
                      placeholder="e.g., Pan-India dispatch in 10 days / Global onboarding in 2 weeks"
                      className="input-dark mt-2 w-full rounded-xl px-4 py-2.5 text-sm"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* STEP 3 */}
            {step === 3 && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-xl font-bold text-white">
                    3. Ideal Clients, Opportunity Types &amp; Regions ({pack.label})
                  </h2>
                  <p className="mt-1 text-xs text-slate-400">
                    Tailor exactly which organizations, buying events, and
                    geographies our AI hunts for you.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-cyan-300">
                    Exact Types of Clients You Need
                  </label>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {pack.clientTypes.map((ct) => {
                      const active = companyTypes.includes(ct);
                      return (
                        <button
                          key={ct}
                          type="button"
                          onClick={() =>
                            setCompanyTypes((prev) => toggleList(prev, ct))
                          }
                          className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                            active
                              ? "border-cyan-400 bg-cyan-500/20 text-cyan-200"
                              : "border-slate-700/80 bg-slate-900/70 text-slate-300 hover:border-slate-600"
                          }`}
                        >
                          {active ? "✓ " : "+ "}
                          {ct}
                        </button>
                      );
                    })}
                  </div>
                  <input
                    value={customClientType}
                    onChange={(e) => setCustomClientType(e.target.value)}
                    placeholder="Add ANY custom client types (comma-separated)"
                    className="input-dark mt-2.5 w-full rounded-xl px-3.5 py-2 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                    Target Projects / Buying Opportunities
                  </label>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {pack.projectTypes.map((pt) => {
                      const active = projectTypes.includes(pt);
                      return (
                        <button
                          key={pt}
                          type="button"
                          onClick={() =>
                            setProjectTypes((prev) => toggleList(prev, pt))
                          }
                          className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                            active
                              ? "border-blue-500 bg-blue-500/20 text-blue-200"
                              : "border-slate-700/80 bg-slate-900/70 text-slate-400 hover:text-slate-200"
                          }`}
                        >
                          {active ? "✓ " : "+ "}
                          {pt}
                        </button>
                      );
                    })}
                  </div>
                  <input
                    value={customProjectType}
                    onChange={(e) => setCustomProjectType(e.target.value)}
                    placeholder="Add custom opportunity/project types (comma-separated)"
                    className="input-dark mt-2 w-full rounded-xl px-3.5 py-2 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                    Target Cities, States &amp; Countries
                  </label>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {CITY_PRESETS.map((city) => {
                      const active = targetLocations.includes(city);
                      return (
                        <button
                          key={city}
                          type="button"
                          onClick={() =>
                            setTargetLocations((prev) => toggleList(prev, city))
                          }
                          className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                            active
                              ? "border-emerald-500/60 bg-emerald-500/20 text-emerald-200"
                              : "border-slate-700/80 bg-slate-900/70 text-slate-400 hover:text-slate-200"
                          }`}
                        >
                          {active ? "✓ " : "+ "}
                          {city}
                        </button>
                      );
                    })}
                  </div>
                  <input
                    value={customCity}
                    onChange={(e) => setCustomCity(e.target.value)}
                    placeholder="Add custom cities, states, or countries (comma-separated)"
                    className="input-dark mt-2 w-full rounded-xl px-3.5 py-2 text-xs"
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                      Target Deal / Project Scale
                    </label>
                    <select
                      value={dealSize}
                      onChange={(e) => setDealSize(e.target.value)}
                      className="input-dark mt-2 w-full rounded-xl px-3.5 py-2.5 text-sm"
                    >
                      {DEAL_SIZES.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                      Preferred Buying Stages
                    </label>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {STAGE_PRESETS.map((stage) => {
                        const active = preferredStages.includes(stage);
                        return (
                          <button
                            key={stage}
                            type="button"
                            onClick={() =>
                              setPreferredStages((prev) =>
                                toggleList(prev, stage)
                              )
                            }
                            className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                              active
                                ? "border-amber-500/60 bg-amber-500/20 text-amber-200"
                                : "border-slate-700/80 bg-slate-900/70 text-slate-400 hover:text-slate-200"
                            }`}
                          >
                            {active ? "✓ " : "+ "}
                            {stage}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-red-300">
                    Exclusions — What should the AI IGNORE or SKIP?
                  </label>
                  <input
                    value={exclusions}
                    onChange={(e) => setExclusions(e.target.value)}
                    placeholder="e.g., Skip tiny B2C inquiries, government-only tenders, or competitors"
                    className="input-dark mt-2 w-full rounded-xl px-4 py-2.5 text-sm"
                  />
                </div>
              </div>
            )}

            {/* STEP 4 */}
            {step === 4 && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-xl font-bold text-white">
                    4. Decision Makers, Growth Goal &amp; Custom Email Demands
                  </h2>
                  <p className="mt-1 text-xs text-slate-400">
                    Tell our AI who to contact at target companies and exact
                    instructions for every initial &amp; follow-up email.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-blue-300">
                    Responsible Decision-Maker Titles to Find
                  </label>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {pack.roles.map((role) => {
                      const active = targetRoles.includes(role);
                      return (
                        <button
                          key={role}
                          type="button"
                          onClick={() =>
                            setTargetRoles((prev) => toggleList(prev, role))
                          }
                          className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                            active
                              ? "border-blue-500 bg-blue-500/20 text-blue-200"
                              : "border-slate-700/80 bg-slate-900/70 text-slate-400 hover:text-slate-200"
                          }`}
                        >
                          {active ? "✓ " : "+ "}
                          {role}
                        </button>
                      );
                    })}
                  </div>
                  <input
                    value={customRole}
                    onChange={(e) => setCustomRole(e.target.value)}
                    placeholder="Add custom job titles (comma-separated)"
                    className="input-dark mt-2 w-full rounded-xl px-3.5 py-2 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                    Buying Signal Keywords
                  </label>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {pack.keywords.map((kw) => {
                      const active = keywords.includes(kw);
                      return (
                        <button
                          key={kw}
                          type="button"
                          onClick={() =>
                            setKeywords((prev) => toggleList(prev, kw))
                          }
                          className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                            active
                              ? "border-violet-500 bg-violet-500/20 text-violet-200"
                              : "border-slate-700/80 bg-slate-900/70 text-slate-400 hover:text-slate-200"
                          }`}
                        >
                          {active ? "✓ " : "+ "}
                          {kw}
                        </button>
                      );
                    })}
                  </div>
                  <input
                    value={customKeyword}
                    onChange={(e) => setCustomKeyword(e.target.value)}
                    placeholder="Add custom keywords (comma-separated)"
                    className="input-dark mt-2 w-full rounded-xl px-3.5 py-2 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-emerald-300">
                    Your Exact Business Goal *
                  </label>
                  <textarea
                    rows={3}
                    value={primaryGoal}
                    onChange={(e) => setPrimaryGoal(e.target.value)}
                    placeholder={pack.exampleGoal}
                    className="input-dark mt-2 w-full rounded-xl px-4 py-3 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-cyan-300">
                    Your Sales Offer / Call-to-Action in Emails
                  </label>
                  <input
                    value={salesOffer}
                    onChange={(e) => setSalesOffer(e.target.value)}
                    placeholder="e.g., Free digital catalog + sample kit / 15-minute live demo + custom quote"
                    className="input-dark mt-2 w-full rounded-xl px-4 py-3 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-amber-300">
                    Custom Outreach Demands (Rules our AI MUST follow in every email)
                  </label>
                  <textarea
                    rows={3}
                    value={customOutreachDemands}
                    onChange={(e) => setCustomOutreachDemands(e.target.value)}
                    placeholder="Exact tone, pricing promises, delivery SLA, or proof points the AI must include..."
                    className="input-dark mt-2 w-full rounded-xl px-4 py-3 text-sm"
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                      Email Sender Name
                    </label>
                    <input
                      value={senderName}
                      onChange={(e) => setSenderName(e.target.value)}
                      placeholder="e.g., Akshit Bansal"
                      className="input-dark mt-2 w-full rounded-xl px-4 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                      Sender Title / Designation
                    </label>
                    <input
                      value={senderTitle}
                      onChange={(e) => setSenderTitle(e.target.value)}
                      placeholder="e.g., Founder / Director — B2B Sales"
                      className="input-dark mt-2 w-full rounded-xl px-4 py-2.5 text-sm"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* STEP 5: HANDS-FREE 30-DAY AI AUTOPILOT */}
            {step === 5 && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-xl font-bold text-white">
                    5. Hands-Free AI Autopilot &amp; 30-Day Daily Follow-Up Sequence
                  </h2>
                  <p className="mt-1 text-xs text-slate-400">
                    Configure autonomous discovery, responsible contact lookup,
                    and daily AI follow-ups that run for up to 30 days and stop
                    automatically the moment a receiver replies.
                  </p>
                </div>

                <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4">
                  <div>
                    <p className="text-sm font-bold text-white">
                      Enable Autonomous Background AI Autopilot
                    </p>
                    <p className="mt-0.5 text-xs text-emerald-200/80">
                      Runs Discover → Enrich → Contact Finder → Custom Initial
                      Email + Daily Follow-Ups on schedule.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={autopilotEnabled}
                    onChange={(e) => setAutopilotEnabled(e.target.checked)}
                    className="h-5 w-5 rounded border-emerald-500 bg-slate-900 text-emerald-500"
                  />
                </label>

                {/* 30-Day Daily Follow-Up Engine Panel */}
                <div className="space-y-4 rounded-2xl border border-cyan-500/30 bg-cyan-500/10 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-white">
                        30-Day Daily Follow-Up Sequence (Auto-Stop on Reply)
                      </p>
                      <p className="mt-0.5 text-xs text-cyan-100/80">
                        Automatically sends a fresh, non-repetitive AI follow-up
                        email every day for up to {followUpDurationDays} days
                        until the recipient replies.
                      </p>
                    </div>
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-cyan-200">
                      <input
                        type="checkbox"
                        checked={followUpEnabled}
                        onChange={(e) => setFollowUpEnabled(e.target.checked)}
                        className="h-4 w-4 rounded border-cyan-400 bg-slate-900 text-cyan-500"
                      />
                      Active
                    </label>
                  </div>

                  {followUpEnabled && (
                    <div className="grid gap-4 sm:grid-cols-3">
                      <label className="block">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-200">
                          Follow-Up Duration
                        </span>
                        <select
                          value={followUpDurationDays}
                          onChange={(e) =>
                            setFollowUpDurationDays(Number(e.target.value))
                          }
                          className="input-dark mt-1.5 w-full rounded-xl px-3 py-2 text-sm"
                        >
                          <option value={7}>7 Days</option>
                          <option value={14}>14 Days</option>
                          <option value={30}>30 Days (Recommended)</option>
                          <option value={45}>45 Days</option>
                        </select>
                      </label>

                      <label className="block">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-200">
                          Cadence
                        </span>
                        <select
                          value={followUpIntervalDays}
                          onChange={(e) =>
                            setFollowUpIntervalDays(Number(e.target.value))
                          }
                          className="input-dark mt-1.5 w-full rounded-xl px-3 py-2 text-sm"
                        >
                          <option value={1}>Every Day (Daily)</option>
                          <option value={2}>Every 2 Days</option>
                          <option value={3}>Every 3 Days</option>
                        </select>
                      </label>

                      <label className="flex cursor-pointer items-center gap-2.5 self-end rounded-xl border border-cyan-500/30 bg-slate-900/70 px-3 py-2.5 text-xs font-semibold text-white">
                        <input
                          type="checkbox"
                          checked={stopOnReply}
                          onChange={(e) => setStopOnReply(e.target.checked)}
                          className="h-4 w-4 rounded border-cyan-400 bg-slate-900 text-cyan-500"
                        />
                        Auto-stop when receiver replies
                      </label>
                    </div>
                  )}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setAutopilotMode("FULL_AUTOPILOT")}
                    className={`rounded-2xl border p-4 text-left transition ${
                      autopilotMode === "FULL_AUTOPILOT"
                        ? "border-blue-500 bg-blue-500/15 ring-1 ring-blue-500/40"
                        : "border-slate-800 bg-slate-900/60 hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-white">
                        Full Autonomous Autopilot
                      </span>
                      <span className="rounded-full bg-blue-500/20 px-2 py-0.5 text-[10px] font-bold text-blue-300">
                        HANDS-FREE
                      </span>
                    </div>
                    <p className="mt-2 text-xs leading-5 text-slate-300">
                      AI discovers opportunities, finds verified emails, writes
                      custom emails + daily follow-ups, and auto-sends them.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAutopilotMode("DRAFT_AND_NOTIFY")}
                    className={`rounded-2xl border p-4 text-left transition ${
                      autopilotMode === "DRAFT_AND_NOTIFY"
                        ? "border-violet-500 bg-violet-500/15 ring-1 ring-violet-500/40"
                        : "border-slate-800 bg-slate-900/60 hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-white">
                        Auto-Draft &amp; Review Mode
                      </span>
                      <span className="rounded-full bg-violet-500/20 px-2 py-0.5 text-[10px] font-bold text-violet-300">
                        SUPERVISED
                      </span>
                    </div>
                    <p className="mt-2 text-xs leading-5 text-slate-300">
                      AI discovers opportunities, finds contacts, and prepares
                      every initial &amp; follow-up draft for your approval.
                    </p>
                  </button>
                </div>

                {autopilotMode === "FULL_AUTOPILOT" && (
                  <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4">
                    <input
                      type="checkbox"
                      checked={autoSendAuthorized}
                      onChange={(e) => setAutoSendAuthorized(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-amber-500 bg-slate-900 text-amber-500"
                    />
                    <span className="text-xs leading-5 text-amber-100">
                      <strong className="text-white">
                        Authorize Autonomous Email &amp; Follow-Up Sending:
                      </strong>{" "}
                      I authorize BuildLead AI Autopilot to automatically send
                      initial emails and daily follow-ups (up to{" "}
                      {followUpDurationDays} days until reply) on behalf of{" "}
                      <strong>{name || "my business"}</strong> to verified
                      published business contacts.
                    </span>
                  </label>
                )}

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <label className="block">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Schedule Frequency
                    </span>
                    <select
                      value={autopilotFrequency}
                      onChange={(e) =>
                        setAutopilotFrequency(
                          e.target.value === "WEEKLY" ? "WEEKLY" : "DAILY"
                        )
                      }
                      className="input-dark mt-2 w-full rounded-xl px-3 py-2.5 text-sm"
                    >
                      <option value="DAILY">Daily Autopilot</option>
                      <option value="WEEKLY">Weekly Autopilot</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Projects / Cycle
                    </span>
                    <select
                      value={maxProjectsPerRun}
                      onChange={(e) =>
                        setMaxProjectsPerRun(Number(e.target.value))
                      }
                      className="input-dark mt-2 w-full rounded-xl px-3 py-2.5 text-sm"
                    >
                      <option value={6}>6 projects</option>
                      <option value={15}>15 projects</option>
                      <option value={25}>25 projects (Max)</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Max Emails / Cycle
                    </span>
                    <select
                      value={maxEmailsPerRun}
                      onChange={(e) =>
                        setMaxEmailsPerRun(Number(e.target.value))
                      }
                      className="input-dark mt-2 w-full rounded-xl px-3 py-2.5 text-sm"
                    >
                      <option value={10}>Up to 10 emails</option>
                      <option value={25}>Up to 25 emails</option>
                      <option value={50}>Up to 50 emails (Max)</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Min Match Score
                    </span>
                    <select
                      value={minAutopilotScore}
                      onChange={(e) =>
                        setMinAutopilotScore(Number(e.target.value))
                      }
                      className="input-dark mt-2 w-full rounded-xl px-3 py-2.5 text-sm"
                    >
                      <option value={30}>30%+ (Broadest reach)</option>
                      <option value={45}>45%+ (Balanced)</option>
                      <option value={60}>60%+ (High relevance)</option>
                      <option value={75}>75%+ (Strictest fit)</option>
                    </select>
                  </label>
                </div>

                <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-blue-500/30 bg-blue-500/10 p-4">
                  <input
                    type="checkbox"
                    checked={launchAutopilotNow}
                    onChange={(e) => setLaunchAutopilotNow(e.target.checked)}
                    className="h-4 w-4 rounded border-blue-500 bg-slate-900 text-blue-500"
                  />
                  <span className="text-xs font-semibold text-blue-100">
                    Immediately run an AI Autopilot cycle right after saving
                  </span>
                </label>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="mt-6 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300"
              >
                {error}
              </div>
            )}

            {statusMessage && (
              <div
                role="status"
                className="mt-6 rounded-xl border border-blue-500/30 bg-blue-500/10 px-4 py-3 text-sm text-blue-200"
              >
                {statusMessage}
              </div>
            )}

            {/* Navigation Footer */}
            <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-6">
              <div>
                {step > 1 && (
                  <button
                    type="button"
                    onClick={() => setStep((s) => (s - 1) as 1 | 2 | 3 | 4 | 5)}
                    className="rounded-xl border border-slate-700/80 bg-slate-800/70 px-5 py-2.5 text-sm font-semibold text-slate-200 transition hover:bg-slate-700/80"
                  >
                    ← Back
                  </button>
                )}
              </div>

              <div className="flex items-center gap-3">
                {step < 5 ? (
                  <button
                    type="button"
                    onClick={nextStep}
                    className="rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-6 py-2.5 text-sm font-semibold text-white shadow-lg shadow-blue-600/25 transition hover:from-blue-500 hover:to-indigo-500"
                  >
                    Continue to Step {step + 1} →
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-xl bg-gradient-to-r from-emerald-500 via-blue-600 to-indigo-600 px-7 py-3 text-sm font-bold text-white shadow-lg shadow-blue-600/30 transition hover:brightness-110 disabled:opacity-50"
                  >
                    {saving
                      ? "Saving & Activating..."
                      : existingBusinessId
                        ? "Update Business Blueprint & 30-Day Autopilot"
                        : "Save Business Blueprint & Activate 30-Day AI Autopilot →"}
                  </button>
                )}
              </div>
            </div>
          </form>
        )}
      </div>
    </main>
  );
}

export default function OnboardingPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#080d18] py-16 text-center text-sm text-slate-400">
          Loading business blueprint setup...
        </div>
      }
    >
      <OnboardingContent />
    </Suspense>
  );
}