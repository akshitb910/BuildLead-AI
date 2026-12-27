import { auth, signOut } from "@/auth";
import AutopilotControlPanel from "@/components/dashboard/AutopilotControlPanel";
import DiscoverProjectsButton from "@/components/dashboard/DiscoverProjectsButton";
import MatchOpportunitiesButton from "@/components/dashboard/MatchOpportunitiesButton";
import NotificationsPanel from "@/components/dashboard/NotificationsPanel";
import { getUserByEmail } from "@/src/lib/auth/sync-user";
import {
  getBusinessSummaryText,
  parseBusinessBlueprint,
} from "@/src/lib/business/blueprint";
import { pool } from "@/src/lib/db/pool";
import {
  getUserDailyEmailQuota,
  getUserEffectivePlan,
} from "@/src/lib/quotas/usage";
import Link from "next/link";
import { redirect } from "next/navigation";

type Business = {
  id: number;
  name: string;
  industry: string;
  location: string;
  website: string | null;
  description: string | null;
};

type Product = {
  id: number;
  businessId: number;
  name: string;
  category: string | null;
  description: string | null;
  applications: string[];
  customerSegments: string[];
};

type Opportunity = {
  id: number;
  businessId: number;
  status: string;
  relevanceScore: number | null;
  projectName: string;
  projectDescription: string | null;
  projectLocation: string | null;
  projectType: string | null;
  projectStage: string | null;
  estimatedBudget: string | null;
  sourceUrl: string | null;
  sourceTitle: string | null;
  qualificationReason: string | null;
};

type MatchExplanation = {
  reasons: string[];
  unknowns: string[];
  matchedPoints: number;
  availablePoints: number;
  matchedCustomerSegments: string[];
  algorithm: string;
};

async function getUserBusinesses(userId: number): Promise<Business[]> {
  const result = await pool.query<Business>(
    `
    SELECT "id", "name", "industry", "location", "website", "description"
    FROM "business"
    WHERE "userId" = $1
    ORDER BY "createdAt" DESC, "id" DESC
    `,
    [userId]
  );
  return result.rows;
}

async function getUserProducts(userId: number): Promise<Product[]> {
  const result = await pool.query<Product>(
    `
    SELECT
      p."id",
      p."businessId",
      p."name",
      p."category",
      p."description",
      p."applications",
      p."customerSegments"
    FROM "product" p
    INNER JOIN "business" b ON b."id" = p."businessId"
    WHERE b."userId" = $1
    ORDER BY p."createdAt" DESC, p."id" DESC
    `,
    [userId]
  );
  return result.rows;
}

async function getUserOpportunities(userId: number): Promise<Opportunity[]> {
  const result = await pool.query<Opportunity>(
    `
    SELECT
      o."id",
      o."businessId",
      o."status",
      o."relevanceScore",
      o."qualificationReason",
      p."name" AS "projectName",
      p."description" AS "projectDescription",
      p."location" AS "projectLocation",
      p."projectType" AS "projectType",
      p."stage" AS "projectStage",
      p."estimatedBudget" AS "estimatedBudget",
      s."url" AS "sourceUrl",
      s."title" AS "sourceTitle"
    FROM "opportunity" o
    INNER JOIN "business" b ON b."id" = o."businessId"
    INNER JOIN "project" p ON p."id" = o."projectId"
    LEFT JOIN LATERAL (
      SELECT "url", "title"
      FROM "projectSource"
      WHERE "projectId" = p."id"
      ORDER BY "retrievedAt" DESC, "id" DESC
      LIMIT 1
    ) s ON TRUE
    WHERE b."userId" = $1
    ORDER BY o."relevanceScore" DESC NULLS LAST, o."discoveredAt" DESC, o."id" DESC
    `,
    [userId]
  );
  return result.rows;
}

