import path from 'node:path';
import dotenv from 'dotenv';
import { createApp } from './app.js';
import { loadEnv, redactDatabaseUrl } from './config/env.js';
import { connectWithRetry, createDbClient } from './db/client.js';
import { createSocketGateway } from './realtime/socket.js';

dotenv.config({ path: path.resolve(import.meta.dirname, '../../../.env') });
dotenv.config();

function formatStartupError(err: unknown): string {
  if (err instanceof AggregateError && err.errors.length > 0) {
    return err.errors
      .map((inner) => (inner instanceof Error ? inner.message || inner.name : String(inner)))
      .filter(Boolean)
      .join('; ');
  }
  if (err instanceof Error) {
    return err.message || err.name;
  }
  return String(err);
}

const env = loadEnv();
const googleOAuthConfigured = Boolean(
  env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.GOOGLE_REDIRECT_URI,
);

console.info(
  [
    '   \\  /   SkillSwap – Peer Learning Redefined',
    '  --*--  Snowflake API Server',
    '   /  \\',
  ].join('\n'),
);

console.info(
  JSON.stringify({
    msg: 'SkillSwap startup configuration',
    env: env.NODE_ENV,
    port: env.PORT,
    appUrl: env.APP_URL,
    corsOrigins: env.CORS_ORIGINS,
    databaseConfigured: Boolean(env.DATABASE_URL),
    jwtConfigured: Boolean(env.JWT_ACCESS_SECRET && env.JWT_REFRESH_SECRET),
    googleOAuthConfigured,
  }),
);

if (!googleOAuthConfigured) {
  console.warn(
    JSON.stringify({
      msg: 'Google OAuth is not configured; /api/v1/auth/google will return 503 OIDC_NOT_CONFIGURED until GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and GOOGLE_REDIRECT_URI are set',
    }),
  );
}

const dbClient = createDbClient(env);

try {
  await connectWithRetry(dbClient.pool, 3, 250);
  console.info(JSON.stringify({ msg: 'PostgreSQL connected', db: redactDatabaseUrl(env.DATABASE_URL) }));
} catch (err) {
  console.warn(
    JSON.stringify({
      msg: 'PostgreSQL unavailable at startup; /health/ready and /api/v1/health will report database down until reachable',
      error: formatStartupError(err),
    }),
  );
}

const app = createApp(env, { dbClient });

const server = app.listen(env.PORT, () => {
  console.info(
    JSON.stringify({
      msg: 'SkillSwap API listening',
      port: env.PORT,
      env: env.NODE_ENV,
      db: redactDatabaseUrl(env.DATABASE_URL),
    }),
  );
});

const socketGateway = createSocketGateway(server, dbClient.pool, env);
const notifService = app.get('notificationService') as
  | { attachSocketGateway: (g: typeof socketGateway) => void }
  | undefined;
notifService?.attachSocketGateway(socketGateway);

function shutdown(signal: string): void {
  console.info(JSON.stringify({ msg: `Received ${signal}, shutting down gracefully` }));
  void socketGateway.close().finally(() => {
    server.close(async () => {
      await dbClient.close().catch(() => undefined);
      process.exit(0);
    });
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
