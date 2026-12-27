"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const APP_ROUTE_PREFIXES = [
  "/dashboard",
  "/assistant",
  "/businesses",
  "/onboarding",
  "/settings",
];

export default function MobileBottomNav() {
  const pathname = usePathname();
  const [primaryBusinessId, setPrimaryBusinessId] = useState<number | null>(
    null
  );

  const isAppRoute = APP_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );

  // Extract businessId from URL if currently inside /businesses/[id]/...
  const urlBizMatch = pathname.match(/^\/businesses\/(\d+)/);
  const urlBusinessId = urlBizMatch ? Number(urlBizMatch[1]) : null;
  const activeBusinessId = urlBusinessId ?? primaryBusinessId;

  useEffect(() => {
    if (!isAppRoute || urlBusinessId) return;
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/businesses", { cache: "no-store" });
        if (!res.ok || !active) return;
        const data = (await res.json()) as {
          businesses?: Array<{ id: number }>;
        };
        if (active && Array.isArray(data.businesses) && data.businesses[0]?.id) {
          setPrimaryBusinessId(data.businesses[0].id);
        }
      } catch {
        // Non-fatal
      }
    })();
    return () => {
      active = false;
    };
  }, [isAppRoute, urlBusinessId]);

  if (!isAppRoute) return null;

  const tabs = [
    {
      label: "Home",
      href: "/dashboard",
      active: pathname === "/dashboard",
      icon: (
        <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" stroke="currentColor" strokeWidth="1.9">
          <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6.5h-5V21H4a1 1 0 0 1-1-1v-9.5Z" strokeLinejoin="round" />
        </svg>
      ),
    },
    {
      label: "Auto-Send",
      href: activeBusinessId ? `/businesses/${activeBusinessId}/contacts` : "/onboarding",
      active: pathname.includes("/contacts"),
      icon: (
        <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" stroke="currentColor" strokeWidth="1.9">
          <path d="M13 2 3 14h7l-1 8 10-12h-7l1-8Z" strokeLinejoin="round" />
        </svg>
      ),
    },
    {
      label: "Personal AI",
      href: activeBusinessId ? `/assistant?businessId=${activeBusinessId}` : "/assistant",
      active: pathname.startsWith("/assistant"),
      icon: (
        <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" stroke="currentColor" strokeWidth="1.9">
          <path d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3Z" strokeLinejoin="round" />
          <path d="M8.5 11.5h.01M12 11.5h.01M15.5 11.5h.01" strokeLinecap="round" strokeWidth="2.5" />
        </svg>
      ),
    },
    {
      label: "Emails",
      href: activeBusinessId ? `/businesses/${activeBusinessId}/emails` : "/dashboard",
      active: pathname.includes("/emails"),
      icon: (
        <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" stroke="currentColor" strokeWidth="1.9">
          <rect x="3" y="5" width="18" height="14" rx="2.5" />
          <path d="m4 7 8 6 8-6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ),
    },
    {
      label: "Leads",
      href: activeBusinessId ? `/businesses/${activeBusinessId}/opportunities` : "/dashboard",
      active: pathname.includes("/opportunities"),
      icon: (
        <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" stroke="currentColor" strokeWidth="1.9">
          <circle cx="12" cy="12" r="8.5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="12" cy="12" r="1.2" fill="currentColor" />
        </svg>
      ),
    },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.1] bg-[#050811]/92 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur-xl md:hidden"
    >
      <div className="mx-auto grid max-w-md grid-cols-5 gap-1">
        {tabs.map((tab) => (
          <Link
            key={tab.label}
            href={tab.href}
            className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-semibold transition ${
              tab.active
                ? "bg-sky-500/15 text-sky-300"
                : "text-slate-400 hover:text-white"
            }`}
          >
            {tab.icon}
            <span className="truncate">{tab.label}</span>
          </Link>
        ))}
      </div>
    </nav>
  );
}
