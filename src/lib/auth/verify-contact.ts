import crypto from "node:crypto";
import { syncUser } from "@/src/lib/auth/sync-user";
import { pool } from "@/src/lib/db/pool";
import { sendViaResendWithFallback } from "@/src/lib/outreach/resend-from";
import {
  isValidEmailAddress,
  timingSafeStringEqual,
} from "@/src/lib/security/validation";

export type UserContactProfile = {
  userId: number;
  officialEmail: string | null;
  emailVerified: boolean;
  emailVerifiedAt: string | null;
  mobileNumber: string | null;
  mobileVerified: boolean;
  mobileVerifiedAt: string | null;
  senderDisplayName: string | null;
  autoSendConsentAt: string | null;
  fullyVerified: boolean;
};

let tablesInitialized = false;

/**
 * Idempotently ensures the additive verification tables exist in Postgres.
 */
export async function ensureVerificationTables(): Promise<void> {
  if (tablesInitialized) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS "userContactProfile" (
      "userId" integer PRIMARY KEY REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE,
      "officialEmail" text,
      "emailVerifiedAt" timestamptz,
      "mobileNumber" text,
      "mobileVerifiedAt" timestamptz,
      "senderDisplayName" text,
      "autoSendConsentAt" timestamptz,
      "createdAt" timestamptz NOT NULL DEFAULT now(),
      "updatedAt" timestamptz NOT NULL DEFAULT now()
    );
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS "otpChallenge" (
      "id" serial PRIMARY KEY,
      "userId" integer REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE,
      "channel" text NOT NULL,
      "target" text NOT NULL,
      "mobileNumber" text,
      "codeHash" text NOT NULL,
      "salt" text NOT NULL,
      "attempts" integer NOT NULL DEFAULT 0,
      "expiresAt" timestamptz NOT NULL,
      "consumedAt" timestamptz,
      "createdAt" timestamptz NOT NULL DEFAULT now()
    );
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS "idx_otpChallenge_target_channel"
      ON "otpChallenge" ("channel", "target", "createdAt" DESC);
  `);
  tablesInitialized = true;
}

/**
 * Normalizes a customer mobile number into E.164 format.
 * Accepts 10-digit Indian numbers (auto-prefixed with +91) or international +CC numbers.
 */
export function normalizeMobileNumber(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const hasPlus = trimmed.startsWith("+");
  const digits = trimmed.replace(/\D/g, "");

  // 10-digit Indian mobile number (starts with 6-9) -> +91XXXXXXXXXX
  if (!hasPlus && digits.length === 10 && /^[6-9]\d{9}$/.test(digits)) {
    return `+91${digits}`;
  }
  // 12-digit starting with 91 -> +91XXXXXXXXXX
  if (!hasPlus && digits.length === 12 && digits.startsWith("91")) {
    return `+${digits}`;
  }
  // International E.164 (8 to 15 digits)
  if (digits.length >= 8 && digits.length <= 15) {
    return `+${digits}`;
  }
  return null;
}

export function maskMobileNumber(mobile: string | null | undefined): string {
  if (!mobile) return "";
  if (mobile.length <= 6) return mobile;
  return `${mobile.slice(0, 5)}••••${mobile.slice(-3)}`;
}

export function generateOtpCode(): string {
  return String(crypto.randomInt(100_000, 1_000_000));
}

export function hashOtpCode(code: string, salt: string): string {
  return crypto
    .createHmac("sha256", salt)
    .update(code.trim(), "utf8")
    .digest("hex");
}

export function verifyOtpHash(
  code: string,
  salt: string,
  expectedHash: string
): boolean {
  const actual = hashOtpCode(code, salt);
  return timingSafeStringEqual(actual, expectedHash);
}

export type MessageOtpGatewayStatus = {
  configured: boolean;
  channel: "sms" | "whatsapp" | "none";
  provider:
    | "twilio_verify"
    | "twilio_sms"
    | "fast2sms"
    | "msg91"
    | "whatsapp_meta"
    | "twilio_whatsapp"
    | "none";
  label: string;
};

export function getMessageOtpGatewayStatus(): MessageOtpGatewayStatus {
  const twilioSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const twilioToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  const twilioVerifySid = process.env.TWILIO_VERIFY_SERVICE_SID?.trim();
  const twilioFrom = process.env.TWILIO_FROM_NUMBER?.trim();
  const twilioWaFrom = process.env.TWILIO_WHATSAPP_FROM?.trim();

  if (twilioSid && twilioToken && twilioVerifySid) {
    return {
      configured: true,
      channel: "sms",
      provider: "twilio_verify",
      label: "Twilio Verify SMS OTP",
    };
  }
  if (twilioSid && twilioToken && twilioFrom) {
    return {
      configured: true,
      channel: "sms",
      provider: "twilio_sms",
      label: "Twilio SMS OTP",
    };
  }
  if (process.env.FAST2SMS_API_KEY?.trim()) {
    return {
      configured: true,
      channel: "sms",
      provider: "fast2sms",
      label: "Fast2SMS India OTP",
    };
  }
  if (
    process.env.MSG91_AUTH_KEY?.trim() &&
    process.env.MSG91_TEMPLATE_ID?.trim()
  ) {
    return {
      configured: true,
      channel: "sms",
      provider: "msg91",
      label: "MSG91 SMS OTP",
    };
  }
  if (
    process.env.WHATSAPP_ACCESS_TOKEN?.trim() &&
    process.env.WHATSAPP_PHONE_NUMBER_ID?.trim()
  ) {
    return {
      configured: true,
      channel: "whatsapp",
      provider: "whatsapp_meta",
      label: "WhatsApp Cloud Message OTP",
    };
  }
  if (twilioSid && twilioToken && twilioWaFrom) {
    return {
      configured: true,
      channel: "whatsapp",
      provider: "twilio_whatsapp",
      label: "Twilio WhatsApp Message OTP",
    };
  }

  return {
    configured: false,
    channel: "none",
    provider: "none",
    label: "SMS / WhatsApp OTP gateway not configured",
  };
}

export function isSmsGatewayConfigured(): boolean {
  return getMessageOtpGatewayStatus().configured;
}

async function sendEmailViaResend(params: {
  to: string;
  subject: string;
  text: string;
}): Promise<void> {
  await sendViaResendWithFallback({
    to: params.to,
    subject: params.subject,
    text: params.text,
    displayName: "BuildLead AI",
  });
}

async function sendMobileMessageOtp(params: {
  mobileNumber: string;
  code: string;
}): Promise<{
  delivered: boolean;
  channel: "sms" | "whatsapp" | "none";
  provider: MessageOtpGatewayStatus["provider"];
}> {
  const gateway = getMessageOtpGatewayStatus();
  const textBody = `Your BuildLead AI verification code is ${params.code}. Valid for 10 minutes. Do not share this code.`;

  // 1. Twilio Verify API (SMS)
  if (gateway.provider === "twilio_verify") {
    const sid = process.env.TWILIO_ACCOUNT_SID!.trim();
    const token = process.env.TWILIO_AUTH_TOKEN!.trim();
    const serviceSid = process.env.TWILIO_VERIFY_SERVICE_SID!.trim();
    const form = new URLSearchParams();
    form.set("To", params.mobileNumber);
    form.set("Channel", "sms");
    form.set("CustomCode", params.code);

    const res = await fetch(
      `https://verify.twilio.com/v2/Services/${encodeURIComponent(serviceSid)}/Verifications`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: form.toString(),
        signal: AbortSignal.timeout(15_000),
      }
    );
    if (!res.ok) {
      // Retry without CustomCode if account doesn't have custom codes enabled
      const fallbackForm = new URLSearchParams();
      fallbackForm.set("To", params.mobileNumber);
      fallbackForm.set("Channel", "sms");
      const retry = await fetch(
        `https://verify.twilio.com/v2/Services/${encodeURIComponent(serviceSid)}/Verifications`,
        {
          method: "POST",
          headers: {
            Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: fallbackForm.toString(),
          signal: AbortSignal.timeout(15_000),
        }
      );
      if (!retry.ok) {
        const detail = await retry.text().catch(() => "");
        throw new Error(
          `Twilio Verify SMS failed (HTTP ${retry.status}): ${detail.slice(0, 180)}`
        );
      }
    }
    return { delivered: true, channel: "sms", provider: "twilio_verify" };
  }

  // 2. Twilio Programmable SMS
  if (gateway.provider === "twilio_sms") {
    const sid = process.env.TWILIO_ACCOUNT_SID!.trim();
    const token = process.env.TWILIO_AUTH_TOKEN!.trim();
    const from = process.env.TWILIO_FROM_NUMBER!.trim();
    const form = new URLSearchParams();
    form.set("To", params.mobileNumber);
    form.set("From", from);
    form.set("Body", textBody);

    const res = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: form.toString(),
        signal: AbortSignal.timeout(15_000),
      }
    );
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new Error(
        `Twilio SMS delivery failed (HTTP ${res.status}): ${detail.slice(0, 180)}`
      );
    }
    return { delivered: true, channel: "sms", provider: "twilio_sms" };
  }

  // 3. Fast2SMS (India 10-digit SMS OTP)
  if (gateway.provider === "fast2sms") {
    const apiKey = process.env.FAST2SMS_API_KEY!.trim();
    const indian10 = params.mobileNumber.replace(/^\+?91/, "").replace(/\D/g, "");
    const res = await fetch("https://www.fast2sms.com/dev/bulkV2", {
      method: "POST",
      headers: {
        authorization: apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        route: "otp",
        variables_values: params.code,
        numbers: indian10,
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new Error(
        `Fast2SMS delivery failed (HTTP ${res.status}): ${detail.slice(0, 180)}`
      );
    }
    return { delivered: true, channel: "sms", provider: "fast2sms" };
  }

  // 4. MSG91 SMS OTP
  if (gateway.provider === "msg91") {
    const msg91Key = process.env.MSG91_AUTH_KEY!.trim();
    const msg91Template = process.env.MSG91_TEMPLATE_ID!.trim();
    const cleanPhone = params.mobileNumber.replace(/^\+/, "");
    const res = await fetch(
      `https://control.msg91.com/api/v5/otp?template_id=${encodeURIComponent(msg91Template)}&mobile=${encodeURIComponent(cleanPhone)}&otp=${encodeURIComponent(params.code)}`,
      {
        method: "POST",
        headers: { authkey: msg91Key },
        signal: AbortSignal.timeout(15_000),
      }
    );
    if (!res.ok) {
      throw new Error(`MSG91 SMS delivery failed (HTTP ${res.status})`);
    }
    return { delivered: true, channel: "sms", provider: "msg91" };
  }

  // 5. Meta WhatsApp Cloud API Message OTP
  if (gateway.provider === "whatsapp_meta") {
    const token = process.env.WHATSAPP_ACCESS_TOKEN!.trim();
    const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID!.trim();
    const toDigits = params.mobileNumber.replace(/\D/g, "");
    const res = await fetch(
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
          text: { preview_url: false, body: textBody },
        }),
        signal: AbortSignal.timeout(15_000),
      }
    );
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new Error(
        `WhatsApp OTP delivery failed (HTTP ${res.status}): ${detail.slice(0, 180)}`
      );
    }
    return { delivered: true, channel: "whatsapp", provider: "whatsapp_meta" };
  }

  // 6. Twilio WhatsApp Message OTP
  if (gateway.provider === "twilio_whatsapp") {
    const sid = process.env.TWILIO_ACCOUNT_SID!.trim();
    const token = process.env.TWILIO_AUTH_TOKEN!.trim();
    const rawFrom = process.env.TWILIO_WHATSAPP_FROM!.trim();
    const from = rawFrom.startsWith("whatsapp:") ? rawFrom : `whatsapp:${rawFrom}`;
    const form = new URLSearchParams();
    form.set("From", from);
    form.set("To", `whatsapp:${params.mobileNumber}`);
    form.set("Body", textBody);

    const res = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: form.toString(),
        signal: AbortSignal.timeout(15_000),
      }
    );
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new Error(
        `Twilio WhatsApp OTP failed (HTTP ${res.status}): ${detail.slice(0, 180)}`
      );
    }
    return { delivered: true, channel: "whatsapp", provider: "twilio_whatsapp" };
  }

  return { delivered: false, channel: "none", provider: "none" };
}

