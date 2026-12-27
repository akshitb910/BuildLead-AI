"use client";

import BusinessHeader from "@/components/layout/BusinessHeader";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

type TargetRulesFormState = {
  businessBrief: string;
  locations: string;
  companyTypes: string;
  projectTypes: string;
  targetRoles: string;
  keywords: string;
};

const initialForm: TargetRulesFormState = {
  businessBrief: "",
  locations: "",
  companyTypes: "",
  projectTypes: "",
  targetRoles: "",
  keywords: "",
};

const CHIP_SUGGESTIONS: Record<
  Exclude<keyof TargetRulesFormState, "businessBrief">,
  string[]
> = {
  companyTypes: [
    "Real Estate Developers",
    "Luxury Hotel Chains",
    "Hospital & Healthcare Groups",
    "EPC & Turnkey Contractors",
    "Architecture & Interior Firms",
    "Corporate IT Parks",
    "Industrial & Logistics Parks",
  ],
  projectTypes: [
    "Hospitality / Hotels",
    "Healthcare / Hospitals",
    "Commercial / Office Towers",
    "Residential Townships",
    "Industrial / Manufacturing",
    "Data Centers",
    "Airports & Infrastructure",
  ],
  locations: [
    "Bengaluru",
    "Mumbai",
    "Delhi NCR",
    "Hyderabad",
    "Pune",
    "Chennai",
    "Ahmedabad",
    "Goa",
    "Dubai",
  ],
  targetRoles: [
    "Head of Procurement",
    "VP Projects",
    "Chief Architect",
    "Purchase Manager",
    "Project Director",
    "MEP / Civil Head",
    "Managing Director",
  ],
  keywords: [
    "New Construction",
    "Flooring Package",
    "Interior Fit-Out",
    "Tender Invited",
    "Capex Expansion",
    "Bulk Supply",
    "Vendor Empanelment",
  ],
};

const fields: {
  key: Exclude<keyof TargetRulesFormState, "businessBrief">;
  label: string;
  hint: string;
  placeholder: string;
}[] = [
  {
    key: "companyTypes",
    label: "Exact Types of Clients / Companies You Need",
    hint: "Who are your ideal B2B accounts?",
    placeholder: "Real Estate Developers, Luxury Hotel Chains, EPC Contractors",
  },
  {
    key: "projectTypes",
    label: "Target Project Types",
    hint: "Which upcoming builds should Firecrawl hunt for?",
    placeholder: "Hospitality / Hotels, Healthcare / Hospitals, Commercial Towers",
  },
  {
    key: "locations",
    label: "Target Cities & Regions",
    hint: "Where can your team deliver or service projects?",
    placeholder: "Bengaluru, Mumbai, Delhi NCR, Hyderabad",
  },
  {
    key: "targetRoles",
    label: "Decision-Maker Roles",
    hint: "Who approves specifications, vendors, or purchase orders?",
    placeholder: "Head of Procurement, VP Projects, Chief Architect",
  },
  {
    key: "keywords",
    label: "Exact Buying Signals & Opportunity Keywords",
    hint: "Terms in articles or tenders that indicate a strong buying fit.",
    placeholder: "Flooring Package, Tender Invited, Capex Expansion, Bulk Supply",
  },
];

function toList(value: string): string[] {
  return [
    ...new Set(
      value
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean)
    ),
  ];
}

function toggleChip(current: string, chip: string): string {
  const list = toList(current);
  const exists = list.some((i) => i.toLowerCase() === chip.toLowerCase());
  return (
    exists
      ? list.filter((i) => i.toLowerCase() !== chip.toLowerCase())
      : [...list, chip]
  ).join(", ");
}

