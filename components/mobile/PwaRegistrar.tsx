"use client";

import { useEffect, useState } from "react";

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
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(
    null
  );

  useEffect(() => {
    if (typeof window === "undefined") return;

    let refreshing = false;

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (refreshing) return;
        refreshing = true;
        window.location.reload();
      });

      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .then((registration) => {
          if (registration.waiting) {
            setWaitingWorker(registration.waiting);
          }

          registration.addEventListener("updatefound", () => {
            const installing = registration.installing;
            if (!installing) return;
            installing.addEventListener("statechange", () => {
              if (
                installing.state === "installed" &&
                navigator.serviceWorker.controller
              ) {
                setWaitingWorker(installing);
              }
            });
          });
        })
        .catch(() => {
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

  if (!waitingWorker) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center justify-between gap-3 rounded-2xl border border-sky-400/35 bg-[#091122]/95 px-4 py-3 text-xs text-slate-100 shadow-2xl backdrop-blur-xl md:bottom-5"
    >
      <span className="font-medium text-slate-200">
        A new version of BuildLead AI is ready.
      </span>
      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={() => setWaitingWorker(null)}
          className="rounded-lg px-2 py-1 text-[11px] text-slate-400 hover:text-white"
        >
          Later
        </button>
        <button
          type="button"
          onClick={() => {
            waitingWorker.postMessage({ type: "SKIP_WAITING" });
          }}
          className="rounded-lg bg-sky-500 px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-sky-400"
        >
          Refresh
        </button>
      </div>
    </div>
  );
}
