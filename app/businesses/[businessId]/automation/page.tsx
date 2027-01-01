import { auth } from "@/auth";
import AutopilotActivityPanel from "@/components/dashboard/AutopilotActivityPanel";
import AutopilotControlPanel from "@/components/dashboard/AutopilotControlPanel";
import HandsFreeAutopilotBanner from "@/components/dashboard/HandsFreeAutopilotBanner";
import BusinessHeader from "@/components/layout/BusinessHeader";
import { getUserByEmail } from "@/src/lib/auth/sync-user";
import { parseBusinessBlueprint } from "@/src/lib/business/blueprint";
import { pool } from "@/src/lib/db/pool";
import { getUserDailyEmailQuota } from "@/src/lib/quotas/usage";
import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

export default async function BusinessAutomationPage({
  params,
}: {
  params: Promise<{ businessId: string }>;
}) {
  const session = await auth();
  if (!session?.user?.email) redirect("/login");
  const user = await getUserByEmail(session.user.email);
  if (!user) redirect("/login");

  const { businessId } = await params;
  const bizIdNum = Number(businessId);
  if (!Number.isInteger(bizIdNum) || bizIdNum <= 0) redirect("/dashboard");

  const [bizRes, dailyQuota] = await Promise.all([
    pool.query<{
      id: number;
      name: string;
      description: string | null;
      scheduleEnabled: boolean | null;
      lastSuccessAt: string | null;
    }>(
      `
      SELECT
        b."id",
        b."name",
        b."description",
        ds."enabled" AS "scheduleEnabled",
        ds."lastSuccessAt"
      FROM "business" b
      LEFT JOIN "discoverySchedule" ds ON ds."businessId" = b."id"
      WHERE b."userId" = $1
      ORDER BY b."createdAt" DESC, b."id" DESC
      `,
      [user.id]
    ),
    getUserDailyEmailQuota(user.id),
  ]);

  const current = bizRes.rows.find((b) => b.id === bizIdNum);
  if (!current) redirect("/dashboard");

  const bp = parseBusinessBlueprint(current.description);
  const initialAutoSend =
    bp.autopilotMode === "FULL_AUTOPILOT" && bp.autoSendAuthorized === true;

  return (
    <main className="min-h-screen pb-24 text-[#F1F5F9]">
      <BusinessHeader
        businessId={current.id}
        title="Hands-Free Automation"
        subtitle="Turn it on once—BuildLead AI automatically discovers projects, finds decision-maker emails, sends tailored outreach, and runs 30-day follow-ups even when you close the app."
        action={
          <Link
            href={`/businesses/${current.id}/emails`}
            className="btn-secondary px-4 py-2 text-xs"
          >
            View Sent Emails →
          </Link>
        }
      />

      <div className="mx-auto max-w-5xl space-y-6 px-5 py-6 sm:px-8">
        <HandsFreeAutopilotBanner
          businessId={current.id}
          businessName={current.name}
          initialEnabled={Boolean(current.scheduleEnabled)}
          initialAutoSend={initialAutoSend}
          emailsSentToday={dailyQuota.dailyEmailsSent.used}
          dailyEmailLimit={dailyQuota.dailyEmailsSent.limit}
          lastSuccessAt={current.lastSuccessAt}
        />

        <details className="surface-card group p-5">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold text-[#F1F5F9]">
            <span>Advanced Schedule, Budgets &amp; Background Logs</span>
            <ChevronDown className="h-4 w-4 text-[#A1AEC2] transition-transform group-open:rotate-180" />
          </summary>
          <p className="mt-1 text-xs text-[#A1AEC2]">
            Optional fine-tuning for search intervals, provider budgets, and job queue history.
          </p>
          <div className="mt-5 space-y-6">
            <AutopilotActivityPanel
              businessId={current.id}
              businessName={current.name}
            />
            <AutopilotControlPanel
              businessId={current.id}
              businessName={current.name}
              businesses={bizRes.rows.map((b) => ({ id: b.id, name: b.name }))}
            />
          </div>
        </details>
      </div>
    </main>
  );
}
