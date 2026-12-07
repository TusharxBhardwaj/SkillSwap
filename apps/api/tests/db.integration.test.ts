import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { checkRequiredExtensions, getMigrationStatus, runMigrations } from '../src/db/migrator.js';
import { seedDemoData } from '../src/db/seed/demo.js';

const TEST_DB_URL = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;

async function isPostgresReachable(url: string | undefined): Promise<boolean> {
  if (!url) return false;
  const probe = new Pool({ connectionString: url, connectionTimeoutMillis: 1500 });
  try {
    await probe.query('SELECT 1');
    return true;
  } catch {
    return false;
  } finally {
    await probe.end().catch(() => undefined);
  }
}

const canRunDbTests = await isPostgresReachable(TEST_DB_URL);

describe.skipIf(!canRunDbTests)('PostgreSQL real integration & constraint tests', () => {
  let pool: Pool;

  beforeAll(async () => {
    pool = new Pool({ connectionString: TEST_DB_URL });
    await runMigrations(pool);
  });

  afterAll(async () => {
    await pool.end();
  });

  it('verifies required extensions and migration status', async () => {
    const exts = await checkRequiredExtensions(pool);
    expect(exts.ok).toBe(true);
    const status = await getMigrationStatus(pool);
    expect(status.pending).toEqual([]);
    expect(status.applied.length).toBeGreaterThanOrEqual(1);
  });

  it('enforces user_busy_slots GiST exclusion constraint against overlapping ranges', async () => {
    const summary = await seedDemoData(pool);
    expect(summary.skills).toBeGreaterThanOrEqual(80);
    expect(summary.students).toBe(30);

    const userRes = await pool.query<{ id: string }>(
      "SELECT id FROM users WHERE email = 'demo.student.01@demo.skillswap.edu'",
    );
    const userId = userRes.rows[0]!.id;

    const s1 = await pool.query<{ id: string }>(
      `INSERT INTO sessions (host_id, title, starts_at, ends_at, status, created_by)
       VALUES ($1, 'Slot 1', '2026-12-10T10:00:00Z', '2026-12-10T11:00:00Z', 'confirmed', $1)
       RETURNING id`,
      [userId],
    );
    const s2 = await pool.query<{ id: string }>(
      `INSERT INTO sessions (host_id, title, starts_at, ends_at, status, created_by)
       VALUES ($1, 'Slot 2', '2026-12-10T10:30:00Z', '2026-12-10T11:30:00Z', 'confirmed', $1)
       RETURNING id`,
      [userId],
    );

    await pool.query(
      `INSERT INTO user_busy_slots (user_id, session_id, time_range)
       VALUES ($1, $2, tstzrange('2026-12-10T10:00:00Z', '2026-12-10T11:00:00Z'))`,
      [userId, s1.rows[0]!.id],
    );

    await expect(
      pool.query(
        `INSERT INTO user_busy_slots (user_id, session_id, time_range)
         VALUES ($1, $2, tstzrange('2026-12-10T10:30:00Z', '2026-12-10T11:30:00Z'))`,
        [userId, s2.rows[0]!.id],
      ),
    ).rejects.toMatchObject({ code: '23P01' });

    await pool.query('DELETE FROM sessions WHERE id IN ($1, $2)', [s1.rows[0]!.id, s2.rows[0]!.id]);
  });
});
