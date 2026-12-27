import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import DownloadAppActions from "@/components/mobile/DownloadAppActions";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Download BuildLead AI for Android",
  description:
    "Install BuildLead AI on Android as a standalone PWA or download the signed Android APK package.",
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
    <main className="min-h-screen bg-slate-50 px-5 py-10 pb-20 text-slate-900 sm:px-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icons/icon-192.png"
              alt="BuildLead AI"
              width={32}
              height={32}
              className="h-8 w-8 rounded-lg border border-slate-200"
            />
            <span className="text-base font-bold tracking-tight text-slate-900">
              BuildLead <span className="text-blue-600">AI</span>
            </span>
          </Link>

          <div className="flex items-center gap-3 text-xs font-semibold">
            <Link href="/login" className="btn-secondary px-3.5 py-2">
              Sign In
            </Link>
            <Link href="/dashboard" className="btn-primary px-3.5 py-2">
              Dashboard
            </Link>
          </div>
        </header>

        <section className="surface-card p-6 sm:p-8">
          <div className="flex flex-wrap items-start gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icons/icon-192.png"
              alt="BuildLead AI Android Icon"
              width={64}
              height={64}
              className="h-16 w-16 shrink-0 rounded-xl border border-slate-200"
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase tracking-widest text-blue-600">
                BuildLead AI for Android
              </p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                Install BuildLead AI on Your Android Phone
              </h1>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                Launch BuildLead AI from your home screen or app drawer in
                standalone mode with full Google OAuth, Email OTP, project
                discovery, contact research, and outreach controls.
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

          <div className="mt-6 grid grid-cols-2 gap-3 border-t border-slate-200 pt-5 text-xs sm:grid-cols-4">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Version
              </p>
              <p className="mt-1 font-semibold text-slate-900">
                v{APP_VERSION_NAME} (Build {APP_VERSION_CODE})
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Package ID
              </p>
              <p className="mt-1 truncate font-mono text-[11px] font-semibold text-blue-700">
                com.akshitb.buildleadai
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                APK Size
              </p>
              <p className="mt-1 font-semibold text-slate-900">
                {apk.available && apk.sizeLabel ? apk.sizeLabel : "PWA (Instant)"}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Release Date
              </p>
              <p className="mt-1 font-semibold text-slate-900">{RELEASE_DATE}</p>
            </div>
          </div>

          {apk.available && apk.sha256 && (
            <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[11px] text-slate-600">
              <span className="font-semibold text-slate-800">
                APK SHA-256 Checksum:
              </span>{" "}
              <code className="break-all font-mono text-[10px] text-blue-700">
                {apk.sha256}
              </code>
            </div>
          )}
        </section>

        <section className="grid gap-5 md:grid-cols-2">
          <div className="surface-card p-6">
            <h2 className="text-base font-semibold text-slate-900">
              Option 1: Chrome PWA Install (Recommended)
            </h2>
            <ol className="mt-3 list-decimal space-y-2 pl-4 text-xs leading-6 text-slate-600">
              <li>Open <strong>buildlead.akshitb.com</strong> in Google Chrome.</li>
              <li>Tap <strong>Install BuildLead AI</strong> above (or <strong>⋮ → Install app</strong>).</li>
              <li>Web updates apply automatically with a safe Refresh prompt.</li>
            </ol>
          </div>
          <div className="surface-card p-6">
            <h2 className="text-base font-semibold text-slate-900">
              Option 2: Signed Android APK
            </h2>
            <ol className="mt-3 list-decimal space-y-2 pl-4 text-xs leading-6 text-slate-600">
              <li>Download <code>buildlead-ai-v{APP_VERSION_NAME}.apk</code> above.</li>
              <li>Open it from Downloads and allow Chrome to install apps if prompted.</li>
              <li>Web features update automatically; native wrapper updates install via a newer APK version.</li>
            </ol>
          </div>
        </section>
      </div>
    </main>
  );
}
