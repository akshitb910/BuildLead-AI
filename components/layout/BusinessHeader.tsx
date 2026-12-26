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
    { label: "Dashboard", href: "/dashboard", match: (p: string) => p === "/dashboard" },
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
    <div className="border-b border-slate-200 bg-white">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4 py-4">
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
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
              BuildLead <span className="text-blue-600">AI</span>
            </span>
          </Link>

          <nav
            aria-label="Business navigation"
            className="flex flex-wrap items-center gap-1"
          >
            {tabs.map((tab) => {
              const active = tab.match(pathname);
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  className={`rounded-xl px-3.5 py-2 text-sm font-medium transition-colors ${
                    active
                      ? "bg-blue-50 font-semibold text-blue-700"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  {tab.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-wrap items-end justify-between gap-4 border-t border-slate-100 py-6">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              {title}
            </h1>
            {subtitle && (
              <p className="mt-1.5 text-sm text-slate-500">{subtitle}</p>
            )}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      </div>
    </div>
  );
}
