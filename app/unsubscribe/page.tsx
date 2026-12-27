import Link from "next/link";
import {
  suppressEmailAddress,
  verifyUnsubscribeToken,
} from "@/src/lib/outreach/suppression";

export const metadata = {
  title: "Unsubscribe — BuildLead AI",
  description: "Manage your email outreach preferences for BuildLead AI.",
};

export default async function UnsubscribePage({
  searchParams,
}: {
  searchParams: Promise<{ b?: string; e?: string; t?: string }>;
}) {
  const params = await searchParams;
  const businessId = Number(params.b);
  const email = (params.e || "").trim().toLowerCase();
  const token = (params.t || "").trim();

  let status: "unsubscribed" | "invalid" = "invalid";

  if (verifyUnsubscribeToken({ businessId, email, token })) {
    try {
      await suppressEmailAddress({
        businessId,
        email,
        reason: "RECIPIENT_UNSUBSCRIBED",
      });
      status = "unsubscribed";
    } catch {
      status = "invalid";
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-5 py-16 text-slate-100">
      <div className="card-elevated w-full max-w-md rounded-2xl p-8 text-center">
        {status === "unsubscribed" ? (
          <>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-400">
              Preferences Updated
            </p>
            <h1 className="mt-2 text-2xl font-bold text-white">
              You have been unsubscribed
            </h1>
            <p className="mt-3 text-sm leading-6 text-slate-300">
              <span className="font-mono text-white">{email}</span> has been
              added to the permanent suppression list for this sender. You will
              not receive further outreach emails from them through BuildLead AI.
            </p>
          </>
        ) : (
          <>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-amber-400">
              Unsubscribe Link
            </p>
            <h1 className="mt-2 text-2xl font-bold text-white">
              Invalid or incomplete link
            </h1>
            <p className="mt-3 text-sm leading-6 text-slate-300">
              This unsubscribe link is missing a valid verification token. If
              you received an email via BuildLead AI and wish to opt out, reply
              with &ldquo;Unsubscribe&rdquo; or use the link directly from the
              original email footer.
            </p>
          </>
        )}

        <Link
          href="/"
          className="mt-6 inline-block rounded-xl border border-white/[0.14] bg-white/[0.04] px-5 py-2.5 text-xs font-semibold text-slate-200 transition hover:bg-white/[0.08]"
        >
          Return to BuildLead AI
        </Link>
      </div>
    </main>
  );
}
