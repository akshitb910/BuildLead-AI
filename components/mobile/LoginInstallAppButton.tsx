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
      setStatusMsg("BuildLead AI app installed on your device.");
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
    <div className="surface-card mt-5 w-full max-w-md px-4 py-3.5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icons/icon-192.png"
            alt="BuildLead AI App Icon"
            width={36}
            height={36}
            className="h-9 w-9 shrink-0 rounded-lg border border-slate-200"
          />
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-slate-900">
              Install BuildLead AI App
            </p>
            <p className="truncate text-[11px] text-slate-500">
              Android, iPhone &amp; Desktop
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={installing}
          onClick={handleInstallClick}
          className="btn-secondary shrink-0 px-3 py-1.5 text-xs"
        >
          {installing ? "Installing..." : "Install App"}
        </button>
      </div>

      {statusMsg && (
        <p className="mt-2 text-xs font-medium text-emerald-700">{statusMsg}</p>
      )}

      {showSteps && (
        <div className="mt-3 space-y-1.5 border-t border-slate-200 pt-3 text-xs leading-5 text-slate-600">
          <p>
            <strong className="text-slate-900">Android (Chrome):</strong> Tap{" "}
            <strong>⋮</strong> → <strong>Install app</strong>.
          </p>
          <p>
            <strong className="text-slate-900">iPhone (Safari):</strong> Tap{" "}
            <strong>Share</strong> → <strong>Add to Home Screen</strong>.
          </p>
          <p className="pt-0.5">
            <a href="/download" className="font-semibold text-blue-600 hover:underline">
              Or download the signed Android APK →
            </a>
          </p>
        </div>
      )}
    </div>
  );
}
