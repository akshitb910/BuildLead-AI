import PublicFooter from "@/components/layout/PublicFooter";
import PublicHeader from "@/components/layout/PublicHeader";
import { Compass } from "lucide-react";
import Link from "next/link";

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#080B14] text-[#F1F5F9]">
      <PublicHeader />

      <main className="animate-page-in mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-5 py-16 text-center">
        <div className="surface-elevated w-full p-7">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[#263247] bg-[#0D1220] text-[#5B8CFF]">
            <Compass className="h-6 w-6" />
          </div>
          <p className="mt-4 font-mono text-xs text-[#718096]">404</p>
          <h1 className="mt-1 text-xl font-semibold text-[#F1F5F9]">
            Page not found
          </h1>
          <p className="mt-2 text-xs leading-6 text-[#A1AEC2]">
            The page you requested does not exist or may have moved.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link href="/" className="btn-secondary px-4 py-2 text-xs">
              Home
            </Link>
            <Link href="/dashboard" className="btn-primary px-4 py-2 text-xs">
              Open Workspace
            </Link>
          </div>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}
