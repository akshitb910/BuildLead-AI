"use client";

import { useEffect, useState } from "react";

type ActivityPayload = {
  schedule: {
    enabled: boolean;
    intervalMinutes: number;
    minNotifyScore: number;
    minContactScore: number;
    dailyBudgetUsd: number;
    monthlyBudgetUsd: number;
    notifyOnHighMatch: boolean;
    dailySummaryEnabled: boolean;
    lastRunAt: string | null;
    lastSuccessAt: string | null;
    nextRunAt: string | null;
    lastError: string | null;
  };
  worker: {
    healthy: boolean;
    latest: {
      workerId: string;
      mode: string;
      status: string;
      jobsProcessed: number;
      jobsFailed: number;
      lastError: string | null;
      lastHeartbeatAt: string;
    } | null;
  };
  jobs: {
    counts: {
      pending: number;
      running: number;
      completed: number;
      failed: number;
      retrying?: number;
    };
    lastFailedAt?: string | null;
    recent: Array<{
      id: number;
      jobType: string;
      status: string;
      attempts: number;
      maxAttempts: number;
      nextRetryAt?: string | null;
      durationMs: number | null;
      lastError: string | null;
      createdAt: string;
    }>;
  };
  metrics30d: {
    projectsDiscovered: number;
    opportunitiesMatched: number;
    discoveryRuns: number;
    contactsFound: number;
    emailsFound: number;
    mxVerifiedCount: number;
  };
  providerUsage: {
    budget: {
      dailySpentUsd: number;
      monthlySpentUsd: number;
      dailyBudgetUsd: number;
      monthlyBudgetUsd: number;
      exceeded: boolean;
      reason: string | null;
    };
  };
};

