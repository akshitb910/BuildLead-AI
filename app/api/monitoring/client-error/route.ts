import { NextResponse } from "next/server";
import { recordRuntimeError } from "@/src/lib/monitoring/report-error";
import {
  checkPersistentRateLimit,
  extractClientIp,
} from "@/src/lib/security/rate-limit";

export async function POST(request: Request) {
  try {
    const ip = extractClientIp(request);
    const rl = await checkPersistentRateLimit({
      namespace: "client_error",
      key: ip,
      maxRequests: 20,
      windowSeconds: 3600,
    });
    if (!rl.allowed) {
      return NextResponse.json({ recorded: false }, { status: 429 });
    }

    const body = (await request.json().catch(() => null)) as {
      message?: unknown;
      digest?: unknown;
      route?: unknown;
    } | null;

    if (!body || typeof body.message !== "string") {
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
    }

    await recordRuntimeError({
      source: "CLIENT_BOUNDARY",
      route: typeof body.route === "string" ? body.route : null,
      message: body.message,
      digest: typeof body.digest === "string" ? body.digest : null,
    });

    return NextResponse.json({ recorded: true });
  } catch {
    return NextResponse.json({ recorded: false }, { status: 500 });
  }
}