async function getOutreachCounts(userId: number): Promise<{
  drafts: number;
  sent: number;
}> {
  const result = await pool.query<{ drafts: number; sent: number }>(
    `
    SELECT
      COUNT(*) FILTER (WHERE e."status" = 'DRAFT')::int AS drafts,
      COUNT(*) FILTER (WHERE e."status" = 'SENT')::int AS sent
    FROM "email" e
    INNER JOIN "emailAccount" ea ON ea."id" = e."emailAccountId"
    INNER JOIN "business" b ON b."id" = ea."businessId"
    WHERE b."userId" = $1
    `,
    [userId]
  );
  return result.rows[0] ?? { drafts: 0, sent: 0 };
}

function parseMatchExplanation(value: string | null): MatchExplanation | null {
  if (!value) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== "object") return null;
    const data = parsed as Record<string, unknown>;
    return {
      reasons: Array.isArray(data.reasons)
        ? data.reasons.filter((item): item is string => typeof item === "string")
        : [],
      unknowns: Array.isArray(data.unknowns)
        ? data.unknowns.filter((item): item is string => typeof item === "string")
        : [],
      matchedPoints:
        typeof data.matchedPoints === "number" ? data.matchedPoints : 0,
      availablePoints:
        typeof data.availablePoints === "number" ? data.availablePoints : 0,
      matchedCustomerSegments: Array.isArray(data.matchedCustomerSegments)
        ? data.matchedCustomerSegments.filter(
            (item): item is string => typeof item === "string"
          )
        : [],
      algorithm:
        typeof data.algorithm === "string" ? data.algorithm : "UNKNOWN",
    };
  } catch {
    return null;
  }
}

