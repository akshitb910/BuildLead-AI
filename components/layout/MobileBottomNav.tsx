"use client";

import {
  LayoutDashboard,
  Mail,
  Radar,
  Users,
  Zap,
} from "lucide-react";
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
      label: "Overview",
      href: "/dashboard",
      active: pathname === "/dashboard",
      Icon: LayoutDashboard,
    },
    {
      label: "Projects",
      href: activeBusinessId
        ? `/businesses/${activeBusinessId}/opportunities`
        : "/dashboard",
      active: pathname.includes("/opportunities"),
      Icon: Radar,
    },
    {
      label: "Contacts",
      href: activeBusinessId
        ? `/businesses/${activeBusinessId}/contacts`
        : "/onboarding",
      active: pathname.includes("/contacts"),
      Icon: Users,
    },
    {
      label: "Outreach",
      href: activeBusinessId
        ? `/businesses/${activeBusinessId}/emails`
        : "/dashboard",
      active: pathname.includes("/emails"),
      Icon: Mail,
    },
    {
      label: "Auto",
      href: activeBusinessId
        ? `/businesses/${activeBusinessId}/automation`
        : "/settings",
      active: pathname.includes("/automation") || pathname === "/settings",
      Icon: Zap,
    },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[#263247] bg-[#0A0F1B]/95 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur-md md:hidden"
    >
      <div className="mx-auto grid max-w-md grid-cols-5 gap-1">
        {tabs.map((tab) => {
          const Icon = tab.Icon;
          return (
            <Link
              key={tab.label}
              href={tab.href}
              className={`flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[10px] font-medium transition-colors duration-150 ${
                tab.active
                  ? "bg-[#5B8CFF]/15 text-[#93C5FD]"
                  : "text-[#A1AEC2] hover:text-[#F1F5F9]"
              }`}
            >
              <Icon className="h-4 w-4" strokeWidth={1.9} />
              <span className="truncate">{tab.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
