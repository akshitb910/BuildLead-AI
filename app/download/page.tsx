import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import DownloadAppActions from "@/components/mobile/DownloadAppActions";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Download BuildLead AI for Android",
  description:
    "Install BuildLead AI on your Android phone as a standalone PWA or download the signed Android APK package.",
  alternates: {
    canonical: "/download",
  },
};

const APP_VERSION_NAME = "1.0.0";
const APP_VERSION_CODE = 1;
const RELEASE_DATE = "December 27, 2026";
const APK_PUBLIC_PATH = "/downloads/buildlead-ai-v1.0.0.apk";
const APK_DISK_PATH = path.join(
  process.cwd(),
  "public",
  "downloads",
  "buildlead-ai-v1.0.0.apk"
);

function getApkInfo(): {
  available: boolean;
  sizeLabel: string | null;
  sha256: string | null;
} {
  try {
    if (!fs.existsSync(APK_DISK_PATH)) {
      return { available: false, sizeLabel: null, sha256: null };
    }
    const stat = fs.statSync(APK_DISK_PATH);
    if (!stat.isFile() || stat.size < 10_000) {
      return { available: false, sizeLabel: null, sha256: null };
    }
    const buf = fs.readFileSync(APK_DISK_PATH);
    const sha256 = crypto.createHash("sha256").update(buf).digest("hex");
    const kb = stat.size / 1024;
    const sizeLabel =
      kb >= 1024 ? `${(kb / 1024).toFixed(2)} MB` : `${Math.round(kb)} KB`;
    return { available: true, sizeLabel, sha256 };
  } catch {
    return { available: false, sizeLabel: null, sha256: null };
  }
}

