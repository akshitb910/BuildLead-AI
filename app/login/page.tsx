import { auth, signIn } from "@/auth";
import OtpLoginForm from "@/components/auth/OtpLoginForm";
import PublicHeader from "@/components/layout/PublicHeader";
import LoginInstallAppButton from "@/components/mobile/LoginInstallAppButton";
import { ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Sign In",
  description:
    "Sign in to BuildLead AI with Google or Email OTP to discover B2B projects, match your products, and manage outreach.",
  alternates: { canonical: "/login" },
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ deleted?: string; error?: string }>;
}) {
  const session = await auth();
  if (session?.user?.email) {
    redirect("/dashboard");
  }

  const sp = await searchParams;

  return (
    <div className="flex min-h-screen flex-col bg-[#080B14] text-[#F1F5F9]">
      <PublicHeader isSignedIn={false} />

      <main className="animate-page-in mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 py-12">
        <div className="ai-surface p-6 sm:p-8">
          <div className="text-center">
            <h1 className="text-2xl font-semibold tracking-tight text-[#F1F5F9]">
              Sign in to BuildLead AI
            </h1>
            <p className="mt-1.5 text-xs leading-5 text-[#A1AEC2]">
              Access your B2B project intelligence workspace, product matching,
              and outreach drafts.
            </p>
          </div>

          {sp.deleted === "1" && (
            <div className="mt-5 rounded-lg border border-[#34D399]/30 bg-[#34D399]/10 px-3.5 py-2.5 text-xs text-[#6EE7B7]">
              Your account and workspace records have been permanently deleted.
            </div>
          )}

          {sp.error && (
            <div className="mt-5 rounded-lg border border-[#FB7185]/35 bg-[#FB7185]/10 px-3.5 py-2.5 text-xs text-[#FDA4AF]">
              Sign-in could not be completed. Please try again.
            </div>
          )}

          {/* Google OAuth */}
          <form
            action={async () => {
              "use server";
              await signIn("google", { redirectTo: "/dashboard" });
            }}
            className="mt-6"
          >
            <button
              type="submit"
              className="btn-primary w-full py-2.5 text-sm"
            >
              Continue with Google
            </button>
          </form>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-[#263247]" />
            <span className="text-[11px] font-medium uppercase tracking-wider text-[#718096]">
              or sign in with email code
            </span>
            <div className="h-px flex-1 bg-[#263247]" />
          </div>

          <OtpLoginForm />

          <div className="mt-5 flex items-center justify-center gap-1.5 text-[11px] text-[#718096]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#2DD4BF]" />
            <span>
              Protected by Auth.js ·{" "}
              <Link
                href="/privacy"
                className="text-[#A1AEC2] underline-offset-2 hover:text-[#F1F5F9] hover:underline"
              >
                Privacy
              </Link>{" "}
              &amp;{" "}
              <Link
                href="/terms"
                className="text-[#A1AEC2] underline-offset-2 hover:text-[#F1F5F9] hover:underline"
              >
                Terms
              </Link>
            </span>
          </div>
        </div>

        {/* Install App option on Login page */}
        <div className="mt-5">
          <LoginInstallAppButton />
        </div>
      </main>
    </div>
  );
}