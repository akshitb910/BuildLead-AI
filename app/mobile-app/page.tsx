import type { Metadata } from "next";
import Link from "next/link";
import InstallAppCard from "@/components/mobile/InstallAppCard";

export const metadata: Metadata = {
  title: "Mobile App (Android & iOS)",
  description:
    "Install BuildLead AI on Android and iOS for full-screen access to Worldwide Autopilot, Sent Emails, Leads, and BuildLead Personal AI.",
};

export default function MobileAppPage() {
  return (
    <main className="relative min-h-screen px-4 py-8 pb-24 text-slate-100 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-sky-400 text-white shadow-md shadow-blue-500/25">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className="h-4 w-4"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path
                  d="M3 21V9l9-6 9 6v12h-6v-7h-6v7H3Z"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <span className="text-lg font-bold tracking-tight text-white">
              BuildLead <span className="text-sky-400">AI</span>
            </span>
          </Link>

          <div className="flex items-center gap-2 text-xs font-semibold">
            <Link
              href="/dashboard"
              className="rounded-xl border border-white/[0.12] bg-white/[0.04] px-3.5 py-2 text-slate-200 transition hover:bg-white/[0.08]"
            >
              Open Dashboard
            </Link>
            <Link
              href="/assistant"
              className="rounded-xl border border-sky-500/30 bg-sky-500/15 px-3.5 py-2 text-sky-200 transition hover:bg-sky-500/25"
            >
              Personal AI Chat
            </Link>
          </div>
        </header>

        <section className="space-y-2 pt-2">
          <p className="text-xs font-bold uppercase tracking-widest text-sky-400">
            BuildLead AI Mobile Experience
          </p>
          <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
            Run BuildLead AI from Your Phone
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-slate-300">
            Check discovered projects, monitor automatic email &amp; WhatsApp
            sending, and chat with your BuildLead Personal AI anywhere on
            Android or iOS — with zero app-store waiting required, plus a
            ready-to-build native Capacitor app for Google Play &amp; the App
            Store.
          </p>
        </section>

        <InstallAppCard />

        {/* NATIVE APK / APP STORE PROJECT SECTION */}
        <section className="card-elevated rounded-2xl p-6 sm:p-8">
          <span className="inline-flex rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-300">
            Native Android APK &amp; iOS Xcode Wrapper Included
          </span>
          <h2 className="mt-2.5 text-lg font-bold text-white">
            Publish to Google Play Store &amp; Apple App Store
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
            Your repository includes a pre-configured{" "}
            <code className="rounded bg-white/10 px-1.5 py-0.5 text-sky-300">
              mobile/
            </code>{" "}
            Capacitor project pointing live to{" "}
            <strong className="text-white">https://buildlead.akshitb.com</strong>{" "}
            so every backend update, autopilot run, and Personal AI feature
            automatically stays in sync without republishing binaries.
          </p>

          <div className="mt-4 rounded-xl border border-white/[0.08] bg-slate-950/70 p-4 font-mono text-xs text-slate-200">
            <p className="text-slate-400"># Build native Android APK / Play Store AAB:</p>
            <p className="mt-1">cd mobile &amp;&amp; npm install</p>
            <p>npx cap add android &amp;&amp; npx cap sync android</p>
            <p>npx cap open android  # Build signed APK/AAB in Android Studio</p>
            <p className="mt-3 text-slate-400"># Build native iOS app (on macOS with Xcode):</p>
            <p className="mt-1">npx cap add ios &amp;&amp; npx cap sync ios &amp;&amp; npx cap open ios</p>
          </div>
        </section>
      </div>
    </main>
  );
}
