import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/src/lib/auth/require-business";
import {
  getMessageOtpGatewayStatus,
  getUserContactProfile,
  isSmsGatewayConfigured,
  sendAccountContactOtp,
  sendMobileVerificationOtp,
  verifyAccountContactOtp,
  verifyMobileVerificationOtp,
} from "@/src/lib/auth/verify-contact";
import {
  parseBusinessBlueprint,
  serializeBusinessBlueprint,
} from "@/src/lib/business/blueprint";
import { pool } from "@/src/lib/db/pool";
import {
  getSenderDomainStatus,
  registerSenderDomainInResend,
} from "@/src/lib/outreach/send-email";

export async function GET() {
  try {
    const authResult = await requireAuthenticatedUser();
    if (!authResult.ok) {
      return NextResponse.json(
        { error: authResult.error },
        { status: authResult.status }
      );
    }

    const profile = await getUserContactProfile(authResult.user.id);
    const domainStatus = await getSenderDomainStatus(
      profile.officialEmail || authResult.user.email
    );

    return NextResponse.json({
      accountEmail: authResult.user.email,
      accountName: authResult.user.name,
      profile,
      domainStatus,
      smsGatewayConfigured: isSmsGatewayConfigured(),
      messageOtpGateway: getMessageOtpGatewayStatus(),
    });
  } catch (error) {
    console.error("Failed to fetch sender verification status:", error);
    return NextResponse.json(
      { error: "Failed to load verification status" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const authResult = await requireAuthenticatedUser();
    if (!authResult.ok) {
      return NextResponse.json(
        { error: authResult.error },
        { status: authResult.status }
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

    const action = typeof body.action === "string" ? body.action : "";

    if (action === "send_otp") {
      const officialEmail =
        typeof body.officialEmail === "string" ? body.officialEmail : "";
      const mobileNumber =
        typeof body.mobileNumber === "string" ? body.mobileNumber : "";
      const senderDisplayName =
        typeof body.senderDisplayName === "string"
          ? body.senderDisplayName
          : authResult.user.name ?? undefined;

      const sent = await sendAccountContactOtp({
        userId: authResult.user.id,
        accountEmail: authResult.user.email,
        officialEmail,
        mobileNumber,
        senderDisplayName,
      });

      return NextResponse.json(sent, { status: 200 });
    }

    if (action === "send_mobile_otp") {
      const mobileNumber =
        typeof body.mobileNumber === "string" ? body.mobileNumber : "";
      const sent = await sendMobileVerificationOtp({
        userId: authResult.user.id,
        mobileNumber,
      });
      return NextResponse.json(sent, { status: 200 });
    }

    if (action === "verify_mobile_otp") {
      const mobileNumber =
        typeof body.mobileNumber === "string" ? body.mobileNumber : "";
      const code = typeof body.code === "string" ? body.code : "";
      const profile = await verifyMobileVerificationOtp({
        userId: authResult.user.id,
        mobileNumber,
        code,
      });
      const domainStatus = await getSenderDomainStatus(
        profile.officialEmail || authResult.user.email
      );
      return NextResponse.json({
        verified: true,
        mobileVerified: true,
        profile,
        domainStatus,
      });
    }

    if (action === "verify_otp") {
      const officialEmail =
        typeof body.officialEmail === "string" ? body.officialEmail : "";
      const mobileNumber =
        typeof body.mobileNumber === "string" ? body.mobileNumber : "";
      const code = typeof body.code === "string" ? body.code : "";
      const senderDisplayName =
        typeof body.senderDisplayName === "string"
          ? body.senderDisplayName
          : undefined;
      const authorizeAutoSend = body.authorizeAutoSend === true;

      const profile = await verifyAccountContactOtp({
        userId: authResult.user.id,
        officialEmail,
        mobileNumber,
        code,
        senderDisplayName,
        authorizeAutoSend,
      });

      // If user also opted into automatic sending during verification, activate
      // FULL_AUTOPILOT + autoSendAuthorized across their businesses so emails send live!
      if (authorizeAutoSend) {
        const bizRes = await pool.query<{
          id: number;
          description: string | null;
        }>(
          `SELECT "id", "description" FROM "business" WHERE "userId" = $1`,
          [authResult.user.id]
        );
        for (const biz of bizRes.rows) {
          const bp = parseBusinessBlueprint(biz.description);
          const updated = serializeBusinessBlueprint({
            ...bp,
            autopilotEnabled: true,
            autopilotMode: "FULL_AUTOPILOT",
            autoSendAuthorized: true,
            ...(senderDisplayName?.trim()
              ? { senderName: senderDisplayName.trim() }
              : {}),
          });
          await pool.query(
            `UPDATE "business" SET "description" = $1 WHERE "id" = $2 AND "userId" = $3`,
            [updated, biz.id, authResult.user.id]
          );
        }
      }

      const domainStatus = await getSenderDomainStatus(profile.officialEmail);

      return NextResponse.json({
        verified: true,
        profile,
        domainStatus,
      });
    }

    if (action === "register_domain") {
      const profile = await getUserContactProfile(authResult.user.id);
      const emailForDomain = profile.officialEmail || authResult.user.email;
      const domain =
        typeof body.domain === "string" && body.domain.trim()
          ? body.domain.trim()
          : emailForDomain.split("@")[1] || "";

      const registration = await registerSenderDomainInResend(domain);
      const domainStatus = await getSenderDomainStatus(emailForDomain);

      return NextResponse.json({
        registration,
        domainStatus,
      });
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Verification action failed";
    const status = message.includes("Too many")
      ? 429
      : message.includes("Invalid") ||
          message.includes("valid") ||
          message.includes("Incorrect") ||
          message.includes("expired") ||
          message.includes("custom company domain")
        ? 400
        : message.includes("configured")
          ? 503
          : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