async function verifyViaTwilioVerifyIfApplicable(params: {
  mobileNumber: string;
  code: string;
}): Promise<boolean> {
  if (getMessageOtpGatewayStatus().provider !== "twilio_verify") {
    return false;
  }
  const sid = process.env.TWILIO_ACCOUNT_SID!.trim();
  const token = process.env.TWILIO_AUTH_TOKEN!.trim();
  const serviceSid = process.env.TWILIO_VERIFY_SERVICE_SID!.trim();
  const form = new URLSearchParams();
  form.set("To", params.mobileNumber);
  form.set("Code", params.code.trim());

  const res = await fetch(
    `https://verify.twilio.com/v2/Services/${encodeURIComponent(serviceSid)}/VerificationCheck`,
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: form.toString(),
      signal: AbortSignal.timeout(15_000),
    }
  );
  if (!res.ok) return false;
  const payload = (await res.json().catch(() => ({}))) as { status?: string };
  return payload.status === "approved";
}

/**
 * Creates a rate-limited, salted-hash 6-digit OTP challenge (10-minute expiry).
 */
export async function issueOtpChallenge(params: {
  channel: "EMAIL" | "MOBILE" | "LOGIN";
  target: string;
  mobileNumber?: string | null;
  userId?: number | null;
}): Promise<{ code: string; expiresAt: string }> {
  await ensureVerificationTables();

  const normalizedTarget = params.target.trim().toLowerCase();

  // Rate limit: max 5 challenges per target/channel in 15 minutes
  const recentRes = await pool.query<{ count: string }>(
    `
    SELECT COUNT(*)::text AS count
    FROM "otpChallenge"
    WHERE "channel" = $1
      AND "target" = $2
      AND "createdAt" > NOW() - INTERVAL '15 minutes'
    `,
    [params.channel, normalizedTarget]
  );

  if (Number(recentRes.rows[0]?.count ?? 0) >= 5) {
    throw new Error(
      "Too many verification requests. Please wait a few minutes and try again."
    );
  }

  const code = generateOtpCode();
  const salt = crypto.randomBytes(16).toString("hex");
  const codeHash = hashOtpCode(code, salt);
  const expiresAt = new Date(Date.now() + 10 * 60_000).toISOString();

  await pool.query(
    `
    INSERT INTO "otpChallenge"
      ("userId", "channel", "target", "mobileNumber", "codeHash", "salt", "expiresAt")
    VALUES ($1, $2, $3, $4, $5, $6, $7)
    `,
    [
      params.userId ?? null,
      params.channel,
      normalizedTarget,
      params.mobileNumber ?? null,
      codeHash,
      salt,
      expiresAt,
    ]
  );

  return { code, expiresAt };
}

