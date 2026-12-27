import crypto from "node:crypto";

const EMAIL_REGEX = /^[^\s@<>()[\]\\,;:\r\n]+@[^\s@<>()[\]\\,;:\r\n]+\.[^\s@<>()[\]\\,;:\r\n]{2,}$/;

/**
 * Validates a deliverable email address and rejects header-injection characters
 * (CR/LF), placeholder addresses, and overly long strings.
 */
export function isValidEmailAddress(value: string | null | undefined): boolean {
  if (!value || typeof value !== "string") return false;
  const trimmed = value.trim().toLowerCase();
  if (!trimmed || trimmed.length > 254) return false;
  if (trimmed === "recipient@example.com") return false;
  if (/[\r\n]/.test(trimmed)) return false;
  return EMAIL_REGEX.test(trimmed);
}

/**
 * Normalizes and validates an external HTTP(S) URL.
 * Rejects javascript:, data:, vbscript:, file:, and malformed URLs to prevent XSS/SSRF.
 */
export function sanitizeHttpUrl(
  value: unknown,
  maxLength = 1000
): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maxLength) return null;

  try {
    const withScheme = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : /^[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i.test(trimmed)
        ? `https://${trimmed}`
        : trimmed;
    const parsed = new URL(withScheme);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    const serialized = parsed.toString();
    return serialized.length <= maxLength ? serialized : null;
  } catch {
    return null;
  }
}

/**
 * Constant-time string comparison resistant to timing side-channels.
 */
export function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    // Compare against self to keep execution time uniform before returning false
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Verifies a Resend webhook request.
 * Supports:
 * 1. Standard Resend / Svix HMAC-SHA256 signatures (`svix-id`, `svix-timestamp`, `svix-signature`)
 *    with a 5-minute replay tolerance window.
 * 2. Direct shared-secret header (`x-webhook-secret` or `Authorization: Bearer ...`)
 *    for custom inbound email forwarders, using constant-time comparison.
 */
export function verifyResendWebhookRequest(params: {
  rawBody: string;
  secret: string;
  svixId: string | null;
  svixTimestamp: string | null;
  svixSignature: string | null;
  headerSecret: string | null;
  toleranceSeconds?: number;
  nowSeconds?: number;
}): boolean {
  const secret = params.secret.trim();
  if (!secret) return false;

  // 1. Standard Resend / Svix signature verification
  if (params.svixId && params.svixTimestamp && params.svixSignature) {
    const ts = Number(params.svixTimestamp);
    if (!Number.isFinite(ts)) return false;

    const now = params.nowSeconds ?? Math.floor(Date.now() / 1000);
    const tolerance = params.toleranceSeconds ?? 300;
    if (Math.abs(now - ts) > tolerance) return false;

    const secretKey = secret.startsWith("whsec_")
      ? Buffer.from(secret.slice("whsec_".length), "base64")
      : Buffer.from(secret, "utf8");

    const signedContent = `${params.svixId}.${params.svixTimestamp}.${params.rawBody}`;
    const expectedB64 = crypto
      .createHmac("sha256", secretKey)
      .update(signedContent, "utf8")
      .digest("base64");

    // svix-signature may contain space-separated entries like "v1,<base64> v1,<base64>"
    const candidates = params.svixSignature
      .trim()
      .split(/\s+/)
      .map((entry) => entry.split(","))
      .filter(([version, sig]) => version === "v1" && Boolean(sig))
      .map(([, sig]) => sig);

    return candidates.some((sig) => timingSafeStringEqual(sig, expectedB64));
  }

  // 2. Fallback shared secret header (custom email-forwarding bridge)
  if (params.headerSecret) {
    return timingSafeStringEqual(params.headerSecret.trim(), secret);
  }

  return false;
}
