import { NextResponse } from "next/server";
import { getConfiguredAiProvider } from "@/src/lib/ai/provider";
import { pool } from "@/src/lib/db/pool";
import { isFirecrawlConfigured } from "@/src/lib/firecrawl/client";
import { isEmailDeliveryConfigured } from "@/src/lib/outreach/send-email";

export async function GET() {
  const startedAt = Date.now();
  let dbStatus: "ok" | "error" = "error";
  let hasCustomerSegmentsColumn = false;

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
      },
      integrations: {
        firecrawl: isFirecrawlConfigured(),
        aiProvider: getConfiguredAiProvider(),
        emailDelivery: isEmailDeliveryConfigured(),
      },
    },
    { status: dbStatus === "ok" ? 200 : 503 }
  );
}