/**
 * Verifies a 6-digit OTP against the latest active unconsumed challenge.
 * Enforces expiry (10 min), max 5 attempts, and single-use consumption.
 */
export async function consumeOtpChallenge(params: {
  channel: "EMAIL" | "MOBILE" | "LOGIN";
  target: string;
  code: string;
}): Promise<{ ok: true; mobileNumber: string | null } | { ok: false; error: string }> {
  await ensureVerificationTables();

  const normalizedTarget = params.target.trim().toLowerCase();
  const cleanCode = params.code.replace(/\s+/g, "").trim();

  if (!/^\d{6}$/.test(cleanCode)) {
    return { ok: false, error: "Please enter the 6-digit verification code." };
  }

  const res = await pool.query<{
    id: number;
    codeHash: string;
    salt: string;
    attempts: number;
    mobileNumber: string | null;
    expiresAt: string;
  }>(
    `
    SELECT "id", "codeHash", "salt", "attempts", "mobileNumber", "expiresAt"
    FROM "otpChallenge"
    WHERE "channel" = $1
      AND "target" = $2
      AND "consumedAt" IS NULL
      AND "expiresAt" > NOW()
    ORDER BY "createdAt" DESC
    LIMIT 1
    `,
    [params.channel, normalizedTarget]
  );

  const challenge = res.rows[0];
  if (!challenge) {
    return {
      ok: false,
      error: "Verification code expired or not found. Please request a new code.",
    };
  }

  if (challenge.attempts >= 5) {
    return {
      ok: false,
      error: "Too many incorrect attempts. Please request a new verification code.",
    };
  }

  const valid = verifyOtpHash(cleanCode, challenge.salt, challenge.codeHash);
  if (!valid) {
    await pool.query(
      `UPDATE "otpChallenge" SET "attempts" = "attempts" + 1 WHERE "id" = $1`,
      [challenge.id]
    );
    return {
      ok: false,
      error: "Incorrect verification code. Please check and try again.",
    };
  }

  // Atomically consume so the OTP cannot be replayed
  const consumed = await pool.query(
    `
    UPDATE "otpChallenge"
    SET "consumedAt" = NOW()
    WHERE "id" = $1 AND "consumedAt" IS NULL
    RETURNING "id"
    `,
    [challenge.id]
  );

  if (consumed.rowCount === 0) {
    return {
      ok: false,
      error: "This verification code was already used. Request a new code.",
    };
  }

  return { ok: true, mobileNumber: challenge.mobileNumber };
}

