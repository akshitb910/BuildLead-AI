"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

type SwitcherBusiness = {
  id: number;
  name: string;
  industry: string;
};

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
  const router = useRouter();
  const base = `/businesses/${businessId}`;

  const [businesses, setBusinesses] = useState<SwitcherBusiness[]>([]);
  const [canAddBusiness, setCanAddBusiness] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/businesses", { cache: "no-store" });
        if (!res.ok || !active) return;
        const data = (await res.json()) as {
          businesses?: SwitcherBusiness[];
          canAddBusiness?: boolean;
        };
        if (!active) return;
        if (Array.isArray(data.businesses)) {
          setBusinesses(data.businesses);
        }
        setCanAddBusiness(Boolean(data.canAddBusiness));
      } catch {
        // Non-fatal navigation enhancement
      }
    })();
    return () => {
      active = false;
    };
  }, [businessId]);

  const currentBiz = businesses.find((b) => String(b.id) === String(businessId));

  function handleBusinessSwitch(nextId: string) {
    if (nextId === "__NEW__") {
      router.push("/onboarding?mode=new");
      return;
    }
    if (!nextId || nextId === String(businessId)) return;
    const suffix = pathname.startsWith(base)
      ? pathname.slice(base.length) || "/contacts"
      : "/contacts";
    router.push(`/businesses/${nextId}${suffix}`);
  }

  const primaryTabs = [
    {
      label: "Overview",
      href: "/dashboard",
      match: (p: string) => p === "/dashboard",
    },
    {
      label: "Opportunities",
      href: `${base}/opportunities`,
      match: (p: string) => p.startsWith(`${base}/opportunities`),
    },
    {
      label: "Contacts",
      href: `${base}/contacts`,
      match: (p: string) => p.startsWith(`${base}/contacts`),
    },
    {
      label: "Products",
      href: `${base}/products`,
      match: (p: string) => p.startsWith(`${base}/products`),
    },
    {
      label: "Outreach",
      href: `${base}/emails`,
      match: (p: string) => p.startsWith(`${base}/emails`),
    },
    {
      label: "Automation",
      href: `${base}/automation`,
      match: (p: string) => p.startsWith(`${base}/automation`),
    },
  ];

  const moreLinks = [
    { label: "Settings", href: "/settings" },
    { label: "Personal AI", href: `/assistant?businessId=${businessId}` },
    { label: "Business Setup", href: `/onboarding?businessId=${businessId}` },
    { label: "Client ICP", href: `${base}/targets` },
    { label: "Campaigns", href: `${base}/campaigns` },
    { label: "Analytics", href: `${base}/analytics` },
    { label: "Billing & Plan", href: `${base}/billing` },
  ];

  const moreActive = moreLinks.some(
    (l) => !l.href.startsWith("/onboarding") && pathname.startsWith(l.href)
  );

  return (
    <div className="border-b border-white/[0.08] bg-[#060b16]/65 backdrop-blur-xl">
      <div className="sticky top-0 z-30 border-b border-white/[0.06] bg-[#050811]/75 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-3 sm:px-8">
          <div className="flex flex-wrap items-center gap-2.5">
            <Link href="/dashboard" className="group flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-sky-400 text-white shadow-md shadow-blue-500/25 transition duration-200 group-hover:scale-105">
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
              <span className="text-base font-bold tracking-tight text-white">
                BuildLead <span className="text-sky-400">AI</span>
              </span>
            </Link>

            {businesses.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-slate-600">/</span>
                <select
                  aria-label="Switch active business"
                  value={String(businessId)}
                  onChange={(e) => handleBusinessSwitch(e.target.value)}
                  className="max-w-[180px] truncate rounded-xl border border-white/[0.12] bg-slate-900/80 px-2.5 py-1.5 text-xs font-semibold text-slate-100 outline-none focus:border-sky-400"
                >
                  {businesses.map((biz) => (
                    <option key={biz.id} value={String(biz.id)}>
                      {biz.name}
                    </option>
                  ))}
                  {canAddBusiness && (
                    <option value="__NEW__">+ Add New Business</option>
                  )}
                </select>
              </div>
            )}
          </div>

          <nav
            aria-label="Business navigation"
            className="flex flex-wrap items-center gap-1 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-1"
          >
            {primaryTabs.map((tab) => {
              const active = tab.match(pathname);
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition sm:text-sm ${
                    active
                      ? "bg-blue-600 text-white shadow-sm shadow-blue-600/30"
                      : "text-slate-400 hover:bg-white/[0.06] hover:text-white"
                  }`}
                >
                  {tab.label}
                </Link>
              );
            })}

            <div className="relative">
              <button
                type="button"
                onClick={() => setMoreOpen((prev) => !prev)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition sm:text-sm ${
                  moreActive
                    ? "bg-slate-800 text-white"
                    : "text-slate-400 hover:bg-slate-800/80 hover:text-white"
                }`}
              >
                More ▾
              </button>
              {moreOpen && (
                <div
                  onMouseLeave={() => setMoreOpen(false)}
                  className="absolute right-0 top-10 z-40 w-44 rounded-xl border border-slate-700 bg-[#0d1527] p-1.5 shadow-xl"
                >
                  {moreLinks.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMoreOpen(false)}
                      className="block rounded-lg px-3 py-2 text-xs font-semibold text-slate-300 transition hover:bg-slate-800 hover:text-white"
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </nav>
        </div>
      </div>

      <div className="bg-gradient-to-b from-slate-900/50 to-[#080d18]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-end justify-between gap-4 px-5 py-6 sm:px-8">
          <div className="min-w-0">
            {currentBiz && (
              <p className="text-[11px] font-bold uppercase tracking-wider text-blue-400">
                {currentBiz.name} · {currentBiz.industry}
              </p>
            )}
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              {title}
            </h1>
            {subtitle && (
              <p className="mt-1 max-w-2xl text-sm text-slate-400">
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
