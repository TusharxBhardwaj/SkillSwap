# Security Audit — SkillSwap (OWASP Top 10 & ASVS-L1)

> **Status:** Phase 12 audit based on real static checks, automated Vitest security/RBAC suites, `npm audit --omit=dev`, and production bundle scanning.

## 1. Automated Security Verification Matrix

| Control Area | Verification Evidence | Status |
|---|---|---|
| **Broken Access Control (A01)** | `admin-rbac.test.ts` sweeps all `/api/v1/admin/*` endpoints across unauthenticated (`401`), student (`403`), and moderator (`403` on admin-only routes). `groups.test.ts` verifies 15 permission-matrix cells. `socket-chat.test.ts` proves IDOR `conversation:join` rejection. | **Passed** |
| **Cryptographic Failures (A02)** | Argon2id password hashing (`auth-crypto.test.ts`), SHA-256 hashed single-use email/reset tokens, `httpOnly` rotating refresh cookies, access JWT kept in memory only (never `localStorage`), secret redaction in logs (`env.test.ts`, `db-plumbing.test.ts`). | **Passed** |
| **Injection (A03)** | Parameterised `pg` queries everywhere; `search.ranking.ts` escapes/splits highlights without `dangerouslySetInnerHTML`; `dbInspector.ts` enforces strict table/column allow-list (`users;DROP` → `400`, `refresh_tokens` → `403`). | **Passed** |
| **Authentication & JWT (A07)** | `security-hardening.test.ts` verifies `alg: none` and expired JWT rejection; `auth-security.test.ts` verifies CSRF `X-Requested-With` enforcement on `/refresh` & `/logout`; refresh token reuse revokes entire `family_id`. | **Passed** |
| **Security Misconfiguration (A05)** | `security-hardening.test.ts` verifies Helmet CSP, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, hidden `X-Powered-By`, and `403 CORS_FORBIDDEN` for disallowed origins. | **Passed** |
| **File Upload Abuse (A04/A08)** | `security-hardening.test.ts` verifies `LocalDiskStorage` rejects non-image / polyglot (`%PDF-1.4`) buffers via `sharp` metadata validation, and `sharp` re-encodes avatars to 256×256 WebP stripping EXIF. | **Passed** |
| **Frontend Secret Scan** | `Select-String` on `apps/web/dist/assets/*.js` for `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `DATABASE_URL`, `skillswap_dev_password`. | **0 matches** |

## 2. Dependency Audit (`npm audit --omit=dev`)

Observed output from `npm audit --omit=dev` (2026-12-01):
- **Total:** `7 vulnerabilities (2 moderate, 5 high)` in transitive/major-pinned dependencies:
  - `drizzle-orm <0.45.2` (high — breaking upgrade to `0.45.4`; SkillSwap uses parameterised `pg` queries in repositories rather than dynamic Drizzle identifier interpolation).
  - `nodemailer <=10.1.3` (high — breaking upgrade to `10.6.2`; SkillSwap uses fixed `SMTP_HOST`/`SMTP_PORT` and escapes HTML fields in `email.ts`).
  - `react-router / react-router-dom 6.x` (moderate — breaking upgrade to `7.x`; SkillSwap is a client-side SPA without SSR hydration).
  - `sharp <=0.35.5-rc.1` (high — breaking upgrade to `0.35.6`; mitigated by 5MB upload limit and JPEG/PNG/WebP format allow-list).
  - `zod <4.6.6` (high — breaking upgrade to `4.6.7`; mitigated by explicit `.max()` length bounds on all schemas and `1mb` JSON body limit).
- **Plan:** Track major-version upgrades (`zod` v4, `react-router` v7, `drizzle-orm` 0.45+, `nodemailer` 10+, `sharp` 0.35+) in a dedicated dependency-upgrade PR with full regression testing.

## 3. Items Requiring Live PostgreSQL / Running Stack
- Live PostgreSQL concurrent double-booking race test (`db.integration.test.ts`) and full end-to-end Playwright journey against running API + Postgres + Mailpit are **not verified locally** (no Docker/PostgreSQL daemon installed on this machine; enabled automatically in GitHub Actions CI).
