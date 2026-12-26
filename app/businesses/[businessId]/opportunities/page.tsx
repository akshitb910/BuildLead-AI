"use client";

import DiscoverProjectsButton from "@/components/dashboard/DiscoverProjectsButton";
import MatchOpportunitiesButton from "@/components/dashboard/MatchOpportunitiesButton";
import BusinessHeader from "@/components/layout/BusinessHeader";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

type Opportunity = {
  id: number;
  businessId: number;
  status: string;
  relevanceScore: number | null;
  qualificationReason: string | null;
  discoveredAt: string;
  projectName: string;
  projectDescription: string | null;
  projectLocation: string | null;
  projectType: string | null;
  projectStage: string | null;
  estimatedBudget: string | null;
  timeline: string | null;
  confidenceScore: number | null;
  organizationName: string | null;
  contactName: string | null;
  contactEmail: string | null;
  sourceUrl: string | null;
  sourceTitle: string | null;
};

const PIPELINE_STATUSES = [
  "DISCOVERED",
  "QUALIFIED",
  "CONTACTED",
  "REPLIED",
  "WON",
  "REJECTED",
  "ARCHIVED",
] as const;

const QUICK_FILTER_TABS = [
  "ALL",
  "QUALIFIED",
  "DISCOVERED",
  "CONTACTED",
  "REPLIED",
  "WON",
] as const;

function parseReasons(value: string | null): string[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value) as { reasons?: unknown };
    return Array.isArray(parsed.reasons)
      ? parsed.reasons.filter((r): r is string => typeof r === "string")
      : [];
  } catch {
    return [];
  }
}

