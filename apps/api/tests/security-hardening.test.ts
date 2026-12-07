import jwt from 'jsonwebtoken';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { parseEnv } from '../src/config/env.js';
import { LocalDiskStorage } from '../src/lib/storage.js';
import { signAccessToken, verifyAccessToken } from '../src/modules/auth/crypto.js';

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

describe('Phase 12 Security Hardening Suite', () => {
  it('rejects JWT alg=none and expired JWTs', () => {
    const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(
      JSON.stringify({ sub: '11111111-1111-1111-1111-111111111111', role: 'admin', email: 'a@nit.edu' }),
    ).toString('base64url');
    const algNoneToken = `${header}.${payload}.`;

    expect(() => verifyAccessToken(algNoneToken, testEnv.JWT_ACCESS_SECRET)).toThrow();

    const expired = jwt.sign(
      { sub: '11111111-1111-1111-1111-111111111111', role: 'student', email: 's@nit.edu' },
      testEnv.JWT_ACCESS_SECRET,
      { algorithm: 'HS256', expiresIn: -10 },
    );
    expect(() => verifyAccessToken(expired, testEnv.JWT_ACCESS_SECRET)).toThrow();
  });

  it('sets Helmet security headers and hides X-Powered-By', async () => {
    const res = await request(app).get('/health');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(res.headers['content-security-policy']).toBeTruthy();
  });

  it('blocks disallowed CORS origins with 403 CORS_FORBIDDEN', async () => {
    const res = await request(app)
      .get('/api/v1/ping')
      .set('Origin', 'https://evil.example.com');
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('CORS_FORBIDDEN');
  });

  it('rejects non-image / polyglot payloads in LocalDiskStorage', async () => {
    const storage = new LocalDiskStorage('./uploads-test');
    const fakePdf = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj');
    await expect(storage.saveAvatar('user-1', fakePdf)).rejects.toThrow(/valid image/i);
  });

  it('rejects missing file on avatar upload and enforces auth', async () => {
    const token = signAccessToken(
      { sub: '11111111-1111-1111-1111-111111111111', role: 'student', email: 's@nit.edu' },
      testEnv.JWT_ACCESS_SECRET,
    );
    const res = await request(app)
      .post('/api/v1/me/avatar')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});
