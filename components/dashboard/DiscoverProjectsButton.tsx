"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type DiscoverResult = {
  discoveredCount: number;
  reusedCount: number;
  skippedDuplicateCount: number;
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
      setError(
        err instanceof Error ? err.message : "Something went wrong"
      );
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
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span>{loading ? "Discovering..." : "Discover projects"}</span>
        </button>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          disabled={loading}
          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50"
        >
          {expanded ? "Hide custom search" : "Custom query / URL"}
        </button>
      </div>

      {expanded && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex gap-2 text-xs font-medium">
            <button
              type="button"
              onClick={() => setMode("query")}
              className={`rounded-lg px-3 py-1.5 ${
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
              className={`rounded-lg px-3 py-1.5 ${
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
                  : "upcoming 5-star hotel projects Bengaluru 2026"
              }
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
            <button
              type="button"
              onClick={() => runDiscovery(mode)}
              disabled={loading || !inputValue.trim()}
              className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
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
          Found {result.discoveredCount} new and {result.reusedCount} reused
          projects ({result.skippedDuplicateCount} duplicates skipped,{" "}
          {result.cachedSourceCount} cached). Quota remaining:{" "}
          {result.quotaRemaining}.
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
