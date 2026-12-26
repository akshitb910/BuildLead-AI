import { auth, signOut } from "@/auth";
import DiscoverProjectsButton from "@/components/dashboard/DiscoverProjectsButton";
import MatchOpportunitiesButton from "@/components/dashboard/MatchOpportunitiesButton";
import NotificationsPanel from "@/components/dashboard/NotificationsPanel";
import { getUserByEmail } from "@/src/lib/auth/sync-user";
import { pool } from "@/src/lib/db/pool";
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

  const [businesses, products, opportunities, outreach] = await Promise.all([
    getUserBusinesses(user.id),
    getUserProducts(user.id),
    getUserOpportunities(user.id),
    getOutreachCounts(user.id),
  ]);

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

  const recentOpportunities = opportunities.slice(0, 6);
  const primaryBusiness = businesses[0];

  return (
    <main className="min-h-screen bg-[#f5f7fb] text-slate-900 lg:flex">
      <aside className="flex flex-col border-b border-slate-200 bg-white px-5 py-6 lg:sticky lg:top-0 lg:h-screen lg:w-64 lg:shrink-0 lg:border-b-0 lg:border-r lg:px-5">
        <Link href="/dashboard" className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 text-white shadow-lg shadow-blue-200">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              className="h-6 w-6"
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
            <span className="block text-lg font-bold tracking-tight text-slate-900">
              BuildLead <span className="text-blue-600">AI</span>
            </span>
            <span className="block text-[11px] font-medium tracking-wide text-slate-400">
              B2B LEAD INTELLIGENCE
            </span>
          </span>
        </Link>

        <nav
          className="mt-9 flex flex-wrap gap-1.5 lg:flex-col"
          aria-label="Main navigation"
        >
          <p className="mb-1 hidden px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400 lg:block">
            Workspace
          </p>

          <Link
            href="/dashboard"
            aria-current="page"
            className="flex items-center gap-3 rounded-xl bg-blue-50 px-3 py-2.5 text-sm font-semibold text-blue-700"
          >
            <span>Overview</span>
            <span className="ml-auto h-2 w-2 rounded-full bg-blue-600" />
          </Link>

          {primaryBusiness && (
            <>
              <Link
                href={`/businesses/${primaryBusiness.id}/opportunities`}
                className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-blue-700"
              >
                <span>Opportunities</span>
                <span className="ml-auto rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                  {opportunities.length}
                </span>
              </Link>

              <Link
                href={`/businesses/${primaryBusiness.id}/products`}
                className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-blue-700"
              >
                <span>Products</span>
                <span className="ml-auto rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                  {products.length}
                </span>
              </Link>

              <Link
                href={`/businesses/${primaryBusiness.id}/campaigns`}
                className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-blue-700"
              >
                <span>Campaigns & Outreach</span>
              </Link>

              <Link
                href={`/businesses/${primaryBusiness.id}/targets`}
                className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-blue-700"
              >
                <span>Target Customers</span>
              </Link>

              <Link
                href={`/businesses/${primaryBusiness.id}/analytics`}
                className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-blue-700"
              >
                <span>Analytics &amp; Quotas</span>
              </Link>

              <Link
                href={`/businesses/${primaryBusiness.id}/billing`}
                className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-blue-700"
              >
                <span>Plans &amp; Billing</span>
              </Link>
            </>
          )}

          <div className="my-2 hidden border-t border-slate-100 lg:block" />

          <Link
            href="/onboarding"
            className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-blue-700"
          >
            <span>+ Add Business</span>
          </Link>
        </nav>

        <div className="mt-8 rounded-2xl border border-slate-100 bg-slate-50 p-4 lg:mt-auto">
          <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
            Signed in as
          </p>
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-100 text-sm font-bold text-blue-700">
              {(session.user.name || session.user.email || "U")
                .charAt(0)
                .toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-slate-800">
                {session.user.name || "Your account"}
              </p>
              <p className="truncate text-xs text-slate-500">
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
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600"
            >
              Sign out
            </button>
          </form>
        </div>
      </aside>

      <div className="min-w-0 flex-1 px-5 py-8 sm:px-8 lg:px-12">
        <div className="mx-auto max-w-7xl">
          <header className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-blue-600">
                Workspace / Overview
              </p>
              <h1 className="mt-1.5 text-3xl font-bold tracking-tight sm:text-4xl">
                Good to see you, {session.user.name?.split(" ")[0] || "there"}
              </h1>
              <p className="mt-1.5 text-sm text-slate-500">
                Discover upcoming projects, match your catalog by applications &amp;
                customer segments, and run personalized AI outreach.
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <NotificationsPanel />
              <Link
                href="/onboarding"
                className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
              >
                + Add business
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
                value: businesses.length,
                hint: "Active profiles",
                accent: "bg-blue-50 text-blue-700",
              },
              {
                label: "Products",
                value: products.length,
                hint: `${
                  new Set(products.flatMap((p) => p.customerSegments ?? [])).size
                } customer segments`,
                accent: "bg-violet-50 text-violet-700",
              },
              {
                label: "Opportunities",
                value: opportunities.length,
                hint: `${pipelineCounts.QUALIFIED} qualified leads`,
                accent: "bg-amber-50 text-amber-700",
              },
              {
                label: "Avg. relevance",
                value: averageScore === null ? "—" : `${averageScore}%`,
                hint: `${highMatches} scored 70%+`,
                accent: "bg-emerald-50 text-emerald-700",
              },
              {
                label: "Outreach",
                value: outreach.sent,
                hint: `${outreach.drafts} drafts pending approval`,
                accent: "bg-sky-50 text-sky-700",
              },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    {stat.label}
                  </p>
                  <span
                    className={`rounded-lg px-2 py-0.5 text-[10px] font-bold ${stat.accent}`}
                  >
                    LIVE
                  </span>
                </div>
                <p className="mt-4 text-3xl font-bold tracking-tight text-slate-900">
                  {stat.value}
                </p>
                <p className="mt-1.5 text-xs text-slate-400">{stat.hint}</p>
              </div>
            ))}
          </section>

          {/* PIPELINE FUNNEL */}
          {opportunities.length > 0 && (
            <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-900">
                  Lead Pipeline
                </h2>
                {primaryBusiness && (
                  <Link
                    href={`/businesses/${primaryBusiness.id}/analytics`}
                    className="text-xs font-semibold text-blue-600 hover:underline"
                  >
                    Full analytics &amp; quotas →
                  </Link>
                )}
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
                {(
                  [
                    ["Discovered", pipelineCounts.DISCOVERED, "bg-slate-100 text-slate-700"],
                    ["Qualified", pipelineCounts.QUALIFIED, "bg-blue-50 text-blue-700"],
                    ["Contacted", pipelineCounts.CONTACTED, "bg-violet-50 text-violet-700"],
                    ["Replied", pipelineCounts.REPLIED, "bg-amber-50 text-amber-700"],
                    ["Won", pipelineCounts.WON, "bg-emerald-50 text-emerald-700"],
                  ] as const
                ).map(([label, count, color]) => (
                  <div
                    key={label}
                    className={`rounded-xl px-4 py-3 ${color}`}
                  >
                    <p className="text-xs font-medium opacity-80">{label}</p>
                    <p className="mt-1 text-2xl font-bold">{count}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* BUSINESSES */}
          <section className="mt-9">
            <div className="mb-5">
              <h2 className="text-xl font-bold">Your businesses</h2>
              <p className="mt-1 text-sm text-slate-500">
                Manage products, customer segments, automated discovery, and
                lead matching.
              </p>
            </div>

            {businesses.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
                <h3 className="text-xl font-semibold">
                  Set up your first business
                </h3>
                <p className="mt-2 text-sm text-slate-500">
                  Add your business and products to discover and score upcoming
                  B2B projects.
                </p>
                <Link
                  href="/onboarding"
                  className="mt-6 inline-block rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700"
                >
                  Get started
                </Link>
              </div>
            ) : (
              <div className="grid gap-6 xl:grid-cols-2">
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

                  return (
                    <article
                      key={business.id}
                      className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex min-w-0 items-center gap-4">
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-xl font-bold text-blue-700">
                            {business.name.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <h3 className="truncate text-xl font-bold text-slate-900">
                              {business.name}
                            </h3>
                            <p className="mt-0.5 text-sm text-slate-500">
                              {[business.industry, business.location]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                          Active
                        </span>
                      </div>

                      {business.description && (
                        <p className="mt-4 line-clamp-2 text-sm text-slate-600">
                          {business.description}
                        </p>
                      )}

                      {/* Products & Customer Segments */}
                      <div className="mt-5 grid gap-4 rounded-xl border border-slate-100 bg-slate-50/70 p-4 sm:grid-cols-2">
                        <div>
                          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                            Products ({businessProducts.length})
                          </p>
                          {businessProducts.length > 0 ? (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {businessProducts.slice(0, 4).map((product) => (
                                <span
                                  key={product.id}
                                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700"
                                >
                                  {product.name}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <p className="mt-2 text-xs text-slate-400">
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
                              {allSegments.slice(0, 5).map((segment) => (
                                <span
                                  key={segment}
                                  className="rounded-lg bg-violet-50 px-2.5 py-1 text-xs font-medium text-violet-700"
                                >
                                  {segment}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <p className="mt-2 text-xs text-slate-400">
                              Add customer segments on products to boost match
                              precision.
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Navigation Actions */}
                      <div className="mt-5 flex flex-wrap gap-2">
                        <Link
                          href={`/businesses/${business.id}/opportunities`}
                          className="inline-flex flex-1 items-center justify-center rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
                        >
                          Opportunities ({businessOpportunities.length}) →
                        </Link>
                        <Link
                          href={`/businesses/${business.id}/products`}
                          className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Products
                        </Link>
                        <Link
                          href={`/businesses/${business.id}/campaigns`}
                          className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Campaigns
                        </Link>
                        <Link
                          href={`/businesses/${business.id}/targets`}
                          className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Targets
                        </Link>
                      </div>

                      {/* Discovery & Matching Actions */}
                      <div className="mt-4 space-y-3 rounded-xl border border-blue-100 bg-blue-50/50 p-4">
                        <p className="text-xs font-semibold text-slate-700">
                          Lead Discovery &amp; Matching Engine
                        </p>
                        <DiscoverProjectsButton businessId={business.id} />
                        <div className="border-t border-blue-100 pt-3">
                          <MatchOpportunitiesButton businessId={business.id} />
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* TOP & RECENT OPPORTUNITIES */}
          <section className="mt-9 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-5">
              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  Top matched opportunities
                </h2>
                <p className="mt-0.5 text-sm text-slate-500">
                  Prioritized by relevance score, product fit, and customer
                  segments.
                </p>
              </div>
              {primaryBusiness && (
                <Link
                  href={`/businesses/${primaryBusiness.id}/opportunities`}
                  className="rounded-lg px-3 py-2 text-sm font-semibold text-blue-600 hover:bg-blue-50"
                >
                  View all opportunities →
                </Link>
              )}
            </div>

            {recentOpportunities.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <h3 className="font-semibold text-slate-900">
                  No opportunities yet
                </h3>
                <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
                  Use <strong>Discover projects</strong> above to search the web
                  with Firecrawl, or add a project manually.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {recentOpportunities.map((opportunity) => {
                  const explanation = parseMatchExplanation(
                    opportunity.qualificationReason
                  );
                  const score = opportunity.relevanceScore;
                  const scoreColor =
                    score === null
                      ? "bg-slate-100 text-slate-500"
                      : score >= 70
                        ? "bg-emerald-50 text-emerald-700"
                        : score >= 45
                          ? "bg-blue-50 text-blue-700"
                          : "bg-amber-50 text-amber-700";

                  return (
                    <div
                      key={opportunity.id}
                      className="flex flex-wrap items-center justify-between gap-4 px-6 py-5 transition-colors hover:bg-slate-50/80"
                    >
                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/businesses/${opportunity.businessId}/opportunities/${opportunity.id}`}
                          className="block truncate text-base font-semibold text-slate-900 hover:text-blue-600"
                        >
                          {opportunity.projectName}
                        </Link>
                        <p className="mt-1 text-sm text-slate-500">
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
                          <div className="mt-2 flex flex-wrap gap-2">
                            {explanation.reasons.slice(0, 2).map((reason, i) => (
                              <span
                                key={i}
                                className="inline-flex items-center rounded-md bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700"
                              >
                                ✓ {reason}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-3">
                        <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-600">
                          {opportunity.status}
                        </span>
                        <div
                          className={`min-w-[74px] rounded-xl px-3 py-2 text-center ${scoreColor}`}
                        >
                          <p className="text-lg font-bold leading-none">
                            {score === null ? "—" : `${score}%`}
                          </p>
                          <p className="mt-1 text-[10px] font-semibold uppercase opacity-75">
                            Match
                          </p>
                        </div>
                        <Link
                          href={`/businesses/${opportunity.businessId}/opportunities/${opportunity.id}`}
                          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          Open →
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
