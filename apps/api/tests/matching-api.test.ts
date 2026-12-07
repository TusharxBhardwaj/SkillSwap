import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { parseEnv } from '../src/config/env.js';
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

describe('Matching API guards', () => {
  it('requires authentication on /matches and /matches/:userId/explanation', async () => {
    const res1 = await request(app).get('/api/v1/matches');
    expect(res1.status).toBe(401);

    const res2 = await request(app).get(
      '/api/v1/matches/11111111-1111-1111-1111-111111111111/explanation',
    );
    expect(res2.status).toBe(401);
  });

  it('validates UUID param on /matches/:userId/explanation', async () => {
    const token = signAccessToken(
      { sub: '11111111-1111-1111-1111-111111111111', role: 'student', email: 'a@nit.edu' },
      testEnv.JWT_ACCESS_SECRET,
    );

    const res = await request(app)
      .get('/api/v1/matches/not-a-uuid/explanation')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});
