"use client";

import BusinessHeader from "@/components/layout/BusinessHeader";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";

type OpportunityDetail = {
  id: number;
  businessId: number;
  projectId: number;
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
  extractedMetadata: {
    materialsNeeded?: string[];
    stakeholders?: Array<{ name: string; role: string }>;
    procurementWindow?: string;
    recommendedAngle?: string;
    qualificationSummary?: string;
    modelUsed?: string;
    enrichedAt?: string;
  } | null;
  organizationName: string | null;
  organizationIndustry: string | null;
  contactName: string | null;
  contactRole: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  contactLinkedinUrl: string | null;
  sourceUrl: string | null;
  sourceTitle: string | null;
};

type ProjectSourceItem = {
  id: number;
  url: string;
  title: string | null;
  sourceType: string;
  retrievedAt: string;
  excerpt: string | null;
};

type EmailItem = {
  id: number;
  toEmail: string;
  subject: string;
  body: string;
  status: string;
  sentAt: string | null;
  createdAt: string;
};

type ParsedMatch = {
  reasons: string[];
  unknowns: string[];
  matchedProducts: Array<{ productName: string; matchedVia: string[] }>;
  matchedCustomerSegments: string[];
  algorithm: string;
};

const STATUSES = [
  "DISCOVERED",
  "QUALIFIED",
  "CONTACTED",
  "REPLIED",
  "WON",
  "REJECTED",
  "ARCHIVED",
];

function parseMatch(value: string | null): ParsedMatch | null {
  if (!value) return null;
  try {
    const raw = JSON.parse(value) as Record<string, unknown>;
    return {
      reasons: Array.isArray(raw.reasons)
        ? raw.reasons.filter((x): x is string => typeof x === "string")
        : [],
      unknowns: Array.isArray(raw.unknowns)
        ? raw.unknowns.filter((x): x is string => typeof x === "string")
        : [],
      matchedProducts: Array.isArray(raw.matchedProducts)
        ? (raw.matchedProducts as Array<{
            productName: string;
            matchedVia: string[];
          }>)
        : [],
      matchedCustomerSegments: Array.isArray(raw.matchedCustomerSegments)
        ? raw.matchedCustomerSegments.filter(
            (x): x is string => typeof x === "string"
          )
        : [],
      algorithm: typeof raw.algorithm === "string" ? raw.algorithm : "RULE_BASED",
    };
  } catch {
    return null;
  }
}

