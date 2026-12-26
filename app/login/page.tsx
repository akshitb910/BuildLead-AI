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
    // Allow Next.js redirect errors to propagate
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
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#f5f7fb] px-5 py-12 text-slate-900">
      <Link href="/" className="mb-8 flex items-center gap-2.5">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white shadow-md shadow-blue-200">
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
        <span className="text-xl font-bold tracking-tight text-slate-900">
          BuildLead <span className="text-blue-600">AI</span>
        </span>
      </Link>

      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 shadow-xl shadow-slate-200/60">
        <p className="text-xs font-bold uppercase tracking-wider text-blue-600">
          Workspace Sign In
        </p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
          Welcome to BuildLead AI
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">
          Sign in with Google to discover upcoming projects, match your product
          catalog, find decision-makers, and draft tailored outreach.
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
            className="flex w-full items-center justify-center gap-3 rounded-xl bg-slate-900 px-6 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800"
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

        <div className="mt-6 space-y-2 border-t border-slate-100 pt-5 text-xs text-slate-500">
          <p>✓ Free starter tier included — no credit card required</p>
          <p>✓ Isolated multi-tenant workspace for your businesses</p>
        </div>
      </div>

      <Link
        href="/"
        className="mt-6 text-xs font-medium text-slate-500 hover:text-slate-800"
      >
        ← Back to homepage
      </Link>
    </main>
  );
}