import {
  buildCleanGreeting,
  cleanProjectTitleForEmail,
} from "@/src/lib/outreach/email-quality";

export type WhatsAppProviderType = "meta" | "twilio" | "click_to_chat";

export type WhatsAppProviderStatus = {
  configured: boolean;
  provider: WhatsAppProviderType;
  label: string;
};

/**
 * Reports whether automated server-side WhatsApp sending is configured via
 * Meta WhatsApp Business Cloud API or Twilio WhatsApp API.
 * Even when unconfigured, 1-click `wa.me` outreach links work out-of-the-box.
 */
export function getWhatsAppProviderStatus(): WhatsAppProviderStatus {
  const metaToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  const metaPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  if (metaToken && metaPhoneId) {
    return {
      configured: true,
      provider: "meta",
      label: "Meta WhatsApp Cloud API (Auto-Send Active)",
    };
  }

  const twilioSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const twilioAuth = process.env.TWILIO_AUTH_TOKEN?.trim();
  const twilioFrom = process.env.TWILIO_WHATSAPP_FROM?.trim();
  if (twilioSid && twilioAuth && twilioFrom) {
    return {
      configured: true,
      provider: "twilio",
      label: "Twilio WhatsApp API (Auto-Send Active)",
    };
  }

  return {
    configured: false,
    provider: "click_to_chat",
    label: "1-Click WhatsApp Ready (add Meta/Twilio keys for hands-free auto-send)",
  };
}

export function isWhatsAppCloudConfigured(): boolean {
  return getWhatsAppProviderStatus().configured;
}

/**
 * Normalizes a phone string into E.164 digits without leading '+' for WhatsApp
 * (e.g. "9354032954" with defaultCountryCode "91" -> "919354032954";
 * "+971 50 123 4567" -> "971501234567").
 * Returns null if the number is invalid or looks like a toll-free/extension string.
 */
export function normalizeWhatsAppNumber(
  rawPhone: string | null | undefined,
  defaultCountryCode = "91"
): string | null {
  if (!rawPhone) return null;
  const trimmed = rawPhone.trim();
  if (!trimmed) return null;

  const hasExplicitPlus = trimmed.startsWith("+") || trimmed.startsWith("00");
  let digits = trimmed.replace(/\D/g, "");
  if (digits.startsWith("00")) {
    digits = digits.slice(2);
  }

  // Reject toll-free 1800 / 800 numbers that cannot receive WhatsApp
  if (/^(?:1800|0800|800|1860)/.test(digits)) {
    return null;
  }

  const cc = (defaultCountryCode || "91").replace(/\D/g, "") || "91";

  // Local 10-digit number (e.g. India 9354032954 or US 4155551234)
  if (!hasExplicitPlus && digits.length === 10) {
    digits = `${cc}${digits}`;
  } else if (!hasExplicitPlus && digits.length === 11 && digits.startsWith("0")) {
    // Strip leading trunk 0 (e.g. 09354032954 -> 919354032954)
    digits = `${cc}${digits.slice(1)}`;
  }

  if (digits.length < 10 || digits.length > 15) {
    return null;
  }

  return digits;
}

/**
 * Generates a crisp, conversational B2B WhatsApp message tailored to the
 * decision-maker and project (far shorter & higher-reply than email copy).
 */
export function composeWhatsAppOutreachMessage(params: {
  recipientName?: string | null;
  organizationName?: string | null;
  projectName?: string | null;
  businessName: string;
  businessIndustry?: string | null;
  usp?: string | null;
  salesOffer?: string | null;
  senderName?: string | null;
  senderEmail?: string | null;
  senderMobile?: string | null;
}): string {
  const greeting = buildCleanGreeting(
    params.recipientName,
    params.organizationName
  );
  const { label: cleanProject, isDirectBrandInquiry: isDirectInquiry } =
    cleanProjectTitleForEmail(params.projectName || "");

  const introContext =
    !isDirectInquiry && cleanProject
      ? `regarding ${cleanProject}`
      : params.organizationName
        ? `regarding upcoming sourcing needs at ${params.organizationName}`
        : `regarding a B2B partnership opportunity`;

  const valueLine = params.usp?.trim()
    ? params.usp.trim().slice(0, 180)
    : `We specialize in ${params.businessIndustry?.trim() || "B2B commercial supply"} with reliable nationwide & export delivery.`;

  const ctaLine = params.salesOffer?.trim()
    ? params.salesOffer.trim().slice(0, 140)
    : "May I share our catalog and project pricing right here?";

  const sigParts = [
    params.senderName?.trim() || params.businessName,
    params.businessName !== params.senderName?.trim() ? params.businessName : null,
    params.senderMobile?.trim() ? `Ph: ${params.senderMobile.trim()}` : null,
    params.senderEmail?.trim() || null,
  ].filter(Boolean);

  return [
    greeting,
    "",
    `I'm reaching out from ${params.businessName} ${introContext}. ${valueLine}`,
    "",
    ctaLine,
    "",
    `— ${sigParts.join(" | ")}`,
  ].join("\n");
}

