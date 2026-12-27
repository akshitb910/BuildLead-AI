import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { createNotification, recordAuditLog } from "@/src/lib/audit/log";
import { pool } from "@/src/lib/db/pool";
import {
  ensureWhatsAppTables,
  isWhatsAppOptOutText,
  normalizeWhatsAppNumber,
  suppressWhatsAppNumber,
} from "@/src/lib/outreach/whatsapp";

/**
 * Meta WhatsApp Business Cloud API Webhook Verification (GET).
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");
  const expectedToken = process.env.WHATSAPP_VERIFY_TOKEN?.trim();

  if (
    mode === "subscribe" &&
    expectedToken &&
    token &&
    token === expectedToken &&
    challenge
  ) {
    return new Response(challenge, {
      status: 200,
      headers: { "Content-Type": "text/plain" },
    });
  }

  return NextResponse.json({ error: "Verification failed" }, { status: 403 });
}

function verifyMetaHubSignature(
  rawBody: string,
  header: string | null,
  appSecret: string
): boolean {
  if (!appSecret || !header || !header.startsWith("sha256=")) return false;
  const expected = crypto
    .createHmac("sha256", appSecret)
    .update(rawBody, "utf8")
    .digest("hex");
  const provided = header.slice("sha256=".length);
  if (provided.length !== expected.length || !/^[0-9a-f]+$/i.test(provided)) {
    return false;
  }
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(provided, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function verifyTwilioSignature(params: {
  url: string;
  form: URLSearchParams;
  signatureHeader: string | null;
  authToken: string;
}): boolean {
  if (!params.authToken || !params.signatureHeader) return false;
  const entries = Array.from(params.form.entries()).sort(([a], [b]) =>
    a.localeCompare(b)
  );
  const data = entries.reduce((acc, [k, v]) => acc + k + v, params.url);
  const expected = crypto
    .createHmac("sha1", params.authToken)
    .update(data, "utf8")
    .digest("base64");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(params.signatureHeader.trim(), "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

async function handleInboundWhatsAppMessage(params: {
  fromPhone: string;
  bodyText: string;
}) {
  await ensureWhatsAppTables();
  const digits = normalizeWhatsAppNumber(params.fromPhone);
  if (!digits) return;

  // Match the most recent outbound WhatsApp message sent to this number
  const lastMsgRes = await pool.query<{
    id: number;
    businessId: number;
    opportunityId: number | null;
    userId: number;
    businessName: string;
  }>(
    `
    SELECT
      w."id",
      w."businessId",
      w."opportunityId",
      b."userId",
      b."name" AS "businessName"
    FROM "whatsappMessage" w
    INNER JOIN "business" b ON b."id" = w."businessId"
    WHERE w."toPhone" = $1
    ORDER BY COALESCE(w."sentAt", w."createdAt") DESC
    LIMIT 1
    `,
    [digits]
  );

  const lastMsg = lastMsgRes.rows[0];
  const optedOut = isWhatsAppOptOutText(params.bodyText);

  if (optedOut) {
    await suppressWhatsAppNumber({
      phone: digits,
      reason: "RECIPIENT_STOP_REPLY",
      businessId: lastMsg?.businessId ?? null,
      sourceMessage: params.bodyText,
    });

    if (lastMsg) {
      await pool.query(
        `
        UPDATE "whatsappMessage"
        SET "status" = 'OPTED_OUT', "replyText" = $2, "repliedAt" = NOW(), "updatedAt" = NOW()
        WHERE "id" = $1
        `,
        [lastMsg.id, params.bodyText.slice(0, 1000)]
      );
      if (lastMsg.opportunityId) {
        await pool.query(
          `UPDATE "opportunity" SET "status" = 'IGNORED' WHERE "id" = $1 AND "businessId" = $2`,
          [lastMsg.opportunityId, lastMsg.businessId]
        );
      }
      await recordAuditLog({
        userId: lastMsg.userId,
        businessId: lastMsg.businessId,
        action: "WHATSAPP_RECIPIENT_OPTED_OUT",
        entityType: "Opportunity",
        entityId: lastMsg.opportunityId,
        metadata: { phone: digits, text: params.bodyText.slice(0, 200) },
      });
    }
    return;
  }

  if (lastMsg) {
    await pool.query(
      `
      UPDATE "whatsappMessage"
      SET "status" = 'REPLIED', "replyText" = $2, "repliedAt" = NOW(), "updatedAt" = NOW()
      WHERE "id" = $1
      `,
      [lastMsg.id, params.bodyText.slice(0, 2000)]
    );

    if (lastMsg.opportunityId) {
      await pool.query(
        `
        UPDATE "opportunity"
        SET "status" = 'REPLIED'
        WHERE "id" = $1 AND "businessId" = $2 AND "status" NOT IN ('WON')
        `,
        [lastMsg.opportunityId, lastMsg.businessId]
      );
    }

    await recordAuditLog({
      userId: lastMsg.userId,
      businessId: lastMsg.businessId,
      action: "WHATSAPP_REPLY_RECEIVED",
      entityType: "Opportunity",
      entityId: lastMsg.opportunityId,
      metadata: { phone: digits, preview: params.bodyText.slice(0, 200) },
    });

    await createNotification({
      userId: lastMsg.userId,
      type: "WHATSAPP_REPLY",
      title: `New WhatsApp reply for ${lastMsg.businessName}`,
      message: `+${digits} replied: "${params.bodyText.slice(0, 180)}" — automated follow-ups for this lead have been paused automatically.`,
    });
  }
}

/**
 * Inbound WhatsApp Webhook (supports both Meta WhatsApp Cloud API JSON
 * and Twilio WhatsApp form-urlencoded payloads) for automatic STOP opt-out
 * handling and reply detection.
 */
