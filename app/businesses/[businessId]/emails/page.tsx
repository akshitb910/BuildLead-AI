"use client";

import BusinessHeader from "@/components/layout/BusinessHeader";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";

type ReplyRecord = {
  id: number;
  fromEmail: string;
  subject: string | null;
  body: string;
  receivedAt: string;
  classification: string | null;
};

type EmailRecord = {
  id: number;
  opportunityId: number | null;
  toEmail: string;
  subject: string;
  body: string;
  status: string;
  messageId: string | null;
  sentAt: string | null;
  createdAt: string;
  projectName: string | null;
  projectLocation: string | null;
  relevanceScore: number | null;
  opportunityStatus: string | null;
  organizationName: string | null;
  contactName: string | null;
  contactRole: string | null;
  sequenceStep: number;
  dayNumber: number;
  isFollowUp: boolean;
  replies: ReplyRecord[];
};

type SequenceLead = {
  opportunityId: number;
  projectName: string;
  organizationName: string | null;
  contactName: string | null;
  toEmail: string;
  opportunityStatus: string;
  sentCount: number;
  draftCount: number;
  replyCount: number;
  firstSentAt: string | null;
  lastSentAt: string | null;
  dayNumber: number;
  durationDays: number;
  sequenceState: "ACTIVE" | "REPLIED" | "COMPLETED" | "DRAFT_ONLY";
  nextFollowUpAt: string | null;
};

type DailyPoint = {
  date: string;
  sent: number;
  drafts: number;
  replies: number;
};

type EmailsBoardData = {
  plan?: "FREE" | "PRO" | "ENTERPRISE";
  planLimits?: {
    tier: "FREE" | "PRO" | "ENTERPRISE";
    displayName: string;
    dailyEmailLimit: number;
    maxBusinesses: number;
  };
  dailyQuota?: {
    used: number;
    limit: number;
    remaining: number;
    percentUsed: number;
    exceeded: boolean;
  };
  senderProfile?: {
    officialEmail: string | null;
    emailVerified: boolean;
    mobileNumber: string | null;
    mobileVerified: boolean;
    fullyVerified: boolean;
  } | null;
  senderDomain?: {
    officialEmail: string | null;
    deliveryMode: "DIRECT_OFFICIAL" | "VERIFIED_RELAY_WITH_REPLY_TO";
    domainVerifiedInResend: boolean;
    explanation: string;
  };
  delivery: {
    configured: boolean;
    provider: string;
    apiKeySet: boolean;
    fromAddressSet: boolean;
  };
  sequenceConfig: {
    enabled: boolean;
    durationDays: number;
    intervalDays: number;
    stopOnReply: boolean;
    autopilotMode: string;
    autoSendAuthorized: boolean;
  };
  summary: {
    totalEmails: number;
    totalSent: number;
    totalDrafts: number;
    readyDraftsCount?: number;
    missingRecipientDraftsCount?: number;
    totalReplies: number;
    repliedLeads: number;
    contactedLeads: number;
    replyRatePercent: number;
    uniqueRecipients: number;
    activeSequences: number;
    completedSequences: number;
  };
  dailySeries: DailyPoint[];
  sequences: SequenceLead[];
  emails: EmailRecord[];
};

