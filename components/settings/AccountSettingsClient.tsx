"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function AccountSettingsClient({
  email,
}: {
  email: string;
}) {
  const router = useRouter();
  const [confirmText, setConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  async function handleDeleteAccount(e: React.FormEvent) {
    e.preventDefault();
    if (confirmText.trim() !== "DELETE_MY_ACCOUNT" || deleting) return;

    const ok = window.confirm(
      `Permanently delete your BuildLead AI account (${email}) and all businesses, products, discovered opportunities, and email history? This cannot be undone.`
    );
    if (!ok) return;

    setDeleting(true);
    setError("");
    try {
      const res = await fetch("/api/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmDelete: "DELETE_MY_ACCOUNT" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Could not delete account.");
      }
      router.push("/login?deleted=1");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Account deletion failed.");
      setDeleting(false);
    }
  }

  return (
    <section className="rounded-2xl border border-red-500/25 bg-red-500/[0.06] p-6">
      <h2 className="text-base font-bold text-red-200">
        Danger Zone — Delete Account &amp; Data
      </h2>
      <p className="mt-1.5 text-xs leading-6 text-slate-300">
        Permanently delete your account (<strong className="text-white">{email}</strong>),
        along with all businesses, products, discovered leads, contacts, Personal
        AI chat history, and outreach logs. This action cannot be reversed.
      </p>

      <form onSubmit={handleDeleteAccount} className="mt-4 space-y-3">
        <div>
          <label
            htmlFor="confirm-delete-input"
            className="block text-xs font-semibold text-slate-300"
          >
            Type{" "}
            <code className="rounded bg-white/10 px-1.5 py-0.5 text-red-200">
              DELETE_MY_ACCOUNT
            </code>{" "}
            to confirm:
          </label>
          <input
            id="confirm-delete-input"
            type="text"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder="DELETE_MY_ACCOUNT"
            className="input-dark mt-1.5 w-full max-w-sm rounded-xl px-3.5 py-2 text-sm"
          />
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-500/40 bg-red-500/15 px-3.5 py-2 text-xs text-red-200"
          >
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={confirmText.trim() !== "DELETE_MY_ACCOUNT" || deleting}
          className="rounded-xl bg-red-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-45"
        >
          {deleting
            ? "Deleting Account..."
            : "Permanently Delete My Account"}
        </button>
      </form>
    </section>
  );
}
