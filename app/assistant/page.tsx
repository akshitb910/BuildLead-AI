import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import PersonalAiChat from "@/components/assistant/PersonalAiChat";
import { getUserByEmail } from "@/src/lib/auth/sync-user";

export const metadata: Metadata = {
  title: "Personal AI Assistant",
  description:
    "Chat with your BuildLead AI Personal AI about your business strategy, discovered projects, outreach performance, and 24/7 autonomous sending.",
};

export default async function AssistantPage({
  searchParams,
}: {
  searchParams: Promise<{ businessId?: string }>;
}) {
  const session = await auth();
  if (!session?.user?.email) {
    redirect("/login");
  }
  const user = await getUserByEmail(session.user.email);
  if (!user) {
    redirect("/login");
  }

  const resolvedParams = await searchParams;
  const parsedId = Number(resolvedParams?.businessId);
  const initialBusinessId =
    Number.isInteger(parsedId) && parsedId > 0 ? parsedId : null;

  return (
    <main className="relative flex min-h-screen flex-col text-slate-100">
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#050811]/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-sky-400 text-white shadow-md shadow-blue-500/25">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className="h-4 w-4"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path
                  d="M3 21V9l9-6 9 6v12h-6v-7h-6v7H3Z"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <span className="text-base font-bold tracking-tight text-white">
              BuildLead <span className="text-sky-400">AI</span>
              <span className="ml-2 rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
                Personal AI
              </span>
            </span>
          </Link>

          <nav className="flex items-center gap-2 text-xs font-semibold">
            <Link
              href="/dashboard"
              className="rounded-xl border border-white/[0.1] bg-white/[0.04] px-3 py-1.5 text-slate-200 transition hover:bg-white/[0.08]"
            >
              Dashboard
            </Link>
            <Link
              href="/mobile-app"
              className="hidden rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-1.5 text-sky-300 transition hover:bg-sky-500/20 sm:inline-block"
            >
              Mobile App
            </Link>
          </nav>
        </div>
      </header>

      <PersonalAiChat initialBusinessId={initialBusinessId} />
    </main>
  );
}
