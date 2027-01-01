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
  const [cleanupOpen, setCleanupOpen] = useState(false);
  const [cleanupLoading, setCleanupLoading] = useState(false);
  const [cleanupBusy, setCleanupBusy] = useState<"noise" | "all" | null>(null);
  const [cleanupPreview, setCleanupPreview] = useState<{
    totalOpportunities: number;
    noiseOpportunities: number;
    sampleNoiseNames: string[];
    blockedDraftEmails: number;
    totalEmails: number;
  } | null>(null);
  const [confirmResetAll, setConfirmResetAll] = useState(false);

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
        return "bg-emerald-500/15 text-emerald-300 border-emerald-500/30";
      case "QUALIFIED":
        return "bg-blue-500/15 text-blue-300 border-blue-500/30";
      case "CONTACTED":
        return "bg-violet-500/15 text-violet-300 border-violet-500/30";
      case "REPLIED":
        return "bg-amber-500/15 text-amber-300 border-amber-500/30";
      case "REJECTED":
      case "ARCHIVED":
        return "bg-slate-800 text-slate-400 border-slate-700";
      default:
        return "bg-cyan-500/15 text-cyan-300 border-cyan-500/30";
    }
  }

  async function openCleanupModal() {
    setCleanupOpen(true);
    setConfirmResetAll(false);
    setCleanupLoading(true);
    setError("");
    try {
      const res = await fetch(
        `/api/businesses/${businessId}/opportunities/cleanup`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to scan leads");
      setCleanupPreview(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to scan leads");
      setCleanupOpen(false);
    } finally {
      setCleanupLoading(false);
    }
  }

  async function runCleanup(mode: "noise" | "all") {
    setCleanupBusy(mode);
    setError("");
    setActionNotice("");
    try {
      const res = await fetch(
        `/api/businesses/${businessId}/opportunities/cleanup`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            mode === "all"
              ? { mode: "all", confirm: "DELETE_ALL_LEADS" }
              : { mode: "noise" }
          ),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Cleanup failed");
      setCleanupOpen(false);
      setConfirmResetAll(false);
      setActionNotice(
        mode === "all"
          ? `Clean slate ready — removed ${data.deletedOpportunities} test leads and ${data.deletedEmails} emails. Your business profile, products, and Autopilot settings are intact.`
          : `Cleaned up ${data.deletedOpportunities} directory/noise leads and ${data.deletedEmails} blocked HR/directory drafts.`
      );
      await fetchOpportunities();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Cleanup failed");
    } finally {
      setCleanupBusy(null);
    }
  }

  return (
    <div className="min-h-screen text-slate-100">
      <BusinessHeader
        businessId={businessId}
        title="Project Opportunities"
        subtitle="Discover high-fit B2B opportunities & projects, auto-enrich verified decision-maker emails, and run personalized AI outreach."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openCleanupModal}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#263247] bg-[#111827] px-3.5 py-2.5 text-sm font-semibold text-[#A1AEC2] transition hover:border-[#FB7185]/40 hover:text-[#FDA4AF]"
            >
              Clean Up Leads
            </button>
            <a
              href={`/api/businesses/${businessId}/opportunities/export?status=${encodeURIComponent(statusFilter)}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-800/80 px-4 py-2.5 text-sm font-semibold text-slate-200 transition hover:bg-slate-700/80"
            >
              Export CSV
            </a>
            <Link
              href={`/businesses/${businessId}/opportunities/new`}
              className="rounded-xl btn-primary px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-blue-600/25 transition hover:from-blue-500 hover:to-indigo-500"
            >
              + Add Manually
            </Link>
          </div>
        }
      />

      {cleanupOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Clean up leads"
        >
          <div className="surface-card w-full max-w-lg space-y-5 p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-[#F1F5F9]">
                  Clean Up Noise &amp; Test Leads
                </h2>
                <p className="mt-1 text-xs text-[#A1AEC2]">
                  Remove pre-filter directory sites (e.g. Projects Today) and
                  HR/careers drafts, or reset all test leads for a fresh start.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCleanupOpen(false)}
                className="rounded-lg border border-[#263247] px-2.5 py-1 text-xs text-[#A1AEC2] hover:text-[#F1F5F9]"
              >
                Close
              </button>
            </div>

            {cleanupLoading || !cleanupPreview ? (
              <p className="py-6 text-center text-sm text-[#A1AEC2]">
                Scanning your workspace leads...
              </p>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="rounded-xl border border-[#263247] bg-[#0D1220] p-3">
                    <p className="text-[10px] font-semibold uppercase text-[#718096]">
                      Noise Leads
                    </p>
                    <p className="mt-1 text-xl font-semibold text-[#FBBF24]">
                      {cleanupPreview.noiseOpportunities}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#263247] bg-[#0D1220] p-3">
                    <p className="text-[10px] font-semibold uppercase text-[#718096]">
                      Bad Drafts
                    </p>
                    <p className="mt-1 text-xl font-semibold text-[#FB7185]">
                      {cleanupPreview.blockedDraftEmails}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#263247] bg-[#0D1220] p-3">
                    <p className="text-[10px] font-semibold uppercase text-[#718096]">
                      Total Leads
                    </p>
                    <p className="mt-1 text-xl font-semibold text-[#F1F5F9]">
                      {cleanupPreview.totalOpportunities}
                    </p>
                  </div>
                </div>

                {cleanupPreview.sampleNoiseNames.length > 0 && (
                  <div className="rounded-xl border border-[#FBBF24]/25 bg-[#FBBF24]/5 p-3 text-xs text-[#FDE68A]">
                    <p className="font-semibold">Detected noise examples:</p>
                    <ul className="mt-1 list-disc pl-4 space-y-0.5 text-[#A1AEC2]">
                      {cleanupPreview.sampleNoiseNames.map((n) => (
                        <li key={n}>{n}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="space-y-3 border-t border-[#263247] pt-4">
                  <button
                    type="button"
                    disabled={
                      cleanupBusy !== null ||
                      (cleanupPreview.noiseOpportunities === 0 &&
                        cleanupPreview.blockedDraftEmails === 0)
                    }
                    onClick={() => runCleanup("noise")}
                    className="btn-primary w-full py-2.5 text-xs disabled:opacity-50"
                  >
                    {cleanupBusy === "noise"
                      ? "Cleaning noise leads..."
                      : cleanupPreview.noiseOpportunities === 0 &&
                          cleanupPreview.blockedDraftEmails === 0
                        ? "No Noise Leads or Bad Drafts Found"
                        : `Remove ${cleanupPreview.noiseOpportunities} Noise Leads & ${cleanupPreview.blockedDraftEmails} Bad Drafts`}
                  </button>

                  {!confirmResetAll ? (
                    <button
                      type="button"
                      disabled={
                        cleanupBusy !== null ||
                        (cleanupPreview.totalOpportunities === 0 &&
                          cleanupPreview.totalEmails === 0)
                      }
                      onClick={() => setConfirmResetAll(true)}
                      className="w-full rounded-xl border border-[#FB7185]/35 bg-[#FB7185]/10 py-2.5 text-xs font-semibold text-[#FDA4AF] transition hover:bg-[#FB7185]/20 disabled:opacity-50"
                    >
                      Reset All Test Leads ({cleanupPreview.totalOpportunities}{" "}
                      leads · {cleanupPreview.totalEmails} emails) — Clean Slate
                    </button>
                  ) : (
                    <div className="space-y-2 rounded-xl border border-[#FB7185]/45 bg-[#FB7185]/10 p-3">
                      <p className="text-xs font-medium text-[#FDA4AF]">
                        This permanently deletes all{" "}
                        {cleanupPreview.totalOpportunities} leads and{" "}
                        {cleanupPreview.totalEmails} emails for this business.
                        Your business profile, products, verification, and
                        Autopilot stay intact.
                      </p>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={cleanupBusy !== null}
                          onClick={() => runCleanup("all")}
                          className="flex-1 rounded-lg bg-[#FB7185] px-3 py-2 text-xs font-semibold text-[#080B14] hover:brightness-110 disabled:opacity-50"
                        >
                          {cleanupBusy === "all"
                            ? "Resetting..."
                            : "Yes, Delete All Test Leads"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmResetAll(false)}
                          className="btn-secondary px-3 py-2 text-xs"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      <main className="mx-auto max-w-7xl px-5 py-8 sm:px-8">
        {/* Discovery & Matching Command Dock */}
        {Number.isSafeInteger(numericBusinessId) && numericBusinessId > 0 && (
          <section className="card-elevated mb-6 grid gap-5 rounded-2xl p-5 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <div className="mb-2 flex items-center gap-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-blue-400">
                  Firecrawl v2 Discovery
                </p>
                <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                  Noise Filter &amp; Client ICP Active
                </span>
              </div>
              <DiscoverProjectsButton
                businessId={numericBusinessId}
                onCompleted={fetchOpportunities}
              />
            </div>
            <div className="border-t border-slate-800 pt-4 lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0">
              <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-violet-400">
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
        <section className="card-elevated mb-6 space-y-3 rounded-2xl p-4">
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
                      ? "btn-primary text-white shadow-sm shadow-blue-600/30"
                      : "border border-slate-800 bg-slate-900/70 text-slate-400 hover:border-slate-700 hover:text-slate-200"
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
              className="input-dark rounded-xl px-3.5 py-2.5 text-sm md:col-span-2"
            />
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="input-dark rounded-xl px-3.5 py-2.5 text-sm"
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
              className="input-dark rounded-xl px-3.5 py-2.5 text-sm"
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
            className="mb-5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm font-medium text-emerald-300"
          >
            {actionNotice}
          </div>
        )}

        {loading && (
          <p className="py-12 text-center text-sm text-slate-400">
            Loading opportunities...
          </p>
        )}

        {!loading && error && (
          <div className="mb-5 rounded-2xl border border-red-500/30 bg-red-500/10 p-5 text-sm text-red-300">
            <p>{error}</p>
            <button
              onClick={fetchOpportunities}
              className="mt-3 rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-500"
            >
              Try Again
            </button>
          </div>
        )}

        {!loading && !error && filtered.length === 0 && (
          <div className="card-elevated rounded-2xl border-dashed border-slate-700 p-12 text-center">
            <h2 className="text-lg font-bold text-white">
              {opportunities.length === 0
                ? "No opportunities yet"
                : "No opportunities match your filters"}
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
              {opportunities.length === 0
                ? "Click Discover projects above or add a project manually to build your pipeline."
                : "Adjust your search or status filter to view more leads."}
            </p>
          </div>
        )}

        {!loading && !error && filtered.length > 0 && (
          <div className="space-y-4">
            <p className="text-xs font-semibold text-slate-400">
              Showing {filtered.length} of {opportunities.length} opportunities
            </p>

            {filtered.map((opportunity) => {
              const reasons = parseReasons(opportunity.qualificationReason);
              const score = opportunity.relevanceScore;
              const scoreStyle =
                score === null
                  ? "bg-slate-800 text-slate-400 border border-slate-700"
                  : score >= 70
                    ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                    : score >= 45
                      ? "bg-blue-500/15 text-blue-300 border border-blue-500/30"
                      : "bg-amber-500/15 text-amber-300 border border-amber-500/30";

              return (
                <article
                  key={opportunity.id}
                  className="card-elevated rounded-2xl p-6"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/businesses/${businessId}/opportunities/${opportunity.id}`}
                        className="text-lg font-extrabold tracking-tight text-white transition hover:text-blue-400"
                      >
                        {opportunity.projectName}
                      </Link>
                      <p className="mt-1.5 line-clamp-2 text-sm leading-6 text-slate-400">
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
                          <option
                            key={s}
                            value={s}
                            className="bg-slate-900 text-slate-100"
                          >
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

                  {/* Metadata Chips */}
                  <div className="mt-4 flex flex-wrap gap-2 text-xs font-medium text-slate-300">
                    {opportunity.projectLocation && (
                      <span className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-800/70 px-2.5 py-1">
                        <span className="text-slate-400">Location:</span>
                        {opportunity.projectLocation}
                      </span>
                    )}
                    {opportunity.projectType && (
                      <span className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-800/70 px-2.5 py-1">
                        <span className="text-slate-400">Type:</span>
                        {opportunity.projectType}
                      </span>
                    )}
                    {opportunity.projectStage && (
                      <span className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-800/70 px-2.5 py-1">
                        <span className="text-slate-400">Stage:</span>
                        {opportunity.projectStage}
                      </span>
                    )}
                    {opportunity.estimatedBudget && (
                      <span className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 font-semibold text-emerald-300">
                        Budget: {opportunity.estimatedBudget}
                      </span>
                    )}
                    {opportunity.timeline && (
                      <span className="rounded-lg border border-blue-500/30 bg-blue-500/10 px-2.5 py-1 font-semibold text-blue-300">
                        Timeline: {opportunity.timeline}
                      </span>
                    )}
                    {opportunity.organizationName && (
                      <span className="rounded-lg border border-violet-500/30 bg-violet-500/10 px-2.5 py-1 font-semibold text-violet-300">
                        Org: {opportunity.organizationName}
                      </span>
                    )}
                  </div>

                  {reasons.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {reasons.slice(0, 3).map((r, i) => (
                        <span
                          key={i}
                          className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-300"
                        >
                          ✓ {r}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
                    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-400">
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
                          className="font-semibold text-blue-400 hover:text-blue-300 hover:underline"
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
                        className="rounded-xl border border-blue-500/30 bg-blue-500/15 px-3.5 py-2 text-xs font-semibold text-blue-300 transition hover:bg-blue-500/25 disabled:opacity-50"
                      >
                        {enrichingId === opportunity.id
                          ? "Enriching..."
                          : "AI Enrich"}
                      </button>
                      <Link
                        href={`/businesses/${businessId}/opportunities/${opportunity.id}`}
                        className="rounded-xl btn-primary px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-blue-600/25 transition hover:from-blue-500 hover:to-indigo-500"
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
