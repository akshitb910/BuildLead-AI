"use client";

import BusinessHeader from "@/components/layout/BusinessHeader";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

type ProjectForm = {
  name: string;
  description: string;
  location: string;
  projectType: string;
  stage: string;
  sourceUrl: string;
  sourceTitle: string;
};

export default function NewOpportunityPage() {
  const params = useParams();
  const router = useRouter();
  const businessId = String(params.businessId);
  const opportunitiesUrl = `/businesses/${businessId}/opportunities`;

  const [form, setForm] = useState<ProjectForm>({
    name: "",
    description: "",
    location: "",
    projectType: "",
    stage: "",
    sourceUrl: "",
    sourceTitle: "",
  });

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function updateField(field: keyof ProjectForm, value: string) {
    setForm((previous) => ({ ...previous, [field]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    setSaving(true);
    setError("");

    try {
      const response = await fetch(
        `/api/businesses/${businessId}/opportunities`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: form.name.trim(),
            description: form.description.trim(),
            location: form.location.trim(),
            projectType: form.projectType.trim(),
            stage: form.stage,
            sourceUrl: form.sourceUrl.trim(),
            sourceTitle: form.sourceTitle.trim(),
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof data.error === "string"
            ? data.error
            : "Failed to save project."
        );
      }

      router.push(opportunitiesUrl);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSaving(false);
    }
  }

  const inputClass =
    "mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none";
  const labelClass = "block text-sm font-semibold text-slate-800";

  return (
    <div className="min-h-screen bg-[#f5f7fb] text-slate-900">
      <BusinessHeader
        businessId={businessId}
        title="Add Project Opportunity"
        subtitle="Manually add an upcoming project and record its source URL."
        action={
          <Link
            href={opportunitiesUrl}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            ← Back to Opportunities
          </Link>
        }
      />

      <main className="mx-auto max-w-3xl px-5 py-8 sm:px-8">
        <form
          onSubmit={handleSubmit}
          className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
        >
          <div>
            <label htmlFor="project-name" className={labelClass}>
              Project Name *
            </label>
            <input
              id="project-name"
              type="text"
              required
              maxLength={200}
              value={form.name}
              onChange={(e) => updateField("name", e.target.value)}
              placeholder="Luxury Resort & Hotel Expansion"
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="project-description" className={labelClass}>
              Project Description
            </label>
            <textarea
              id="project-description"
              rows={4}
              maxLength={5000}
              value={form.description}
              onChange={(e) => updateField("description", e.target.value)}
              placeholder="Describe the scope, materials, rooms, floor area, or tender details..."
              className={inputClass}
            />
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <div>
              <label htmlFor="project-location" className={labelClass}>
                Location
              </label>
              <input
                id="project-location"
                type="text"
                maxLength={200}
                value={form.location}
                onChange={(e) => updateField("location", e.target.value)}
                placeholder="Bengaluru"
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="project-type" className={labelClass}>
                Project Type
              </label>
              <input
                id="project-type"
                type="text"
                maxLength={200}
                value={form.projectType}
                onChange={(e) => updateField("projectType", e.target.value)}
                placeholder="Hospitality / Hotel"
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label htmlFor="project-stage" className={labelClass}>
              Project Stage
            </label>
            <select
              id="project-stage"
              value={form.stage}
              onChange={(e) => updateField("stage", e.target.value)}
              className={inputClass}
            >
              <option value="">Unknown / Not specified</option>
              <option value="Planning">Planning</option>
              <option value="Tendering">Tendering</option>
              <option value="Under Construction">Under Construction</option>
              <option value="Completed">Completed</option>
              <option value="Other">Other</option>
            </select>
          </div>

          <div className="border-t border-slate-100 pt-5">
            <h2 className="text-base font-bold text-slate-900">
              Project Source
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Provide the webpage or news article where you found this project.
            </p>
          </div>

          <div>
            <label htmlFor="source-url" className={labelClass}>
              Source URL *
            </label>
            <input
              id="source-url"
              type="url"
              required
              maxLength={2000}
              value={form.sourceUrl}
              onChange={(e) => updateField("sourceUrl", e.target.value)}
              placeholder="https://example.com/project-announcement"
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="source-title" className={labelClass}>
              Source Title
            </label>
            <input
              id="source-title"
              type="text"
              maxLength={300}
              value={form.sourceTitle}
              onChange={(e) => updateField("sourceTitle", e.target.value)}
              placeholder="Official project announcement"
              className={inputClass}
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
            >
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-5">
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? "Saving project..." : "Save Project"}
            </button>
            <Link
              href={opportunitiesUrl}
              className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </Link>
          </div>
        </form>
      </main>
    </div>
  );
}