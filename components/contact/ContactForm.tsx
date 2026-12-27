"use client";

import { useState } from "react";

export default function ContactForm({
  initialTopic = "general",
  initialPlan = "",
}: {
  initialTopic?: string;
  initialPlan?: string;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState("");
  const [topic, setTopic] = useState(initialTopic || "general");
  const [message, setMessage] = useState(
    initialPlan
      ? `Hi BuildLead AI team, I would like to request access to the ${initialPlan === "ENTERPRISE" ? "Multi-Business Scale" : "Growth Pro"} plan for my company.`
      : ""
  );
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError("");
    setSuccess("");

    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, company, topic, message }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Could not send message.");
      }
      setSuccess(
        data.message ||
          "Your message has been received. We will follow up by email."
      );
      setName("");
      setEmail("");
      setCompany("");
      setMessage("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Submission failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="contact-name"
            className="block text-xs font-semibold text-slate-300"
          >
            Your Name *
          </label>
          <input
            id="contact-name"
            type="text"
            required
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Rajesh Sharma"
            className="input-dark mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-sm"
          />
        </div>
        <div>
          <label
            htmlFor="contact-email"
            className="block text-xs font-semibold text-slate-300"
          >
            Official Business Email *
          </label>
          <input
            id="contact-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@company.com"
            className="input-dark mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-sm"
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="contact-company"
            className="block text-xs font-semibold text-slate-300"
          >
            Company / Brand Name
          </label>
          <input
            id="contact-company"
            type="text"
            maxLength={160}
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            placeholder="e.g. Apex Building Materials"
            className="input-dark mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-sm"
          />
        </div>
        <div>
          <label
            htmlFor="contact-topic"
            className="block text-xs font-semibold text-slate-300"
          >
            Topic
          </label>
          <select
            id="contact-topic"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            className="input-dark mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-sm"
          >
            <option value="plan-access">Request Plan Access / Sales</option>
            <option value="support">Technical Support</option>
            <option value="privacy">Privacy / Data Deletion Request</option>
            <option value="general">General Inquiry</option>
          </select>
        </div>
      </div>

      <div>
        <label
          htmlFor="contact-message"
          className="block text-xs font-semibold text-slate-300"
        >
          How can we help? *
        </label>
        <textarea
          id="contact-message"
          rows={5}
          required
          minLength={10}
          maxLength={3000}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Tell us about your products, target regions, or support question..."
          className="input-dark mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-sm"
        />
      </div>

      {success && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs font-medium text-emerald-200">
          {success}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs font-medium text-red-200"
        >
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="btn-primary-pro w-full rounded-xl px-5 py-3 text-sm font-semibold text-white disabled:opacity-50 sm:w-auto"
      >
        {submitting ? "Sending..." : "Send Message →"}
      </button>
    </form>
  );
}
