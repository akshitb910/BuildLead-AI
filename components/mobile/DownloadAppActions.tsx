"use client";

import { useEffect, useState } from "react";
import type { DeferredInstallPromptEvent } from "@/components/mobile/PwaRegistrar";

export default function DownloadAppActions({
  apkAvailable,
  apkUrl,
  apkFileName,
  apkSizeLabel,
  versionName,
}: {
  apkAvailable: boolean;
  apkUrl: string;
  apkFileName: string;
  apkSizeLabel: string | null;
  versionName: string;
}) {
  const [installPrompt, setInstallPrompt] =
    useState<DeferredInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [manualNotice, setManualNotice] = useState("");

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
      setManualNotice("BuildLead AI has been installed on your device.");
    };

    window.addEventListener("buildlead:install-ready", onReady);
    window.addEventListener("buildlead:installed", onInstalled);
    return () => {
      active = false;
      window.removeEventListener("buildlead:install-ready", onReady);
      window.removeEventListener("buildlead:installed", onInstalled);
    };
  }, []);

  async function handlePwaInstall() {
    if (installPrompt) {
      setInstalling(true);
      setManualNotice("");
      try {
        await installPrompt.prompt();
        const choice = await installPrompt.userChoice;
        if (choice.outcome === "accepted") {
          setManualNotice(
            "Install prompt accepted — your browser is adding BuildLead AI to your home screen."
          );
        } else {
          setManualNotice(
            "Installation was dismissed. You can install anytime from Chrome's ⋮ menu → Install app."
          );
        }
        setInstallPrompt(null);
      } finally {
        setInstalling(false);
      }
      return;
    }

    setManualNotice(
      "Direct install prompt is not active in this browser session. In Android Chrome tap the ⋮ menu → Install app (or Add to Home screen). On iPhone Safari tap Share → Add to Home Screen."
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        {!installed ? (
          <button
            type="button"
            disabled={installing}
            onClick={handlePwaInstall}
            className="btn-primary-pro min-h-[46px] rounded-xl px-6 py-3 text-sm font-semibold text-white disabled:opacity-50"
          >
            {installing
              ? "Opening Install Prompt..."
              : installPrompt
                ? "Install BuildLead AI (1-Tap) →"
                : "Install BuildLead AI (Chrome / PWA)"}
          </button>
        ) : (
          <span className="inline-flex min-h-[46px] items-center rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-5 py-2.5 text-sm font-semibold text-emerald-200">
            ✓ BuildLead AI Is Installed on This Device
          </span>
        )}

        {apkAvailable ? (
          <a
            href={apkUrl}
            download={apkFileName}
            className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-5 py-3 text-sm font-semibold text-emerald-100 transition hover:bg-emerald-500/25"
          >
            <span>Download Android APK (v{versionName})</span>
            {apkSizeLabel && (
              <span className="rounded-md bg-black/25 px-1.5 py-0.5 text-[11px] font-medium text-emerald-200">
                {apkSizeLabel}
              </span>
            )}
          </a>
        ) : (
          <span className="inline-flex min-h-[46px] items-center rounded-xl border border-white/[0.12] bg-white/[0.04] px-4 py-2.5 text-xs font-medium text-slate-300">
            Android APK package is being prepared — use 1-Tap Chrome Install
            above right now
          </span>
        )}
      </div>

      {manualNotice && (
        <div
          role="status"
          className="rounded-xl border border-sky-500/30 bg-sky-500/10 px-4 py-3 text-xs leading-5 text-sky-100"
        >
          {manualNotice}
        </div>
      )}
    </div>
  );
}
