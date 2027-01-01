import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/src/lib/auth/require-business";
import { pool, withTransaction } from "@/src/lib/db/pool";
import { archiveUserSuppressionsBeforeDelete } from "@/src/lib/outreach/suppression";
import { isAccountDeleteConfirmed } from "@/src/lib/security/beta-helpers";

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
 * Preserves legally required email opt-out/bounce/complaint suppressions
 * in `retainedEmailSuppression` before deleting the user record.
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

    const body = await request.json().catch(() => ({}));

    if (!isAccountDeleteConfirmed(body)) {
      return NextResponse.json(
        {
          error:
            'Explicit confirmation required: pass { "confirmDelete": "DELETE_MY_ACCOUNT" }.',
        },
        { status: 400 }
      );
    }

    const retainedSuppressions = await withTransaction(async (client) => {
      const archived = await archiveUserSuppressionsBeforeDelete(
        authResult.user.id,
        client.query.bind(client)
      );
      await client.query(`DELETE FROM "user" WHERE "id" = $1`, [
        authResult.user.id,
      ]);
      return archived;
    });

    return NextResponse.json({
      deleted: true,
      email: authResult.user.email,
      retainedSuppressions,
    });
  } catch (error) {
    console.error("Account deletion failed:", error);
    return NextResponse.json(
      { error: "Failed to delete account data" },
      { status: 500 }
    );
  }
}
