import { z } from 'zod';

const PLACEHOLDER_PATTERNS = [
  'replace-with',
  'changeme',
  'placeholder',
  'example',
  'your-secret',
  'dev_password',
];

function looksLikePlaceholder(value: string): boolean {
  const lower = value.toLowerCase();
  return PLACEHOLDER_PATTERNS.some((pattern) => lower.includes(pattern));
}

function isLocalHostname(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
}

const optionalNonEmptyString = z.preprocess(
  (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
  z.string().trim().optional(),
);

const optionalUrlString = z.preprocess(
  (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
  z.string().trim().url('GOOGLE_REDIRECT_URI must be a valid URL').optional(),
);

const rawEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  CORS_ORIGIN: z.string().min(1).default('http://localhost:5173'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),

  DB_MODE: z.enum(['url', 'parts']).default('url'),
  DATABASE_URL: z.string().optional(),
  DB_HOST: z.string().optional(),
  DB_PORT: z.coerce.number().int().min(1).max(65535).default(5432),
  DB_NAME: z.string().optional(),
  DB_USER: z.string().optional(),
  DB_PASSWORD: z.string().optional(),
  DB_SSL: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  DB_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
  DB_CONNECT_TIMEOUT_MS: z.coerce.number().int().min(500).max(60000).default(5000),
  DB_STATEMENT_TIMEOUT_MS: z.coerce.number().int().min(500).max(120000).default(10000),

  JWT_ACCESS_SECRET: z.string().min(16, 'JWT_ACCESS_SECRET must be at least 16 characters'),
  JWT_REFRESH_SECRET: z.string().min(16, 'JWT_REFRESH_SECRET must be at least 16 characters'),

  SMTP_HOST: z.string().default('localhost'),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(1025),
  SMTP_FROM: z.string().email().default('no-reply@skillswap.local'),

  APP_URL: z.string().url().default('http://localhost:5173'),
  COOKIE_SAME_SITE: z.enum(['lax', 'none']).default('lax'),
  UPLOAD_DIR: z.string().min(1).default('./uploads'),
  GOOGLE_CLIENT_ID: optionalNonEmptyString,
  GOOGLE_CLIENT_SECRET: optionalNonEmptyString,
  GOOGLE_REDIRECT_URI: optionalUrlString,
});

export interface AppEnv {
  NODE_ENV: 'development' | 'test' | 'production';
  PORT: number;
  CORS_ORIGINS: string[];
  LOG_LEVEL: 'fatal' | 'error' | 'warn' | 'info' | 'debug' | 'trace' | 'silent';
  DB_MODE: 'url' | 'parts';
  DATABASE_URL: string;
  DB_SSL: boolean;
  DB_POOL_MAX: number;
  DB_CONNECT_TIMEOUT_MS: number;
  DB_STATEMENT_TIMEOUT_MS: number;
  JWT_ACCESS_SECRET: string;
  JWT_REFRESH_SECRET: string;
  SMTP_HOST: string;
  SMTP_PORT: number;
  SMTP_FROM: string;
  APP_URL: string;
  COOKIE_SAME_SITE: 'lax' | 'none';
  UPLOAD_DIR: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GOOGLE_REDIRECT_URI?: string;
}

export function redactDatabaseUrl(urlString: string): string {
  try {
    const parsed = new URL(urlString);
    if (parsed.password) {
      parsed.password = '***';
    }
    return parsed.toString();
  } catch {
    return urlString.replace(/:([^:@/]+)@/, ':***@');
  }
}

export function redactSecrets(input: string, secrets: string[]): string {
  let output = input;
  for (const secret of secrets) {
    if (secret && secret.length >= 4) {
      output = output.split(secret).join('***');
    }
  }
  return output.replace(/(postgres(?:ql)?:\/\/[^:]+:)([^@]+)(@)/gi, '$1***$3');
}