export default function OpportunityDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const businessId = String(params.businessId);
  const opportunityId = String(params.opportunityId);

  const [opportunity, setOpportunity] = useState<OpportunityDetail | null>(null);
  const [sources, setSources] = useState<ProjectSourceItem[]>([]);
  const [emails, setEmails] = useState<EmailItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Phase 3 enrichment state
  const [enriching, setEnriching] = useState(false);

  // Phase 3 stakeholder contact form
  const [findingContacts, setFindingContacts] = useState(false);
  const [showContactForm, setShowContactForm] = useState(false);
  const [contactForm, setContactForm] = useState({
    organizationName: "",
    organizationIndustry: "",
    fullName: "",
    role: "",
    email: "",
    phone: "",
    linkedinUrl: "",
    sourceUrl: "",
  });
  const [savingContact, setSavingContact] = useState(false);

  // Phase 4 email studio state
  const [tone, setTone] = useState<"consultative" | "executive" | "direct">(
    "consultative"
  );
  const [customNotes, setCustomNotes] = useState("");
  const [generatingEmail, setGeneratingEmail] = useState(false);
  const [activeDraft, setActiveDraft] = useState<EmailItem | null>(null);
  const [savingDraft, setSavingDraft] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);

  const loadDetail = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/businesses/${businessId}/opportunities/${opportunityId}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load opportunity");
      setOpportunity(data.opportunity);
      setSources(data.sources || []);
      const emailList: EmailItem[] = data.emails || [];
      setEmails(emailList);
      const latestDraft = emailList.find((e) => e.status === "DRAFT") ?? null;
      setActiveDraft(latestDraft);
      if (data.opportunity?.organizationName) {
        setContactForm((prev) => ({
          ...prev,
          organizationName:
            prev.organizationName || data.opportunity.organizationName,
        }));
      }
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }, [businessId, opportunityId]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch(
          `/api/businesses/${businessId}/opportunities/${opportunityId}`,
          { cache: "no-store" }
        );
        const data = await res.json();
        if (!active) return;
        if (!res.ok) throw new Error(data.error || "Failed to load opportunity");
        setOpportunity(data.opportunity);
        setSources(data.sources || []);
        const emailList: EmailItem[] = data.emails || [];
        setEmails(emailList);
        const latestDraft = emailList.find((e) => e.status === "DRAFT") ?? null;
        setActiveDraft(latestDraft);
        if (data.opportunity?.organizationName) {
          setContactForm((prev) => ({
            ...prev,
            organizationName:
              prev.organizationName || data.opportunity.organizationName,
          }));
        }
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
  }, [businessId, opportunityId]);

  async function handleStatusChange(newStatus: string) {
    setNotice("");
    const res = await fetch(
      `/api/businesses/${businessId}/opportunities/${opportunityId}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      }
    );
    if (res.ok) {
      setOpportunity((prev) => (prev ? { ...prev, status: newStatus } : prev));
      setNotice(`Status updated to ${newStatus}.`);
    }
  }

  async function handleEnrich() {
    setEnriching(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch(
        `/api/businesses/${businessId}/opportunities/${opportunityId}/enrich`,
        { method: "POST" }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Enrichment failed");
      setNotice(
        `Lead intelligence enriched (${data.intelligence?.modelUsed || "complete"}).`
      );
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enrichment failed");
    } finally {
      setEnriching(false);
    }
  }

  async function handleFindContacts() {
    setFindingContacts(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch(
        `/api/businesses/${businessId}/opportunities/${opportunityId}/find-contacts`,
        { method: "POST" }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Contact search failed");
      const count = Array.isArray(data.contactsFound)
        ? data.contactsFound.length
        : 0;
      setNotice(
        count > 0
          ? `Found ${count} published business contact${count === 1 ? "" : "s"} for ${data.searchedCompany} via Firecrawl.`
          : `No public contact emails found automatically for ${data.searchedCompany}. You can add one manually below.`
      );
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Contact discovery failed");
    } finally {
      setFindingContacts(false);
    }
  }

  async function handleAddContact(event: FormEvent) {
    event.preventDefault();
    setSavingContact(true);
    setError("");
    try {
      const res = await fetch(
        `/api/businesses/${businessId}/opportunities/${opportunityId}/contacts`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(contactForm),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save contact");
      setShowContactForm(false);
      setNotice("Stakeholder organization & contact linked.");
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save contact");
    } finally {
      setSavingContact(false);
    }
  }

  async function handleGenerateEmail() {
    setGeneratingEmail(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch(
        `/api/businesses/${businessId}/opportunities/${opportunityId}/emails`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            tone,
            customNotes,
            toEmail: opportunity?.contactEmail || undefined,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Email generation failed");
      setNotice(
        `Personalized email draft generated (${data.modelUsed}). Review and edit before sending.`
      );
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Email generation failed");
    } finally {
      setGeneratingEmail(false);
    }
  }

  async function handleSaveDraft() {
    if (!activeDraft) return;
    setSavingDraft(true);
    setError("");
    try {
      const res = await fetch(
        `/api/businesses/${businessId}/emails/${activeDraft.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            toEmail: activeDraft.toEmail,
            subject: activeDraft.subject,
            body: activeDraft.body,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save draft");
      setNotice("Draft saved.");
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save draft");
    } finally {
      setSavingDraft(false);
    }
  }

  async function handleApproveAndSend() {
    if (!activeDraft) return;
    const confirmed = window.confirm(
      `Approve and send this outreach email to ${activeDraft.toEmail}?\n\nSubject: ${activeDraft.subject}`
    );
    if (!confirmed) return;

    setSendingEmail(true);
    setError("");
    setNotice("");
    try {
      // Save any last edits first
      await fetch(`/api/businesses/${businessId}/emails/${activeDraft.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          toEmail: activeDraft.toEmail,
          subject: activeDraft.subject,
          body: activeDraft.body,
        }),
      });

      const res = await fetch(
        `/api/businesses/${businessId}/emails/${activeDraft.id}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ confirmed: true }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Sending failed");
      setNotice("Email approved and sent! Opportunity moved to CONTACTED.");
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send email");
    } finally {
      setSendingEmail(false);
    }
  }

  async function handleDeleteOpportunity() {
    if (!window.confirm("Remove this opportunity from your pipeline?")) return;
    const res = await fetch(
      `/api/businesses/${businessId}/opportunities/${opportunityId}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      router.push(`/businesses/${businessId}/opportunities`);
      router.refresh();
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#080d18] text-slate-100">
        <BusinessHeader businessId={businessId} title="Loading Opportunity..." />
        <p className="py-16 text-center text-sm text-slate-400">
          Loading lead intelligence &amp; outreach workspace...
        </p>
      </div>
    );
  }

  if (!opportunity) {
    return (
      <div className="min-h-screen bg-[#080d18] text-slate-100">
        <BusinessHeader businessId={businessId} title="Opportunity Not Found" />
        <main className="mx-auto max-w-4xl px-5 py-10">
          <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6 text-sm text-red-300">
            {error || "Could not load this opportunity."}
          </div>
          <Link
            href={`/businesses/${businessId}/opportunities`}
            className="mt-4 inline-block text-sm font-semibold text-blue-400 hover:text-blue-300 hover:underline"
          >
            ← Back to Opportunities
          </Link>
        </main>
      </div>
    );
  }

  const match = parseMatch(opportunity.qualificationReason);
  const intel = opportunity.extractedMetadata;

  return (
    <div className="min-h-screen bg-[#080d18] text-slate-100">
      <BusinessHeader
        businessId={businessId}
        title={opportunity.projectName}
        subtitle={[
          opportunity.projectLocation,
          opportunity.projectType,
          opportunity.projectStage,
        ]
          .filter(Boolean)
          .join(" · ")}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Pipeline status"
              value={opportunity.status}
              onChange={(e) => handleStatusChange(e.target.value)}
              className="input-dark rounded-xl px-3.5 py-2 text-xs font-semibold"
            >
              {STATUSES.map((s) => (
                <option key={s} value={s} className="bg-slate-900 text-slate-100">
                  {s}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleEnrich}
              disabled={enriching}
              className="rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-blue-600/25 transition hover:from-blue-500 hover:to-indigo-500 disabled:opacity-50"
            >
              {enriching ? "Enriching..." : "Run AI Lead Intelligence"}
            </button>
            <button
              type="button"
              onClick={handleDeleteOpportunity}
              className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-medium text-red-300 transition hover:bg-red-500/20"
            >
              Delete
            </button>
          </div>
        }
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
          <div
            role="alert"
            className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm font-medium text-red-300"
          >
            {error}
          </div>
        )}

        {/* TOP METRICS */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="card-elevated relative overflow-hidden rounded-2xl p-5">
            <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-blue-500 to-indigo-500" />
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Match Score
            </p>
            <p className="mt-2 text-3xl font-extrabold text-blue-400">
              {opportunity.relevanceScore != null
                ? `${opportunity.relevanceScore}%`
                : "—"}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              {match?.algorithm || "Not scored yet"}
            </p>
          </div>

          <div className="card-elevated relative overflow-hidden rounded-2xl p-5">
            <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-400 to-teal-500" />
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Estimated Budget
            </p>
            <p className="mt-2 text-xl font-bold text-white">
              {opportunity.estimatedBudget || "Not extracted"}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Run AI Enrichment to estimate
            </p>
          </div>

          <div className="card-elevated relative overflow-hidden rounded-2xl p-5">
            <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-amber-400 to-orange-500" />
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Project Timeline
            </p>
            <p className="mt-2 text-xl font-bold text-white">
              {opportunity.timeline || "Not extracted"}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Stage: {opportunity.projectStage || "Unknown"}
            </p>
          </div>

          <div className="card-elevated relative overflow-hidden rounded-2xl p-5">
            <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-cyan-400 to-blue-500" />
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Extraction Confidence
            </p>
            <p className="mt-2 text-3xl font-extrabold text-emerald-400">
              {opportunity.confidenceScore != null
                ? `${opportunity.confidenceScore}%`
                : "—"}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              {sources.length} verified source{sources.length === 1 ? "" : "s"}
            </p>
          </div>
        </section>

        {/* PROJECT BRIEF + MATCHING BREAKDOWN */}
        <section className="grid gap-6 lg:grid-cols-2">
          <div className="card-elevated rounded-2xl p-6">
            <h2 className="text-base font-bold text-white">
              Project Intelligence Brief
            </h2>

            {intel?.qualificationSummary && (
              <p className="mt-3 rounded-xl border border-blue-500/25 bg-blue-500/10 p-3.5 text-sm text-blue-100">
                {intel.qualificationSummary}
              </p>
            )}

            <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-slate-300">
              {opportunity.projectDescription || "No project description recorded."}
            </p>

            {intel?.procurementWindow && (
              <div className="mt-4 rounded-xl border border-amber-500/25 bg-amber-500/10 p-3.5">
                <p className="text-xs font-bold uppercase text-amber-300">
                  Procurement Window
                </p>
                <p className="mt-1 text-sm text-amber-100">
                  {intel.procurementWindow}
                </p>
              </div>
            )}

            {intel?.recommendedAngle && (
              <div className="mt-3 rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3.5">
                <p className="text-xs font-bold uppercase text-emerald-300">
                  Recommended B2B Sales Angle
                </p>
                <p className="mt-1 text-sm text-emerald-100">
                  {intel.recommendedAngle}
                </p>
              </div>
            )}

            {intel?.materialsNeeded && intel.materialsNeeded.length > 0 && (
              <div className="mt-4">
                <p className="text-xs font-bold uppercase text-slate-400">
                  Likely Required Materials
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {intel.materialsNeeded.map((mat) => (
                    <span
                      key={mat}
                      className="rounded-lg border border-slate-700/80 bg-slate-800/80 px-2.5 py-1 text-xs font-medium text-slate-200"
                    >
                      {mat}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* MATCHING & CUSTOMER SEGMENT ATTRIBUTION */}
          <div className="card-elevated rounded-2xl p-6">
            <h2 className="text-base font-bold text-white">
              Product &amp; Customer Segment Match Breakdown
            </h2>

            {match ? (
              <div className="mt-4 space-y-4">
                {match.matchedCustomerSegments.length > 0 && (
                  <div>
                    <p className="text-xs font-bold uppercase text-violet-400">
                      Matched Customer Segments
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {match.matchedCustomerSegments.map((seg) => (
                        <span
                          key={seg}
                          className="rounded-lg border border-violet-500/30 bg-violet-500/15 px-2.5 py-1 text-xs font-semibold text-violet-300"
                        >
                          {seg}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {match.matchedProducts.length > 0 && (
                  <div>
                    <p className="text-xs font-bold uppercase text-slate-400">
                      Matched Products
                    </p>
                    <div className="mt-2 space-y-2">
                      {match.matchedProducts.map((mp) => (
                        <div
                          key={mp.productName}
                          className="rounded-xl border border-slate-800 bg-slate-900/70 p-3"
                        >
                          <p className="text-sm font-semibold text-white">
                            {mp.productName}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-400">
                            {mp.matchedVia.join(" · ")}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <p className="text-xs font-bold uppercase text-emerald-400">
                    Reasons
                  </p>
                  <ul className="mt-2 space-y-1.5">
                    {match.reasons.length > 0 ? (
                      match.reasons.map((r, idx) => (
                        <li key={idx} className="text-sm text-emerald-300">
                          ✓ {r}
                        </li>
                      ))
                    ) : (
                      <li className="text-sm text-slate-500">
                        No positive match signals recorded yet.
                      </li>
                    )}
                  </ul>
                </div>

                {match.unknowns.length > 0 && (
                  <div>
                    <p className="text-xs font-bold uppercase text-amber-400">
                      Missing Information
                    </p>
                    <ul className="mt-2 space-y-1">
                      {match.unknowns.map((u, idx) => (
                        <li key={idx} className="text-xs text-slate-400">
                          • {u}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              <p className="mt-4 text-sm text-slate-400">
                Not scored yet. Run matching from the Opportunities page to
                evaluate product fit.
              </p>
            )}
          </div>
        </section>

        {/* STAKEHOLDERS & CONTACTS + SOURCES */}
        <section className="grid gap-6 lg:grid-cols-2">
          <div className="card-elevated rounded-2xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-white">
                Stakeholders &amp; Decision-Maker Contact
              </h2>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleFindContacts}
                  disabled={findingContacts}
                  className="rounded-xl border border-blue-500/30 bg-blue-500/15 px-3 py-1.5 text-xs font-semibold text-blue-300 transition hover:bg-blue-500/25 disabled:opacity-50"
                >
                  {findingContacts ? "Searching web..." : "Find Official Contacts"}
                </button>
                <button
                  type="button"
                  onClick={() => setShowContactForm((prev) => !prev)}
                  className="rounded-xl border border-slate-700/80 bg-slate-800/70 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-700/80"
                >
                  {showContactForm ? "Cancel" : "+ Add / Link Contact"}
                </button>
              </div>
            </div>

            {opportunity.organizationName || opportunity.contactName ? (
              <div className="mt-4 rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-sm">
                <p className="font-bold text-white">
                  {opportunity.organizationName || "Organization"}
                  {opportunity.organizationIndustry && (
                    <span className="ml-2 text-xs font-normal text-slate-400">
                      ({opportunity.organizationIndustry})
                    </span>
                  )}
                </p>
                {opportunity.contactName && (
                  <div className="mt-2 space-y-0.5 text-slate-300">
                    <p>
                      <strong className="text-white">{opportunity.contactName}</strong>
                      {opportunity.contactRole
                        ? ` — ${opportunity.contactRole}`
                        : ""}
                    </p>
                    {opportunity.contactEmail && (
                      <p>Email: {opportunity.contactEmail}</p>
                    )}
                    {opportunity.contactPhone && (
                      <p>Phone: {opportunity.contactPhone}</p>
                    )}
                    {opportunity.contactLinkedinUrl && (
                      <a
                        href={opportunity.contactLinkedinUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-block text-xs font-semibold text-blue-400 hover:text-blue-300 hover:underline"
                      >
                        LinkedIn Profile ↗
                      </a>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <p className="mt-3 text-sm text-slate-400">
                No primary decision-maker linked yet. Add a public business
                contact to personalize outreach.
              </p>
            )}

            {intel?.stakeholders && intel.stakeholders.length > 0 && (
              <div className="mt-4">
                <p className="text-xs font-bold uppercase text-slate-400">
                  Extracted Project Entities
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {intel.stakeholders.map((st, idx) => (
                    <span
                      key={idx}
                      className="rounded-lg border border-slate-700/80 bg-slate-800/80 px-2.5 py-1 text-xs text-slate-200"
                    >
                      <strong className="text-white">{st.name}</strong> · {st.role}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {showContactForm && (
              <form
                onSubmit={handleAddContact}
                className="mt-4 space-y-3 rounded-xl border border-blue-500/25 bg-blue-500/10 p-4"
              >
                <div className="grid gap-3 sm:grid-cols-2">
                  <input
                    required
                    placeholder="Organization / Developer *"
                    value={contactForm.organizationName}
                    onChange={(e) =>
                      setContactForm((f) => ({
                        ...f,
                        organizationName: e.target.value,
                      }))
                    }
                    className="input-dark rounded-lg px-3 py-2 text-xs"
                  />
                  <input
                    placeholder="Role type (Developer, EPC, Architect)"
                    value={contactForm.organizationIndustry}
                    onChange={(e) =>
                      setContactForm((f) => ({
                        ...f,
                        organizationIndustry: e.target.value,
                      }))
                    }
                    className="input-dark rounded-lg px-3 py-2 text-xs"
                  />
                  <input
                    required
                    placeholder="Contact full name *"
                    value={contactForm.fullName}
                    onChange={(e) =>
                      setContactForm((f) => ({
                        ...f,
                        fullName: e.target.value,
                      }))
                    }
                    className="input-dark rounded-lg px-3 py-2 text-xs"
                  />
                  <input
                    placeholder="Job title (e.g. Head of Procurement)"
                    value={contactForm.role}
                    onChange={(e) =>
                      setContactForm((f) => ({ ...f, role: e.target.value }))
                    }
                    className="input-dark rounded-lg px-3 py-2 text-xs"
                  />
                  <input
                    type="email"
                    placeholder="Business email"
                    value={contactForm.email}
                    onChange={(e) =>
                      setContactForm((f) => ({ ...f, email: e.target.value }))
                    }
                    className="input-dark rounded-lg px-3 py-2 text-xs"
                  />
                  <input
                    placeholder="Phone number"
                    value={contactForm.phone}
                    onChange={(e) =>
                      setContactForm((f) => ({ ...f, phone: e.target.value }))
                    }
                    className="input-dark rounded-lg px-3 py-2 text-xs"
                  />
                </div>
                <input
                  type="url"
                  placeholder="Public source URL (company page / LinkedIn)"
                  value={contactForm.sourceUrl}
                  onChange={(e) =>
                    setContactForm((f) => ({ ...f, sourceUrl: e.target.value }))
                  }
                  className="input-dark w-full rounded-lg px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  disabled={savingContact}
                  className="rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:from-blue-500 hover:to-indigo-500 disabled:opacity-50"
                >
                  {savingContact ? "Saving..." : "Save & Link Contact"}
                </button>
              </form>
            )}
          </div>

          {/* SOURCE TRACEABILITY */}
          <div className="card-elevated rounded-2xl p-6">
            <h2 className="text-base font-bold text-white">
              Source Traceability ({sources.length})
            </h2>
            {sources.length === 0 ? (
              <p className="mt-3 text-sm text-slate-400">
                No source records attached.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {sources.map((src) => (
                  <div
                    key={src.id}
                    className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-md border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-300">
                        {src.sourceType}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {new Date(src.retrievedAt).toLocaleDateString("en-IN")}
                      </span>
                    </div>
                    <a
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 block break-all text-sm font-semibold text-blue-400 hover:text-blue-300 hover:underline"
                    >
                      {src.title || src.url} ↗
                    </a>
                    {src.excerpt && (
                      <p className="mt-1.5 line-clamp-3 text-xs text-slate-400">
                        {src.excerpt}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* PHASE 4: AI OUTREACH EMAIL STUDIO */}
        <section className="card-elevated rounded-2xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
            <div>
              <h2 className="text-lg font-bold text-white">
                AI Outreach Email Studio
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Drafts are always saved for your review — BuildLead AI never
                sends emails without your explicit approval.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Email tone"
                value={tone}
                onChange={(e) =>
                  setTone(
                    e.target.value as "consultative" | "executive" | "direct"
                  )
                }
                className="input-dark rounded-xl px-3 py-2 text-xs font-medium"
              >
                <option value="consultative">Tone: Consultative</option>
                <option value="executive">Tone: Executive</option>
                <option value="direct">Tone: Direct</option>
              </select>
              <button
                type="button"
                onClick={handleGenerateEmail}
                disabled={generatingEmail}
                className="rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-violet-600/25 transition hover:from-violet-500 hover:to-fuchsia-500 disabled:opacity-50"
              >
                {generatingEmail
                  ? "Generating draft..."
                  : "Generate Personalized Email"}
              </button>
            </div>
          </div>

          <div className="mt-4">
            <input
              value={customNotes}
              onChange={(e) => setCustomNotes(e.target.value)}
              placeholder="Optional instructions for AI (e.g., mention ISO certification, offer free sample box, reference Q3 delivery)..."
              className="input-dark w-full rounded-xl px-4 py-2.5 text-sm"
            />
          </div>

          {activeDraft ? (
            <div className="mt-5 space-y-4 rounded-xl border border-slate-800 bg-slate-900/70 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="rounded-full border border-amber-500/30 bg-amber-500/15 px-3 py-1 text-xs font-bold text-amber-300">
                  DRAFT #{activeDraft.id} — Editable before sending
                </span>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(
                        `Subject: ${activeDraft.subject}\n\n${activeDraft.body}`
                      );
                      setNotice("Copied draft to clipboard.");
                    }}
                    className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-700"
                  >
                    Copy Text
                  </button>
                  <a
                    href={`mailto:${encodeURIComponent(
                      activeDraft.toEmail
                    )}?subject=${encodeURIComponent(
                      activeDraft.subject
                    )}&body=${encodeURIComponent(activeDraft.body)}`}
                    className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-700"
                  >
                    Open in Mail App ↗
                  </a>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="text-xs font-semibold text-slate-300">
                    Recipient Email
                  </span>
                  <input
                    type="email"
                    value={activeDraft.toEmail}
                    onChange={(e) =>
                      setActiveDraft((d) =>
                        d ? { ...d, toEmail: e.target.value } : d
                      )
                    }
                    className="input-dark mt-1 w-full rounded-xl px-3.5 py-2 text-sm"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-slate-300">
                    Subject Line
                  </span>
                  <input
                    value={activeDraft.subject}
                    onChange={(e) =>
                      setActiveDraft((d) =>
                        d ? { ...d, subject: e.target.value } : d
                      )
                    }
                    className="input-dark mt-1 w-full rounded-xl px-3.5 py-2 text-sm"
                  />
                </label>
              </div>

              <label className="block">
                <span className="text-xs font-semibold text-slate-300">
                  Email Body
                </span>
                <textarea
                  rows={9}
                  value={activeDraft.body}
                  onChange={(e) =>
                    setActiveDraft((d) =>
                      d ? { ...d, body: e.target.value } : d
                    )
                  }
                  className="input-dark mt-1 w-full rounded-xl p-3.5 font-sans text-sm leading-6"
                />
              </label>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleSaveDraft}
                  disabled={savingDraft}
                  className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-700 disabled:opacity-50"
                >
                  {savingDraft ? "Saving..." : "Save Draft"}
                </button>
                <button
                  type="button"
                  onClick={handleApproveAndSend}
                  disabled={sendingEmail}
                  className="rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-5 py-2.5 text-xs font-semibold text-white shadow-md shadow-emerald-600/25 transition hover:from-emerald-500 hover:to-teal-500 disabled:opacity-50"
                >
                  {sendingEmail ? "Sending..." : "Approve & Send Email"}
                </button>
              </div>
            </div>
          ) : (
            <p className="mt-5 text-sm text-slate-400">
              No active draft yet. Click{" "}
              <strong className="text-slate-200">
                Generate Personalized Email
              </strong>{" "}
              to draft outreach tailored to this project and your matched
              products.
            </p>
          )}

          {/* SENT & HISTORICAL EMAILS */}
          {emails.length > 0 && (
            <div className="mt-6 border-t border-slate-800 pt-5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Outreach History ({emails.length})
              </h3>
              <div className="mt-3 space-y-2">
                {emails.map((email) => (
                  <div
                    key={email.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/70 px-4 py-3 text-sm"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-white">
                        {email.subject}
                      </p>
                      <p className="text-xs text-slate-400">
                        To: {email.toEmail} ·{" "}
                        {new Date(email.createdAt).toLocaleString("en-IN")}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          email.status === "SENT"
                            ? "border border-emerald-500/30 bg-emerald-500/15 text-emerald-300"
                            : "border border-amber-500/30 bg-amber-500/15 text-amber-300"
                        }`}
                      >
                        {email.status}
                      </span>
                      {email.status === "DRAFT" && (
                        <button
                          type="button"
                          onClick={() => setActiveDraft(email)}
                          className="text-xs font-semibold text-blue-400 hover:text-blue-300 hover:underline"
                        >
                          Edit
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
