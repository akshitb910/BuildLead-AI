"use client";

import { useEffect, useState } from "react";
import type { DeferredInstallPromptEvent } from "@/components/mobile/PwaRegistrar";

export default function LoginInstallAppButton() {
  const [installPrompt, setInstallPrompt] =
    useState<DeferredInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [showSteps, setShowSteps] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");

  useEffect(() => {
    if (typeof window === "undefined") return;

    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      const isStandalone =
        window.matchMedia("(display-mode: standalone)").matches ||
        Boolean((window.navigator as { standalone?: boolean }).standalone);
      if (isStandalone) {
        setInstalled(true);
      }
      if (window.__buildleadInstallPrompt) {
        setInstallPrompt(window.__buildleadInstallPrompt);
      }
    });

    const onReady = () => {
      if (window.__buildleadInstallPrompt) {
        setInstallPrompt(window.__buildleadInstallPrompt);
      }
    };
    const onInstalled = () => {
      setInstalled(true);
      setInstallPrompt(null);
      setShowSteps(false);
      setStatusMsg("BuildLead AI app installed on your device!");
    };

    window.addEventListener("buildlead:install-ready", onReady);
    window.addEventListener("buildlead:installed", onInstalled);
    return () => {
      active = false;
      window.removeEventListener("buildlead:install-ready", onReady);
      window.removeEventListener("buildlead:installed", onInstalled);
    };
  }, []);

  if (installed) {
    return null;
  }

  async function handleInstallClick() {
    if (installPrompt) {
      setInstalling(true);
      try {
        await installPrompt.prompt();
        const choice = await installPrompt.userChoice;
        if (choice.outcome === "accepted") {
          setInstalled(true);
          setStatusMsg("Installing BuildLead AI...");
        }
        setInstallPrompt(null);
      } finally {
        setInstalling(false);
      }
      return;
    }
    setShowSteps((prev) => !prev);
  }

  return (
    <div className="mt-5 w-full max-w-md rounded-2xl border border-white/[0.09] bg-white/[0.03] px-4 py-3.5 backdrop-blur-md">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icons/icon-192.png"
            alt="BuildLead AI App Icon"
            width={36}
            height={36}
            className="h-9 w-9 shrink-0 rounded-xl ring-1 ring-white/15"
          />
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-white">
              Install BuildLead AI App
            </p>
            <p className="truncate text-[11px] text-slate-400">
              Android, iPhone &amp; Desktop · 1-tap access
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={installing}
          onClick={handleInstallClick}
          className="shrink-0 rounded-xl border border-sky-400/35 bg-sky-500/15 px-3.5 py-2 text-xs font-semibold text-sky-200 transition hover:bg-sky-500/25 disabled:opacity-50"
        >
          {installing ? "Installing..." : "Install App"}
        </button>
      </div>

      {statusMsg && (
        <p className="mt-2.5 text-[11px] font-medium text-emerald-300">
          {statusMsg}
        </p>
      )}

      {showSteps && (
        <div className="mt-3 space-y-2 border-t border-white/[0.08] pt-3 text-[11px] leading-relaxed text-slate-300">
          <p>
            <strong className="text-emerald-300">Android (Chrome):</strong> Tap
            the <strong className="text-white">⋮</strong> menu →{" "}
            <strong className="text-white">Install app</strong>.
          </p>
          <p>
            <strong className="text-sky-300">iPhone / iPad (Safari):</strong>{" "}
            Tap <strong className="text-white">Share</strong> →{" "}
            <strong className="text-white">Add to Home Screen</strong>.
          </p>
          <p className="pt-1">
            <a
              href="/download"
              className="font-semibold text-sky-400 hover:underline"
            >
              Or download the Android APK directly →
            </a>
          </p>
        </div>
      )}
    </div>
  );
}
