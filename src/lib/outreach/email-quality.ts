const GENERIC_CONTACT_NAME_PATTERN =
  /\b(desk|office|team|department|procurement|purchase|projects|corporate|contact|business development|decision maker|vendor|sales|support|info|admin|helpdesk|enquiry|inquiry)\b/i;

const INTERNAL_INSTRUCTION_LINE_PATTERN =
  /^Address\s+.+\s+at\s+.+\s+specifically regarding\s+.+\.?$/i;

const CLICHE_OPENER_PATTERN =
  /^(?:I hope this (?:email|message|note) finds you well[.!]?\s*|I hope you(?:'re| are) doing well[.!]?\s*|Trust you are doing well[.!]?\s*)/i;

/**
 * True when a contact name is actually a department/desk fallback rather than
 * a real person's name (so greetings never say "Hi Procurement,").
 */
export function isGenericContactName(name: string | null | undefined): boolean {
  if (!name || !name.trim()) return true;
  const trimmed = name.trim();
  if (trimmed.length < 2) return true;
  return GENERIC_CONTACT_NAME_PATTERN.test(trimmed);
}

/**
 * Builds a natural, human B2B greeting.
 */
export function buildCleanGreeting(
  recipientName: string | null | undefined,
  organizationName: string | null | undefined
): string {
  if (recipientName && !isGenericContactName(recipientName)) {
    const first = recipientName
      .trim()
      .replace(/^(mr|mrs|ms|dr|prof)\.?\s+/i, "")
      .split(/\s+/)[0];
    if (first && /^[A-Za-z][A-Za-z'-]{1,25}$/.test(first)) {
      return `Hi ${first},`;
    }
  }
  if (organizationName && organizationName.trim().length >= 2) {
    return `Hello ${organizationName.trim()} Team,`;
  }
  return "Hello,";
}

/**
 * Cleans scraped project headlines or direct-outreach labels so emails sound
 * written by a human rather than concatenated from a database title.
 */
export function cleanProjectTitleForEmail(rawTitle: string): {
  label: string;
  isDirectBrandInquiry: boolean;
} {
  const trimmed = rawTitle.trim();
  // Detect our direct brand outreach format "Brand — Department"
  const directMatch = trimmed.match(/^(.+?)\s+[—–-]\s+(Procurement|Purchase|Vendor|Projects|Interior|Supply|Retail|IT|Marketing|Operations|Sales|Partnerships|Commercial).*/i);
  if (directMatch) {
    return {
      label: directMatch[1].trim(),
      isDirectBrandInquiry: true,
    };
  }

  // Strip trailing news publisher tags like "| Economic Times" or "- LiveMint"
  const cleaned = trimmed
    .replace(/\s*[|–—]\s*(Economic Times|Times of India|Moneycontrol|LiveMint|Business Standard|The Hindu|NDTV|Reuters|Bloomberg|Construction Week|Realty\+).*$/i, "")
    .replace(/\s+/g, " ")
    .trim();

  return {
    label: cleaned.slice(0, 110) || trimmed.slice(0, 110),
    isDirectBrandInquiry: false,
  };
}

/**
 * Verifies, sanitizes, and polishes both subject and body before saving or
 * sending live via Resend:
 * - Strips markdown artifacts (**bold**, headings, [text](url))
 * - Removes leaked internal instruction sentences
 * - Fixes robotic desk greetings ("Hi Procurement," -> "Hello Team,")
 * - Replaces unresolved placeholders ([Your Name], [Company], etc.)
 * - Strips hollow spam clichés ("I hope this email finds you well.")
 */
const INFORMAL_SUBJECT_PATTERN =
  /\b(all sizes|best quality|best price|cheapest|lowest price|100% quality|super quality|good quality|top quality supply|all types of)\b/i;

export function verifyAndPolishEmailContent(params: {
  subject: string;
  body: string;
  senderName?: string;
  businessName?: string;
  organizationName?: string | null;
}): { subject: string; body: string } {
  let subject = (params.subject || "")
    .trim()
    .replace(/^["'`]+|["'`]+$/g, "")
    .replace(/^subject:\s*/i, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/^["'`]+|["'`]+$/g, "")
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 140);

  const isReplyThread = /^re:\s*/i.test(subject);
  const subjectCore = subject.replace(/^re:\s*/i, "").trim();

  if (
    !subjectCore ||
    INFORMAL_SUBJECT_PATTERN.test(subjectCore) ||
    subjectCore.length < 6
  ) {
    const cleanOrg = params.organizationName?.trim();
    const cleanBiz = params.businessName?.trim();
    const base =
      cleanOrg && cleanBiz
        ? `Supply partnership inquiry — ${cleanBiz} x ${cleanOrg}`
        : cleanOrg
          ? `Project supply inquiry — ${cleanOrg}`
          : cleanBiz
            ? `Supply partnership inquiry — ${cleanBiz}`
            : "B2B Supply Partnership Inquiry";
    subject = isReplyThread ? `Re: ${base}` : base;
  }

  let body = (params.body || "").replace(/\r\n/g, "\n").trim();

  // Remove accidental leading "Subject: ..." echoed by LLM
  body = body.replace(/^subject:\s*[^\n]+\n+/i, "");

  // Strip markdown formatting so emails read as clean 1-to-1 human messages
  body = body
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, "$1 ($2)")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/^#{1,4}\s+/gm, "");

  // Replace common unresolved LLM placeholders if any slipped through
  const safeSender = params.senderName?.trim() || params.businessName?.trim() || "";
  const safeBiz = params.businessName?.trim() || "";
  if (safeSender) {
    body = body.replace(
      /\[(?:Your Name|Sender Name|Name)\]/gi,
      safeSender
    );
  }
  if (safeBiz) {
    body = body.replace(
      /\[(?:Your Company|Company Name|Business Name|Brand Name)\]/gi,
      safeBiz
    );
  }
  // Remove any remaining empty bracket placeholders like [Phone Number] or [Insert ...]
  body = body
    .replace(/\[(?:Your Phone|Phone Number|Contact Number|Insert [^\]]+|Title|Your Title)\]/gi, "")
    .replace(/\{\{[^}]+\}\}/g, "");

  // Line-by-line cleanup
  const cleanedLines: string[] = [];
  const rawLines = body.split("\n");
  for (let i = 0; i < rawLines.length; i += 1) {
    let line = rawLines[i].trimEnd();

    // Remove leaked internal role-instruction notes
    if (INTERNAL_INSTRUCTION_LINE_PATTERN.test(line.trim())) {
      continue;
    }

    // Fix bad desk greetings on the first non-empty line
    if (cleanedLines.every((l) => l === "") && line.trim()) {
      if (
        /^(?:hi|hello|dear)\s+(?:procurement|corporate|projects|business|vendor|office|desk|decision|sir\/madam)[,!.\s]*$/i.test(
          line.trim()
        )
      ) {
        line = params.organizationName
          ? `Hello ${params.organizationName} Team,`
          : "Hello Team,";
      }
    }

    // Strip hollow cliché opener from the first content paragraph
    if (cleanedLines.length >= 1 && cleanedLines.length <= 3 && line.trim()) {
      line = line.replace(CLICHE_OPENER_PATTERN, "");
    }

    cleanedLines.push(line);
  }

  body = cleanedLines
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();

  return { subject, body };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Converts a polished plain-text B2B email into lightweight, natural 1-to-1
 * HTML (looks like a genuine Gmail/Outlook message, not a promotional blast).
 */
export function convertPlainEmailToCleanHtml(plainBody: string): string {
  const paragraphs = plainBody
    .replace(/\r\n/g, "\n")
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const htmlParagraphs = paragraphs.map((p) => {
    const escaped = escapeHtml(p).replace(
      /(https?:\/\/[^\s<)]+)/g,
      '<a href="$1" style="color:#1d4ed8;text-decoration:underline;">$1</a>'
    );
    return `<p style="margin:0 0 14px 0;">${escaped.replace(/\n/g, "<br/>")}</p>`;
  });

  return `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:14px;line-height:1.6;color:#111827;">${htmlParagraphs.join("")}</div>`;
}
