"use client";

import { AlertTriangle, CheckCircle2, Save, Trash2 } from "lucide-react";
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
        <h2 className="text-sm font-semibold text-[#F1F5F9]">Edit Profile</h2>
        <p className="mt-1 text-xs text-[#A1AEC2]">
          Update the display name associated with your account ({email}).
        </p>

        <form
          onSubmit={handleSaveProfile}
          className="mt-4 flex flex-wrap items-end gap-3"
        >
          <div className="min-w-[220px] flex-1">
            <label
              htmlFor="account-display-name"
              className="block text-xs font-medium text-[#A1AEC2]"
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
              className="field-input mt-1.5 w-full px-3.5 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={savingProfile || !name.trim()}
            className="btn-primary px-4 py-2 text-xs disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {savingProfile ? "Saving..." : "Save Profile"}
          </button>
        </form>

        {profileNotice && (
          <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-[#34D399]">
            <CheckCircle2 className="h-3.5 w-3.5" />
            {profileNotice}
          </p>
        )}
        {profileError && (
          <p role="alert" className="mt-3 text-xs font-medium text-[#FB7185]">
            {profileError}
          </p>
        )}
      </section>

      <section className="rounded-xl border border-[#FB7185]/30 bg-[#FB7185]/[0.06] p-6">
        <div className="flex items-center gap-2 text-[#FDA4AF]">
          <AlertTriangle className="h-4 w-4 shrink-0 text-[#FB7185]" />
          <h2 className="text-sm font-semibold">Delete Account &amp; Data</h2>
        </div>
        <p className="mt-1.5 text-xs leading-6 text-[#A1AEC2]">
          Permanently delete your account (
          <strong className="text-[#F1F5F9]">{email}</strong>) and all
          businesses, products, discovered opportunities, contacts, and email
          logs. Legally required opt-out suppression records may be retained.
        </p>

        <form onSubmit={handleDeleteAccount} className="mt-4 space-y-3">
          <div>
            <label
              htmlFor="confirm-delete-input"
              className="block text-xs font-medium text-[#A1AEC2]"
            >
              Type{" "}
              <code className="rounded border border-[#FB7185]/30 bg-[#0D1220] px-1.5 py-0.5 text-[#FDA4AF]">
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
              className="rounded-lg border border-[#FB7185]/40 bg-[#0D1220] px-3.5 py-2 text-xs text-[#FDA4AF]"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={confirmText.trim() !== "DELETE_MY_ACCOUNT" || deleting}
            className="inline-flex items-center gap-2 rounded-lg border border-[#FB7185]/40 bg-[#FB7185]/15 px-4 py-2 text-xs font-semibold text-[#FDA4AF] transition-colors hover:bg-[#FB7185]/25 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Trash2 className="h-3.5 w-3.5" />
            {deleting ? "Deleting Account..." : "Permanently Delete My Account"}
          </button>
        </form>
      </section>
    </div>
  );
}
