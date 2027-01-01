"use client";

import {
  CheckCircle2,
  Loader2,
  Mail,
  Pause,
  Play,
  Radar,
  Sparkles,
  Users,
  Zap,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function HandsFreeAutopilotBanner({
  businessId,
  businessName,
  initialEnabled,
  initialAutoSend,
  emailsSentToday,
  dailyEmailLimit,
  lastSuccessAt,
}: {
  businessId: number;
  businessName: string;
  initialEnabled: boolean;
  initialAutoSend: boolean;
  emailsSentToday: number;
  dailyEmailLimit: number;
  lastSuccessAt: string | null;
}) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(initialEnabled);
  const [autoSend, setAutoSend] = useState(initialAutoSend);
  const [saving, setSaving] = useState(false);
  const [runningNow, setRunningNow] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function updateHandsFree(nextEnabled: boolean, nextAutoSend: boolean) {
    if (saving) return;
    setSaving(true);
    setError("");
    setMessage("");

    try {
      const [schedRes, bizRes] = await Promise.all([
        fetch(`/api/businesses/${businessId}/schedule`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            enabled: nextEnabled,
            intervalMinutes: 30,
          }),
        }),
        fetch(`/api/businesses/${businessId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            blueprint: {
              autopilotEnabled: nextEnabled,
              autopilotMode: nextAutoSend
                ? "FULL_AUTOPILOT"
                : "DRAFT_AND_NOTIFY",
              autoSendAuthorized: nextAutoSend,
              followUpEnabled: true,
              followUpDurationDays: 30,
              followUpIntervalDays: 1,
              stopOnReply: true,
            },
          }),
        }),
      ]);

      if (!schedRes.ok || !bizRes.ok) {
        throw new Error("Could not update hands-free settings.");
      }

      setEnabled(nextEnabled);
      setAutoSend(nextAutoSend);
      setMessage(
        !nextEnabled
          ? "Autopilot paused. You can turn it back on anytime."
          : nextAutoSend
            ? "100% Hands-Free Mode is ON. BuildLead AI now discovers projects, finds decision-maker emails, sends emails, and runs 30-day follow-ups automatically—even when you close this page."
            : "Automatic discovery is ON (Drafts mode). New projects and contacts will appear automatically and email drafts will wait for your approval."
      );
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save changes.");
    } finally {
      setSaving(false);
    }
  }

  async function handleRunNow() {
    if (runningNow) return;
    setRunningNow(true);
    setError("");
    setMessage("");
    try {
      const res = await fetch(`/api/businesses/${businessId}/autopilot`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enableAutoSend: autoSend,
          confirmed: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Could not run autopilot right now.");
      }
      const s = data.summary || data;
      const discovered = Number(s?.projectsDiscovered ?? 0);
      const sent =
        Number(s?.emailsSent ?? 0) +
        Number(s?.draftsSweptSent ?? 0) +
        Number(s?.followUpsSent ?? 0);
      const drafted = Number(s?.emailsDrafted ?? 0);
      setMessage(
        `Cycle complete: ${discovered} project${discovered === 1 ? "" : "s"} discovered, ${sent} email${sent === 1 ? "" : "s"} sent, ${drafted} draft${drafted === 1 ? "" : "s"} prepared.`
      );
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Run failed.");
    } finally {
      setRunningNow(false);
    }
  }

  const steps = [
    {
      label: "1. Business Registered",
      active: true,
      detail: businessName,
      Icon: CheckCircle2,
    },
    {
      label: "2. Finding Projects",
      active: enabled,
      detail: enabled ? "Auto every 30 min" : "Paused",
      Icon: Radar,
    },
    {
      label: "3. Finding Emails",
      active: enabled,
      detail: enabled ? "Decision-makers auto" : "Paused",
      Icon: Users,
    },
    {
      label: "4. Sending + 30d Follow-Up",
      active: enabled && autoSend,
      detail: !enabled
        ? "Paused"
        : autoSend
          ? `${emailsSentToday}/${dailyEmailLimit} sent today`
          : "Saving drafts",
      Icon: Mail,
    },
  ];

  return (
    <section className="ai-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                enabled
                  ? "border-[#34D399]/35 bg-[#34D399]/10 text-[#6EE7B7]"
                  : "border-[#263247] bg-[#0D1220] text-[#A1AEC2]"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  enabled ? "bg-[#34D399]" : "bg-[#718096]"
                }`}
              />
              {enabled
                ? autoSend
                  ? "Hands-Free Autopilot ON"
                  : "Auto-Discovery ON (Drafts Mode)"
                : "Autopilot Paused"}
            </span>
            {lastSuccessAt && (
              <span className="text-[11px] text-[#718096]">
                Last automatic run:{" "}
                {new Date(lastSuccessAt).toLocaleString([], {
                  month: "short",
                  day: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            )}
          </div>

          <h2 className="mt-2.5 text-lg font-semibold text-[#F1F5F9]">
            Set Once, Runs Automatically Every Day
          </h2>
          <p className="mt-1 text-xs leading-5 text-[#A1AEC2]">
            {enabled && autoSend
              ? "You don't need to open this page. Every 30 minutes BuildLead AI finds new projects, finds decision-maker emails, sends tailored outreach, and sends daily 30-day follow-ups until prospects reply."
              : enabled
                ? "BuildLead AI is automatically discovering projects and contacts every 30 minutes. Switch to Full Hands-Free below if you also want emails & 30-day follow-ups sent automatically."
                : "Turn ON Hands-Free Autopilot below so BuildLead AI discovers projects, finds contacts, and follows up automatically without you lifting a finger."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={saving}
            onClick={() => updateHandsFree(!enabled, enabled ? autoSend : true)}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition disabled:opacity-50 ${
              enabled
                ? "btn-secondary"
                : "btn-primary"
            }`}
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : enabled ? (
              <Pause className="h-3.5 w-3.5" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
            {enabled ? "Pause Autopilot" : "Turn ON Hands-Free"}
          </button>

          <button
            type="button"
            disabled={runningNow}
            onClick={handleRunNow}
            className="btn-primary px-4 py-2.5 text-xs disabled:opacity-50"
          >
            {runningNow ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Zap className="h-3.5 w-3.5" />
            )}
            {runningNow ? "Running..." : "Run Now"}
          </button>
        </div>
      </div>

      {/* SIMPLE 2-MODE SELECTOR */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={saving}
          onClick={() => updateHandsFree(true, true)}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
            enabled && autoSend
              ? "border-[#5B8CFF]/50 bg-[#5B8CFF]/15 text-[#93C5FD]"
              : "border-[#263247] bg-[#0D1220] text-[#A1AEC2] hover:text-[#F1F5F9]"
          }`}
        >
          <Sparkles className="h-3.5 w-3.5 text-[#8B5CF6]" />
          Full Hands-Free (Auto-Send + 30-Day Follow-Ups)
        </button>

        <button
          type="button"
          disabled={saving}
          onClick={() => updateHandsFree(true, false)}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
            enabled && !autoSend
              ? "border-[#5B8CFF]/50 bg-[#5B8CFF]/15 text-[#93C5FD]"
              : "border-[#263247] bg-[#0D1220] text-[#A1AEC2] hover:text-[#F1F5F9]"
          }`}
        >
          Save Drafts for Manual Review
        </button>
      </div>

      {/* 4-STEP PLAIN-ENGLISH AUTOMATION PIPELINE */}
      <div className="mt-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {steps.map((step) => {
          const Icon = step.Icon;
          return (
            <div
              key={step.label}
              className="rounded-xl border border-[#263247] bg-[#0D1220]/90 px-3.5 py-3"
            >
              <div className="flex items-center justify-between gap-2">
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    step.active ? "text-[#34D399]" : "text-[#718096]"
                  }`}
                />
                <span
                  className={`text-[10px] font-semibold uppercase tracking-wider ${
                    step.active ? "text-[#34D399]" : "text-[#718096]"
                  }`}
                >
                  {step.active ? "Active" : "Off"}
                </span>
              </div>
              <p className="mt-2 text-xs font-semibold text-[#F1F5F9]">
                {step.label}
              </p>
              <p className="mt-0.5 truncate text-[11px] text-[#A1AEC2]">
                {step.detail}
              </p>
            </div>
          );
        })}
      </div>

      {message && (
        <p className="mt-3 rounded-lg border border-[#34D399]/30 bg-[#34D399]/10 px-3.5 py-2 text-xs text-[#6EE7B7]">
          {message}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="mt-3 rounded-lg border border-[#FB7185]/35 bg-[#FB7185]/10 px-3.5 py-2 text-xs text-[#FDA4AF]"
        >
          {error}
        </p>
      )}
    </section>
  );
}
