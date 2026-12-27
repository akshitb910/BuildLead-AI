"use client";

import { CheckCircle2, Send } from "lucide-react";
import { useState } from "react";

export default function ContactForm() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState("");
  const [topic, setTopic] = useState("Product Support");
  const [message, setMessage] = useState("");
  const [website, setWebsite] = useState(""); // honeypot
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError("");
    setSuccess(false);

    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, company, topic, message, website }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Could not submit your message.");
      }
      setSuccess(true);
      setName("");
      setEmail("");
      setCompany("");
      setMessage("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not submit your message."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <input
        type="text"
        name="website"
        value={website}
        onChange={(e) => setWebsite(e.target.value)}
        tabIndex={-1}
        autoComplete="off"
        className="hidden"
        aria-hidden="true"
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="contact-name"
            className="block text-xs font-medium text-[#A1AEC2]"
          >
            Full Name *
          </label>
          <input
            id="contact-name"
            type="text"
            required
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your name"
            className="field-input mt-1.5 w-full px-3.5 py-2.5 text-sm"
          />
        </div>
        <div>
          <label
            htmlFor="contact-email"
            className="block text-xs font-medium text-[#A1AEC2]"
          >
            Work Email *
          </label>
          <input
            id="contact-email"
            type="email"
            required
            maxLength={180}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
            className="field-input mt-1.5 w-full px-3.5 py-2.5 text-sm"
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="contact-company"
            className="block text-xs font-medium text-[#A1AEC2]"
          >
            Company / Brand
          </label>
          <input
            id="contact-company"
            type="text"
            maxLength={140}
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            placeholder="Optional"
            className="field-input mt-1.5 w-full px-3.5 py-2.5 text-sm"
          />
        </div>
        <div>
          <label
            htmlFor="contact-topic"
            className="block text-xs font-medium text-[#A1AEC2]"
          >
            Topic
          </label>
          <select
            id="contact-topic"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            className="field-input mt-1.5 w-full px-3.5 py-2.5 text-sm"
          >
            <option value="Product Support">Product Support</option>
            <option value="Sales & Early Access">Sales &amp; Early Access</option>
            <option value="Privacy & Data Request">Privacy &amp; Data Request</option>
            <option value="Security Disclosure">Security Disclosure</option>
          </select>
        </div>
      </div>

      <div>
        <label
          htmlFor="contact-message"
          className="block text-xs font-medium text-[#A1AEC2]"
        >
          Message *
        </label>
        <textarea
          id="contact-message"
          required
          rows={5}
          maxLength={3000}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Tell us about your business, product catalog, or question..."
          className="field-input mt-1.5 w-full px-3.5 py-2.5 text-sm"
        />
      </div>

      {success && (
        <div className="flex items-center gap-2 rounded-lg border border-[#34D399]/30 bg-[#34D399]/10 px-3.5 py-2.5 text-xs text-[#6EE7B7]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>Message received. We will get back to you shortly.</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-[#FB7185]/35 bg-[#FB7185]/10 px-3.5 py-2.5 text-xs text-[#FDA4AF]"
        >
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="btn-primary w-full py-2.5 text-sm disabled:opacity-50"
      >
        <Send className="h-4 w-4" />
        {submitting ? "Sending..." : "Send Message"}
      </button>
    </form>
  );
}
