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
    minAutopilotScore: number;
    maxProjectsPerRun: number;
    maxEmailsPerRun: number;
    deliveryConfigured: boolean;
  };
  planLimits?: {
    displayName: string;
    dailyEmailLimit: number;
    maxBusinesses: number;
  };
  dailyQuota?: {
    used: number;
    limit: number;
    remaining: number;
    exceeded: boolean;
  };
  missingEmailLeadsCount?: number;
  schedule: {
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
      leadsEnriched?: number;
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
  projectsFiltered: number;
  leadsProcessed: number;
  leadsEnriched: number;
  contactsFound: number;
  emailsDrafted: number;
  emailsSent: number;
  followUpsDrafted?: number;
  followUpsSent?: number;
  deliveryConfigured: boolean;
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
  const [toggling, setToggling] = useState(false);
  const [result, setResult] = useState<RunResult | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const activeName =
    businesses?.find((b) => b.id === activeId)?.name ?? businessName;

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

  async function handleToggleAutoSend() {
    if (!status) return;
    const currentlyAuto =
      status.autopilot.mode === "FULL_AUTOPILOT" &&
      status.autopilot.autoSendAuthorized;

    if (!currentlyAuto) {
      const ok = window.confirm(
        `Authorize 100% Automatic Finding & Sending for ${activeName}?\n\nBuildLead AI will automatically discover leads, run the Apollo-style waterfall (LinkedIn + official site + @domain + DNS MX check) to find the responsible person's verified email, write tailored emails, send them within your daily plan cap (${status.dailyQuota?.limit ?? 20}/day), and follow up daily for up to ${status.autopilot.followUpDurationDays ?? 30} days until they reply.`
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
          currentlyAuto
            ? {
                autopilotMode: "DRAFT_AND_NOTIFY",
                autoSendAuthorized: false,
              }
            : {
                autopilotEnabled: true,
                autopilotMode: "FULL_AUTOPILOT",
                autoSendAuthorized: true,
                confirmed: true,
              }
        ),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to update autopilot mode");
      }
      setStatus((prev) =>
        prev ? { ...prev, autopilot: data.autopilot } : prev
      );
      setNotice(
        currentlyAuto
          ? "Switched to Auto-Draft mode — AI will prepare drafts for your review before sending."
          : "Hands-Free Auto-Find & Send ACTIVATED — AI will now automatically discover responsible emails and send within your daily quota."
      );
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    } finally {
      setToggling(false);
    }
  }

  async function handleRunAutopilot() {
    setRunning(true);
    setError("");
    setNotice("");
    setResult(null);
    try {
      const res = await fetch(`/api/businesses/${activeId}/autopilot`, {
        method: "POST",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "AI Autopilot run failed");
      }
      setResult(data as RunResult);
      const refreshRes = await fetch(`/api/businesses/${activeId}/autopilot`, {
        cache: "no-store",
      });
      if (refreshRes.ok) {
        setStatus((await refreshRes.json()) as AutopilotStatusData);
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Autopilot failed");
    } finally {
      setRunning(false);
    }
  }

  const ap = status?.autopilot;
  const lastRun = status?.recentRuns?.[0];
  const isFullAutoSend =
    ap?.mode === "FULL_AUTOPILOT" && ap?.autoSendAuthorized;

  return (
    <section className="card-elevated relative overflow-hidden rounded-2xl border-blue-500/30 p-6">
      <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-400 via-blue-500 to-indigo-500" />

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold uppercase tracking-wider ${
                isFullAutoSend
                  ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                  : "border-amber-500/30 bg-amber-500/10 text-amber-200"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  isFullAutoSend
                    ? "animate-pulse bg-emerald-400"
                    : "bg-amber-400"
                }`}
              />
              {isFullAutoSend
                ? "100% Automatic Find & Email ON"
                : "Auto-Draft Mode (Click to Enable Auto-Send)"}
            </span>
            {status?.dailyQuota && (
              <span className="rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-semibold text-cyan-200">
                Today: {status.dailyQuota.used}/{status.dailyQuota.limit} emails
                sent
              </span>
            )}
            {ap && (
              <span className="rounded-full border border-blue-500/30 bg-blue-500/10 px-2.5 py-1 text-[11px] font-semibold text-blue-300">
                {ap.frequency} · {ap.followUpDurationDays ?? 30}-day follow-ups
              </span>
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-3">
            <h2 className="text-xl font-extrabold text-white">
              Autonomous Apollo-Style Outreach Engine — {activeName}
            </h2>
            {businesses && businesses.length > 1 && (
              <select
                aria-label="Select business for Autopilot"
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
          <p className="mt-1 max-w-2xl text-xs leading-5 text-slate-400">
            Zero manual searching or email entry: automatically discovers
            high-fit targets, runs a 4-pass waterfall (LinkedIn + official site
            + @domain sweep + live DNS MX verification) to locate the
            responsible person&apos;s verified email, writes tailored pitches,
            and sends automatically every day until they reply.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {ap && (
            <button
              type="button"
              onClick={handleToggleAutoSend}
              disabled={toggling}
              className={`rounded-xl border px-3.5 py-2.5 text-xs font-bold transition disabled:opacity-50 ${
                isFullAutoSend
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25"
                  : "border-amber-400/50 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25"
              }`}
            >
              {toggling
                ? "Updating..."
                : isFullAutoSend
                  ? "Auto-Send: ON (Switch to Drafts)"
                  : "Enable 100% Automatic Sending"}
            </button>
          )}
          <Link
            href={`/businesses/${activeId}/contacts`}
            className="rounded-xl border border-indigo-500/35 bg-indigo-500/15 px-3.5 py-2.5 text-xs font-semibold text-indigo-200 transition hover:bg-indigo-500/25"
          >
            People &amp; Auto-Send
            {status?.missingEmailLeadsCount
              ? ` (${status.missingEmailLeadsCount} to enrich)`
              : ""}
          </Link>
          <Link
            href={`/businesses/${activeId}/emails`}
            className="rounded-xl border border-cyan-500/35 bg-cyan-500/15 px-3.5 py-2.5 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/25"
          >
            Outbox &amp; Replies →
          </Link>
          <Link
            href={`/onboarding?businessId=${activeId}`}
            className="rounded-xl border border-slate-700/80 bg-slate-800/80 px-3.5 py-2.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-700/80"
          >
            Edit Blueprint
          </Link>
          <button
            type="button"
            onClick={handleRunAutopilot}
            disabled={running}
            className="rounded-xl bg-gradient-to-r from-emerald-500 via-blue-600 to-indigo-600 px-5 py-2.5 text-xs font-bold text-white shadow-lg shadow-blue-600/30 transition hover:brightness-110 disabled:opacity-50"
          >
            {running
              ? "Running Full AI Autopilot Cycle..."
              : "Run Full AI Autopilot Now"}
          </button>
        </div>
      </div>

      {ap && !ap.deliveryConfigured && (
        <div className="mt-4 rounded-xl border border-amber-500/25 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
          <strong>Email delivery note:</strong> Autopilot will discover leads,
          find responsible emails, and write custom drafts now. To enable direct
          automatic sending from BuildLead AI, add{" "}
          <code className="rounded bg-slate-900/80 px-1.5 py-0.5 text-amber-300">
            RESEND_API_KEY
          </code>{" "}
          and{" "}
          <code className="rounded bg-slate-900/80 px-1.5 py-0.5 text-amber-300">
            EMAIL_FROM
          </code>{" "}
          in Vercel Environment Variables.
        </div>
      )}

      {notice && (
        <div className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-medium text-emerald-200">
          {notice}
        </div>
      )}

      {lastRun && !result && (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-3 text-xs text-slate-300">
          <span className="font-bold text-slate-200">
            Last Autopilot Cycle (#{lastRun.id}):
          </span>
          <span>{lastRun.metadata?.projectsDiscovered ?? 0} leads found</span>
          <span>·</span>
          <span>{lastRun.metadata?.contactsFound ?? 0} verified emails</span>
          <span>·</span>
          <span>{lastRun.metadata?.emailsDrafted ?? 0} drafted</span>
          <span>·</span>
          <span className="font-semibold text-emerald-300">
            {(lastRun.metadata?.emailsSent ?? 0) +
              (lastRun.metadata?.followUpsSent ?? 0)}{" "}
            sent
          </span>
          {status?.schedule?.nextRunAt && (
            <span className="ml-auto text-slate-400">
              Next auto-run:{" "}
              {new Date(status.schedule.nextRunAt).toLocaleDateString("en-IN", {
                day: "numeric",
                month: "short",
              })}
            </span>
          )}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300"
        >
          {error}
        </div>
      )}

      {result && (
        <div className="mt-5 space-y-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-300">
              Autopilot Cycle #{result.runId} Complete
            </p>
            <div className="flex flex-wrap gap-3 text-xs font-semibold text-white">
              <span>{result.projectsDiscovered} discovered</span>
              <span>· {result.leadsEnriched} enriched</span>
              <span>· {result.contactsFound} emails found</span>
              <span>· {result.emailsDrafted} drafted</span>
              <span className="text-emerald-300">
                · {result.emailsSent} sent
                {result.followUpsSent
                  ? ` (+${result.followUpsSent} follow-ups)`
                  : ""}
              </span>
            </div>
          </div>

          {result.actions.length > 0 && (
            <div className="space-y-1.5 pt-1">
              {result.actions.slice(0, 6).map((act) => (
                <div
                  key={act.opportunityId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/businesses/${activeId}/opportunities/${act.opportunityId}`}
                      className="block truncate font-semibold text-blue-300 hover:underline"
                    >
                      {act.projectName}
                    </Link>
                    <p className="truncate text-[11px] text-slate-400">
                      {act.note}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-[11px]">
                    {act.contactEmail && (
                      <span className="text-slate-300">{act.contactEmail}</span>
                    )}
                    <span
                      className={`rounded-full px-2 py-0.5 font-bold ${
                        act.emailStatus === "SENT"
                          ? "bg-emerald-500/20 text-emerald-300"
                          : act.emailStatus === "DRAFT"
                            ? "bg-amber-500/20 text-amber-300"
                            : "bg-slate-800 text-slate-400"
                      }`}
                    >
                      {act.emailStatus}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
