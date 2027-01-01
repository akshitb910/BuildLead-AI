import { auth, signOut } from "@/auth";
import DiscoverProjectsButton from "@/components/dashboard/DiscoverProjectsButton";
import HandsFreeAutopilotBanner from "@/components/dashboard/HandsFreeAutopilotBanner";
import NotificationsPanel from "@/components/dashboard/NotificationsPanel";
import BrandMark from "@/components/ui/BrandMark";
import { getUserByEmail } from "@/src/lib/auth/sync-user";
import { parseBusinessBlueprint } from "@/src/lib/business/blueprint";
import { pool } from "@/src/lib/db/pool";
import { classifyMatchScore } from "@/src/lib/matching/score-opportunity";
import { getUserEffectivePlan } from "@/src/lib/quotas/usage";
import {
  ArrowRight,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  Mail,
  Package,
  Plus,
  Radar,
  Settings,
  Sparkles,
  Users,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

type Business = {
  id: number;
  name: string;
  industry: string;
  location: string;
  description?: string | null;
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

  const now = new Date();
  const dayStartIso = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0)
  ).toISOString();

  // Execute all dashboard queries in ONE parallel wave (zero DDL on page load, zero duplicate plan lookups)
  const [
    businessesRes,
    userPlan,
    opportunitiesRes,
    contactsRes,
    summaryCountsRes,
    workerRes,
  ] = await Promise.all([
    pool.query<
      Business & {
        productCount: number;
        scheduleEnabled: boolean | null;
        scheduleInterval: number | null;
        scheduleLastSuccessAt: string | null;
        scheduleNextRunAt: string | null;
        scheduleLastError: string | null;
      }
    >(
      `
      SELECT
        b."id",
        b."name",
        b."industry",
        b."location",
        b."description",
        (SELECT COUNT(*)::int FROM "product" p WHERE p."businessId" = b."id") AS "productCount",
        ds."enabled" AS "scheduleEnabled",
        ds."intervalMinutes" AS "scheduleInterval",
        ds."lastSuccessAt" AS "scheduleLastSuccessAt",
        ds."nextRunAt" AS "scheduleNextRunAt",
        ds."lastError" AS "scheduleLastError"
      FROM "business" b
      LEFT JOIN "discoverySchedule" ds ON ds."businessId" = b."id"
      WHERE b."userId" = $1
      ORDER BY b."createdAt" DESC, b."id" DESC
      `,
      [user.id]
    ),
    getUserEffectivePlan(user.id),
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
      LIMIT 25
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
    pool.query<{
      drafts: number;
      sent: number;
      sentToday: number;
      totalContacts: number;
    }>(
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
          SELECT COUNT(*)::int FROM "email" e
          INNER JOIN "emailAccount" ea ON ea."id" = e."emailAccountId"
          INNER JOIN "business" b ON b."id" = ea."businessId"
          WHERE b."userId" = $1
            AND e."status" IN ('SENT', 'SENDING')
            AND COALESCE(e."sentAt", e."createdAt") >= $2
        ) AS "sentToday",
        (
          SELECT COUNT(DISTINCT o."contactId")::int FROM "opportunity" o
          INNER JOIN "business" b ON b."id" = o."businessId"
          WHERE b."userId" = $1 AND o."contactId" IS NOT NULL
        ) AS "totalContacts"
      `,
      [user.id, dayStartIso]
    ),
    pool
      .query<{ status: string; lastHeartbeatAt: string; isAlive: boolean }>(
        `SELECT "status", "lastHeartbeatAt", ("lastHeartbeatAt" > NOW() - INTERVAL '45 minutes') AS "isAlive" FROM "workerHeartbeat" ORDER BY "lastHeartbeatAt" DESC LIMIT 1`
      )
      .catch(() => ({ rows: [] })),
  ]);

  const businesses = businessesRes.rows;
  const primaryBusiness = businesses[0] ?? null;
  const canAddBusiness = businesses.length < userPlan.limits.maxBusinesses;

  const opportunities = opportunitiesRes.rows;
  const contacts = contactsRes.rows;
  const counts = summaryCountsRes.rows[0] ?? {
    drafts: 0,
    sent: 0,
    sentToday: 0,
    totalContacts: 0,
  };
  const dailyQuota = {
    dailyEmailsSent: {
      used: counts.sentToday,
      limit: userPlan.limits.dailyEmailLimit,
    },
  };
  const productCount = primaryBusiness?.productCount ?? 0;
  const schedule = primaryBusiness
    ? {
        enabled: Boolean(primaryBusiness.scheduleEnabled),
        intervalMinutes: primaryBusiness.scheduleInterval ?? 30,
        lastSuccessAt: primaryBusiness.scheduleLastSuccessAt,
        nextRunAt: primaryBusiness.scheduleNextRunAt,
        lastError: primaryBusiness.scheduleLastError,
      }
    : null;
  const latestWorker = workerRes.rows[0] ?? null;

  const highMatches = opportunities.filter(
    (o) => (o.relevanceScore ?? 0) >= 65
  ).length;
  const workerAlive = Boolean(latestWorker?.isAlive);

  const automationStatus: { label: string; dot: string; tone: string } =
    !schedule?.enabled
      ? {
          label: "Paused",
          dot: "bg-[#718096]",
          tone: "border-[#263247] bg-[#0D1220] text-[#A1AEC2]",
        }
      : schedule.lastError
        ? {
            label: "Degraded",
            dot: "bg-[#FBBF24]",
            tone: "border-[#FBBF24]/35 bg-[#FBBF24]/10 text-[#FDE68A]",
          }
        : workerAlive
          ? {
              label: "Running",
              dot: "bg-[#34D399]",
              tone: "border-[#34D399]/35 bg-[#34D399]/10 text-[#6EE7B7]",
            }
          : {
              label: "Waiting",
              dot: "bg-[#5B8CFF]",
              tone: "border-[#5B8CFF]/35 bg-[#5B8CFF]/10 text-[#93C5FD]",
            };

  const navItems = primaryBusiness
    ? [
        {
          label: "Overview",
          href: "/dashboard",
          active: true,
          Icon: LayoutDashboard,
        },
        {
          label: "Opportunities",
          href: `/businesses/${primaryBusiness.id}/opportunities`,
          badge: opportunities.length,
          Icon: Radar,
        },
        {
          label: "Contacts",
          href: `/businesses/${primaryBusiness.id}/contacts`,
          badge: counts.totalContacts,
          Icon: Users,
        },
        {
          label: "Products",
          href: `/businesses/${primaryBusiness.id}/products`,
          badge: productCount,
          Icon: Package,
        },
        {
          label: "Outreach",
          href: `/businesses/${primaryBusiness.id}/emails`,
          badge: counts.drafts > 0 ? counts.drafts : undefined,
          Icon: Mail,
        },
        {
          label: "Automation",
          href: `/businesses/${primaryBusiness.id}/automation`,
          Icon: Zap,
        },
        { label: "Settings", href: "/settings", Icon: Settings },
      ]
    : [
        {
          label: "Overview",
          href: "/dashboard",
          active: true,
          Icon: LayoutDashboard,
        },
        { label: "Settings", href: "/settings", Icon: Settings },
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
    <div className="min-h-screen bg-[#080B14] text-[#F1F5F9] lg:flex">
      {/* STICKY 7-SECTION DARK SIDEBAR */}
      <aside className="flex flex-col border-b border-[#263247]/80 bg-[#0A0F1B] px-4 py-5 lg:sticky lg:top-0 lg:h-screen lg:w-64 lg:shrink-0 lg:border-b-0 lg:border-r">
        <div className="px-2">
          <BrandMark href="/dashboard" />
        </div>

        <nav
          aria-label="Main navigation"
          className="mt-6 flex flex-wrap gap-1 lg:flex-col"
        >
          {navItems.map((item) => {
            const Icon = item.Icon;
            return (
              <Link
                key={item.label}
                href={item.href}
                aria-current={item.active ? "page" : undefined}
                className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150 ${
                  item.active
                    ? "bg-[#5B8CFF]/15 text-[#93C5FD] ring-1 ring-inset ring-[#5B8CFF]/30"
                    : "text-[#A1AEC2] hover:bg-[#151D2E] hover:text-[#F1F5F9]"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0" strokeWidth={1.85} />
                  <span>{item.label}</span>
                </span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="rounded-full border border-[#263247] bg-[#0D1220] px-2 py-0.5 text-[11px] font-medium text-[#A1AEC2]">
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="mt-5 space-y-1.5 border-t border-[#263247]/80 pt-4">
          <Link
            href={
              primaryBusiness
                ? `/assistant?businessId=${primaryBusiness.id}`
                : "/assistant"
            }
            className="flex items-center justify-between rounded-lg border border-[#8B5CF6]/30 bg-[#8B5CF6]/10 px-3 py-2 text-xs font-medium text-[#C4B5FD] transition-colors hover:bg-[#8B5CF6]/15"
          >
            <span className="flex items-center gap-2">
              <Sparkles className="h-3.5 w-3.5 text-[#8B5CF6]" />
              <span>Personal AI Assistant</span>
            </span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          {primaryBusiness && (
            <Link
              href={`/businesses/${primaryBusiness.id}/billing`}
              className="block rounded-lg px-3 py-1.5 text-xs font-medium text-[#718096] transition-colors hover:bg-[#151D2E] hover:text-[#F1F5F9]"
            >
              Plan: {userPlan.limits.displayName}
            </Link>
          )}
          {canAddBusiness && (
            <Link
              href={primaryBusiness ? "/onboarding?mode=new" : "/onboarding"}
              className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-[#A1AEC2] transition-colors hover:bg-[#151D2E] hover:text-[#F1F5F9]"
            >
              <Plus className="h-3.5 w-3.5 text-[#5B8CFF]" />
              <span>
                Add Business ({businesses.length}/{userPlan.limits.maxBusinesses})
              </span>
            </Link>
          )}
        </div>

        <div className="mt-6 border-t border-[#263247]/80 pt-4 lg:mt-auto">
          <div className="px-2">
            <p className="truncate text-xs font-semibold text-[#F1F5F9]">
              {session.user.name || "Account"}
            </p>
            <p className="truncate text-[11px] text-[#718096]">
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
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </form>
        </div>
      </aside>

      {/* MAIN INTELLIGENCE COMMAND CENTER */}
      <main className="animate-page-in min-w-0 flex-1 px-5 py-7 pb-24 sm:px-8 lg:pb-10">
        <div className="mx-auto max-w-5xl space-y-6">
          {/* TOP BAR */}
          <header className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl font-semibold tracking-tight text-[#F1F5F9]">
                  {primaryBusiness ? primaryBusiness.name : "Workspace Overview"}
                </h1>
                {primaryBusiness && (
                  <Link
                    href={`/businesses/${primaryBusiness.id}/automation`}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-opacity hover:opacity-90 ${automationStatus.tone}`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${automationStatus.dot}`}
                    />
                    Automation: {automationStatus.label}
                  </Link>
                )}
              </div>
              <p className="mt-1 text-xs text-[#A1AEC2]">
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

          {/* 1-CLICK HANDS-FREE AUTOPILOT COMMAND CARD */}
          {primaryBusiness && (() => {
            const bp = parseBusinessBlueprint(primaryBusiness.description);
            const initialAutoSend =
              bp.autopilotMode === "FULL_AUTOPILOT" &&
              bp.autoSendAuthorized === true;
            return (
              <HandsFreeAutopilotBanner
                businessId={primaryBusiness.id}
                businessName={primaryBusiness.name}
                initialEnabled={Boolean(schedule?.enabled)}
                initialAutoSend={initialAutoSend}
                emailsSentToday={dailyQuota.dailyEmailsSent.used}
                dailyEmailLimit={dailyQuota.dailyEmailsSent.limit}
                lastSuccessAt={schedule?.lastSuccessAt ?? null}
              />
            );
          })()}

          {/* 4 NEUTRAL DARK METRIC CARDS WITH SUBTLE ACCENT DETAILS */}
          <section
            aria-label="Key metrics"
            className="grid grid-cols-2 gap-4 lg:grid-cols-4"
          >
            {[
              {
                label: "Opportunities",
                value: opportunities.length,
                sub: "Source-backed projects",
                Icon: Radar,
                accent: "text-[#5B8CFF]",
              },
              {
                label: "High Matches",
                value: highMatches,
                sub: "Score 65+ product fit",
                Icon: Sparkles,
                accent: "text-[#8B5CF6]",
              },
              {
                label: "Contacts Discovered",
                value: counts.totalContacts,
                sub: "Public stakeholders",
                Icon: Users,
                accent: "text-[#2DD4BF]",
              },
              {
                label: "Drafts Awaiting Review",
                value: counts.drafts,
                sub: `${counts.sent} sent total`,
                Icon: Mail,
                accent: "text-[#38BDF8]",
              },
            ].map((stat) => {
              const Icon = stat.Icon;
              return (
                <div
                  key={stat.label}
                  className="surface-card surface-interactive p-5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-[#A1AEC2]">
                      {stat.label}
                    </p>
                    <Icon className={`h-4 w-4 ${stat.accent}`} strokeWidth={1.85} />
                  </div>
                  <p className="mt-2.5 text-3xl font-semibold tracking-tight text-[#F1F5F9]">
                    {stat.value}
                  </p>
                  <p className="mt-1 text-xs text-[#718096]">{stat.sub}</p>
                </div>
              );
            })}
          </section>

          {/* TASKS REQUIRING ATTENTION */}
          {attentionItems.length > 0 && (
            <section className="surface-card p-5">
              <h2 className="text-sm font-semibold text-[#F1F5F9]">
                Needs Your Attention
              </h2>
              <div className="mt-3 divide-y divide-[#263247]/80">
                {attentionItems.map((task) => (
                  <div
                    key={task.label}
                    className="flex flex-wrap items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                  >
                    <p className="text-sm text-[#A1AEC2]">{task.label}</p>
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
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#263247] px-5 py-4">
              <div>
                <h2 className="text-sm font-semibold text-[#F1F5F9]">
                  Latest Relevant Opportunities
                </h2>
                <p className="text-xs text-[#A1AEC2]">
                  Ranked by product-to-project relevance score with preserved source URLs.
                </p>
              </div>
              {primaryBusiness && (
                <Link
                  href={`/businesses/${primaryBusiness.id}/opportunities`}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#5B8CFF] transition-colors hover:text-[#93C5FD]"
                >
                  <span>View all</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              )}
            </div>

            {opportunities.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-sm font-medium text-[#F1F5F9]">
                  No opportunities discovered yet
                </p>
                <p className="mt-1 text-xs text-[#A1AEC2]">
                  Add your products and click Discover Projects (or enable
                  Automation) to surface matching B2B projects.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[620px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#263247] bg-[#0D1220] text-xs font-medium text-[#718096]">
                      <th className="px-5 py-3">Project</th>
                      <th className="px-5 py-3">Location</th>
                      <th className="px-5 py-3">Stage</th>
                      <th className="px-5 py-3">Match</th>
                      <th className="px-5 py-3 text-right">Source</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#263247]/70">
                    {opportunities.slice(0, 8).map((opp) => (
                      <tr
                        key={opp.id}
                        className="transition-colors hover:bg-[#151D2E]"
                      >
                        <td className="px-5 py-3">
                          <Link
                            href={`/businesses/${opp.businessId}/opportunities/${opp.id}`}
                            className="font-medium text-[#F1F5F9] transition-colors hover:text-[#5B8CFF]"
                          >
                            {opp.projectName}
                          </Link>
                        </td>
                        <td className="px-5 py-3 text-xs text-[#A1AEC2]">
                          {opp.projectLocation || "—"}
                        </td>
                        <td className="px-5 py-3 text-xs text-[#A1AEC2]">
                          {opp.projectStage || opp.status}
                        </td>
                        <td className="px-5 py-3">
                          {(() => {
                            const match = classifyMatchScore(opp.relevanceScore);
                            const badgeTone =
                              match.tier === "EXCELLENT"
                                ? "border-[#34D399]/35 bg-[#34D399]/10 text-[#6EE7B7]"
                                : match.tier === "STRONG"
                                  ? "border-[#2DD4BF]/35 bg-[#2DD4BF]/10 text-[#5EEAD4]"
                                  : match.tier === "POSSIBLE"
                                    ? "border-[#5B8CFF]/35 bg-[#5B8CFF]/10 text-[#93C5FD]"
                                    : "border-[#263247] bg-[#0D1220] text-[#A1AEC2]";
                            return (
                              <span
                                className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium ${badgeTone}`}
                              >
                                {opp.relevanceScore != null && (
                                  <span className="font-semibold">
                                    {opp.relevanceScore}/100
                                  </span>
                                )}
                                <span className="text-[11px] opacity-90">
                                  {match.label}
                                </span>
                              </span>
                            );
                          })()}
                        </td>
                        <td className="px-5 py-3 text-right text-xs">
                          {opp.sourceUrl ? (
                            <a
                              href={opp.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-medium text-[#38BDF8] hover:underline"
                            >
                              <span>Source</span>
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          ) : (
                            <span className="text-[#718096]">—</span>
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
                <h2 className="text-sm font-semibold text-[#F1F5F9]">
                  Recent Public Contacts
                </h2>
                {primaryBusiness && (
                  <Link
                    href={`/businesses/${primaryBusiness.id}/contacts`}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#5B8CFF] transition-colors hover:text-[#93C5FD]"
                  >
                    <span>Open Contacts</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                )}
              </div>

              {contacts.length === 0 ? (
                <p className="mt-4 text-xs text-[#A1AEC2]">
                  No public contacts researched yet. Qualified opportunities
                  automatically queue public stakeholder research.
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-[#263247]/80 text-xs">
                  {contacts.map((c) => (
                    <li
                      key={c.id}
                      className="flex items-center justify-between gap-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[#F1F5F9]">
                          {c.fullName}
                        </p>
                        <p className="truncate text-[#A1AEC2]">
                          {[c.role, c.organizationName].filter(Boolean).join(" · ") ||
                            "Public stakeholder"}
                        </p>
                      </div>
                      <span className="shrink-0 truncate font-mono text-[11px] text-[#A1AEC2]">
                        {c.email || "No email yet"}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="surface-card p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[#F1F5F9]">
                  Automation Status
                </h2>
                {primaryBusiness && (
                  <Link
                    href={`/businesses/${primaryBusiness.id}/automation`}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#5B8CFF] transition-colors hover:text-[#93C5FD]"
                  >
                    <span>Manage Automation</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                )}
              </div>

              <dl className="mt-4 space-y-2.5 text-xs">
                <div className="flex justify-between gap-4">
                  <dt className="text-[#718096]">Status</dt>
                  <dd className="font-semibold text-[#F1F5F9]">
                    {automationStatus.label}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-[#718096]">Search Interval</dt>
                  <dd className="font-medium text-[#F1F5F9]">
                    {schedule?.enabled
                      ? `Every ${schedule.intervalMinutes || 30} minutes`
                      : "Paused"}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-[#718096]">Last Successful Discovery</dt>
                  <dd className="font-medium text-[#F1F5F9]">
                    {schedule?.lastSuccessAt
                      ? new Date(schedule.lastSuccessAt).toLocaleString()
                      : "No completed run yet"}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-[#718096]">Worker Heartbeat</dt>
                  <dd className="font-medium text-[#F1F5F9]">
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
