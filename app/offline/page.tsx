"use client";

import Link from "next/link";

export default function OfflinePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-5 py-12 text-center text-slate-900">
      <div className="surface-card w-full max-w-md p-8">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            className="h-6 w-6"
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

        <h1 className="mt-4 text-xl font-bold text-slate-900">
          You&apos;re Offline
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          BuildLead AI could not reach the server. Live project discovery, AI
          matching, and email sending require an internet connection.
        </p>

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="btn-primary px-5 py-2.5 text-sm"
          >
            Retry Connection
          </button>
          <Link href="/dashboard" className="btn-secondary px-5 py-2.5 text-sm">
            Open Dashboard
          </Link>
        </div>
      </div>
    </main>
  );
}
