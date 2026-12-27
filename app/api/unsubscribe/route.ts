import { NextResponse } from "next/server";
import {
  suppressEmailAddress,
  verifyUnsubscribeToken,
} from "@/src/lib/outreach/suppression";

async function processUnsubscribe(request: Request) {
  const { searchParams } = new URL(request.url);
  const businessId = Number(searchParams.get("b"));
  const email = (searchParams.get("e") || "").trim().toLowerCase();
  const token = (searchParams.get("t") || "").trim();

  if (!verifyUnsubscribeToken({ businessId, email, token })) {
    return NextResponse.json(
      { error: "Invalid or expired unsubscribe link." },
      { status: 400 }
    );
  }

  await suppressEmailAddress({
    businessId,
    email,
    reason: "RECIPIENT_UNSUBSCRIBED",
  });

  return NextResponse.json({
    unsubscribed: true,
    email,
  });
}

export async function GET(request: Request) {
  try {
    return await processUnsubscribe(request);
  } catch (error) {
    console.error("Unsubscribe GET error:", error);
    return NextResponse.json(
      { error: "Could not process unsubscribe request." },
      { status: 500 }
    );
  }
}

/**
 * RFC 8058 One-Click List-Unsubscribe-Post support for Gmail / Outlook / Yahoo.
 */
export async function POST(request: Request) {
  try {
    return await processUnsubscribe(request);
  } catch (error) {
    console.error("Unsubscribe POST error:", error);
    return NextResponse.json(
      { error: "Could not process unsubscribe request." },
      { status: 500 }
    );
  }
}
