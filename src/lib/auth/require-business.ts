import { auth } from "@/auth";
import { getUserByEmail } from "@/src/lib/auth/sync-user";
import { pool } from "@/src/lib/db/pool";

export type AuthenticatedUser = {
  id: number;
  email: string;
  name: string | null;
};

export type OwnedBusiness = {
  id: number;
  userId: number;
  name: string;
  website: string | null;
  description: string | null;
  location: string;
  industry: string;
};

export type AuthFailure = {
  ok: false;
  error: string;
  status: 400 | 401 | 403 | 404;
};

export type AuthenticatedUserResult =
  | { ok: true; user: AuthenticatedUser }
  | AuthFailure;

export type OwnedBusinessResult =
  | { ok: true; user: AuthenticatedUser; business: OwnedBusiness }
  | AuthFailure;

export function parsePositiveInt(value: string): number | null {
  const num = Number(value);
  if (!Number.isSafeInteger(num) || num <= 0) {
    return null;
  }
  return num;
}

export async function requireAuthenticatedUser(): Promise<AuthenticatedUserResult> {
  const session = await auth();

  if (!session?.user?.email) {
    return { ok: false, error: "Unauthorized", status: 401 };
  }

  const user = await getUserByEmail(session.user.email);

  if (!user) {
    return { ok: false, error: "User account not found", status: 403 };
  }

  return { ok: true, user };
}

export async function requireOwnedBusiness(
  businessIdRaw: string
): Promise<OwnedBusinessResult> {
  const authResult = await requireAuthenticatedUser();
  if (!authResult.ok) {
    return authResult;
  }

  const businessId = parsePositiveInt(businessIdRaw);
  if (!businessId) {
    return { ok: false, error: "Invalid business ID", status: 400 };
  }

  const result = await pool.query<OwnedBusiness>(
    `
    SELECT "id", "userId", "name", "website", "description", "location", "industry"
    FROM "business"
    WHERE "id" = $1 AND "userId" = $2
    LIMIT 1
    `,
    [businessId, authResult.user.id]
  );

  const business = result.rows[0];
  if (!business) {
    return { ok: false, error: "Business not found", status: 404 };
  }

  return { ok: true, user: authResult.user, business };
}
