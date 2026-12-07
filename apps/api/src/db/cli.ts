import path from 'node:path';
import dotenv from 'dotenv';
import { loadEnv, redactDatabaseUrl } from '../config/env.js';
import { createDbClient } from './client.js';
import { checkRequiredExtensions, getMigrationStatus, runMigrations } from './migrator.js';
import { seedDemoData } from './seed/demo.js';

dotenv.config({ path: path.resolve(import.meta.dirname, '../../../../.env') });
dotenv.config();

const command = process.argv[2];

async function run(): Promise<void> {
  const env = loadEnv();

  if (command === 'seed:demo' && env.NODE_ENV === 'production') {
    console.error('Refusing to run db:seed:demo in production.');
    process.exit(1);
  }

  const dbClient = createDbClient(env);

  try {
    if (command === 'check') {
      const status = await dbClient.checkConnection();
      if (!status.up) {
        console.error(
          JSON.stringify({
            status: 'down',
            database: redactDatabaseUrl(env.DATABASE_URL),
          }),
        );
        process.exit(1);
      }
      const exts = await checkRequiredExtensions(dbClient.pool);
      const migStatus = await getMigrationStatus(dbClient.pool);
      console.info(
        JSON.stringify({
          status: exts.ok ? 'ok' : 'missing_extensions',
          database: redactDatabaseUrl(env.DATABASE_URL),
          latencyMs: status.latencyMs,
          missingExtensions: exts.missing,
          appliedMigrations: migStatus.applied.length,
          pendingMigrations: migStatus.pending.length,
        }),
      );
      if (!exts.ok) process.exit(1);
      return;
    }

    if (command === 'migrate') {
      const result = await runMigrations(dbClient.pool);
      console.info(
        JSON.stringify({
          command: 'migrate',
          appliedNow: result.appliedNow,
          totalApplied: result.totalApplied,
        }),
      );
      return;
    }

    if (command === 'status') {
      const status = await getMigrationStatus(dbClient.pool);
      console.info(JSON.stringify(status, null, 2));
      return;
    }

    if (command === 'seed:demo') {
      const summary = await seedDemoData(dbClient.pool);
      console.info(JSON.stringify({ command: 'seed:demo', ...summary }));
      return;
    }

    console.error(`Unknown db command: ${command ?? '(none)'}`);
    process.exit(1);
  } finally {
    await dbClient.close();
  }
}

run().catch((err: unknown) => {
  console.error('Database CLI error:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
