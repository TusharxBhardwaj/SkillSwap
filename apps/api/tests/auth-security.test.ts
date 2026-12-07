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

describe('Auth & Profile security guards', () => {
  it('enforces CSRF header on cookie-authenticated endpoints (/refresh, /logout)', async () => {
    const refreshRes = await request(app).post('/api/v1/auth/refresh');
    expect(refreshRes.status).toBe(403);
    expect(refreshRes.body.error.code).toBe('FORBIDDEN');

    const logoutRes = await request(app).post('/api/v1/auth/logout');
    expect(logoutRes.status).toBe(403);
    expect(logoutRes.body.error.code).toBe('FORBIDDEN');
  });

  it('rejects unauthenticated access to protected auth and user endpoints with 401', async () => {
    for (const [method, path] of [
      ['get', '/api/v1/auth/me'],
      ['get', '/api/v1/auth/sessions'],
      ['get', '/api/v1/me/profile'],
      ['get', '/api/v1/me/export'],
      ['delete', '/api/v1/me'],
    ] as const) {
      const res = await request(app)[method](path);
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    }
  });

  it('validates registration and login payloads with Zod before hitting DB', async () => {
    const badReg = await request(app).post('/api/v1/auth/register').send({
      email: 'not-an-email',
      password: '123',
      displayName: 'A',
      acceptTerms: false,
    });
    expect(badReg.status).toBe(400);
    expect(badReg.body.error.code).toBe('VALIDATION_ERROR');

    const badLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'bad',
      password: '',
    });
    expect(badLogin.status).toBe(400);
    expect(badLogin.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('returns 503 OIDC_NOT_CONFIGURED on /auth/google when Google credentials are absent', async () => {
    const res = await request(app).get('/api/v1/auth/google');
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('OIDC_NOT_CONFIGURED');
  });
});