export function parseEnv(raw: Record<string, string | undefined>): AppEnv {
  const result = rawEnvSchema.safeParse(raw);
  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${issues}`);
  }

  const data = result.data;
  let resolvedDatabaseUrl = '';
  let resolvedHost = '';
  let resolvedPassword = '';
  let resolvedSsl = Boolean(data.DB_SSL);

  if (data.DB_MODE === 'url') {
    if (!data.DATABASE_URL || data.DATABASE_URL.trim().length === 0) {
      throw new Error('Invalid environment configuration: DATABASE_URL is required when DB_MODE=url');
    }
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(data.DATABASE_URL);
    } catch {
      throw new Error('Invalid environment configuration: DATABASE_URL must be a valid URL');
    }
    if (!parsedUrl.protocol.startsWith('postgres')) {
      throw new Error(
        'Invalid environment configuration: DATABASE_URL must use postgresql:// or postgres://',
      );
    }
    resolvedHost = parsedUrl.hostname;
    resolvedPassword = decodeURIComponent(parsedUrl.password);
    resolvedDatabaseUrl = data.DATABASE_URL;
    if (parsedUrl.searchParams.get('sslmode') === 'require') {
      resolvedSsl = true;
    }
  } else {
    const missing: string[] = [];
    if (!data.DB_HOST) missing.push('DB_HOST');
    if (!data.DB_NAME) missing.push('DB_NAME');
    if (!data.DB_USER) missing.push('DB_USER');
    if (!data.DB_PASSWORD) missing.push('DB_PASSWORD');
    if (missing.length > 0) {
      throw new Error(
        `Invalid environment configuration: ${missing.join(', ')} required when DB_MODE=parts`,
      );
    }
    resolvedHost = data.DB_HOST!;
    resolvedPassword = data.DB_PASSWORD!;
    const encodedUser = encodeURIComponent(data.DB_USER!);
    const encodedPass = encodeURIComponent(data.DB_PASSWORD!);
    const sslQuery = resolvedSsl ? '?sslmode=require' : '';
    resolvedDatabaseUrl = `postgresql://${encodedUser}:${encodedPass}@${data.DB_HOST}:${data.DB_PORT}/${data.DB_NAME}${sslQuery}`;
  }

  if (data.NODE_ENV === 'production') {
    if (
      looksLikePlaceholder(data.JWT_ACCESS_SECRET) ||
      looksLikePlaceholder(data.JWT_REFRESH_SECRET)
    ) {
      throw new Error(
        'Production configuration error: JWT secrets must not use placeholder values',
      );
    }
    if (data.JWT_ACCESS_SECRET === data.JWT_REFRESH_SECRET) {
      throw new Error(
        'Production configuration error: JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must differ',
      );
    }
    if (data.CORS_ORIGIN.split(',').some((origin) => origin.trim() === '*')) {
      throw new Error(
        'Production configuration error: CORS_ORIGIN cannot use wildcard "*" with credentialed cookies',
      );
    }
    if (resolvedPassword && looksLikePlaceholder(resolvedPassword)) {
      throw new Error(
        'Production configuration error: Database password must not use placeholder values',
      );
    }
    if (!isLocalHostname(resolvedHost) && !resolvedSsl) {
      throw new Error(
        'Production configuration error: SSL must be enabled for non-local PostgreSQL hosts',
      );
    }
  }

  const hasGoogleId = Boolean(data.GOOGLE_CLIENT_ID);
  const hasGoogleSecret = Boolean(data.GOOGLE_CLIENT_SECRET);
  if (hasGoogleId !== hasGoogleSecret) {
    throw new Error(
      'Google OAuth configuration error: GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must both be set',
    );
  }
  if (hasGoogleId && !data.GOOGLE_REDIRECT_URI) {
    throw new Error(
      'Google OAuth configuration error: GOOGLE_REDIRECT_URI is required when Google OAuth is enabled',
    );
  }

  const corsOrigins = data.CORS_ORIGIN.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return {
    NODE_ENV: data.NODE_ENV,
    PORT: data.PORT,
    CORS_ORIGINS: corsOrigins,
    LOG_LEVEL: data.LOG_LEVEL,
    DB_MODE: data.DB_MODE,
    DATABASE_URL: resolvedDatabaseUrl,
    DB_SSL: resolvedSsl,
    DB_POOL_MAX: data.DB_POOL_MAX,
    DB_CONNECT_TIMEOUT_MS: data.DB_CONNECT_TIMEOUT_MS,
    DB_STATEMENT_TIMEOUT_MS: data.DB_STATEMENT_TIMEOUT_MS,
    JWT_ACCESS_SECRET: data.JWT_ACCESS_SECRET,
    JWT_REFRESH_SECRET: data.JWT_REFRESH_SECRET,
    SMTP_HOST: data.SMTP_HOST,
    SMTP_PORT: data.SMTP_PORT,
    SMTP_FROM: data.SMTP_FROM,
    APP_URL: data.APP_URL,
    COOKIE_SAME_SITE: data.COOKIE_SAME_SITE,
    UPLOAD_DIR: data.UPLOAD_DIR,
    GOOGLE_CLIENT_ID: data.GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET: data.GOOGLE_CLIENT_SECRET,
    GOOGLE_REDIRECT_URI: data.GOOGLE_REDIRECT_URI,
  };
}

export function loadEnv(): AppEnv {
  return parseEnv(process.env);
}
