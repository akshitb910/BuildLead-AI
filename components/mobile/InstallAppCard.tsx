"use client";

import { useEffect, useState } from "react";
import type { DeferredInstallPromptEvent } from "@/components/mobile/PwaRegistrar";

export default function InstallAppCard() {
  const [installPrompt, setInstallPrompt] =
    useState<DeferredInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [message, setMessage] = useState("");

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
      setMessage("BuildLead AI Mobile App is now installed on your device!");
    };

    window.addEventListener("buildlead:install-ready", onReady);
    window.addEventListener("buildlead:installed", onInstalled);
    return () => {
      active = false;
      window.removeEventListener("buildlead:install-ready", onReady);
      window.removeEventListener("buildlead:installed", onInstalled);
    };
  }, []);

  async function handleOneTapInstall() {
    if (!installPrompt) {
      setMessage(
        "Use your browser menu: On Android Chrome tap ⋮ → Install app. On iPhone Safari tap Share → Add to Home Screen."
      );
      return;
    }
    setInstalling(true);
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setInstalled(true);
        setMessage("Installing BuildLead AI on your home screen...");
      }
      setInstallPrompt(null);
    } finally {
      setInstalling(false);
    }
  }

  return (
    <div className="card-elevated rounded-2xl p-6 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icons/icon-192.png"
            alt="BuildLead AI Mobile App Icon"
            width={64}
            height={64}
            className="h-16 w-16 rounded-2xl shadow-lg shadow-blue-600/25 ring-1 ring-white/15"
          />
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
              {installed
                ? "Installed on This Device"
                : "Ready for Android & iOS"}
            </span>
            <h2 className="mt-1.5 text-xl font-bold text-white">
              Install BuildLead AI Mobile App
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Full-screen standalone app · Native bottom tab bar · Live Personal
              AI &amp; Autopilot controls
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={installed || installing}
          onClick={handleOneTapInstall}
          className="btn-primary-pro rounded-xl px-5 py-3 text-sm font-semibold text-white disabled:opacity-50"
        >
          {installed
            ? "Already Installed ✓"
            : installing
              ? "Installing..."
              : installPrompt
                ? "Install Mobile App (1-Tap) →"
                : "How to Install on Phone"}
        </button>
      </div>

      {message && (
        <div className="mt-4 rounded-xl border border-sky-500/30 bg-sky-500/10 px-4 py-2.5 text-xs font-medium text-sky-200">
          {message}
        </div>
      )}

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-4">
          <p className="text-xs font-bold uppercase tracking-wider text-emerald-300">
            Android (Chrome / Edge)
          </p>
          <ol className="mt-2.5 list-decimal space-y-1.5 pl-4 text-xs leading-relaxed text-slate-300">
            <li>
              Open <strong className="text-white">buildlead.akshitb.com</strong>{" "}
              in Chrome on your Android phone.
            </li>
            <li>
              Tap <strong className="text-white">Install Mobile App</strong>{" "}
              above (or tap the <strong className="text-white">⋮ menu</strong>{" "}
              → <strong className="text-white">Install app</strong>).
            </li>
            <li>
              BuildLead AI appears in your app drawer &amp; home screen with
              full-screen mobile navigation.
            </li>
          </ol>
        </div>

        <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-4">
          <p className="text-xs font-bold uppercase tracking-wider text-sky-300">
            iPhone &amp; iPad (Safari)
          </p>
          <ol className="mt-2.5 list-decimal space-y-1.5 pl-4 text-xs leading-relaxed text-slate-300">
            <li>
              Open <strong className="text-white">buildlead.akshitb.com</strong>{" "}
              in Safari.
            </li>
            <li>
              Tap the <strong className="text-white">Share</strong> icon at the
              bottom of Safari.
            </li>
            <li>
              Scroll down and tap{" "}
              <strong className="text-white">Add to Home Screen</strong> →{" "}
              <strong className="text-white">Add</strong>.
            </li>
          </ol>
        </div>
      </div>
    </div>
  );
}
