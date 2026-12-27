import { isValidEmailAddress } from "@/src/lib/security/validation";

type ResendDomainRecord = {
  id: string;
  name: string;
  status: string;
  records?: Array<{
    record: string;
    name: string;
    type: string;
    value: string;
    priority?: number;
    status?: string;
  }>;
};

let verifiedDomainsCache: { domains: string[]; fetchedAt: number } | null = null;

export function clearVerifiedResendDomainsCache(): void {
  verifiedDomainsCache = null;
}

/**
 * Sanitizes a sender display name for Resend's strict `Name <email@domain.com>`
 * parser (ASCII letters, digits, spaces, and hyphens only).
 */
export function sanitizeResendDisplayName(
  name: string | null | undefined
): string {
  if (!name || typeof name !== "string") return "";
  return name
    .replace(/\\n|\\r/g, " ")
    .replace(/[\r\n\t]/g, " ")
    .replace(/[^a-zA-Z0-9 -]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
}

/**
 * Parses `process.env.EMAIL_FROM` safely even when pasted into Vercel with
 * surrounding quotes, escaped newlines, missing angle brackets, or a bare domain.
 */
export function parseEmailFromEnv(raw: string | null | undefined): {
  email: string | null;
  displayName: string | null;
  bareDomain: string | null;
} {
  if (!raw || typeof raw !== "string") {
    return { email: null, displayName: null, bareDomain: null };
  }

  // Strip literal escaped newlines (\n / \r), actual whitespace/newlines, and wrapping quotes
  const cleaned = raw
    .replace(/\\n|\\r/g, " ")
    .replace(/[\r\n\t]+/g, " ")
    .trim()
    .replace(/^["'`“”‘’]+|["'`“”‘’]+$/g, "")
    .trim();

  if (!cleaned) {
    return { email: null, displayName: null, bareDomain: null };
  }

  const emailMatch = cleaned.match(
    /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/
  );

  if (emailMatch) {
    const email = emailMatch[0].toLowerCase();
    const beforeEmail = cleaned
      .slice(0, emailMatch.index ?? 0)
      .replace(/<+\s*$/, "")
      .trim();
    const displayName = sanitizeResendDisplayName(beforeEmail) || null;
    if (isValidEmailAddress(email)) {
      return { email, displayName, bareDomain: email.split("@")[1] ?? null };
    }
  }

  // Fallback: EMAIL_FROM might have been entered as a bare domain like "buildlead.akshitb.com"
  const domainCandidate = cleaned
    .replace(/^https?:\/\//i, "")
    .split(/[\s/]+/)[0]
    ?.toLowerCase()
    .replace(/^www\./, "");

  if (
    domainCandidate &&
    /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(domainCandidate) &&
    !domainCandidate.includes("example.com")
  ) {
    return { email: null, displayName: null, bareDomain: domainCandidate };
  }

  return { email: null, displayName: null, bareDomain: null };
}

/**
 * Formats a guaranteed Resend-valid `from` header (`Name <email>` or `email`).
 */
export function formatResendFrom(
  email: string,
  displayName?: string | null
): string | null {
  const normalized = email.trim().toLowerCase();
  if (!isValidEmailAddress(normalized)) return null;
  const cleanName = sanitizeResendDisplayName(displayName);
  return cleanName ? `${cleanName} <${normalized}>` : normalized;
}

/**
 * Returns verified sending domains from the connected Resend account (cached 5m).
 * Never throws.
 */
export async function getVerifiedResendDomainList(): Promise<string[]> {
  const now = Date.now();
  if (verifiedDomainsCache && now - verifiedDomainsCache.fetchedAt < 300_000) {
    return verifiedDomainsCache.domains;
  }

  const apiKey = process.env.RESEND_API_KEY?.trim();
  const domains: string[] = [];

  if (apiKey) {
    try {
      const res = await fetch("https://api.resend.com/domains", {
        headers: { Authorization: `Bearer ${apiKey}` },
        cache: "no-store",
      });
      if (res.ok) {
        const json = (await res.json()) as { data?: ResendDomainRecord[] };
        for (const item of json.data ?? []) {
          if (item.name && item.status?.toLowerCase() === "verified") {
            const lower = item.name.trim().toLowerCase();
            if (lower && !domains.includes(lower)) {
              domains.push(lower);
            }
          }
        }
      }
    } catch {
      // Non-fatal fallback
    }
  }

  verifiedDomainsCache = { domains, fetchedAt: now };
  return domains;
}

export async function buildResendFromCandidates(params: {
  preferredEmail?: string | null;
  displayName?: string | null;
  verifiedDomains?: string[];
}): Promise<string[]> {
  const verifiedDomains =
    params.verifiedDomains ?? (await getVerifiedResendDomainList());
  const verifiedSet = new Set(verifiedDomains.map((d) => d.toLowerCase()));

  const envParsed = parseEmailFromEnv(process.env.EMAIL_FROM);
  const label = params.displayName || envParsed.displayName || "BuildLead AI";

  const rawCandidates: Array<string | null> = [];

  // 1. Sender's verified official email if its domain is verified in Resend
  if (params.preferredEmail && isValidEmailAddress(params.preferredEmail)) {
    const cleanPref = params.preferredEmail.trim().toLowerCase();
    const prefDomain = cleanPref.split("@")[1] ?? "";
    if (verifiedSet.has(prefDomain)) {
      rawCandidates.push(formatResendFrom(cleanPref, label));
    }
  }

  // 2. Cleaned EMAIL_FROM env variable (fixes quotes/newlines/bad formatting)
  if (envParsed.email) {
    rawCandidates.push(formatResendFrom(envParsed.email, label));
    rawCandidates.push(envParsed.email);
  } else if (envParsed.bareDomain) {
    rawCandidates.push(
      formatResendFrom(`noreply@${envParsed.bareDomain}`, label)
    );
  }

  // 3. Any verified domain registered on the Resend account
  for (const domain of verifiedDomains) {
    rawCandidates.push(formatResendFrom(`noreply@${domain}`, label));
  }

  // 4. Final Resend sandbox fallback (delivers to Resend account owner email)
  rawCandidates.push(formatResendFrom("onboarding@resend.dev", label));

  const seen = new Set<string>();
  const out: string[] = [];
  for (const c of rawCandidates) {
    if (c && !seen.has(c)) {
      seen.add(c);
      out.push(c);
    }
  }
  return out;
}

/**
 * Delivers an email via Resend with automatic `from`-header sanitization and
 * self-healing fallback across verified Resend domains when `EMAIL_FROM` is
 * malformed (HTTP 422) or unverified (HTTP 403).
 */
export async function sendViaResendWithFallback(params: {
  to: string;
  subject: string;
  text: string;
  html?: string;
  replyTo?: string | null;
  preferredFromEmail?: string | null;
  displayName?: string | null;
  headers?: Record<string, string>;
}): Promise<{
  id: string | null;
  sentFrom: string;
  replyTo: string | null;
}> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "RESEND_API_KEY is not configured. Add it in Vercel Environment Variables to send emails."
    );
  }

  const normalizedTo = params.to.trim().toLowerCase();
  if (!isValidEmailAddress(normalizedTo)) {
    throw new Error("Please enter a valid recipient email address.");
  }

  const cleanReplyTo =
    params.replyTo && isValidEmailAddress(params.replyTo)
      ? params.replyTo.trim().toLowerCase()
      : null;

  const cleanSubject = params.subject.replace(/[\r\n]+/g, " ").trim().slice(0, 240);
  const candidates = await buildResendFromCandidates({
    preferredEmail: params.preferredFromEmail,
    displayName: params.displayName,
  });

  let lastStatus = 0;
  let lastErrorText = "";

  for (const fromHeader of candidates) {
    const payload: Record<string, unknown> = {
      from: fromHeader,
      to: [normalizedTo],
      subject: cleanSubject,
      text: params.text,
    };
    if (params.html) {
      payload.html = params.html;
    }
    if (cleanReplyTo) {
      payload.reply_to = cleanReplyTo;
    }
    if (params.headers && Object.keys(params.headers).length > 0) {
      payload.headers = params.headers;
    }

    let res: Response;
    try {
      res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });
    } catch (networkErr) {
      throw new Error(
        `Network error reaching email provider: ${
          networkErr instanceof Error ? networkErr.message : "connection failed"
        }`
      );
    }

    if (res.ok) {
      const data = (await res.json()) as { id?: string };
      return {
        id: data.id ?? null,
        sentFrom: fromHeader,
        replyTo: cleanReplyTo,
      };
    }

    lastStatus = res.status;
    lastErrorText = await res.text().catch(() => "");

    // Retry next candidate only on invalid/unverified `from` errors (403 or 422)
    const isFromIssue =
      res.status === 403 ||
      (res.status === 422 && /from|domain|sender/i.test(lastErrorText));

    if (!isFromIssue) {
      break;
    }
    clearVerifiedResendDomainsCache();
  }

  throw new Error(
    `Email provider rejected the message (HTTP ${lastStatus}): ${lastErrorText.slice(0, 220)}`
  );
}
