"use client";

import BusinessHeader from "@/components/layout/BusinessHeader";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";

type QuotaMetric = {
  used: number;
  limit: number;
  remaining: number;
  percentUsed: number;
  exceeded: boolean;
};

type AnalyticsData = {
  business: {
    id: number;
    name: string;
    industry: string;
    location: string;
  };
  usage: {
    plan: string;
    periodStart: string;
    discoveryRuns: QuotaMetric;
    aiEnrichments: QuotaMetric;
    aiEmails: QuotaMetric;
    products: QuotaMetric;
  };
  pipeline: Record<string, number>;
  scores: {
    high: number;
    medium: number;
    low: number;
    unscored: number;
    averageScore: number | null;
  };
  emails: { drafts: number; sent: number };
  topSegments: Array<{ segment: string; productCount: number }>;
  integrations: {
    firecrawl: boolean;
    aiProvider: string;
    emailDelivery: boolean;
  };
  recentRuns: Array<{
    id: number;
    type: string;
    status: string;
    startedAt: string;
    completedAt: string | null;
    error: string | null;
  }>;
  auditLogs: Array<{
    id: number;
    action: string;
    entityType: string;
    entityId: number | null;
    createdAt: string;
  }>;
};

function QuotaBar({ label, metric }: { label: string; metric: QuotaMetric }) {
  const barColor =
    metric.percentUsed >= 90
      ? "bg-red-500"
      : metric.percentUsed >= 70
        ? "bg-amber-500"
        : "bg-blue-600";

  return (
    <div>
      <div className="flex items-center justify-between text-xs font-medium">
        <span className="text-slate-700">{label}</span>
        <span className="text-slate-500">
          {metric.used} / {metric.limit} ({metric.remaining} left)
        </span>
      </div>
      <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
        <div
          className={`h-full rounded-full transition-all ${barColor}`}
          style={{ width: `${metric.percentUsed}%` }}
        />
      </div>
    </div>
  );
}

