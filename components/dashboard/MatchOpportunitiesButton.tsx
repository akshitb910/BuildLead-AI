"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function MatchOpportunitiesButton({
  businessId,
  onCompleted,
}: {
  businessId: number;
  onCompleted?: () => void;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function handleMatch() {
    setLoading(true);
    setMessage("");
    setError("");

    try {
      const response = await fetch(
        `/api/businesses/${businessId}/opportunities/match`,
        { method: "POST" }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to match opportunities");
      }

      setMessage(
        `Scored ${data.processed} ${
          data.processed === 1 ? "opportunity" : "opportunities"
        } using products & customer segments.`
      );

      router.refresh();
      onCompleted?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={handleMatch}
        disabled={loading}
        className="rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-violet-600/25 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {loading ? "Matching..." : "Match opportunities"}
      </button>

      {message && (
        <p
          role="status"
          className="mt-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300"
        >
          {message}
        </p>
      )}

      {error && (
        <p
          role="alert"
          className="mt-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-300"
        >
          {error}
        </p>
      )}
    </div>
  );
}