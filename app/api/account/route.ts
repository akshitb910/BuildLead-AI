import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/src/lib/auth/require-business";
import { pool } from "@/src/lib/db/pool";

/**
 * Authenticated profile editing endpoint (display name).
 */
export async function PATCH(request: Request) {
  try {
    const authResult = await requireAuthenticatedUser();
    if (!authResult.ok) {
      return NextResponse.json(
        { error: authResult.error },
        { status: authResult.status }
      );
    }

    const body = (await request.json().catch(() => null)) as {
      name?: unknown;
    } | null;

    if (!body || typeof body.name !== "string") {
      return NextResponse.json(
        { error: "A valid display name is required." },
        { status: 400 }
      );
    }

    const trimmed = body.name.trim();
    if (trimmed.length < 1 || trimmed.length > 100) {
      return NextResponse.json(
        { error: "Display name must be between 1 and 100 characters." },
        { status: 400 }
      );
    }

    await pool.query(
      `UPDATE "user" SET "name" = $1, "updatedAt" = NOW() WHERE "id" = $2`,
      [trimmed, authResult.user.id]
    );

    return NextResponse.json({
      updated: true,
      name: trimmed,
    });
  } catch (error) {
    console.error("Account profile update failed:", error);
    return NextResponse.json(
      { error: "Failed to update account profile" },
      { status: 500 }
    );
  }
}

/**
 * Self-service account & user data deletion endpoint.
 * Requires authenticated session and explicit confirmation payload
 * `{ confirmDelete: "DELETE_MY_ACCOUNT" }`.
 */
export async function DELETE(request: Request) {
  try {
    const authResult = await requireAuthenticatedUser();
    if (!authResult.ok) {
      return NextResponse.json(
        { error: authResult.error },
        { status: authResult.status }
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      confirmDelete?: string;
    };

    if (body.confirmDelete !== "DELETE_MY_ACCOUNT") {
      return NextResponse.json(
        {
          error:
            'Explicit confirmation required: pass { "confirmDelete": "DELETE_MY_ACCOUNT" }.',
        },
        { status: 400 }
      );
    }

    await pool.query(`DELETE FROM "user" WHERE "id" = $1`, [authResult.user.id]);

    return NextResponse.json({
      deleted: true,
      email: authResult.user.email,
    });
  } catch (error) {
    console.error("Account deletion failed:", error);
    return NextResponse.json(
      { error: "Failed to delete account data" },
      { status: 500 }
    );
  }
}
