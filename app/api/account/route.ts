import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/src/lib/auth/require-business";
import { pool } from "@/src/lib/db/pool";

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
