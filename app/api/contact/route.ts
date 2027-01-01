import { NextResponse } from "next/server";
import { pool } from "@/src/lib/db/pool";
import { sendViaResendWithFallback } from "@/src/lib/outreach/resend-from";
import { isEmailDeliveryConfigured } from "@/src/lib/outreach/send-email";
import {
  getConfiguredSupportInbox,
  isHoneypotTriggered,
} from "@/src/lib/security/beta-helpers";
import { isValidEmailAddress } from "@/src/lib/security/validation";

let supportTableReady = false;

async function ensureSupportInquiryTable(): Promise<void> {
  if (supportTableReady) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS "supportInquiry" (
      "id" SERIAL PRIMARY KEY,
      "name" TEXT NOT NULL,
      "email" TEXT NOT NULL,
      "company" TEXT,
      "topic" TEXT NOT NULL DEFAULT 'general',
      "message" TEXT NOT NULL,
      "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  supportTableReady = true;
}

const ipRateWindow = new Map<string, { count: number; resetAt: number }>();

function checkContactRateLimit(key: string, maxPerHour = 8): boolean {
  const now = Date.now();
  const entry = ipRateWindow.get(key);
  if (!entry || now > entry.resetAt) {
    ipRateWindow.set(key, { count: 1, resetAt: now + 3_600_000 });
    return true;
  }
  if (entry.count >= maxPerHour) return false;
  entry.count += 1;
  return true;
}

export async function POST(request: Request) {
  try {
    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      "anonymous";
    if (!checkContactRateLimit(ip)) {
      return NextResponse.json(
        { error: "Too many submissions. Please try again later." },
        { status: 429 }
      );
    }

    let body: Record<string, unknown>;
    try {
      const parsed = await request.json();
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return NextResponse.json({ error: "Invalid request" }, { status: 400 });
      }
      body = parsed as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
    }

    // Silent honeypot rejection for automated spam bots
    if (isHoneypotTriggered(body)) {
      return NextResponse.json(
        {
          received: true,
          emailDelivered: false,
          message: "Thanks for reaching out.",
        },
        { status: 200 }
      );
    }

    const name = typeof body.name === "string" ? body.name.trim() : "";
    const email =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const company = typeof body.company === "string" ? body.company.trim() : "";
    const topic = typeof body.topic === "string" ? body.topic.trim() : "general";
    const message = typeof body.message === "string" ? body.message.trim() : "";

    if (!name || name.length > 120) {
      return NextResponse.json(
        { error: "Please enter your name (up to 120 characters)." },
        { status: 400 }
      );
    }
    if (!isValidEmailAddress(email)) {
      return NextResponse.json(
        { error: "Please enter a valid business email address." },
        { status: 400 }
      );
    }
    if (!message || message.length < 10 || message.length > 3000) {
      return NextResponse.json(
        { error: "Please enter a message between 10 and 3,000 characters." },
        { status: 400 }
      );
    }

    await ensureSupportInquiryTable();
    const inserted = await pool.query<{ id: number }>(
      `
      INSERT INTO "supportInquiry" ("name", "email", "company", "topic", "message")
      VALUES ($1, $2, $3, $4, $5)
      RETURNING "id"
      `,
      [
        name,
        email,
        company ? company.slice(0, 160) : null,
        topic.slice(0, 60),
        message,
      ]
    );

    const inquiryId = inserted.rows[0]?.id;

    // Notify configured support inbox only when SUPPORT_EMAIL (or CONTACT_NOTIFICATION_EMAIL) is explicitly configured
    const supportInbox = getConfiguredSupportInbox();
    let emailDelivered = false;
    if (supportInbox && isEmailDeliveryConfigured()) {
      try {
        await sendViaResendWithFallback({
          to: supportInbox,
          replyTo: email,
          displayName: "BuildLead AI Support",
          subject: `[BuildLead AI Contact #${inquiryId}] ${topic} — ${name}`,
          text: [
            `New BuildLead AI inquiry (#${inquiryId})`,
            `Name: ${name}`,
            `Email: ${email}`,
            company ? `Company: ${company}` : null,
            `Topic: ${topic}`,
            "",
            message,
          ]
            .filter(Boolean)
            .join("\n"),
        });
        emailDelivered = true;
      } catch {
        // Inquiry is safely persisted in PostgreSQL
      }
    }

    return NextResponse.json(
      {
        received: true,
        inquiryId,
        emailDelivered,
        message:
          "Thanks for reaching out. Your request has been recorded and our team will reply to your email.",
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Contact form submission error:", error);
    return NextResponse.json(
      { error: "Could not submit your request right now. Please try again." },
      { status: 500 }
    );
  }
}
