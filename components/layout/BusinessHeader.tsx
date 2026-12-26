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
      label: "Products",
      href: `${base}/products`,
      match: (p: string) => p.startsWith(`${base}/products`),
    },
    {
      label: "Campaigns",
      href: `${base}/campaigns`,
      match: (p: string) => p.startsWith(`${base}/campaigns`),
    },
    {
      label: "Targets",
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
    <div className="border-b border-slate-200/80 bg-white">
      <div className="sticky top-0 z-30 border-b border-slate-100 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-3.5 sm:px-8">
          <Link href="/dashboard" className="group flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-600/20 transition group-hover:scale-105">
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
            <span className="text-base font-bold tracking-tight text-slate-900">
              BuildLead{" "}
              <span className="bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">
                AI
              </span>
            </span>
          </Link>

          <nav
            aria-label="Business navigation"
            className="flex flex-wrap items-center gap-1 rounded-2xl bg-slate-100/80 p-1"
          >
            {tabs.map((tab) => {
              const active = tab.match(pathname);
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-all sm:text-sm ${
                    active
                      ? "bg-white text-blue-700 shadow-sm ring-1 ring-slate-200/70"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {tab.label}
                </Link>
              );
            })}
          </nav>
        </div>
      </div>

      <div className="bg-gradient-to-b from-slate-50/70 to-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-end justify-between gap-4 px-5 py-7 sm:px-8">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-blue-600">
              BuildLead Workspace
            </p>
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              {title}
            </h1>
            {subtitle && (
              <p className="mt-1.5 max-w-2xl text-sm text-slate-500">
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
