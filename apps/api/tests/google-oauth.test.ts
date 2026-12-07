import type { Pool } from 'pg';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import * as client from 'openid-client';
import { createApp } from '../src/app.js';
import { parseEnv } from '../src/config/env.js';
import { AuthService } from '../src/modules/auth/auth.service.js';
import type { EmailSender } from '../src/lib/email.js';
import type { UserRow } from '../src/modules/auth/auth.repository.js';

const mockEmailSender: EmailSender = {
  send: vi.fn(),
  sendVerificationEmail: vi.fn(),
  sendPasswordResetEmail: vi.fn(),
};

vi.mock('openid-client', async () => {
  const actual = await vi.importActual<typeof import('openid-client')>('openid-client');
  return {
    ...actual,
    discovery: vi.fn(),
    buildAuthorizationUrl: vi.fn(),
    authorizationCodeGrant: vi.fn(),
  };
});

const baseEnv = parseEnv({
  NODE_ENV: 'test',
  PORT: '4000',
  CORS_ORIGIN: 'http://localhost:5173',
  APP_URL: 'http://localhost:5173',
  DB_MODE: 'url',
  DATABASE_URL: 'postgresql://skillswap:secretpass@localhost:5432/skillswap',
  JWT_ACCESS_SECRET: 'test-access-secret-value-at-least-32-chars',
  JWT_REFRESH_SECRET: 'test-refresh-secret-value-at-least-32-chars',
});

const oauthEnv = parseEnv({
  NODE_ENV: 'test',
  PORT: '4000',
  CORS_ORIGIN: 'http://localhost:5173',
  APP_URL: 'http://localhost:5173',
  DB_MODE: 'url',
  DATABASE_URL: 'postgresql://skillswap:secretpass@localhost:5432/skillswap',
  JWT_ACCESS_SECRET: 'test-access-secret-value-at-least-32-chars',
  JWT_REFRESH_SECRET: 'test-refresh-secret-value-at-least-32-chars',
  GOOGLE_CLIENT_ID: 'google-test-client-id',
  GOOGLE_CLIENT_SECRET: 'google-test-client-secret',
  GOOGLE_REDIRECT_URI: 'http://localhost:4000/api/v1/auth/google/callback',
});

function createMockDbClient() {
  return {
    pool: { query: vi.fn() } as unknown as Pool,
    db: {} as never,
    checkConnection: async () => ({ up: true, latencyMs: 1, migrationVersion: '0001' }),
    close: async () => undefined,
  };
}

