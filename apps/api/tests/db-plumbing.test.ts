import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { parseEnv } from '../src/config/env.js';
import { createDbClient, type DbClient } from '../src/db/client.js';
import { computeChecksum, loadMigrationFiles } from '../src/db/migrator.js';
import { mapPgError } from '../src/db/tx.js';
import { buildCursorPage, buildOffsetPage } from '../src/lib/pagination.js';

const testEnv = parseEnv({
  NODE_ENV: 'test',
  PORT: '4000',
  CORS_ORIGIN: 'http://localhost:5173',
  DB_MODE: 'url',
  DATABASE_URL: 'postgresql://skillswap:supersecret@localhost:5432/skillswap_test',
  JWT_ACCESS_SECRET: 'test-access-secret-at-least-32-chars',
  JWT_REFRESH_SECRET: 'test-refresh-secret-at-least-32-chars',
});

describe('DB plumbing, readiness & outage recovery', () => {
  it('/health/ready returns 200 when DB is up and 503 DB_UNAVAILABLE during outage, then recovers', async () => {
    let isDbUp = true;
    const fakeClient: DbClient = {
      pool: {} as DbClient['pool'],
      db: {} as DbClient['db'],
      checkConnection: vi.fn(async () =>
        isDbUp
          ? { up: true, latencyMs: 1.8, migrationVersion: '0001_initial_schema' }
          : { up: false, latencyMs: null, migrationVersion: null },
      ),
      logDbError: vi.fn(async () => undefined),
      close: vi.fn(async () => undefined),
    };

    const app = createApp(testEnv, { dbClient: fakeClient });

    const upRes1 = await request(app).get('/health/ready');
    expect(upRes1.status).toBe(200);
    expect(upRes1.body).toMatchObject({
      status: 'ready',
      database: 'up',
      migrationVersion: '0001_initial_schema',
    });

    // Simulate DB outage
    isDbUp = false;
    const downRes = await request(app).get('/health/ready');
    expect(downRes.status).toBe(503);
    expect(downRes.body.error.code).toBe('DB_UNAVAILABLE');

    // Simulate DB recovery
    isDbUp = true;
    const upRes2 = await request(app).get('/health/ready');
    expect(upRes2.status).toBe(200);
    expect(upRes2.body.database).toBe('up');
  });

  it('GET /api/docs serves OpenAPI 3.0.3 spec in non-production', async () => {
    const app = createApp(testEnv);
    const res = await request(app).get('/api/docs');
    expect(res.status).toBe(200);
    expect(res.body.openapi).toBe('3.0.3');
    expect(res.body.paths['/health/ready']).toBeDefined();
  });

  it('mapPgError translates Postgres SQLSTATE codes to domain AppErrors', () => {
    expect(mapPgError({ code: '23P01' })?.code).toBe('SESSION_CONFLICT');
    expect(mapPgError({ code: '23P01' })?.statusCode).toBe(409);
    expect(mapPgError({ code: '23505', constraint: 'users_email_key' })?.statusCode).toBe(409);
    expect(mapPgError({ code: '23503' })?.statusCode).toBe(400);
    expect(mapPgError({ code: '23514' })?.statusCode).toBe(400);
    expect(mapPgError({ code: 'ECONNREFUSED' })?.statusCode).toBe(503);
    expect(mapPgError(new Error('other'))).toBeNull();
  });

  it('pagination helpers build offset and cursor pages accurately', () => {
    expect(buildOffsetPage(['a', 'b'], 1, 2, 5)).toEqual({
      items: ['a', 'b'],
      page: 1,
      limit: 2,
      total: 5,
      totalPages: 3,
    });

    expect(buildCursorPage([{ id: 10 }, { id: 9 }, { id: 8 }], 2, (r) => r.id)).toEqual({
      items: [{ id: 10 }, { id: 9 }],
      nextCursor: 9,
      hasMore: true,
    });
  });

  it('migration loader reads 0001_initial_schema.sql with deterministic checksum and required constraints', () => {
    const migrations = loadMigrationFiles();
    expect(migrations.length).toBeGreaterThanOrEqual(1);
    const initial = migrations[0]!;
    expect(initial.version).toBe('0001_initial_schema');
    expect(initial.checksum).toBe(computeChecksum(initial.sql));
    expect(initial.sql).toContain('EXCLUDE USING gist (user_id WITH =, time_range WITH &&)');
    expect(initial.sql).toContain('CREATE EXTENSION IF NOT EXISTS pg_trgm');
    expect(initial.sql).toContain('CREATE EXTENSION IF NOT EXISTS btree_gist');
    expect(initial.sql).toContain('CREATE TABLE IF NOT EXISTS audit_logs');
  });

  it('logDbError redacts connection string passwords and never throws', async () => {
    const queryMock = vi.fn(async () => ({ rows: [] }));
    const fakePool = { query: queryMock, end: vi.fn(), on: vi.fn() } as unknown as DbClient['pool'];
    const client = createDbClient(testEnv, fakePool);

    await client.logDbError(
      'connect',
      new Error(`Failed to connect to ${testEnv.DATABASE_URL}`),
    );

    expect(queryMock).toHaveBeenCalledTimes(1);
    const params = (queryMock.mock.calls[0] as unknown[] | undefined)?.[1] as string[] | undefined;
    expect(params?.[2]).not.toContain('supersecret');
    expect(params?.[2]).toContain('***');
  });
});
