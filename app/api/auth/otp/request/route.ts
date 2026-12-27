import { NextResponse } from "next/server";
import { requestLoginOtp } from "@/src/lib/auth/verify-contact";

export async function POST(request: Request) {
  try {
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
