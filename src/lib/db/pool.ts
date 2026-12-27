import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from "pg";

const globalForPool = globalThis as typeof globalThis & {
  __buildleadPgPool?: Pool;
};

function createPool(): Pool {
  const connectionString = process.env.DATABASE_URL;

  const pgPool = new Pool({
    connectionString,
    max: process.env.NODE_ENV === "production" ? 5 : 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 12_000,
    statement_timeout: 25_000,
  });

  // Prevent unhandled idle client errors when Neon scales to zero between requests
  pgPool.on("error", (err) => {
    console.warn("PostgreSQL idle client warning:", err.message);
  });

  return pgPool;
}

export const pool: Pool = globalForPool.__buildleadPgPool ?? createPool();

if (process.env.NODE_ENV !== "production") {
  globalForPool.__buildleadPgPool = pool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<T>> {
  return pool.query<T>(text, params);
}

export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
