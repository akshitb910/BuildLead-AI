"use client";

import BusinessHeader from "@/components/layout/BusinessHeader";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState, type FormEvent } from "react";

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
  verifiedEmailsFound: string[];
  contacts: FoundContact[];
  sourcesScanned: number;
  deliveryConfigured: boolean;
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
  const [busyIdx, setBusyIdx] = useState<string | null>(null);
  const [outreachResults, setOutreachResults] = useState<
    Record<number, OutreachResult>
  >({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function handleSearch(event: FormEvent) {
    event.preventDefault();
    if (!brandName.trim() || searching) return;

    setSearching(true);
    setError("");
    setNotice("");
    setSearchResult(null);
    setOutreachResults({});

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
      typed.contacts.forEach((c, idx) => {
        initialEmails[idx] = c.email || typed.verifiedEmailsFound[0] || "";
      });
      setEmailOverrides(initialEmails);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Search failed");
    } finally {
      setSearching(false);
    }
  }

  async function handleOutreach(
    idx: number,
    contact: FoundContact,
    sendNow: boolean
  ) {
    const targetEmail = (emailOverrides[idx] ?? contact.email ?? "").trim();

    if (sendNow) {
      if (!targetEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
        setError(
          `Please enter a valid email ID for ${contact.fullName} before sending.`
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
    } catch (err) {
      setError(err instanceof Error ? err.message : "Outreach failed");
    } finally {
      setBusyIdx(null);
    }
  }

  return (
    <div className="min-h-screen bg-[#080d18] text-slate-100">
      <BusinessHeader
        businessId={businessId}
        title="Find Responsible Person & Send Direct Mail"
        subtitle="Enter any brand and department/responsibility. BuildLead AI searches LinkedIn, official company websites, and public web sources to find the right person, their email ID, phone, and LinkedIn — then writes and sends a customized email."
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
              Searches public LinkedIn profiles + official company contact/team
              pages + public web directories via Firecrawl v2 &amp; Gemini AI.
            </p>
            <button
              type="submit"
              disabled={searching}
              className="rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-600 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-blue-600/30 transition hover:brightness-110 disabled:opacity-50"
            >
              {searching
                ? "Searching LinkedIn & Official Web..."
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

        {/* RESULTS */}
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
                  <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 font-semibold text-emerald-300">
                    {searchResult.verifiedEmailsFound.length} verified public
                    email
                    {searchResult.verifiedEmailsFound.length === 1 ? "" : "s"}{" "}
                    found
                  </span>
                </div>
              </div>

              {searchResult.verifiedEmailsFound.length > 0 && (
                <div className="max-w-md">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Verified Emails Discovered on Web
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {searchResult.verifiedEmailsFound.map((em) => (
                      <span
                        key={em}
                        className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 font-mono text-[11px] text-cyan-200"
                      >
                        {em}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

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

                  return (
                    <article
                      key={`${contact.fullName}-${idx}`}
                      className="card-elevated rounded-2xl p-6"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-4">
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
                            disabled={busyIdx !== null}
                            onClick={() => handleOutreach(idx, contact, true)}
                            className="flex-1 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-3.5 py-2.5 text-xs font-bold text-white shadow-md shadow-emerald-600/25 transition hover:brightness-110 disabled:opacity-50"
                          >
                            {busyIdx === `${idx}-send`
                              ? "Writing & Sending..."
                              : "Write & Send Mail"}
                          </button>
                          <button
                            type="button"
                            disabled={busyIdx !== null}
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
      </main>
    </div>
  );
}
