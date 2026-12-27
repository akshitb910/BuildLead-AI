"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

type ChatMessage = {
  id: number;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
};

type WorkspaceData = {
  userName: string;
  userEmail: string;
  planName: string;
  dailyEmailLimit: number;
  dailyEmailsUsed: number;
  businesses: Array<{
    id: number;
    name: string;
    industry: string;
    location: string;
  }>;
  activeBusiness: {
    id: number;
    name: string;
    industry: string;
    location: string;
    counts: {
      opportunities: number;
      highMatches: number;
      contactsWithEmail: number;
      emailsSent: number;
      emailsDraft: number;
      emailsFailed: number;
      replies: number;
      readyDrafts: number;
    };
    schedule: {
      enabled: boolean;
      frequency: string;
      lastRunAt: string | null;
      nextRunAt: string | null;
    } | null;
    diagnostics: {
      cronSecretConfigured: boolean;
      deliveryConfigured: boolean;
      autoSendReady: boolean;
      backgroundScheduleReady: boolean;
      blockers: string[];
    };
  } | null;
};

const STARTER_PROMPTS = [
  "Why aren't my emails sending automatically right now?",
  "Analyze my top leads and tell me who to prioritize today",
  "Write a custom B2B sales pitch & WhatsApp message for my business",
  "How do I grow my B2B sales pipeline 3x this quarter?",
  "How does BuildLead AI find decision-makers and send 30-day follow-ups?",
  "How do I install BuildLead AI on my phone?",
];

function renderFormattedInline(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[12px] text-sky-300"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function FormattedMessage({ content }: { content: string }) {
  const lines = content.split("\n");
  return (
    <div className="space-y-1.5 text-sm leading-relaxed">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={idx} className="h-1" />;

        if (line.startsWith("### ") || line.startsWith("## ")) {
          const heading = line.replace(/^#{2,3}\s+/, "");
          return (
            <p key={idx} className="pt-1 text-sm font-bold text-white">
              {renderFormattedInline(heading)}
            </p>
          );
        }

        if (/^[•\-*]\s+/.test(line)) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-sky-400" />
              <p className="min-w-0 flex-1 text-slate-200">
                {renderFormattedInline(line.replace(/^[•\-*]\s+/, ""))}
              </p>
            </div>
          );
        }

        const numMatch = line.match(/^(\d+\.)\s+(.*)$/);
        if (numMatch) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="shrink-0 font-semibold text-sky-400">
                {numMatch[1]}
              </span>
              <p className="min-w-0 flex-1 text-slate-200">
                {renderFormattedInline(numMatch[2])}
              </p>
            </div>
          );
        }

        return (
          <p key={idx} className="text-slate-200">
            {renderFormattedInline(line)}
          </p>
        );
      })}
    </div>
  );
}