export default async function DashboardPage() {
  const session = await auth();

  if (!session?.user?.email) {
    redirect("/login");
  }

  const user = await getUserByEmail(session.user.email);

  if (!user) {
    redirect("/login");
  }

  const [businesses, products, opportunities, outreach, userPlan, dailyQuota] =
    await Promise.all([
      getUserBusinesses(user.id),
      getUserProducts(user.id),
      getUserOpportunities(user.id),
      getOutreachCounts(user.id),
      getUserEffectivePlan(user.id),
      getUserDailyEmailQuota(user.id),
    ]);

  const canAddBusiness = businesses.length < userPlan.limits.maxBusinesses;

  const scored = opportunities.filter((item) => item.relevanceScore !== null);
  const highMatches = scored.filter(
    (item) => (item.relevanceScore ?? 0) >= 70
  ).length;
  const averageScore = scored.length
    ? Math.round(
        scored.reduce((sum, item) => sum + (item.relevanceScore ?? 0), 0) /
          scored.length
      )
    : null;

  const pipelineCounts = {
    DISCOVERED: opportunities.filter((o) => o.status === "DISCOVERED").length,
    QUALIFIED: opportunities.filter((o) => o.status === "QUALIFIED").length,
    CONTACTED: opportunities.filter((o) => o.status === "CONTACTED").length,
    REPLIED: opportunities.filter((o) => o.status === "REPLIED").length,
    WON: opportunities.filter((o) => o.status === "WON").length,
  };

  const totalPipeline = Math.max(1, opportunities.length);
  const recentOpportunities = opportunities.slice(0, 6);
  const primaryBusiness = businesses[0];

  return (
    <main className="relative min-h-screen overflow-x-clip bg-[#080d18] text-slate-100 lg:flex">
      {/* AMBIENT DYNAMIC GLOWS */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div className="animate-float-slow absolute -top-40 left-1/4 h-96 w-96 rounded-full bg-blue-600/15 blur-3xl" />
        <div className="animate-pulse-glow absolute top-1/3 right-0 h-80 w-80 rounded-full bg-indigo-600/12 blur-3xl" />
      </div>

      {/* EXECUTIVE DARK SIDEBAR */}
      <aside className="relative z-10 flex flex-col border-b border-slate-800/80 bg-[#0b1222]/90 px-5 py-6 backdrop-blur-xl lg:sticky lg:top-0 lg:h-screen lg:w-68 lg:shrink-0 lg:border-b-0 lg:border-r">
        <Link href="/dashboard" className="group flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-lg shadow-blue-600/30 transition group-hover:scale-105">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              className="h-5 w-5"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path
                d="M3 21V9l9-6 9 6v12h-6v-7h-6v7H3Z"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <span>
            <span className="block text-base font-extrabold tracking-tight text-white">
              BuildLead{" "}
              <span className="bg-gradient-to-r from-blue-400 via-cyan-300 to-indigo-400 bg-clip-text text-transparent">
                AI
              </span>
            </span>
            <span className="block text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
              Lead Intelligence
            </span>
          </span>
        </Link>

        <nav
          className="mt-8 flex flex-wrap gap-1 lg:flex-col"
          aria-label="Main navigation"
        >
          <p className="mb-1.5 hidden px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500 lg:block">
            Workspace
          </p>

          <Link
            href="/dashboard"
            aria-current="page"
            className="flex items-center gap-3 rounded-xl bg-gradient-to-r from-blue-600/20 to-indigo-600/15 px-3 py-2.5 text-sm font-semibold text-blue-300 ring-1 ring-blue-500/30"
          >
            <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="3" width="8" height="8" rx="2" />
              <rect x="13" y="3" width="8" height="5" rx="2" />
              <rect x="13" y="10" width="8" height="11" rx="2" />
              <rect x="3" y="13" width="8" height="8" rx="2" />
            </svg>
            <span>Overview</span>
            <span className="ml-auto h-1.5 w-1.5 rounded-full bg-blue-400 shadow-[0_0_8px_rgba(96,165,250,0.9)]" />
          </Link>

          {primaryBusiness && (
            <>
              <Link
                href={`/businesses/${primaryBusiness.id}/opportunities`}
                className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-400 transition hover:bg-slate-800/70 hover:text-white"
              >
                <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="9" />
                  <circle cx="12" cy="12" r="4" />
                </svg>
                <span>Opportunities</span>
                <span className="ml-auto rounded-full bg-slate-800 px-2 py-0.5 text-xs font-semibold text-slate-300 ring-1 ring-slate-700/80">
                  {opportunities.length}
                </span>
              </Link>

              <Link
                href={`/businesses/${primaryBusiness.id}/contacts`}
                className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-400 transition hover:bg-slate-800/70 hover:text-white"
              >
                <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4" stroke="currentColor" strokeWidth="2">
                  <circle cx="11" cy="8" r="4" />
                  <path d="M4 20c0-3.5 3.1-6 7-6s7 2.5 7 6" />
                </svg>
                <span>Find Person &amp; Mail</span>
              </Link>

              <Link
                href={`/businesses/${primaryBusiness.id}/products`}
                className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-400 transition hover:bg-slate-800/70 hover:text-white"
              >
                <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4" stroke="currentColor" strokeWidth="2">
                  <path d="m12 3 9 5-9 5-9-5 9-5Z" />
                  <path d="m3 12 9 5 9-5M3 16l9 5 9-5" />
                </svg>
                <span>Products</span>
                <span className="ml-auto rounded-full bg-slate-800 px-2 py-0.5 text-xs font-semibold text-slate-300 ring-1 ring-slate-700/80">
                  {products.length}
                </span>
              </Link>

              <Link
                href={`/businesses/${primaryBusiness.id}/emails`}
                className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-400 transition hover:bg-slate-800/70 hover:text-white"
              >
                <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4" stroke="currentColor" strokeWidth="2">
                  <path d="M22 2 11 13" />
                  <path d="m22 2-7 20-4-9-9-4 20-7Z" />
                </svg>
                <span>Outbox &amp; Replies</span>
                <span className="ml-auto rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-500/30">
                  {outreach.sent}/{outreach.sent + outreach.drafts}
                </span>
              </Link>

              <Link
                href={`/businesses/${primaryBusiness.id}/campaigns`}
                className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-400 transition hover:bg-slate-800/70 hover:text-white"
              >
                <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4" stroke="currentColor" strokeWidth="2">
                  <path d="M4 6h16v12H4z" />
                  <path d="m4 7 8 6 8-6" />
                </svg>
                <span>Campaigns</span>
              </Link>

              <Link
                href={`/businesses/${primaryBusiness.id}/targets`}
                className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-400 transition hover:bg-slate-800/70 hover:text-white"
              >
                <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4" stroke="currentColor" strokeWidth="2">
                  <path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
                  <circle cx="12" cy="12" r="5" />
                </svg>
                <span>Client ICP</span>
              </Link>

              <Link
                href={`/businesses/${primaryBusiness.id}/analytics`}
                className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-400 transition hover:bg-slate-800/70 hover:text-white"
              >
                <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4" stroke="currentColor" strokeWidth="2">
                  <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" strokeLinecap="round" />
                </svg>
                <span>Analytics &amp; Cron</span>
              </Link>

              <Link
                href={`/businesses/${primaryBusiness.id}/billing`}
                className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-400 transition hover:bg-slate-800/70 hover:text-white"
              >
                <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4" stroke="currentColor" strokeWidth="2">
                  <rect x="2" y="5" width="20" height="14" rx="2" />
                  <path d="M2 10h20" />
                </svg>
                <span>Plans &amp; Billing</span>
              </Link>
            </>
          )}

          <div className="my-2 hidden border-t border-slate-800 lg:block" />

          <Link
            href={
              canAddBusiness && primaryBusiness
                ? "/onboarding?mode=new"
                : primaryBusiness
                  ? `/onboarding?businessId=${primaryBusiness.id}`
                  : "/onboarding"
            }
            className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-blue-400 transition hover:bg-blue-500/10 hover:text-blue-300"
          >
            <span>
              {!primaryBusiness
                ? "+ Setup Business & AI"
                : canAddBusiness
                  ? `+ Add Business (${businesses.length}/${userPlan.limits.maxBusinesses})`
                  : "Edit AI Blueprint"}
            </span>
          </Link>
        </nav>

        <div className="mt-8 rounded-2xl border border-slate-800 bg-slate-900/70 p-4 lg:mt-auto">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 text-xs font-bold text-white shadow-md shadow-blue-600/25">
              {(session.user.name || session.user.email || "U")
                .charAt(0)
                .toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-white">
                {session.user.name || "Your account"}
              </p>
              <p className="truncate text-xs text-slate-400">
                {session.user.email}
              </p>
            </div>
          </div>
          <form
            action={async () => {
              "use server";
              await signOut({ redirectTo: "/login" });
            }}
          >
            <button
              type="submit"
              className="mt-3.5 flex w-full items-center justify-center rounded-xl border border-slate-700/80 bg-slate-800/70 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-300"
            >
              Sign out
            </button>
          </form>
        </div>
      </aside>

      {/* MAIN CANVAS */}
      <div className="relative z-10 min-w-0 flex-1 px-5 py-8 sm:px-8 lg:px-10">
        <div className="mx-auto max-w-7xl">
          <header className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-blue-400">
                {userPlan.limits.displayName} Plan ·{" "}
                {userPlan.limits.dailyEmailLimit} Emails/Day · Up to{" "}
                {userPlan.limits.maxBusinesses} Business
                {userPlan.limits.maxBusinesses === 1 ? "" : "es"}
              </p>
              <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
                Welcome back, {session.user.name?.split(" ")[0] || "there"}
              </h1>
              <p className="mt-1.5 text-sm text-slate-400">
                Autonomous Firecrawl project discovery, LinkedIn &amp; web
                decision-maker lookup, Gemini intelligence, and 30-day daily
                follow-up outreach.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <NotificationsPanel />
              {primaryBusiness && canAddBusiness ? (
                <Link
                  href="/onboarding?mode=new"
                  className="rounded-xl bg-gradient-to-r from-emerald-600 to-cyan-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-emerald-600/25 transition hover:brightness-110"
                >
                  + Add Business ({businesses.length}/
                  {userPlan.limits.maxBusinesses})
                </Link>
              ) : primaryBusiness && userPlan.plan !== "ENTERPRISE" ? (
                <Link
                  href={`/businesses/${primaryBusiness.id}/billing`}
                  className="rounded-xl border border-indigo-500/40 bg-indigo-500/15 px-4 py-2.5 text-sm font-semibold text-indigo-200 transition hover:bg-indigo-500/25"
                >
                  Upgrade Plan (50 or 100/day) →
                </Link>
              ) : null}
              <Link
                href={
                  primaryBusiness
                    ? `/onboarding?businessId=${primaryBusiness.id}`
                    : "/onboarding"
                }
                className="rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-blue-600/25 transition hover:from-blue-500 hover:to-indigo-500"
              >
                {primaryBusiness
                  ? "Edit AI Blueprint"
                  : "+ Setup Your Business"}
              </Link>
            </div>
          </header>

          {/* KPI STATS */}
          <section
            aria-label="Workspace statistics"
            className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-5"
          >
            {[
              {
                label: "Businesses",
                value: `${businesses.length} / ${userPlan.limits.maxBusinesses}`,
                hint: `${userPlan.limits.displayName} Plan`,
                bar: "from-blue-500 to-indigo-500",
              },
              {
                label: "Today's Emails",
                value: `${dailyQuota.dailyEmailsSent.used} / ${dailyQuota.dailyEmailsSent.limit}`,
                hint: `${dailyQuota.dailyEmailsSent.remaining} left today · ${outreach.sent} total sent`,
                bar: "from-emerald-400 to-cyan-500",
              },
              {
                label: "Opportunities",
                value: opportunities.length,
                hint: `${pipelineCounts.QUALIFIED} qualified leads`,
                bar: "from-amber-400 to-orange-500",
              },
              {
                label: "Avg. Relevance",
                value: averageScore === null ? "—" : `${averageScore}%`,
                hint: `${highMatches} scored 70%+`,
                bar: "from-teal-400 to-emerald-500",
              },
              {
                label: "Products",
                value: products.length,
                hint: `${outreach.drafts} drafts ready · ${
                  new Set(products.flatMap((p) => p.customerSegments ?? [])).size
                } segments`,
                bar: "from-violet-500 to-fuchsia-500",
              },
            ].map((stat) => (
              <div
                key={stat.label}
                className="card-elevated relative overflow-hidden rounded-2xl p-5"
              >
                <div
                  className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${stat.bar}`}
                />
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  {stat.label}
                </p>
                <p className="mt-3 text-3xl font-extrabold tracking-tight text-white">
                  {stat.value}
                </p>
                <p className="mt-1.5 text-xs font-medium text-slate-400">
                  {stat.hint}
                </p>
              </div>
            ))}
          </section>

          {/* LIVE HANDS-FREE AI AUTOPILOT COMMAND DECK */}
          {primaryBusiness && (
            <div className="mt-6">
              <AutopilotControlPanel
                businessId={primaryBusiness.id}
                businessName={primaryBusiness.name}
                businesses={businesses.map((b) => ({ id: b.id, name: b.name }))}
              />
            </div>
          )}

          {/* PIPELINE FUNNEL */}
          {opportunities.length > 0 && (
            <section className="card-elevated mt-6 rounded-2xl p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-white">
                    Lead Pipeline Funnel
                  </h2>
                  <p className="text-xs text-slate-400">
                    Distribution of your {opportunities.length} tracked
                    opportunities across revenue stages.
                  </p>
                </div>
                {primaryBusiness && (
                  <Link
                    href={`/businesses/${primaryBusiness.id}/analytics`}
                    className="rounded-lg border border-blue-500/30 bg-blue-500/10 px-3 py-1.5 text-xs font-semibold text-blue-300 transition hover:bg-blue-500/20"
                  >
                    Analytics &amp; Schedule →
                  </Link>
                )}
              </div>

              <div className="mt-4 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-800/90">
                <div
                  className="bg-slate-400"
                  style={{
                    width: `${(pipelineCounts.DISCOVERED / totalPipeline) * 100}%`,
                  }}
                />
                <div
                  className="bg-blue-500"
                  style={{
                    width: `${(pipelineCounts.QUALIFIED / totalPipeline) * 100}%`,
                  }}
                />
                <div
                  className="bg-violet-500"
                  style={{
                    width: `${(pipelineCounts.CONTACTED / totalPipeline) * 100}%`,
                  }}
                />
                <div
                  className="bg-amber-400"
                  style={{
                    width: `${(pipelineCounts.REPLIED / totalPipeline) * 100}%`,
                  }}
                />
                <div
                  className="bg-emerald-400"
                  style={{
                    width: `${(pipelineCounts.WON / totalPipeline) * 100}%`,
                  }}
                />
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
                {(
                  [
                    ["Discovered", pipelineCounts.DISCOVERED, "bg-slate-800/60 text-slate-200 border-slate-700/80"],
                    ["Qualified", pipelineCounts.QUALIFIED, "bg-blue-500/10 text-blue-300 border-blue-500/25"],
                    ["Contacted", pipelineCounts.CONTACTED, "bg-violet-500/10 text-violet-300 border-violet-500/25"],
                    ["Replied", pipelineCounts.REPLIED, "bg-amber-500/10 text-amber-300 border-amber-500/25"],
                    ["Won", pipelineCounts.WON, "bg-emerald-500/10 text-emerald-300 border-emerald-500/25"],
                  ] as const
                ).map(([label, count, color]) => (
                  <div
                    key={label}
                    className={`rounded-xl border px-4 py-3 ${color}`}
                  >
                    <p className="text-[11px] font-semibold uppercase tracking-wide opacity-80">
                      {label}
                    </p>
                    <p className="mt-1 text-2xl font-extrabold">{count}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* BUSINESS PROFILES ON THIS PLAN */}
          <section className="mt-9">
            <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 className="text-xl font-extrabold tracking-tight text-white">
                  Your Business Profiles ({businesses.length} /{" "}
                  {userPlan.limits.maxBusinesses})
                </h2>
                <p className="mt-1 text-sm text-slate-400">
                  {userPlan.limits.displayName} Plan includes{" "}
                  {userPlan.limits.dailyEmailLimit} emails/day and up to{" "}
                  {userPlan.limits.maxBusinesses} business
                  {userPlan.limits.maxBusinesses === 1 ? "" : "es"}. Upgrade
                  anytime for Growth Pro (50/day · 2 biz) or Scale Enterprise
                  (100/day · 4 biz).
                </p>
              </div>
              {canAddBusiness && businesses.length > 0 && (
                <Link
                  href="/onboarding?mode=new"
                  className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2 text-xs font-bold text-emerald-200 transition hover:bg-emerald-500/25"
                >
                  + Add Another Business ({businesses.length}/
                  {userPlan.limits.maxBusinesses})
                </Link>
              )}
            </div>

            {businesses.length === 0 ? (
              <div className="card-elevated rounded-2xl border-dashed border-slate-700 p-12 text-center">
                <h3 className="text-xl font-bold text-white">
                  Set up your Business &amp; AI Autopilot Blueprint
                </h3>
                <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
                  Tell BuildLead AI everything about your business, who you want
                  to be like in your industry, your exact target clients, and
                  your email demands — then let AI run hands-free.
                </p>
                <Link
                  href="/onboarding"
                  className="mt-6 inline-block rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-600/25 transition hover:from-blue-500 hover:to-indigo-500"
                >
                  Start 5-step Blueprint Setup →
                </Link>
              </div>
            ) : (
              <div className="grid gap-6">
                {businesses.map((business) => {
                  const businessProducts = products.filter(
                    (p) => p.businessId === business.id
                  );
                  const businessOpportunities = opportunities.filter(
                    (o) => o.businessId === business.id
                  );
                  const allSegments = [
                    ...new Set(
                      businessProducts.flatMap((p) => p.customerSegments ?? [])
                    ),
                  ];
                  const blueprint = parseBusinessBlueprint(business.description);
                  const cleanSummary = getBusinessSummaryText(
                    business.description
                  );

                  return (
                    <article
                      key={business.id}
                      className="card-elevated rounded-2xl p-6"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="flex min-w-0 items-center gap-4">
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 text-lg font-bold text-white shadow-lg shadow-blue-600/25">
                            {business.name.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <h3 className="truncate text-xl font-bold text-white">
                              {business.name}
                            </h3>
                            <p className="mt-0.5 text-sm text-slate-400">
                              {[business.industry, business.location]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={`/onboarding?businessId=${business.id}`}
                            className="rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1 text-xs font-semibold text-slate-200 transition hover:bg-slate-700"
                          >
                            Edit Blueprint
                          </Link>
                          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]" />
                            {userPlan.limits.displayName} ·{" "}
                            {userPlan.limits.dailyEmailLimit}/day
                          </span>
                        </div>
                      </div>

                      {cleanSummary && (
                        <p className="mt-4 line-clamp-3 whitespace-pre-line text-sm text-slate-300">
                          {cleanSummary}
                        </p>
                      )}

                      {blueprint.industryBenchmarks.length > 0 && (
                        <div className="mt-4 flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-400">
                            Industry Benchmarks:
                          </span>
                          {blueprint.industryBenchmarks.map((b) => (
                            <span
                              key={b}
                              className="rounded-lg border border-indigo-500/30 bg-indigo-500/15 px-2.5 py-0.5 text-xs font-semibold text-indigo-200"
                            >
                              {b}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="mt-5 grid gap-4 rounded-xl border border-slate-800 bg-slate-900/60 p-4 sm:grid-cols-2">
                        <div>
                          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                            Products ({businessProducts.length})
                          </p>
                          {businessProducts.length > 0 ? (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {businessProducts.slice(0, 6).map((product) => (
                                <span
                                  key={product.id}
                                  className="rounded-lg border border-slate-700/80 bg-slate-800/80 px-2.5 py-1 text-xs font-medium text-slate-200"
                                >
                                  {product.name}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <p className="mt-2 text-xs text-slate-500">
                              No products added yet.
                            </p>
                          )}
                        </div>

                        <div>
                          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                            Customer Segments ({allSegments.length})
                          </p>
                          {allSegments.length > 0 ? (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {allSegments.slice(0, 6).map((segment) => (
                                <span
                                  key={segment}
                                  className="rounded-lg border border-violet-500/30 bg-violet-500/15 px-2.5 py-1 text-xs font-semibold text-violet-300"
                                >
                                  {segment}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <p className="mt-2 text-xs text-slate-500">
                              Add segments on products for higher match accuracy.
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="mt-5 flex flex-wrap gap-2">
                        <Link
                          href={`/businesses/${business.id}/opportunities`}
                          className="inline-flex flex-1 items-center justify-center rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-blue-600/20 transition hover:from-blue-500 hover:to-indigo-500"
                        >
                          Opportunities ({businessOpportunities.length}) →
                        </Link>
                        <Link
                          href={`/businesses/${business.id}/contacts`}
                          className="rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-3.5 py-2.5 text-sm font-semibold text-emerald-200 transition hover:bg-emerald-500/25"
                        >
                          Find Person &amp; Mail
                        </Link>
                        <Link
                          href={`/businesses/${business.id}/emails`}
                          className="rounded-xl border border-cyan-500/35 bg-cyan-500/15 px-3.5 py-2.5 text-sm font-semibold text-cyan-200 transition hover:bg-cyan-500/25"
                        >
                          Outbox &amp; Replies
                        </Link>
                        <Link
                          href={`/businesses/${business.id}/products`}
                          className="rounded-xl border border-slate-700/80 bg-slate-800/70 px-3.5 py-2.5 text-sm font-semibold text-slate-200 transition hover:bg-slate-700/80"
                        >
                          Products
                        </Link>
                        <Link
                          href={`/businesses/${business.id}/targets`}
                          className="rounded-xl border border-slate-700/80 bg-slate-800/70 px-3.5 py-2.5 text-sm font-semibold text-slate-200 transition hover:bg-slate-700/80"
                        >
                          Client ICP
                        </Link>
                      </div>

                      <div className="mt-4 space-y-3 rounded-xl border border-blue-500/20 bg-gradient-to-br from-blue-500/10 via-slate-900/70 to-indigo-500/10 p-4">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-blue-300">
                          Manual Discovery &amp; Matching Controls
                        </p>
                        <DiscoverProjectsButton businessId={business.id} />
                        <div className="border-t border-slate-800 pt-3">
                          <MatchOpportunitiesButton businessId={business.id} />
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* TOP MATCHED OPPORTUNITIES */}
          <section className="card-elevated mt-9 overflow-hidden rounded-2xl">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 px-6 py-5">
              <div>
                <h2 className="text-lg font-extrabold text-white">
                  Top matched opportunities
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  Click any lead to open Gemini Lead Intelligence, Contact
                  Finder, and AI Email Studio.
                </p>
              </div>
              {primaryBusiness && (
                <Link
                  href={`/businesses/${primaryBusiness.id}/opportunities`}
                  className="rounded-xl border border-blue-500/30 bg-blue-500/10 px-3.5 py-2 text-xs font-semibold text-blue-300 transition hover:bg-blue-500/20"
                >
                  View all opportunities →
                </Link>
              )}
            </div>

            {recentOpportunities.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <h3 className="font-semibold text-white">
                  No opportunities yet
                </h3>
                <p className="mx-auto mt-1 max-w-md text-sm text-slate-400">
                  Click <strong className="text-slate-200">Discover projects</strong>{" "}
                  above to find real projects with Firecrawl v2, or add one
                  manually.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-800/80">
                {recentOpportunities.map((opportunity) => {
                  const explanation = parseMatchExplanation(
                    opportunity.qualificationReason
                  );
                  const score = opportunity.relevanceScore;
                  const scoreColor =
                    score === null
                      ? "bg-slate-800 text-slate-400 border border-slate-700"
                      : score >= 70
                        ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                        : score >= 45
                          ? "bg-blue-500/15 text-blue-300 border border-blue-500/30"
                          : "bg-amber-500/15 text-amber-300 border border-amber-500/30";

                  return (
                    <div
                      key={opportunity.id}
                      className="flex flex-wrap items-center justify-between gap-4 px-6 py-5 transition hover:bg-slate-800/40"
                    >
                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/businesses/${opportunity.businessId}/opportunities/${opportunity.id}`}
                          className="block truncate text-base font-bold text-white transition hover:text-blue-400"
                        >
                          {opportunity.projectName}
                        </Link>
                        <p className="mt-1 text-xs font-medium text-slate-400">
                          {[
                            opportunity.projectLocation,
                            opportunity.projectType,
                            opportunity.projectStage,
                            opportunity.estimatedBudget,
                          ]
                            .filter(Boolean)
                            .join(" · ") || "Project details unavailable"}
                        </p>

                        {explanation?.reasons && explanation.reasons.length > 0 && (
                          <div className="mt-2.5 flex flex-wrap gap-1.5">
                            {explanation.reasons.slice(0, 2).map((reason, i) => (
                              <span
                                key={i}
                                className="inline-flex items-center rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-300"
                              >
                                ✓ {reason}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-3">
                        <span className="rounded-full border border-slate-700 bg-slate-800/80 px-3 py-1 text-xs font-semibold text-slate-300">
                          {opportunity.status}
                        </span>
                        <div
                          className={`min-w-[74px] rounded-xl px-3 py-2 text-center ${scoreColor}`}
                        >
                          <p className="text-lg font-extrabold leading-none">
                            {score === null ? "—" : `${score}%`}
                          </p>
                          <p className="mt-1 text-[10px] font-bold uppercase opacity-75">
                            Match
                          </p>
                        </div>
                        <Link
                          href={`/businesses/${opportunity.businessId}/opportunities/${opportunity.id}`}
                          className="rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm shadow-blue-600/25 transition hover:from-blue-500 hover:to-indigo-500"
                        >
                          AI Workspace →
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
