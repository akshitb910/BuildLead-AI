"use client";

import BrandMark from "@/components/ui/BrandMark";
import { RefreshCw, WifiOff } from "lucide-react";

export default function OfflinePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#080B14] px-5 py-12 text-center text-[#F1F5F9]">
      <BrandMark href="/" />

      <div className="surface-elevated mt-8 w-full max-w-md p-7">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[#263247] bg-[#0D1220] text-[#FBBF24]">
          <WifiOff className="h-6 w-6" />
        </div>

        <h1 className="mt-4 text-xl font-semibold text-[#F1F5F9]">
          You&apos;re currently offline
        </h1>
        <p className="mt-2 text-xs leading-6 text-[#A1AEC2]">
          Live project discovery, AI matching, contact research, and email
          sending require an active internet connection. Reconnect and retry to
          resume your BuildLead AI workspace.
        </p>

        <button
          type="button"
          onClick={() => window.location.reload()}
          className="btn-primary mt-6 w-full py-2.5 text-sm"
        >
          <RefreshCw className="h-4 w-4" />
          Retry Connection
        </button>
      </div>
    </main>
  );
}
