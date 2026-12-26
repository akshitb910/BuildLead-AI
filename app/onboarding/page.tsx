"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

const INDUSTRY_PRESETS = [
  "Building Materials & Flooring",
  "HVAC & MEP Systems",
  "Lighting & Smart Automation",
  "Facade, Glass & Aluminium",
  "Sanitaryware & Bath Fittings",
  "Interior Fit-Out & Furniture",
  "Structural Steel & Concrete",
  "Industrial Equipment & Solar",
];

const APPLICATION_CHIPS = [
  "Flooring",
  "Commercial Interiors",
  "Residential Flooring",
  "Lobby & Reception",
  "Exterior Facade",
  "Bathrooms & Wet Areas",
  "HVAC & Cooling",
  "Smart Lighting",
];

const SEGMENT_CHIPS = [
  "Hotels",
  "Hospitals",
  "Real Estate Developers",
  "Builders",
  "EPC Contractors",
  "Architects",
  "Commercial Offices",
  "Industrial Plants",
];

const CLIENT_TYPE_CHIPS = [
  "Real Estate Developers",
  "Luxury Hotel Chains",
  "Hospital & Healthcare Groups",
  "EPC & Turnkey Contractors",
  "Architecture & Interior Firms",
  "Corporate IT Parks & Offices",
  "Industrial & Logistics Parks",
  "Government & Infrastructure",
];

const PROJECT_TYPE_CHIPS = [
  "Hospitality / Hotels",
  "Healthcare / Hospitals",
  "Commercial / Office Towers",
  "Residential Townships",
  "Industrial / Manufacturing",
  "Data Centers & Warehouses",
  "Airports & Infrastructure",
  "Retail Malls & Mixed-Use",
];

const LOCATION_CHIPS = [
  "Bengaluru",
  "Mumbai",
  "Delhi NCR",
  "Hyderabad",
  "Pune",
  "Chennai",
  "Ahmedabad",
  "Goa",
  "Kolkata",
  "Dubai",
];

const STAGE_CHIPS = [
  "Planning & Approvals",
  "Tendering / RFP Open",
  "Under Construction",
  "Renovation & Fit-Out",
];

const DEAL_SIZE_OPTIONS = [
  "Any project size",
  "₹5 Cr – ₹25 Cr (Mid-size)",
  "₹25 Cr – ₹100 Cr (Large commercial)",
  "₹100 Cr – ₹500 Cr (Enterprise / Flagship)",
  "₹500 Cr+ (Mega capex / Infra)",
  "$1M – $10M+ (International)",
];

const ROLE_CHIPS = [
  "Head of Procurement",
  "VP Projects",
  "Chief Architect",
  "Purchase Manager",
  "Project Director",
  "MEP / Civil Head",
  "Interior Design Lead",
  "Managing Director",
];

const KEYWORD_CHIPS = [
  "New Construction",
  "Flooring Package",
  "Interior Fit-Out",
  "Tender Invited",
  "Capex Expansion",
  "Bulk Supply",
  "Vendor Empanelment",
  "Luxury Development",
];

function parseCsv(value: string): string[] {
  return [
    ...new Set(
      value
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean)
    ),
  ];
}

function toggleCsvItem(current: string, chip: string): string {
  const list = parseCsv(current);
  const exists = list.some((i) => i.toLowerCase() === chip.toLowerCase());
  const next = exists
    ? list.filter((i) => i.toLowerCase() !== chip.toLowerCase())
    : [...list, chip];
  return next.join(", ");
}

function hasCsvItem(current: string, chip: string): boolean {
  return parseCsv(current).some((i) => i.toLowerCase() === chip.toLowerCase());
}

