"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

type AutopilotStatusData = {
  autopilot: {
    enabled: boolean;
    mode: "FULL_AUTOPILOT" | "DRAFT_AND_NOTIFY";
    autoSendAuthorized: boolean;
    followUpEnabled?: boolean;
    followUpDurationDays?: number;
    frequency: "DAILY" | "WEEKLY";
    deliveryConfigured: boolean;
  };
  dailyQuota?: {
    used: number;
    limit: number;
    remaining: number;
    exceeded: boolean;
  };
  missingEmailLeadsCount?: number;
  readyDraftsCount?: number;
  missingRecipientDraftsCount?: number;
  recentRuns: Array<{
    id: number;
    status: string;
    startedAt: string;
    metadata: {
      projectsDiscovered?: number;
      contactsFound?: number;
      emailsDrafted?: number;
      emailsSent?: number;
      followUpsSent?: number;
    } | null;
  }>;
};

type RunResult = {
  runId: number;
  projectsDiscovered: number;
  contactsFound: number;
  emailsDrafted: number;
  emailsSent: number;
  followUpsSent?: number;
  actions: Array<{
    opportunityId: number;
    projectName: string;
    contactEmail: string | null;
    emailStatus: "SENT" | "DRAFT" | "SKIPPED";
    note: string;
  }>;
};

type BusinessOption = {
  id: number;
  name: string;
};

