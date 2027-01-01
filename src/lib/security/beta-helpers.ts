import { isValidEmailAddress } from "@/src/lib/security/validation";

export function isAccountDeleteConfirmed(body: unknown): boolean {
  if (!body || typeof body !== "object" || Array.isArray(body)) return false;
  return (
    (body as { confirmDelete?: unknown }).confirmDelete === "DELETE_MY_ACCOUNT"
  );
}

export function getConfiguredSupportInbox(
  env: Record<string, string | undefined> = process.env
): string | null {
  const candidate =
    env.SUPPORT_EMAIL?.trim() ||
    env.CONTACT_NOTIFICATION_EMAIL?.trim() ||
    "";
  return isValidEmailAddress(candidate) ? candidate : null;
}

export function isHoneypotTriggered(body: Record<string, unknown>): boolean {
  return typeof body.website === "string" && body.website.trim().length > 0;
}
