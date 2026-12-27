import Link from "next/link";
import {
  suppressEmailAddress,
  verifyUnsubscribeToken,
} from "@/src/lib/outreach/suppression";

export const metadata = {
  title: "Unsubscribe",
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
    <main className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-5 py-16 text-slate-900">
      <div className="surface-card w-full max-w-md p-8 text-center">
        {status === "unsubscribed" ? (
          <>
            <p className="text-xs font-semibold uppercase tracking-widest text-emerald-700">
              Preferences Updated
            </p>
            <h1 className="mt-2 text-2xl font-bold text-slate-900">
              You have been unsubscribed
            </h1>
            <p className="mt-3 text-sm leading-6 text-slate-600">
              <strong className="text-slate-900">{email}</strong> has been added
              to the permanent suppression list and will not receive further
              outreach emails from this sender.
            </p>
          </>
        ) : (
          <>
            <p className="text-xs font-semibold uppercase tracking-widest text-amber-700">
              Invalid or Expired Link
            </p>
            <h1 className="mt-2 text-2xl font-bold text-slate-900">
              Could not verify unsubscribe link
            </h1>
            <p className="mt-3 text-sm leading-6 text-slate-600">
              Please use the unsubscribe link directly from your email, or reply
              &ldquo;unsubscribe&rdquo; to stop further messages.
            </p>
          </>
        )}

        <Link
          href="/"
          className="btn-secondary mt-6 px-5 py-2.5 text-xs"
        >
          Return to BuildLead AI
        </Link>
      </div>
    </main>
  );
}
