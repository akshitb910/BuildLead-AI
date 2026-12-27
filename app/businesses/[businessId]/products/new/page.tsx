"use client";

import BusinessHeader from "@/components/layout/BusinessHeader";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

const SUGGESTED_APPLICATIONS = [
  "Flooring",
  "Commercial Interiors",
  "Residential Flooring",
  "Exterior Facade",
  "Lobby & Reception",
  "Bathrooms & Wet Areas",
];

const SUGGESTED_SEGMENTS = [
  "Hotels",
  "Hospitals",
  "Builders",
  "Real Estate Developers",
  "Architects",
  "Commercial Offices",
  "EPC Contractors",
];

function parseCsvList(value: string): string[] {
  return [
    ...new Set(
      value
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean)
    ),
  ];
}

export default function AddProductPage() {
  const params = useParams<{ businessId: string }>();
  const router = useRouter();
  const businessId = params.businessId;

  const [form, setForm] = useState({
    name: "",
    category: "",
    description: "",
    applications: "",
    customerSegments: "",
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  function update(field: keyof typeof form, value: string) {
    setForm((previous) => ({ ...previous, [field]: value }));
  }

  function appendChip(
    field: "applications" | "customerSegments",
    chip: string
  ) {
    const existing = parseCsvList(form[field]);
    if (existing.some((item) => item.toLowerCase() === chip.toLowerCase())) {
      return;
    }
    update(field, [...existing, chip].join(", "));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");

    try {
      const response = await fetch(`/api/businesses/${businessId}/products`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          category: form.category,
          description: form.description,
          applications: parseCsvList(form.applications),
          customerSegments: parseCsvList(form.customerSegments),
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Failed to save product");
      }

      router.push(`/businesses/${businessId}/products`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#080d18] text-slate-100">
      <BusinessHeader
        businessId={businessId}
        title="Add a Product"
        subtitle="Keep product applications (where/how it is used) separate from customer segments (who buys or specifies it)."
        action={
          <Link
            href={`/businesses/${businessId}/products`}
            className="rounded-xl border border-slate-700/80 bg-slate-800/80 px-4 py-2.5 text-sm font-semibold text-slate-200 transition hover:bg-slate-700/80"
          >
            ← All products
          </Link>
        }
      />

      <main className="mx-auto max-w-2xl px-5 py-8 sm:px-8">
        <form
          onSubmit={handleSubmit}
          className="card-elevated space-y-6 rounded-2xl p-6 sm:p-8"
        >
          <div>
            <label
              htmlFor="product-name"
              className="block text-sm font-semibold text-slate-200"
            >
              Product name *
            </label>
            <input
              id="product-name"
              required
              maxLength={200}
              value={form.name}
              onChange={(e) => update("name", e.target.value)}
              placeholder="Porcelain Tiles"
              className="input-dark mt-2 w-full rounded-xl px-4 py-3 text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="product-category"
              className="block text-sm font-semibold text-slate-200"
            >
              Category
            </label>
            <input
              id="product-category"
              maxLength={200}
              value={form.category}
              onChange={(e) => update("category", e.target.value)}
              placeholder="Building Materials"
              className="input-dark mt-2 w-full rounded-xl px-4 py-3 text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="product-description"
              className="block text-sm font-semibold text-slate-200"
            >
              Description
            </label>
            <textarea
              id="product-description"
              rows={3}
              maxLength={5000}
              value={form.description}
              onChange={(e) => update("description", e.target.value)}
              placeholder="Describe your product or service specifications, key USP, minimum order size, and ideal commercial applications..."
              className="input-dark mt-2 w-full rounded-xl px-4 py-3 text-sm"
            />
          </div>

          {/* Applications */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <label
              htmlFor="product-applications"
              className="block text-sm font-semibold text-slate-200"
            >
              Applications{" "}
              <span className="font-normal text-slate-400">
                (WHERE or HOW the product is used)
              </span>
            </label>
            <textarea
              id="product-applications"
              rows={2}
              value={form.applications}
              onChange={(e) => update("applications", e.target.value)}
              placeholder="Flooring, Commercial Interiors, Residential Flooring"
              className="input-dark mt-2 w-full rounded-xl px-4 py-2.5 text-sm"
            />
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {SUGGESTED_APPLICATIONS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => appendChip("applications", chip)}
                  className="rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-xs font-medium text-slate-300 transition hover:border-blue-500/50 hover:text-blue-300"
                >
                  + {chip}
                </button>
              ))}
            </div>
          </div>

          {/* Customer Segments */}
          <div className="rounded-xl border border-violet-500/25 bg-violet-500/10 p-4">
            <label
              htmlFor="product-customer-segments"
              className="block text-sm font-semibold text-violet-200"
            >
              Customer Segments{" "}
              <span className="font-normal text-violet-300/80">
                (WHO buys or specifies this product)
              </span>
            </label>
            <textarea
              id="product-customer-segments"
              rows={2}
              value={form.customerSegments}
              onChange={(e) => update("customerSegments", e.target.value)}
              placeholder="Hotels, Builders, Hospitals, Real Estate Developers"
              className="input-dark mt-2 w-full rounded-xl px-4 py-2.5 text-sm"
            />
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {SUGGESTED_SEGMENTS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => appendChip("customerSegments", chip)}
                  className="rounded-lg border border-violet-500/30 bg-violet-500/15 px-2.5 py-1 text-xs font-medium text-violet-300 transition hover:bg-violet-500/25"
                >
                  + {chip}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300"
            >
              {error}
            </p>
          )}

          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={loading}
              className="flex-1 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-600/25 transition hover:from-blue-500 hover:to-indigo-500 disabled:opacity-50"
            >
              {loading ? "Saving product..." : "Save product"}
            </button>
            <Link
              href={`/businesses/${businessId}/products`}
              className="rounded-xl border border-slate-700/80 bg-slate-800/70 px-5 py-3 text-sm font-medium text-slate-300 transition hover:bg-slate-700/80"
            >
              Cancel
            </Link>
          </div>
        </form>
      </main>
    </div>
  );
}