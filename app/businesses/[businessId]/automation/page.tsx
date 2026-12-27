import { auth } from "@/auth";
import AutopilotActivityPanel from "@/components/dashboard/AutopilotActivityPanel";
import AutopilotControlPanel from "@/components/dashboard/AutopilotControlPanel";
import BusinessHeader from "@/components/layout/BusinessHeader";
import { getUserByEmail } from "@/src/lib/auth/sync-user";
import { pool } from "@/src/lib/db/pool";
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

  const bizRes = await pool.query<{ id: number; name: string }>(
    `SELECT "id", "name" FROM "business" WHERE "userId" = $1 ORDER BY "createdAt" DESC, "id" DESC`,
    [user.id]
  );

  const current = bizRes.rows.find((b) => b.id === bizIdNum);
  if (!current) redirect("/dashboard");

  return (
    <main className="min-h-screen pb-24 text-slate-100">
      <BusinessHeader
        businessId={current.id}
        title="Automation & Background Intelligence"
        subtitle="Configure recurring project discovery, public contact research, provider budgets, and outreach safeguards."
        action={
          <Link
            href={`/businesses/${current.id}/opportunities`}
            className="rounded-xl border border-white/[0.14] bg-white/[0.05] px-4 py-2 text-xs font-semibold text-white transition hover:bg-white/[0.1]"
          >
            View Opportunities →
          </Link>
        }
      />

      <div className="mx-auto max-w-6xl space-y-6 px-5 py-6 sm:px-8">
        <AutopilotActivityPanel
          businessId={current.id}
          businessName={current.name}
        />
        <AutopilotControlPanel
          businessId={current.id}
          businessName={current.name}
          businesses={bizRes.rows}
        />
      </div>
    </main>
  );
}