export default function OpportunitiesPage() {
  const params = useParams();
  const businessId = String(params.businessId);
  const numericBusinessId = Number(businessId);

  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionNotice, setActionNotice] = useState("");
  const [enrichingId, setEnrichingId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState("SCORE_DESC");

  const fetchOpportunities = useCallback(async () => {
    try {
      const response = await fetch(
        `/api/businesses/${businessId}/opportunities`,
        { cache: "no-store" }
      );
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Failed to load opportunities.");
      }
      setOpportunities(data.opportunities || []);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }, [businessId]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const response = await fetch(
          `/api/businesses/${businessId}/opportunities`,
          { cache: "no-store" }
        );
        const data = await response.json();
        if (!active) return;
        if (!response.ok) {
          throw new Error(data.error || "Failed to load opportunities.");
        }
        setOpportunities(data.opportunities || []);
        setError("");
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Something went wrong."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [businessId]);

  async function updateStatus(opportunityId: number, status: string) {
    try {
      const res = await fetch(
        `/api/businesses/${businessId}/opportunities/${opportunityId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        }
      );
      if (res.ok) {
        setOpportunities((prev) =>
          prev.map((item) =>
            item.id === opportunityId ? { ...item, status } : item
          )
        );
      }
    } catch {
      // Ignore transient failure
    }
  }

  async function quickEnrich(opportunityId: number, projectName: string) {
    setEnrichingId(opportunityId);
    setActionNotice("");
    setError("");
    try {
      const res = await fetch(
        `/api/businesses/${businessId}/opportunities/${opportunityId}/enrich`,
        { method: "POST" }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "AI enrichment failed");
      setActionNotice(
        `Enriched "${projectName}" with ${data.intelligence?.modelUsed || "AI"} — open AI Workspace to view pitch angle & draft email.`
      );
      await fetchOpportunities();
    } catch (err) {
      setError(err instanceof Error ? err.message : "AI enrichment failed");
    } finally {
      setEnrichingId(null);
    }
  }

  const projectTypes = useMemo(
    () =>
      [
        ...new Set(
          opportunities
            .map((o) => o.projectType)
            .filter((v): v is string => Boolean(v))
        ),
      ].sort(),
    [opportunities]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = opportunities.filter((item) => {
      const text = [
        item.projectName,
        item.projectDescription,
        item.projectLocation,
        item.organizationName,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return (
        (!q || text.includes(q)) &&
        (statusFilter === "ALL" || item.status === statusFilter) &&
        (typeFilter === "ALL" || item.projectType === typeFilter)
      );
    });

    return list.sort((a, b) => {
      if (sortBy === "NEWEST") {
        return (
          new Date(b.discoveredAt).getTime() -
          new Date(a.discoveredAt).getTime()
        );
      }
      if (sortBy === "SCORE_ASC") {
        return (a.relevanceScore ?? -1) - (b.relevanceScore ?? -1);
      }
      return (b.relevanceScore ?? -1) - (a.relevanceScore ?? -1);
    });
  }, [opportunities, search, statusFilter, typeFilter, sortBy]);

  function statusBadge(status: string) {
    switch (status.toUpperCase()) {
      case "WON":
        return "bg-emerald-100 text-emerald-800 border-emerald-200";
      case "QUALIFIED":
        return "bg-blue-50 text-blue-700 border-blue-200";
      case "CONTACTED":
        return "bg-violet-50 text-violet-700 border-violet-200";
      case "REPLIED":
        return "bg-amber-50 text-amber-800 border-amber-200";
      case "REJECTED":
      case "ARCHIVED":
        return "bg-slate-100 text-slate-500 border-slate-200";
      default:
        return "bg-sky-50 text-sky-700 border-sky-200";
    }
  }

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900">
      <BusinessHeader
        businessId={businessId}
        title="Project Opportunities"
        subtitle="Discover real upcoming construction & capex projects, run AI lead intelligence, and launch personalized B2B outreach."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={`/api/businesses/${businessId}/opportunities/export?status=${encodeURIComponent(statusFilter)}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
            >
              Export CSV
            </a>
            <Link
              href={`/businesses/${businessId}/opportunities/new`}
              className="rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-blue-600/20 transition hover:from-blue-700 hover:to-indigo-700"
            >
              + Add Manually
            </Link>
          </div>
        }
      />

      <main className="mx-auto max-w-7xl px-5 py-8 sm:px-8">
        {/* Discovery & Matching Command Dock */}
        {Number.isSafeInteger(numericBusinessId) && numericBusinessId > 0 && (
          <section className="card-elevated mb-6 grid gap-5 rounded-2xl p-5 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <div className="mb-2 flex items-center gap-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-blue-600">
                  Firecrawl v2 Discovery
                </p>
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                  Noise Filter Active
                </span>
              </div>
              <DiscoverProjectsButton
                businessId={numericBusinessId}
                onCompleted={fetchOpportunities}
              />
            </div>
            <div className="border-t border-slate-100 pt-4 lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0">
              <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-violet-600">
                Product &amp; Segment Scoring
              </p>
              <MatchOpportunitiesButton
                businessId={numericBusinessId}
                onCompleted={fetchOpportunities}
              />
            </div>
          </section>
        )}

        {/* Quick Status Filter Pills + Search */}
        <section className="mb-6 space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            {QUICK_FILTER_TABS.map((tab) => {
              const count =
                tab === "ALL"
                  ? opportunities.length
                  : opportunities.filter((o) => o.status === tab).length;
              const active = statusFilter === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? "bg-slate-900 text-white shadow-xs"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
                  }`}
                >
                  {tab === "ALL" ? "All" : tab} ({count})
                </button>
              );
            })}
          </div>

          <div className="grid gap-3 md:grid-cols-4">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search projects, cities, developers..."
              className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-blue-500 focus:bg-white focus:outline-none md:col-span-2"
            />
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-blue-500 focus:bg-white focus:outline-none"
            >
              <option value="ALL">All project types</option>
              {projectTypes.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-blue-500 focus:bg-white focus:outline-none"
            >
              <option value="SCORE_DESC">Highest match score</option>
              <option value="SCORE_ASC">Lowest match score</option>
              <option value="NEWEST">Most recently discovered</option>
            </select>
          </div>
        </section>

        {actionNotice && (
          <div
            role="status"
            className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
          >
            {actionNotice}
          </div>
        )}

        {loading && (
          <p className="py-12 text-center text-sm text-slate-500">
            Loading opportunities...
          </p>
        )}

        {!loading && error && (
          <div className="mb-5 rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
            <p>{error}</p>
            <button
              onClick={fetchOpportunities}
              className="mt-3 rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white"
            >
              Try Again
            </button>
          </div>
        )}

        {!loading && !error && filtered.length === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <h2 className="text-lg font-bold text-slate-900">
              {opportunities.length === 0
                ? "No opportunities yet"
                : "No opportunities match your filters"}
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">
              {opportunities.length === 0
                ? "Click Discover projects above or add a project manually to build your pipeline."
                : "Adjust your search or status filter to view more leads."}
            </p>
          </div>
        )}

        {!loading && !error && filtered.length > 0 && (
          <div className="space-y-4">
            <p className="text-xs font-semibold text-slate-500">
              Showing {filtered.length} of {opportunities.length} opportunities
            </p>

            {filtered.map((opportunity) => {
              const reasons = parseReasons(opportunity.qualificationReason);
              const score = opportunity.relevanceScore;
              const scoreStyle =
                score === null
                  ? "bg-slate-100 text-slate-500"
                  : score >= 70
                    ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80"
                    : score >= 45
                      ? "bg-blue-50 text-blue-700 ring-1 ring-blue-200/80"
                      : "bg-amber-50 text-amber-700 ring-1 ring-amber-200/80";

              return (
                <article
                  key={opportunity.id}
                  className="card-elevated rounded-2xl p-6"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/businesses/${businessId}/opportunities/${opportunity.id}`}
                        className="text-lg font-extrabold tracking-tight text-slate-900 transition hover:text-blue-600"
                      >
                        {opportunity.projectName}
                      </Link>
                      <p className="mt-1.5 line-clamp-2 text-sm leading-6 text-slate-600">
                        {opportunity.projectDescription ||
                          "No description available yet. Click AI Enrich to extract full project intelligence."}
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <select
                        aria-label="Opportunity status"
                        value={opportunity.status}
                        onChange={(e) =>
                          updateStatus(opportunity.id, e.target.value)
                        }
                        className={`rounded-full border px-3 py-1 text-xs font-bold focus:outline-none ${statusBadge(
                          opportunity.status
                        )}`}
                      >
                        {PIPELINE_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>

                      <div
                        className={`min-w-[76px] rounded-xl px-3 py-2 text-center ${scoreStyle}`}
                      >
                        <p className="text-lg font-extrabold leading-none">
                          {score === null ? "—" : `${score}%`}
                        </p>
                        <p className="mt-1 text-[10px] font-bold uppercase opacity-75">
                          Match
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Metadata Chips (clean vector-styled, zero raw emojis) */}
                  <div className="mt-4 flex flex-wrap gap-2 text-xs font-medium text-slate-600">
                    {opportunity.projectLocation && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1">
                        <span className="text-slate-400">Location:</span>
                        {opportunity.projectLocation}
                      </span>
                    )}
                    {opportunity.projectType && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1">
                        <span className="text-slate-400">Type:</span>
                        {opportunity.projectType}
                      </span>
                    )}
                    {opportunity.projectStage && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1">
                        <span className="text-slate-400">Stage:</span>
                        {opportunity.projectStage}
                      </span>
                    )}
                    {opportunity.estimatedBudget && (
                      <span className="rounded-lg bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700 ring-1 ring-emerald-100">
                        Budget: {opportunity.estimatedBudget}
                      </span>
                    )}
                    {opportunity.timeline && (
                      <span className="rounded-lg bg-blue-50 px-2.5 py-1 font-semibold text-blue-700 ring-1 ring-blue-100">
                        Timeline: {opportunity.timeline}
                      </span>
                    )}
                    {opportunity.organizationName && (
                      <span className="rounded-lg bg-violet-50 px-2.5 py-1 font-semibold text-violet-700 ring-1 ring-violet-100">
                        Org: {opportunity.organizationName}
                      </span>
                    )}
                  </div>

                  {reasons.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {reasons.slice(0, 3).map((r, i) => (
                        <span
                          key={i}
                          className="rounded-lg bg-emerald-50/90 px-2.5 py-1 text-xs font-medium text-emerald-700"
                        >
                          ✓ {r}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
                      <span>
                        Discovered{" "}
                        {new Date(opportunity.discoveredAt).toLocaleDateString(
                          "en-IN",
                          { day: "numeric", month: "short", year: "numeric" }
                        )}
                      </span>
                      {opportunity.sourceUrl && (
                        <a
                          href={opportunity.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-semibold text-blue-600 hover:underline"
                        >
                          {opportunity.sourceTitle || "Source article"} ↗
                        </a>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          quickEnrich(opportunity.id, opportunity.projectName)
                        }
                        disabled={enrichingId === opportunity.id}
                        className="rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-100 disabled:opacity-50"
                      >
                        {enrichingId === opportunity.id
                          ? "Enriching..."
                          : "AI Enrich"}
                      </button>
                      <Link
                        href={`/businesses/${businessId}/opportunities/${opportunity.id}`}
                        className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-slate-800"
                      >
                        AI Intelligence &amp; Email →
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
