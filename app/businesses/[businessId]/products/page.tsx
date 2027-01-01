"use client";

import BusinessHeader from "@/components/layout/BusinessHeader";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

type Product = {
  id: number;
  name: string;
  category: string | null;
  description: string | null;
  applications: string[];
  customerSegments: string[];
  createdAt: string;
};

function parseCsv(value: string): string[] {
  return [
    ...new Set(
      value
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    ),
  ];
}

export default function ProductsPage() {
  const params = useParams<{ businessId: string }>();
  const businessId = String(params.businessId);

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState({
    name: "",
    category: "",
    description: "",
    applications: "",
    customerSegments: "",
  });
  const [saving, setSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const filteredProducts = products.filter((p) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    const hay = [
      p.name,
      p.category || "",
      p.description || "",
      ...(p.applications || []),
      ...(p.customerSegments || []),
    ]
      .join(" ")
      .toLowerCase();
    return hay.includes(q);
  });

  const loadProducts = useCallback(async () => {
    try {
      const res = await fetch(`/api/businesses/${businessId}/products`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load products");
      setProducts(data.products || []);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }, [businessId]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch(`/api/businesses/${businessId}/products`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (!active) return;
        if (!res.ok) throw new Error(data.error || "Failed to load products");
        setProducts(data.products || []);
        setError("");
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Something went wrong");
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [businessId]);

  function startEdit(product: Product) {
    setEditingId(product.id);
    setEditForm({
      name: product.name,
      category: product.category || "",
      description: product.description || "",
      applications: (product.applications || []).join(", "),
      customerSegments: (product.customerSegments || []).join(", "),
    });
  }

  async function saveEdit(productId: number) {
    setSaving(true);
    setError("");
    try {
      const res = await fetch(
        `/api/businesses/${businessId}/products/${productId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: editForm.name,
            category: editForm.category,
            description: editForm.description,
            applications: parseCsv(editForm.applications),
            customerSegments: parseCsv(editForm.customerSegments),
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update product");
      setEditingId(null);
      await loadProducts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(productId: number, name: string) {
    if (!window.confirm(`Delete product "${name}"?`)) return;
    try {
      const res = await fetch(
        `/api/businesses/${businessId}/products/${productId}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Delete failed");
      }
      await loadProducts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete");
    }
  }

  return (
    <div className="min-h-screen text-[#F1F5F9]">
      <BusinessHeader
        businessId={businessId}
        title="Products & Customer Segments"
        subtitle="Define your catalog with distinct Applications (where used) and Customer Segments (who buys/specifies) for precision lead matching."
        action={
          <Link
            href={`/businesses/${businessId}/products/new`}
            className="btn-primary px-5 py-2.5 text-sm"
          >
            + Add Product
          </Link>
        }
      />

      <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8">
        {error && (
          <div
            role="alert"
            className="mb-6 rounded-xl border border-[#FB7185]/35 bg-[#FB7185]/10 px-4 py-3 text-sm text-[#FDA4AF]"
          >
            {error}
          </div>
        )}

        {!loading && products.length > 0 && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search products by name, category, application, or customer segment..."
              aria-label="Search products"
              className="field-input w-full max-w-md px-3.5 py-2 text-sm"
            />
            <span className="text-xs text-[#718096]">
              Showing {filteredProducts.length} of {products.length} product
              {products.length === 1 ? "" : "s"}
            </span>
          </div>
        )}

        {loading ? (
          <p className="py-12 text-center text-sm text-[#A1AEC2]">
            Loading products...
          </p>
        ) : products.length === 0 ? (
          <div className="surface-card border-dashed p-12 text-center">
            <h2 className="text-lg font-semibold text-[#F1F5F9]">
              No products added yet
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-[#A1AEC2]">
              Add your first product with its applications and target customer
              segments to unlock product-to-project matching.
            </p>
            <Link
              href={`/businesses/${businessId}/products/new`}
              className="btn-primary mt-6 px-5 py-3 text-sm"
            >
              + Add Your First Product
            </Link>
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="surface-card p-10 text-center">
            <p className="text-sm font-medium text-[#F1F5F9]">
              No products match &ldquo;{searchQuery}&rdquo;
            </p>
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="btn-secondary mt-3 px-4 py-1.5 text-xs"
            >
              Clear Search
            </button>
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            {filteredProducts.map((product) => {
              const isEditing = editingId === product.id;

              return (
                <article
                  key={product.id}
                  className="card-elevated rounded-2xl p-6"
                >
                  {isEditing ? (
                    <div className="space-y-4">
                      <input
                        value={editForm.name}
                        onChange={(e) =>
                          setEditForm((f) => ({ ...f, name: e.target.value }))
                        }
                        placeholder="Product name"
                        className="input-dark w-full rounded-xl px-3.5 py-2 text-sm font-semibold"
                      />
                      <input
                        value={editForm.category}
                        onChange={(e) =>
                          setEditForm((f) => ({
                            ...f,
                            category: e.target.value,
                          }))
                        }
                        placeholder="Category"
                        className="input-dark w-full rounded-xl px-3.5 py-2 text-sm"
                      />
                      <textarea
                        rows={2}
                        value={editForm.description}
                        onChange={(e) =>
                          setEditForm((f) => ({
                            ...f,
                            description: e.target.value,
                          }))
                        }
                        placeholder="Description"
                        className="input-dark w-full rounded-xl px-3.5 py-2 text-sm"
                      />
                      <div>
                        <label className="text-xs font-semibold text-slate-300">
                          Applications (comma-separated)
                        </label>
                        <input
                          value={editForm.applications}
                          onChange={(e) =>
                            setEditForm((f) => ({
                              ...f,
                              applications: e.target.value,
                            }))
                          }
                          className="input-dark mt-1 w-full rounded-xl px-3.5 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-semibold text-violet-300">
                          Customer Segments (comma-separated)
                        </label>
                        <input
                          value={editForm.customerSegments}
                          onChange={(e) =>
                            setEditForm((f) => ({
                              ...f,
                              customerSegments: e.target.value,
                            }))
                          }
                          className="input-dark mt-1 w-full rounded-xl px-3.5 py-2 text-sm"
                        />
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => saveEdit(product.id)}
                          disabled={saving}
                          className="rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:from-blue-500 hover:to-indigo-500 disabled:opacity-50"
                        >
                          {saving ? "Saving..." : "Save changes"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-medium text-slate-300 transition hover:bg-slate-700"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h2 className="text-lg font-bold text-white">
                            {product.name}
                          </h2>
                          {product.category && (
                            <p className="mt-0.5 text-xs font-medium text-blue-400">
                              {product.category}
                            </p>
                          )}
                        </div>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => startEdit(product)}
                            className="rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-700"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleDelete(product.id, product.name)
                            }
                            className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-300 transition hover:bg-red-500/20"
                          >
                            Delete
                          </button>
                        </div>
                      </div>

                      {product.description && (
                        <p className="mt-3 text-sm text-slate-300">
                          {product.description}
                        </p>
                      )}

                      <div className="mt-5 grid gap-4 border-t border-slate-800 pt-4 sm:grid-cols-2">
                        <div>
                          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                            Applications
                          </p>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {product.applications?.length > 0 ? (
                              product.applications.map((app) => (
                                <span
                                  key={app}
                                  className="rounded-lg border border-slate-700/80 bg-slate-800/80 px-2.5 py-1 text-xs font-medium text-slate-200"
                                >
                                  {app}
                                </span>
                              ))
                            ) : (
                              <span className="text-xs text-slate-500">
                                None configured
                              </span>
                            )}
                          </div>
                        </div>

                        <div>
                          <p className="text-[11px] font-bold uppercase tracking-wider text-violet-400">
                            Customer Segments
                          </p>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {product.customerSegments?.length > 0 ? (
                              product.customerSegments.map((seg) => (
                                <span
                                  key={seg}
                                  className="rounded-lg border border-violet-500/30 bg-violet-500/15 px-2.5 py-1 text-xs font-medium text-violet-300"
                                >
                                  {seg}
                                </span>
                              ))
                            ) : (
                              <span className="text-xs text-slate-500">
                                None configured
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
