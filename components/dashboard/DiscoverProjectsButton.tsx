"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type DiscoverResult = {
  discoveredCount: number;
  reusedCount: number;
  skippedDuplicateCount: number;
  filteredOutCount?: number;
  cachedSourceCount: number;
  quotaRemaining: number;
};

export default function DiscoverProjectsButton({
  businessId,
  onCompleted,
}: {
  businessId: number;
  onCompleted?: () => void;
}) {
  const router = useRouter();
  const [expanded, setExpanded] = useState(false);
  const [mode, setMode] = useState<"auto" | "query" | "url">("auto");
  const [inputValue, setInputValue] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<DiscoverResult | null>(null);
  const [error, setError] = useState("");

  async function runDiscovery(overrideMode?: "auto" | "query" | "url") {
    const activeMode = overrideMode ?? mode;
    setLoading(true);
    setError("");
    setResult(null);

    try {
      const payload: Record<string, unknown> = { limit: 4 };
      if (activeMode === "query" && inputValue.trim()) {
        payload.query = inputValue.trim();
      } else if (activeMode === "url" && inputValue.trim()) {
        payload.url = inputValue.trim();
      }

      const response = await fetch(
        `/api/businesses/${businessId}/opportunities/discover`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to discover projects");
      }

      setResult(data as DiscoverResult);
      setInputValue("");
      router.refresh();
      onCompleted?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => runDiscovery("auto")}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-blue-600/20 transition hover:from-blue-700 hover:to-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
            stroke="currentColor"
            strokeWidth="2"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" strokeLinecap="round" />
          </svg>
          <span>{loading ? "Discovering projects..." : "Discover projects"}</span>
        </button>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          disabled={loading}
          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-600 shadow-xs transition hover:border-slate-300 hover:bg-slate-50"
        >
          {expanded ? "Hide custom search" : "Custom query / URL"}
        </button>
      </div>

      {expanded && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex gap-1.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setMode("query")}
              className={`rounded-lg px-3 py-1.5 transition ${
                mode === "query"
                  ? "bg-blue-50 text-blue-700"
                  : "text-slate-500 hover:bg-slate-50"
              }`}
            >
              Search Query
            </button>
            <button
              type="button"
              onClick={() => setMode("url")}
              className={`rounded-lg px-3 py-1.5 transition ${
                mode === "url"
                  ? "bg-blue-50 text-blue-700"
                  : "text-slate-500 hover:bg-slate-50"
              }`}
            >
              Scrape Article URL
            </button>
          </div>

          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <input
              type={mode === "url" ? "url" : "text"}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder={
                mode === "url"
                  ? "https://news.example.com/upcoming-hotel-project"
                  : "new luxury hotel project Bengaluru crore 2026"
              }
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
            <button
              type="button"
              onClick={() => runDiscovery(mode)}
              disabled={loading || !inputValue.trim()}
              className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
            >
              {loading ? "Running..." : mode === "url" ? "Extract URL" : "Search"}
            </button>
          </div>
        </div>
      )}

      {result && (
        <p
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800"
        >
          Imported <strong>{result.discoveredCount} new</strong> and{" "}
          <strong>{result.reusedCount} reused</strong> projects
          {typeof result.filteredOutCount === "number" &&
          result.filteredOutCount > 0
            ? ` · ${result.filteredOutCount} non-project reports filtered out`
            : ""}
          {result.skippedDuplicateCount > 0
            ? ` · ${result.skippedDuplicateCount} duplicates skipped`
            : ""}
          {" · "}Quota left: {result.quotaRemaining}.
        </p>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
        >
          {error}
        </p>
      )}
    </div>
  );
}
