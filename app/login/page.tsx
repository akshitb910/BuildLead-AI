import { auth, signIn } from "@/auth";
import OtpLoginForm from "@/components/auth/OtpLoginForm";
import LoginInstallAppButton from "@/components/mobile/LoginInstallAppButton";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Sign In",
  description:
    "Sign in to BuildLead AI with Google or email verification code to manage your B2B project intelligence workspace.",
  alternates: {
    canonical: "/login",
  },
};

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
    <main className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-5 py-10 text-slate-900">
      <Link href="/" className="mb-6 flex items-center gap-2.5">
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            className="h-5 w-5"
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
        <span className="text-lg font-bold tracking-tight text-slate-900">
          BuildLead <span className="text-blue-600">AI</span>
        </span>
      </Link>

      <div className="surface-card w-full max-w-md p-7 sm:p-8">
        <h1 className="text-xl font-bold tracking-tight text-slate-900">
          Sign in to BuildLead AI
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Access your projects, product matches, contacts, and outreach.
        </p>

        <form
          className="mt-6"
          action={async () => {
            "use server";
            await signIn("google", {
              redirectTo: "/dashboard",
            });
          }}
        >
          <button
            type="submit"
            className="btn-secondary flex w-full items-center justify-center gap-3 px-4 py-2.5 text-sm"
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

        <div className="my-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-slate-200" />
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            or sign in with email code
          </span>
          <div className="h-px flex-1 bg-slate-200" />
        </div>

        <div className="rounded-xl bg-slate-900 p-4 text-slate-100">
          <OtpLoginForm />
        </div>

        <p className="mt-5 text-center text-xs leading-5 text-slate-500">
          By signing in, you agree to our{" "}
          <Link href="/terms" className="text-blue-600 hover:underline">
            Terms of Service
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="text-blue-600 hover:underline">
            Privacy Policy
          </Link>
          .
        </p>
      </div>

      <LoginInstallAppButton />

      <Link
        href="/"
        className="mt-6 text-xs font-medium text-slate-500 hover:text-slate-900"
      >
        ← Back to homepage
      </Link>
    </main>
  );
}