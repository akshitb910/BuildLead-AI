import { auth, signOut } from "@/auth";
import DiscoverProjectsButton from "@/components/dashboard/DiscoverProjectsButton";
import NotificationsPanel from "@/components/dashboard/NotificationsPanel";
import { getUserByEmail } from "@/src/lib/auth/sync-user";
import { pool } from "@/src/lib/db/pool";
import { ensureBackgroundWorkerSchema } from "@/src/lib/jobs/schema";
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
};

type OpportunityRow = {
  id: number;
  businessId: number;
  status: string;
  relevanceScore: number | null;
  projectName: string;
  projectLocation: string | null;
  projectType: string | null;
  projectStage: string | null;
  sourceUrl: string | null;
  discoveredAt: string;
  contactEmail: string | null;
};

type ContactRow = {
  id: number;
  fullName: string;
  role: string | null;
  email: string | null;
  organizationName: string | null;
  opportunityId: number;
};

export default async function DashboardPage() {
  const session = await auth();
  if (!session?.user?.email) redirect("/login");

  const user = await getUserByEmail(session.user.email);
  if (!user) redirect("/login");

  await ensureBackgroundWorkerSchema().catch(() => undefined);

  const [businessesRes, userPlan, dailyQuota] = await Promise.all([
    pool.query<Business>(
      `
      SELECT "id", "name", "industry", "location"
      FROM "business"
      WHERE "userId" = $1
      ORDER BY "createdAt" DESC, "id" DESC
      `,
      [user.id]
    ),
    getUserEffectivePlan(user.id),
    getUserDailyEmailQuota(user.id),
  ]);

  const businesses = businessesRes.rows;
  const primaryBusiness = businesses[0] ?? null;
  const canAddBusiness = businesses.length < userPlan.limits.maxBusinesses;

  const [
    opportunitiesRes,
    contactsRes,
    outreachRes,
    productsCountRes,
    scheduleRes,
    workerRes,
  ] = await Promise.all([
    pool.query<OpportunityRow>(
      `
      SELECT
        o."id",
        o."businessId",
        o."status",
        o."relevanceScore",
        o."discoveredAt",
        p."name" AS "projectName",
        p."location" AS "projectLocation",
        p."projectType" AS "projectType",
        p."stage" AS "projectStage",
        s."url" AS "sourceUrl",
        c."email" AS "contactEmail"
      FROM "opportunity" o
      INNER JOIN "business" b ON b."id" = o."businessId"
      INNER JOIN "project" p ON p."id" = o."projectId"
      LEFT JOIN "contact" c ON c."id" = o."contactId"
      LEFT JOIN LATERAL (
        SELECT "url" FROM "projectSource"
        WHERE "projectId" = p."id"
        ORDER BY "retrievedAt" DESC, "id" DESC
        LIMIT 1
      ) s ON TRUE
      WHERE b."userId" = $1
      ORDER BY o."relevanceScore" DESC NULLS LAST, o."discoveredAt" DESC, o."id" DESC
      LIMIT 30
      `,
      [user.id]
    ),
    pool.query<ContactRow>(
      `
      SELECT
        c."id",
        c."fullName",
        c."role",
        c."email",
        org."name" AS "organizationName",
        o."id" AS "opportunityId"
      FROM "opportunity" o
      INNER JOIN "business" b ON b."id" = o."businessId"
      INNER JOIN "contact" c ON c."id" = o."contactId"
      LEFT JOIN "organization" org ON org."id" = COALESCE(o."organizationId", c."organizationId")
      WHERE b."userId" = $1
      ORDER BY c."id" DESC
      LIMIT 6
      `,
      [user.id]
    ),
    pool.query<{ drafts: number; sent: number; totalContacts: number }>(
      `
      SELECT
        (
          SELECT COUNT(*)::int FROM "email" e
          INNER JOIN "emailAccount" ea ON ea."id" = e."emailAccountId"
          INNER JOIN "business" b ON b."id" = ea."businessId"
          WHERE b."userId" = $1 AND e."status" = 'DRAFT'
        ) AS drafts,
        (
          SELECT COUNT(*)::int FROM "email" e
          INNER JOIN "emailAccount" ea ON ea."id" = e."emailAccountId"
          INNER JOIN "business" b ON b."id" = ea."businessId"
          WHERE b."userId" = $1 AND e."status" = 'SENT'
        ) AS sent,
        (
          SELECT COUNT(DISTINCT o."contactId")::int FROM "opportunity" o
          INNER JOIN "business" b ON b."id" = o."businessId"
          WHERE b."userId" = $1 AND o."contactId" IS NOT NULL
        ) AS "totalContacts"
      `,
      [user.id]
    ),
    primaryBusiness
      ? pool.query<{ count: number }>(
          `SELECT COUNT(*)::int AS count FROM "product" WHERE "businessId" = $1`,
          [primaryBusiness.id]
        )
      : Promise.resolve({ rows: [{ count: 0 }] }),
    primaryBusiness
      ? pool
          .query<{
            enabled: boolean;
            intervalMinutes: number;
            lastSuccessAt: string | null;
            nextRunAt: string | null;
            lastError: string | null;
          }>(
            `SELECT "enabled", "intervalMinutes", "lastSuccessAt", "nextRunAt", "lastError" FROM "discoverySchedule" WHERE "businessId" = $1 LIMIT 1`,
            [primaryBusiness.id]
          )
          .catch(() => ({ rows: [] }))
      : Promise.resolve({ rows: [] }),
    pool
      .query<{ status: string; lastHeartbeatAt: string; isAlive: boolean }>(
        `SELECT "status", "lastHeartbeatAt", ("lastHeartbeatAt" > NOW() - INTERVAL '45 minutes') AS "isAlive" FROM "workerHeartbeat" ORDER BY "lastHeartbeatAt" DESC LIMIT 1`
      )
      .catch(() => ({ rows: [] })),
  ]);

  const opportunities = opportunitiesRes.rows;
  const contacts = contactsRes.rows;
  const counts = outreachRes.rows[0] ?? { drafts: 0, sent: 0, totalContacts: 0 };
  const productCount = productsCountRes.rows[0]?.count ?? 0;
  const schedule = scheduleRes.rows[0] ?? null;
  const latestWorker = workerRes.rows[0] ?? null;

  const highMatches = opportunities.filter(
    (o) => (o.relevanceScore ?? 0) >= 65
  ).length;
  const workerAlive = Boolean(latestWorker?.isAlive);

  const automationStatus: { label: string; tone: string } = !schedule?.enabled
    ? { label: "Paused", tone: "bg-slate-100 text-slate-700 border-slate-200" }
    : schedule.lastError
      ? { label: "Degraded", tone: "bg-amber-50 text-amber-800 border-amber-200" }
      : workerAlive
        ? { label: "Running", tone: "bg-emerald-50 text-emerald-800 border-emerald-200" }
        : { label: "Waiting", tone: "bg-blue-50 text-blue-700 border-blue-200" };

  const navItems = primaryBusiness
    ? [
        { label: "Overview", href: "/dashboard", active: true },
        {
          label: "Opportunities",
          href: `/businesses/${primaryBusiness.id}/opportunities`,
          badge: opportunities.length,
        },
        {
          label: "Contacts",
          href: `/businesses/${primaryBusiness.id}/contacts`,
          badge: counts.totalContacts,
        },
        {
          label: "Products",
          href: `/businesses/${primaryBusiness.id}/products`,
          badge: productCount,
        },
        {
          label: "Outreach",
          href: `/businesses/${primaryBusiness.id}/emails`,
          badge: counts.drafts > 0 ? counts.drafts : undefined,
        },
        {
          label: "Automation",
          href: `/businesses/${primaryBusiness.id}/automation`,
        },
        { label: "Settings", href: "/settings" },
      ]
    : [
        { label: "Overview", href: "/dashboard", active: true },
        { label: "Settings", href: "/settings" },
      ];

  const attentionItems: Array<{ label: string; href: string; cta: string }> = [];
  if (!primaryBusiness) {
    attentionItems.push({
      label: "Create your first business profile to start discovering B2B projects.",
      href: "/onboarding",
      cta: "Setup Business",
    });
  } else {
    if (productCount === 0) {
      attentionItems.push({
        label: "Add at least one product with Applications and Customer Segments for accurate matching.",
        href: `/businesses/${primaryBusiness.id}/products/new`,
        cta: "Add Product",
      });
    }
    if (counts.drafts > 0) {
      attentionItems.push({
        label: `${counts.drafts} outreach draft${counts.drafts === 1 ? "" : "s"} awaiting your review before sending.`,
        href: `/businesses/${primaryBusiness.id}/emails`,
        cta: "Review Drafts",
      });
    }
    if (!schedule?.enabled) {
      attentionItems.push({
        label: "Scheduled background project discovery is currently paused.",
        href: `/businesses/${primaryBusiness.id}/automation`,
        cta: "Configure Automation",
      });
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 lg:flex">
      {/* COMPACT 7-SECTION SIDEBAR */}
      <aside className="flex flex-col border-b border-slate-200 bg-white px-4 py-5 lg:sticky lg:top-0 lg:h-screen lg:w-60 lg:shrink-0 lg:border-b-0 lg:border-r">
        <Link href="/dashboard" className="flex items-center gap-2.5 px-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              className="h-4 w-4"
              stroke="currentColor"
              strokeWidth="2.2"
              aria-hidden="true"
            >
              <path
                d="M3 21V9l9-6 9 6v12h-6v-7h-6v7H3Z"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <span className="text-base font-bold tracking-tight text-slate-900">
            BuildLead <span className="text-blue-600">AI</span>
          </span>
        </Link>

        <nav
          aria-label="Main navigation"
          className="mt-6 flex flex-wrap gap-1 lg:flex-col"
        >
          {navItems.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              aria-current={item.active ? "page" : undefined}
              className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition ${
                item.active
                  ? "bg-blue-50 font-semibold text-blue-700"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <span>{item.label}</span>
              {item.badge !== undefined && item.badge > 0 && (
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
                  {item.badge}
                </span>
              )}
            </Link>
          ))}
        </nav>

        <div className="mt-4 border-t border-slate-200 pt-4 space-y-1">
          <Link
            href={
              primaryBusiness
                ? `/assistant?businessId=${primaryBusiness.id}`
                : "/assistant"
            }
            className="flex items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-50"
          >
            <span>Personal AI Assistant</span>
            <span>→</span>
          </Link>
          {primaryBusiness && (
            <Link
              href={`/businesses/${primaryBusiness.id}/billing`}
              className="block rounded-lg px-3 py-1.5 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
            >
              Plan: {userPlan.limits.displayName}
            </Link>
          )}
          {canAddBusiness && (
            <Link
              href={primaryBusiness ? "/onboarding?mode=new" : "/onboarding"}
              className="block rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              + Add Business ({businesses.length}/{userPlan.limits.maxBusinesses})
            </Link>
          )}
        </div>

        <div className="mt-6 border-t border-slate-200 pt-4 lg:mt-auto">
          <div className="px-2">
            <p className="truncate text-xs font-semibold text-slate-900">
              {session.user.name || "Account"}
            </p>
            <p className="truncate text-[11px] text-slate-500">
              {session.user.email}
            </p>
          </div>
          <form
            action={async () => {
              "use server";
              await signOut({ redirectTo: "/login" });
            }}
          >
            <button
              type="submit"
              className="btn-secondary mt-3 w-full py-1.5 text-xs"
            >
              Sign out
            </button>
          </form>
        </div>
      </aside>

      {/* MAIN OVERVIEW WORKSPACE */}
      <main className="min-w-0 flex-1 px-5 py-7 pb-24 sm:px-8 lg:pb-10">
        <div className="mx-auto max-w-5xl space-y-6">
          {/* TOP BAR */}
          <header className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                  {primaryBusiness ? primaryBusiness.name : "Workspace Overview"}
                </h1>
                {primaryBusiness && (
                  <Link
                    href={`/businesses/${primaryBusiness.id}/automation`}
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${automationStatus.tone}`}
                  >
                    Automation: {automationStatus.label}
                  </Link>
                )}
              </div>
              <p className="mt-1 text-xs text-slate-500">
                {primaryBusiness
                  ? `${primaryBusiness.industry} · ${primaryBusiness.location} · ${userPlan.limits.displayName} Plan (${dailyQuota.dailyEmailsSent.used}/${dailyQuota.dailyEmailsSent.limit} emails today)`
                  : `Welcome, ${session.user.name?.split(" ")[0] || "there"} — set up your business to begin discovering projects.`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <NotificationsPanel />
              {primaryBusiness ? (
                <DiscoverProjectsButton businessId={primaryBusiness.id} />
              ) : (
                <Link href="/onboarding" className="btn-primary px-4 py-2 text-sm">
                  Setup Business
                </Link>
              )}
            </div>
          </header>

          {/* 4 CORE SUMMARY METRICS */}
          <section
            aria-label="Key metrics"
            className="grid grid-cols-2 gap-4 lg:grid-cols-4"
          >
            {[
              {
                label: "Opportunities",
                value: opportunities.length,
                sub: "Source-backed projects",
              },
              {
                label: "High Matches",
                value: highMatches,
                sub: "Score 65+ product fit",
              },
              {
                label: "Contacts Discovered",
                value: counts.totalContacts,
                sub: "Public stakeholders",
              },
              {
                label: "Drafts Awaiting Review",
                value: counts.drafts,
                sub: `${counts.sent} sent total`,
              },
            ].map((stat) => (
              <div key={stat.label} className="surface-card p-5">
                <p className="text-xs font-medium text-slate-500">{stat.label}</p>
                <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
                  {stat.value}
                </p>
                <p className="mt-1 text-xs text-slate-500">{stat.sub}</p>
              </div>
            ))}
          </section>

          {/* TASKS REQUIRING ATTENTION */}
          {attentionItems.length > 0 && (
            <section className="surface-card p-5">
              <h2 className="text-sm font-semibold text-slate-900">
                Needs Your Attention
              </h2>
              <div className="mt-3 divide-y divide-slate-200">
                {attentionItems.map((task) => (
                  <div
                    key={task.label}
                    className="flex flex-wrap items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                  >
                    <p className="text-sm text-slate-600">{task.label}</p>
                    <Link
                      href={task.href}
                      className="btn-secondary shrink-0 px-3 py-1.5 text-xs"
                    >
                      {task.cta}
                    </Link>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* LATEST RELEVANT OPPORTUNITIES */}
          <section className="surface-card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Latest Relevant Opportunities
                </h2>
                <p className="text-xs text-slate-500">
                  Ranked by product-to-project relevance score with preserved source URLs.
                </p>
              </div>
              {primaryBusiness && (
                <Link
                  href={`/businesses/${primaryBusiness.id}/opportunities`}
                  className="text-xs font-semibold text-blue-600 hover:underline"
                >
                  View all →
                </Link>
              )}
            </div>

            {opportunities.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-sm font-medium text-slate-900">
                  No opportunities discovered yet
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Add your products and click Discover Projects (or enable
                  Automation) to surface matching B2B projects.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[620px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
                      <th className="px-5 py-3">Project</th>
                      <th className="px-5 py-3">Location</th>
                      <th className="px-5 py-3">Stage</th>
                      <th className="px-5 py-3">Match</th>
                      <th className="px-5 py-3 text-right">Source</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {opportunities.slice(0, 8).map((opp) => (
                      <tr key={opp.id} className="hover:bg-slate-50">
                        <td className="px-5 py-3">
                          <Link
                            href={`/businesses/${opp.businessId}/opportunities/${opp.id}`}
                            className="font-medium text-slate-900 hover:text-blue-600"
                          >
                            {opp.projectName}
                          </Link>
                        </td>
                        <td className="px-5 py-3 text-xs text-slate-600">
                          {opp.projectLocation || "—"}
                        </td>
                        <td className="px-5 py-3 text-xs text-slate-600">
                          {opp.projectStage || opp.status}
                        </td>
                        <td className="px-5 py-3">
                          <span className="rounded-md bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700">
                            {opp.relevanceScore != null
                              ? `${opp.relevanceScore}/100`
                              : "Pending"}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-right text-xs">
                          {opp.sourceUrl ? (
                            <a
                              href={opp.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-medium text-blue-600 hover:underline"
                            >
                              Source ↗
                            </a>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* RECENT CONTACTS & AUTOMATION SUMMARY */}
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="surface-card p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900">
                  Recent Public Contacts
                </h2>
                {primaryBusiness && (
                  <Link
                    href={`/businesses/${primaryBusiness.id}/contacts`}
                    className="text-xs font-semibold text-blue-600 hover:underline"
                  >
                    Open Contacts →
                  </Link>
                )}
              </div>

              {contacts.length === 0 ? (
                <p className="mt-4 text-xs text-slate-500">
                  No public contacts researched yet. Qualified opportunities
                  automatically queue public stakeholder research.
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-slate-200 text-xs">
                  {contacts.map((c) => (
                    <li
                      key={c.id}
                      className="flex items-center justify-between gap-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-900">
                          {c.fullName}
                        </p>
                        <p className="truncate text-slate-500">
                          {[c.role, c.organizationName].filter(Boolean).join(" · ") ||
                            "Public stakeholder"}
                        </p>
                      </div>
                      <span className="shrink-0 truncate font-mono text-[11px] text-slate-600">
                        {c.email || "No email yet"}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="surface-card p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900">
                  Automation Status
                </h2>
                {primaryBusiness && (
                  <Link
                    href={`/businesses/${primaryBusiness.id}/automation`}
                    className="text-xs font-semibold text-blue-600 hover:underline"
                  >
                    Manage Automation →
                  </Link>
                )}
              </div>

              <dl className="mt-4 space-y-2.5 text-xs">
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Status</dt>
                  <dd className="font-semibold text-slate-900">
                    {automationStatus.label}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Search Interval</dt>
                  <dd className="font-medium text-slate-900">
                    {schedule?.enabled
                      ? `Every ${schedule.intervalMinutes || 30} minutes`
                      : "Paused"}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Last Successful Discovery</dt>
                  <dd className="font-medium text-slate-900">
                    {schedule?.lastSuccessAt
                      ? new Date(schedule.lastSuccessAt).toLocaleString()
                      : "No completed run yet"}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Worker Heartbeat</dt>
                  <dd className="font-medium text-slate-900">
                    {latestWorker?.lastHeartbeatAt
                      ? new Date(latestWorker.lastHeartbeatAt).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })
                      : "Pending first scheduled tick"}
                  </dd>
                </div>
              </dl>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
