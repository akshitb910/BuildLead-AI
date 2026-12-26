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
          setError(err instanceof Error ? err.message : "Something went wrong.");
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
        return "bg-emerald-100 text-emerald-800";
      case "QUALIFIED":
        return "bg-blue-50 text-blue-700";
      case "CONTACTED":
        return "bg-violet-50 text-violet-700";
      case "REPLIED":
        return "bg-amber-50 text-amber-700";
      case "REJECTED":
      case "ARCHIVED":
        return "bg-slate-100 text-slate-500";
      default:
        return "bg-sky-50 text-sky-700";
    }
  }

  return (
    <div className="min-h-screen bg-[#f5f7fb] text-slate-900">
      <BusinessHeader
        businessId={businessId}
        title="Project Opportunities"
        subtitle="Discover upcoming projects from the web, evaluate product & customer segment fit, enrich lead intelligence, and launch outreach."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={`/api/businesses/${businessId}/opportunities/export?status=${encodeURIComponent(statusFilter)}`}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
            >
              Export CSV
            </a>
            <Link
              href={`/businesses/${businessId}/opportunities/new`}
              className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
            >
              + Add Manually
            </Link>
          </div>
        }
      />

      <main className="mx-auto max-w-7xl px-5 py-8 sm:px-8">
        {/* Discovery & Matching Action Bar */}
        {Number.isSafeInteger(numericBusinessId) && numericBusinessId > 0 && (
          <section className="mb-6 grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:grid-cols-3">
            <div className="lg:col-span-2">
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                Web Project Discovery (Firecrawl)
              </p>
              <DiscoverProjectsButton
                businessId={numericBusinessId}
                onCompleted={fetchOpportunities}
              />
            </div>
            <div className="border-t border-slate-100 pt-4 lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0">
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                Product &amp; Segment Scoring
              </p>
              <MatchOpportunitiesButton
                businessId={numericBusinessId}
                onCompleted={fetchOpportunities}
              />
            </div>
          </section>
        )}

        {/* Filter Bar */}
        <section className="mb-6 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-4">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search projects, locations, developers..."
            className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-blue-500 focus:bg-white focus:outline-none"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-blue-500 focus:bg-white focus:outline-none"
          >
            <option value="ALL">All statuses</option>
            {PIPELINE_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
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
        </section>

        {loading && (
          <p className="py-12 text-center text-sm text-slate-500">
            Loading opportunities...
          </p>
        )}

        {!loading && error && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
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
            <p className="text-xs font-medium text-slate-500">
              Showing {filtered.length} of {opportunities.length} opportunities
            </p>

            {filtered.map((opportunity) => {
              const reasons = parseReasons(opportunity.qualificationReason);
              const score = opportunity.relevanceScore;
              const scoreStyle =
                score === null
                  ? "bg-slate-100 text-slate-500"
                  : score >= 70
                    ? "bg-emerald-50 text-emerald-700"
                    : score >= 45
                      ? "bg-blue-50 text-blue-700"
                      : "bg-amber-50 text-amber-700";

              return (
                <article
                  key={opportunity.id}
                  className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-blue-200"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/businesses/${businessId}/opportunities/${opportunity.id}`}
                        className="text-lg font-bold text-slate-900 hover:text-blue-600"
                      >
                        {opportunity.projectName}
                      </Link>
                      <p className="mt-1.5 line-clamp-2 text-sm text-slate-600">
                        {opportunity.projectDescription ||
                          "No description available yet. Open details to run AI enrichment."}
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <select
                        aria-label="Opportunity status"
                        value={opportunity.status}
                        onChange={(e) =>
                          updateStatus(opportunity.id, e.target.value)
                        }
                        className={`rounded-full px-3 py-1 text-xs font-semibold focus:outline-none ${statusBadge(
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
                        className={`min-w-[74px] rounded-xl px-3 py-1.5 text-center ${scoreStyle}`}
                      >
                        <p className="text-base font-bold leading-none">
                          {score === null ? "—" : `${score}%`}
                        </p>
                        <p className="mt-0.5 text-[10px] font-semibold uppercase opacity-75">
                          Match
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2 text-xs text-slate-600">
                    {opportunity.projectLocation && (
                      <span className="rounded-lg bg-slate-100 px-2.5 py-1">
                        📍 {opportunity.projectLocation}
                      </span>
                    )}
                    {opportunity.projectType && (
                      <span className="rounded-lg bg-slate-100 px-2.5 py-1">
                        🏗️ {opportunity.projectType}
                      </span>
                    )}
                    {opportunity.projectStage && (
                      <span className="rounded-lg bg-slate-100 px-2.5 py-1">
                        Stage: {opportunity.projectStage}
                      </span>
                    )}
                    {opportunity.estimatedBudget && (
                      <span className="rounded-lg bg-emerald-50 px-2.5 py-1 font-medium text-emerald-700">
                        Budget: {opportunity.estimatedBudget}
                      </span>
                    )}
                    {opportunity.timeline && (
                      <span className="rounded-lg bg-blue-50 px-2.5 py-1 font-medium text-blue-700">
                        Timeline: {opportunity.timeline}
                      </span>
                    )}
                    {opportunity.organizationName && (
                      <span className="rounded-lg bg-violet-50 px-2.5 py-1 font-medium text-violet-700">
                        Org: {opportunity.organizationName}
                      </span>
                    )}
                  </div>

                  {reasons.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {reasons.slice(0, 3).map((r, i) => (
                        <span
                          key={i}
                          className="rounded-md bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700"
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

                    <Link
                      href={`/businesses/${businessId}/opportunities/${opportunity.id}`}
                      className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      Intelligence &amp; Outreach →
                    </Link>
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
