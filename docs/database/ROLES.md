# Database Roles & Least Privilege

In production, separate the **migration role** (used only by `npm run db:migrate`) from the **runtime application role** (used by the running API server).

## Example Setup SQL

```sql
-- 1. Migration role (runs DDL during release step)
CREATE ROLE skillswap_migrator WITH LOGIN PASSWORD 'STRONG_MIGRATOR_PASSWORD';
GRANT ALL PRIVILEGES ON DATABASE skillswap TO skillswap_migrator;
GRANT ALL ON SCHEMA public TO skillswap_migrator;

-- 2. Least-privilege runtime role (no DDL on public, append-only audit_logs)
CREATE ROLE skillswap_app WITH LOGIN PASSWORD 'STRONG_APP_PASSWORD';
GRANT CONNECT ON DATABASE skillswap TO skillswap_app;
GRANT USAGE ON SCHEMA public TO skillswap_app;

-- Standard DML on application tables
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO skillswap_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO skillswap_app;

-- Enforce append-only audit_logs
REVOKE UPDATE, DELETE ON TABLE audit_logs FROM skillswap_app;

-- Allow pg-boss to manage its own queue schema
CREATE SCHEMA IF NOT EXISTS pgboss AUTHORIZATION skillswap_app;
```

## Admin DB Inspector Role (Optional)
For Phase 11's read-only Admin DB Inspector, you may also configure `DATABASE_READONLY_URL` using a dedicated read-only role (`GRANT SELECT` on allow-listed tables only). If unset, the API wraps inspector queries in `BEGIN READ ONLY` transactions with strict table/column allow-listing and secret redaction.
