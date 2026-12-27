"use client";

import { useEffect } from "react";

export type DeferredInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

declare global {
  interface Window {
    __buildleadInstallPrompt?: DeferredInstallPromptEvent | null;
  }
}

export default function PwaRegistrar() {
  useEffect(() => {
    if (typeof window === "undefined") return;

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Non-fatal in private browsing or unsupported environments
      });
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      window.__buildleadInstallPrompt = e as DeferredInstallPromptEvent;
      window.dispatchEvent(new CustomEvent("buildlead:install-ready"));
    };

    const onAppInstalled = () => {
      window.__buildleadInstallPrompt = null;
      window.dispatchEvent(new CustomEvent("buildlead:installed"));
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onAppInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  return null;
}
