import { NextResponse } from "next/server";
import { requestLoginOtp } from "@/src/lib/auth/verify-contact";
import {
  checkPersistentRateLimit,
  extractClientIp,
} from "@/src/lib/security/rate-limit";

export async function POST(request: Request) {
  try {
    const ip = extractClientIp(request);
    const rate = await checkPersistentRateLimit({
      namespace: "otp_request_ip",
      key: ip,
      maxRequests: 12,
      windowSeconds: 900,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many verification code requests. Please wait a few minutes." },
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

    const email = typeof body.email === "string" ? body.email : "";
    const mobile = typeof body.mobile === "string" ? body.mobile : "";
    const name = typeof body.name === "string" ? body.name : undefined;

    const result = await requestLoginOtp({ email, mobile, name });

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not send verification code";
    const status = message.includes("Too many")
      ? 429
      : message.includes("valid")
        ? 400
        : message.includes("configured")
          ? 503
          : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
