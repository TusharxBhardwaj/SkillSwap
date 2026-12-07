# Phase 0 Review — Contradictions, Missing Details & Risky Assumptions

This document captures gaps, environment mismatches, and architectural questions identified during Phase 0 before writing application code.

---

## 1. Local Environment Findings (Observed)
During Phase 0 toolchain verification on `d:\Tushar\PROJECTS\SkillSwap`:
- **Node.js:** `v24.15.0` (Blueprint specifies Node 20 LTS)
- **npm:** `11.12.1`
- **Git:** `2.49.0.windows.1`
- **Docker:** **Not found** (`docker` is not recognized in PowerShell)

### Impact & Proposed Resolution
- **Docker missing:** `docker compose up -d` (Postgres 16 + Mailpit) will fail in Phase 1 unless Docker Desktop is installed and running, OR we configure Option B (a local PostgreSQL 16 Windows installation or hosted Neon/Supabase dev database + Mailpit binary / Ethereal SMTP).
  - **Question 1:** Will you install Docker Desktop before Phase 1, or should Phase 1 also document/support a native Windows Postgres + Mailpit binary fallback?
- **Node 24 vs Node 20 LTS:** Native addons (`argon2`, `sharp`) may require prebuilt binaries or C++ build tools on Windows if Node 24 lacks prebuilds.
  - **Question 2:** Should `.nvmrc` and `engines.node` specify `>=20.0.0` (so Node 24 works without warnings) while targeting Node 20 LTS in CI/Docker?

---

## 2. Architectural Contradictions & Missing Details

### 2.1 Cross-Site Refresh Cookies (Vercel + Render)
- **Issue:** The frontend target is Vercel (`*.vercel.app`) and the API target is Render (`*.onrender.com`). These are different registrable domains (even worse: `.vercel.app` and `.onrender.com` are on the Public Suffix List). `SameSite=Lax` cookies are **not** sent on cross-site XHR/fetch requests, and `SameSite=None; Secure` can be blocked by browser third-party cookie policies.
- **Proposed Resolution:** Recommend a custom domain with subdomains (`app.example.com` and `api.example.com`) so `SameSite=Lax` works natively. Support `COOKIE_SAME_SITE=lax|none` via env var for testing separate domains, paired with a mandatory custom header (`X-Requested-With` or `X-CSRF-Token`) on cookie-authenticated endpoints.

### 2.2 `pg-boss` Privileges vs. Least-Privilege Runtime Role
- **Issue:** Phase 3 requires revoking `UPDATE`/`DELETE` on `audit_logs` from the runtime role and keeping DDL out of runtime. However, `pg-boss` by default creates its `pgboss` schema and tables on startup.
- **Proposed Resolution:** Create the `pgboss` schema during migrations (migration role) or grant the runtime role DML/DDL strictly within the `pgboss` schema while keeping `public` schema DDL-free and `audit_logs` append-only (`INSERT, SELECT` only).

### 2.3 Avatar Storage on Ephemeral Hosting (Render)
- **Issue:** Phase 4 specifies storing avatars on local disk in dev via a swappable storage interface. Render's free tier has an ephemeral filesystem, meaning uploaded avatars would disappear on every deploy/restart.
- **Proposed Resolution:** Implement `StorageProvider` interface with `LocalDiskStorage` for dev/test and `S3CompatibleStorage` (works with Supabase Storage / Cloudflare R2 / AWS S3) for production.

### 2.4 Group Session Capacity & Busy Slots
- **Issue:** Phase 3's `sessions` table omits `capacity`, while Phase 9 adds group sessions with a capacity limit and notes "add capacity column to sessions via migration if absent".
- **Proposed Resolution:** Include `capacity integer null` (with `CHECK (capacity IS NULL OR capacity >= 2)`) in the initial Phase 3 migration so the schema is clean from day one.

### 2.5 Double-Blind Reviews Visibility
- **Issue:** Phase 10 introduces a "double-blind" rule (reviews visible only after both participants submit or after 7 days), which is not explicitly represented in the Phase 3 `reviews` table.
- **Proposed Resolution:** Enforce visibility dynamically in the `reviews` query/service (`reviewer_id = currentUser OR peer_review_exists OR session_completed_at < now() - interval '7 days'`) without needing mutable state, or add a `published_at` timestamp if caching is desired.

### 2.6 Optional Read-Only DB Role for Admin DB Inspector
- **Issue:** Phase 11 mentions using a read-only DB role "if available" for `/api/v1/admin/db/*`.
- **Proposed Resolution:** Support an optional `DATABASE_READONLY_URL` env var; when unset, execute inspector queries inside `BEGIN READ ONLY` transactions using the standard pool, alongside the strict table/column allow-list and redaction.

### 2.7 Repository License
- **Issue:** Phase 14 requires a `LICENSE` file and states "(ask me which)".
- **Question 3:** Which open-source license would you like for SkillSwap (e.g., **MIT**, **Apache-2.0**, or keep it **All Rights Reserved**)?
