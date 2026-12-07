import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { parseEnv } from '../src/config/env.js';
import { AuthService } from '../src/modules/auth/auth.service.js';
import type { EmailSender } from '../src/lib/email.js';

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

const dbReady = await isPostgresReachable(TEST_DB_URL);

const noopEmail: EmailSender = {
  send: vi.fn(),
  sendVerificationEmail: vi.fn(),
  sendPasswordResetEmail: vi.fn(),
};

describe.skipIf(!dbReady)('Google OAuth PostgreSQL integration', () => {
  let pool: Pool;
  let service: AuthService;
  const createdEmails: string[] = [];

  beforeAll(() => {
    pool = new Pool({ connectionString: TEST_DB_URL });
    const env = parseEnv({
      NODE_ENV: 'test',
      PORT: '4000',
      CORS_ORIGIN: 'http://localhost:5173',
      APP_URL: 'http://localhost:5173',
      DB_MODE: 'url',
      DATABASE_URL: TEST_DB_URL,
      JWT_ACCESS_SECRET: 'test-access-secret-value-at-least-32-chars',
      JWT_REFRESH_SECRET: 'test-refresh-secret-value-at-least-32-chars',
      GOOGLE_CLIENT_ID: 'google-test-client-id',
      GOOGLE_CLIENT_SECRET: 'google-test-client-secret',
      GOOGLE_REDIRECT_URI: 'http://localhost:4000/api/v1/auth/google/callback',
    });
    service = new AuthService(pool, env, noopEmail);
  });

  afterAll(async () => {
    if (createdEmails.length > 0) {
      await pool.query('DELETE FROM users WHERE email = ANY($1::citext[])', [createdEmails]);
    }
    await pool.end();
  });

  it('creates a new Google user, prevents duplicates on repeat login, and supports refresh + logout', async () => {
    const email = `oauth.new.${Date.now()}@nit.edu`;
    const subject = `google-sub-new-${Date.now()}`;
    createdEmails.push(email);

    const first = await service.loginWithGoogle({
      subject,
      email,
      emailVerified: true,
      displayName: 'Google New Student',
      avatarUrl: null,
    });

    expect(first.user.email).toBe(email);
    expect(first.user.emailVerified).toBe(true);
    expect(first.accessToken).toBeTruthy();
    expect(first.refreshToken).toBeTruthy();

    const second = await service.loginWithGoogle({
      subject,
      email,
      emailVerified: true,
      displayName: 'Google New Student',
      avatarUrl: null,
    });

    expect(second.user.id).toBe(first.user.id);

    const counts = await pool.query<{ u_count: string; id_count: string }>(
      `SELECT
         (SELECT count(*) FROM users WHERE email = $1)::text AS u_count,
         (SELECT count(*) FROM auth_identities WHERE provider = 'google' AND provider_subject = $2)::text AS id_count`,
      [email, subject],
    );
    expect(counts.rows[0]).toEqual({ u_count: '1', id_count: '1' });

    const refreshed = await service.refresh(second.refreshToken);
    expect(refreshed.user.id).toBe(first.user.id);

    await service.logout(refreshed.refreshToken);
    await expect(service.refresh(refreshed.refreshToken)).rejects.toThrow();
  });

  it('links Google identity to existing email/password account without creating duplicate user', async () => {
    const email = `oauth.link.${Date.now()}@nit.edu`;
    const subject = `google-sub-link-${Date.now()}`;
    const password = 'StrongLinkPassword123!';
    createdEmails.push(email);

    const reg = await service.register({
      email,
      password,
      displayName: 'Existing Password User',
      timezone: 'UTC',
      acceptTerms: true,
    });

    const linked = await service.loginWithGoogle({
      subject,
      email,
      emailVerified: true,
      displayName: 'Existing Password User',
      avatarUrl: null,
    });

    expect(linked.user.id).toBe(reg.user.id);
    expect(linked.user.emailVerified).toBe(true);

    // Existing email/password login still works
    const pwLogin = await service.login({ email, password });
    expect(pwLogin.user.id).toBe(reg.user.id);
  });
});
