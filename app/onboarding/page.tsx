"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type FormEvent } from "react";

type PlanLimitsInfo = {
  tier: "FREE" | "PRO" | "ENTERPRISE";
  displayName: string;
  dailyEmailLimit: number;
  maxBusinesses: number;
  monthlyPriceUsd: number;
};

function parseCsvList(value: string): string[] {
  return value
    .split(/[,\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function OnboardingContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const modeParam = searchParams.get("mode");
  const requestedBusinessId = searchParams.get("businessId");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [existingBusinessId, setExistingBusinessId] = useState<number | null>(
    null
  );
  const [planLimits, setPlanLimits] = useState<PlanLimitsInfo | null>(null);
  const [businessCount, setBusinessCount] = useState(0);

  // 4 Simple Core Fields (minimum friction)
  const [name, setName] = useState("");
  const [industry, setIndustry] = useState("");
  const [location, setLocation] = useState("Pan-India");
  const [targetSummary, setTargetSummary] = useState("");

  // Fully automatic ON by default
  const [autoSendOn, setAutoSendOn] = useState(true);

  // Optional collapsed advanced details
  const [website, setWebsite] = useState("");
  const [productName, setProductName] = useState("");
  const [usp, setUsp] = useState("");
  const [salesOffer, setSalesOffer] = useState("");
  const [targetClients, setTargetClients] = useState("");
  const [targetRoles, setTargetRoles] = useState(
    "Head of Procurement, Purchase Manager, Project Director"
  );

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const query = requestedBusinessId
          ? `?businessId=${encodeURIComponent(requestedBusinessId)}`
          : "";
        const res = await fetch(`/api/businesses${query}`, {
          cache: "no-store",
        });
        if (!res.ok || !active) return;
        const data = await res.json();
        if (!active) return;

        if (data.planLimits) setPlanLimits(data.planLimits as PlanLimitsInfo);
        if (Array.isArray(data.businesses)) {
          setBusinessCount(data.businesses.length);
        }

        if (modeParam === "new") {
          if (!data.canAddBusiness) {
            setError(
              `Your ${data.planLimits?.displayName || "current"} plan allows up to ${data.planLimits?.maxBusinesses ?? 1} business${data.planLimits?.maxBusinesses === 1 ? "" : "es"}. Upgrade in Plans to add more.`
            );
          } else {
            setExistingBusinessId(null);
            setLoading(false);
            return;
          }
        }

        const biz = data.business;
        if (biz) {
          setExistingBusinessId(biz.id);
          setName(biz.name || "");
          setIndustry(biz.industry || "");
          setLocation(biz.location || "Pan-India");
          setWebsite(biz.website || "");

          const bp = biz.blueprint || {};
          setTargetSummary(
            bp.primaryGoal || bp.usp || bp.customOutreachDemands || ""
          );
          setUsp(bp.usp || "");
          setSalesOffer(bp.salesOffer || "");
          setAutoSendOn(
            bp.autopilotMode === "FULL_AUTOPILOT"
              ? bp.autoSendAuthorized !== false
              : false
          );

          if (Array.isArray(biz.products) && biz.products[0]?.name) {
            setProductName(biz.products[0].name);
          }
          if (biz.targetRule) {
            if (Array.isArray(biz.targetRule.companyTypes) && biz.targetRule.companyTypes.length > 0) {
              setTargetClients(biz.targetRule.companyTypes.join(", "));
            }
            if (Array.isArray(biz.targetRule.targetRoles) && biz.targetRule.targetRoles.length > 0) {
              setTargetRoles(biz.targetRule.targetRoles.join(", "));
            }
          }
        }
      } catch {
        // Non-fatal
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [modeParam, requestedBusinessId]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;

    if (!name.trim() || !industry.trim() || !location.trim()) {
      setError("Please fill in your Business Name, Industry, and Target Region.");
      return;
    }

    setSaving(true);
    setError("");

    const parsedLocations = parseCsvList(location);
    const parsedClients = parseCsvList(targetClients);
    const parsedRoles = parseCsvList(targetRoles);

    const effectiveUsp = usp.trim() || targetSummary.trim();
    const effectiveGoal = targetSummary.trim() || `Win B2B clients for ${name.trim()} in ${location.trim()}`;

    const payload: Record<string, unknown> = {
      name: name.trim(),
      industry: industry.trim(),
      location: parsedLocations[0] || location.trim(),
      website: website.trim() || null,
      blueprint: {
        usp: effectiveUsp,
        primaryGoal: effectiveGoal,
        salesOffer: salesOffer.trim(),
        brandVoice: "executive",
        autopilotEnabled: true,
        autopilotMode: autoSendOn ? "FULL_AUTOPILOT" : "DRAFT_AND_NOTIFY",
        autoSendAuthorized: autoSendOn,
        autopilotFrequency: "DAILY",
        minAutopilotScore: 40,
        maxProjectsPerRun: 15,
        maxEmailsPerRun: 20,
        followUpEnabled: true,
        followUpDurationDays: 30,
        followUpIntervalDays: 1,
        stopOnReply: true,
      },
      targetRule: {
        locations: parsedLocations.length > 0 ? parsedLocations : [location.trim()],
        companyTypes:
          parsedClients.length > 0 ? parsedClients : [industry.trim()],
        projectTypes:
          parsedClients.length > 0 ? parsedClients : [industry.trim()],
        targetRoles:
          parsedRoles.length > 0
            ? parsedRoles
            : ["Head of Procurement", "Purchase Manager", "Director"],
        keywords: [industry.trim(), ...(productName.trim() ? [productName.trim()] : [])],
      },
    };

    if (!existingBusinessId) {
      payload.products = [
        {
          name: productName.trim() || `${industry.trim()} Solutions`,
          category: industry.trim(),
          description: effectiveUsp,
          applications: [industry.trim()],
          customerSegments:
            parsedClients.length > 0 ? parsedClients : ["Commercial Buyers", "B2B Partners"],
        },
      ];
    }

    try {
      const url = existingBusinessId
        ? `/api/businesses/${existingBusinessId}`
        : "/api/businesses";
      const method = existingBusinessId ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Could not save business setup");
      }

      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
      setSaving(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#080d18] px-5 py-10 text-slate-100">
      <div className="mx-auto max-w-2xl">
        <div className="mb-6 flex items-center justify-between">
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 via-indigo-500 to-cyan-500 text-white shadow-md">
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
            <span className="text-lg font-extrabold text-white">
              BuildLead <span className="text-cyan-300">AI</span>
            </span>
          </Link>

          <Link
            href="/dashboard"
            className="rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-300 hover:text-white"
          >
            ← Back to Home
          </Link>
        </div>

        <div className="card-elevated rounded-3xl p-7 sm:p-9">
          {planLimits && (
            <p className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
              {planLimits.displayName} Plan · {planLimits.dailyEmailLimit}{" "}
              Emails/Day · {businessCount}/{planLimits.maxBusinesses} Business
              {planLimits.maxBusinesses === 1 ? "" : "es"}
            </p>
          )}
          <h1 className="mt-1.5 text-2xl font-extrabold text-white sm:text-3xl">
            {existingBusinessId
              ? "Quick Business Settings"
              : "Set Up Automatic AI Outreach"}
          </h1>
          <p className="mt-1.5 text-sm text-slate-400">
            Just 4 quick answers — BuildLead AI handles lead discovery,
            decision-maker lookup, email writing, sending, and 30-day follow-ups
            automatically.
          </p>

          {error && (
            <div
              role="alert"
              className="mt-5 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300"
            >
              {error}
            </div>
          )}

          {loading ? (
            <p className="py-10 text-center text-sm text-slate-400">
              Loading your workspace...
            </p>
          ) : (
            <form onSubmit={handleSubmit} className="mt-6 space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-200">
                    1. Business / Brand Name *
                  </label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Elgres"
                    className="input-dark mt-1.5 w-full rounded-xl px-4 py-3 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-200">
                    2. Industry / What You Sell *
                  </label>
                  <input
                    required
                    value={industry}
                    onChange={(e) => setIndustry(e.target.value)}
                    placeholder="e.g., Porcelain & Vitrified Tiles, SaaS, Packaging"
                    className="input-dark mt-1.5 w-full rounded-xl px-4 py-3 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-200">
                  3. Target City / Region *
                </label>
                <input
                  required
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g., Pan-India, Mumbai, Bengaluru, Delhi NCR"
                  className="input-dark mt-1.5 w-full rounded-xl px-4 py-3 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-200">
                  4. Who You Want to Reach &amp; Why They Should Choose You *
                </label>
                <textarea
                  required
                  rows={3}
                  value={targetSummary}
                  onChange={(e) => setTargetSummary(e.target.value)}
                  placeholder="e.g., We supply factory-direct porcelain tiles across India to hotels, builders, architects, and tile retailers with fast sample dispatch and bulk pricing."
                  className="input-dark mt-1.5 w-full rounded-xl px-4 py-3 text-sm leading-6"
                />
              </div>

              <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-4">
                <input
                  type="checkbox"
                  checked={autoSendOn}
                  onChange={(e) => setAutoSendOn(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-600 accent-emerald-500"
                />
                <span className="text-xs leading-5 text-emerald-100">
                  <strong className="block text-sm text-white">
                    Fully Automatic Mode (Recommended)
                  </strong>
                  Automatically discover buyers, find verified decision-maker
                  emails, send polished emails from your official identity, and
                  follow up daily for 30 days until they reply.
                </span>
              </label>

              <details className="rounded-2xl border border-slate-800 bg-slate-900/50 p-4">
                <summary className="cursor-pointer text-xs font-semibold text-slate-400 hover:text-white">
                  Optional Advanced Details (Website, Key Product, Offer, Roles)
                </summary>
                <div className="mt-4 space-y-3.5">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-400">
                        Website
                      </label>
                      <input
                        value={website}
                        onChange={(e) => setWebsite(e.target.value)}
                        placeholder="https://yourcompany.com"
                        className="input-dark mt-1 w-full rounded-xl px-3.5 py-2.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-400">
                        Main Product / Service
                      </label>
                      <input
                        value={productName}
                        onChange={(e) => setProductName(e.target.value)}
                        placeholder="e.g., Large Format Vitrified Slabs"
                        className="input-dark mt-1 w-full rounded-xl px-3.5 py-2.5 text-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-400">
                      Target Buyer Types (comma separated)
                    </label>
                    <input
                      value={targetClients}
                      onChange={(e) => setTargetClients(e.target.value)}
                      placeholder="e.g., Real Estate Developers, Luxury Hotels, Tile Retailers"
                      className="input-dark mt-1 w-full rounded-xl px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-400">
                      Target Decision-Maker Roles
                    </label>
                    <input
                      value={targetRoles}
                      onChange={(e) => setTargetRoles(e.target.value)}
                      placeholder="Head of Procurement, Purchase Manager, Director"
                      className="input-dark mt-1 w-full rounded-xl px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-400">
                      Offer / Call-to-Action in Emails
                    </label>
                    <input
                      value={salesOffer}
                      onChange={(e) => setSalesOffer(e.target.value)}
                      placeholder="e.g., Share our rate card & complimentary sample box"
                      className="input-dark mt-1 w-full rounded-xl px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-400">
                      Unique Selling Proposition (USP)
                    </label>
                    <input
                      value={usp}
                      onChange={(e) => setUsp(e.target.value)}
                      placeholder="e.g., Factory-direct pan-India supply with ISO-certified quality"
                      className="input-dark mt-1 w-full rounded-xl px-3.5 py-2.5 text-sm"
                    />
                  </div>
                </div>
              </details>

              <button
                type="submit"
                disabled={saving}
                className="w-full rounded-xl bg-gradient-to-r from-emerald-500 via-blue-600 to-indigo-600 px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-blue-600/25 transition hover:brightness-110 disabled:opacity-50"
              >
                {saving
                  ? "Saving & Activating AI..."
                  : existingBusinessId
                    ? "Save & Return to Home →"
                    : "Activate Fully Automatic AI Outreach →"}
              </button>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}

export default function OnboardingPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#080d18] py-16 text-center text-sm text-slate-400">
          Loading setup...
        </div>
      }
    >
      <OnboardingContent />
    </Suspense>
  );
}