/**
 * Step 1 of Email + Mobile OTP Authentication (used on /login).
 * Sends a 6-digit OTP to the customer's official email (and SMS if gateway is configured).
 */
export async function requestLoginOtp(params: {
  email: string;
  mobile: string;
  name?: string;
}): Promise<{
  email: string;
  mobile: string;
  expiresAt: string;
  smsDelivered: boolean;
  message: string;
}> {
  const email = params.email.trim().toLowerCase();
  const mobile = normalizeMobileNumber(params.mobile);

  if (!isValidEmailAddress(email)) {
    throw new Error("Please enter a valid official business email address.");
  }
  if (!mobile) {
    throw new Error(
      "Please enter a valid mobile number (e.g., 9876543210 or +919876543210)."
    );
  }

  const { code, expiresAt } = await issueOtpChallenge({
    channel: "LOGIN",
    target: email,
    mobileNumber: mobile,
  });

  // Always send the 6-digit code to the official email so ownership of the sender email is verified
  await sendEmailViaResend({
    to: email,
    subject: `${code} is your BuildLead AI verification code`,
    text: [
      `Hi${params.name?.trim() ? ` ${params.name.trim()}` : ""},`,
      "",
      `Your BuildLead AI sign-in & sender verification code is: ${code}`,
      "",
      `Official Sender Email: ${email}`,
      `Mobile Number: ${mobile}`,
      "",
      "This code expires in 10 minutes. If you did not request this, you can safely ignore this email.",
      "",
      "— BuildLead AI",
    ].join("\n"),
  });

  let smsDelivered = false;
  let messageChannel: "sms" | "whatsapp" | "none" = "none";
  try {
    const msgRes = await sendMobileMessageOtp({ mobileNumber: mobile, code });
    smsDelivered = msgRes.delivered;
    messageChannel = msgRes.channel;
  } catch (smsErr) {
    console.warn("Phone message OTP warning (email OTP still delivered):", smsErr);
  }

  const viaLabel = messageChannel === "whatsapp" ? "WhatsApp" : "SMS";

  return {
    email,
    mobile,
    expiresAt,
    smsDelivered,
    message: smsDelivered
      ? `6-digit verification code sent to ${email} and via ${viaLabel} message to ${maskMobileNumber(mobile)}.`
      : `6-digit verification code sent to ${email}. (Add FAST2SMS_API_KEY, Twilio, or WhatsApp Cloud API in Vercel to also deliver OTP via SMS/WhatsApp message.)`,
  };
}

