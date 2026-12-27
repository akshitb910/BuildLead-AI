import { NextResponse } from "next/server";
import { createNotification } from "@/src/lib/audit/log";
import { pool } from "@/src/lib/db/pool";
import { suppressEmailAddress } from "@/src/lib/outreach/suppression";
import { verifyResendWebhookRequest } from "@/src/lib/security/validation";

/**
 * Inbound email & delivery event webhook for Resend.
 * - Fails closed when RESEND_WEBHOOK_SECRET is not configured.
 * - Verifies Svix HMAC-SHA256 signatures (or constant-time shared secret).
 * - Captures inbound replies (auto-stopping the 30-day follow-up sequence).
 * - Captures hard bounces & spam complaints (auto-suppressing future sends permanently).
 */
export async function POST(request: Request) {
  try {
    const secret = process.env.RESEND_WEBHOOK_SECRET?.trim();
    if (!secret) {
      return NextResponse.json(
        { error: "RESEND_WEBHOOK_SECRET is not configured" },
        { status: 503 }
      );
    }

    const rawBody = await request.text();
    const headerSecret =
      request.headers.get("x-webhook-secret") ||
      request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
      null;

    const valid = verifyResendWebhookRequest({
      rawBody,
      secret,
      svixId: request.headers.get("svix-id"),
      svixTimestamp: request.headers.get("svix-timestamp"),
      svixSignature: request.headers.get("svix-signature"),
      headerSecret,
    });

    if (!valid) {
      return NextResponse.json(
        { error: "Invalid webhook signature" },
        { status: 401 }
      );
    }

    let payload: {
      type?: string;
      data?: {
        email_id?: string;
        from?: string;
        subject?: string;
        text?: string;
        html?: string;
        to?: string[];
      };
    } | null = null;

    try {
      payload = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
    }

    if (!payload?.type || !payload.data) {
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
    }

    const eventType = payload.type.toLowerCase();

    // Handle delivery / open / click / bounce / complaint events tied to Resend messageId
    if (payload.data.email_id) {
      const matchEmail = await pool.query<{
        id: number;
        opportunityId: number | null;
        businessId: number;
        toEmail: string;
        userId: number;
      }>(
        `
        SELECT e."id", e."opportunityId", ea."businessId", e."toEmail", b."userId"
        FROM "email" e
        INNER JOIN "emailAccount" ea ON ea."id" = e."emailAccountId"
        INNER JOIN "business" b ON b."id" = ea."businessId"
        WHERE e."messageId" = $1
        LIMIT 1
        `,
        [payload.data.email_id]
      );

      const matched = matchEmail.rows[0];
      if (matched) {
        await pool.query(
          `INSERT INTO "emailEvent" ("emailId", "eventType", "metadata") VALUES ($1, $2, $3::jsonb)`,
          [
            matched.id,
            eventType.toUpperCase(),
            JSON.stringify(payload.data),
          ]
        );

        // Hard bounce or spam complaint: permanently suppress address + halt follow-up sequence
        if (eventType.includes("bounced") || eventType.includes("complained")) {
          const suppressionReason = eventType.includes("complained")
            ? "SPAM_COMPLAINT"
            : "HARD_BOUNCE";

          await suppressEmailAddress({
            businessId: matched.businessId,
            email: matched.toEmail,
            reason: suppressionReason,
          });

          if (matched.opportunityId) {
            await pool.query(
              `UPDATE "opportunity" SET "status" = 'REJECTED' WHERE "id" = $1 AND "status" NOT IN ('WON', 'REPLIED')`,
              [matched.opportunityId]
            );
          }
          await createNotification({
            userId: matched.userId,
            type: "EMAIL_BOUNCE",
            title: `Delivery suppressed: ${matched.toEmail}`,
            message: `Event ${eventType.toUpperCase()} recorded. ${matched.toEmail} has been added to your permanent suppression list and follow-ups were stopped.`,
          });
        }
      }
    }

    // Handle inbound reply event: match sender email against our outbound toEmail
    if (eventType.includes("received") || eventType.includes("reply")) {
      const senderRaw = (payload.data.from || "").trim();
      const senderMatch = senderRaw.match(
        /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/
      );
      const fromEmail = senderMatch?.[0]?.toLowerCase() ?? "";

      if (fromEmail) {
        const outboundRes = await pool.query<{
          id: number;
          opportunityId: number | null;
          businessId: number;
          userId: number;
          subject: string;
        }>(
          `
          SELECT e."id", e."opportunityId", ea."businessId", b."userId", e."subject"
          FROM "email" e
          INNER JOIN "emailAccount" ea ON ea."id" = e."emailAccountId"
          INNER JOIN "business" b ON b."id" = ea."businessId"
          WHERE lower(e."toEmail") = $1
          ORDER BY COALESCE(e."sentAt", e."createdAt") DESC
          LIMIT 1
          `,
          [fromEmail]
        );

        const match = outboundRes.rows[0];
        if (match) {
          await pool.query(
            `
            INSERT INTO "emailReply"
              ("emailId", "fromEmail", "subject", "body", "classification", "confidence")
            VALUES ($1, $2, $3, $4, 'REPLIED', 95)
            `,
            [
              match.id,
              fromEmail,
              (payload.data.subject || `Re: ${match.subject}`).slice(0, 300),
              (payload.data.text || payload.data.html || "Reply received").slice(
                0,
                5000
              ),
            ]
          );

          if (match.opportunityId) {
            await pool.query(
              `UPDATE "opportunity" SET "status" = 'REPLIED' WHERE "id" = $1`,
              [match.opportunityId]
            );
          }

          await createNotification({
            userId: match.userId,
            type: "EMAIL_REPLY",
            title: `Client replied: ${fromEmail}`,
            message: `Auto-stopped 30-day follow-up sequence for "${match.subject}".`,
          });
        }
      }
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("Resend webhook error:", error);
    return NextResponse.json(
      { error: "Webhook processing failed" },
      { status: 500 }
    );
  }
}