export default function AnalyticsPage() {
  const params = useParams<{ businessId: string }>();
  const businessId = String(params.businessId);

  const [data, setData] = useState<AnalyticsData | null>(null);
  const [schedule, setSchedule] = useState<{
    enabled: boolean;
    frequency: "DAILY" | "WEEKLY";
    minNotifyScore: number;
    lastRunAt: string | null;
    nextRunAt: string | null;
  }>({
    enabled: false,
    frequency: "WEEKLY",
    minNotifyScore: 70,
    lastRunAt: null,
    nextRunAt: null,
  });
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [scheduleNotice, setScheduleNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [res, schedRes] = await Promise.all([
          fetch(`/api/businesses/${businessId}/analytics`, {
            cache: "no-store",
          }),
          fetch(`/api/businesses/${businessId}/schedule`, {
            cache: "no-store",
          }),
        ]);
        const json = await res.json();
        if (!active) return;
        if (!res.ok) throw new Error(json.error || "Failed to load analytics");
        setData(json as AnalyticsData);
        if (schedRes.ok) {
          const schedJson = await schedRes.json();
          if (schedJson.schedule) {
            setSchedule({
              enabled: Boolean(schedJson.schedule.enabled),
              frequency:
                schedJson.schedule.frequency === "DAILY" ? "DAILY" : "WEEKLY",
              minNotifyScore: Number(schedJson.schedule.minNotifyScore ?? 70),
              lastRunAt: schedJson.schedule.lastRunAt ?? null,
              nextRunAt: schedJson.schedule.nextRunAt ?? null,
            });
          }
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
  }, [businessId]);

  async function saveSchedule() {
    setSavingSchedule(true);
    setScheduleNotice("");
    try {
      const res = await fetch(`/api/businesses/${businessId}/schedule`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enabled: schedule.enabled,
          frequency: schedule.frequency,
          minNotifyScore: schedule.minNotifyScore,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not save schedule");
      if (json.schedule) {
        setSchedule((prev) => ({
          ...prev,
          nextRunAt: json.schedule.nextRunAt ?? null,
        }));
      }
      setScheduleNotice("Auto-discovery schedule saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save schedule");
    } finally {
      setSavingSchedule(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f5f7fb] text-slate-900">
      <BusinessHeader
        businessId={businessId}
        title="SaaS Analytics, Quotas & Audit Log"
        subtitle="Monitor lead discovery throughput, match quality, plan limits, integration status, and workspace activity."
      />

      <main className="mx-auto max-w-7xl space-y-6 px-5 py-8 sm:px-8">
        {loading && (
          <p className="py-12 text-center text-sm text-slate-500">
            Loading analytics...
          </p>
        )}

        {!loading && error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        {!loading && data && (
          <>
            {/* PLAN & USAGE QUOTAS + INTEGRATIONS */}
            <section className="grid gap-6 lg:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      Monthly Usage Quotas
                    </h2>
                    <p className="text-xs text-slate-500">
                      Billing cycle started{" "}
                      {new Date(data.usage.periodStart).toLocaleDateString(
                        "en-IN"
                      )}
                    </p>
                  </div>
                  <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">
                    {data.usage.plan} PLAN
                  </span>
                </div>

                <div className="mt-5 space-y-4">
                  <QuotaBar
                    label="Project Discovery Runs"
                    metric={data.usage.discoveryRuns}
                  />
                  <QuotaBar
                    label="AI Lead Enrichments"
                    metric={data.usage.aiEnrichments}
                  />
                  <QuotaBar
                    label="AI Outreach Emails"
                    metric={data.usage.aiEmails}
                  />
                  <QuotaBar
                    label="Catalog Products"
                    metric={data.usage.products}
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="text-base font-bold text-slate-900">
                  Platform Integrations &amp; Match Quality
                </h2>

                <div className="mt-4 space-y-2.5 text-sm">
                  <div className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-2.5">
                    <span className="font-medium text-slate-700">
                      Firecrawl Web Discovery
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        data.integrations.firecrawl
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-amber-100 text-amber-700"
                      }`}
                    >
                      {data.integrations.firecrawl
                        ? "Configured"
                        : "Set FIRECRAWL_API_KEY"}
                    </span>
                  </div>

                  <div className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-2.5">
                    <span className="font-medium text-slate-700">
                      AI Lead &amp; Email Engine
                    </span>
                    <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-bold uppercase text-blue-700">
                      {data.integrations.aiProvider === "none"
                        ? "Rule / Template Fallback"
                        : data.integrations.aiProvider}
                    </span>
                  </div>

                  <div className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-2.5">
                    <span className="font-medium text-slate-700">
                      Direct Email Delivery (Resend)
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        data.integrations.emailDelivery
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {data.integrations.emailDelivery
                        ? "Configured"
                        : "Draft + Mailto Mode"}
                    </span>
                  </div>
                </div>

                <div className="mt-5 grid grid-cols-4 gap-2 border-t border-slate-100 pt-4 text-center">
                  <div className="rounded-xl bg-emerald-50 p-2.5">
                    <p className="text-lg font-bold text-emerald-700">
                      {data.scores.high}
                    </p>
                    <p className="text-[10px] font-semibold text-emerald-700">
                      70%+ Fit
                    </p>
                  </div>
                  <div className="rounded-xl bg-blue-50 p-2.5">
                    <p className="text-lg font-bold text-blue-700">
                      {data.scores.medium}
                    </p>
                    <p className="text-[10px] font-semibold text-blue-700">
                      40–69%
                    </p>
                  </div>
                  <div className="rounded-xl bg-amber-50 p-2.5">
                    <p className="text-lg font-bold text-amber-700">
                      {data.scores.low}
                    </p>
                    <p className="text-[10px] font-semibold text-amber-700">
                      &lt;40%
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-100 p-2.5">
                    <p className="text-lg font-bold text-slate-700">
                      {data.scores.unscored}
                    </p>
                    <p className="text-[10px] font-semibold text-slate-600">
                      Unscored
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* SCHEDULED AUTO-DISCOVERY */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Scheduled Auto-Discovery &amp; High-Match Alerts
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Automatically run Firecrawl project discovery on a schedule
                    and alert you when high-fit leads appear.
                  </p>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={schedule.enabled}
                    onChange={(e) =>
                      setSchedule((s) => ({ ...s, enabled: e.target.checked }))
                    }
                    className="h-4 w-4 rounded border-slate-300 text-blue-600"
                  />
                  Enable Auto-Discovery
                </label>
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-3">
                <label className="block">
                  <span className="text-xs font-semibold text-slate-600">
                    Frequency
                  </span>
                  <select
                    value={schedule.frequency}
                    onChange={(e) =>
                      setSchedule((s) => ({
                        ...s,
                        frequency:
                          e.target.value === "DAILY" ? "DAILY" : "WEEKLY",
                      }))
                    }
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                  >
                    <option value="DAILY">Daily (6:00 AM UTC)</option>
                    <option value="WEEKLY">Weekly</option>
                  </select>
                </label>

                <label className="block">
                  <span className="text-xs font-semibold text-slate-600">
                    Alert Threshold (Min Match Score %)
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={schedule.minNotifyScore}
                    onChange={(e) =>
                      setSchedule((s) => ({
                        ...s,
                        minNotifyScore: Number(e.target.value) || 0,
                      }))
                    }
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                  />
                </label>

                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={saveSchedule}
                    disabled={savingSchedule}
                    className="w-full rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    {savingSchedule ? "Saving..." : "Save Schedule"}
                  </button>
                </div>
              </div>

              {schedule.nextRunAt && schedule.enabled && (
                <p className="mt-3 text-xs text-slate-500">
                  Next scheduled run:{" "}
                  {new Date(schedule.nextRunAt).toLocaleString("en-IN")}
                </p>
              )}

              {scheduleNotice && (
                <p
                  role="status"
                  className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700"
                >
                  {scheduleNotice}
                </p>
              )}
            </section>

            {/* RECENT AGENT RUNS & AUDIT LOG */}
            <section className="grid gap-6 lg:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="text-base font-bold text-slate-900">
                  Recent Discovery Runs
                </h2>
                {data.recentRuns.length === 0 ? (
                  <p className="mt-4 text-sm text-slate-500">
                    No automated discovery runs recorded yet.
                  </p>
                ) : (
                  <div className="mt-4 space-y-2">
                    {data.recentRuns.map((run) => (
                      <div
                        key={run.id}
                        className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-slate-800">
                            Run #{run.id} · {run.type}
                          </p>
                          <p className="text-slate-400">
                            {new Date(run.startedAt).toLocaleString("en-IN")}
                          </p>
                          {run.error && (
                            <p className="mt-0.5 text-red-600">{run.error}</p>
                          )}
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-0.5 font-bold ${
                            run.status === "COMPLETED"
                              ? "bg-emerald-100 text-emerald-700"
                              : run.status === "FAILED"
                                ? "bg-red-100 text-red-700"
                                : "bg-blue-100 text-blue-700"
                          }`}
                        >
                          {run.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="text-base font-bold text-slate-900">
                  Workspace Audit Log
                </h2>
                {data.auditLogs.length === 0 ? (
                  <p className="mt-4 text-sm text-slate-500">
                    No activity logged yet.
                  </p>
                ) : (
                  <div className="mt-4 max-h-72 space-y-2 overflow-y-auto">
                    {data.auditLogs.map((log) => (
                      <div
                        key={log.id}
                        className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2 text-xs"
                      >
                        <span className="font-semibold text-slate-700">
                          {log.action.replaceAll("_", " ")}
                        </span>
                        <span className="text-slate-400">
                          {new Date(log.createdAt).toLocaleString("en-IN")}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