/**
 * Step 2 of Email + Mobile OTP Authentication (called by Auth.js Credentials provider).
 * Verifies the 6-digit code, creates/syncs the user, and marks both official email
 * and mobile number as verified in userContactProfile.
 */
export async function verifyLoginOtpAndAuthenticate(params: {
  email: string;
  mobile: string;
  code: string;
  name?: string;
}): Promise<{ id: string; email: string; name: string | null } | null> {
  const email = params.email.trim().toLowerCase();
  const mobile = normalizeMobileNumber(params.mobile);

  if (!isValidEmailAddress(email) || !mobile) {
    return null;
  }

  const check = await consumeOtpChallenge({
    channel: "LOGIN",
    target: email,
    code: params.code,
  });

  if (!check.ok) {
    return null;
  }

  // Ensure the mobile matches the challenge when recorded
  if (check.mobileNumber && check.mobileNumber !== mobile) {
    return null;
  }

  const displayName =
    params.name?.trim().slice(0, 120) ||
    email.split("@")[0].replace(/[._-]+/g, " ");
  const dbUser = await syncUser(email, displayName);

  await pool.query(
    `
    INSERT INTO "userContactProfile"
      ("userId", "officialEmail", "emailVerifiedAt", "mobileNumber", "mobileVerifiedAt", "senderDisplayName", "updatedAt")
    VALUES ($1, $2, NOW(), $3, NOW(), $4, NOW())
    ON CONFLICT ("userId")
    DO UPDATE SET
      "officialEmail" = EXCLUDED."officialEmail",
      "emailVerifiedAt" = NOW(),
      "mobileNumber" = EXCLUDED."mobileNumber",
      "mobileVerifiedAt" = NOW(),
      "senderDisplayName" = COALESCE(NULLIF(EXCLUDED."senderDisplayName", ''), "userContactProfile"."senderDisplayName"),
      "updatedAt" = NOW()
    `,
    [dbUser.id, email, mobile, displayName]
  );

  // Also keep business default emailAccounts aligned with the verified official email
  await pool.query(
    `
    UPDATE "emailAccount" ea
    SET "email" = $1, "updatedAt" = NOW()
    FROM "business" b
    WHERE ea."businessId" = b."id"
      AND b."userId" = $2
    `,
    [email, dbUser.id]
  );

  return {
    id: String(dbUser.id),
    email: dbUser.email,
    name: dbUser.name,
  };
}

