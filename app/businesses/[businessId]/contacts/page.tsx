"use client";

import BusinessHeader from "@/components/layout/BusinessHeader";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";

type FoundContact = {
  organizationName: string;
  fullName: string;
  role: string;
  email: string | null;
  emailType?: "VERIFIED_DIRECT" | "VERIFIED_DEPARTMENT" | "NONE";
  phone: string | null;
  linkedinUrl: string | null;
  website: string | null;
  location?: string | null;
  responsibilitySummary?: string | null;
  confidenceScore?: number;
  sourceUrl: string;
};

type SearchResponse = {
  brandName: string;
  responsibility: string;
  officialWebsite: string | null;
  officialDomain?: string | null;
  verifiedEmailsFound: string[];
  contacts: FoundContact[];
  sourcesScanned: number;
  deliveryConfigured: boolean;
};

type DailyQuota = {
  used: number;
  limit: number;
  remaining: number;
  percentUsed: number;
  exceeded: boolean;
};

type PlanLimitsInfo = {
  tier: "FREE" | "PRO" | "ENTERPRISE";
  displayName: string;
  dailyEmailLimit: number;
  maxBusinesses: number;
  monthlyPriceUsd: number;
};

type SavedContactRow = {
  contactId: number;
  opportunityId: number;
  organizationName: string;
  fullName: string;
  role: string | null;
  email: string | null;
  phone: string | null;
  linkedinUrl: string | null;
  website: string | null;
  opportunityStatus: string;
  emailsSent: number;
  repliesCount: number;
  lastSentAt: string | null;
};

type OutreachResult = {
  opportunityId: number;
  email: {
    id: number;
    toEmail: string;
    subject: string;
    body: string;
    status: string;
  };
  modelUsed: string;
  sent: boolean;
  messageId: string | null;
  sendError: string | null;
  dailyQuota?: DailyQuota;
};

