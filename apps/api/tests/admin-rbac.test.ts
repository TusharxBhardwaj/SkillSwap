import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { parseEnv } from '../src/config/env.js';
import {
  DB_INSPECTOR_ALLOWLIST,
  getAllowlistedColumns,
  isAllowlistedTable,
} from '../src/modules/admin/dbInspector.js';
import { signAccessToken } from '../src/modules/auth/crypto.js';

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

const studentToken = signAccessToken(
  { sub: '11111111-1111-1111-1111-111111111111', role: 'student', email: 's@nit.edu' },
  testEnv.JWT_ACCESS_SECRET,
);
const modToken = signAccessToken(
  { sub: '22222222-2222-2222-2222-222222222222', role: 'moderator', email: 'm@nit.edu' },
  testEnv.JWT_ACCESS_SECRET,
);
const adminToken = signAccessToken(
  { sub: '33333333-3333-3333-3333-333333333333', role: 'admin', email: 'a@nit.edu' },
  testEnv.JWT_ACCESS_SECRET,
);

describe('Admin RBAC Route Sweep & DB Inspector Security', () => {
  const allAdminRoutes: Array<{ method: 'get' | 'patch'; path: string }> = [
    { method: 'get', path: '/api/v1/admin/users' },
    { method: 'patch', path: '/api/v1/admin/users/11111111-1111-1111-1111-111111111111/status' },
    { method: 'patch', path: '/api/v1/admin/users/11111111-1111-1111-1111-111111111111/role' },
    { method: 'get', path: '/api/v1/admin/reports' },
    { method: 'patch', path: '/api/v1/admin/reports/11111111-1111-1111-1111-111111111111' },
    { method: 'get', path: '/api/v1/admin/skills' },
    { method: 'patch', path: '/api/v1/admin/skills/11111111-1111-1111-1111-111111111111' },
    { method: 'get', path: '/api/v1/admin/analytics' },
    { method: 'get', path: '/api/v1/admin/activity' },
    { method: 'get', path: '/api/v1/admin/system/health' },
    { method: 'get', path: '/api/v1/admin/db/overview' },
    { method: 'get', path: '/api/v1/admin/db/tables/users' },
    { method: 'get', path: '/api/v1/admin/db/errors' },
  ];

  it.each(allAdminRoutes)(
    'unauthenticated $method $path -> 401, student -> 403',
    async ({ method, path }) => {
      const unauth = await request(app)[method](path);
      expect(unauth.status).toBe(401);

      const studentRes = await request(app)[method](path).set(
        'Authorization',
        `Bearer ${studentToken}`,
      );
      expect(studentRes.status).toBe(403);
      expect(studentRes.body.error.code).toBe('FORBIDDEN');
    },
  );

  it('moderator receives 403 on admin-only endpoints (roles, analytics, health, db inspector)', async () => {
    for (const [method, path] of [
      ['patch', '/api/v1/admin/users/11111111-1111-1111-1111-111111111111/role'],
      ['get', '/api/v1/admin/analytics'],
      ['get', '/api/v1/admin/system/health'],
      ['get', '/api/v1/admin/db/overview'],
      ['get', '/api/v1/admin/db/tables/users'],
      ['get', '/api/v1/admin/db/errors'],
    ] as const) {
      const res = await request(app)[method](path).set('Authorization', `Bearer ${modToken}`);
      expect(res.status).toBe(403);
    }
  });

  it('DB inspector allow-list permanently excludes secret tables and sensitive columns', () => {
    expect(isAllowlistedTable('refresh_tokens')).toBe(false);
    expect(isAllowlistedTable('email_tokens')).toBe(false);
    expect(isAllowlistedTable('messages')).toBe(false);

    const userCols = getAllowlistedColumns('users')!;
    expect(userCols).not.toContain('password_hash');

    for (const cols of Object.values(DB_INSPECTOR_ALLOWLIST)) {
      expect(cols).not.toContain('password_hash');
      expect(cols).not.toContain('token_hash');
    }
  });

  it('DB inspector rejects disallowed tables and SQL injection table names for admin', async () => {
    const disallowed = await request(app)
      .get('/api/v1/admin/db/tables/refresh_tokens')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(disallowed.status).toBe(403);

    const sqli = await request(app)
      .get('/api/v1/admin/db/tables/users;DROP')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(sqli.status).toBe(400);
  });
});