export default function PersonalAiChat({
  initialBusinessId,
}: {
  initialBusinessId?: number | null;
}) {
  const [selectedBusinessId, setSelectedBusinessId] = useState<number | null>(
    initialBusinessId ?? null
  );
  const [workspace, setWorkspace] = useState<WorkspaceData | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const qs = selectedBusinessId ? `?businessId=${selectedBusinessId}` : "";
        const res = await fetch(`/api/assistant${qs}`, { cache: "no-store" });
        if (!res.ok) {
          if (active) setError("Could not load Personal AI workspace.");
          return;
        }
        const data = (await res.json()) as {
          workspace: WorkspaceData;
          messages: ChatMessage[];
        };
        if (!active) return;
        setWorkspace(data.workspace);
        setMessages(data.messages);
        if (!selectedBusinessId && data.workspace.activeBusiness?.id) {
          setSelectedBusinessId(data.workspace.activeBusiness.id);
        }
        setError("");
      } catch {
        if (active) setError("Network error while loading Personal AI.");
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [selectedBusinessId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  async function sendMessage(textOverride?: string) {
    const content = (textOverride ?? input).trim();
    if (!content || sending || actionBusy) return;

    setSending(true);
    setError("");
    if (!textOverride) setInput("");

    const optimisticId = -Date.now();
    const optimisticMsg: ChatMessage = {
      id: optimisticId,
      role: "user",
      content,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticMsg]);

    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: content,
          businessId: selectedBusinessId ?? undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Personal AI could not reply right now.");
      }

      setMessages((prev) => [
        ...prev.filter((m) => m.id !== optimisticId),
        data.userMessage as ChatMessage,
        data.assistantMessage as ChatMessage,
      ]);
      if (data.workspace) {
        setWorkspace(data.workspace as WorkspaceData);
      }
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
      if (!textOverride) setInput(content);
      setError(err instanceof Error ? err.message : "Failed to send message.");
    } finally {
      setSending(false);
    }
  }

  async function triggerWorkspaceAction(action: "run_autopilot" | "enable_autosend") {
    if (actionBusy || sending || !workspace?.activeBusiness) return;
    setActionBusy(action);
    setError("");
    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          businessId: workspace.activeBusiness.id,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Action failed.");
      }
      setMessages((prev) => [
        ...prev,
        data.userMessage as ChatMessage,
        data.assistantMessage as ChatMessage,
      ]);
      if (data.workspace) {
        setWorkspace(data.workspace as WorkspaceData);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setActionBusy(null);
    }
  }

  async function handleClearChat() {
    if (sending || actionBusy) return;
    const qs = selectedBusinessId ? `?businessId=${selectedBusinessId}` : "";
    const res = await fetch(`/api/assistant${qs}`, { method: "DELETE" });
    if (res.ok) {
      setMessages([]);
    }
  }

  const activeBiz = workspace?.activeBusiness;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5 px-4 py-5 pb-24 sm:px-6 lg:flex-row lg:pb-8">
      {/* LEFT SIDEBAR: LIVE BUSINESS CONTEXT & 1-CLICK AI ACTIONS */}
      <aside className="w-full shrink-0 space-y-4 lg:w-80">
        <div className="card-elevated rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-sky-300">
              <span className="h-1.5 w-1.5 rounded-full bg-sky-400" />
              Live Workspace Connected
            </span>
            {workspace && (
              <span className="text-[11px] font-semibold text-slate-400">
                {workspace.planName}
              </span>
            )}
          </div>

          <h2 className="mt-3 text-base font-bold text-white">
            BuildLead Personal AI
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-400">
            Ask anything about your business, B2B sales strategy, outreach copy,
            leads, or BuildLead AI settings — grounded in your real live data.
          </p>

          {workspace && workspace.businesses.length > 0 && (
            <div className="mt-4">
              <label
                htmlFor="assistant-business-select"
                className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400"
              >
                Active Business Context
              </label>
              <select
                id="assistant-business-select"
                value={selectedBusinessId ?? workspace.businesses[0].id}
                onChange={(e) => {
                  setLoading(true);
                  setSelectedBusinessId(Number(e.target.value));
                }}
                className="input-dark mt-1.5 w-full rounded-xl px-3 py-2 text-xs font-semibold"
              >
                {workspace.businesses.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.industry})
                  </option>
                ))}
              </select>
            </div>
          )}

          {activeBiz && (
            <div className="mt-4 grid grid-cols-2 gap-2 text-center">
              <div className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-2.5">
                <p className="text-lg font-extrabold text-white">
                  {activeBiz.counts.emailsSent}
                </p>
                <p className="text-[10px] font-medium text-slate-400">
                  Emails Sent
                </p>
              </div>
              <div className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-2.5">
                <p className="text-lg font-extrabold text-sky-300">
                  {activeBiz.counts.opportunities}
                </p>
                <p className="text-[10px] font-medium text-slate-400">
                  Leads Found
                </p>
              </div>
              <div className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-2.5">
                <p className="text-lg font-extrabold text-emerald-300">
                  {activeBiz.counts.replies}
                </p>
                <p className="text-[10px] font-medium text-slate-400">
                  Replies
                </p>
              </div>
              <div className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-2.5">
                <p className="text-lg font-extrabold text-amber-300">
                  {workspace?.dailyEmailsUsed ?? 0}/{workspace?.dailyEmailLimit ?? 20}
                </p>
                <p className="text-[10px] font-medium text-slate-400">
                  Today&apos;s Cap
                </p>
              </div>
            </div>
          )}
        </div>

        {/* 1-CLICK AI ACTIONS */}
        {activeBiz && (
          <div className="card-elevated rounded-2xl p-4 sm:p-5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              1-Click AI Actions
            </p>
            <div className="mt-3 space-y-2">
              <button
                type="button"
                disabled={Boolean(actionBusy) || sending}
                onClick={() => triggerWorkspaceAction("run_autopilot")}
                className="btn-primary-pro flex w-full items-center justify-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                {actionBusy === "run_autopilot"
                  ? "Discovering & Sending..."
                  : "Run Discovery & Send Emails Now"}
              </button>

              {!activeBiz.diagnostics.autoSendReady && (
                <button
                  type="button"
                  disabled={Boolean(actionBusy) || sending}
                  onClick={() => triggerWorkspaceAction("enable_autosend")}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-50"
                >
                  {actionBusy === "enable_autosend"
                    ? "Enabling..."
                    : "Turn ON Auto-Send Now"}
                </button>
              )}

              <button
                type="button"
                disabled={sending || Boolean(actionBusy)}
                onClick={() =>
                  sendMessage(
                    "Check my Autopilot diagnostics and tell me step-by-step if anything is blocking 24/7 automatic email sending."
                  )
                }
                className="flex w-full items-center justify-center rounded-xl border border-white/[0.1] bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/[0.08] disabled:opacity-50"
              >
                Diagnose Auto-Send Health
              </button>
            </div>

            {activeBiz.diagnostics.blockers.length > 0 ? (
              <div className="mt-3 rounded-xl border border-amber-500/25 bg-amber-500/[0.08] p-3 text-[11px] text-amber-200">
                <p className="font-semibold">
                  {activeBiz.diagnostics.blockers.length} Autopilot Notice
                  {activeBiz.diagnostics.blockers.length === 1 ? "" : "s"}:
                </p>
                <p className="mt-1 text-amber-100/85">
                  {activeBiz.diagnostics.blockers[0]}
                </p>
              </div>
            ) : (
              <div className="mt-3 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.08] p-3 text-[11px] text-emerald-200">
                24/7 Hands-Free Autopilot is fully armed.
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap gap-2 text-xs">
          <Link
            href="/dashboard"
            className="flex-1 rounded-xl border border-white/[0.1] bg-white/[0.03] px-3 py-2 text-center font-semibold text-slate-300 transition hover:bg-white/[0.07] hover:text-white"
          >
            ← Dashboard
          </Link>
          <Link
            href="/mobile-app"
            className="flex-1 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-center font-semibold text-sky-300 transition hover:bg-sky-500/20"
          >
            Mobile App
          </Link>
        </div>
      </aside>

      {/* MAIN CONVERSATIONAL AI CHAT PANEL */}
      <section className="card-elevated flex min-h-[560px] flex-1 flex-col overflow-hidden rounded-2xl">
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-indigo-600 text-xs font-extrabold text-white shadow-md shadow-sky-500/20">
              AI
            </span>
            <div>
              <h1 className="text-sm font-bold text-white">
                BuildLead AI Personal Assistant
              </h1>
              <p className="text-[11px] text-slate-400">
                {activeBiz
                  ? `Connected to ${activeBiz.name} · Answers business & platform questions`
                  : "Business strategy, outreach copy & BuildLead AI support"}
              </p>
            </div>
          </div>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={handleClearChat}
              className="rounded-lg border border-white/[0.1] bg-white/[0.04] px-3 py-1.5 text-[11px] font-semibold text-slate-300 transition hover:bg-white/[0.08] hover:text-white"
            >
              Clear Chat
            </button>
          )}
        </div>

        {/* MESSAGES LIST */}
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-5 sm:px-6">
          {loading ? (
            <div className="flex h-full items-center justify-center text-xs text-slate-400">
              Loading your Personal AI workspace...
            </div>
          ) : messages.length === 0 ? (
            <div className="mx-auto max-w-xl py-6 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500/20 to-indigo-500/20 text-lg font-extrabold text-sky-300 ring-1 ring-sky-400/30">
                AI
              </div>
              <h2 className="mt-4 text-lg font-bold text-white">
                Hi {workspace?.userName || "there"}, what can I help you with today?
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                I know your live BuildLead AI leads, products, sent emails,
                autopilot schedule, and B2B sales goals. Ask any question below
                or tap a quick starter prompt.
              </p>

              <div className="mt-5 grid gap-2 text-left sm:grid-cols-2">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => sendMessage(prompt)}
                    className="rounded-xl border border-white/[0.09] bg-white/[0.03] px-3.5 py-2.5 text-xs font-medium text-slate-200 transition hover:border-sky-400/40 hover:bg-sky-500/10 hover:text-white"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${
                  msg.role === "user" ? "justify-end" : "justify-start"
                }`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-4 py-3 sm:max-w-[80%] ${
                    msg.role === "user"
                      ? "bg-blue-600 text-white shadow-md shadow-blue-600/20"
                      : "border border-white/[0.08] bg-slate-900/80 text-slate-100"
                  }`}
                >
                  {msg.role === "user" ? (
                    <p className="whitespace-pre-wrap text-sm leading-relaxed">
                      {msg.content}
                    </p>
                  ) : (
                    <FormattedMessage content={msg.content} />
                  )}
                </div>
              </div>
            ))
          )}

          {(sending || actionBusy) && (
            <div className="flex justify-start">
              <div className="rounded-2xl border border-white/[0.08] bg-slate-900/80 px-4 py-3 text-xs text-sky-300">
                {actionBusy === "run_autopilot"
                  ? "Running worldwide project discovery & automatic email sending..."
                  : "BuildLead Personal AI is thinking..."}
              </div>
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {error && (
          <div
            role="alert"
            className="mx-4 mb-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs text-red-200"
          >
            {error}
          </div>
        )}

        {/* CHAT COMPOSER */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage();
          }}
          className="border-t border-white/[0.08] bg-slate-950/60 p-3 sm:p-4"
        >
          <div className="flex items-end gap-2">
            <textarea
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void sendMessage();
                }
              }}
              placeholder="Ask anything about your business, leads, outreach, or BuildLead AI..."
              className="input-dark max-h-36 min-h-[46px] flex-1 resize-none rounded-xl px-3.5 py-2.5 text-sm"
            />
            <button
              type="submit"
              disabled={!input.trim() || sending || Boolean(actionBusy)}
              className="btn-primary-pro h-[46px] shrink-0 rounded-xl px-5 text-xs font-semibold text-white disabled:opacity-45"
            >
              Send
            </button>
          </div>
          <p className="mt-1.5 text-[10px] text-slate-500">
            Press Enter to send · Shift + Enter for a new line · Grounded in
            your real BuildLead AI workspace
          </p>
        </form>
      </section>
    </div>
  );
}
