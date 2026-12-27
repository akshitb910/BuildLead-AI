"use client";

import { CheckCircle2, Download, Smartphone } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export default function LoginInstallAppButton() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [showManualHint, setShowManualHint] = useState(false);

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
      setShowManualHint(false);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  async function handleInstall() {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setIsInstalled(true);
      }
      setDeferredPrompt(null);
    } else {
      setShowManualHint((v) => !v);
    }
  }

  if (isInstalled) {
    return (
      <div className="surface-card flex items-center gap-2.5 px-4 py-3 text-xs text-[#34D399]">
        <CheckCircle2 className="h-4 w-4 shrink-0" />
        <span>BuildLead AI is installed on this device.</span>
      </div>
    );
  }

  return (
    <div className="surface-card p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#263247] bg-[#0D1220] text-[#38BDF8]">
            <Smartphone className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-semibold text-[#F1F5F9]">
              Install BuildLead AI App
            </p>
            <p className="text-[11px] text-[#A1AEC2]">
              Android PWA &amp; signed APK available
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleInstall}
          className="btn-secondary px-3 py-1.5 text-xs"
        >
          <Download className="h-3.5 w-3.5 text-[#5B8CFF]" />
          Install
        </button>
      </div>

      {showManualHint && (
        <div className="mt-3 rounded-lg border border-[#263247] bg-[#0D1220] p-3 text-[11px] leading-5 text-[#A1AEC2]">
          <p className="font-medium text-[#F1F5F9]">
            How to install on Android or iOS:
          </p>
          <p className="mt-1">
            In Chrome on Android, tap the menu (⋮) →{" "}
            <strong className="text-[#F1F5F9]">Install app</strong>. On iPhone
            Safari, tap Share →{" "}
            <strong className="text-[#F1F5F9]">Add to Home Screen</strong>, or{" "}
            <Link
              href="/download"
              className="font-medium text-[#5B8CFF] hover:underline"
            >
              download the signed Android APK
            </Link>
            .
          </p>
        </div>
      )}
    </div>
  );
}
