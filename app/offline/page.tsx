"use client";

import Link from "next/link";

export default function OfflinePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-5 py-12 text-center text-slate-100">
      <div className="card-elevated w-full max-w-md rounded-3xl p-8">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-500/15 text-sky-300 ring-1 ring-sky-400/30">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            className="h-7 w-7"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <path
              d="M2 8.82a15.91 15.91 0 0 1 20 0M5 12.86a10.94 10.94 0 0 1 14 0M8.5 16.43a5.95 5.95 0 0 1 7 0M12 20h.01"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path d="M3 3l18 18" strokeLinecap="round" />
          </svg>
        </div>

        <h1 className="mt-5 text-2xl font-bold tracking-tight text-white">
          You&apos;re Offline
        </h1>
        <p className="mt-2.5 text-sm leading-6 text-slate-300">
          BuildLead AI could not reach the server. Live project discovery, AI
          matching, Personal AI chat, and email sending require an active
          internet connection.
        </p>

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="btn-primary-pro rounded-xl px-6 py-3 text-sm font-semibold text-white"
          >
            Retry Connection
          </button>
          <Link
            href="/dashboard"
            className="rounded-xl border border-white/[0.14] bg-white/[0.04] px-5 py-3 text-sm font-semibold text-slate-200 transition hover:bg-white/[0.08]"
          >
            Open Dashboard
          </Link>
        </div>

        <p className="mt-5 text-[11px] leading-5 text-slate-500">
          For your security, private business records, contacts, and emails are
          never stored in shared browser caches.
        </p>
      </div>
    </main>
  );
}
