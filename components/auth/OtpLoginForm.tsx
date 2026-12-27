"use client";

import { useState, type FormEvent } from "react";
import { verifyOtpSignInAction } from "@/app/login/actions";

export default function OtpLoginForm() {
  const [step, setStep] = useState<"INPUT" | "VERIFY">("INPUT");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [mobile, setMobile] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState("");
  const [error, setError] = useState("");

  async function handleSendOtp(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setInfo("");

    try {
      const res = await fetch("/api/auth/otp/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          mobile: mobile.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Could not send verification code");
      }
      setEmail(data.email || email.trim());
      setMobile(data.mobile || mobile.trim());
      setInfo(
        data.message ||
          `We sent a 6-digit verification code to ${email.trim()}.`
      );
      setStep("VERIFY");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send OTP");
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyOtp(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");

    try {
      const res = await verifyOtpSignInAction({
        email,
        mobile,
        code,
        name,
      });
      if (res?.error) {
        setError(res.error);
        setBusy(false);
      }
    } catch (err) {
      // NEXT_REDIRECT throws on client transitions; only surface real errors
      const msg = err instanceof Error ? err.message : "";
      if (msg && !msg.includes("NEXT_REDIRECT")) {
        setError("Verification failed. Please try again.");
        setBusy(false);
      }
    }
  }

  if (step === "VERIFY") {
    return (
      <form onSubmit={handleVerifyOtp} className="space-y-4">
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs leading-5 text-emerald-200">
          {info}
        </div>

        <div>
          <label
            htmlFor="otp-code"
            className="block text-xs font-semibold text-slate-300"
          >
            Enter 6-Digit Verification Code
          </label>
          <input
            id="otp-code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            required
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            placeholder="123456"
            className="input-dark mt-1.5 w-full rounded-xl px-4 py-3 text-center font-mono text-xl font-bold tracking-[0.4em]"
          />
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300"
          >
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={busy || code.length < 6}
          className="w-full rounded-xl bg-gradient-to-r from-emerald-500 via-blue-600 to-indigo-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-blue-600/25 transition hover:brightness-110 disabled:opacity-50"
        >
          {busy ? "Verifying & Signing In..." : "Verify & Continue →"}
        </button>

        <div className="flex items-center justify-between text-xs text-slate-400">
          <button
            type="button"
            onClick={() => {
              setStep("INPUT");
              setCode("");
              setError("");
            }}
            className="hover:text-white"
          >
            ← Change Email / Mobile
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={(e) => void handleSendOtp(e as unknown as FormEvent)}
            className="font-semibold text-cyan-300 hover:underline disabled:opacity-50"
          >
            Resend Code
          </button>
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={handleSendOtp} className="space-y-3.5">
      <div>
        <label
          htmlFor="login-name"
          className="block text-xs font-semibold text-slate-300"
        >
          Your Name
        </label>
        <input
          id="login-name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g., Akshit Bansal"
          className="input-dark mt-1.5 w-full rounded-xl px-4 py-2.5 text-sm"
        />
      </div>

      <div>
        <label
          htmlFor="login-email"
          className="block text-xs font-semibold text-slate-300"
        >
          Official Business Email ID *
        </label>
        <input
          id="login-email"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@yourcompany.com"
          className="input-dark mt-1.5 w-full rounded-xl px-4 py-2.5 text-sm"
        />
        <p className="mt-1 text-[11px] text-slate-500">
          Verified &amp; used as your official outreach sender email.
        </p>
      </div>

      <div>
        <label
          htmlFor="login-mobile"
          className="block text-xs font-semibold text-slate-300"
        >
          Mobile Number *
        </label>
        <input
          id="login-mobile"
          type="tel"
          required
          value={mobile}
          onChange={(e) => setMobile(e.target.value)}
          placeholder="+91 98765 43210"
          className="input-dark mt-1.5 w-full rounded-xl px-4 py-2.5 text-sm"
        />
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300"
        >
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={busy}
        className="w-full rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-blue-600/25 transition hover:brightness-110 disabled:opacity-50"
      >
        {busy ? "Sending 6-Digit Code..." : "Send Verification Code →"}
      </button>
    </form>
  );
}
