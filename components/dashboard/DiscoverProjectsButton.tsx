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
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-blue-600/25 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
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
          className="rounded-xl border border-slate-700 bg-slate-900/80 px-3.5 py-2.5 text-xs font-semibold text-slate-300 transition hover:border-blue-500/40 hover:bg-slate-800 hover:text-white"
        >
          {expanded ? "Hide custom search" : "Custom query / URL"}
        </button>
      </div>

      {expanded && (
        <div className="rounded-xl border border-slate-700/80 bg-slate-950/90 p-4 shadow-lg">
          <div className="flex gap-1.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setMode("query")}
              className={`rounded-lg px-3 py-1.5 transition ${
                mode === "query"
                  ? "bg-blue-500/20 text-blue-300 ring-1 ring-blue-500/40"
                  : "text-slate-400 hover:bg-slate-800"
              }`}
            >
              Search Query
            </button>
            <button
              type="button"
              onClick={() => setMode("url")}
              className={`rounded-lg px-3 py-1.5 transition ${
                mode === "url"
                  ? "bg-blue-500/20 text-blue-300 ring-1 ring-blue-500/40"
                  : "text-slate-400 hover:bg-slate-800"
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
              className="input-dark flex-1 rounded-xl px-3.5 py-2.5 text-sm"
            />
            <button
              type="button"
              onClick={() => runDiscovery(mode)}
              disabled={loading || !inputValue.trim()}
              className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:opacity-50"
            >
              {loading ? "Running..." : mode === "url" ? "Extract URL" : "Search"}
            </button>
          </div>
        </div>
      )}

      {result && (
        <p
          role="status"
          className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-medium text-emerald-300"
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
          className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs font-medium text-red-300"
        >
          {error}
        </p>
      )}
    </div>
  );
}