describe('Google OAuth / OIDC integration & security', () => {
  it('returns 503 OIDC_NOT_CONFIGURED when Google credentials are not set', async () => {
    const app = createApp(baseEnv, { dbClient: createMockDbClient() });
    const res = await request(app).get('/api/v1/auth/google');
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('OIDC_NOT_CONFIGURED');
  });

  it('redirects to Google with state/PKCE/nonce and sets signed HttpOnly OAuth state cookie', async () => {
    vi.mocked(client.discovery).mockResolvedValueOnce({} as client.Configuration);
    vi.mocked(client.buildAuthorizationUrl).mockImplementationOnce((_cfg, params) => {
      const p = new URLSearchParams(params as Record<string, string>);
      return new URL(`https://accounts.google.com/o/oauth2/v2/auth?${p.toString()}`);
    });

    const app = createApp(oauthEnv, { dbClient: createMockDbClient() });
    const res = await request(app).get('/api/v1/auth/google');

    expect(res.status).toBe(302);
    const location = new URL(res.headers.location as string);
    expect(location.origin).toBe('https://accounts.google.com');
    expect(location.searchParams.get('code_challenge_method')).toBe('S256');
    expect(location.searchParams.get('prompt')).toBe('select_account');
    expect(location.searchParams.get('state')).toBeTruthy();
    expect(location.searchParams.get('nonce')).toBeTruthy();

    const setCookie = res.headers['set-cookie']?.[0] ?? '';
    expect(setCookie).toContain('skillswap_oauth_state=');
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Lax');
  });

  it('handles user cancellation on callback gracefully without open redirect', async () => {
    vi.mocked(client.discovery).mockResolvedValueOnce({} as client.Configuration);
    const app = createApp(oauthEnv, { dbClient: createMockDbClient() });
    const res = await request(app).get('/api/v1/auth/google/callback?error=access_denied');

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('http://localhost:5173/login?oauth_error=cancelled');
  });

  it('rejects callback with missing or forged OAuth state cookie', async () => {
    vi.mocked(client.discovery).mockResolvedValueOnce({} as client.Configuration);
    const app = createApp(oauthEnv, { dbClient: createMockDbClient() });
    const res = await request(app).get('/api/v1/auth/google/callback?code=fake&state=forged');

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('http://localhost:5173/login?oauth_error=invalid_state');
  });

  it('rejects invalid ID token / failed code exchange on callback', async () => {
    vi.mocked(client.discovery)
      .mockResolvedValueOnce({} as client.Configuration)
      .mockResolvedValueOnce({} as client.Configuration);
    vi.mocked(client.buildAuthorizationUrl).mockImplementationOnce((_cfg, params) => {
      const p = new URLSearchParams(params as Record<string, string>);
      return new URL(`https://accounts.google.com/o/oauth2/v2/auth?${p.toString()}`);
    });
    vi.mocked(client.authorizationCodeGrant).mockRejectedValueOnce(new Error('invalid id_token signature'));

    const app = createApp(oauthEnv, { dbClient: createMockDbClient() });
    const startRes = await request(app).get('/api/v1/auth/google');
    const stateCookie = startRes.headers['set-cookie']?.[0]?.split(';')[0] ?? '';

    const cbRes = await request(app)
      .get('/api/v1/auth/google/callback?code=auth-code&state=any&next=https://evil.com')
      .set('Cookie', [stateCookie]);

    expect(cbRes.status).toBe(302);
    expect(cbRes.headers.location).toBe('http://localhost:5173/login?oauth_error=oauth_failed');
  });

  it('rejects unverified email in Google ID token on callback', async () => {
    vi.mocked(client.discovery)
      .mockResolvedValueOnce({} as client.Configuration)
      .mockResolvedValueOnce({} as client.Configuration);
    vi.mocked(client.buildAuthorizationUrl).mockImplementationOnce((_cfg, params) => {
      const p = new URLSearchParams(params as Record<string, string>);
      return new URL(`https://accounts.google.com/o/oauth2/v2/auth?${p.toString()}`);
    });
    vi.mocked(client.authorizationCodeGrant).mockResolvedValueOnce({
      claims: () => ({
        sub: 'google-sub-unverified',
        email: 'unverified@example.com',
        email_verified: false,
        name: 'Unverified User',
      }),
    } as never);

    const app = createApp(oauthEnv, { dbClient: createMockDbClient() });
    const startRes = await request(app).get('/api/v1/auth/google');
    const stateCookie = startRes.headers['set-cookie']?.[0]?.split(';')[0] ?? '';

    const cbRes = await request(app)
      .get('/api/v1/auth/google/callback?code=auth-code&state=any')
      .set('Cookie', [stateCookie]);

    expect(cbRes.status).toBe(302);
    expect(cbRes.headers.location).toBe('http://localhost:5173/login?oauth_error=email_unverified');
  });
});

describe('AuthService.loginWithGoogle', () => {
  const sampleUser: UserRow = {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'student@nit.edu',
    password_hash: null,
    role: 'student',
    status: 'active',
    email_verified_at: new Date(),
    institution_id: null,
    institution_name: null,
    timezone: 'UTC',
    display_name: 'Aarav',
    avatar_url: null,
    profile_completion: 20,
  };

  it('rejects unverified Google email addresses', async () => {
    const service = new AuthService({} as Pool, oauthEnv, mockEmailSender);
    await expect(
      service.loginWithGoogle({
        subject: 'google-sub-1',
        email: 'student@nit.edu',
        emailVerified: false,
        displayName: 'Aarav',
      }),
    ).rejects.toThrow(/not verified/i);
  });

  it('authenticates existing Google-linked user without creating duplicates', async () => {
    const mockPool = {} as Pool;
    const service = new AuthService(mockPool, oauthEnv, mockEmailSender);
    const repo = (service as unknown as { repo: Record<string, unknown> }).repo;

    repo.findUserByOidcIdentity = vi.fn().mockResolvedValue(sampleUser);
    repo.findUserByEmail = vi.fn();
    repo.createUserWithProfile = vi.fn();
    repo.insertRefreshToken = vi.fn().mockResolvedValue('rt-id');

    const result = await service.loginWithGoogle({
      subject: 'google-sub-1',
      email: 'student@nit.edu',
      emailVerified: true,
      displayName: 'Aarav',
    });

    expect(result.user.id).toBe(sampleUser.id);
    expect(result.accessToken).toBeTruthy();
    expect(result.refreshToken).toBeTruthy();
    expect(repo.createUserWithProfile).not.toHaveBeenCalled();
  });

  it('rejects suspended accounts on Google login', async () => {
    const mockPool = {} as Pool;
    const service = new AuthService(mockPool, oauthEnv, mockEmailSender);
    const repo = (service as unknown as { repo: Record<string, unknown> }).repo;

    repo.findUserByOidcIdentity = vi.fn().mockResolvedValue({
      ...sampleUser,
      status: 'suspended',
    });

    await expect(
      service.loginWithGoogle({
        subject: 'google-sub-1',
        email: 'student@nit.edu',
        emailVerified: true,
        displayName: 'Aarav',
      }),
    ).rejects.toThrow(/suspended/i);
  });
});
