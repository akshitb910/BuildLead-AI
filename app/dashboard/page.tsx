import { auth, signOut } from "@/auth";
import AutopilotActivityPanel from "@/components/dashboard/AutopilotActivityPanel";
import AutopilotControlPanel from "@/components/dashboard/AutopilotControlPanel";
import DiscoverProjectsButton from "@/components/dashboard/DiscoverProjectsButton";
import MatchOpportunitiesButton from "@/components/dashboard/MatchOpportunitiesButton";
import NotificationsPanel from "@/components/dashboard/NotificationsPanel";
import SenderVerificationCard from "@/components/dashboard/SenderVerificationCard";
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
    <main className="relative min-h-screen overflow-x-clip text-slate-100 lg:flex">
      {/* EXECUTIVE DARK SIDEBAR */}
      <aside className="relative z-10 flex flex-col border-b border-white/[0.08] bg-[#070c18]/75 px-5 py-6 backdrop-blur-2xl lg:sticky lg:top-0 lg:h-screen lg:w-68 lg:shrink-0 lg:border-b-0 lg:border-r">
        <Link href="/dashboard" className="group flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-sky-400 text-white shadow-lg shadow-blue-600/25 transition duration-200 group-hover:scale-105">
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
            <span className="block text-base font-bold tracking-tight text-white">
              BuildLead <span className="text-sky-400">AI</span>
            </span>
            <span className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
              Global Lead Engine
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
            <span>Home</span>
            <span className="ml-auto h-1.5 w-1.5 rounded-full bg-blue-400" />
          </Link>

          <Link
            href={
              primaryBusiness
                ? `/assistant?businessId=${primaryBusiness.id}`
                : "/assistant"
            }
            className="flex items-center gap-3 rounded-xl border border-sky-500/25 bg-sky-500/10 px-3 py-2.5 text-sm font-semibold text-sky-200 transition hover:bg-sky-500/20 hover:text-white"
          >
            <span>Personal AI Chat</span>
            <span className="ml-auto rounded-full bg-sky-400/20 px-1.5 py-0.5 text-[10px] font-bold text-sky-300">
              AI
            </span>
          </Link>

          {primaryBusiness && (
            <>
              <Link
                href={`/businesses/${primaryBusiness.id}/contacts`}
                className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-300 transition hover:bg-slate-800/70 hover:text-white"
              >
                <span>Auto-Send &amp; People</span>
              </Link>

              <Link
                href={`/businesses/${primaryBusiness.id}/emails`}
                className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-300 transition hover:bg-slate-800/70 hover:text-white"
              >
                <span>Sent Emails</span>
                <span className="ml-auto rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-500/30">
                  {outreach.sent}
                </span>
              </Link>

              <Link
                href={`/businesses/${primaryBusiness.id}/opportunities`}
                className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-300 transition hover:bg-slate-800/70 hover:text-white"
              >
                <span>Leads</span>
                <span className="ml-auto rounded-full bg-slate-800 px-2 py-0.5 text-xs font-semibold text-slate-300">
                  {opportunities.length}
                </span>
              </Link>

              <Link
                href={`/businesses/${primaryBusiness.id}/billing`}
                className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-300 transition hover:bg-slate-800/70 hover:text-white"
              >
                <span>Plans &amp; Limits</span>
              </Link>

              <details className="mt-2 rounded-xl border border-slate-800/80 bg-slate-900/40 px-2 py-1.5">
                <summary className="cursor-pointer px-1.5 py-1 text-xs font-semibold text-slate-400 hover:text-slate-200">
                  More Tools
                </summary>
                <div className="mt-1 space-y-0.5 pl-1">
                  <Link
                    href={`/onboarding?businessId=${primaryBusiness.id}`}
                    className="block rounded-lg px-2.5 py-1.5 text-xs text-slate-400 hover:bg-slate-800 hover:text-white"
                  >
                    Business Setup
                  </Link>
                  <Link
                    href={`/businesses/${primaryBusiness.id}/products`}
                    className="block rounded-lg px-2.5 py-1.5 text-xs text-slate-400 hover:bg-slate-800 hover:text-white"
                  >
                    Products ({products.length})
                  </Link>
                  <Link
                    href={`/businesses/${primaryBusiness.id}/targets`}
                    className="block rounded-lg px-2.5 py-1.5 text-xs text-slate-400 hover:bg-slate-800 hover:text-white"
                  >
                    Client ICP
                  </Link>
                  <Link
                    href={`/businesses/${primaryBusiness.id}/campaigns`}
                    className="block rounded-lg px-2.5 py-1.5 text-xs text-slate-400 hover:bg-slate-800 hover:text-white"
                  >
                    Campaigns
                  </Link>
                  <Link
                    href={`/businesses/${primaryBusiness.id}/analytics`}
                    className="block rounded-lg px-2.5 py-1.5 text-xs text-slate-400 hover:bg-slate-800 hover:text-white"
                  >
                    Analytics
                  </Link>
                  <Link
                    href="/settings"
                    className="block rounded-lg px-2.5 py-1.5 text-xs text-slate-400 hover:bg-slate-800 hover:text-white"
                  >
                    Settings &amp; Integrations
                  </Link>
                </div>
              </details>
            </>
          )}

          {(!primaryBusiness || canAddBusiness) && (
            <Link
              href={primaryBusiness ? "/onboarding?mode=new" : "/onboarding"}
              className="mt-2 flex items-center gap-2 rounded-xl border border-blue-500/30 bg-blue-500/10 px-3 py-2 text-xs font-semibold text-blue-300 transition hover:bg-blue-500/20"
            >
              <span>
                {!primaryBusiness
                  ? "+ Setup Your Business"
                  : `+ Add Business (${businesses.length}/${userPlan.limits.maxBusinesses})`}
              </span>
            </Link>
          )}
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
      <div className="relative z-10 min-w-0 flex-1 px-5 py-7 sm:px-8 lg:px-10">
        <div className="mx-auto max-w-6xl space-y-6">
          <header className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-blue-400">
                {userPlan.limits.displayName} Plan ·{" "}
                {userPlan.limits.dailyEmailLimit} Emails/Day ·{" "}
                {businesses.length}/{userPlan.limits.maxBusinesses} Business
                {userPlan.limits.maxBusinesses === 1 ? "" : "es"}
              </p>
              <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                Hi, {session.user.name?.split(" ")[0] || "there"}
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <NotificationsPanel />
              {primaryBusiness && userPlan.plan !== "ENTERPRISE" && (
                <Link
                  href={`/businesses/${primaryBusiness.id}/billing`}
                  className="rounded-xl border border-indigo-500/40 bg-indigo-500/15 px-4 py-2 text-xs font-semibold text-indigo-200 transition hover:bg-indigo-500/25"
                >
                  Upgrade Plan →
                </Link>
              )}
              {!primaryBusiness && (
                <Link
                  href="/onboarding"
                  className="rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-2.5 text-xs font-bold text-white shadow-lg shadow-blue-600/25"
                >
                  + Setup Your Business
                </Link>
              )}
            </div>
          </header>

          {/* STEP 1: VERIFY OFFICIAL SENDER EMAIL & MOBILE */}
          <SenderVerificationCard />

          {/* STEP 2: SIMPLE 1-CLICK AUTOMATIC OUTREACH */}
          {primaryBusiness && (
            <>
              <AutopilotControlPanel
                businessId={primaryBusiness.id}
                businessName={primaryBusiness.name}
                businesses={businesses.map((b) => ({ id: b.id, name: b.name }))}
              />
              <AutopilotActivityPanel
                businessId={primaryBusiness.id}
                businessName={primaryBusiness.name}
              />
            </>
          )}

          {/* SIMPLE 4-CARD SUMMARY */}
          <section
            aria-label="Workspace statistics"
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            {[
              {
                label: "Sent Today",
                value: `${dailyQuota.dailyEmailsSent.used} / ${dailyQuota.dailyEmailsSent.limit}`,
                hint: `${dailyQuota.dailyEmailsSent.remaining} left today`,
                bar: "from-emerald-400 to-cyan-500",
              },
              {
                label: "Total Emails Sent",
                value: outreach.sent,
                hint:
                  outreach.drafts > 0
                    ? `${outreach.drafts} draft${outreach.drafts === 1 ? "" : "s"} waiting`
                    : "All emails sent live",
                bar: "from-blue-500 to-indigo-500",
              },
              {
                label: "Leads Found",
                value: opportunities.length,
                hint: `${pipelineCounts.QUALIFIED} qualified · ${highMatches} top fit`,
                bar: "from-amber-400 to-orange-500",
              },
              {
                label: "Businesses",
                value: `${businesses.length} / ${userPlan.limits.maxBusinesses}`,
                hint: `${userPlan.limits.displayName} Plan`,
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
                <p className="mt-2.5 text-3xl font-extrabold tracking-tight text-white">
                  {stat.value}
                </p>
                <p className="mt-1 text-xs font-medium text-slate-400">
                  {stat.hint}
                </p>
              </div>
            ))}
          </section>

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
