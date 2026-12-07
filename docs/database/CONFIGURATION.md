# Database Configuration (Option A & Option B)

## Compatibility Statement
SkillSwap supports **PostgreSQL 14+** providers (local Docker Postgres 16, Supabase, Neon, Railway, AWS RDS, or self-hosted PostgreSQL).
**MySQL and MongoDB are NOT supported**, because SkillSwap relies on PostgreSQL-specific capabilities:
- `tstzrange` + `EXCLUDE USING gist` (`btree_gist`) for atomic double-booking prevention.
- `pg_trgm` GIN indexes for typo-tolerant search.
- `citext` for case-insensitive unique emails.

Required extensions (verified by `npm run db:check`): `pgcrypto`, `pg_trgm`, `citext`, `btree_gist`.

---

## Option A — Recommended / Automatic (Local Docker)
1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
   The defaults (`DB_MODE=url`, `DATABASE_URL=postgresql://skillswap:skillswap_dev_password@localhost:5432/skillswap`) match `docker-compose.yml`.
2. Start PostgreSQL 16 and Mailpit:
   ```bash
   docker compose up -d
   ```
3. Apply migrations, check status, and optionally seed demo data:
   ```bash
   npm run db:migrate
   npm run db:check
   npm run db:seed:demo
   ```

---

## Option B — Manual Configuration (Any PostgreSQL Provider)
All database settings are environment-driven and validated with Zod at startup (`apps/api/src/config/env.ts`):

| Variable | Mode | Description |
|---|---|---|
| `DB_MODE` | Both | `url` (default) or `parts` |
| `DATABASE_URL` | `url` | Full `postgresql://user:pass@host:5432/db?sslmode=require` |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_SSL` | `parts` | Individual connection fields |
| `DB_POOL_MAX` | Both | Max pool connections (default `10`) |
| `DB_CONNECT_TIMEOUT_MS` | Both | Connect timeout in ms (default `5000`) |
| `DB_STATEMENT_TIMEOUT_MS` | Both | Statement timeout in ms (default `10000`) |

### Production Safety Guards
In `NODE_ENV=production`, the API refuses to boot if:
- `DATABASE_URL` / parts are missing or use placeholder passwords.
- `JWT_ACCESS_SECRET` or `JWT_REFRESH_SECRET` use placeholder values.
- SSL (`DB_SSL=true` or `sslmode=require`) is disabled for any non-local host.

### Failure Handling & Secret Redaction
- Passwords in connection strings are redacted via `redactDatabaseUrl` and `redactSecrets` in all startup logs, pool error listeners, and `db_error_log`.
- Startup connection uses exponential backoff (`connectWithRetry`).
- If PostgreSQL becomes unreachable, `GET /health/ready` returns `503 DB_UNAVAILABLE` and recovers automatically once PostgreSQL returns.
