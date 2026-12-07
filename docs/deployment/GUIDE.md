# SkillSwap — Production Deployment Guide

This guide covers deploying **SkillSwap – Peer Learning Redefined** using:
- **Frontend (`apps/web`):** Vercel (`vercel.json`)
- **Backend (`apps/api`):** Render (`render.yaml`) or container runtime (`Dockerfile`)
- **Database:** Managed PostgreSQL 16 (Neon, Supabase, or Render Postgres) with SSL enabled

---

## 1. Production Environment Guards (`NODE_ENV=production`)

`apps/api/src/config/env.ts` enforces the following fail-fast checks on startup when `NODE_ENV=production`:
1. **No placeholder secrets:** `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and the database password must not contain placeholder tokens (`replace`, `changeme`, `dev-secret`, `example`, `password`).
2. **Distinct JWT secrets:** `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` must not be identical.
3. **Database SSL required:** Any non-local database host (`!isLocalHostname(host)`) must have `DB_SSL=true` or `?sslmode=require` in `DATABASE_URL`.
4. **No wildcard CORS:** `CORS_ORIGIN` cannot contain `*` because refresh cookies use `credentials: true`.
5. **Secure cookies:** `AuthController` automatically sets `HttpOnly`, `Secure` (when `NODE_ENV=production` or `COOKIE_SAME_SITE=none`), and `SameSite` (`COOKIE_SAME_SITE=none` for cross-origin Vercel ↔ Render deployments).
6. **Demo seeding blocked:** `npm run db:seed:demo` refuses to run when `NODE_ENV=production`.

---

## 2. Database Setup & Migrations (Neon / Supabase / Render Postgres)

1. Provision a PostgreSQL 16 database and copy the pooled/direct connection string with `?sslmode=require`.
2. Run migrations from CI or a one-off job:
   ```bash
   DATABASE_URL="postgresql://..." DB_SSL=true npm run db:migrate
   ```
3. Verify schema & connectivity:
   ```bash
   DATABASE_URL="postgresql://..." DB_SSL=true npm run db:check
   ```

---

## 3. Backend Deployment (Render via `render.yaml`)

1. Connect the repository to Render using the root `render.yaml` Blueprint.
2. Configure the secret environment variables (`sync: false` in `render.yaml`):
   - `DATABASE_URL`: PostgreSQL 16 connection URI (`?sslmode=require`)
   - `JWT_ACCESS_SECRET`: 32+ random bytes (e.g. `openssl rand -base64 48`)
   - `JWT_REFRESH_SECRET`: 32+ different random bytes
   - `CORS_ORIGIN`: Exact Vercel origin, e.g. `https://skillswap.vercel.app`
   - `APP_URL`: Exact Vercel origin, e.g. `https://skillswap.vercel.app`
3. Render builds `@skillswap/shared` and `@skillswap/api`, starts `node apps/api/dist/server.js`, and probes `/health`.

---

## 4. Frontend Deployment (Vercel via `vercel.json`)

1. Import the repository in Vercel with Root Directory set to `.` (monorepo root) — `vercel.json` configures `installCommand`, `buildCommand`, `outputDirectory` (`apps/web/dist`), SPA rewrites, and security headers.
2. Set Vercel Environment Variables:
   - `VITE_API_URL`: `https://<your-render-service>.onrender.com/api/v1`
   - `VITE_SOCKET_URL`: `https://<your-render-service>.onrender.com`
3. Deploy and verify security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`) and SPA client-side routing (`/discover`, `/matches`, `/admin`).

---

## 5. Container Deployment (`Dockerfile`)

The root `Dockerfile` uses a multi-stage `node:20-slim` build and runs as the non-root `node` user on port `4000` with a built-in `/health` `HEALTHCHECK`.

```bash
docker build -t skillswap-api:latest .
docker run --rm -p 4000:4000 \
  -e NODE_ENV=production \
  -e DB_MODE=url \
  -e DATABASE_URL="postgresql://user:pass@db.example.com:5432/skillswap?sslmode=require" \
  -e DB_SSL=true \
  -e JWT_ACCESS_SECRET="$(openssl rand -base64 48)" \
  -e JWT_REFRESH_SECRET="$(openssl rand -base64 48)" \
  -e CORS_ORIGIN="https://skillswap.vercel.app" \
  -e APP_URL="https://skillswap.vercel.app" \
  -e COOKIE_SAME_SITE=none \
  skillswap-api:latest
```

---

## 6. Post-Deploy Smoke Check (`npm run smoke`)

Run `scripts/smoke.mjs` against the deployed API and Web URLs:

```bash
API_URL=https://<your-render-service>.onrender.com \
WEB_URL=https://<your-vercel-app>.vercel.app \
npm run smoke
```

The smoke script verifies:
- `GET /health` returns `200` with `status: 'ok'` and `X-Request-Id`
- `GET /health/ready` returns `200` with `status: 'ready'` and `database: 'up'` (DB connectivity verified)
- `GET /api/v1/auth/me` unauthenticated returns `401`
- `GET /api/v1/admin/overview` unauthenticated returns `401`
- `GET $WEB_URL/` returns `200` HTML

---

## 7. Backup & Restore Runbook (`pg_dump` / `pg_restore`)

### Create a compressed custom-format backup
```bash
pg_dump "$DATABASE_URL" --format=custom --no-owner --no-acl --file="skillswap_$(date +%Y%m%d_%H%M%S).dump"
```

### Restore into a target database
```bash
pg_restore --dbname="$TARGET_DATABASE_URL" --clean --if-exists --no-owner --no-acl skillswap_YYYYMMDD_HHMMSS.dump
```

### Verify row counts after restore
```bash
psql "$TARGET_DATABASE_URL" -c "SELECT count(*) AS users FROM users; SELECT count(*) AS skills FROM skills; SELECT count(*) AS sessions FROM learning_sessions;"
```

> **Local Environment Note:** `docker`, `pg_dump`, and `pg_restore` were not installed on the local development machine during Phase 13, so container build and backup/restore execution should be rehearsed in a Docker/PostgreSQL-enabled environment prior to first production cutover.
