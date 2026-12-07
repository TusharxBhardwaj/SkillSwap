import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Pool, PoolClient } from 'pg';

const MIGRATIONS_DIR = path.resolve(import.meta.dirname, 'migrations');

export interface MigrationFile {
  version: string;
  filePath: string;
  sql: string;
  checksum: string;
}

export interface MigrationStatus {
  applied: Array<{ version: string; checksum: string; appliedAt: string }>;
  pending: string[];
}

export function computeChecksum(sql: string): string {
  return createHash('sha256').update(sql.replace(/\r\n/g, '\n')).digest('hex');
}

export function loadMigrationFiles(dir = MIGRATIONS_DIR): MigrationFile[] {
  if (!fs.existsSync(dir)) return [];
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  return files.map((file) => {
    const filePath = path.join(dir, file);
    const sql = fs.readFileSync(filePath, 'utf8');
    return {
      version: file.replace(/\.sql$/, ''),
      filePath,
      sql,
      checksum: computeChecksum(sql),
    };
  });
}

async function ensureMigrationsTable(client: PoolClient): Promise<void> {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version text PRIMARY KEY,
      checksum text NOT NULL,
      applied_at timestamptz NOT NULL DEFAULT NOW()
    )
  `);
}

export async function runMigrations(
  pool: Pool,
  dir = MIGRATIONS_DIR,
): Promise<{ appliedNow: string[]; totalApplied: number }> {
  const migrations = loadMigrationFiles(dir);
  const client = await pool.connect();
  const appliedNow: string[] = [];

  try {
    await ensureMigrationsTable(client);
    const existingRes = await client.query<{ version: string; checksum: string }>(
      'SELECT version, checksum FROM schema_migrations ORDER BY version ASC',
    );
    const appliedMap = new Map(existingRes.rows.map((r) => [r.version, r.checksum]));

    for (const mig of migrations) {
      const existingChecksum = appliedMap.get(mig.version);
      if (existingChecksum) {
        if (existingChecksum !== mig.checksum) {
          throw new Error(
            `Migration checksum drift detected for ${mig.version}. Do not edit applied migrations.`,
          );
        }
        continue;
      }

      await client.query('BEGIN');
      try {
        await client.query(mig.sql);
        await client.query(
          'INSERT INTO schema_migrations (version, checksum) VALUES ($1, $2)',
          [mig.version, mig.checksum],
        );
        await client.query('COMMIT');
        appliedNow.push(mig.version);
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    }

    return {
      appliedNow,
      totalApplied: appliedMap.size + appliedNow.length,
    };
  } finally {
    client.release();
  }
}

export async function getMigrationStatus(
  pool: Pool,
  dir = MIGRATIONS_DIR,
): Promise<MigrationStatus> {
  const migrations = loadMigrationFiles(dir);
  const client = await pool.connect();
  try {
    await ensureMigrationsTable(client);
    const res = await client.query<{ version: string; checksum: string; applied_at: Date }>(
      'SELECT version, checksum, applied_at FROM schema_migrations ORDER BY version ASC',
    );
    const appliedSet = new Set(res.rows.map((r) => r.version));
    return {
      applied: res.rows.map((r) => ({
        version: r.version,
        checksum: r.checksum,
        appliedAt: r.applied_at.toISOString(),
      })),
      pending: migrations.filter((m) => !appliedSet.has(m.version)).map((m) => m.version),
    };
  } finally {
    client.release();
  }
}

export async function checkRequiredExtensions(
  pool: Pool,
): Promise<{ ok: boolean; missing: string[] }> {
  const required = ['pgcrypto', 'pg_trgm', 'citext', 'btree_gist'];
  const res = await pool.query<{ extname: string }>(
    'SELECT extname FROM pg_extension WHERE extname = ANY($1::text[])',
    [required],
  );
  const present = new Set(res.rows.map((r) => r.extname));
  const missing = required.filter((ext) => !present.has(ext));
  return { ok: missing.length === 0, missing };
}
