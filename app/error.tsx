"use client";

import BrandMark from "@/components/ui/BrandMark";
import { AlertTriangle, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";

export default function GlobalAppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("BuildLead AI route error:", error);
    void fetch("/api/monitoring/client-error", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: error?.message || "Client route error",
        digest: error?.digest || null,
        route:
          typeof window !== "undefined" ? window.location.pathname : null,
      }),
      keepalive: true,
    }).catch(() => undefined);
  }, [error]);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#080B14] px-5 py-12 text-center text-[#F1F5F9]">
      <BrandMark href="/" />

      <div className="surface-elevated mt-8 w-full max-w-md p-7">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[#FB7185]/35 bg-[#FB7185]/10 text-[#FB7185]">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-xl font-semibold text-[#F1F5F9]">
          Something went wrong
        </h1>
        <p className="mt-2 text-xs leading-6 text-[#A1AEC2]">
          An unexpected error occurred while loading this page. Your saved data
          is safe—try reloading or return to your workspace overview.
        </p>

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => reset()}
            className="btn-primary px-4 py-2.5 text-xs"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Try Again
          </button>
          <Link href="/dashboard" className="btn-secondary px-4 py-2.5 text-xs">
            Back to Overview
          </Link>
        </div>
      </div>
    </main>
  );
}
