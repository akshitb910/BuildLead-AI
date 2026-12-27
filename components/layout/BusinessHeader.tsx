"use client";

import BrandMark from "@/components/ui/BrandMark";
import { ChevronDown, Sparkles } from "lucide-react";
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
      ? pathname.slice(base.length) || "/opportunities"
      : "/opportunities";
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
    {
      label: "Settings",
      href: "/settings",
      match: (p: string) => p === "/settings",
    },
  ];

  const moreLinks = [
    { label: "Personal AI Assistant", href: `/assistant?businessId=${businessId}` },
    { label: "Business Setup", href: `/onboarding?businessId=${businessId}` },
    { label: "Client ICP", href: `${base}/targets` },
    { label: "Campaigns", href: `${base}/campaigns` },
    { label: "Analytics", href: `${base}/analytics` },
    { label: "Billing & Plan", href: `${base}/billing` },
  ];

  const moreActive = moreLinks.some(
    (l) => !l.href.startsWith("/onboarding") && pathname.startsWith(l.href.split("?")[0])
  );

  return (
    <div className="border-b border-[#263247]/80 bg-[#0A0F1B]/90 backdrop-blur-md">
      <div className="sticky top-0 z-30 border-b border-[#263247]/70 bg-[#0A0F1B]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-3 sm:px-8">
          <div className="flex flex-wrap items-center gap-2.5">
            <BrandMark href="/dashboard" />

            {businesses.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-[#263247]">/</span>
                <select
                  aria-label="Switch active business"
                  value={String(businessId)}
                  onChange={(e) => handleBusinessSwitch(e.target.value)}
                  className="field-input max-w-[180px] truncate px-2.5 py-1.5 text-xs font-medium"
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
            aria-label="Workspace navigation"
            className="flex flex-wrap items-center gap-1 rounded-xl border border-[#263247] bg-[#0D1220] p-1"
          >
            {primaryTabs.map((tab) => {
              const active = tab.match(pathname);
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors duration-150 ${
                    active
                      ? "bg-[#5B8CFF]/15 text-[#93C5FD] ring-1 ring-inset ring-[#5B8CFF]/30"
                      : "text-[#A1AEC2] hover:bg-[#151D2E] hover:text-[#F1F5F9]"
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
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors duration-150 ${
                  moreActive
                    ? "bg-[#8B5CF6]/15 text-[#C4B5FD]"
                    : "text-[#A1AEC2] hover:bg-[#151D2E] hover:text-[#F1F5F9]"
                }`}
              >
                <Sparkles className="h-3.5 w-3.5 text-[#8B5CF6]" />
                <span>More</span>
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
              {moreOpen && (
                <div
                  onMouseLeave={() => setMoreOpen(false)}
                  className="surface-elevated absolute right-0 top-10 z-40 w-48 p-1.5"
                >
                  {moreLinks.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMoreOpen(false)}
                      className="block rounded-lg px-3 py-2 text-xs font-medium text-[#A1AEC2] transition-colors hover:bg-[#1E293B] hover:text-[#F1F5F9]"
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

      <div className="bg-[#0D1220]/50">
        <div className="mx-auto flex max-w-6xl flex-wrap items-end justify-between gap-4 px-5 py-6 sm:px-8">
          <div className="min-w-0">
            {currentBiz && (
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5B8CFF]">
                {currentBiz.name} · {currentBiz.industry}
              </p>
            )}
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#F1F5F9] sm:text-3xl">
              {title}
            </h1>
            {subtitle && (
              <p className="mt-1 max-w-2xl text-sm text-[#A1AEC2]">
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
