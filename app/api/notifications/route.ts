import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/src/lib/auth/require-business";
import { pool } from "@/src/lib/db/pool";

export async function GET() {
  try {
    const authResult = await requireAuthenticatedUser();
    if (!authResult.ok) {
      return NextResponse.json(
        { error: authResult.error },
        { status: authResult.status }
      );
    }

    const res = await pool.query(
      `
      SELECT "id", "type", "title", "message", "read", "createdAt"
      FROM "notification"
      WHERE "userId" = $1
      ORDER BY "createdAt" DESC
      LIMIT 15
      `,
      [authResult.user.id]
    );

    const unreadCount = res.rows.filter((r) => !r.read).length;

    return NextResponse.json({
      unreadCount,
      notifications: res.rows,
    });
  } catch (error) {
    console.error("Failed to fetch notifications:", error);
    return NextResponse.json(
      { error: "Failed to load notifications" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const authResult = await requireAuthenticatedUser();
    if (!authResult.ok) {
      return NextResponse.json(
        { error: authResult.error },
        { status: authResult.status }
      );
    }

    let body: Record<string, unknown> = {};
    try {
      const parsed = await request.json();
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        body = parsed as Record<string, unknown>;
      }
    } catch {
      // Mark all read by default
    }

    if (typeof body.id === "number" && Number.isSafeInteger(body.id)) {
      await pool.query(
        `UPDATE "notification" SET "read" = true WHERE "id" = $1 AND "userId" = $2`,
        [body.id, authResult.user.id]
      );
    } else {
      await pool.query(
        `UPDATE "notification" SET "read" = true WHERE "userId" = $1 AND "read" = false`,
        [authResult.user.id]
      );
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Failed to update notifications:", error);
    return NextResponse.json(
      { error: "Failed to update notifications" },
      { status: 500 }
    );
  }
}
