import { NextResponse } from "next/server";
import { requireOwnedBusiness } from "@/src/lib/auth/require-business";
import { pool } from "@/src/lib/db/pool";
import { runProjectDiscovery } from "@/src/lib/discovery/discover-opportunities";
import { isFirecrawlConfigured } from "@/src/lib/firecrawl/client";

type RouteContext = {
  params: Promise<{ businessId: string }>;
};

export async function GET(
  _request: Request,
  { params }: RouteContext
) {
  try {
    const { businessId } = await params;
    const access = await requireOwnedBusiness(businessId);
    if (!access.ok) {
      return NextResponse.json(
        { error: access.error },
        { status: access.status }
      );
    }

    const runs = await pool.query(
      `
      SELECT "id", "type", "status", "startedAt", "completedAt", "error", "metadata"
      FROM "agentRun"
      WHERE "businessId" = $1 AND "type" = 'PROJECT_DISCOVERY'
      ORDER BY "startedAt" DESC
      LIMIT 15
      `,
      [access.business.id]
    );

    return NextResponse.json({
      configured: isFirecrawlConfigured(),
      runs: runs.rows,
    });
  } catch (error) {
    console.error("Failed to fetch discovery runs:", error);
    return NextResponse.json(
      { error: "Failed to load discovery history" },
      { status: 500 }
    );
  }
}

export async function POST(
  request: Request,
  { params }: RouteContext
) {
  try {
    const { businessId } = await params;
    const access = await requireOwnedBusiness(businessId);
    if (!access.ok) {
      return NextResponse.json(
        { error: access.error },
        { status: access.status }
      );
    }

    let body: Record<string, unknown> = {};
    try {
      const parsed = await request.json();
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        body = parsed as Record<string, unknown>;
      }
    } catch {
      // Allow empty POST body for automatic query discovery
    }

    const customQuery =
      typeof body.query === "string" && body.query.trim()
        ? body.query.trim().slice(0, 300)
        : undefined;

    const targetUrl =
      typeof body.url === "string" && body.url.trim()
        ? body.url.trim().slice(0, 2000)
        : undefined;

    const limit =
      typeof body.limit === "number" && Number.isFinite(body.limit)
        ? Math.min(Math.max(Math.floor(body.limit), 1), 8)
        : 4;

    const result = await runProjectDiscovery({
      businessId: access.business.id,
      userId: access.user.id,
      customQuery,
      targetUrl,
      limit,
    });

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Project discovery failed";
    const status = message.includes("quota")
      ? 429
      : message.includes("FIRECRAWL_API_KEY")
        ? 503
        : message.includes("valid HTTP")
          ? 400
          : 500;

    console.error("Project discovery error:", error);
    return NextResponse.json({ error: message }, { status });
  }
}
