import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { parseEnv } from '../src/config/env.js';

const testEnv = parseEnv({
  NODE_ENV: 'test',
  PORT: '4000',
  CORS_ORIGIN: 'http://localhost:5173',
  DB_MODE: 'url',
  DATABASE_URL: 'postgresql://skillswap:testpass@localhost:5432/skillswap_test',
  JWT_ACCESS_SECRET: 'test-access-secret-at-least-32-chars',
  JWT_REFRESH_SECRET: 'test-refresh-secret-at-least-32-chars',
});

const app = createApp(testEnv);

describe('API skeleton endpoints', () => {
  it('GET /health returns 200 ok with X-Request-Id', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.headers['x-request-id']).toBeTruthy();
    expect(res.body.status).toBe('ok');
    expect(typeof res.body.uptimeSeconds).toBe('number');
  });

  it('GET /api/v1/ping returns shared-schema typed PingResponse', async () => {
    const res = await request(app).get('/api/v1/ping');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      ok: true,
      service: 'skillswap-api',
      version: '0.1.0',
      environment: 'test',
    });
    expect(typeof res.body.timestamp).toBe('string');
  });

  it('returns standard error envelope for unknown routes', async () => {
    const res = await request(app).get('/api/v1/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({
      error: {
        code: 'NOT_FOUND',
        message: 'Route GET /api/v1/does-not-exist not found',
      },
    });
    expect(typeof res.body.error.requestId).toBe('string');
  });

  it('GET /api/v1/health reports database and auth configuration status without exposing secrets', async () => {
    const downApp = createApp(testEnv, {
      dbClient: {
        pool: {} as never,
        db: {} as never,
        checkConnection: async () => ({ up: false, latencyMs: null, migrationVersion: null }),
        logDbError: async () => undefined,
        close: async () => undefined,
      },
    });
    const downRes = await request(downApp).get('/api/v1/health');
    expect(downRes.status).toBe(503);
    expect(downRes.body).toMatchObject({
      status: 'degraded',
      environment: 'test',
      database: { status: 'down', latencyMs: null, migrationVersion: null },
      auth: {
        jwtConfigured: true,
        googleOAuthConfigured: false,
        googleOAuthStatus: 'not_configured',
      },
    });

    const upApp = createApp(
      parseEnv({
        NODE_ENV: 'test',
        PORT: '4000',
        CORS_ORIGIN: 'http://localhost:5173',
        DB_MODE: 'url',
        DATABASE_URL: 'postgresql://skillswap:testpass@localhost:5432/skillswap_test',
        JWT_ACCESS_SECRET: 'test-access-secret-at-least-32-chars',
        JWT_REFRESH_SECRET: 'test-refresh-secret-at-least-32-chars',
        GOOGLE_CLIENT_ID: 'id',
        GOOGLE_CLIENT_SECRET: 'secret',
        GOOGLE_REDIRECT_URI: 'http://localhost:4000/api/v1/auth/google/callback',
      }),
      {
        dbClient: {
          pool: {} as never,
          db: {} as never,
          checkConnection: async () => ({ up: true, latencyMs: 2.5, migrationVersion: '0001' }),
          logDbError: async () => undefined,
          close: async () => undefined,
        },
      },
    );
    const upRes = await request(upApp).get('/api/v1/health');
    expect(upRes.status).toBe(200);
    expect(upRes.body).toMatchObject({
      status: 'ok',
      database: { status: 'up', latencyMs: 2.5, migrationVersion: '0001' },
      auth: {
        jwtConfigured: true,
        googleOAuthConfigured: true,
        googleOAuthStatus: 'configured_unverified',
      },
    });
    expect(JSON.stringify(upRes.body)).not.toContain('secret');
    expect(JSON.stringify(upRes.body)).not.toContain('testpass');
  });
});