export default function DownloadAndroidPage() {
  const apk = getApkInfo();

  return (
    <main className="min-h-screen px-4 py-8 pb-24 text-slate-100 sm:px-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icons/icon-192.png"
              alt="BuildLead AI"
              width={36}
              height={36}
              className="h-9 w-9 rounded-xl ring-1 ring-white/15"
            />
            <span className="text-lg font-bold tracking-tight text-white">
              BuildLead <span className="text-sky-400">AI</span>
            </span>
          </Link>

          <div className="flex items-center gap-2 text-xs font-semibold">
            <Link
              href="/login"
              className="rounded-xl border border-white/[0.12] bg-white/[0.04] px-3.5 py-2 text-slate-200 transition hover:bg-white/[0.08]"
            >
              Sign In
            </Link>
            <Link
              href="/dashboard"
              className="rounded-xl border border-sky-500/30 bg-sky-500/15 px-3.5 py-2 text-sky-200 transition hover:bg-sky-500/25"
            >
              Dashboard
            </Link>
          </div>
        </header>

        {/* HERO CARD */}
        <section className="card-elevated rounded-3xl p-6 sm:p-8">
          <div className="flex flex-wrap items-start gap-5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icons/icon-192.png"
              alt="BuildLead AI Android App Icon"
              width={72}
              height={72}
              className="h-18 w-18 shrink-0 rounded-2xl shadow-lg shadow-blue-600/30 ring-1 ring-white/15"
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-sky-400">
                BuildLead AI for Android
              </p>
              <h1 className="mt-1.5 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                Install BuildLead AI on Your Android Phone
              </h1>
              <p className="mt-2 text-sm leading-6 text-slate-300">
                Launch BuildLead AI from your Android home screen and app drawer
                in full-screen standalone mode — with full Google Sign-In, Email
                OTP, Project Discovery, Product Matching, Email Outreach, and
                Personal AI Chat.
              </p>
            </div>
          </div>

          <div className="mt-6">
            <DownloadAppActions
              apkAvailable={apk.available}
              apkUrl={APK_PUBLIC_PATH}
              apkFileName={`buildlead-ai-v${APP_VERSION_NAME}.apk`}
              apkSizeLabel={apk.sizeLabel}
              versionName={APP_VERSION_NAME}
            />
          </div>

          {/* METADATA GRID */}
          <div className="mt-6 grid grid-cols-2 gap-3 border-t border-white/[0.08] pt-5 text-xs sm:grid-cols-4">
            <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                App Version
              </p>
              <p className="mt-1 font-bold text-white">
                v{APP_VERSION_NAME} (Build {APP_VERSION_CODE})
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Package ID
              </p>
              <p className="mt-1 truncate font-mono text-[11px] font-semibold text-sky-300">
                com.akshitb.buildleadai
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                APK Size
              </p>
              <p className="mt-1 font-bold text-white">
                {apk.available && apk.sizeLabel ? apk.sizeLabel : "PWA (Instant)"}
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Release Date
              </p>
              <p className="mt-1 font-bold text-white">{RELEASE_DATE}</p>
            </div>
          </div>

          {apk.available && apk.sha256 && (
            <div className="mt-4 rounded-xl border border-white/[0.07] bg-slate-950/60 px-3.5 py-2.5 text-[11px] text-slate-400">
              <span className="font-semibold text-slate-300">
                APK SHA-256 Checksum:
              </span>{" "}
              <code className="break-all font-mono text-[10px] text-sky-300">
                {apk.sha256}
              </code>
            </div>
          )}
        </section>

        {/* STEP-BY-STEP INSTALLATION INSTRUCTIONS */}
        <section className="grid gap-5 md:grid-cols-2">
          <div className="card-elevated rounded-2xl p-6">
            <span className="inline-block rounded-full bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-sky-300">
              Option 1 · Recommended (Fastest)
            </span>
            <h2 className="mt-3 text-base font-bold text-white">
              Install Directly from Android Chrome (PWA)
            </h2>
            <ol className="mt-3 list-decimal space-y-2 pl-4 text-xs leading-6 text-slate-300">
              <li>
                Open{" "}
                <strong className="text-white">buildlead.akshitb.com</strong> in{" "}
                <strong className="text-white">Google Chrome</strong> on Android.
              </li>
              <li>
                Tap <strong className="text-white">Install BuildLead AI</strong>{" "}
                above, or tap Chrome&apos;s{" "}
                <strong className="text-white">⋮ menu</strong> →{" "}
                <strong className="text-white">Install app</strong>.
              </li>
              <li>
                Confirm <strong className="text-white">Install</strong> — the
                BuildLead icon is added to your home screen and app drawer.
              </li>
              <li>
                Updates automatically whenever new BuildLead AI features deploy.
              </li>
            </ol>
          </div>

          <div className="card-elevated rounded-2xl p-6">
            <span className="inline-block rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
              Option 2 · Android Package (TWA APK)
            </span>
            <h2 className="mt-3 text-base font-bold text-white">
              Install via Signed Android APK
            </h2>
            <ol className="mt-3 list-decimal space-y-2 pl-4 text-xs leading-6 text-slate-300">
              <li>
                Tap <strong className="text-white">Download Android APK</strong>{" "}
                above to save{" "}
                <code className="rounded bg-white/10 px-1 text-sky-300">
                  buildlead-ai-v{APP_VERSION_NAME}.apk
                </code>
                .
              </li>
              <li>
                Open the downloaded APK from your Android notifications or{" "}
                <strong className="text-white">Files → Downloads</strong>.
              </li>
              <li>
                If prompted by Android, tap{" "}
                <strong className="text-white">Settings</strong> → allow{" "}
                <strong className="text-white">Install unknown apps</strong> for
                Chrome, then tap <strong className="text-white">Install</strong>.
              </li>
              <li>
                Tap <strong className="text-white">Open</strong> — powered by
                Chrome Trusted Web Activity (TWA) for native Google OAuth &amp;
                full-screen HTTPS speed.
              </li>
            </ol>
          </div>
        </section>

        {/* SECURITY, UPDATES & TROUBLESHOOTING */}
        <section className="card-elevated space-y-4 rounded-2xl p-6 text-xs leading-6 text-slate-300">
          <h2 className="text-base font-bold text-white">
            Security, Updates &amp; Troubleshooting
          </h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <p className="font-semibold text-white">Security &amp; Permissions</p>
              <p className="mt-1 text-slate-400">
                Only download BuildLead AI from{" "}
                <strong className="text-slate-200">buildlead.akshitb.com</strong>.
                The Android app requests only standard internet access, uses
                strict HTTPS, and never caches private business or email data in
                shared storage.
              </p>
            </div>
            <div>
              <p className="font-semibold text-white">Automatic Updates</p>
              <p className="mt-1 text-slate-400">
                Both the Chrome PWA and TWA Android APK load live web features
                from buildlead.akshitb.com. When a new app shell ships, a
                non-intrusive <strong className="text-slate-200">Refresh</strong>{" "}
                banner appears so you always stay up to date.
              </p>
            </div>
            <div>
              <p className="font-semibold text-white">Troubleshooting</p>
              <p className="mt-1 text-slate-400">
                If &ldquo;Install app&rdquo; does not appear, ensure you are
                using Chrome (not an in-app browser like WhatsApp or Instagram).
                Need help?{" "}
                <Link href="/contact" className="text-sky-400 hover:underline">
                  Contact Support
                </Link>
                .
              </p>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
