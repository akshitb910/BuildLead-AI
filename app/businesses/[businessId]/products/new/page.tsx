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
    <div className="min-h-screen bg-[#f5f7fb] text-slate-900">
      <BusinessHeader
        businessId={businessId}
        title="Add a Product"
        subtitle="Keep product applications (where/how it is used) separate from customer segments (who buys or specifies it)."
        action={
          <Link
            href={`/businesses/${businessId}/products`}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            ← All products
          </Link>
        }
      />

      <main className="mx-auto max-w-2xl px-5 py-8 sm:px-8">
        <form
          onSubmit={handleSubmit}
          className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
        >
          <div>
            <label
              htmlFor="product-name"
              className="block text-sm font-semibold text-slate-800"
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
              className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm focus:border-blue-500 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="product-category"
              className="block text-sm font-semibold text-slate-800"
            >
              Category
            </label>
            <input
              id="product-category"
              maxLength={200}
              value={form.category}
              onChange={(e) => update("category", e.target.value)}
              placeholder="Building Materials"
              className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm focus:border-blue-500 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="product-description"
              className="block text-sm font-semibold text-slate-800"
            >
              Description
            </label>
            <textarea
              id="product-description"
              rows={3}
              maxLength={5000}
              value={form.description}
              onChange={(e) => update("description", e.target.value)}
              placeholder="Premium porcelain tiles for commercial and residential construction projects..."
              className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm focus:border-blue-500 focus:bg-white focus:outline-none"
            />
          </div>

          {/* Applications */}
          <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-4">
            <label
              htmlFor="product-applications"
              className="block text-sm font-semibold text-slate-800"
            >
              Applications{" "}
              <span className="font-normal text-slate-500">
                (WHERE or HOW the product is used)
              </span>
            </label>
            <textarea
              id="product-applications"
              rows={2}
              value={form.applications}
              onChange={(e) => update("applications", e.target.value)}
              placeholder="Flooring, Commercial Interiors, Residential Flooring"
              className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm focus:border-blue-500 focus:outline-none"
            />
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {SUGGESTED_APPLICATIONS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => appendChip("applications", chip)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:border-blue-300 hover:text-blue-700"
                >
                  + {chip}
                </button>
              ))}
            </div>
          </div>

          {/* Customer Segments */}
          <div className="rounded-xl border border-violet-100 bg-violet-50/40 p-4">
            <label
              htmlFor="product-customer-segments"
              className="block text-sm font-semibold text-slate-800"
            >
              Customer Segments{" "}
              <span className="font-normal text-slate-500">
                (WHO buys or specifies this product)
              </span>
            </label>
            <textarea
              id="product-customer-segments"
              rows={2}
              value={form.customerSegments}
              onChange={(e) => update("customerSegments", e.target.value)}
              placeholder="Hotels, Builders, Hospitals, Real Estate Developers"
              className="mt-2 w-full rounded-xl border border-violet-200 bg-white px-4 py-2.5 text-sm focus:border-violet-500 focus:outline-none"
            />
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {SUGGESTED_SEGMENTS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => appendChip("customerSegments", chip)}
                  className="rounded-lg border border-violet-200 bg-white px-2.5 py-1 text-xs font-medium text-violet-700 hover:bg-violet-100"
                >
                  + {chip}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              {error}
            </p>
          )}

          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={loading}
              className="flex-1 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
            >
              {loading ? "Saving product..." : "Save product"}
            </button>
            <Link
              href={`/businesses/${businessId}/products`}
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