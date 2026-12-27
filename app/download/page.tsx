import PublicFooter from "@/components/layout/PublicFooter";
import PublicHeader from "@/components/layout/PublicHeader";
import DownloadAppActions from "@/components/mobile/DownloadAppActions";
import { RefreshCw, ShieldCheck, Smartphone } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Download Android App",
  description:
    "Install BuildLead AI on Android as a Progressive Web App or download the signed release APK (v1.0.0).",
  alternates: { canonical: "/download" },
};

export default function DownloadPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#080B14] text-[#F1F5F9]">
      <PublicHeader />

      <main className="animate-page-in mx-auto w-full max-w-4xl flex-1 px-5 py-14 sm:px-8 sm:py-20">
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#38BDF8]/30 bg-[#38BDF8]/10 px-3 py-1 text-xs font-medium text-[#7DD3FC]">
            <Smartphone className="h-3.5 w-3.5" />
            <span>Android PWA &amp; Signed Release APK</span>
          </div>
          <h1 className="mt-4 text-3xl font-semibold tracking-tight text-[#F1F5F9] sm:text-4xl">
            Install BuildLead AI on Android
          </h1>
          <p className="mt-3 text-sm leading-6 text-[#A1AEC2]">
            Open BuildLead AI directly from your Android home screen or app
            drawer. Choose either the instant-updating Progressive Web App or
            the signed release Android package below.
          </p>
        </div>

        <div className="mt-8">
          <DownloadAppActions />
        </div>

        <div className="mt-8 grid gap-5 sm:grid-cols-2">
          <div className="surface-card p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#F1F5F9]">
              <ShieldCheck className="h-4 w-4 text-[#34D399]" />
              <span>Release Package Metadata</span>
            </div>
            <dl className="mt-3.5 space-y-2 text-xs text-[#A1AEC2]">
              <div className="flex justify-between gap-2">
                <dt className="text-[#718096]">Package ID</dt>
                <dd className="font-mono text-[#F1F5F9]">
                  com.akshitb.buildleadai
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[#718096]">Version</dt>
                <dd className="text-[#F1F5F9]">1.0.0 (versionCode 1)</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[#718096]">Size</dt>
                <dd className="text-[#F1F5F9]">33 KB (HTTPS Web App Shell)</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[#718096]">Permissions</dt>
                <dd className="text-[#F1F5F9]">INTERNET only</dd>
              </div>
            </dl>
          </div>

          <div className="surface-card p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#F1F5F9]">
              <RefreshCw className="h-4 w-4 text-[#5B8CFF]" />
              <span>PWA Updates vs. APK Updates</span>
            </div>
            <p className="mt-3 text-xs leading-6 text-[#A1AEC2]">
              <strong className="text-[#F1F5F9]">PWA installs</strong> update
              automatically whenever a new version is deployed—just tap refresh
              when prompted.{" "}
              <strong className="text-[#F1F5F9]">Native APK installs</strong>{" "}
              update web content automatically over HTTPS, while native shell
              changes require downloading a newer signed APK version here.
            </p>
          </div>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}