/**
 * Sends an in-app verification OTP for an already signed-in user (e.g. Google login)
 * to verify their Official Sender Email ID and Mobile Number.
 */
export async function sendAccountContactOtp(params: {
  userId: number;
  accountEmail: string;
  officialEmail: string;
  mobileNumber: string;
  senderDisplayName?: string;
}): Promise<{
  officialEmail: string;
  mobileNumber: string;
  smsDelivered: boolean;
  expiresAt: string;
  message: string;
}> {
  const officialEmail = params.officialEmail.trim().toLowerCase();
  const mobile = normalizeMobileNumber(params.mobileNumber);

  if (!isValidEmailAddress(officialEmail)) {
    throw new Error("Please enter a valid official sender email address.");
  }
  if (!mobile) {
    throw new Error(
      "Please enter a valid mobile number (e.g., 9876543210 or +919876543210)."
    );
  }

  const { code, expiresAt } = await issueOtpChallenge({
    channel: "EMAIL",
    target: officialEmail,
    mobileNumber: mobile,
    userId: params.userId,
  });

  await sendEmailViaResend({
    to: officialEmail,
    subject: `${code} — Verify your BuildLead AI Official Sender Email`,
    text: [
      `Hi${params.senderDisplayName?.trim() ? ` ${params.senderDisplayName.trim()}` : ""},`,
      "",
      `Enter this 6-digit code in BuildLead AI to verify your official sender email and mobile number:`,
      "",
      `Verification Code: ${code}`,
      `Official Sender Email: ${officialEmail}`,
      `Mobile Number: ${mobile}`,
      "",
      "Once verified, BuildLead AI will send outreach emails on your behalf using this official identity.",
      "This code expires in 10 minutes.",
      "",
      "— BuildLead AI",
    ].join("\n"),
  });

  let smsDelivered = false;
  let messageChannel: "sms" | "whatsapp" | "none" = "none";
  try {
    const msgRes = await sendMobileMessageOtp({ mobileNumber: mobile, code });
    smsDelivered = msgRes.delivered;
    messageChannel = msgRes.channel;
  } catch (smsErr) {
    console.warn("Phone message OTP warning:", smsErr);
  }

  const viaLabel = messageChannel === "whatsapp" ? "WhatsApp" : "SMS";

  return {
    officialEmail,
    mobileNumber: mobile,
    smsDelivered,
    expiresAt,
    message: smsDelivered
      ? `Verification code sent to ${officialEmail} and via ${viaLabel} message to ${maskMobileNumber(mobile)}.`
      : `Verification code sent to ${officialEmail}. To also receive OTPs via SMS or WhatsApp message on ${maskMobileNumber(mobile)}, connect Fast2SMS, Twilio, or WhatsApp Cloud API in Vercel.`,
  };
}

