import { pool } from "@/src/lib/db/pool";

export async function recordAuditLog(params: {
  userId?: number | null;
  businessId?: number | null;
  action: string;
  entityType: string;
  entityId?: number | null;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    await pool.query(
      `
      INSERT INTO "auditLog"
        ("userId", "businessId", "action", "entityType", "entityId", "metadata")
      VALUES ($1, $2, $3, $4, $5, $6::jsonb)
      `,
      [
        params.userId ?? null,
        params.businessId ?? null,
        params.action,
        params.entityType,
        params.entityId ?? null,
        params.metadata ? JSON.stringify(params.metadata) : null,
      ]
    );
  } catch (error) {
    console.error("Failed to record audit log:", error);
  }
}

export async function createNotification(params: {
  userId: number;
  type: string;
  title: string;
  message: string;
}): Promise<void> {
  try {
    await pool.query(
      `
      INSERT INTO "notification" ("userId", "type", "title", "message")
      VALUES ($1, $2, $3, $4)
      `,
      [params.userId, params.type, params.title, params.message]
    );
  } catch (error) {
    console.error("Failed to create notification:", error);
  }
}

export async function startAgentRun(params: {
  userId?: number | null;
  businessId: number;
  type: string;
  metadata?: Record<string, unknown>;
}): Promise<number> {
  const result = await pool.query<{ id: number }>(
    `
    INSERT INTO "agentRun" ("userId", "businessId", "type", "status", "metadata")
    VALUES ($1, $2, $3, 'RUNNING', $4::jsonb)
    RETURNING "id"
    `,
    [
      params.userId ?? null,
      params.businessId,
      params.type,
      params.metadata ? JSON.stringify(params.metadata) : null,
    ]
  );

  return result.rows[0].id;
}

export async function completeAgentRun(params: {
  runId: number;
  status: "COMPLETED" | "FAILED";
  error?: string | null;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  await pool.query(
    `
    UPDATE "agentRun"
    SET
      "status" = $1,
      "completedAt" = NOW(),
      "error" = $2,
      "metadata" = COALESCE($3::jsonb, "metadata")
    WHERE "id" = $4
    `,
    [
      params.status,
      params.error ?? null,
      params.metadata ? JSON.stringify(params.metadata) : null,
      params.runId,
    ]
  );
}