export async function POST(request: Request) {
  try {
    const contentType = request.headers.get("content-type") || "";
    const rawBody = await request.text();

    // Twilio WhatsApp form-urlencoded webhook
    if (contentType.includes("application/x-www-form-urlencoded")) {
      const twilioAuthToken = process.env.TWILIO_AUTH_TOKEN?.trim();
      if (!twilioAuthToken) {
        return NextResponse.json(
          { error: "TWILIO_AUTH_TOKEN is not configured" },
          { status: 503 }
        );
      }
      const form = new URLSearchParams(rawBody);
      if (
        !verifyTwilioSignature({
          url: request.url,
          form,
          signatureHeader: request.headers.get("x-twilio-signature"),
          authToken: twilioAuthToken,
        })
      ) {
        return NextResponse.json(
          { error: "Invalid Twilio signature" },
          { status: 401 }
        );
      }
      const fromRaw = (form.get("From") || "").replace(/^whatsapp:/i, "");
      const bodyText = form.get("Body") || "";
      if (fromRaw && bodyText) {
        await handleInboundWhatsAppMessage({ fromPhone: fromRaw, bodyText });
      }
      return new Response("<Response/>", {
        status: 200,
        headers: { "Content-Type": "text/xml" },
      });
    }

    // Meta WhatsApp Cloud API JSON webhook
    const appSecret = process.env.WHATSAPP_APP_SECRET?.trim();
    if (!appSecret) {
      return NextResponse.json(
        { error: "WHATSAPP_APP_SECRET is not configured" },
        { status: 503 }
      );
    }
    if (
      !verifyMetaHubSignature(
        rawBody,
        request.headers.get("x-hub-signature-256"),
        appSecret
      )
    ) {
      return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
    }

    const payload = JSON.parse(rawBody || "{}") as {
      entry?: Array<{
        changes?: Array<{
          value?: {
            messages?: Array<{
              from?: string;
              text?: { body?: string };
            }>;
            statuses?: Array<{
              id?: string;
              status?: string;
            }>;
          };
        }>;
      }>;
    };

    for (const entry of payload.entry ?? []) {
      for (const change of entry.changes ?? []) {
        const value = change.value;
        if (!value) continue;

        for (const msg of value.messages ?? []) {
          if (msg.from && msg.text?.body) {
            await handleInboundWhatsAppMessage({
              fromPhone: msg.from,
              bodyText: msg.text.body,
            });
          }
        }

        for (const st of value.statuses ?? []) {
          if (st.id && (st.status === "delivered" || st.status === "read")) {
            await ensureWhatsAppTables();
            await pool.query(
              `
              UPDATE "whatsappMessage"
              SET "status" = 'DELIVERED', "updatedAt" = NOW()
              WHERE "providerMessageId" = $1 AND "status" = 'SENT'
              `,
              [st.id]
            );
          }
        }
      }
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("WhatsApp webhook processing error:", error);
    return NextResponse.json(
      { error: "Webhook processing failed" },
      { status: 500 }
    );
  }
}