export default function AutopilotControlPanel({
  businessId,
  businessName,
  businesses,
}: {
  businessId: number;
  businessName: string;
  businesses?: BusinessOption[];
}) {
  const router = useRouter();
  const [activeId, setActiveId] = useState(businessId);
  const [status, setStatus] = useState<AutopilotStatusData | null>(null);
  const [running, setRunning] = useState(false);
  const [sendingDrafts, setSendingDrafts] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [result, setResult] = useState<RunResult | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const activeName =
    businesses?.find((b) => b.id === activeId)?.name ?? businessName;

  async function refreshStatus(id: number) {
    try {
      const res = await fetch(`/api/businesses/${id}/autopilot`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const json = (await res.json()) as AutopilotStatusData;
      setStatus(json);
    } catch {
      // Non-fatal
    }
  }

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch(`/api/businesses/${activeId}/autopilot`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const json = (await res.json()) as AutopilotStatusData;
        if (active) setStatus(json);
      } catch {
        // Ignore transient load error
      }
    })();
    return () => {
      active = false;
    };
  }, [activeId]);

  const ap = status?.autopilot;
  const isFullAutoSend =
    ap?.mode === "FULL_AUTOPILOT" && ap?.autoSendAuthorized;
  const totalUnsentDrafts =
    (status?.readyDraftsCount ?? 0) + (status?.missingRecipientDraftsCount ?? 0);

  async function handleToggleAutoSend() {
    if (!status) return;
    if (!isFullAutoSend) {
      const ok = window.confirm(
        `Turn ON automatic live email sending for ${activeName}?\n\nBuildLead AI will find verified decision-maker emails and send outreach live from your official sender identity (up to ${status.dailyQuota?.limit ?? 20}/day) instead of holding emails as drafts.`
      );
      if (!ok) return;
    }

    setToggling(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/businesses/${activeId}/autopilot`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          isFullAutoSend
            ? { autopilotMode: "DRAFT_AND_NOTIFY", autoSendAuthorized: false }
            : {
                autopilotEnabled: true,
                autopilotMode: "FULL_AUTOPILOT",
                autoSendAuthorized: true,
                confirmed: true,
              }
        ),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not update mode");
      setStatus((prev) =>
        prev ? { ...prev, autopilot: data.autopilot } : prev
      );
      setNotice(
        isFullAutoSend
          ? "Paused automatic sending (emails will save as drafts)."
          : "Automatic live sending is ON! Emails will now send straight to recipients."
      );
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    } finally {
      setToggling(false);
    }
  }

  async function handleSendAllDrafts() {
    if (sendingDrafts || totalUnsentDrafts === 0) return;
    const ok = window.confirm(
      `Send your ${totalUnsentDrafts} unsent draft(s) live now?\n\nBuildLead AI will send all ready drafts immediately AND automatically find verified decision-maker emails for any drafts missing an address, then send them live from your official sender email.`
    );
    if (!ok) return;

    setSendingDrafts(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/businesses/${activeId}/emails`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "auto_find_and_send_drafts",
          confirmed: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to send drafts");
      setNotice(
        data.sentCount > 0
          ? `Sent ${data.sentCount} email${data.sentCount === 1 ? "" : "s"} live${data.enrichedAndSent ? ` (${data.enrichedAndSent} auto-found & sent)` : ""}! View them in Sent Emails.`
          : `Checked ${data.attempted} draft(s). ${data.errors?.[0] || "No new public recipient emails were found for remaining drafts yet."}`
      );
      await refreshStatus(activeId);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Send failed");
    } finally {
      setSendingDrafts(false);
    }
  }

  async function handleRunAndSend() {
    if (running) return;
    if (!isFullAutoSend) {
      const ok = window.confirm(
        `Start Automatic AI Outreach for ${activeName}?\n\nThis will enable live auto-sending, find verified decision-maker emails automatically, write customized emails, and SEND them live from your official sender identity (up to ${status?.dailyQuota?.limit ?? 20}/day).`
      );
      if (!ok) return;
    }

    setRunning(true);
    setError("");
    setNotice("");
    setResult(null);
    try {
      const res = await fetch(`/api/businesses/${activeId}/autopilot`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enableAutoSend: true, confirmed: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Autopilot run failed");
      setResult(data as RunResult);
      await refreshStatus(activeId);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Autopilot failed");
    } finally {
      setRunning(false);
    }
  }

  return (
    <section className="card-elevated relative overflow-hidden rounded-2xl border-blue-500/30 p-5 sm:p-6">
      <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-400 via-blue-500 to-indigo-500" />

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
                isFullAutoSend
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                  : "border-amber-500/35 bg-amber-500/15 text-amber-200"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  isFullAutoSend ? "animate-pulse bg-emerald-400" : "bg-amber-400"
                }`}
              />
              {isFullAutoSend ? "Auto-Send ON" : "Draft Mode (Paused)"}
            </span>
            {status?.dailyQuota && (
              <span className="rounded-full border border-slate-700 bg-slate-800/80 px-2.5 py-0.5 text-[11px] font-semibold text-slate-200">
                Today: {status.dailyQuota.used}/{status.dailyQuota.limit} sent
              </span>
            )}
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-3">
            <h2 className="text-xl font-extrabold text-white">
              Automatic Outreach — {activeName}
            </h2>
            {businesses && businesses.length > 1 && (
              <select
                aria-label="Select business"
                value={activeId}
                onChange={(e) => {
                  setActiveId(Number(e.target.value));
                  setResult(null);
                  setNotice("");
                  setError("");
                }}
                className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-semibold text-slate-200"
              >
                {businesses.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Finds decision-makers &amp; verified emails automatically, sends
            from your official email, and follows up daily until they reply.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {ap && (
            <button
              type="button"
              onClick={handleToggleAutoSend}
              disabled={toggling}
              className={`rounded-xl border px-4 py-2.5 text-xs font-bold transition disabled:opacity-50 ${
                isFullAutoSend
                  ? "border-slate-700 bg-slate-800/90 text-slate-200 hover:bg-slate-700"
                  : "border-emerald-500/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25"
              }`}
            >
              {toggling
                ? "Saving..."
                : isFullAutoSend
                  ? "Pause Auto-Send"
                  : "Turn ON Auto-Send"}
            </button>
          )}
          <button
            type="button"
            onClick={handleRunAndSend}
            disabled={running || sendingDrafts}
            className="rounded-xl bg-gradient-to-r from-emerald-500 via-blue-600 to-indigo-600 px-5 py-2.5 text-xs font-bold text-white shadow-lg shadow-blue-600/25 transition hover:brightness-110 disabled:opacity-50"
          >
            {running
              ? "Finding Emails & Sending Live..."
              : "Find Decision-Makers & Send Now →"}
          </button>
        </div>
      </div>

      {/* CLEAR EXISTING DRAFTS BAR */}
      {totalUnsentDrafts > 0 && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-4 py-3 text-xs">
          <p className="text-cyan-100">
            <strong>
              {totalUnsentDrafts} unsent draft
              {totalUnsentDrafts === 1 ? "" : "s"}
            </strong>{" "}
            waiting in your outbox
            {status?.readyDraftsCount
              ? ` (${status.readyDraftsCount} ready now)`
              : " (AI will find missing emails & send them)"}
            .
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSendAllDrafts}
              disabled={sendingDrafts || running}
              className="rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-emerald-500 disabled:opacity-50"
            >
              {sendingDrafts
                ? "Finding & Sending Drafts..."
                : "Find Emails & Send Drafts Now"}
            </button>
            <Link
              href={`/businesses/${activeId}/emails`}
              className="rounded-lg border border-cyan-500/35 px-3 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/15"
            >
              View Outbox
            </Link>
          </div>
        </div>
      )}

      {notice && (
        <div className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-medium text-emerald-200">
          {notice}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-300"
        >
          {error}
        </div>
      )}

      {result && (
        <div className="mt-4 space-y-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-emerald-300">
              Run Complete · {result.emailsSent + (result.followUpsSent ?? 0)}{" "}
              emails sent live
            </span>
            <Link
              href={`/businesses/${activeId}/emails`}
              className="font-semibold text-cyan-300 hover:underline"
            >
              Open Sent Emails →
            </Link>
          </div>
          {result.actions.slice(0, 5).map((act) => (
            <div
              key={act.opportunityId}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-2 text-xs"
            >
              <div className="min-w-0">
                <p className="truncate font-semibold text-white">
                  {act.projectName}
                </p>
                <p className="truncate text-[11px] text-slate-400">{act.note}</p>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  act.emailStatus === "SENT"
                    ? "bg-emerald-500/20 text-emerald-300"
                    : "bg-amber-500/20 text-amber-300"
                }`}
              >
                {act.emailStatus}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
