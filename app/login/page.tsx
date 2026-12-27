import { auth, signIn } from "@/auth";
import Link from "next/link";
import { redirect } from "next/navigation";

export default async function LoginPage() {
  try {
    const session = await auth();
    if (session?.user?.email) {
      redirect("/dashboard");
    }
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "digest" in error &&
      typeof (error as { digest?: unknown }).digest === "string" &&
      (error as { digest: string }).digest.startsWith("NEXT_REDIRECT")
    ) {
      throw error;
    }
  }

  return (
    <main className="grid min-h-screen bg-[#080d18] text-slate-100 lg:grid-cols-2">
      {/* LEFT BRAND SHOWCASE */}
      <div className="bg-grid-subtle relative hidden flex-col justify-between overflow-hidden border-r border-slate-800/80 bg-gradient-to-br from-[#0b1326] via-[#090f1d] to-[#0f172a] p-12 text-white lg:flex">
        <div
          aria-hidden="true"
          className="animate-pulse-glow pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-blue-500/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="animate-float-slow pointer-events-none absolute -bottom-24 -left-24 h-96 w-96 rounded-full bg-indigo-500/20 blur-3xl"
        />

        <Link href="/" className="relative flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 via-indigo-500 to-cyan-500 text-white shadow-lg shadow-blue-500/30">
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
          <span className="text-xl font-extrabold tracking-tight">
            BuildLead <span className="text-cyan-300">AI</span>
          </span>
        </Link>

        <div className="relative max-w-lg space-y-6">
          <span className="inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/10 px-3.5 py-1 text-xs font-semibold text-blue-300">
            Firecrawl v2 + Gemini AI Intelligence
          </span>
          <h2 className="text-4xl font-extrabold leading-tight tracking-tight">
            Find the exact decision-maker and land in their inbox automatically.
          </h2>
          <p className="text-sm leading-6 text-slate-300">
            Tell BuildLead AI what you sell and who your ideal buyers are. Our
            Apollo-inspired 4-pass AI discovers real opportunities, verifies
            decision-maker emails, writes tailored pitches, and follows up daily
            until they reply.
          </p>

          <div className="grid grid-cols-2 gap-3 pt-2">
            {[
              ["Universal Client ICP", "Any industry, buyers & geographies"],
              ["4-Pass Waterfall Finder", "LinkedIn, @domain & live DNS MX"],
              ["Zero-Touch Autopilot", "Auto-discovers & emails decision-makers"],
              ["30-Day Follow-Ups", "Auto-stops on reply or bounce"],
            ].map(([title, sub]) => (
              <div
                key={title}
                className="rounded-2xl border border-slate-700/60 bg-slate-900/60 p-4 backdrop-blur"
              >
                <p className="text-xs font-bold text-white">{title}</p>
                <p className="mt-1 text-[11px] text-slate-400">{sub}</p>
              </div>
            ))}
          </div>
        </div>

        <p className="relative text-xs text-slate-500">
          BuildLead AI · Enterprise B2B Sales Intelligence
        </p>
      </div>

      {/* RIGHT SIGN-IN PANEL */}
      <div className="flex flex-col items-center justify-center px-6 py-12">
        <Link href="/" className="mb-8 flex items-center gap-2.5 lg:hidden">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-lg">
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
          <span className="text-xl font-extrabold tracking-tight text-white">
            BuildLead <span className="text-cyan-300">AI</span>
          </span>
        </Link>

        <div className="card-elevated w-full max-w-md rounded-3xl p-8 sm:p-10">
          <p className="text-xs font-bold uppercase tracking-wider text-blue-400">
            Workspace Sign In
          </p>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-white">
            Sign in to BuildLead AI
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-400">
            Continue with Google to configure your ideal clients, discover
            projects, and launch AI outreach.
          </p>

          <form
            className="mt-7"
            action={async () => {
              "use server";
              await signIn("google", {
                redirectTo: "/dashboard",
              });
            }}
          >
            <button
              type="submit"
              className="flex w-full items-center justify-center gap-3 rounded-xl bg-white px-6 py-3.5 text-sm font-semibold text-slate-900 shadow-lg shadow-white/10 transition hover:bg-slate-100"
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              Continue with Google
            </button>
          </form>

          <div className="mt-6 space-y-2 border-t border-slate-800 pt-5 text-xs text-slate-400">
            <p>✓ Free starter tier included — no credit card required</p>
            <p>✓ Isolated multi-tenant workspace for your businesses</p>
          </div>
        </div>

        <Link
          href="/"
          className="mt-6 text-xs font-semibold text-slate-400 hover:text-white"
        >
          ← Back to homepage
        </Link>
      </div>
    </main>
  );
}