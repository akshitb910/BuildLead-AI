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
      "Direct install prompt is not active in this browser session. In Android Chrome tap ⋮ → Install app. On iPhone Safari tap Share → Add to Home Screen."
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
            className="btn-primary min-h-[44px] px-5 py-2.5 text-sm disabled:opacity-50"
          >
            {installing
              ? "Opening Install Prompt..."
              : installPrompt
                ? "Install BuildLead AI (1-Tap)"
                : "Install via Chrome (PWA)"}
          </button>
        ) : (
          <span className="inline-flex min-h-[44px] items-center rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-800">
            ✓ Installed on This Device
          </span>
        )}

        {apkAvailable ? (
          <a
            href={apkUrl}
            download={apkFileName}
            className="btn-secondary min-h-[44px] gap-2 px-5 py-2.5 text-sm"
          >
            <span>Download Android APK (v{versionName})</span>
            {apkSizeLabel && (
              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-600">
                {apkSizeLabel}
              </span>
            )}
          </a>
        ) : (
          <span className="rounded-xl border border-slate-200 bg-slate-100 px-4 py-2 text-xs font-medium text-slate-600">
            Android APK is being prepared — use Chrome Install above
          </span>
        )}
      </div>

      {manualNotice && (
        <div
          role="status"
          className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs leading-5 text-blue-900"
        >
          {manualNotice}
        </div>
      )}
    </div>
  );
}