export default function EmailsAnalyticsBoardPage() {
  const params = useParams<{ businessId: string }>();
  const businessId = String(params.businessId);

  const [data, setData] = useState<EmailsBoardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [filterTab, setFilterTab] = useState<
    "ALL" | "SENT" | "DRAFT" | "REPLIED" | "FOLLOW_UP"
  >("ALL");
  const [search, setSearch] = useState("");
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Reply logging drawer per email
  const [replyTargetId, setReplyTargetId] = useState<number | null>(null);
  const [replyText, setReplyText] = useState("");
  const [replyClass, setReplyClass] = useState("INTERESTED");

  const reload = useCallback(async () => {
    try {
      const res = await fetch(`/api/businesses/${businessId}/emails`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load email board");
      setData(json as EmailsBoardData);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }, [businessId]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch(`/api/businesses/${businessId}/emails`, {
          cache: "no-store",
        });
        const json = await res.json();
        if (!active) return;
        if (!res.ok) {
          throw new Error(json.error || "Failed to load email board");
        }
        setData(json as EmailsBoardData);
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

  async function handleRunFollowUps() {
    setBusyAction("followups");
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/businesses/${businessId}/emails`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "run_followups" }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Follow-up run failed");
      setNotice(
        `30-Day Follow-Up Check complete: ${json.followUpsSent} sent, ${json.followUpsGenerated} generated, ${json.stoppedByReply} already replied (auto-stopped), ${json.waitingInterval} waiting for next daily slot.`
      );
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Follow-up failed");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSendAllReady() {
    if (
      !window.confirm(
        "Send all unsent drafts live now?\n\nBuildLead AI will send every ready draft from your official sender email AND automatically find missing recipient emails for pending drafts, then send them live!"
      )
    ) {
      return;
    }
    setBusyAction("send_all");
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/businesses/${businessId}/emails`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "auto_find_and_send_drafts",
          confirmed: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Batch send failed");
      setNotice(
        `Sent ${json.sentCount} email${json.sentCount === 1 ? "" : "s"} live${
          json.enrichedAndSent
            ? ` (${json.enrichedAndSent} recipient email${json.enrichedAndSent === 1 ? "" : "s"} auto-found & sent)`
            : ""
        }.${
          json.errors?.length ? ` Notes: ${json.errors.slice(0, 2).join(" | ")}` : ""
        }`
      );
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Batch send failed");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSendSingle(email: EmailRecord) {
    if (
      !window.confirm(
        `Approve and send this email to ${email.toEmail}?\n\nSubject: ${email.subject}`
      )
    ) {
      return;
    }
    setBusyAction(`send-${email.id}`);
    setError("");
    setNotice("");
    try {
      const res = await fetch(
        `/api/businesses/${businessId}/emails/${email.id}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ confirmed: true }),
        }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Send failed");
      setNotice(`Email #${email.id} sent to ${email.toEmail}!`);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send email");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleLogReply(event: FormEvent, email: EmailRecord) {
    event.preventDefault();
    setBusyAction(`reply-${email.id}`);
    setError("");
    setNotice("");
    try {
      const res = await fetch(
        `/api/businesses/${businessId}/emails/${email.id}/reply`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fromEmail: email.toEmail,
            replyBody: replyText.trim(),
            classification: replyClass,
          }),
        }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to log reply");
      setReplyTargetId(null);
      setReplyText("");
      setNotice(
        `Reply recorded for ${email.toEmail} — 30-day daily follow-ups automatically stopped!`
      );
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to log reply");
    } finally {
      setBusyAction(null);
    }
  }

  const filteredEmails = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.emails.filter((e) => {
      if (filterTab === "SENT" && e.status !== "SENT") return false;
      if (filterTab === "DRAFT" && e.status !== "DRAFT") return false;
      if (
        filterTab === "REPLIED" &&
        e.replies.length === 0 &&
        e.opportunityStatus !== "REPLIED"
      ) {
        return false;
      }
      if (filterTab === "FOLLOW_UP" && !e.isFollowUp) return false;
      if (!q) return true;
      return [
        e.toEmail,
        e.subject,
        e.body,
        e.projectName,
        e.organizationName,
        e.contactName,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [data, filterTab, search]);

  const maxDailyCount = useMemo(() => {
    if (!data) return 1;
    return Math.max(
      1,
      ...data.dailySeries.map((d) => d.sent + d.drafts + d.replies)
    );
  }, [data]);

  return (
    <div className="min-h-screen text-slate-100">
      <BusinessHeader
        businessId={businessId}
        title="Sent Emails & Replies"
        subtitle="Track every sent email, client reply, 30-day follow-up progress, and send any unsent drafts live in one click."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleRunFollowUps}
              disabled={busyAction !== null}
              className="rounded-xl border border-cyan-500/35 bg-cyan-500/15 px-4 py-2.5 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/25 disabled:opacity-50"
            >
              {busyAction === "followups"
                ? "Running Follow-Ups..."
                : "Run Daily Follow-Ups"}
            </button>
            <button
              type="button"
              onClick={handleSendAllReady}
              disabled={busyAction !== null}
              className="rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2.5 text-xs font-bold text-white shadow-md shadow-emerald-600/25 transition hover:from-emerald-500 hover:to-teal-500 disabled:opacity-50"
            >
              {busyAction === "send_all"
                ? "Finding Emails & Sending..."
                : `Find Emails & Send All Drafts${data?.summary.totalDrafts ? ` (${data.summary.totalDrafts})` : ""}`}
            </button>
          </div>
        }
      />

      <main className="mx-auto max-w-7xl space-y-6 px-5 py-8 sm:px-8">
        {loading && (
          <p className="py-12 text-center text-sm text-slate-400">
            Loading email outbox &amp; analytics...
          </p>
        )}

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

        {!loading && data && (
          <>
            {/* LIVE DELIVERY DIAGNOSTIC BANNER */}
            {!data.delivery.configured ? (
              <section className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="max-w-3xl">
                    <p className="text-xs font-bold uppercase tracking-wider text-amber-300">
                      Action Needed for Live Sending
                    </p>
                    <h2 className="mt-1 text-lg font-bold text-white">
                      Connect your Resend API Key &amp; Sender Email to send live emails automatically
                    </h2>
                    <p className="mt-1.5 text-xs leading-5 text-amber-100/90">
                      Add{" "}
                      <code className="rounded bg-slate-900 px-1.5 py-0.5 text-amber-300">
                        RESEND_API_KEY
                      </code>{" "}
                      ({data.delivery.apiKeySet ? "✓ Set" : "✗ Missing"}) and{" "}
                      <code className="rounded bg-slate-900 px-1.5 py-0.5 text-amber-300">
                        EMAIL_FROM
                      </code>{" "}
                      ({data.delivery.fromAddressSet ? "✓ Set" : "✗ Missing"})
                      in Vercel → Environment Variables and redeploy.
                    </p>
                  </div>
                  <Link
                    href={`/onboarding?businessId=${businessId}`}
                    className="shrink-0 rounded-xl border border-amber-400/40 bg-slate-900/80 px-4 py-2 text-xs font-semibold text-amber-200 hover:bg-slate-800"
                  >
                    Autopilot Settings →
                  </Link>
                </div>
              </section>
            ) : (
              <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-5 py-3.5 text-xs text-emerald-200">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
                  <strong>Live Delivery Active</strong>
                  {data.senderProfile?.fullyVerified &&
                  data.senderProfile.officialEmail ? (
                    <>
                      <span>·</span>
                      <span>
                        Official Sender:{" "}
                        <strong className="text-white">
                          {data.senderProfile.officialEmail}
                        </strong>{" "}
                        (
                        {data.senderDomain?.domainVerifiedInResend
                          ? "Direct From"
                          : "Verified Relay + Direct Reply-To"}
                        )
                      </span>
                    </>
                  ) : (
                    <>
                      <span>·</span>
                      <Link
                        href="/dashboard"
                        className="font-bold text-amber-300 underline"
                      >
                        Verify Official Sender Email &amp; Mobile →
                      </Link>
                    </>
                  )}
                </div>
                {data.dailyQuota && data.planLimits && (
                  <div className="flex items-center gap-3">
                    <span className="rounded-full border border-emerald-400/35 bg-slate-950/60 px-3 py-1 font-bold text-emerald-200">
                      {data.planLimits.displayName}: {data.dailyQuota.used}/
                      {data.dailyQuota.limit} sent today
                    </span>
                    <Link
                      href={`/businesses/${businessId}/billing`}
                      className="font-semibold text-cyan-300 hover:underline"
                    >
                      Upgrade →
                    </Link>
                  </div>
                )}
              </section>
            )}

            {/* EXECUTIVE EMAIL KPI CARDS */}
            <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {[
                {
                  label: "Total Emails Sent",
                  value: data.summary.totalSent,
                  sub: `${data.summary.totalEmails} total generated`,
                  bar: "from-emerald-400 to-teal-500",
                },
                {
                  label: "Replied / Reverted",
                  value: data.summary.repliedLeads,
                  sub: `${data.summary.replyRatePercent}% reply rate (${data.summary.totalReplies} replies)`,
                  bar: "from-blue-500 to-cyan-400",
                },
                {
                  label: "Active 30-Day Sequences",
                  value: data.summary.activeSequences,
                  sub: `${data.summary.completedSequences} completed 30 days`,
                  bar: "from-violet-500 to-fuchsia-500",
                },
                {
                  label: "Ready Drafts",
                  value: data.summary.totalDrafts,
                  sub: "Customized & ready to send",
                  bar: "from-amber-400 to-orange-500",
                },
                {
                  label: "Unique Recipients",
                  value: data.summary.uniqueRecipients,
                  sub: `${data.summary.contactedLeads} leads contacted`,
                  bar: "from-indigo-500 to-blue-500",
                },
              ].map((kpi) => (
                <div
                  key={kpi.label}
                  className="card-elevated relative overflow-hidden rounded-2xl p-5"
                >
                  <div
                    className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${kpi.bar}`}
                  />
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    {kpi.label}
                  </p>
                  <p className="mt-2.5 text-3xl font-extrabold text-white">
                    {kpi.value}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">{kpi.sub}</p>
                </div>
              ))}
            </section>

            {/* 14-DAY SEND & REPLY ACTIVITY CHART + 30-DAY SEQUENCE TRACKER */}
            <section className="grid gap-6 lg:grid-cols-12">
              <div className="card-elevated rounded-2xl p-6 lg:col-span-5">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-bold text-white">
                      14-Day Email &amp; Reply Volume
                    </h2>
                    <p className="text-xs text-slate-400">
                      Daily sent emails, drafts generated, and replies received
                    </p>
                  </div>
                </div>

                <div className="mt-6 flex h-44 items-end gap-1.5">
                  {data.dailySeries.map((day) => {
                    const sentH = Math.round((day.sent / maxDailyCount) * 100);
                    const draftH = Math.round(
                      (day.drafts / maxDailyCount) * 100
                    );
                    const replyH = Math.round(
                      (day.replies / maxDailyCount) * 100
                    );
                    return (
                      <div
                        key={day.date}
                        className="group flex flex-1 flex-col items-center gap-1"
                        title={`${day.date}: ${day.sent} sent, ${day.drafts} drafts, ${day.replies} replies`}
                      >
                        <div className="flex h-36 w-full flex-col justify-end gap-0.5 rounded-t-md bg-slate-900/70 p-0.5">
                          {replyH > 0 && (
                            <div
                              className="w-full rounded-sm bg-cyan-400"
                              style={{ height: `${Math.max(8, replyH)}%` }}
                            />
                          )}
                          {sentH > 0 && (
                            <div
                              className="w-full rounded-sm bg-emerald-500"
                              style={{ height: `${Math.max(8, sentH)}%` }}
                            />
                          )}
                          {draftH > 0 && (
                            <div
                              className="w-full rounded-sm bg-amber-400/80"
                              style={{ height: `${Math.max(8, draftH)}%` }}
                            />
                          )}
                        </div>
                        <span className="text-[9px] text-slate-500">
                          {day.date.slice(8)}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-4 flex flex-wrap gap-4 border-t border-slate-800 pt-3 text-xs text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
                    Sent
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-cyan-400" />
                    Replied
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-amber-400/80" />
                    Drafts
                  </span>
                </div>
              </div>

              {/* 30-DAY FOLLOW-UP SEQUENCE TRACKER */}
              <div className="card-elevated rounded-2xl p-6 lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-white">
                      30-Day Daily Follow-Up Sequence Tracker
                    </h2>
                    <p className="text-xs text-slate-400">
                      Every contacted lead receives a daily AI follow-up until
                      Day {data.sequenceConfig.durationDays} or until they
                      reply.
                    </p>
                  </div>
                </div>

                {data.sequences.length === 0 ? (
                  <p className="mt-6 text-center text-sm text-slate-400">
                    No leads in email sequence yet. Run AI Autopilot from the
                    Dashboard to start contacting clients.
                  </p>
                ) : (
                  <div className="mt-4 max-h-64 space-y-2.5 overflow-y-auto pr-1">
                    {data.sequences.map((seq) => {
                      const pct = Math.min(
                        100,
                        Math.round(
                          (seq.sentCount / Math.max(1, seq.durationDays)) * 100
                        )
                      );
                      const badgeStyle =
                        seq.sequenceState === "REPLIED"
                          ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-300"
                          : seq.sequenceState === "ACTIVE"
                            ? "border-cyan-500/30 bg-cyan-500/15 text-cyan-300"
                            : seq.sequenceState === "COMPLETED"
                              ? "border-slate-700 bg-slate-800 text-slate-300"
                              : "border-amber-500/30 bg-amber-500/15 text-amber-300";

                      return (
                        <div
                          key={seq.opportunityId}
                          className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0">
                              <Link
                                href={`/businesses/${businessId}/opportunities/${seq.opportunityId}`}
                                className="truncate text-sm font-bold text-white hover:text-blue-400"
                              >
                                {seq.projectName}
                              </Link>
                              <p className="text-xs text-slate-400">
                                {seq.organizationName || "Target Client"} ·{" "}
                                <span className="text-cyan-300">
                                  {seq.toEmail}
                                </span>
                              </p>
                            </div>
                            <span
                              className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${badgeStyle}`}
                            >
                              {seq.sequenceState === "REPLIED"
                                ? "REPLIED · STOPPED"
                                : seq.sequenceState === "ACTIVE"
                                  ? `DAY ${seq.dayNumber} / ${seq.durationDays} ACTIVE`
                                  : seq.sequenceState === "COMPLETED"
                                    ? "30 DAYS DONE"
                                    : `${seq.draftCount} DRAFT`}
                            </span>
                          </div>

                          <div className="mt-2.5 flex items-center gap-3">
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                              <div
                                className={`h-full rounded-full ${
                                  seq.sequenceState === "REPLIED"
                                    ? "bg-emerald-400"
                                    : "bg-gradient-to-r from-blue-500 to-cyan-400"
                                }`}
                                style={{ width: `${Math.max(4, pct)}%` }}
                              />
                            </div>
                            <span className="text-[11px] font-semibold text-slate-400">
                              {seq.sentCount} sent · {seq.replyCount} replies
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>

            {/* COMPLETE FULL-COPY EMAIL ARCHIVE & REPLY LOG */}
            <section className="card-elevated rounded-2xl p-6">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
                <div>
                  <h2 className="text-lg font-extrabold text-white">
                    Complete Email Archive &amp; Full Copy Inspector (
                    {filteredEmails.length})
                  </h2>
                  <p className="text-xs text-slate-400">
                    Read the full verbatim copy of every email sent or drafted,
                    send drafts, or log a receiver reply to stop daily
                    follow-ups.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      ["ALL", "All"],
                      ["SENT", "Sent"],
                      ["DRAFT", "Drafts"],
                      ["REPLIED", "Replied"],
                      ["FOLLOW_UP", "Follow-Ups"],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setFilterTab(val)}
                      className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                        filterTab === val
                          ? "bg-[#5B8CFF]/20 text-[#93C5FD] ring-1 ring-inset ring-[#5B8CFF]/40"
                          : "border border-[#263247] bg-[#0D1220] text-[#A1AEC2] hover:text-[#F1F5F9]"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-4">
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by recipient email, subject, email body text, company, or project..."
                  className="field-input w-full px-4 py-2.5 text-sm"
                />
              </div>

              {filteredEmails.length === 0 ? (
                <div className="mt-6 rounded-xl border border-dashed border-[#263247] p-10 text-center">
                  <p className="font-semibold text-[#F1F5F9]">
                    No emails match this filter yet
                  </p>
                  <p className="mt-1 text-xs text-[#A1AEC2]">
                    Run AI Autopilot from your Dashboard or open an Opportunity
                    to generate and send customized emails.
                  </p>
                </div>
              ) : (
                <div className="mt-5 space-y-4">
                  {filteredEmails.map((email) => {
                    const lowerTo = (email.toEmail || "").trim().toLowerCase();
                    const isMissingEmail =
                      !lowerTo ||
                      !lowerTo.includes("@") ||
                      lowerTo === "recipient@example.com";
                    const isBlockedNonBuyer =
                      !isMissingEmail &&
                      (/^(careers?|jobs?|hr|recruit\w*|talent|hiring|support|helpdesk|noreply|no-reply|privacy|legal|press|media|editor\w*|billing|accounts)[.\-_@]/i.test(
                        lowerTo
                      ) ||
                        /@(.*\.)?(opengov|projectstoday|tendersontime|indiamart|justdial|reuters|bloomberg|indiatimes|moneycontrol|livemint)\./i.test(
                          lowerTo
                        ));
                    const draftReason =
                      email.status !== "DRAFT"
                        ? null
                        : isMissingEmail
                          ? {
                              label: "Waiting: Missing contact email",
                              cls: "border-[#FBBF24]/35 bg-[#FBBF24]/10 text-[#FDE68A]",
                            }
                          : isBlockedNonBuyer
                            ? {
                                label: "Blocked: HR / directory inbox",
                                cls: "border-[#FB7185]/35 bg-[#FB7185]/10 text-[#FDA4AF]",
                              }
                            : {
                                label: "Ready for next auto-send",
                                cls: "border-[#2DD4BF]/35 bg-[#2DD4BF]/10 text-[#5EEAD4]",
                              };

                    return (
                    <article
                      key={email.id}
                      className="rounded-xl border border-[#263247] bg-[#0D1220] p-5"
                    >
                      {/* Email Header Metadata */}
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#263247]/80 pb-3.5">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                                email.status === "SENT"
                                  ? "border border-[#34D399]/35 bg-[#34D399]/10 text-[#6EE7B7]"
                                  : "border border-[#FBBF24]/35 bg-[#FBBF24]/10 text-[#FDE68A]"
                              }`}
                            >
                              {email.status}
                            </span>
                            {draftReason && (
                              <span
                                className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${draftReason.cls}`}
                              >
                                {draftReason.label}
                              </span>
                            )}
                            <span className="rounded-full border border-[#5B8CFF]/35 bg-[#5B8CFF]/10 px-2.5 py-0.5 text-[10px] font-bold text-[#93C5FD]">
                              {email.isFollowUp
                                ? `Follow-Up #${email.sequenceStep} · Day ${email.dayNumber}`
                                : "Initial Outreach · Day 1"}
                            </span>
                            {email.replies.length > 0 && (
                              <span className="rounded-full border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-0.5 text-[10px] font-bold text-cyan-200">
                                ✓ REPLIED ({email.replies.length})
                              </span>
                            )}
                            <span className="text-[11px] text-slate-400">
                              {email.sentAt
                                ? `Sent ${new Date(email.sentAt).toLocaleString("en-IN")}`
                                : `Created ${new Date(email.createdAt).toLocaleString("en-IN")}`}
                            </span>
                          </div>

                          <h3 className="mt-2 text-base font-bold text-white">
                            Subject: {email.subject}
                          </h3>

                          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400">
                            <span>
                              To:{" "}
                              <strong className="text-cyan-300">
                                {email.toEmail}
                              </strong>
                            </span>
                            {email.contactName && (
                              <span>
                                Recipient: {email.contactName}
                                {email.contactRole ? ` (${email.contactRole})` : ""}
                              </span>
                            )}
                            {email.organizationName && (
                              <span>Company: {email.organizationName}</span>
                            )}
                            {email.opportunityId && email.projectName && (
                              <Link
                                href={`/businesses/${businessId}/opportunities/${email.opportunityId}`}
                                className="font-semibold text-blue-400 hover:underline"
                              >
                                Lead: {email.projectName} →
                              </Link>
                            )}
                            {email.messageId && (
                              <span className="font-mono text-[10px] text-slate-500">
                                ID: {email.messageId}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(
                                `To: ${email.toEmail}\nSubject: ${email.subject}\n\n${email.body}`
                              );
                              setNotice("Copied complete email copy to clipboard.");
                            }}
                            className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
                          >
                            Copy Full Mail
                          </button>
                          <a
                            href={`mailto:${encodeURIComponent(
                              email.toEmail
                            )}?subject=${encodeURIComponent(
                              email.subject
                            )}&body=${encodeURIComponent(email.body)}`}
                            className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
                          >
                            Open in Mail App ↗
                          </a>
                          {email.status === "DRAFT" && (
                            <button
                              type="button"
                              disabled={busyAction === `send-${email.id}`}
                              onClick={() => handleSendSingle(email)}
                              className="rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 px-3 py-1.5 text-xs font-bold text-white hover:brightness-110 disabled:opacity-50"
                            >
                              {busyAction === `send-${email.id}`
                                ? "Sending..."
                                : "Send Now"}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setReplyTargetId((prev) =>
                                prev === email.id ? null : email.id
                              )
                            }
                            className="rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/20"
                          >
                            {replyTargetId === email.id
                              ? "Cancel"
                              : "Log Reply (Stop 30d)"}
                          </button>
                        </div>
                      </div>

                      {/* COMPLETE VERBATIM EMAIL COPY */}
                      <div className="mt-3.5 rounded-xl border border-slate-800 bg-[#070c17] p-4">
                        <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          Complete Email Copy
                        </p>
                        <pre className="whitespace-pre-wrap font-sans text-sm leading-6 text-slate-200">
                          {email.body}
                        </pre>
                      </div>

                      {/* LOGGED RECEIVER REPLIES */}
                      {email.replies.length > 0 && (
                        <div className="mt-3 space-y-2">
                          {email.replies.map((rep) => (
                            <div
                              key={rep.id}
                              className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                <span className="font-bold text-emerald-300">
                                  Receiver Reply from {rep.fromEmail}
                                  {rep.classification
                                    ? ` · ${rep.classification}`
                                    : ""}
                                </span>
                                <span className="text-emerald-200/70">
                                  {new Date(rep.receivedAt).toLocaleString(
                                    "en-IN"
                                  )}
                                </span>
                              </div>
                              <p className="mt-1.5 whitespace-pre-wrap text-xs leading-5 text-emerald-100">
                                {rep.body}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* LOG REPLY FORM */}
                      {replyTargetId === email.id && (
                        <form
                          onSubmit={(ev) => handleLogReply(ev, email)}
                          className="mt-3 space-y-3 rounded-xl border border-cyan-500/30 bg-cyan-500/10 p-4"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-xs font-bold text-cyan-200">
                              Log Receiver Reply — Automatically stops 30-day
                              follow-ups for {email.toEmail}
                            </p>
                            <select
                              value={replyClass}
                              onChange={(e) => setReplyClass(e.target.value)}
                              className="input-dark rounded-lg px-2.5 py-1 text-xs"
                            >
                              <option value="INTERESTED">Interested / Hot Lead</option>
                              <option value="REQUESTED_CATALOG">Requested Catalog / Quote</option>
                              <option value="MEETING_BOOKED">Meeting / Call Scheduled</option>
                              <option value="NOT_NOW">Not Now / Later</option>
                              <option value="UNSUBSCRIBED">Not Interested / Opt-Out</option>
                            </select>
                          </div>
                          <textarea
                            required
                            rows={3}
                            value={replyText}
                            onChange={(e) => setReplyText(e.target.value)}
                            placeholder="Paste the receiver's reply message here..."
                            className="input-dark w-full rounded-xl p-3 text-xs"
                          />
                          <button
                            type="submit"
                            disabled={busyAction === `reply-${email.id}`}
                            className="rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 px-4 py-2 text-xs font-bold text-white hover:brightness-110 disabled:opacity-50"
                          >
                            {busyAction === `reply-${email.id}`
                              ? "Saving..."
                              : "Save Reply & Stop 30-Day Follow-Ups"}
                          </button>
                        </form>
                      )}
                    </article>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
