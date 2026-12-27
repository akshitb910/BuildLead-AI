"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function AccountSettingsClient({
  email,
  initialName,
}: {
  email: string;
  initialName: string;
}) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState("");
  const [profileError, setProfileError] = useState("");

  const [confirmText, setConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (savingProfile) return;
    setSavingProfile(true);
    setProfileNotice("");
    setProfileError("");
    try {
      const res = await fetch("/api/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Could not update profile.");
      }
      setProfileNotice("Display name updated.");
      router.refresh();
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : "Could not update profile."
      );
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleDeleteAccount(e: React.FormEvent) {
    e.preventDefault();
    if (confirmText.trim() !== "DELETE_MY_ACCOUNT" || deleting) return;

    const ok = window.confirm(
      `Permanently delete your BuildLead AI account (${email}) and all associated workspace records? This cannot be undone.`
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
    <div className="space-y-6">
      <section className="surface-card p-6">
        <h2 className="text-sm font-semibold text-slate-900">
          Edit Profile
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Update the display name associated with your account ({email}).
        </p>

        <form onSubmit={handleSaveProfile} className="mt-4 flex flex-wrap items-end gap-3">
          <div className="min-w-[220px] flex-1">
            <label
              htmlFor="account-display-name"
              className="block text-xs font-medium text-slate-700"
            >
              Display Name
            </label>
            <input
              id="account-display-name"
              type="text"
              required
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your name"
              className="field-input mt-1 w-full px-3.5 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={savingProfile || !name.trim()}
            className="btn-primary px-4 py-2 text-xs disabled:opacity-50"
          >
            {savingProfile ? "Saving..." : "Save Profile"}
          </button>
        </form>

        {profileNotice && (
          <p className="mt-3 text-xs font-medium text-emerald-700">
            {profileNotice}
          </p>
        )}
        {profileError && (
          <p role="alert" className="mt-3 text-xs font-medium text-red-700">
            {profileError}
          </p>
        )}
      </section>

      <section className="rounded-xl border border-red-200 bg-red-50/70 p-6">
        <h2 className="text-base font-semibold text-red-900">
          Delete Account &amp; Data
        </h2>
        <p className="mt-1 text-xs leading-6 text-red-800/80">
          Permanently delete your account (<strong>{email}</strong>) and all
          businesses, products, discovered opportunities, contacts, and email
          logs. Legally required opt-out suppression records may be retained.
        </p>

        <form onSubmit={handleDeleteAccount} className="mt-4 space-y-3">
          <div>
            <label
              htmlFor="confirm-delete-input"
              className="block text-xs font-semibold text-slate-700"
            >
              Type{" "}
              <code className="rounded bg-white px-1.5 py-0.5 text-red-700">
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
              className="field-input mt-1.5 w-full max-w-sm px-3.5 py-2 text-sm"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-300 bg-white px-3.5 py-2 text-xs text-red-700"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={confirmText.trim() !== "DELETE_MY_ACCOUNT" || deleting}
            className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {deleting ? "Deleting Account..." : "Permanently Delete My Account"}
          </button>
        </form>
      </section>
    </div>
  );
}
