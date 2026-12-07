# `apps/api/src/modules/admin`

Role-guarded administration & moderation dashboard, analytics, system health, and read-only allow-listed DB inspector.

## RBAC Permission Map (`admin.permissions.ts`)
- **Admin:** All permissions (`users:*`, `reports:*`, `skills:manage`, `analytics:read`, `activity:read`, `system:health`, `db:inspect`).
- **Moderator:** `users:read`, `users:status`, `reports:read`, `reports:resolve`, `skills:manage`, `activity:read`.
- **Student:** None (`403 FORBIDDEN` on all `/api/v1/admin/*` routes).

## DB Inspector Security (`dbInspector.ts`)
- Strict table and column allow-list (never exposes `password_hash`, `token_hash`, `messages.body`, `refresh_tokens`, or `email_tokens`).
- Executes inside `BEGIN READ ONLY` transactions; no raw SQL accepted; every access is written to `audit_logs`.