export default function AutopilotActivityPanel({
  businessId,
  businessName,
}: {
  businessId: number;
  businessName: string;
}) {
  const [data, setData] = useState<ActivityPayload | null>(null);
  const [saving, setSaving] = useState(false);
  const [queueing, setQueueing] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  async function loadActivity() {
    try {
      const res = await fetch(`/api/businesses/${businessId}/schedule`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const json = (await res.json()) as ActivityPayload;
      setData(json);
    } catch {
      // Non-fatal
    }
  }

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch(`/api/businesses/${businessId}/schedule`, {
          cache: "no-store",
        });
        if (!res.ok || !active) return;
        setData((await res.json()) as ActivityPayload);
      } catch {
        // Non-fatal
      }
    })();
    return () => {
      active = false;
    };
  }, [businessId]);

  async function saveSchedule(patch: Partial<ActivityPayload["schedule"]>) {
    if (!data || saving) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const next = { ...data.schedule, ...patch };
      const res = await fetch(`/api/businesses/${businessId}/schedule`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(next),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Could not save schedule");
      setNotice("Background discovery settings saved.");
      await loadActivity();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  async function enqueueNow() {
    if (queueing) return;
    setQueueing(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/businesses/${businessId}/schedule`, {
        method: "POST",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Could not enqueue job");
      setNotice(json.message || "Discovery job queued.");
      await loadActivity();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Queue failed");
    } finally {
      setQueueing(false);
    }
  }

  if (!data) {
    return (
      <section className="card-elevated rounded-2xl p-5 text-xs text-slate-400">
        Loading background intelligence activity...
      </section>
    );
  }

  const s = data.schedule;
  const w = data.worker;
  const c = data.jobs.counts;

  return (
    <section className="card-elevated rounded-2xl p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                w.healthy
                  ? "bg-emerald-500/15 text-emerald-300"
                  : "bg-amber-500/15 text-amber-200"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  w.healthy ? "bg-emerald-400" : "bg-amber-400"
                }`}
              />
              {w.healthy
                ? `Worker Healthy (${w.latest?.mode || "WORKER"})`
                : "Worker Heartbeat Idle / Pending"}
            </span>
            <span className="rounded-full bg-white/[0.06] px-2.5 py-0.5 text-[11px] font-medium text-slate-300">
              {s.enabled ? `Every ${s.intervalMinutes} min` : "Schedule Paused"}
            </span>
          </div>
          <h2 className="mt-2.5 text-lg font-bold text-white">
            Continuous Intelligence &amp; Worker Activity — {businessName}
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Durable PostgreSQL job queue for recurring project discovery &amp;
            public contact research. Prospect emails always remain editable
            drafts unless explicitly approved.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => saveSchedule({ enabled: !s.enabled })}
            className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition disabled:opacity-50 ${
              s.enabled
                ? "border-white/[0.14] bg-white/[0.04] text-slate-200 hover:bg-white/[0.08]"
                : "border-emerald-500/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25"
            }`}
          >
            {s.enabled ? "Pause Discovery" : "Enable Discovery"}
          </button>
          <button
            type="button"
            disabled={queueing}
            onClick={enqueueNow}
            className="btn-primary-pro rounded-xl px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
          >
            {queueing ? "Queueing..." : "Queue Discovery Job"}
          </button>
        </div>
      </div>

      {/* TELEMETRY METRICS */}
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Queue Status
          </p>
          <p className="mt-1 text-xs font-semibold text-white">
            {c.pending} pending · {c.running} running
          </p>
          <p className="text-[11px] text-slate-400">
            {c.completed} completed · {c.failed} failed
            {(c.retrying ?? 0) > 0 ? ` · ${c.retrying} retrying` : ""}
          </p>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            30-Day Intelligence
          </p>
          <p className="mt-1 text-xs font-semibold text-sky-300">
            {data.metrics30d.projectsDiscovered} projects ·{" "}
            {data.metrics30d.opportunitiesMatched} matches
          </p>
          <p className="text-[11px] text-slate-400">
            {data.metrics30d.contactsFound} contacts ({data.metrics30d.emailsFound} public emails, {data.metrics30d.mxVerifiedCount} MX checked)
          </p>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Provider Spend (Est.)
          </p>
          <p className="mt-1 text-xs font-semibold text-emerald-300">
            ${data.providerUsage.budget.dailySpentUsd.toFixed(2)} / $
            {data.providerUsage.budget.dailyBudgetUsd.toFixed(2)} today
          </p>
          <p className="text-[11px] text-slate-400">
            ${data.providerUsage.budget.monthlySpentUsd.toFixed(2)} / $
            {data.providerUsage.budget.monthlyBudgetUsd.toFixed(2)} month
          </p>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Runs &amp; Heartbeat
          </p>
          <p className="mt-1 truncate text-xs font-semibold text-white">
            Heartbeat:{" "}
            {w.latest?.lastHeartbeatAt
              ? new Date(w.latest.lastHeartbeatAt).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : "Awaiting first tick"}
          </p>
          <p className="truncate text-[11px] text-slate-400">
            Next:{" "}
            {s.enabled && s.nextRunAt
              ? new Date(s.nextRunAt).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : "Paused"}
          </p>
          <p className="truncate text-[10px] text-slate-400">
            Last OK:{" "}
            {s.lastSuccessAt
              ? new Date(s.lastSuccessAt).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : "None"}{" "}
            · Failed:{" "}
            {data.jobs.lastFailedAt
              ? new Date(data.jobs.lastFailedAt).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : "None"}
          </p>
        </div>
      </div>

      {data.providerUsage.budget.exceeded && data.providerUsage.budget.reason && (
        <p className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          Provider budget limit reached: {data.providerUsage.budget.reason}
        </p>
      )}

      {/* SCHEDULE & BUDGET CONTROLS */}
      <div className="mt-4 grid gap-3 rounded-xl border border-white/[0.08] bg-white/[0.02] p-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
        <label className="block">
          <span className="font-semibold text-slate-300">Search Interval</span>
          <select
            value={s.intervalMinutes}
            disabled={saving}
            onChange={(e) =>
              saveSchedule({ intervalMinutes: Number(e.target.value) })
            }
            className="input-dark mt-1 w-full rounded-lg px-2.5 py-1.5 text-xs"
          >
            <option value={15}>Every 15 minutes</option>
            <option value={30}>Every 30 minutes</option>
            <option value={60}>Every 1 hour</option>
            <option value={360}>Every 6 hours</option>
            <option value={1440}>Every 24 hours</option>
          </select>
        </label>

        <label className="block">
          <span className="font-semibold text-slate-300">
            Min Score for Contact Research
          </span>
          <input
            type="number"
            min={0}
            max={100}
            defaultValue={s.minContactScore}
            onBlur={(e) =>
              saveSchedule({ minContactScore: Number(e.target.value) })
            }
            className="input-dark mt-1 w-full rounded-lg px-2.5 py-1.5 text-xs"
          />
        </label>

        <label className="block">
          <span className="font-semibold text-slate-300">
            Daily Provider Budget ($)
          </span>
          <input
            type="number"
            min={0.25}
            max={500}
            step={0.25}
            defaultValue={s.dailyBudgetUsd}
            onBlur={(e) =>
              saveSchedule({ dailyBudgetUsd: Number(e.target.value) })
            }
            className="input-dark mt-1 w-full rounded-lg px-2.5 py-1.5 text-xs"
          />
        </label>

        <div className="flex flex-col justify-center gap-2 pt-1">
          <label className="flex cursor-pointer items-center gap-2 text-slate-300">
            <input
              type="checkbox"
              checked={s.notifyOnHighMatch}
              disabled={saving}
              onChange={(e) =>
                saveSchedule({ notifyOnHighMatch: e.target.checked })
              }
              className="h-3.5 w-3.5 accent-sky-500"
            />
            <span>Notify on new high matches</span>
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-slate-300">
            <input
              type="checkbox"
              checked={s.dailySummaryEnabled}
              disabled={saving}
              onChange={(e) =>
                saveSchedule({ dailySummaryEnabled: e.target.checked })
              }
              className="h-3.5 w-3.5 accent-sky-500"
            />
            <span>Email daily summary</span>
          </label>
        </div>
      </div>

      {notice && (
        <p className="mt-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
          {notice}
        </p>
      )}
      {(error || s.lastError) && (
        <p className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          {error || `Last schedule error: ${s.lastError}`}
        </p>
      )}

      {/* RECENT BACKGROUND JOBS */}
      {data.jobs.recent.length > 0 && (
        <div className="mt-4 space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Recent Queued Jobs
          </p>
          <div className="space-y-1.5">
            {data.jobs.recent.slice(0, 5).map((job) => (
              <div
                key={job.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-slate-950/60 px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-semibold text-white">
                    #{job.id} · {job.jobType}
                  </span>
                  <span className="ml-2 text-[11px] text-slate-400">
                    Attempt {job.attempts}/{job.maxAttempts}
                    {job.durationMs != null ? ` · ${(job.durationMs / 1000).toFixed(1)}s` : ""}
                  </span>
                  {job.lastError && (
                    <p className="truncate text-[11px] text-amber-300">
                      {job.lastError}
                    </p>
                  )}
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    job.status === "COMPLETED"
                      ? "bg-emerald-500/15 text-emerald-300"
                      : job.status === "FAILED"
                        ? "bg-red-500/15 text-red-300"
                        : "bg-sky-500/15 text-sky-300"
                  }`}
                >
                  {job.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
