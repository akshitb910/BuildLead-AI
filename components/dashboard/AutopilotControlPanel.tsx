"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

type AutopilotFrequency = "EVERY_6_HOURS" | "EVERY_12_HOURS" | "DAILY" | "WEEKLY";

type WhatsAppStatus = {
  configured: boolean;
  provider: "meta" | "twilio" | "click_to_chat";
  label: string;
};

type AutopilotStatusData = {
  autopilot: {
    enabled: boolean;
    mode: "FULL_AUTOPILOT" | "DRAFT_AND_NOTIFY";
    autoSendAuthorized: boolean;
    followUpEnabled?: boolean;
    followUpDurationDays?: number;
    frequency: AutopilotFrequency;
    worldwideDiscovery?: boolean;
    whatsappAutoEnabled?: boolean;
    whatsappAuthorized?: boolean;
    whatsappSenderNumber?: string;
    whatsappConsentAt?: string | null;
    whatsappFollowUpEnabled?: boolean;
    whatsappStatus?: WhatsAppStatus;
    deliveryConfigured: boolean;
  };
  diagnostics?: {
    cronSecretConfigured: boolean;
    deliveryConfigured: boolean;
    autoSendReady: boolean;
    backgroundScheduleReady: boolean;
    blockers: string[];
  };
  whatsappStats?: {
    sentCount: number;
    queuedCount: number;
    repliedCount: number;
    optedOutCount: number;
  };
  verifiedMobileNumber?: string | null;
  dailyQuota?: {
    used: number;
    limit: number;
    remaining: number;
    exceeded: boolean;
  };
  missingEmailLeadsCount?: number;
  readyDraftsCount?: number;
  missingRecipientDraftsCount?: number;
  schedule?: {
    enabled: boolean;
    frequency: string;
    lastRunAt: string | null;
    nextRunAt: string | null;
  } | null;
  recentRuns: Array<{
    id: number;
    status: string;
    startedAt: string;
    metadata: {
      projectsDiscovered?: number;
      projectsUpdated?: number;
      contactsFound?: number;
      emailsDrafted?: number;
      emailsSent?: number;
      draftsSweptSent?: number;
      whatsappSent?: number;
      whatsappQueued?: number;
      whatsappFollowUpsSent?: number;
      followUpsSent?: number;
    } | null;
  }>;
};

type RunResult = {
  runId: number;
  projectsDiscovered: number;
  projectsUpdated?: number;
  contactsFound: number;
  emailsDrafted: number;
  emailsSent: number;
  draftsSweptSent?: number;
  whatsappSent?: number;
  whatsappQueued?: number;
  whatsappFollowUpsSent?: number;
  followUpsSent?: number;
  actions: Array<{
    opportunityId: number;
    projectName: string;
    contactEmail: string | null;
    emailStatus: "SENT" | "DRAFT" | "SKIPPED";
    whatsappSent?: boolean;
    whatsappQueued?: boolean;
    note: string;
  }>;
};

type BusinessOption = {
  id: number;
  name: string;
};

