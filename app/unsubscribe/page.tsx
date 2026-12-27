import PublicFooter from "@/components/layout/PublicFooter";
import PublicHeader from "@/components/layout/PublicHeader";
import { CheckCircle2, MailX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Email Unsubscribe",
  description: "Manage email opt-out preferences for BuildLead AI outreach.",
  robots: { index: false, follow: false },
};

export default async function UnsubscribePage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; status?: string }>;
}) {
  const sp = await searchParams;
  const email = sp.email?.trim() || "";
  const confirmed = sp.status === "unsubscribed" || Boolean(email);

  return (
    <div className="flex min-h-screen flex-col bg-[#080B14] text-[#F1F5F9]">
      <PublicHeader />

      <main className="animate-page-in mx-auto flex w-full max-w-lg flex-1 flex-col justify-center px-5 py-16">
        <div className="surface-elevated p-7 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[#263247] bg-[#0D1220] text-[#34D399]">
            {confirmed ? (
              <CheckCircle2 className="h-6 w-6" />
            ) : (
              <MailX className="h-6 w-6 text-[#5B8CFF]" />
            )}
          </div>

          <h1 className="mt-4 text-xl font-semibold text-[#F1F5F9]">
            {confirmed ? "Opt-Out Confirmed" : "Email Opt-Out & Suppression"}
          </h1>

          <p className="mt-2 text-xs leading-6 text-[#A1AEC2]">
            {email ? (
              <>
                <strong className="text-[#F1F5F9]">{email}</strong> has been
                added to our permanent suppression list and will not receive
                further outreach emails from BuildLead AI.
              </>
            ) : (
              "Use the unsubscribe link from any outreach email, or contact us directly to permanently suppress your business email address."
            )}
          </p>

          <div className="mt-6 flex justify-center gap-3">
            <Link href="/" className="btn-secondary px-4 py-2 text-xs">
              Return Home
            </Link>
            <Link href="/contact" className="btn-primary px-4 py-2 text-xs">
              Contact Support
            </Link>
          </div>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}
