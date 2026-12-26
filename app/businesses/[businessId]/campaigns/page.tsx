"use client";

import BusinessHeader from "@/components/layout/BusinessHeader";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";

type Campaign = {
  id: number;
  name: string;
  status: string;
  leadCount: number;
  sentCount: number;
  draftCount: number;
  createdAt: string;
};

type CampaignLead = {
  id: number;
  campaignId: number;
  opportunityId: number;
  status: string;
  projectName: string;
  projectLocation: string | null;
  relevanceScore: number | null;
};

type OpportunityOption = {
  id: number;
  projectName: string;
  projectLocation: string | null;
  relevanceScore: number | null;
  status: string;
};

export default function CampaignsPage() {
  const params = useParams<{ businessId: string }>();
  const businessId = String(params.businessId);

  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [leads, setLeads] = useState<CampaignLead[]>([]);
  const [opportunities, setOpportunities] = useState<OpportunityOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [newName, setNewName] = useState("");
  const [selectedOppIds, setSelectedOppIds] = useState<number[]>([]);
  const [creating, setCreating] = useState(false);
  const [generatingCampaignId, setGeneratingCampaignId] = useState<
    number | null
  >(null);
  const [notice, setNotice] = useState("");

  const loadAll = useCallback(async () => {
    try {
      const [campRes, oppRes] = await Promise.all([
        fetch(`/api/businesses/${businessId}/campaigns`, { cache: "no-store" }),
        fetch(`/api/businesses/${businessId}/opportunities`, {
          cache: "no-store",
        }),
      ]);
      const campData = await campRes.json();
      const oppData = await oppRes.json();
      if (!campRes.ok) throw new Error(campData.error || "Failed to load");
      setCampaigns(campData.campaigns || []);
      setLeads(campData.leads || []);
      setOpportunities(oppData.opportunities || []);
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
        const [campRes, oppRes] = await Promise.all([
          fetch(`/api/businesses/${businessId}/campaigns`, { cache: "no-store" }),
          fetch(`/api/businesses/${businessId}/opportunities`, {
            cache: "no-store",
          }),
        ]);
        const campData = await campRes.json();
        const oppData = await oppRes.json();
        if (!active) return;
        if (!campRes.ok) throw new Error(campData.error || "Failed to load");
        setCampaigns(campData.campaigns || []);
        setLeads(campData.leads || []);
        setOpportunities(oppData.opportunities || []);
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

  function toggleOpp(id: number) {
    setSelectedOppIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    setError("");
    try {
      const res = await fetch(`/api/businesses/${businessId}/campaigns`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName.trim(),
          opportunityIds: selectedOppIds,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create campaign");
      setNewName("");
      setSelectedOppIds([]);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Creation failed");
    } finally {
      setCreating(false);
    }
  }

  async function updateCampaignStatus(campaignId: number, status: string) {
    await fetch(`/api/businesses/${businessId}/campaigns/${campaignId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    await loadAll();
  }

  async function deleteCampaign(campaignId: number, name: string) {
    if (!window.confirm(`Delete campaign "${name}"?`)) return;
    await fetch(`/api/businesses/${businessId}/campaigns/${campaignId}`, {
      method: "DELETE",
    });
    await loadAll();
  }

  async function handleGenerateBulkDrafts(campaignId: number) {
    setGeneratingCampaignId(campaignId);
    setError("");
    setNotice("");
    try {
      const res = await fetch(
        `/api/businesses/${businessId}/campaigns/${campaignId}/generate-drafts`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tone: "consultative" }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Bulk draft generation failed");
      setNotice(
        data.generated > 0
          ? `Generated ${data.generated} personalized email draft${data.generated === 1 ? "" : "s"} (saved for your review — nothing sent automatically).`
          : data.message || "No pending leads to draft."
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Bulk drafting failed");
    } finally {
      setGeneratingCampaignId(null);
    }
  }

  return (
    <div className="min-h-screen bg-[#080d18] text-slate-100">
      <BusinessHeader
        businessId={businessId}
        title="Outreach Campaigns"
        subtitle="Group qualified opportunities into structured B2B outreach campaigns and track email drafts and sends."
      />

      <main className="mx-auto max-w-7xl space-y-6 px-5 py-8 sm:px-8">
        {notice && (
          <div
            role="status"
            className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm font-medium text-emerald-300"
          >
            {notice}
          </div>
        )}
        {error && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            {error}
          </div>
        )}

        {/* Create Campaign Card */}
        <form
          onSubmit={handleCreate}
          className="card-elevated rounded-2xl p-6"
        >
          <h2 className="text-base font-bold text-white">
            Create New Outreach Campaign
          </h2>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row">
            <input
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g., Q1 2027 Luxury Hotel Projects — Bengaluru"
              className="input-dark flex-1 rounded-xl px-4 py-2.5 text-sm"
            />
            <button
              type="submit"
              disabled={creating}
              className="rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-blue-600/25 transition hover:from-blue-500 hover:to-indigo-500 disabled:opacity-50"
            >
              {creating ? "Creating..." : "Create Campaign"}
            </button>
          </div>

          {opportunities.length > 0 && (
            <div className="mt-4">
              <p className="text-xs font-semibold text-slate-400">
                Attach opportunities ({selectedOppIds.length} selected):
              </p>
              <div className="mt-2 flex max-h-40 flex-wrap gap-2 overflow-y-auto">
                {opportunities.slice(0, 20).map((opp) => {
                  const active = selectedOppIds.includes(opp.id);
                  return (
                    <button
                      key={opp.id}
                      type="button"
                      onClick={() => toggleOpp(opp.id)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                        active
                          ? "border-blue-500/60 bg-blue-500/20 text-blue-200"
                          : "border-slate-700/80 bg-slate-800/70 text-slate-300 hover:border-slate-600 hover:text-white"
                      }`}
                    >
                      {opp.projectName}
                      {opp.relevanceScore != null
                        ? ` (${opp.relevanceScore}%)`
                        : ""}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </form>

        {/* Campaign List */}
        {loading ? (
          <p className="py-12 text-center text-sm text-slate-400">
            Loading campaigns...
          </p>
        ) : campaigns.length === 0 ? (
          <div className="card-elevated rounded-2xl border-dashed border-slate-700 p-12 text-center">
            <h3 className="text-lg font-bold text-white">
              No outreach campaigns yet
            </h3>
            <p className="mt-1 text-sm text-slate-400">
              Create your first campaign above to organize leads and draft
              tailored emails.
            </p>
          </div>
        ) : (
          <div className="grid gap-5 lg:grid-cols-2">
            {campaigns.map((camp) => {
              const campLeads = leads.filter((l) => l.campaignId === camp.id);
              return (
                <article
                  key={camp.id}
                  className="card-elevated rounded-2xl p-6"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-bold text-white">
                        {camp.name}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-400">
                        Created{" "}
                        {new Date(camp.createdAt).toLocaleDateString("en-IN")}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={camp.status}
                        onChange={(e) =>
                          updateCampaignStatus(camp.id, e.target.value)
                        }
                        className="input-dark rounded-lg px-2.5 py-1 text-xs font-semibold"
                      >
                        <option value="DRAFT">DRAFT</option>
                        <option value="ACTIVE">ACTIVE</option>
                        <option value="PAUSED">PAUSED</option>
                        <option value="COMPLETED">COMPLETED</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => deleteCampaign(camp.id, camp.name)}
                        className="rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1 text-xs text-red-300 transition hover:bg-red-500/20"
                      >
                        Delete
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-3 text-center">
                    <div>
                      <p className="text-xl font-bold text-white">
                        {camp.leadCount}
                      </p>
                      <p className="text-[11px] text-slate-400">Leads</p>
                    </div>
                    <div>
                      <p className="text-xl font-bold text-amber-400">
                        {camp.draftCount}
                      </p>
                      <p className="text-[11px] text-slate-400">Drafts</p>
                    </div>
                    <div>
                      <p className="text-xl font-bold text-emerald-400">
                        {camp.sentCount}
                      </p>
                      <p className="text-[11px] text-slate-400">Sent</p>
                    </div>
                  </div>

                  {campLeads.some((l) => l.status === "PENDING") && (
                    <div className="mt-3">
                      <button
                        type="button"
                        onClick={() => handleGenerateBulkDrafts(camp.id)}
                        disabled={generatingCampaignId === camp.id}
                        className="w-full rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-violet-600/25 transition hover:from-violet-500 hover:to-fuchsia-500 disabled:opacity-50"
                      >
                        {generatingCampaignId === camp.id
                          ? "Generating AI drafts..."
                          : "Generate AI Drafts for Pending Leads"}
                      </button>
                    </div>
                  )}

                  {campLeads.length > 0 && (
                    <div className="mt-4 space-y-2 border-t border-slate-800 pt-4">
                      {campLeads.map((lead) => (
                        <div
                          key={lead.id}
                          className="flex items-center justify-between gap-2 text-xs"
                        >
                          <Link
                            href={`/businesses/${businessId}/opportunities/${lead.opportunityId}`}
                            className="truncate font-semibold text-blue-400 hover:text-blue-300 hover:underline"
                          >
                            {lead.projectName}
                          </Link>
                          <span className="shrink-0 rounded-full border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                            {lead.status}
                          </span>
                        </div>
                      ))}
                    </div>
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
