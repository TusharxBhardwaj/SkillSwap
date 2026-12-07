# Database Migrations

SkillSwap uses **forward-only SQL migrations** stored in `apps/api/src/db/migrations/` alongside the Drizzle schema in `apps/api/src/db/schema.ts`.

## Commands
- `npm run db:migrate` — Applies all pending `.sql` migrations in lexical order inside individual transactions and records their SHA-256 checksums in `schema_migrations`.
- `npm run db:status` — Lists applied migrations (with checksums and timestamps) and pending migrations.
- `npm run db:check` — Verifies connectivity, latency, required PostgreSQL extensions, and migration state.
- `npm run db:seed:demo` — Seeds deterministic institutions, 80 skills across 8 categories, and 30 clearly marked `[DEMO ACCOUNT]` students. Refuses to run when `NODE_ENV=production`.

## Checksum Drift Protection
Never edit an already-applied migration file. On every `db:migrate` run, the runner computes the SHA-256 checksum of each applied file and aborts if it differs from the checksum stored in `schema_migrations`.

## Rollback Strategy
Forward-only migrations do not execute automatic `down` scripts in production:
1. For schema fixes, create a new numbered corrective migration (e.g. `0002_fix_...sql`).
2. For emergency rollbacks, restore from the latest PostgreSQL backup / point-in-time snapshot.
