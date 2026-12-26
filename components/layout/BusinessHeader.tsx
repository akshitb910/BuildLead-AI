"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export default function BusinessHeader({
  businessId,
  title,
  subtitle,
  action,
}: {
  businessId: string | number;
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  const pathname = usePathname();
  const base = `/businesses/${businessId}`;

  const tabs = [
    {
      label: "Dashboard",
      href: "/dashboard",
      match: (p: string) => p === "/dashboard",
    },
    {
      label: "Opportunities",
      href: `${base}/opportunities`,
      match: (p: string) => p.startsWith(`${base}/opportunities`),
    },
    {
      label: "Find Person",
      href: `${base}/contacts`,
      match: (p: string) => p.startsWith(`${base}/contacts`),
    },
    {
      label: "Products",
      href: `${base}/products`,
      match: (p: string) => p.startsWith(`${base}/products`),
    },
    {
      label: "Outbox & Replies",
      href: `${base}/emails`,
      match: (p: string) => p.startsWith(`${base}/emails`),
    },
    {
      label: "Campaigns",
      href: `${base}/campaigns`,
      match: (p: string) => p.startsWith(`${base}/campaigns`),
    },
    {
      label: "Client ICP",
      href: `${base}/targets`,
      match: (p: string) => p.startsWith(`${base}/targets`),
    },
    {
      label: "Analytics",
      href: `${base}/analytics`,
      match: (p: string) => p.startsWith(`${base}/analytics`),
    },
    {
      label: "Billing",
      href: `${base}/billing`,
      match: (p: string) => p.startsWith(`${base}/billing`),
    },
  ];

  return (
    <div className="border-b border-slate-800/80 bg-[#0a101f]/90">
      <div className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#080d18]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-3.5 sm:px-8">
          <Link href="/dashboard" className="group flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 via-indigo-500 to-cyan-500 text-white shadow-lg shadow-blue-500/25 transition duration-200 group-hover:scale-105">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className="h-5 w-5"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path
                  d="M3 21V9l9-6 9 6v12h-6v-7h-6v7H3Z"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <span className="text-base font-extrabold tracking-tight text-white">
              BuildLead{" "}
              <span className="bg-gradient-to-r from-blue-400 to-cyan-300 bg-clip-text text-transparent">
                AI
              </span>
            </span>
          </Link>

          <nav
            aria-label="Business navigation"
            className="flex flex-wrap items-center gap-1 rounded-2xl border border-slate-800 bg-slate-900/80 p-1"
          >
            {tabs.map((tab) => {
              const active = tab.match(pathname);
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-all sm:text-sm ${
                    active
                      ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm shadow-blue-600/30"
                      : "text-slate-400 hover:bg-slate-800/80 hover:text-white"
                  }`}
                >
                  {tab.label}
                </Link>
              );
            })}
          </nav>
        </div>
      </div>

      <div className="relative overflow-hidden bg-gradient-to-b from-slate-900/60 to-[#080d18]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 right-12 h-40 w-80 rounded-full bg-blue-600/15 blur-3xl"
        />
        <div className="relative mx-auto flex max-w-7xl flex-wrap items-end justify-between gap-4 px-5 py-7 sm:px-8">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-blue-400">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-cyan-400" />
              BuildLead Workspace
            </p>
            <h1 className="mt-1.5 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              {title}
            </h1>
            {subtitle && (
              <p className="mt-1.5 max-w-2xl text-sm text-slate-400">
                {subtitle}
              </p>
            )}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      </div>
    </div>
  );
}
