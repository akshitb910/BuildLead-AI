"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

type ContactProfile = {
  officialEmail: string | null;
  emailVerified: boolean;
  mobileNumber: string | null;
  mobileVerified: boolean;
  senderDisplayName: string | null;
  fullyVerified: boolean;
};

type DomainStatus = {
  officialEmail: string | null;
  domain: string | null;
  deliveryMode: "DIRECT_OFFICIAL" | "VERIFIED_RELAY_WITH_REPLY_TO";
  domainVerifiedInResend: boolean;
  canVerifyCustomDomain: boolean;
  systemFromAddress: string | null;
  explanation: string;
};

type DnsRecord = {
  record: string;
  name: string;
  type: string;
  value: string;
  priority?: number;
  status?: string;
};

type MessageOtpGateway = {
  configured: boolean;
  channel: "sms" | "whatsapp" | "none";
  provider: string;
  label: string;
};

function maskPhone(phone: string | null): string {
  if (!phone) return "";
  if (phone.length <= 6) return phone;
  return `${phone.slice(0, 5)}••••${phone.slice(-3)}`;
}

export default function SenderVerificationCard() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<ContactProfile | null>(null);
  const [domainStatus, setDomainStatus] = useState<DomainStatus | null>(null);
  const [messageOtpGateway, setMessageOtpGateway] =
    useState<MessageOtpGateway | null>(null);
  const [expanded, setExpanded] = useState(false);

  const [displayName, setDisplayName] = useState("");
  const [officialEmail, setOfficialEmail] = useState("");
  const [mobileNumber, setMobileNumber] = useState("");
  const [authorizeAutoSend, setAuthorizeAutoSend] = useState(true);

  const [otpSent, setOtpSent] = useState(false);
  const [code, setCode] = useState("");
  const [mobileOtpSent, setMobileOtpSent] = useState(false);
  const [mobileCode, setMobileCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [mobileBusy, setMobileBusy] = useState(false);
  const [domainBusy, setDomainBusy] = useState(false);
  const [dnsRecords, setDnsRecords] = useState<DnsRecord[]>([]);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/account/verify", { cache: "no-store" });
        if (!res.ok || !active) return;
        const data = await res.json();
        if (!active) return;
        const prof = data.profile as ContactProfile;
        setProfile(prof);
        setDomainStatus(data.domainStatus as DomainStatus);
        if (data.messageOtpGateway) {
          setMessageOtpGateway(data.messageOtpGateway as MessageOtpGateway);
        }
        setDisplayName(prof.senderDisplayName || data.accountName || "");
        setOfficialEmail(prof.officialEmail || data.accountEmail || "");
        setMobileNumber(prof.mobileNumber || "");
        setExpanded(!prof.fullyVerified);
      } catch {
        // Non-fatal
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  async function handleSendOtp(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");

    try {
      const res = await fetch("/api/account/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "send_otp",
          officialEmail: officialEmail.trim(),
          mobileNumber: mobileNumber.trim(),
          senderDisplayName: displayName.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to send OTP");
      setOfficialEmail(data.officialEmail || officialEmail.trim());
      setMobileNumber(data.mobileNumber || mobileNumber.trim());
      setOtpSent(true);
      setNotice(data.message || "6-digit verification code sent!");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send code");
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyOtp(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");

    try {
      const res = await fetch("/api/account/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "verify_otp",
          officialEmail: officialEmail.trim(),
          mobileNumber: mobileNumber.trim(),
          senderDisplayName: displayName.trim(),
          code: code.trim(),
          authorizeAutoSend,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Verification failed");
      setProfile(data.profile as ContactProfile);
      setDomainStatus(data.domainStatus as DomainStatus);
      setOtpSent(false);
      setCode("");
      setExpanded(false);
      setNotice(
        authorizeAutoSend
          ? `Verified! Official sender ${data.profile.officialEmail} & mobile are active and Automatic Sending is ON.`
          : `Verified! Official sender ${data.profile.officialEmail} & mobile are saved.`
      );
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleSendMobileOtp() {
    if (mobileBusy || !mobileNumber.trim()) return;
    setMobileBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/account/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "send_mobile_otp",
          mobileNumber: mobileNumber.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to send phone OTP");
      setMobileNumber(data.mobileNumber || mobileNumber.trim());
      setMobileOtpSent(true);
      setNotice(data.message || "6-digit OTP sent to your mobile via message!");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not send phone OTP message"
      );
    } finally {
      setMobileBusy(false);
    }
  }

  async function handleVerifyMobileOtp(event: FormEvent) {
    event.preventDefault();
    if (mobileBusy || mobileCode.trim().length < 4) return;
    setMobileBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/account/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "verify_mobile_otp",
          mobileNumber: mobileNumber.trim(),
          code: mobileCode.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Phone OTP verification failed");
      setProfile(data.profile as ContactProfile);
      setMobileOtpSent(false);
      setMobileCode("");
      setNotice(
        `Mobile number ${maskPhone(data.profile?.mobileNumber)} verified via message!`
      );
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification failed");
    } finally {
      setMobileBusy(false);
    }
  }

  async function handleCheckDomainDns() {
    if (domainBusy) return;
    setDomainBusy(true);
    setError("");
    try {
      const res = await fetch("/api/account/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "register_domain" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not load DNS records");
      if (data.domainStatus) setDomainStatus(data.domainStatus as DomainStatus);
      setDnsRecords(
        Array.isArray(data.registration?.records)
          ? (data.registration.records as DnsRecord[])
          : []
      );
      if (data.domainStatus?.domainVerifiedInResend) {
        setNotice(
          `Domain @${data.domainStatus.domain} is verified! Emails now send natively FROM ${data.domainStatus.officialEmail}.`
        );
      } else {
        setNotice(
          `Add the DNS records below to @${data.registration?.domain} to send natively FROM ${profile?.officialEmail} (until then, emails still send live with Reply-To: ${profile?.officialEmail}).`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Domain check failed");
    } finally {
      setDomainBusy(false);
    }
  }

  if (loading) return null;

  // Compact verified bar when both official email & mobile are verified
  if (profile?.fullyVerified && !expanded) {
    return (
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-5 py-3.5 text-xs">
        <div className="flex flex-wrap items-center gap-3 text-emerald-100">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-2.5 py-0.5 font-bold text-emerald-300">
            ✓ Verified Sender
          </span>
          <span className="font-semibold text-white">
            {profile.officialEmail}
          </span>
          <span className="text-emerald-300/70">·</span>
          <span>Mobile: {maskPhone(profile.mobileNumber)}</span>
          {domainStatus && (
            <span className="rounded-full border border-emerald-500/30 bg-slate-950/50 px-2.5 py-0.5 text-[11px] text-emerald-200">
              {domainStatus.domainVerifiedInResend
                ? "Direct From Verified"
                : "Live Relay + Direct Reply-To"}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="rounded-lg border border-emerald-500/35 bg-slate-900/70 px-3 py-1.5 text-xs font-semibold text-emerald-200 transition hover:bg-slate-800"
        >
          Change / Domain DNS
        </button>
      </section>
    );
  }

  return (
    <section className="card-elevated relative overflow-hidden rounded-2xl border-cyan-500/35 p-5 sm:p-6">
      <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-cyan-400 via-blue-500 to-emerald-400" />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
            {profile?.fullyVerified
              ? "Official Sender Settings"
              : "Step 1 · Verify Your Official Email & Mobile"}
          </p>
          <h2 className="mt-1 text-lg font-extrabold text-white">
            {profile?.fullyVerified
              ? "Your Official Outreach Identity"
              : "Verify your official sender email & mobile to send live emails"}
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Outreach emails go out with your verified official identity and all
            client replies come straight to your inbox.
          </p>
        </div>
        {profile?.fullyVerified && (
          <button
            type="button"
            onClick={() => setExpanded(false)}
            className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:text-white"
          >
            Done
          </button>
        )}
      </div>

      {notice && (
        <div className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">
          {notice}
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-300"
        >
          {error}
        </div>
      )}

      {!otpSent ? (
        <form onSubmit={handleSendOtp} className="mt-4 space-y-4">
          <div className="grid gap-3 md:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300">
                Sender Name
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g., Akshit — Elgres"
                className="input-dark mt-1 w-full rounded-xl px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-cyan-300">
                Official Email ID *
              </label>
              <input
                type="email"
                required
                value={officialEmail}
                onChange={(e) => setOfficialEmail(e.target.value)}
                placeholder="sales@yourcompany.com"
                className="input-dark mt-1 w-full rounded-xl px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-cyan-300">
                Mobile Number *
              </label>
              <input
                type="tel"
                required
                value={mobileNumber}
                onChange={(e) => setMobileNumber(e.target.value)}
                placeholder="+91 98765 43210"
                className="input-dark mt-1 w-full rounded-xl px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={authorizeAutoSend}
                onChange={(e) => setAuthorizeAutoSend(e.target.checked)}
                className="h-4 w-4 rounded border-slate-600 accent-emerald-500"
              />
              <span>
                Turn ON <strong>automatic live sending</strong> (don&apos;t hold
                emails as drafts)
              </span>
            </label>

            <button
              type="submit"
              disabled={busy}
              className="rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-5 py-2.5 text-xs font-bold text-white shadow-md shadow-blue-600/25 transition hover:brightness-110 disabled:opacity-50"
            >
              {busy ? "Sending Code..." : "Send 6-Digit Verification Code →"}
            </button>
          </div>
        </form>
      ) : (
        <form
          onSubmit={handleVerifyOtp}
          className="mt-4 flex flex-wrap items-end gap-3"
        >
          <div className="min-w-[200px] flex-1">
            <label className="block text-xs font-semibold text-cyan-300">
              Enter 6-Digit Code Sent to {officialEmail}
            </label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              required
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              placeholder="123456"
              className="input-dark mt-1 w-full rounded-xl px-4 py-2.5 font-mono text-lg font-bold tracking-[0.35em]"
            />
          </div>
          <button
            type="submit"
            disabled={busy || code.length < 6}
            className="rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-600 px-5 py-3 text-xs font-bold text-white transition hover:brightness-110 disabled:opacity-50"
          >
            {busy ? "Verifying..." : "Verify & Activate Sender ✓"}
          </button>
          <button
            type="button"
            onClick={() => {
              setOtpSent(false);
              setCode("");
            }}
            className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-xs font-semibold text-slate-300 hover:text-white"
          >
            Back
          </button>
        </form>
      )}

      {/* DEDICATED PHONE VERIFICATION VIA SMS / WHATSAPP MESSAGE */}
      <div className="mt-4 rounded-xl border border-white/[0.08] bg-white/[0.025] p-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-semibold text-white">
              Verify Phone Number via SMS / WhatsApp Message
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400">
              {messageOtpGateway?.configured
                ? `Active gateway: ${messageOtpGateway.label}. We send a 6-digit OTP straight to your mobile.`
                : "Ready for SMS or WhatsApp OTP: add FAST2SMS_API_KEY (India SMS), Twilio Verify/SMS, or Meta WhatsApp Cloud API in Vercel to send OTP directly to your phone messages."}
            </p>
          </div>
          {!mobileOtpSent && (
            <button
              type="button"
              onClick={handleSendMobileOtp}
              disabled={mobileBusy || !mobileNumber.trim()}
              className="shrink-0 rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-50"
            >
              {mobileBusy
                ? "Sending Message..."
                : "Send OTP to Phone Message →"}
            </button>
          )}
        </div>

        {mobileOtpSent && (
          <form
            onSubmit={handleVerifyMobileOtp}
            className="mt-3 flex flex-wrap items-end gap-2.5"
          >
            <div className="min-w-[180px] flex-1">
              <label className="block text-[11px] font-semibold text-emerald-300">
                Enter 6-Digit Message OTP Sent to {maskPhone(mobileNumber)}
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={mobileCode}
                onChange={(e) => setMobileCode(e.target.value.replace(/\D/g, ""))}
                placeholder="123456"
                className="input-dark mt-1 w-full rounded-xl px-3.5 py-2 font-mono text-base font-bold tracking-[0.3em]"
              />
            </div>
            <button
              type="submit"
              disabled={mobileBusy || mobileCode.length < 4}
              className="rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"
            >
              {mobileBusy ? "Verifying..." : "Verify Phone ✓"}
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileOtpSent(false);
                setMobileCode("");
              }}
              className="rounded-xl border border-white/[0.12] px-3 py-2.5 text-xs font-medium text-slate-300 hover:bg-white/[0.06]"
            >
              Cancel
            </button>
          </form>
        )}
      </div>

      {profile?.fullyVerified && domainStatus && (
        <div className="mt-4 rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="max-w-2xl text-slate-300">
              {domainStatus.explanation}
            </p>
            {domainStatus.canVerifyCustomDomain &&
              !domainStatus.domainVerifiedInResend && (
                <button
                  type="button"
                  onClick={handleCheckDomainDns}
                  disabled={domainBusy}
                  className="shrink-0 rounded-lg border border-blue-500/40 bg-blue-500/15 px-3 py-1.5 font-semibold text-blue-200 hover:bg-blue-500/25 disabled:opacity-50"
                >
                  {domainBusy
                    ? "Checking..."
                    : `Setup Native @${domainStatus.domain} DNS`}
                </button>
              )}
          </div>

          {dnsRecords.length > 0 && (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-[11px] text-slate-300">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-500">
                    <th className="py-1.5 pr-3">Type</th>
                    <th className="py-1.5 pr-3">Host / Name</th>
                    <th className="py-1.5 pr-3">Value</th>
                    <th className="py-1.5">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {dnsRecords.map((rec, i) => (
                    <tr key={i} className="border-b border-slate-800/60">
                      <td className="py-1.5 pr-3 font-mono font-bold text-cyan-300">
                        {rec.type}
                      </td>
                      <td className="py-1.5 pr-3 font-mono">{rec.name}</td>
                      <td className="max-w-xs truncate py-1.5 pr-3 font-mono text-slate-400">
                        {rec.value}
                      </td>
                      <td className="py-1.5 font-semibold text-amber-300">
                        {rec.status || "pending"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
