import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool, type PoolClient } from 'pg';
import { redactSecrets, type AppEnv } from '../config/env.js';
import * as schema from './schema.js';

export interface DbStatus {
  up: boolean;
  latencyMs: number | null;
  migrationVersion: string | null;
}

export interface DbClient {
  pool: Pool;
  db: NodePgDatabase<typeof schema>;
  checkConnection: () => Promise<DbStatus>;
  logDbError: (operation: string, err: unknown) => Promise<void>;
  close: () => Promise<void>;
}

export function createDbPool(env: AppEnv): Pool {
  const pool = new Pool({
    connectionString: env.DATABASE_URL,
    max: env.DB_POOL_MAX,
    connectionTimeoutMillis: env.DB_CONNECT_TIMEOUT_MS,
    statement_timeout: env.DB_STATEMENT_TIMEOUT_MS,
    ssl: env.DB_SSL ? { rejectUnauthorized: false } : undefined,
  });

  pool.on('error', (err) => {
    const safeMsg = redactSecrets(err.message, [env.DATABASE_URL]);
    console.error(JSON.stringify({ msg: 'PostgreSQL pool error', error: safeMsg }));
  });

  return pool;
}

export async function connectWithRetry(
  pool: Pool,
  maxRetries = 4,
  baseDelayMs = 250,
): Promise<void> {
  let attempt = 0;
  while (true) {
    let client: PoolClient | undefined;
    try {
      client = await pool.connect();
      await client.query('SELECT 1');
      return;
    } catch (err) {
      attempt += 1;
      if (attempt > maxRetries) {
        throw err;
      }
      const delay = baseDelayMs * 2 ** (attempt - 1);
      await new Promise((resolve) => setTimeout(resolve, delay));
    } finally {
      client?.release();
    }
  }
}

export function createDbClient(env: AppEnv, existingPool?: Pool): DbClient {
  const pool = existingPool ?? createDbPool(env);
  const db = drizzle(pool, { schema });

  async function checkConnection(): Promise<DbStatus> {
    const start = performance.now();
    try {
      await pool.query('SELECT 1');
      const latencyMs = Math.round((performance.now() - start) * 100) / 100;
      let migrationVersion: string | null = null;
      try {
        const res = await pool.query<{ version: string }>(
          'SELECT version FROM schema_migrations ORDER BY version DESC LIMIT 1',
        );
        migrationVersion = res.rows[0]?.version ?? null;
      } catch {
        migrationVersion = null;
      }
      return { up: true, latencyMs, migrationVersion };
    } catch {
      return { up: false, latencyMs: null, migrationVersion: null };
    }
  }

  async function logDbError(operation: string, err: unknown): Promise<void> {
    try {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code: unknown }).code)
          : null;
      const rawMessage = err instanceof Error ? err.message : String(err);
      const messageRedacted = redactSecrets(rawMessage, [env.DATABASE_URL]).slice(0, 500);
      await pool.query(
        'INSERT INTO db_error_log (operation, code, message_redacted) VALUES ($1, $2, $3)',
        [operation, code, messageRedacted],
      );
    } catch {
      // Best-effort logging: never crash the request or process if db_error_log is unreachable
    }
  }

  async function close(): Promise<void> {
    await pool.end();
  }

  return { pool, db, checkConnection, logDbError, close };
}