/**
 * Sends a dedicated 6-digit OTP directly to the user's phone number via SMS
 * (Twilio Verify, Twilio SMS, Fast2SMS, MSG91) or WhatsApp Cloud message.
 */
export async function sendMobileVerificationOtp(params: {
  userId: number;
  mobileNumber: string;
}): Promise<{
  mobileNumber: string;
  channel: "sms" | "whatsapp";
  provider: MessageOtpGatewayStatus["provider"];
  expiresAt: string;
  message: string;
}> {
  const mobile = normalizeMobileNumber(params.mobileNumber);
  if (!mobile) {
    throw new Error(
      "Please enter a valid mobile number (e.g., 9876543210 or +919876543210)."
    );
  }

  const gateway = getMessageOtpGatewayStatus();
  if (!gateway.configured) {
    throw new Error(
      "Phone message gateway is not configured yet. Add FAST2SMS_API_KEY (India SMS), TWILIO_ACCOUNT_SID + TWILIO_AUTH_TOKEN + TWILIO_VERIFY_SERVICE_SID (or TWILIO_FROM_NUMBER), or WHATSAPP_ACCESS_TOKEN + WHATSAPP_PHONE_NUMBER_ID in Vercel Environment Variables and redeploy."
    );
  }

  const { code, expiresAt } = await issueOtpChallenge({
    channel: "MOBILE",
    target: mobile,
    mobileNumber: mobile,
    userId: params.userId,
  });

  const sent = await sendMobileMessageOtp({ mobileNumber: mobile, code });
  if (!sent.delivered || sent.channel === "none") {
    throw new Error("Could not deliver verification message to your mobile number.");
  }

  const viaLabel = sent.channel === "whatsapp" ? "WhatsApp message" : "SMS message";

  return {
    mobileNumber: mobile,
    channel: sent.channel,
    provider: sent.provider,
    expiresAt,
    message: `6-digit verification code sent via ${viaLabel} to ${maskMobileNumber(mobile)}.`,
  };
}

/**
 * Verifies a 6-digit phone OTP received via SMS or WhatsApp message and marks
 * the user's mobile number as verified in `userContactProfile`.
 */
export async function verifyMobileVerificationOtp(params: {
  userId: number;
  mobileNumber: string;
  code: string;
}): Promise<UserContactProfile> {
  const mobile = normalizeMobileNumber(params.mobileNumber);
  if (!mobile) {
    throw new Error("Invalid mobile number.");
  }

  const cleanCode = params.code.trim();
  if (!/^\d{4,8}$/.test(cleanCode)) {
    throw new Error("Please enter the 6-digit verification code from your message.");
  }

  // First check our local salted-hash OTP challenge; if Twilio Verify generated its own code,
  // also allow Twilio Verify approval when provider is twilio_verify.
  const check = await consumeOtpChallenge({
    channel: "MOBILE",
    target: mobile,
    code: cleanCode,
  });

  if (!check.ok) {
    const twilioApproved = await verifyViaTwilioVerifyIfApplicable({
      mobileNumber: mobile,
      code: cleanCode,
    }).catch(() => false);
    if (!twilioApproved) {
      throw new Error(check.error);
    }
  }

  await ensureVerificationTables();

  await pool.query(
    `
    INSERT INTO "userContactProfile"
      ("userId", "mobileNumber", "mobileVerifiedAt", "updatedAt")
    VALUES ($1, $2, NOW(), NOW())
    ON CONFLICT ("userId")
    DO UPDATE SET
      "mobileNumber" = EXCLUDED."mobileNumber",
      "mobileVerifiedAt" = NOW(),
      "updatedAt" = NOW()
    `,
    [params.userId, mobile]
  );

  return getUserContactProfile(params.userId);
}