const RESPONSIBILITY_PRESETS = [
  "Procurement & Purchase",
  "Vendor Empanelment",
  "Projects & Construction",
  "Interior Design & Architecture",
  "Supply Chain & Sourcing",
  "Retail & Dealer Expansion",
  "IT & Digital Transformation",
  "Marketing & Brand Partnerships",
  "Operations & Facilities",
];

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export default function BrandPersonFinderPage() {
  const params = useParams<{ businessId: string }>();
  const businessId = String(params.businessId);

  const [brandName, setBrandName] = useState("");
  const [responsibility, setResponsibility] = useState(
    "Procurement & Purchase"
  );
  const [location, setLocation] = useState("India");

  const [searching, setSearching] = useState(false);
  const [searchResult, setSearchResult] = useState<SearchResponse | null>(null);
  const [emailOverrides, setEmailOverrides] = useState<Record<number, string>>(
    {}
  );
  const [noteOverrides, setNoteOverrides] = useState<Record<number, string>>(
    {}
  );
  const [selectedIndices, setSelectedIndices] = useState<number[]>([]);
  const [busyIdx, setBusyIdx] = useState<string | null>(null);
  const [batchBusy, setBatchBusy] = useState(false);
  const [outreachResults, setOutreachResults] = useState<
    Record<number, OutreachResult>
  >({});

  const [dailyQuota, setDailyQuota] = useState<DailyQuota | null>(null);
  const [planLimits, setPlanLimits] = useState<PlanLimitsInfo | null>(null);
  const [savedContacts, setSavedContacts] = useState<SavedContactRow[]>([]);
  const [loadingDirectory, setLoadingDirectory] = useState(true);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const fetchDirectory = useCallback(async () => {
    try {
      const res = await fetch(`/api/businesses/${businessId}/find-person`);
      if (!res.ok) return;
      const data = await res.json();
      if (data.dailyQuota) setDailyQuota(data.dailyQuota as DailyQuota);
      if (data.planLimits) setPlanLimits(data.planLimits as PlanLimitsInfo);
      if (Array.isArray(data.savedContacts)) {
        setSavedContacts(data.savedContacts as SavedContactRow[]);
      }
    } catch {
      // Non-fatal
    }
  }, [businessId]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch(`/api/businesses/${businessId}/find-person`);
        if (!res.ok || !active) return;
        const data = await res.json();
        if (!active) return;
        if (data.dailyQuota) setDailyQuota(data.dailyQuota as DailyQuota);
        if (data.planLimits) setPlanLimits(data.planLimits as PlanLimitsInfo);
        if (Array.isArray(data.savedContacts)) {
          setSavedContacts(data.savedContacts as SavedContactRow[]);
        }
      } catch {
        // Non-fatal
      } finally {
        if (active) setLoadingDirectory(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [businessId]);

  async function handleSearch(event: FormEvent) {
    event.preventDefault();
    if (!brandName.trim() || searching) return;

    setSearching(true);
    setError("");
    setNotice("");
    setSearchResult(null);
    setOutreachResults({});
    setSelectedIndices([]);

    try {
      const res = await fetch(`/api/businesses/${businessId}/find-person`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "search",
          brandName: brandName.trim(),
          responsibility: responsibility.trim() || "Procurement",
          location: location.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Search failed");
      }
      const typed = data as SearchResponse;
      setSearchResult(typed);
      const initialEmails: Record<number, string> = {};
      const autoSelect: number[] = [];
      typed.contacts.forEach((c, idx) => {
        const em = c.email || typed.verifiedEmailsFound[0] || "";
        initialEmails[idx] = em;
        if (isValidEmail(em)) {
          autoSelect.push(idx);
        }
      });
      setEmailOverrides(initialEmails);
      setSelectedIndices(autoSelect);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Search failed");
    } finally {
      setSearching(false);
    }
  }

  function toggleSelect(idx: number) {
    setSelectedIndices((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  }

  async function handleOutreach(
    idx: number,
    contact: FoundContact,
    sendNow: boolean
  ) {
    const targetEmail = (emailOverrides[idx] ?? contact.email ?? "").trim();

    if (sendNow) {
      if (!isValidEmail(targetEmail)) {
        setError(
          `Please enter a valid email ID for ${contact.fullName} before sending.`
        );
        return;
      }
      if (dailyQuota && dailyQuota.exceeded) {
        setError(
          `Daily email limit reached (${dailyQuota.used}/${dailyQuota.limit} emails today). Upgrade your plan for 50 or 100 emails/day.`
        );
        return;
      }
      const ok = window.confirm(
        `Write a customized AI email to ${contact.fullName} (${contact.role}) at ${contact.organizationName} and SEND it immediately to ${targetEmail}?\n\nThey will also enter your 30-day daily follow-up sequence until they reply.`
      );
      if (!ok) return;
    }

    setBusyIdx(`${idx}-${sendNow ? "send" : "draft"}`);
    setError("");
    setNotice("");

    try {
      const res = await fetch(`/api/businesses/${businessId}/find-person`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "outreach",
          brandName: searchResult?.brandName || brandName.trim(),
          responsibility: searchResult?.responsibility || responsibility.trim(),
          location: location.trim(),
          sendNow,
          confirmed: sendNow,
          customNotes: noteOverrides[idx] || "",
          contact: {
            ...contact,
            email: targetEmail || null,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Outreach action failed");
      }

      const typed = data as OutreachResult;
      setOutreachResults((prev) => ({ ...prev, [idx]: typed }));
      if (typed.dailyQuota) {
        setDailyQuota(typed.dailyQuota);
      }

      if (typed.sent) {
        setNotice(
          `Email SENT live to ${typed.email.toEmail} (${contact.fullName})! Track it and its 30-day follow-ups in Outbox & Replies.`
        );
      } else if (typed.sendError) {
        setError(
          `Email drafted safely, but live send reported: ${typed.sendError}`
        );
      } else {
        setNotice(
          `Custom AI email drafted for ${contact.fullName} (${typed.email.toEmail}). Review or send anytime in Outbox & Replies.`
        );
      }

      await fetchDirectory();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Outreach failed");
    } finally {
      setBusyIdx(null);
    }
  }

  async function handleBatchSend() {
    if (!searchResult || batchBusy || selectedIndices.length === 0) return;

    const validTargets = selectedIndices
      .map((idx) => ({
        idx,
        contact: searchResult.contacts[idx],
        email: (
          emailOverrides[idx] ??
          searchResult.contacts[idx]?.email ??
          ""
        ).trim(),
      }))
      .filter((t) => t.contact && isValidEmail(t.email));

    if (validTargets.length === 0) {
      setError(
        "None of the selected decision-makers have a valid email ID filled in."
      );
      return;
    }

    const remainingToday = dailyQuota ? dailyQuota.remaining : 20;
    if (remainingToday <= 0) {
      setError(
        `You have reached today's ${dailyQuota?.limit ?? 20} emails/day cap. Upgrade to Growth Pro (50/day) or Scale Enterprise (100/day).`
      );
      return;
    }

    const targetsToSend = validTargets.slice(0, remainingToday);
    const ok = window.confirm(
      `Write personalized AI emails and SEND LIVE to ${targetsToSend.length} selected decision-maker${targetsToSend.length === 1 ? "" : "s"} at ${searchResult.brandName}?\n\nRecipients:\n${targetsToSend.map((t) => `• ${t.contact.fullName} <${t.email}>`).join("\n")}\n\nEach recipient will enter your 30-day daily follow-up sequence until they reply.`
    );
    if (!ok) return;

    setBatchBusy(true);
    setError("");
    setNotice("");

    let sentCount = 0;
    let draftCount = 0;
    let firstError = "";

    for (const target of targetsToSend) {
      try {
        const res = await fetch(`/api/businesses/${businessId}/find-person`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "outreach",
            brandName: searchResult.brandName,
            responsibility: searchResult.responsibility,
            location: location.trim(),
            sendNow: true,
            confirmed: true,
            customNotes: noteOverrides[target.idx] || "",
            contact: {
              ...target.contact,
              email: target.email,
            },
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          if (!firstError) firstError = data.error || "Send failed";
          continue;
        }
        const typed = data as OutreachResult;
        setOutreachResults((prev) => ({ ...prev, [target.idx]: typed }));
        if (typed.dailyQuota) setDailyQuota(typed.dailyQuota);
        if (typed.sent) {
          sentCount += 1;
        } else {
          draftCount += 1;
          if (typed.sendError && !firstError) firstError = typed.sendError;
        }
      } catch (err) {
        if (!firstError) {
          firstError = err instanceof Error ? err.message : "Batch send error";
        }
      }
    }

    await fetchDirectory();
    setBatchBusy(false);

    if (sentCount > 0) {
      setNotice(
        `Batch complete: ${sentCount} personalized email${sentCount === 1 ? "" : "s"} SENT LIVE${draftCount > 0 ? ` (${draftCount} saved as draft)` : ""}! Track replies & 30-day follow-ups in Outbox.`
      );
    }
    if (firstError) {
      setError(firstError);
    }
  }

  return (
    <div className="min-h-screen bg-[#080d18] text-slate-100">
      <BusinessHeader
        businessId={businessId}
        title="Find Responsible Person & Send Direct Mail"
        subtitle="Enter any brand and department. BuildLead AI runs a 3-pass intelligence search across LinkedIn profiles, official company pages, and direct public email sources — then writes and sends tailored emails with 30-day follow-ups."
        action={
          <Link
            href={`/businesses/${businessId}/emails`}
            className="rounded-xl border border-cyan-500/35 bg-cyan-500/15 px-4 py-2.5 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/25"
          >
            View Outbox &amp; Sent Emails →
          </Link>
        }
      />

      <main className="mx-auto max-w-7xl space-y-6 px-5 py-8 sm:px-8">
        {/* LIVE DAILY EMAIL QUOTA & PLAN BAR */}
        {dailyQuota && planLimits && (
          <div className="card-elevated flex flex-wrap items-center justify-between gap-4 rounded-2xl border-blue-500/25 px-5 py-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-blue-500/35 bg-blue-500/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-blue-300">
                  {planLimits.displayName} Plan
                </span>
                <span className="text-xs font-semibold text-slate-200">
                  Today&apos;s Email Quota:{" "}
                  <span
                    className={
                      dailyQuota.exceeded ? "text-red-400" : "text-emerald-300"
                    }
                  >
                    {dailyQuota.used} / {dailyQuota.limit} emails sent
                  </span>
                </span>
                <span className="text-xs text-slate-400">
                  ({dailyQuota.remaining} remaining today · up to{" "}
                  {planLimits.maxBusinesses} business
                  {planLimits.maxBusinesses === 1 ? "" : "es"})
                </span>
              </div>
              <div className="mt-2 h-2 w-full max-w-md overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full rounded-full transition-all ${
                    dailyQuota.exceeded
                      ? "bg-red-500"
                      : dailyQuota.percentUsed >= 80
                        ? "bg-amber-400"
                        : "bg-gradient-to-r from-blue-500 to-cyan-400"
                  }`}
                  style={{ width: `${dailyQuota.percentUsed}%` }}
                />
              </div>
            </div>

            <Link
              href={`/businesses/${businessId}/billing`}
              className="rounded-xl border border-indigo-500/40 bg-indigo-500/15 px-4 py-2 text-xs font-bold text-indigo-200 transition hover:bg-indigo-500/25"
            >
              {planLimits.tier === "ENTERPRISE"
                ? "Scale Plan Active (100/day · 4 Biz)"
                : "Upgrade Plan (50 or 100/day) →"}
            </Link>
          </div>
        )}

        {/* SEARCH FORM */}
        <form
          onSubmit={handleSearch}
          className="card-elevated rounded-2xl p-6 sm:p-7"
        >
          <div className="grid gap-4 md:grid-cols-12">
            <div className="md:col-span-4">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                Brand / Company Name *
              </label>
              <input
                required
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
                placeholder="e.g., Taj Hotels, Prestige Group, DLF, Apollo Hospitals"
                className="input-dark mt-2 w-full rounded-xl px-4 py-3 text-sm"
              />
            </div>

            <div className="md:col-span-5">
              <label className="block text-xs font-bold uppercase tracking-wider text-cyan-300">
                Responsible For (Department / Role / Function) *
              </label>
              <input
                required
                value={responsibility}
                onChange={(e) => setResponsibility(e.target.value)}
                placeholder="e.g., Procurement, Tile Sourcing, Interior Design, Vendor Empanelment"
                className="input-dark mt-2 w-full rounded-xl px-4 py-3 text-sm"
              />
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                City / Country (Optional)
              </label>
              <input
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g., Mumbai, Bengaluru, India"
                className="input-dark mt-2 w-full rounded-xl px-4 py-3 text-sm"
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Quick responsibilities:
            </span>
            {RESPONSIBILITY_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setResponsibility(preset)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                  responsibility.toLowerCase() === preset.toLowerCase()
                    ? "border-cyan-400 bg-cyan-500/20 text-cyan-200"
                    : "border-slate-700/80 bg-slate-900/70 text-slate-400 hover:text-slate-200"
                }`}
              >
                {preset}
              </button>
            ))}
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-5">
            <p className="text-xs text-slate-400">
              3-pass live lookup: LinkedIn decision-makers (with smart role
              synonyms) + official website contact scraping + direct named-person
              email discovery via Firecrawl v2 &amp; Gemini AI.
            </p>
            <button
              type="submit"
              disabled={searching}
              className="rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-600 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-blue-600/30 transition hover:brightness-110 disabled:opacity-50"
            >
              {searching
                ? "Running 3-Pass LinkedIn & Web Search..."
                : "Find Responsible Person & Email →"}
            </button>
          </div>
        </form>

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

        {/* LIVE SEARCH RESULTS */}
        {searchResult && (
          <section className="space-y-5">
            <div className="card-elevated flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-blue-400">
                  Intelligence Report · {searchResult.sourcesScanned} public
                  sources scanned
                </p>
                <h2 className="mt-1 text-xl font-extrabold text-white">
                  {searchResult.brandName} — {searchResult.responsibility}
                </h2>
                <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-300">
                  {searchResult.officialWebsite && (
                    <a
                      href={searchResult.officialWebsite}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-blue-400 hover:underline"
                    >
                      Website: {searchResult.officialWebsite} ↗
                    </a>
                  )}
                  {searchResult.officialDomain && (
                    <span className="rounded-full border border-slate-700 bg-slate-800 px-2.5 py-0.5 font-mono text-[11px] text-slate-300">
                      @{searchResult.officialDomain}
                    </span>
                  )}
                  <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 font-semibold text-emerald-300">
                    {searchResult.verifiedEmailsFound.length} verified public
                    email
                    {searchResult.verifiedEmailsFound.length === 1 ? "" : "s"}{" "}
                    found
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {searchResult.contacts.length > 0 && (
                  <button
                    type="button"
                    disabled={batchBusy || selectedIndices.length === 0}
                    onClick={handleBatchSend}
                    className="rounded-xl bg-gradient-to-r from-emerald-600 to-cyan-600 px-5 py-2.5 text-xs font-bold text-white shadow-lg shadow-emerald-600/25 transition hover:brightness-110 disabled:opacity-45"
                  >
                    {batchBusy
                      ? "Sending Batch Emails..."
                      : `Write & Send to Selected (${selectedIndices.length}) →`}
                  </button>
                )}
              </div>
            </div>

            {searchResult.verifiedEmailsFound.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-3">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Verified Emails Found on Web:
                </span>
                {searchResult.verifiedEmailsFound.map((em) => (
                  <span
                    key={em}
                    className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 font-mono text-[11px] text-cyan-200"
                  >
                    {em}
                  </span>
                ))}
              </div>
            )}

            {searchResult.contacts.length === 0 ? (
              <div className="card-elevated rounded-2xl border-dashed border-slate-700 p-10 text-center">
                <h3 className="text-lg font-bold text-white">
                  No public decision-makers matched that exact query
                </h3>
                <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
                  Try a slightly broader responsibility like{" "}
                  <strong className="text-slate-200">Procurement</strong>,{" "}
                  <strong className="text-slate-200">Projects</strong>, or{" "}
                  <strong className="text-slate-200">Sales</strong>, or use the
                  brand&apos;s official corporate name.
                </p>
              </div>
            ) : (
              <div className="grid gap-5">
                {searchResult.contacts.map((contact, idx) => {
                  const currentEmail = emailOverrides[idx] ?? "";
                  const sentResult = outreachResults[idx];
                  const isChecked = selectedIndices.includes(idx);

                  return (
                    <article
                      key={`${contact.fullName}-${idx}`}
                      className={`card-elevated rounded-2xl p-6 transition ${
                        isChecked ? "border-cyan-500/45" : ""
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="flex min-w-0 flex-1 items-start gap-3">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleSelect(idx)}
                            aria-label={`Select ${contact.fullName} for batch outreach`}
                            className="mt-1.5 h-4 w-4 rounded border-slate-600 bg-slate-900 accent-cyan-500"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-lg font-extrabold text-white">
                                {contact.fullName}
                              </h3>
                              {contact.confidenceScore != null && (
                                <span className="rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                                  {contact.confidenceScore}% fit
                                </span>
                              )}
                              {contact.emailType === "VERIFIED_DIRECT" && (
                                <span className="rounded-full border border-cyan-500/30 bg-cyan-500/15 px-2.5 py-0.5 text-[10px] font-bold text-cyan-200">
                                  VERIFIED DIRECT EMAIL
                                </span>
                              )}
                              {contact.emailType === "VERIFIED_DEPARTMENT" && (
                                <span className="rounded-full border border-blue-500/30 bg-blue-500/15 px-2.5 py-0.5 text-[10px] font-bold text-blue-200">
                                  VERIFIED BRAND EMAIL
                                </span>
                              )}
                            </div>

                            <p className="mt-1 text-sm font-semibold text-blue-300">
                              {contact.role} · {contact.organizationName}
                            </p>

                            {contact.responsibilitySummary && (
                              <p className="mt-2 text-xs leading-5 text-slate-300">
                                {contact.responsibilitySummary}
                              </p>
                            )}

                            <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
                              {contact.linkedinUrl && (
                                <a
                                  href={contact.linkedinUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 rounded-lg border border-blue-500/40 bg-blue-500/15 px-3 py-1.5 font-semibold text-blue-200 hover:bg-blue-500/25"
                                >
                                  LinkedIn Profile ↗
                                </a>
                              )}
                              {contact.phone && (
                                <span className="rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1.5 font-medium text-slate-200">
                                  Phone: {contact.phone}
                                </span>
                              )}
                              {contact.website && (
                                <a
                                  href={contact.website}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1.5 font-medium text-slate-300 hover:text-white"
                                >
                                  Company Website ↗
                                </a>
                              )}
                              {contact.sourceUrl && (
                                <a
                                  href={contact.sourceUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-slate-400 hover:text-blue-300 hover:underline"
                                >
                                  Verify Source ↗
                                </a>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* EMAIL ID & DIRECT SEND BAR */}
                      <div className="mt-5 grid gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-4 md:grid-cols-12">
                        <div className="md:col-span-5">
                          <label className="block text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                            Recipient Email ID
                          </label>
                          <input
                            type="email"
                            value={currentEmail}
                            onChange={(e) =>
                              setEmailOverrides((prev) => ({
                                ...prev,
                                [idx]: e.target.value,
                              }))
                            }
                            placeholder="Enter or pick verified email below"
                            className="input-dark mt-1.5 w-full rounded-xl px-3.5 py-2 text-xs"
                          />
                          {searchResult.verifiedEmailsFound.length > 1 && (
                            <div className="mt-1.5 flex flex-wrap gap-1">
                              {searchResult.verifiedEmailsFound
                                .slice(0, 4)
                                .map((em) => (
                                  <button
                                    key={em}
                                    type="button"
                                    onClick={() =>
                                      setEmailOverrides((prev) => ({
                                        ...prev,
                                        [idx]: em,
                                      }))
                                    }
                                    className="rounded bg-slate-800 px-2 py-0.5 text-[10px] text-cyan-300 hover:bg-slate-700"
                                  >
                                    {em}
                                  </button>
                                ))}
                            </div>
                          )}
                        </div>

                        <div className="md:col-span-4">
                          <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                            Optional Custom Pitch Note
                          </label>
                          <input
                            value={noteOverrides[idx] ?? ""}
                            onChange={(e) =>
                              setNoteOverrides((prev) => ({
                                ...prev,
                                [idx]: e.target.value,
                              }))
                            }
                            placeholder="e.g., Offer showroom sample kit or special dealer margin"
                            className="input-dark mt-1.5 w-full rounded-xl px-3.5 py-2 text-xs"
                          />
                        </div>

                        <div className="flex flex-wrap items-end gap-2 md:col-span-3">
                          <button
                            type="button"
                            disabled={busyIdx !== null || batchBusy}
                            onClick={() => handleOutreach(idx, contact, true)}
                            className="flex-1 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-3.5 py-2.5 text-xs font-bold text-white shadow-md shadow-emerald-600/25 transition hover:brightness-110 disabled:opacity-50"
                          >
                            {busyIdx === `${idx}-send`
                              ? "Writing & Sending..."
                              : "Write & Send Mail"}
                          </button>
                          <button
                            type="button"
                            disabled={busyIdx !== null || batchBusy}
                            onClick={() => handleOutreach(idx, contact, false)}
                            className="rounded-xl border border-slate-700 bg-slate-800 px-3 py-2.5 text-xs font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-50"
                          >
                            {busyIdx === `${idx}-draft` ? "..." : "Draft"}
                          </button>
                        </div>
                      </div>

                      {/* COMPLETE SENT / DRAFTED EMAIL PREVIEW */}
                      {sentResult && (
                        <div className="mt-4 rounded-xl border border-emerald-500/30 bg-[#070c17] p-4">
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
                            <div className="flex items-center gap-2">
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                                  sentResult.sent
                                    ? "bg-emerald-500/20 text-emerald-300"
                                    : "bg-amber-500/20 text-amber-300"
                                }`}
                              >
                                {sentResult.sent
                                  ? "SENT LIVE · 30-DAY FOLLOW-UP ACTIVE"
                                  : "SAVED AS DRAFT"}
                              </span>
                              <span className="text-xs font-semibold text-white">
                                To: {sentResult.email.toEmail}
                              </span>
                            </div>
                            <Link
                              href={`/businesses/${businessId}/emails`}
                              className="text-xs font-semibold text-cyan-300 hover:underline"
                            >
                              Open in Outbox Analytics →
                            </Link>
                          </div>
                          <p className="mt-2.5 text-xs font-bold text-blue-300">
                            Subject: {sentResult.email.subject}
                          </p>
                          <pre className="mt-2 whitespace-pre-wrap font-sans text-xs leading-5 text-slate-200">
                            {sentResult.email.body}
                          </pre>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* SAVED DECISION-MAKERS DIRECTORY */}
        <section className="card-elevated rounded-2xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div>
              <h2 className="text-lg font-extrabold text-white">
                Saved Decision-Makers Directory ({savedContacts.length})
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Every responsible person discovered across brands &amp; projects
                for this business, with LinkedIn, verified emails, and outreach
                status.
              </p>
            </div>
            <Link
              href={`/businesses/${businessId}/emails`}
              className="text-xs font-semibold text-blue-400 hover:text-blue-300"
            >
              Open Full Outbox &amp; Replies →
            </Link>
          </div>

          {loadingDirectory ? (
            <div className="py-8 text-center text-xs text-slate-400">
              Loading saved decision-makers...
            </div>
          ) : savedContacts.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              No saved decision-makers yet. Search any brand above and draft or
              send an email to build your contact directory.
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="pb-3 pr-4">Person &amp; Role</th>
                    <th className="pb-3 pr-4">Brand / Company</th>
                    <th className="pb-3 pr-4">Email &amp; Phone</th>
                    <th className="pb-3 pr-4">Links</th>
                    <th className="pb-3 pr-4">Outreach Status</th>
                    <th className="pb-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {savedContacts.map((row) => (
                    <tr
                      key={`${row.contactId}-${row.opportunityId}`}
                      className="hover:bg-slate-900/50"
                    >
                      <td className="py-3 pr-4">
                        <p className="font-bold text-white">{row.fullName}</p>
                        <p className="text-[11px] text-blue-300">
                          {row.role || "Decision Maker"}
                        </p>
                      </td>
                      <td className="py-3 pr-4 font-medium text-slate-200">
                        {row.organizationName}
                      </td>
                      <td className="py-3 pr-4">
                        {row.email ? (
                          <p className="font-mono text-[11px] text-cyan-300">
                            {row.email}
                          </p>
                        ) : (
                          <p className="text-[11px] text-slate-500">No email</p>
                        )}
                        {row.phone && (
                          <p className="mt-0.5 text-[11px] text-slate-400">
                            {row.phone}
                          </p>
                        )}
                      </td>
                      <td className="py-3 pr-4">
                        <div className="flex flex-wrap gap-2">
                          {row.linkedinUrl && (
                            <a
                              href={row.linkedinUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="rounded border border-blue-500/35 bg-blue-500/10 px-2 py-0.5 text-[10px] font-semibold text-blue-300 hover:bg-blue-500/20"
                            >
                              LinkedIn ↗
                            </a>
                          )}
                          {row.website && (
                            <a
                              href={row.website}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="rounded border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] text-slate-300 hover:text-white"
                            >
                              Web ↗
                            </a>
                          )}
                        </div>
                      </td>
                      <td className="py-3 pr-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                              row.repliesCount > 0
                                ? "bg-emerald-500/20 text-emerald-300"
                                : row.emailsSent > 0
                                  ? "bg-blue-500/20 text-blue-300"
                                  : "bg-slate-800 text-slate-300"
                            }`}
                          >
                            {row.repliesCount > 0
                              ? `REPLIED (${row.repliesCount})`
                              : row.emailsSent > 0
                                ? `${row.emailsSent} SENT`
                                : row.opportunityStatus}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 text-right">
                        <Link
                          href={`/businesses/${businessId}/opportunities/${row.opportunityId}`}
                          className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
                        >
                          Open Lead →
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
