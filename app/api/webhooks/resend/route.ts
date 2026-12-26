import { NextResponse } from "next/server";
import { createNotification } from "@/src/lib/audit/log";
import { pool } from "@/src/lib/db/pool";

/**
 * Inbound email / delivery webhook for Resend.
 * Automatically captures inbound replies (stopping the 30-day follow-up sequence)
 * and records delivery/open/bounce events in EmailEvent.
 */
export async function POST(request: Request) {
  try {
    const secret = process.env.RESEND_WEBHOOK_SECRET?.trim();
    if (secret) {
      const provided =
        request.headers.get("x-webhook-secret") ||
        request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
        "";
      if (provided !== secret) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
    }

    const payload = (await request.json().catch(() => null)) as {
      type?: string;
      data?: {
        email_id?: string;
        from?: string;
        subject?: string;
        text?: string;
        html?: string;
        to?: string[];
      };
    } | null;

    if (!payload?.type || !payload.data) {
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
    }

    const eventType = payload.type.toLowerCase();

    // Handle delivery / open / click / bounce events tied to Resend messageId
    if (payload.data.email_id) {
      const matchEmail = await pool.query<{ id: number }>(
        `SELECT "id" FROM "email" WHERE "messageId" = $1 LIMIT 1`,
        [payload.data.email_id]
      );
      if (matchEmail.rows[0]) {
        await pool.query(
          `INSERT INTO "emailEvent" ("emailId", "eventType", "metadata") VALUES ($1, $2, $3::jsonb)`,
          [
            matchEmail.rows[0].id,
            eventType.toUpperCase(),
            JSON.stringify(payload.data),
          ]
        );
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
              payload.data.subject || `Re: ${match.subject}`,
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
