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
  const [location, setLocation] = useState("Worldwide & Pan-India");
  const [targetSummary, setTargetSummary] = useState("");

  // Safe approval-first defaults: user must explicitly opt in to auto-send or WhatsApp
  const [autoSendOn, setAutoSendOn] = useState(false);
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [whatsappPermitted, setWhatsappPermitted] = useState(false);

  // Optional collapsed advanced details
  const [website, setWebsite] = useState("");
  const [productName, setProductName] = useState("");
  const [usp, setUsp] = useState("");
  const [salesOffer, setSalesOffer] = useState("");
  const [targetClients, setTargetClients] = useState("");
  const [targetRoles, setTargetRoles] = useState(
    "Head of Procurement, Purchase Manager, Project Director"
  );

  const DRAFT_STORAGE_KEY = "buildlead_onboarding_draft_v1";

  // Restore saved onboarding draft for new business setup
  useEffect(() => {
    if (existingBusinessId) return;
    queueMicrotask(() => {
      try {
        const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
        if (!raw) return;
        const draft = JSON.parse(raw) as Record<string, string>;
        if (draft.name) setName((prev) => prev || draft.name);
        if (draft.industry) setIndustry((prev) => prev || draft.industry);
        if (draft.location) setLocation(draft.location);
        if (draft.targetSummary) {
          setTargetSummary((prev) => prev || draft.targetSummary);
        }
        if (draft.productName) {
          setProductName((prev) => prev || draft.productName);
        }
        if (draft.targetClients) {
          setTargetClients((prev) => prev || draft.targetClients);
        }
      } catch {
        // Ignore unavailable storage
      }
    });
  }, [existingBusinessId]);

  // Auto-save onboarding draft progress so users can return without starting over
  useEffect(() => {
    if (loading || existingBusinessId) return;
    try {
      window.localStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({
          name,
          industry,
          location,
          targetSummary,
          productName,
          targetClients,
        })
      );
    } catch {
      // Ignore unavailable storage
    }
  }, [loading, existingBusinessId, name, industry, location, targetSummary, productName, targetClients]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const query = requestedBusinessId
          ? `?businessId=${encodeURIComponent(requestedBusinessId)}`
          : "";
        const [res, verifyRes] = await Promise.all([
          fetch(`/api/businesses${query}`, { cache: "no-store" }),
          fetch("/api/account/verify", { cache: "no-store" }).catch(() => null),
        ]);
        if (!res.ok || !active) return;
        const data = await res.json();
        const verifyData =
          verifyRes && verifyRes.ok ? await verifyRes.json().catch(() => null) : null;
        if (!active) return;

        const verifiedPhone = verifyData?.profile?.mobileNumber || "";
        if (verifiedPhone) {
          setWhatsappNumber(verifiedPhone);
        }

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
          setLocation(biz.location || "Worldwide & Pan-India");
          setWebsite(biz.website || "");

          const bp = biz.blueprint || data.blueprint || {};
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
          if (bp.whatsappSenderNumber) {
            setWhatsappNumber(bp.whatsappSenderNumber);
          }
          if (typeof bp.whatsappAuthorized === "boolean") {
            setWhatsappPermitted(bp.whatsappAuthorized);
          }

          const prods = Array.isArray(biz.products)
            ? biz.products
            : Array.isArray(data.products)
              ? data.products
              : [];
          if (prods[0]?.name) {
            setProductName(prods[0].name);
          }
          const tr = biz.targetRule || data.targetRule;
          if (tr) {
            if (Array.isArray(tr.companyTypes) && tr.companyTypes.length > 0) {
              setTargetClients(tr.companyTypes.join(", "));
            }
            if (Array.isArray(tr.targetRoles) && tr.targetRoles.length > 0) {
              setTargetRoles(tr.targetRoles.join(", "));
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

    if (whatsappPermitted && !whatsappNumber.trim()) {
      setError(
        "Please enter your WhatsApp mobile number (or uncheck automatic WhatsApp permission)."
      );
      return;
    }

    setSaving(true);
    setError("");

    const parsedLocations = parseCsvList(location);
    const parsedClients = parseCsvList(targetClients);
    const parsedRoles = parseCsvList(targetRoles);

    const effectiveUsp = usp.trim() || targetSummary.trim();
    const effectiveGoal =
      targetSummary.trim() ||
      `Win B2B clients for ${name.trim()} in ${location.trim()}`;
    const hasWaConsent = Boolean(whatsappPermitted && whatsappNumber.trim());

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
        autopilotFrequency: "EVERY_6_HOURS",
        worldwideDiscovery: true,
        whatsappAutoEnabled: hasWaConsent,
        whatsappAuthorized: hasWaConsent,
        whatsappSenderNumber: whatsappNumber.trim(),
        whatsappConsentAt: hasWaConsent ? new Date().toISOString() : "",
        whatsappFollowUpEnabled: hasWaConsent,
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
        keywords: [
          industry.trim(),
          ...(productName.trim() ? [productName.trim()] : []),
        ],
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
            parsedClients.length > 0
              ? parsedClients
              : ["Commercial Buyers", "B2B Partners"],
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

      try {
        window.localStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch {
        // Ignore unavailable storage
      }

      // Immediately kick off the first background discovery cycle (and opted-in outreach if explicitly checked)
      const savedId = existingBusinessId || data.id || data.business?.id;
      if (savedId && !existingBusinessId) {
        if (autoSendOn) {
          void fetch(`/api/businesses/${savedId}/autopilot`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ enableAutoSend: true, confirmed: true }),
            keepalive: true,
          }).catch(() => {});
        } else {
          void fetch(`/api/businesses/${savedId}/schedule`, {
            method: "POST",
            keepalive: true,
          }).catch(() => {});
        }
      }

      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
      setSaving(false);
    }
  }

  return (
    <main className="min-h-screen px-5 py-10 text-slate-100">
      <div className="mx-auto max-w-2xl">
        <div className="mb-6 flex items-center justify-between">
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-sky-400 text-white shadow-md">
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
            <span className="text-lg font-bold tracking-tight text-white">
              BuildLead <span className="text-sky-400">AI</span>
            </span>
          </Link>

          <Link
            href="/dashboard"
            className="rounded-xl border border-white/[0.12] bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-slate-300 transition hover:bg-white/[0.08] hover:text-white"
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

              <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-sky-500/30 bg-sky-500/[0.08] p-4">
                <input
                  type="checkbox"
                  checked={autoSendOn}
                  onChange={(e) => setAutoSendOn(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-600 accent-sky-500"
                />
                <span className="text-xs leading-5 text-sky-100">
                  <strong className="block text-sm text-white">
                    100% Hands-Free Automatic Mode (Set Once &amp; Never Open Again)
                  </strong>
                  Automatically scans global projects every 6 hours, finds
                  verified decision-maker emails, sends polished emails from
                  your official identity, runs 30-day follow-ups until reply,
                  and emails you a clean daily summary.
                </span>
              </label>

              <div className="space-y-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.08] p-4">
                <label className="flex cursor-pointer items-start gap-3">
                  <input
                    type="checkbox"
                    checked={whatsappPermitted}
                    onChange={(e) => setWhatsappPermitted(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-600 accent-emerald-500"
                  />
                  <span className="text-xs leading-5 text-emerald-100">
                    <strong className="block text-sm text-white">
                      Permission to Auto-Send Ethical WhatsApp Messages
                    </strong>
                    I authorize BuildLead AI to automatically send polite,
                    personalized B2B WhatsApp messages from my business number
                    below. Every message includes &ldquo;Reply STOP anytime to
                    opt out&rdquo;, respects daily limits, and stops immediately
                    on any reply or opt-out.
                  </span>
                </label>

                {whatsappPermitted && (
                  <div className="pl-7">
                    <label className="block text-[11px] font-semibold text-emerald-200">
                      Your Official WhatsApp Number *
                    </label>
                    <input
                      type="tel"
                      required={whatsappPermitted}
                      value={whatsappNumber}
                      onChange={(e) => setWhatsappNumber(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="input-dark mt-1 w-full rounded-xl px-3.5 py-2.5 text-sm"
                    />
                  </div>
                )}
              </div>

              <details className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4">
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
                className="btn-primary-pro w-full rounded-xl px-6 py-3.5 text-sm font-semibold text-white disabled:opacity-50"
              >
                {saving
                  ? "Saving & Launching Hands-Free AI..."
                  : existingBusinessId
                    ? "Save & Return to Home →"
                    : "Activate 100% Automatic Email & WhatsApp AI →"}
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
    <div className="animate-page-in min-h-screen text-[#F1F5F9]">
      <Suspense
        fallback={
          <div className="min-h-screen py-16 text-center text-sm text-slate-400">
            Loading setup...
          </div>
        }
      >
        <OnboardingContent />
      </Suspense>
    </div>
  );
}