"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

type AutopilotStatusData = {
  autopilot: {
    enabled: boolean;
    mode: "FULL_AUTOPILOT" | "DRAFT_AND_NOTIFY";
    autoSendAuthorized: boolean;
    frequency: "DAILY" | "WEEKLY";
    minAutopilotScore: number;
    maxProjectsPerRun: number;
    maxEmailsPerRun: number;
    deliveryConfigured: boolean;
  };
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
  deliveryConfigured: boolean;
  actions: Array<{
    opportunityId: number;
    projectName: string;
    contactEmail: string | null;
    emailStatus: "SENT" | "DRAFT" | "SKIPPED";
    note: string;
  }>;
};

export default function AutopilotControlPanel({
  businessId,
  businessName,
}: {
  businessId: number;
  businessName: string;
}) {
  const router = useRouter();
  const [status, setStatus] = useState<AutopilotStatusData | null>(null);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<RunResult | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch(`/api/businesses/${businessId}/autopilot`, {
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
  }, [businessId]);

  async function handleRunAutopilot() {
    setRunning(true);
    setError("");
    setResult(null);
    try {
      const res = await fetch(`/api/businesses/${businessId}/autopilot`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "AI Autopilot run failed");
      }
      setResult(data as RunResult);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Autopilot failed");
    } finally {
      setRunning(false);
    }
  }

  const ap = status?.autopilot;
  const lastRun = status?.recentRuns?.[0];

  return (
    <section className="card-elevated relative overflow-hidden rounded-2xl border-blue-500/30 p-6">
      <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-400 via-blue-500 to-indigo-500" />

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
              {ap?.enabled ? "Hands-Free AI Autopilot Active" : "Autopilot Paused"}
            </span>
            <span className="rounded-full border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-[11px] font-semibold text-slate-300">
              {ap?.mode === "FULL_AUTOPILOT" && ap?.autoSendAuthorized
                ? "Full Auto-Send Authorized"
                : "Auto-Draft Mode"}
            </span>
            {ap && (
              <span className="rounded-full border border-blue-500/30 bg-blue-500/10 px-2.5 py-1 text-[11px] font-semibold text-blue-300">
                {ap.frequency} · Up to {ap.maxProjectsPerRun} projects &amp;{" "}
                {ap.maxEmailsPerRun} emails / cycle
              </span>
            )}
          </div>
          <h2 className="mt-3 text-xl font-extrabold text-white">
            Autonomous Lead &amp; Outreach Engine — {businessName}
          </h2>
          <p className="mt-1 max-w-2xl text-xs leading-5 text-slate-400">
            Automatically discovers new projects, enriches budgets &amp;
            stakeholders with Gemini, finds responsible decision-maker emails
            via Firecrawl, writes custom emails per your demands, and sends
            them on autopilot.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href={`/businesses/${businessId}/emails`}
            className="rounded-xl border border-cyan-500/35 bg-cyan-500/15 px-4 py-2.5 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/25"
          >
            Outbox &amp; Email Analytics →
          </Link>
          <Link
            href="/onboarding"
            className="rounded-xl border border-slate-700/80 bg-slate-800/80 px-4 py-2.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-700/80"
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
          <strong>Email delivery note:</strong> Autopilot will discover
          projects, find responsible emails, and write custom drafts now. To
          enable direct automatic sending from BuildLead AI, add{" "}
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

      {lastRun && !result && (
        <div className="mt-4 flex flex-wrap items-center gap-4 rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-3 text-xs text-slate-300">
          <span className="font-bold text-slate-200">
            Last Autopilot Cycle (#{lastRun.id}):
          </span>
          <span>{lastRun.metadata?.projectsDiscovered ?? 0} projects found</span>
          <span>·</span>
          <span>{lastRun.metadata?.contactsFound ?? 0} emails found</span>
          <span>·</span>
          <span>{lastRun.metadata?.emailsDrafted ?? 0} custom drafts</span>
          <span>·</span>
          <span className="font-semibold text-emerald-300">
            {lastRun.metadata?.emailsSent ?? 0} sent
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
                  <Link
                    href={`/businesses/${businessId}/opportunities/${act.opportunityId}`}
                    className="truncate font-semibold text-blue-300 hover:underline"
                  >
                    {act.projectName}
                  </Link>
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
