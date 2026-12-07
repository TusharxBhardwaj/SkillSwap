import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { parseEnv } from '../src/config/env.js';
import { signAccessToken } from '../src/modules/auth/crypto.js';
import {
  canGroupAction,
  type GroupAction,
  type GroupMemberStatus,
  type GroupRole,
} from '../src/modules/groups/groups.permissions.js';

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

describe('Groups permission matrix & API guards', () => {
  const matrix: Array<{
    role: GroupRole | null;
    status: GroupMemberStatus | null;
    action: GroupAction;
    expected: boolean;
  }> = [
    { role: 'owner', status: 'active', action: 'delete_group', expected: true },
    { role: 'owner', status: 'active', action: 'transfer_ownership', expected: true },
    { role: 'owner', status: 'active', action: 'promote_demote', expected: true },
    { role: 'admin', status: 'active', action: 'delete_group', expected: false },
    { role: 'admin', status: 'active', action: 'transfer_ownership', expected: false },
    { role: 'admin', status: 'active', action: 'approve_member', expected: true },
    { role: 'admin', status: 'active', action: 'remove_member', expected: true },
    { role: 'admin', status: 'active', action: 'post', expected: true },
    { role: 'member', status: 'active', action: 'view_private', expected: true },
    { role: 'member', status: 'active', action: 'post', expected: true },
    { role: 'member', status: 'active', action: 'approve_member', expected: false },
    { role: 'member', status: 'active', action: 'remove_member', expected: false },
    { role: 'member', status: 'requested', action: 'view_private', expected: false },
    { role: 'member', status: 'invited', action: 'post', expected: false },
    { role: null, status: null, action: 'view_private', expected: false },
  ];

  it.each(matrix)(
    'canGroupAction($role, $status, $action) -> $expected',
    ({ role, status, action, expected }) => {
      expect(canGroupAction(role, status, action)).toBe(expected);
    },
  );

  it('requires auth and validates payloads on /groups endpoints', async () => {
    const unauth = await request(app).get('/api/v1/groups');
    expect(unauth.status).toBe(401);

    const token = signAccessToken(
      { sub: '11111111-1111-1111-1111-111111111111', role: 'student', email: 'a@nit.edu' },
      testEnv.JWT_ACCESS_SECRET,
    );

    const badCreate = await request(app)
      .post('/api/v1/groups')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'ab' });
    expect(badCreate.status).toBe(400);
    expect(badCreate.body.error.code).toBe('VALIDATION_ERROR');
  });
});
