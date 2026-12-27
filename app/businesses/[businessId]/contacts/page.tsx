"use client";

import BusinessHeader from "@/components/layout/BusinessHeader";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";

type SuggestedTargetBrand = {
  brandName: string;
  responsibility: string;
  location: string;
  reason: string;
  sourceUrl: string;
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
  whatsappUrl?: string | null;
  linkedinUrl: string | null;
  website: string | null;
  opportunityStatus: string;
  emailsSent: number;
  repliesCount: number;
  lastSentAt: string | null;
};

export default function AutoSendPeoplePage() {
  const params = useParams<{ businessId: string }>();
  const businessId = String(params.businessId);

  const [brandName, setBrandName] = useState("");
  const [responsibility, setResponsibility] = useState("");

  const [runningAuto, setRunningAuto] = useState(false);
  const [sendingBrand, setSendingBrand] = useState<string | null>(null);
  const [sendingWhatsappId, setSendingWhatsappId] = useState<number | null>(
    null
  );
  const [discoveringBrands, setDiscoveringBrands] = useState(false);

  const [dailyQuota, setDailyQuota] = useState<DailyQuota | null>(null);
  const [planLimits, setPlanLimits] = useState<PlanLimitsInfo | null>(null);
  const [missingEmailLeadsCount, setMissingEmailLeadsCount] = useState(0);
  const [savedContacts, setSavedContacts] = useState<SavedContactRow[]>([]);
  const [suggestedBrands, setSuggestedBrands] = useState<
    SuggestedTargetBrand[]
  >([]);
  const [loadingDirectory, setLoadingDirectory] = useState(true);

  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const applyDirectoryPayload = useCallback(
    (data: {
      dailyQuota?: DailyQuota;
      planLimits?: PlanLimitsInfo;
      missingEmailLeadsCount?: number;
      savedContacts?: SavedContactRow[];
    }) => {
      if (data.dailyQuota) setDailyQuota(data.dailyQuota);
      if (data.planLimits) setPlanLimits(data.planLimits);
      if (typeof data.missingEmailLeadsCount === "number") {
        setMissingEmailLeadsCount(data.missingEmailLeadsCount);
      }
      if (Array.isArray(data.savedContacts)) {
        setSavedContacts(data.savedContacts);
      }
    },
    []
  );

  const fetchDirectory = useCallback(async () => {
    try {
      const res = await fetch(`/api/businesses/${businessId}/find-person`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json();
      applyDirectoryPayload(data);
    } catch {
      // Non-fatal
    } finally {
      setLoadingDirectory(false);
    }
  }, [applyDirectoryPayload, businessId]);

  useEffect(() => {
    let active = true;
    fetch(`/api/businesses/${businessId}/find-person`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) {
          applyDirectoryPayload(data);
        }
      })
      .catch(() => {
        // Non-fatal
      })
      .finally(() => {
        if (active) setLoadingDirectory(false);
      });
    return () => {
      active = false;
    };
  }, [applyDirectoryPayload, businessId]);

  async function handleRunFullAuto() {
    if (runningAuto) return;
    setRunningAuto(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/businesses/${businessId}/autopilot`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enableAutoSend: true, confirmed: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Automatic outreach failed");
      const sent = (data.emailsSent ?? 0) + (data.followUpsSent ?? 0);
      setNotice(
        `Automatic run finished: ${data.projectsDiscovered ?? 0} leads found, ${data.contactsFound ?? 0} verified emails discovered, and ${sent} email${sent === 1 ? "" : "s"} sent live!`
      );
      await fetchDirectory();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Automatic run failed");
    } finally {
      setRunningAuto(false);
    }
  }

  async function handleAutoSendBrand(
    targetBrand: string,
    targetRole?: string,
    targetLocation?: string
  ) {
    if (!targetBrand.trim() || sendingBrand) return;
    setSendingBrand(targetBrand);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/businesses/${businessId}/find-person`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "auto_find_and_send",
          brandName: targetBrand.trim(),
          responsibility: targetRole?.trim() || "Procurement & Purchase",
          location: targetLocation?.trim() || "India",
          confirmed: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not reach brand");
      if (data.dailyQuota) setDailyQuota(data.dailyQuota as DailyQuota);

      if (data.sent) {
        setNotice(
          `Email SENT live to ${data.contact?.fullName} (${data.contact?.role}) at ${targetBrand} <${data.email?.toEmail}>! 30-day daily follow-ups started.`
        );
        setBrandName("");
        setResponsibility("");
      } else {
        setNotice(
          `Saved ${data.contact?.fullName || targetBrand}. ${data.sendError || "Draft saved in Sent Emails."}`
        );
      }
      await fetchDirectory();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Auto-send failed");
    } finally {
      setSendingBrand(null);
    }
  }

  async function handleBrandFormSubmit(event: FormEvent) {
    event.preventDefault();
    await handleAutoSendBrand(brandName, responsibility);
  }

  async function handleDiscoverBrands() {
    if (discoveringBrands) return;
    setDiscoveringBrands(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/businesses/${businessId}/find-person`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "suggest_targets" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Discovery failed");
      const brands = Array.isArray(data.brands)
        ? (data.brands as SuggestedTargetBrand[])
        : [];
      setSuggestedBrands(brands);
      if (brands.length === 0) {
        setNotice("No new companies matched right now — try again in a moment.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Discovery failed");
    } finally {
      setDiscoveringBrands(false);
    }
  }

  return (
    <div className="min-h-screen text-slate-100">
      <BusinessHeader
        businessId={businessId}
        title="Automatic Outreach"
        subtitle="Zero manual searching or email entry — click once and AI finds the right decision-maker, verifies their email, writes a polished pitch, and sends it live."
        action={
          <Link
            href={`/businesses/${businessId}/emails`}
            className="rounded-xl border border-cyan-500/35 bg-cyan-500/15 px-4 py-2.5 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/25"
          >
            View Sent Emails →
          </Link>
        }
      />

      <main className="mx-auto max-w-6xl space-y-6 px-5 py-7 sm:px-8">
        {/* 1-CLICK ZERO-TOUCH HERO */}
        <section className="card-elevated relative overflow-hidden rounded-2xl border-emerald-500/30 p-6">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-400 via-cyan-400 to-blue-600" />
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              {dailyQuota && planLimits && (
                <p className="text-xs font-bold text-emerald-300">
                  {planLimits.displayName} Plan · Today: {dailyQuota.used}/
                  {dailyQuota.limit} emails sent
                </p>
              )}
              <h2 className="mt-1 text-xl font-extrabold text-white">
                Fully Automatic Lead &amp; Email Engine
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                No filters or checkboxes needed — AI finds matching companies,
                verifies responsible people&apos;s emails, and sends live right
                away.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleDiscoverBrands}
                disabled={discoveringBrands || runningAuto}
                className="rounded-xl border border-slate-700 bg-slate-800/90 px-4 py-3 text-xs font-bold text-slate-200 transition hover:bg-slate-700 disabled:opacity-50"
              >
                {discoveringBrands
                  ? "Finding Companies..."
                  : "Suggest Target Companies"}
              </button>
              <button
                type="button"
                onClick={handleRunFullAuto}
                disabled={runningAuto}
                className="rounded-xl bg-gradient-to-r from-emerald-500 via-blue-600 to-indigo-600 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-blue-600/25 transition hover:brightness-110 disabled:opacity-50"
              >
                {runningAuto
                  ? "Finding & Sending Emails..."
                  : `Auto-Find & Email Leads Now${missingEmailLeadsCount > 0 ? ` (${missingEmailLeadsCount})` : ""} →`}
              </button>
            </div>
          </div>

          {suggestedBrands.length > 0 && (
            <div className="mt-5 grid gap-3 border-t border-slate-800 pt-5 sm:grid-cols-2 lg:grid-cols-3">
              {suggestedBrands.map((item) => (
                <div
                  key={item.brandName}
                  className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900/70 p-4"
                >
                  <div>
                    <h3 className="text-sm font-bold text-white">
                      {item.brandName}
                    </h3>
                    <p className="mt-0.5 text-xs text-cyan-300">
                      {item.responsibility} · {item.location}
                    </p>
                    <p className="mt-1.5 text-[11px] text-slate-400">
                      {item.reason}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={Boolean(sendingBrand)}
                    onClick={() =>
                      handleAutoSendBrand(
                        item.brandName,
                        item.responsibility,
                        item.location
                      )
                    }
                    className="mt-3 w-full rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-emerald-500 disabled:opacity-50"
                  >
                    {sendingBrand === item.brandName
                      ? "Finding & Sending..."
                      : "Auto-Email This Brand →"}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* SIMPLE 1-LINE TARGET ANY SPECIFIC BRAND */}
        <form
          onSubmit={handleBrandFormSubmit}
          className="card-elevated rounded-2xl p-5"
        >
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Want to email a specific company right now?
          </p>
          <div className="mt-3 flex flex-col gap-3 sm:flex-row">
            <input
              required
              value={brandName}
              onChange={(e) => setBrandName(e.target.value)}
              placeholder="Enter company name (e.g., Taj Hotels, Prestige Group, DLF)"
              className="input-dark flex-1 rounded-xl px-4 py-3 text-sm"
            />
            <input
              value={responsibility}
              onChange={(e) => setResponsibility(e.target.value)}
              placeholder="Department (optional, default: Procurement)"
              className="input-dark sm:w-64 rounded-xl px-4 py-3 text-sm"
            />
            <button
              type="submit"
              disabled={Boolean(sendingBrand) || !brandName.trim()}
              className="shrink-0 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-6 py-3 text-sm font-bold text-white shadow-md transition hover:brightness-110 disabled:opacity-50"
            >
              {sendingBrand === brandName && brandName
                ? "Finding & Sending..."
                : "Auto-Find & Email →"}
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

        {/* SAVED PEOPLE & OUTREACH STATUS */}
        <section className="card-elevated rounded-2xl p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-bold text-white">
              People Reached ({savedContacts.length})
            </h2>
            <Link
              href={`/businesses/${businessId}/emails`}
              className="text-xs font-semibold text-cyan-300 hover:underline"
            >
              Read full email copies →
            </Link>
          </div>

          {loadingDirectory ? (
            <p className="py-8 text-center text-xs text-slate-400">
              Loading contacts...
            </p>
          ) : savedContacts.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">
              Click <strong>Auto-Find &amp; Email Leads Now</strong> above —
              discovered decision-makers and sent emails will appear here
              automatically.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 pr-4">Person</th>
                    <th className="py-2.5 pr-4">Company</th>
                    <th className="py-2.5 pr-4">Business Email (Public / MX)</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {savedContacts.map((row) => (
                    <tr key={`${row.contactId}-${row.opportunityId}`}>
                      <td className="py-3 pr-4">
                        <p className="font-semibold text-white">
                          {row.fullName}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {row.role || "Decision Maker"}
                        </p>
                      </td>
                      <td className="py-3 pr-4 font-medium text-slate-200">
                        {row.organizationName}
                      </td>
                      <td className="py-3 pr-4">
                        <p className="font-mono text-[11px] text-sky-300">
                          {row.email || "Constantly searching..."}
                        </p>
                        {row.phone && (
                          <p className="mt-0.5 font-mono text-[10px] text-emerald-300/90">
                            {row.phone}
                          </p>
                        )}
                      </td>
                      <td className="py-3 pr-4">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                            row.repliesCount > 0
                              ? "bg-emerald-500/20 text-emerald-300"
                              : row.emailsSent > 0
                                ? "bg-blue-500/20 text-blue-300"
                                : "bg-slate-800 text-slate-300"
                          }`}
                        >
                          {row.repliesCount > 0
                            ? `${row.repliesCount} Replied`
                            : row.emailsSent > 0
                              ? `${row.emailsSent} Sent`
                              : row.opportunityStatus}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          {(row.phone || row.whatsappUrl) && (
                            <button
                              type="button"
                              disabled={sendingWhatsappId === row.contactId}
                              onClick={async () => {
                                setSendingWhatsappId(row.contactId);
                                setError("");
                                setNotice("");
                                try {
                                  const res = await fetch(
                                    `/api/businesses/${businessId}/whatsapp`,
                                    {
                                      method: "POST",
                                      headers: {
                                        "Content-Type": "application/json",
                                      },
                                      body: JSON.stringify({
                                        opportunityId: row.opportunityId,
                                        contactId: row.contactId,
                                        phone: row.phone,
                                        recipientName: row.fullName,
                                        organizationName: row.organizationName,
                                      }),
                                    }
                                  );
                                  const data = await res.json().catch(() => ({}));
                                  if (!res.ok) {
                                    throw new Error(
                                      data.error || "WhatsApp outreach failed"
                                    );
                                  }
                                  if (data.sentAutomatically) {
                                    setNotice(
                                      `WhatsApp message sent automatically to ${row.fullName} (+${data.toDigits})!`
                                    );
                                  } else if (data.clickToChatUrl) {
                                    window.open(
                                      data.clickToChatUrl,
                                      "_blank",
                                      "noopener,noreferrer"
                                    );
                                    setNotice(
                                      `Opened pre-filled WhatsApp message for ${row.fullName}.`
                                    );
                                  }
                                } catch (waErr) {
                                  setError(
                                    waErr instanceof Error
                                      ? waErr.message
                                      : "WhatsApp failed"
                                  );
                                } finally {
                                  setSendingWhatsappId(null);
                                }
                              }}
                              className="rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 transition hover:bg-emerald-500/25 disabled:opacity-50"
                            >
                              {sendingWhatsappId === row.contactId
                                ? "Sending..."
                                : "WhatsApp"}
                            </button>
                          )}
                          <Link
                            href={`/businesses/${businessId}/opportunities/${row.opportunityId}`}
                            className="font-semibold text-sky-400 hover:underline"
                          >
                            Open →
                          </Link>
                        </div>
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
