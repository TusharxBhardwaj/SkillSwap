import { describe, expect, it } from 'vitest';
import { parseEnv, redactDatabaseUrl, redactSecrets } from '../src/config/env.js';

const baseEnv = {
  NODE_ENV: 'development',
  PORT: '4000',
  CORS_ORIGIN: 'http://localhost:5173',
  DB_MODE: 'url',
  DATABASE_URL: 'postgresql://skillswap:secretpass@localhost:5432/skillswap',
  JWT_ACCESS_SECRET: 'valid-test-access-secret-123456',
  JWT_REFRESH_SECRET: 'valid-test-refresh-secret-123456',
};

describe('env configuration loader', () => {
  it('parses valid url mode configuration', () => {
    const parsed = parseEnv(baseEnv);
    expect(parsed.PORT).toBe(4000);
    expect(parsed.CORS_ORIGINS).toEqual(['http://localhost:5173']);
    expect(parsed.DB_MODE).toBe('url');
  });

  it('parses valid parts mode configuration', () => {
    const parsed = parseEnv({
      ...baseEnv,
      DB_MODE: 'parts',
      DATABASE_URL: undefined,
      DB_HOST: 'db.example.com',
      DB_PORT: '5432',
      DB_NAME: 'skillswap',
      DB_USER: 'appuser',
      DB_PASSWORD: 'strongpassword',
      DB_SSL: 'true',
    });
    expect(parsed.DATABASE_URL).toBe(
      'postgresql://appuser:strongpassword@db.example.com:5432/skillswap?sslmode=require',
    );
    expect(parsed.DB_SSL).toBe(true);
  });

  it('throws when DATABASE_URL is missing in url mode', () => {
    expect(() =>
      parseEnv({
        ...baseEnv,
        DATABASE_URL: undefined,
      }),
    ).toThrow(/DATABASE_URL is required/);
  });

  it('throws when required parts are missing in parts mode', () => {
    expect(() =>
      parseEnv({
        ...baseEnv,
        DB_MODE: 'parts',
        DATABASE_URL: undefined,
        DB_HOST: 'localhost',
      }),
    ).toThrow(/DB_NAME, DB_USER, DB_PASSWORD required/);
  });

  it('rejects placeholder secrets in production', () => {
    expect(() =>
      parseEnv({
        ...baseEnv,
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://user:strongpass@db.neon.tech:5432/app?sslmode=require',
        JWT_ACCESS_SECRET: 'replace-with-local-dev-access-secret-32chars',
      }),
    ).toThrow(/placeholder/i);
  });

  it('requires SSL for non-local hosts in production', () => {
    expect(() =>
      parseEnv({
        ...baseEnv,
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://user:strongpass@db.neon.tech:5432/app',
        DB_SSL: 'false',
      }),
    ).toThrow(/SSL must be enabled/);
  });

  it('rejects identical JWT secrets and wildcard CORS in production', () => {
    expect(() =>
      parseEnv({
        ...baseEnv,
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://user:strongpass@db.neon.tech:5432/app?sslmode=require',
        JWT_ACCESS_SECRET: 'same-strong-secret-value-at-least-32-chars',
        JWT_REFRESH_SECRET: 'same-strong-secret-value-at-least-32-chars',
      }),
    ).toThrow(/must differ/);

    expect(() =>
      parseEnv({
        ...baseEnv,
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://user:strongpass@db.neon.tech:5432/app?sslmode=require',
        CORS_ORIGIN: '*',
      }),
    ).toThrow(/wildcard/);
  });

  it('redacts passwords in database URLs and arbitrary strings', () => {
    expect(redactDatabaseUrl('postgresql://skillswap:supersecret@localhost:5432/skillswap')).toBe(
      'postgresql://skillswap:***@localhost:5432/skillswap',
    );

    expect(
      redactSecrets('Failed connecting with my-secret-token to postgres://u:pw@host/db', [
        'my-secret-token',
      ]),
    ).toBe('Failed connecting with *** to postgres://u:***@host/db');
  });

  it('normalizes empty Google OAuth strings and rejects partial Google OAuth configuration', () => {
    const emptyOauth = parseEnv({
      ...baseEnv,
      GOOGLE_CLIENT_ID: '',
      GOOGLE_CLIENT_SECRET: '',
      GOOGLE_REDIRECT_URI: 'http://localhost:4000/api/v1/auth/google/callback',
    });
    expect(emptyOauth.GOOGLE_CLIENT_ID).toBeUndefined();
    expect(emptyOauth.GOOGLE_CLIENT_SECRET).toBeUndefined();

    expect(() =>
      parseEnv({
        ...baseEnv,
        GOOGLE_CLIENT_ID: 'client-id-only',
        GOOGLE_CLIENT_SECRET: '',
      }),
    ).toThrow(/GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must both be set/);
  });
});