export async function verifyAccountContactOtp(params: {
  userId: number;
  officialEmail: string;
  mobileNumber: string;
  code: string;
  senderDisplayName?: string;
  authorizeAutoSend?: boolean;
}): Promise<UserContactProfile> {
  const officialEmail = params.officialEmail.trim().toLowerCase();
  const mobile = normalizeMobileNumber(params.mobileNumber);

  if (!isValidEmailAddress(officialEmail)) {
    throw new Error("Invalid official email address.");
  }
  if (!mobile) {
    throw new Error("Invalid mobile number.");
  }

  const check = await consumeOtpChallenge({
    channel: "EMAIL",
    target: officialEmail,
    code: params.code,
  });

  if (!check.ok) {
    throw new Error(check.error);
  }

  if (check.mobileNumber && check.mobileNumber !== mobile) {
    throw new Error(
      "Mobile number changed after requesting the code. Please request a fresh code."
    );
  }

  await pool.query(
    `
    INSERT INTO "userContactProfile"
      ("userId", "officialEmail", "emailVerifiedAt", "mobileNumber", "mobileVerifiedAt", "senderDisplayName", "autoSendConsentAt", "updatedAt")
    VALUES ($1, $2, NOW(), $3, NOW(), $4, CASE WHEN $5::boolean THEN NOW() ELSE NULL END, NOW())
    ON CONFLICT ("userId")
    DO UPDATE SET
      "officialEmail" = EXCLUDED."officialEmail",
      "emailVerifiedAt" = NOW(),
      "mobileNumber" = EXCLUDED."mobileNumber",
      "mobileVerifiedAt" = NOW(),
      "senderDisplayName" = COALESCE(NULLIF(EXCLUDED."senderDisplayName", ''), "userContactProfile"."senderDisplayName"),
      "autoSendConsentAt" = CASE WHEN $5::boolean THEN NOW() ELSE "userContactProfile"."autoSendConsentAt" END,
      "updatedAt" = NOW()
    `,
    [
      params.userId,
      officialEmail,
      mobile,
      params.senderDisplayName?.trim().slice(0, 120) || null,
      Boolean(params.authorizeAutoSend),
    ]
  );

  // Align business email accounts with the newly verified official sender email
  await pool.query(
    `
    UPDATE "emailAccount" ea
    SET "email" = $1, "updatedAt" = NOW()
    FROM "business" b
    WHERE ea."businessId" = b."id"
      AND b."userId" = $2
    `,
    [officialEmail, params.userId]
  );

  return getUserContactProfile(params.userId);
}

export async function getUserContactProfile(
  userId: number
): Promise<UserContactProfile> {
  await ensureVerificationTables();

  const res = await pool.query<{
    userId: number;
    officialEmail: string | null;
    emailVerifiedAt: string | null;
    mobileNumber: string | null;
    mobileVerifiedAt: string | null;
    senderDisplayName: string | null;
    autoSendConsentAt: string | null;
  }>(
    `
    SELECT
      "userId",
      "officialEmail",
      "emailVerifiedAt",
      "mobileNumber",
      "mobileVerifiedAt",
      "senderDisplayName",
      "autoSendConsentAt"
    FROM "userContactProfile"
    WHERE "userId" = $1
    LIMIT 1
    `,
    [userId]
  );

  const row = res.rows[0];
  if (!row) {
    return {
      userId,
      officialEmail: null,
      emailVerified: false,
      emailVerifiedAt: null,
      mobileNumber: null,
      mobileVerified: false,
      mobileVerifiedAt: null,
      senderDisplayName: null,
      autoSendConsentAt: null,
      fullyVerified: false,
    };
  }

  const emailVerified = Boolean(row.officialEmail && row.emailVerifiedAt);
  const mobileVerified = Boolean(row.mobileNumber && row.mobileVerifiedAt);

  return {
    userId: row.userId,
    officialEmail: row.officialEmail,
    emailVerified,
    emailVerifiedAt: row.emailVerifiedAt,
    mobileNumber: row.mobileNumber,
    mobileVerified,
    mobileVerifiedAt: row.mobileVerifiedAt,
    senderDisplayName: row.senderDisplayName,
    autoSendConsentAt: row.autoSendConsentAt,
    fullyVerified: emailVerified && mobileVerified,
  };
}