const FREQUENCY_LABELS: Record<AutopilotFrequency, string> = {
  EVERY_6_HOURS: "Every 6 Hours",
  EVERY_12_HOURS: "Every 12 Hours",
  DAILY: "Every 24 Hours",
  WEEKLY: "Weekly",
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
  const [waNumberInput, setWaNumberInput] = useState("");
  const [running, setRunning] = useState(false);
  const [sendingDrafts, setSendingDrafts] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [result, setResult] = useState<RunResult | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const lastAutoRunAtRef = useRef<Map<number, number>>(new Map());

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
      const initialNum =
        json.autopilot?.whatsappSenderNumber || json.verifiedMobileNumber || "";
      if (initialNum) setWaNumberInput(initialNum);
    } catch {
      // Non-fatal
    }
  }

  useEffect(() => {
    let active = true;

    async function checkAndAutoRun() {
      try {
        const res = await fetch(`/api/businesses/${activeId}/autopilot`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const json = (await res.json()) as AutopilotStatusData;
        if (!active) return;
        setStatus(json);
        const initialNum =
          json.autopilot?.whatsappSenderNumber || json.verifiedMobileNumber || "";
        if (initialNum) setWaNumberInput((prev) => prev || initialNum);

        // Automatic background recurring cycle when schedule is due (or ready drafts are sitting)
        const nextRunAt = json.schedule?.nextRunAt
          ? new Date(json.schedule.nextRunAt).getTime()
          : null;
        const isDue =
          nextRunAt === null ||
          nextRunAt <= Date.now() ||
          (json.readyDraftsCount ?? 0) > 0;
        const canAutoCycle =
          json.autopilot.enabled &&
          json.autopilot.autoSendAuthorized &&
          json.autopilot.mode === "FULL_AUTOPILOT" &&
          json.autopilot.deliveryConfigured &&
          !json.dailyQuota?.exceeded;

        const lastAttempt = lastAutoRunAtRef.current.get(activeId) ?? 0;
        const cooldownElapsed = Date.now() - lastAttempt > 4 * 60_000;

        if (isDue && canAutoCycle && cooldownElapsed) {
          lastAutoRunAtRef.current.set(activeId, Date.now());
          setNotice(
            "Scheduled worldwide discovery & automatic email cycle is due — running automatically..."
          );
          setRunning(true);
          try {
            const runRes = await fetch(`/api/businesses/${activeId}/autopilot`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ enableAutoSend: true, confirmed: true }),
            });
            if (runRes.ok && active) {
              const runData = (await runRes.json()) as RunResult;
              setResult(runData);
              setNotice(
                `Auto-cycle complete: ${runData.projectsDiscovered} new${runData.projectsUpdated ? ` + ${runData.projectsUpdated} updated` : ""} projects, ${runData.emailsSent + (runData.followUpsSent ?? 0)} emails sent.`
              );
              const updated = await fetch(`/api/businesses/${activeId}/autopilot`, {
                cache: "no-store",
              });
              if (updated.ok && active) {
                setStatus((await updated.json()) as AutopilotStatusData);
              }
            }
          } finally {
            if (active) setRunning(false);
          }
        }
      } catch {
        // Ignore transient load error
      }
    }

    void checkAndAutoRun();
    // Re-check every 3 minutes so recurring cycles run continuously without manual clicks
    const pollTimer = setInterval(() => {
      void checkAndAutoRun();
    }, 3 * 60_000);

    return () => {
      active = false;
      clearInterval(pollTimer);
    };
  }, [activeId]);

  const ap = status?.autopilot;
  const isFullAutoSend =
    ap?.mode === "FULL_AUTOPILOT" && ap?.autoSendAuthorized;
  const totalUnsentDrafts =
    (status?.readyDraftsCount ?? 0) + (status?.missingRecipientDraftsCount ?? 0);

  async function patchSettings(
    payload: Record<string, unknown>,
    successMessage: string
  ) {
    setToggling(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/businesses/${activeId}/autopilot`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not update settings");
      setStatus((prev) =>
        prev ? { ...prev, autopilot: data.autopilot } : prev
      );
      setNotice(successMessage);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    } finally {
      setToggling(false);
    }
  }

  async function handleToggleAutoSend() {
    if (!status) return;
    if (!isFullAutoSend) {
      const ok = window.confirm(
        `Turn ON continuous worldwide auto-sending for ${activeName}?\n\nBuildLead AI will keep discovering fresh projects, hunting missing decision-maker emails, sweeping all unsent drafts, and sending live up to ${status.dailyQuota?.limit ?? 20}/day.`
      );
      if (!ok) return;
    }

    await patchSettings(
      isFullAutoSend
        ? { autopilotMode: "DRAFT_AND_NOTIFY", autoSendAuthorized: false }
        : {
            autopilotEnabled: true,
            autopilotMode: "FULL_AUTOPILOT",
            autoSendAuthorized: true,
            confirmed: true,
          },
      isFullAutoSend
        ? "Paused automatic sending (emails will save as drafts)."
        : "Automatic live sending is ON! Global discovery and zero-unsent sweep are active."
    );
  }

  async function handleSendAllDrafts() {
    if (sendingDrafts || totalUnsentDrafts === 0) return;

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
          : `Checked ${data.attempted} unsent email(s). ${data.errors?.[0] || "AI will keep searching for remaining missing addresses on the next cycle."}`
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
        `Start Worldwide Automatic AI Outreach for ${activeName}?\n\nThis enables live auto-sending, discovers new & updated projects worldwide, finds verified decision-maker emails & phone numbers, and sends live up to ${status?.dailyQuota?.limit ?? 20}/day.`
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
    <section className="card-elevated relative overflow-hidden rounded-2xl p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                isFullAutoSend
                  ? "bg-emerald-500/15 text-emerald-300"
                  : "bg-amber-500/15 text-amber-200"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isFullAutoSend ? "bg-emerald-400" : "bg-amber-400"
                }`}
              />
              {isFullAutoSend ? "Auto-Send Active" : "Draft Mode"}
            </span>

            {status?.dailyQuota && (
              <span className="rounded-full bg-white/[0.06] px-2.5 py-0.5 text-[11px] font-medium text-slate-200">
                Today: {status.dailyQuota.used}/{status.dailyQuota.limit} sent
              </span>
            )}

            {ap?.whatsappStatus && (
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                  ap.whatsappStatus.configured
                    ? "bg-emerald-500/15 text-emerald-300"
                    : "bg-sky-500/15 text-sky-300"
                }`}
              >
                {ap.whatsappStatus.configured
                  ? "WhatsApp Auto-Send ON"
                  : "WhatsApp 1-Click Ready"}
              </span>
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-3">
            <h2 className="text-xl font-bold tracking-tight text-white">
              Worldwide Autopilot — {activeName}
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
                className="rounded-lg border border-white/[0.12] bg-slate-900/90 px-2.5 py-1 text-xs font-semibold text-slate-200"
              >
                {businesses.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            )}
          </div>
          <p className="mt-1 text-xs leading-relaxed text-slate-400">
            Continuously scans worldwide projects on schedule, refreshes project
            updates, constantly retries missing decision-maker emails, and sweeps
            unsent drafts so no eligible email sits waiting.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {ap && (
            <button
              type="button"
              onClick={handleToggleAutoSend}
              disabled={toggling}
              className={`rounded-xl border px-4 py-2.5 text-xs font-semibold transition disabled:opacity-50 ${
                isFullAutoSend
                  ? "border-white/[0.14] bg-white/[0.04] text-slate-200 hover:bg-white/[0.08]"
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
            className="btn-primary-pro rounded-xl px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-50"
          >
            {running
              ? "Scanning World & Sending..."
              : "Scan Global Leads & Send Now →"}
          </button>
        </div>
      </div>

      {/* RECURRING GLOBAL CONTROLS BAR */}
      {ap && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-white/[0.025] px-4 py-3 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex cursor-pointer items-center gap-2 text-slate-200">
              <input
                type="checkbox"
                checked={ap.worldwideDiscovery !== false}
                disabled={toggling}
                onChange={(e) =>
                  patchSettings(
                    { worldwideDiscovery: e.target.checked },
                    e.target.checked
                      ? "Worldwide Project Radar enabled — rotating across global markets every cycle."
                      : "Switched to local region discovery only."
                  )
                }
                className="h-4 w-4 accent-sky-500"
              />
              <span className="font-semibold">Worldwide Radar</span>
            </label>

            <div className="flex items-center gap-2">
              <span className="text-slate-400">Repeat cycle:</span>
              <select
                aria-label="Recurring discovery interval"
                value={ap.frequency || "EVERY_6_HOURS"}
                disabled={toggling}
                onChange={(e) =>
                  patchSettings(
                    { autopilotFrequency: e.target.value },
                    `Recurring discovery updated to ${FREQUENCY_LABELS[e.target.value as AutopilotFrequency] || e.target.value}.`
                  )
                }
                className="rounded-lg border border-white/[0.12] bg-slate-900/90 px-2.5 py-1 text-xs font-semibold text-white outline-none focus:border-sky-400"
              >
                <option value="EVERY_6_HOURS">Every 6 Hours</option>
                <option value="EVERY_12_HOURS">Every 12 Hours</option>
                <option value="DAILY">Every 24 Hours</option>
                <option value="WEEKLY">Weekly</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
            {(status?.missingEmailLeadsCount ?? 0) > 0 && (
              <span className="text-sky-300">
                {status?.missingEmailLeadsCount} lead
                {status?.missingEmailLeadsCount === 1 ? "" : "s"} in active
                email-retry queue
              </span>
            )}
            {status?.schedule?.nextRunAt && (
              <span>
                Next auto-run:{" "}
                <strong className="text-slate-200">
                  {new Date(status.schedule.nextRunAt).toLocaleString([], {
                    month: "short",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </strong>
              </span>
            )}
          </div>
        </div>
      )}

      {/* EXPLICIT ETHICAL WHATSAPP AUTO-SEND PERMISSION BAR */}
      {ap && (
        <div
          className={`mt-4 rounded-xl border px-4 py-3.5 text-xs ${
            ap.whatsappAuthorized
              ? "border-emerald-500/25 bg-emerald-500/[0.07]"
              : "border-white/[0.1] bg-white/[0.03]"
          }`}
        >
          {ap.whatsappAuthorized ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold text-emerald-200">
                  ✓ WhatsApp Auto-Send Authorized ({ap.whatsappSenderNumber || status?.verifiedMobileNumber})
                </p>
                <p className="mt-0.5 text-[11px] text-slate-300">
                  Sends polite B2B WhatsApp pitches + Day 3 &amp; Day 10 follow-ups with
                  &ldquo;Reply STOP to opt out&rdquo; protection.{" "}
                  {status?.whatsappStats && (
                    <strong className="text-emerald-300">
                      {status.whatsappStats.sentCount} sent ·{" "}
                      {status.whatsappStats.queuedCount} queued ·{" "}
                      {status.whatsappStats.repliedCount} replied
                    </strong>
                  )}
                </p>
              </div>
              <button
                type="button"
                disabled={toggling}
                onClick={() =>
                  patchSettings(
                    { whatsappAuthorized: false, whatsappAutoEnabled: false },
                    "Paused automatic WhatsApp sending."
                  )
                }
                className="shrink-0 rounded-lg border border-white/[0.14] bg-white/[0.04] px-3 py-1.5 text-[11px] font-semibold text-slate-200 transition hover:bg-white/[0.08]"
              >
                Pause WhatsApp
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-white">
                  Permission to Auto-Send Ethical WhatsApp Messages
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  Authorize BuildLead AI to automatically send polite WhatsApp outreach from
                  your number with opt-out protection, daily caps, and instant pause on reply.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="tel"
                  value={waNumberInput}
                  onChange={(e) => setWaNumberInput(e.target.value)}
                  placeholder="+91 98765 43210"
                  aria-label="WhatsApp sender mobile number"
                  className="input-dark w-44 rounded-lg px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  disabled={toggling || !waNumberInput.trim()}
                  onClick={() => {
                    const ok = window.confirm(
                      `Grant permission to send automatic ethical WhatsApp messages for ${activeName} from ${waNumberInput.trim()}?\n\n• Every message includes "Reply STOP anytime to opt out"\n• Respects your daily plan limit (${status?.dailyQuota?.limit ?? 20}/day)\n• Automatically stops the moment a buyer replies or opts out`
                    );
                    if (!ok) return;
                    void patchSettings(
                      {
                        whatsappAuthorized: true,
                        whatsappAutoEnabled: true,
                        whatsappSenderNumber: waNumberInput.trim(),
                        confirmed: true,
                      },
                      `WhatsApp Auto-Send authorized for ${waNumberInput.trim()}! Messages will now send/queue automatically every cycle.`
                    );
                  }}
                  className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"
                >
                  Grant Permission &amp; Enable ✓
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* HANDS-FREE REASSURANCE / DIAGNOSTICS STRIP */}
      {status?.diagnostics && status.diagnostics.blockers.length > 0 ? (
        <div className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/[0.08] px-4 py-3 text-xs text-amber-100">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold text-amber-200">
              Action needed for 100% hands-free 24/7 sending:
            </p>
            <Link
              href={`/assistant?businessId=${activeId}`}
              className="font-semibold text-sky-300 hover:underline"
            >
              Ask Personal AI how to fix →
            </Link>
          </div>
          <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11px] text-amber-100/90">
            {status.diagnostics.blockers.map((blocker) => (
              <li key={blocker}>{blocker}</li>
            ))}
          </ul>
        </div>
      ) : (
        isFullAutoSend && (
          <div className="mt-3 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.05] px-4 py-2.5 text-[11px] text-emerald-200/90">
            <strong>24/7 Hands-Free Autopilot Armed:</strong> Server cron +
            worldwide project discovery + ICP brand fallback + 30-day follow-ups
            run automatically every interval even while this page is closed.
          </div>
        )
      )}

      {/* ZERO-UNSENT DRAFTS BAR */}
      {totalUnsentDrafts > 0 && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-500/25 bg-sky-500/[0.08] px-4 py-3 text-xs">
          <p className="text-sky-100">
            <strong>
              {totalUnsentDrafts} unsent email
              {totalUnsentDrafts === 1 ? "" : "s"}
            </strong>{" "}
            in queue
            {status?.readyDraftsCount
              ? ` (${status.readyDraftsCount} ready to deliver right now)`
              : " (AI will find missing emails & send live)"}
            .
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSendAllDrafts}
              disabled={sendingDrafts || running}
              className="rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"
            >
              {sendingDrafts
                ? "Finding & Sending All..."
                : "Find Emails & Send All Unsent"}
            </button>
            <Link
              href={`/businesses/${activeId}/emails`}
              className="rounded-lg border border-white/[0.15] px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-white/[0.06]"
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
        <div className="mt-4 space-y-2.5 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.08] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-emerald-300">
              Cycle Complete · {result.projectsDiscovered} new
              {result.projectsUpdated ? ` + ${result.projectsUpdated} updated` : ""}{" "}
              projects · {result.emailsSent + (result.followUpsSent ?? 0)} emails
              {result.whatsappSent ? ` + ${result.whatsappSent} WhatsApp` : ""} sent
            </span>
            <Link
              href={`/businesses/${activeId}/emails`}
              className="font-semibold text-sky-300 hover:underline"
            >
              Open Sent Emails →
            </Link>
          </div>
          {result.actions.slice(0, 5).map((act) => (
            <div
              key={act.opportunityId}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-slate-950/60 px-3 py-2 text-xs"
            >
              <div className="min-w-0">
                <p className="truncate font-semibold text-white">
                  {act.projectName}
                </p>
                <p className="truncate text-[11px] text-slate-400">{act.note}</p>
              </div>
              <div className="flex items-center gap-1.5">
                {act.whatsappSent && (
                  <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                    WhatsApp ✓
                  </span>
                )}
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    act.emailStatus === "SENT"
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "bg-amber-500/20 text-amber-300"
                  }`}
                >
                  {act.emailStatus}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
