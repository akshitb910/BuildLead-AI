"use client";

import BusinessHeader from "@/components/layout/BusinessHeader";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

type TargetRules = {
  locations: string;
  companyTypes: string;
  projectTypes: string;
  targetRoles: string;
  keywords: string;
};

const initialForm: TargetRules = {
  locations: "",
  companyTypes: "",
  projectTypes: "",
  targetRoles: "",
  keywords: "",
};

const fields: {
  key: keyof TargetRules;
  label: string;
  placeholder: string;
}[] = [
  {
    key: "locations",
    label: "Target locations",
    placeholder: "Bengaluru, Mumbai, Delhi, Hyderabad",
  },
  {
    key: "companyTypes",
    label: "Company types",
    placeholder: "Developers, EPC Contractors, Architects, Hotel Chains",
  },
  {
    key: "projectTypes",
    label: "Project types",
    placeholder: "Hospitality, Commercial, Residential, Healthcare",
  },
  {
    key: "targetRoles",
    label: "Decision-maker roles",
    placeholder: "Procurement Head, VP Projects, Lead Architect",
  },
  {
    key: "keywords",
    label: "Opportunity keywords",
    placeholder: "Flooring, Interiors, New Construction, Capex Expansion",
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

export default function TargetPreferencesForm() {
  const { businessId } = useParams<{ businessId: string }>();
  const router = useRouter();

  const [form, setForm] = useState<TargetRules>(initialForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadRules() {
      setLoading(true);
      setError("");

      try {
        const response = await fetch(
          `/api/businesses/${businessId}/target-rules`,
          { cache: "no-store" }
        );

        if (!response.ok) {
          throw new Error("Could not load target preferences.");
        }

        const data = await response.json();
        const rules = data.targetRules;

        if (active && rules) {
          setForm({
            locations: (rules.locations || []).join(", "),
            companyTypes: (rules.companyTypes || []).join(", "),
            projectTypes: (rules.projectTypes || []).join(", "),
            targetRoles: (rules.targetRoles || []).join(", "),
            keywords: (rules.keywords || []).join(", "),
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

  function update(field: keyof TargetRules, value: string) {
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
        throw new Error(data.error || "Failed to save target preferences.");
      }

      setSavedNotice("Target preferences saved.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f5f7fb] text-slate-900">
      <BusinessHeader
        businessId={businessId}
        title="Target Customer & Project Rules"
        subtitle="Guide automated web discovery and opportunity relevance scoring."
      />

      <main className="mx-auto max-w-2xl px-5 py-8 sm:px-8">
        {loading ? (
          <p className="py-12 text-center text-sm text-slate-500">
            Loading preferences...
          </p>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
          >
            {fields.map((field) => (
              <label key={field.key} className="block">
                <span className="block text-sm font-semibold text-slate-800">
                  {field.label}
                </span>
                <textarea
                  rows={2}
                  value={form[field.key]}
                  onChange={(event) => update(field.key, event.target.value)}
                  placeholder={field.placeholder}
                  className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm focus:border-blue-500 focus:bg-white focus:outline-none"
                />
                <span className="mt-1 block text-xs text-slate-400">
                  Separate multiple entries with commas.
                </span>
              </label>
            ))}

            {savedNotice && (
              <p
                role="status"
                className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700"
              >
                {savedNotice}
              </p>
            )}

            {error && (
              <p
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save target preferences"}
            </button>
          </form>
        )}
      </main>
    </div>
  );
}