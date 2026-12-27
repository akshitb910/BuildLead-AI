"use client";

import { CheckCircle2, Download, Globe } from "lucide-react";
import { useEffect, useState } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export default function DownloadAppActions() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone ===
        true;
    if (standalone) {
      queueMicrotask(() => setIsInstalled(true));
      return;
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  async function handlePwaInstall() {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const res = await deferredPrompt.userChoice;
      if (res.outcome === "accepted") setIsInstalled(true);
      setDeferredPrompt(null);
    } else {
      setManualOpen((v) => !v);
    }
  }

  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <div className="ai-surface flex flex-col justify-between p-6">
        <div>
          <span className="inline-flex rounded-full border border-[#5B8CFF]/40 bg-[#5B8CFF]/15 px-2.5 py-0.5 text-[11px] font-medium text-[#93C5FD]">
            Recommended · Instant Updates
          </span>
          <h2 className="mt-3 text-lg font-semibold text-[#F1F5F9]">
            Install Web App (PWA)
          </h2>
          <p className="mt-1.5 text-xs leading-5 text-[#A1AEC2]">
            Installs directly from Google Chrome on Android with standalone
            full-screen mode, dark status bar, and automatic updates.
          </p>
        </div>

        <div className="mt-5">
          {isInstalled ? (
            <div className="inline-flex items-center gap-2 rounded-lg border border-[#34D399]/30 bg-[#34D399]/10 px-3.5 py-2 text-xs font-medium text-[#6EE7B7]">
              <CheckCircle2 className="h-4 w-4" />
              Already installed on this device
            </div>
          ) : (
            <button
              type="button"
              onClick={handlePwaInstall}
              className="btn-primary w-full py-2.5 text-sm"
            >
              <Globe className="h-4 w-4" />
              Install BuildLead AI
            </button>
          )}

          {manualOpen && !isInstalled && (
            <p className="mt-3 rounded-lg border border-[#263247] bg-[#0D1220] p-3 text-[11px] leading-5 text-[#A1AEC2]">
              Tap your browser menu (⋮) and select{" "}
              <strong className="text-[#F1F5F9]">Install app</strong> or{" "}
              <strong className="text-[#F1F5F9]">Add to Home screen</strong>.
            </p>
          )}
        </div>
      </div>

      <div className="surface-card flex flex-col justify-between p-6">
        <div>
          <span className="inline-flex rounded-full border border-[#263247] bg-[#0D1220] px-2.5 py-0.5 text-[11px] font-medium text-[#A1AEC2]">
            Signed Release APK · v1.0.0
          </span>
          <h2 className="mt-3 text-lg font-semibold text-[#F1F5F9]">
            Download Android APK
          </h2>
          <p className="mt-1.5 text-xs leading-5 text-[#A1AEC2]">
            Direct signed Android package verified via Digital Asset Links for
            https://buildlead.akshitb.com. Allow installs from your browser when
            prompted.
          </p>
        </div>

        <div className="mt-5">
          <a
            href="/downloads/buildlead-ai-v1.0.0.apk"
            download="buildlead-ai-v1.0.0.apk"
            className="btn-secondary w-full py-2.5 text-sm"
          >
            <Download className="h-4 w-4 text-[#5B8CFF]" />
            Download APK (33 KB)
          </a>
        </div>
      </div>
    </div>
  );
}
