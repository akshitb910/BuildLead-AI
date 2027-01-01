import { NextResponse } from "next/server";
import { getConfiguredAiProvider } from "@/src/lib/ai/provider";
import { isRazorpayConfigured } from "@/src/lib/billing/razorpay";
import { isStripeConfigured } from "@/src/lib/billing/stripe";
import { pool } from "@/src/lib/db/pool";
import { isFirecrawlConfigured } from "@/src/lib/firecrawl/client";
import { getMessageOtpGatewayStatus } from "@/src/lib/auth/verify-contact";
import { isCronSecretConfigured } from "@/src/lib/autopilot/diagnostics";
import { isEmailDeliveryConfigured } from "@/src/lib/outreach/send-email";
import { getWhatsAppProviderStatus } from "@/src/lib/outreach/whatsapp";

export async function GET() {
  const startedAt = Date.now();
  let dbStatus: "ok" | "error" = "error";
  let hasCustomerSegmentsColumn = false;
  let hasV3Tables = false;

  try {
    await pool.query("SELECT 1");
    dbStatus = "ok";

    const colCheck = await pool.query<{ exists: boolean }>(
      `
      SELECT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'product'
          AND column_name = 'customerSegments'
      ) AS exists
      `
    );
    hasCustomerSegmentsColumn = Boolean(colCheck.rows[0]?.exists);

    const v3Check = await pool.query<{ count: string }>(
      `
      SELECT COUNT(*)::text AS count
      FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_name IN ('subscription', 'discoverySchedule')
      `
    );
    hasV3Tables = Number(v3Check.rows[0]?.count ?? 0) === 2;
  } catch {
    dbStatus = "error";
  }

  return NextResponse.json(
    {
      status: dbStatus === "ok" ? "healthy" : "degraded",
      latencyMs: Date.now() - startedAt,
      database: {
        connected: dbStatus === "ok",
        schemaMigrated: hasCustomerSegmentsColumn,
        v3TablesReady: hasV3Tables,
      },
      integrations: {
        firecrawl: isFirecrawlConfigured(),
        aiProvider: getConfiguredAiProvider(),
        emailDelivery: isEmailDeliveryConfigured(),
        cronConfigured: isCronSecretConfigured(),
        smsMessageOtp: getMessageOtpGatewayStatus().provider,
        whatsappOutreach: getWhatsAppProviderStatus().provider,
        razorpayBilling: isRazorpayConfigured(),
        stripeBilling: isStripeConfigured(),
      },
    },
    { status: dbStatus === "ok" ? 200 : 503 }
  );
}