export default function OnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);

  const [form, setForm] = useState({
    // Step 1: Business identity
    name: "",
    industry: "",
    location: "",
    website: "",
    description: "",
    // Step 2: Flagship product
    productName: "",
    productCategory: "",
    productDescription: "",
    applications: "",
    customerSegments: "",
    // Step 3: Exact client types & project criteria
    companyTypes: "",
    projectTypes: "",
    targetLocations: "",
    preferredStages: "Planning & Approvals, Tendering / RFP Open, Under Construction",
    dealSize: "₹25 Cr – ₹100 Cr (Large commercial)",
    // Step 4: Decision-makers, buying signals & exact goal
    targetRoles: "Head of Procurement, VP Projects, Chief Architect",
    keywords: "",
    exactGoal: "",
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  function update(field: keyof typeof form, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  function validateStep(currentStep: number): boolean {
    setError("");
    if (currentStep === 1) {
      if (!form.name.trim() || !form.industry.trim() || !form.location.trim()) {
        setError("Please fill in your Business Name, Industry, and Location.");
        return false;
      }
    }
    return true;
  }

  function nextStep() {
    if (!validateStep(step)) return;
    if (step === 1 && !form.targetLocations.trim() && form.location.trim()) {
      update("targetLocations", form.location.trim());
    }
    setStep((s) => (s < 4 ? ((s + 1) as 1 | 2 | 3 | 4) : s));
  }

  function prevStep() {
    setError("");
    setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3 | 4) : s));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!validateStep(step)) return;

    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/businesses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          industry: form.industry,
          location: form.location,
          website: form.website,
          description: form.description,
          exactGoal: form.exactGoal,
          dealSize: form.dealSize,
          preferredStages: parseCsv(form.preferredStages),
          product: form.productName.trim()
            ? {
                name: form.productName,
                category: form.productCategory || form.industry,
                description: form.productDescription,
                applications: parseCsv(form.applications),
                customerSegments: parseCsv(form.customerSegments),
              }
            : undefined,
          targetRules: {
            locations: parseCsv(form.targetLocations || form.location),
            companyTypes: parseCsv(form.companyTypes),
            projectTypes: parseCsv(form.projectTypes),
            targetRoles: parseCsv(form.targetRoles),
            keywords: parseCsv(form.keywords),
          },
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Could not save your business profile.");
      }

      router.push(
        data.id ? `/businesses/${data.id}/opportunities` : "/dashboard"
      );
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  const stepsMeta = [
    { num: 1, title: "Business Profile" },
    { num: 2, title: "Products & Segments" },
    { num: 3, title: "Clients & Projects" },
    { num: 4, title: "Exact Goals & Buyers" },
  ] as const;

  return (
    <main className="min-h-screen bg-[#080d18] px-5 py-10 text-slate-100 sm:px-8">
      <div className="mx-auto max-w-3xl">
        {/* TOP BAR */}
        <div className="flex items-center justify-between">
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 via-indigo-500 to-cyan-500 text-white shadow-lg shadow-blue-500/25">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className="h-5 w-5"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path
                  d="M3 21V9l9-6 9 6v12h-6v-7h-6v7H3Z"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <span className="text-base font-extrabold text-white">
              BuildLead <span className="text-cyan-300">AI</span>
            </span>
          </Link>
          <Link
            href="/dashboard"
            className="text-xs font-semibold text-slate-400 hover:text-white"
          >
            ← Back to Dashboard
          </Link>
        </div>

        {/* STEPPER */}
        <div className="mt-8">
          <div className="grid grid-cols-4 gap-2">
            {stepsMeta.map((item) => {
              const active = step === item.num;
              const completed = step > item.num;
              return (
                <button
                  key={item.num}
                  type="button"
                  onClick={() => {
                    if (item.num < step) setStep(item.num);
                  }}
                  className={`rounded-xl border px-3 py-2.5 text-left transition ${
                    active
                      ? "border-blue-500/60 bg-blue-500/15 text-white"
                      : completed
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                        : "border-slate-800 bg-slate-900/60 text-slate-500"
                  }`}
                >
                  <p className="text-[10px] font-bold uppercase tracking-wider">
                    Step {item.num}
                  </p>
                  <p className="mt-0.5 truncate text-xs font-semibold">
                    {item.title}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* WIZARD CARD */}
        <form
          onSubmit={handleSubmit}
          className="card-elevated mt-6 space-y-6 rounded-3xl p-6 sm:p-8"
        >
          {/* STEP 1 */}
          {step === 1 && (
            <div className="space-y-5">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-blue-400">
                  Step 1 of 4 · Business Foundation
                </p>
                <h1 className="mt-1 text-2xl font-extrabold text-white">
                  Tell us about your business
                </h1>
                <p className="mt-1 text-sm text-slate-400">
                  We use this context to personalize project discovery, AI
                  qualification, and outreach emails.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="text-xs font-semibold text-slate-300">
                    Business Name *
                  </span>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => update("name", e.target.value)}
                    placeholder="e.g., Elgres Surfaces Pvt. Ltd."
                    className="input-dark mt-1.5 w-full rounded-xl px-4 py-3 text-sm"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-semibold text-slate-300">
                    Headquarters / Primary Location *
                  </span>
                  <input
                    required
                    value={form.location}
                    onChange={(e) => update("location", e.target.value)}
                    placeholder="e.g., Bengaluru, India"
                    className="input-dark mt-1.5 w-full rounded-xl px-4 py-3 text-sm"
                  />
                </label>
              </div>

              <div>
                <label className="block">
                  <span className="text-xs font-semibold text-slate-300">
                    Industry / Domain *
                  </span>
                  <input
                    required
                    value={form.industry}
                    onChange={(e) => update("industry", e.target.value)}
                    placeholder="e.g., Building Materials & Flooring"
                    className="input-dark mt-1.5 w-full rounded-xl px-4 py-3 text-sm"
                  />
                </label>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {INDUSTRY_PRESETS.map((ind) => (
                    <button
                      key={ind}
                      type="button"
                      onClick={() => update("industry", ind)}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                        form.industry === ind
                          ? "border-blue-500 bg-blue-500/20 text-blue-300"
                          : "border-slate-700/80 bg-slate-900/70 text-slate-400 hover:border-slate-500 hover:text-white"
                      }`}
                    >
                      {ind}
                    </button>
                  ))}
                </div>
              </div>

              <label className="block">
                <span className="text-xs font-semibold text-slate-300">
                  Website URL
                </span>
                <input
                  type="url"
                  value={form.website}
                  onChange={(e) => update("website", e.target.value)}
                  placeholder="https://yourcompany.com"
                  className="input-dark mt-1.5 w-full rounded-xl px-4 py-3 text-sm"
                />
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-slate-300">
                  What does your business do &amp; what makes you stand out?
                </span>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => update("description", e.target.value)}
                  placeholder="e.g., We manufacture large-format Italian-grade porcelain tiles with ISO certification, rapid pan-India delivery, and custom hotel specification support."
                  className="input-dark mt-1.5 w-full rounded-xl px-4 py-3 text-sm"
                />
              </label>
            </div>
          )}

          {/* STEP 2 */}
          {step === 2 && (
            <div className="space-y-5">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-violet-400">
                  Step 2 of 4 · Flagship Product &amp; Buyers
                </p>
                <h1 className="mt-1 text-2xl font-extrabold text-white">
                  What is your main product or service?
                </h1>
                <p className="mt-1 text-sm text-slate-400">
                  We keep <strong>Applications</strong> (where it is used) and{" "}
                  <strong>Customer Segments</strong> (who buys/specifies it)
                  strictly separate for precision matching. You can add more
                  products anytime.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="text-xs font-semibold text-slate-300">
                    Product / Service Name
                  </span>
                  <input
                    value={form.productName}
                    onChange={(e) => update("productName", e.target.value)}
                    placeholder="e.g., Porcelain Tiles"
                    className="input-dark mt-1.5 w-full rounded-xl px-4 py-3 text-sm"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-semibold text-slate-300">
                    Category
                  </span>
                  <input
                    value={form.productCategory}
                    onChange={(e) => update("productCategory", e.target.value)}
                    placeholder="e.g., Building Materials"
                    className="input-dark mt-1.5 w-full rounded-xl px-4 py-3 text-sm"
                  />
                </label>
              </div>

              <label className="block">
                <span className="text-xs font-semibold text-slate-300">
                  Product Description &amp; Technical Edge
                </span>
                <textarea
                  rows={2}
                  value={form.productDescription}
                  onChange={(e) => update("productDescription", e.target.value)}
                  placeholder="Describe specs, finishes, bulk capacity, certifications, or pricing advantages..."
                  className="input-dark mt-1.5 w-full rounded-xl px-4 py-3 text-sm"
                />
              </label>

              <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
                <label className="block">
                  <span className="text-xs font-semibold text-slate-200">
                    Applications{" "}
                    <span className="font-normal text-slate-400">
                      (WHERE or HOW it is used)
                    </span>
                  </span>
                  <input
                    value={form.applications}
                    onChange={(e) => update("applications", e.target.value)}
                    placeholder="Flooring, Commercial Interiors, Lobby & Reception"
                    className="input-dark mt-2 w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </label>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {APPLICATION_CHIPS.map((chip) => {
                    const active = hasCsvItem(form.applications, chip);
                    return (
                      <button
                        key={chip}
                        type="button"
                        onClick={() =>
                          update("applications", toggleCsvItem(form.applications, chip))
                        }
                        className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                          active
                            ? "border-blue-500 bg-blue-500/20 text-blue-300"
                            : "border-slate-700 bg-slate-900 text-slate-400 hover:text-white"
                        }`}
                      >
                        {active ? "✓ " : "+ "}
                        {chip}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-2xl border border-violet-500/25 bg-violet-500/5 p-4">
                <label className="block">
                  <span className="text-xs font-semibold text-violet-200">
                    Customer Segments{" "}
                    <span className="font-normal text-slate-400">
                      (WHO buys or specifies this product)
                    </span>
                  </span>
                  <input
                    value={form.customerSegments}
                    onChange={(e) => update("customerSegments", e.target.value)}
                    placeholder="Hotels, Hospitals, Builders, Real Estate Developers"
                    className="input-dark mt-2 w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </label>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {SEGMENT_CHIPS.map((chip) => {
                    const active = hasCsvItem(form.customerSegments, chip);
                    return (
                      <button
                        key={chip}
                        type="button"
                        onClick={() =>
                          update(
                            "customerSegments",
                            toggleCsvItem(form.customerSegments, chip)
                          )
                        }
                        className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                          active
                            ? "border-violet-500 bg-violet-500/25 text-violet-200"
                            : "border-slate-700 bg-slate-900 text-slate-400 hover:text-white"
                        }`}
                      >
                        {active ? "✓ " : "+ "}
                        {chip}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* STEP 3 */}
          {step === 3 && (
            <div className="space-y-5">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-cyan-400">
                  Step 3 of 4 · Exact Client &amp; Project Requirements
                </p>
                <h1 className="mt-1 text-2xl font-extrabold text-white">
                  What type of clients &amp; projects do you need?
                </h1>
                <p className="mt-1 text-sm text-slate-400">
                  These preferences directly steer Firecrawl web discovery and
                  the match scoring algorithm.
                </p>
              </div>

              {/* Client Types */}
              <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
                <label className="block">
                  <span className="text-xs font-semibold text-slate-200">
                    Types of Clients / Companies You Want
                  </span>
                  <input
                    value={form.companyTypes}
                    onChange={(e) => update("companyTypes", e.target.value)}
                    placeholder="Real Estate Developers, Luxury Hotel Chains, EPC Contractors..."
                    className="input-dark mt-2 w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </label>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {CLIENT_TYPE_CHIPS.map((chip) => {
                    const active = hasCsvItem(form.companyTypes, chip);
                    return (
                      <button
                        key={chip}
                        type="button"
                        onClick={() =>
                          update(
                            "companyTypes",
                            toggleCsvItem(form.companyTypes, chip)
                          )
                        }
                        className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                          active
                            ? "border-cyan-500 bg-cyan-500/20 text-cyan-200"
                            : "border-slate-700 bg-slate-900 text-slate-400 hover:text-white"
                        }`}
                      >
                        {active ? "✓ " : "+ "}
                        {chip}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Project Types */}
              <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
                <label className="block">
                  <span className="text-xs font-semibold text-slate-200">
                    Target Project Types
                  </span>
                  <input
                    value={form.projectTypes}
                    onChange={(e) => update("projectTypes", e.target.value)}
                    placeholder="Hospitality / Hotels, Healthcare / Hospitals, Commercial Towers..."
                    className="input-dark mt-2 w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </label>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {PROJECT_TYPE_CHIPS.map((chip) => {
                    const active = hasCsvItem(form.projectTypes, chip);
                    return (
                      <button
                        key={chip}
                        type="button"
                        onClick={() =>
                          update(
                            "projectTypes",
                            toggleCsvItem(form.projectTypes, chip)
                          )
                        }
                        className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                          active
                            ? "border-blue-500 bg-blue-500/20 text-blue-200"
                            : "border-slate-700 bg-slate-900 text-slate-400 hover:text-white"
                        }`}
                      >
                        {active ? "✓ " : "+ "}
                        {chip}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Target Cities */}
              <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
                <label className="block">
                  <span className="text-xs font-semibold text-slate-200">
                    Target Cities &amp; Regions
                  </span>
                  <input
                    value={form.targetLocations}
                    onChange={(e) => update("targetLocations", e.target.value)}
                    placeholder="Bengaluru, Mumbai, Delhi NCR, Hyderabad..."
                    className="input-dark mt-2 w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </label>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {LOCATION_CHIPS.map((chip) => {
                    const active = hasCsvItem(form.targetLocations, chip);
                    return (
                      <button
                        key={chip}
                        type="button"
                        onClick={() =>
                          update(
                            "targetLocations",
                            toggleCsvItem(form.targetLocations, chip)
                          )
                        }
                        className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                          active
                            ? "border-emerald-500 bg-emerald-500/20 text-emerald-200"
                            : "border-slate-700 bg-slate-900 text-slate-400 hover:text-white"
                        }`}
                      >
                        {active ? "✓ " : "+ "}
                        {chip}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="text-xs font-semibold text-slate-300">
                    Target Project / Deal Budget Scale
                  </span>
                  <select
                    value={form.dealSize}
                    onChange={(e) => update("dealSize", e.target.value)}
                    className="input-dark mt-1.5 w-full rounded-xl px-3.5 py-3 text-sm"
                  >
                    {DEAL_SIZE_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </label>

                <div>
                  <span className="block text-xs font-semibold text-slate-300">
                    Preferred Project Stages
                  </span>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {STAGE_CHIPS.map((chip) => {
                      const active = hasCsvItem(form.preferredStages, chip);
                      return (
                        <button
                          key={chip}
                          type="button"
                          onClick={() =>
                            update(
                              "preferredStages",
                              toggleCsvItem(form.preferredStages, chip)
                            )
                          }
                          className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                            active
                              ? "border-amber-500 bg-amber-500/20 text-amber-200"
                              : "border-slate-700 bg-slate-900 text-slate-400 hover:text-white"
                          }`}
                        >
                          {active ? "✓ " : "+ "}
                          {chip}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 4 */}
          {step === 4 && (
            <div className="space-y-5">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                  Step 4 of 4 · Decision-Makers &amp; Exact Requirements
                </p>
                <h1 className="mt-1 text-2xl font-extrabold text-white">
                  Who should we reach &amp; what exactly do you want?
                </h1>
                <p className="mt-1 text-sm text-slate-400">
                  Specify decision-maker roles, buying keywords, and your exact
                  goal in plain language so Gemini AI tailors every lead brief
                  and email.
                </p>
              </div>

              <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
                <label className="block">
                  <span className="text-xs font-semibold text-slate-200">
                    Decision-Maker Roles to Contact
                  </span>
                  <input
                    value={form.targetRoles}
                    onChange={(e) => update("targetRoles", e.target.value)}
                    placeholder="Head of Procurement, VP Projects, Chief Architect..."
                    className="input-dark mt-2 w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </label>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {ROLE_CHIPS.map((chip) => {
                    const active = hasCsvItem(form.targetRoles, chip);
                    return (
                      <button
                        key={chip}
                        type="button"
                        onClick={() =>
                          update(
                            "targetRoles",
                            toggleCsvItem(form.targetRoles, chip)
                          )
                        }
                        className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                          active
                            ? "border-blue-500 bg-blue-500/20 text-blue-200"
                            : "border-slate-700 bg-slate-900 text-slate-400 hover:text-white"
                        }`}
                      >
                        {active ? "✓ " : "+ "}
                        {chip}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
                <label className="block">
                  <span className="text-xs font-semibold text-slate-200">
                    Exact Buying Signals &amp; Opportunity Keywords
                  </span>
                  <input
                    value={form.keywords}
                    onChange={(e) => update("keywords", e.target.value)}
                    placeholder="Flooring Package, Tender Invited, Capex Expansion, Bulk Supply..."
                    className="input-dark mt-2 w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </label>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {KEYWORD_CHIPS.map((chip) => {
                    const active = hasCsvItem(form.keywords, chip);
                    return (
                      <button
                        key={chip}
                        type="button"
                        onClick={() =>
                          update("keywords", toggleCsvItem(form.keywords, chip))
                        }
                        className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                          active
                            ? "border-emerald-500 bg-emerald-500/20 text-emerald-200"
                            : "border-slate-700 bg-slate-900 text-slate-400 hover:text-white"
                        }`}
                      >
                        {active ? "✓ " : "+ "}
                        {chip}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="block">
                <span className="text-xs font-semibold text-slate-200">
                  Describe in detail what you exactly want BuildLead AI to find
                </span>
                <textarea
                  rows={4}
                  value={form.exactGoal}
                  onChange={(e) => update("exactGoal", e.target.value)}
                  placeholder="Example: We want upcoming 4-star & 5-star hotels, multi-specialty hospitals, and luxury residential towers in South & West India that are in planning or tendering stage and need bulk porcelain tile supply (>50,000 sq ft). Avoid small residential renovations."
                  className="input-dark mt-2 w-full rounded-xl px-4 py-3 text-sm leading-6"
                />
              </label>
            </div>
          )}

          {error && (
            <p
              role="alert"
              className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300"
            >
              {error}
            </p>
          )}

          {/* NAVIGATION FOOTER */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-5">
            {step > 1 ? (
              <button
                type="button"
                onClick={prevStep}
                className="rounded-xl border border-slate-700 bg-slate-900 px-5 py-3 text-sm font-semibold text-slate-300 transition hover:bg-slate-800 hover:text-white"
              >
                ← Previous
              </button>
            ) : (
              <span className="text-xs text-slate-500">
                Takes ~2 minutes · Editable anytime
              </span>
            )}

            {step < 4 ? (
              <button
                type="button"
                onClick={nextStep}
                className="rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-600/25 transition hover:brightness-110"
              >
                Continue →
              </button>
            ) : (
              <button
                type="submit"
                disabled={loading}
                className="rounded-xl bg-gradient-to-r from-emerald-500 via-blue-600 to-indigo-600 px-7 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-600/30 transition hover:brightness-110 disabled:opacity-50"
              >
                {loading
                  ? "Creating workspace..."
                  : "Launch Workspace & Find Leads →"}
              </button>
            )}
          </div>
        </form>
      </div>
    </main>
  );
}