export default function TargetPreferencesForm() {
  const { businessId } = useParams<{ businessId: string }>();
  const router = useRouter();

  const [form, setForm] = useState<TargetRulesFormState>(initialForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadRules() {
      try {
        const response = await fetch(
          `/api/businesses/${businessId}/target-rules`,
          { cache: "no-store" }
        );

        if (!response.ok) {
          throw new Error("Could not load client ICP requirements.");
        }

        const data = await response.json();
        const rules = data.targetRules;
        const biz = data.business;

        if (active) {
          setForm({
            businessBrief: biz?.description || "",
            locations: (rules?.locations || []).join(", "),
            companyTypes: (rules?.companyTypes || []).join(", "),
            projectTypes: (rules?.projectTypes || []).join(", "),
            targetRoles: (rules?.targetRoles || []).join(", "),
            keywords: (rules?.keywords || []).join(", "),
          });
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Something went wrong."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadRules();
    return () => {
      active = false;
    };
  }, [businessId]);

  function update(field: keyof TargetRulesFormState, value: string) {
    setForm((previous) => ({ ...previous, [field]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSavedNotice("");

    try {
      const response = await fetch(
        `/api/businesses/${businessId}/target-rules`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            businessBrief: form.businessBrief,
            locations: toList(form.locations),
            companyTypes: toList(form.companyTypes),
            projectTypes: toList(form.projectTypes),
            targetRoles: toList(form.targetRoles),
            keywords: toList(form.keywords),
          }),
        }
      );

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Failed to save client ICP.");
      }

      setSavedNotice(
        "Client ICP & exact requirements saved! Your next Firecrawl discovery and match run will use these immediately."
      );
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#080d18] text-slate-100">
      <BusinessHeader
        businessId={businessId}
        title="Ideal Client Profile & Exact Requirements"
        subtitle="Tell BuildLead AI in detail what kind of clients, project types, cities, decision-makers, and deal signals you want us to hunt for."
      />

      <main className="mx-auto max-w-3xl px-5 py-8 sm:px-8">
        {loading ? (
          <p className="py-12 text-center text-sm text-slate-400">
            Loading client requirements...
          </p>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="card-elevated space-y-6 rounded-3xl p-6 sm:p-8"
          >
            {/* Plain-English Exact Requirement Brief */}
            <div className="rounded-2xl border border-blue-500/25 bg-blue-500/5 p-5">
              <label className="block">
                <span className="text-sm font-bold text-white">
                  What You Exactly Want (Business Brief, Deal Size &amp; Ideal Client Goal)
                </span>
                <span className="mt-0.5 block text-xs text-slate-400">
                  Used directly by Gemini AI during discovery filtering, lead
                  qualification, and outreach email drafting.
                </span>
                <textarea
                  rows={4}
                  value={form.businessBrief}
                  onChange={(e) => update("businessBrief", e.target.value)}
                  placeholder="Describe your exact ideal clients, minimum order / contract budget, preferred buying or project stages, and anything to exclude..."
                  className="input-dark mt-3 w-full rounded-xl px-4 py-3 text-sm leading-6"
                />
              </label>
            </div>

            {fields.map((field) => {
              const selectedList = toList(form[field.key]);
              return (
                <div
                  key={field.key}
                  className="rounded-2xl border border-slate-800 bg-slate-950/60 p-5"
                >
                  <label className="block">
                    <span className="text-sm font-bold text-white">
                      {field.label}
                    </span>
                    <span className="mt-0.5 block text-xs text-slate-400">
                      {field.hint} Separate multiple entries with commas.
                    </span>
                    <textarea
                      rows={2}
                      value={form[field.key]}
                      onChange={(event) =>
                        update(field.key, event.target.value)
                      }
                      placeholder={field.placeholder}
                      className="input-dark mt-2.5 w-full rounded-xl px-4 py-2.5 text-sm"
                    />
                  </label>

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {CHIP_SUGGESTIONS[field.key].map((chip) => {
                      const active = selectedList.some(
                        (s) => s.toLowerCase() === chip.toLowerCase()
                      );
                      return (
                        <button
                          key={chip}
                          type="button"
                          onClick={() =>
                            update(
                              field.key,
                              toggleChip(form[field.key], chip)
                            )
                          }
                          className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                            active
                              ? "border-blue-500 bg-blue-500/20 text-blue-200"
                              : "border-slate-700 bg-slate-900 text-slate-400 hover:border-slate-500 hover:text-white"
                          }`}
                        >
                          {active ? "✓ " : "+ "}
                          {chip}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {savedNotice && (
              <p
                role="status"
                className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300"
              >
                {savedNotice}
              </p>
            )}

            {error && (
              <p
                role="alert"
                className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-600 px-5 py-3.5 text-sm font-semibold text-white shadow-lg shadow-blue-600/25 transition hover:brightness-110 disabled:opacity-50"
            >
              {saving ? "Saving Client ICP..." : "Save Detailed Client ICP"}
            </button>
          </form>
        )}
      </main>
    </div>
  );
}