/**
 * Builds a zero-setup 1-click WhatsApp deep link (`https://wa.me/...`)
 * pre-populated with the customized outreach message.
 */
export function buildWhatsAppClickToChatUrl(params: {
  phone: string | null | undefined;
  message: string;
  defaultCountryCode?: string;
}): string | null {
  const digits = normalizeWhatsAppNumber(
    params.phone,
    params.defaultCountryCode
  );
  if (!digits) return null;
  const text = encodeURIComponent(params.message.slice(0, 1200));
  return `https://wa.me/${digits}?text=${text}`;
}

export type WhatsAppSendResult = {
  ok: boolean;
  provider: WhatsAppProviderType;
  toDigits: string | null;
  messageId?: string;
  clickToChatUrl: string | null;
  error?: string;
};

/**
 * Sends a live WhatsApp message via Meta WhatsApp Business Cloud API or
 * Twilio WhatsApp API when configured. If neither API is configured, returns
 * a ready-to-use `clickToChatUrl` (`wa.me`) so the user can still send in 1 click.
 */
export async function sendWhatsAppOutreach(params: {
  phone: string | null | undefined;
  message: string;
  defaultCountryCode?: string;
}): Promise<WhatsAppSendResult> {
  const toDigits = normalizeWhatsAppNumber(
    params.phone,
    params.defaultCountryCode
  );
  if (!toDigits) {
    return {
      ok: false,
      provider: getWhatsAppProviderStatus().provider,
      toDigits: null,
      clickToChatUrl: null,
      error: "Contact does not have a valid WhatsApp-capable mobile number.",
    };
  }

  const clickToChatUrl = buildWhatsAppClickToChatUrl({
    phone: toDigits,
    message: params.message,
  });

  const status = getWhatsAppProviderStatus();

  if (status.provider === "meta") {
    const token = process.env.WHATSAPP_ACCESS_TOKEN!.trim();
    const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID!.trim();

    const response = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneId)}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: toDigits,
          type: "text",
          text: {
            preview_url: false,
            body: params.message.slice(0, 3800),
          },
        }),
        signal: AbortSignal.timeout(15_000),
      }
    );

    const payload = (await response.json().catch(() => ({}))) as {
      messages?: Array<{ id?: string }>;
      error?: { message?: string };
    };

    if (!response.ok) {
      return {
        ok: false,
        provider: "meta",
        toDigits,
        clickToChatUrl,
        error:
          payload.error?.message ||
          `Meta WhatsApp Cloud API failed (HTTP ${response.status})`,
      };
    }

    return {
      ok: true,
      provider: "meta",
      toDigits,
      messageId: payload.messages?.[0]?.id,
      clickToChatUrl,
    };
  }

  if (status.provider === "twilio") {
    const sid = process.env.TWILIO_ACCOUNT_SID!.trim();
    const auth = process.env.TWILIO_AUTH_TOKEN!.trim();
    const rawFrom = process.env.TWILIO_WHATSAPP_FROM!.trim();
    const from = rawFrom.startsWith("whatsapp:") ? rawFrom : `whatsapp:${rawFrom}`;

    const form = new URLSearchParams();
    form.set("From", from);
    form.set("To", `whatsapp:+${toDigits}`);
    form.set("Body", params.message.slice(0, 1500));

    const response = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${Buffer.from(`${sid}:${auth}`).toString("base64")}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: form.toString(),
        signal: AbortSignal.timeout(15_000),
      }
    );

    const payload = (await response.json().catch(() => ({}))) as {
      sid?: string;
      message?: string;
    };

    if (!response.ok) {
      return {
        ok: false,
        provider: "twilio",
        toDigits,
        clickToChatUrl,
        error:
          payload.message ||
          `Twilio WhatsApp API failed (HTTP ${response.status})`,
      };
    }

    return {
      ok: true,
      provider: "twilio",
      toDigits,
      messageId: payload.sid,
      clickToChatUrl,
    };
  }

  return {
    ok: false,
    provider: "click_to_chat",
    toDigits,
    clickToChatUrl,
    error:
      "Automated WhatsApp Cloud API is not configured yet. Use the 1-click WhatsApp link to send right away, or add WHATSAPP_ACCESS_TOKEN + WHATSAPP_PHONE_NUMBER_ID in Vercel.",
  };
}
