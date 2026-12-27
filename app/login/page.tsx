import { auth, signIn } from "@/auth";
import OtpLoginForm from "@/components/auth/OtpLoginForm";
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
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#080d18] px-5 py-10 text-slate-100">
      <Link href="/" className="mb-7 flex items-center gap-2.5">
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
        <span className="text-xl font-extrabold tracking-tight text-white">
          BuildLead <span className="text-cyan-300">AI</span>
        </span>
      </Link>

      <div className="card-elevated w-full max-w-md rounded-3xl p-7 sm:p-9">
        <h1 className="text-2xl font-extrabold tracking-tight text-white">
          Sign in &amp; verify your sender ID
        </h1>
        <p className="mt-1.5 text-sm text-slate-400">
          Enter your official email ID and mobile number. We verify them with a
          6-digit code and send outreach automatically on your behalf.
        </p>

        <div className="mt-6">
          <OtpLoginForm />
        </div>

        <div className="my-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-slate-800" />
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            or
          </span>
          <div className="h-px flex-1 bg-slate-800" />
        </div>

        <form
          action={async () => {
            "use server";
            await signIn("google", {
              redirectTo: "/dashboard",
            });
          }}
        >
          <button
            type="submit"
            className="flex w-full items-center justify-center gap-3 rounded-xl border border-slate-700 bg-slate-900/90 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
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
      </div>

      <Link
        href="/"
        className="mt-6 text-xs font-semibold text-slate-400 hover:text-white"
      >
        ← Back to homepage
      </Link>
    </main>
  );
}