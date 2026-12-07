# SkillSwap – Peer Learning Redefined: Technical Report

## 1. Executive Summary

**SkillSwap – Peer Learning Redefined** is a full-stack, peer-to-peer skill-exchange platform designed for university students. It pairs an editorial, high-craft React frontend (`apps/web`) with a modular TypeScript/Express API (`apps/api`), PostgreSQL 16 + Drizzle ORM persistence, Socket.IO real-time messaging/presence, and a shared Zod contract workspace (`packages/shared`).

---

## 2. System Architecture

### 2.1 Monorepo Workspaces
- **`packages/shared`**: Shared Zod schemas, API response types, constants, and validation utilities consumed by both frontend and backend.
- **`apps/api`**: Express 4 HTTP API, Socket.IO gateway (`apps/api/src/realtime/socket.ts`), Drizzle ORM schema & SQL migrations (`apps/api/src/db/migrations/0001_initial_schema.sql`), `pg-boss` background job queue, and 14 domain modules (`admin`, `auth`, `chat`, `connections`, `discovery`, `groups`, `matching`, `notifications`, `reports`, `reviews`, `search`, `sessions`, `skills`, `users`).
- **`apps/web`**: React 18 + Vite 5 + React Router v6 SPA implementing "The Exchange" design system (`apps/web/src/design-system/`), self-hosted Inter & JetBrains Mono fonts, light/dark CSS tokens, and lazy-loaded feature routes across 14 feature modules (`admin`, `auth`, `chat`, `design`, `discovery`, `errors`, `groups`, `landing`, `matches`, `notifications`, `profile`, `search`, `sessions`, `skills`).

### 2.2 Architecture Decisions (ADRs)
All core architectural choices are recorded under `docs/adr/`:
- `0001-database-choice.md`: PostgreSQL 16 + Drizzle ORM (GiST exclusion constraints, `pg_trgm`, `tsvector`).
- `0002-backend-framework.md`: Express 4 + TypeScript modular router architecture.
- `0003-auth-strategy.md`: Argon2id password hashing, short-lived JWT access tokens, rotating `HttpOnly` refresh cookies with reuse detection, and Google OIDC support.
- `0004-realtime-approach.md`: Socket.IO with JWT handshake verification, multi-tab user rooms, typing indicators, and delivery/read receipts.
- `0005-search-approach.md`: PostgreSQL `pg_trgm` + `tsvector` full-text search with exact > prefix > trigram > FTS ranking and strict privacy filters.
- `0006-matching-algorithm.md`: Deterministic rule-based weighted scoring (40% skill complementarity, 15% proficiency fit, 20% UTC availability overlap, 10% shared interests, 10% Bayesian reputation, 5% recency) with one-way Mentor match capping.
- `0007-monorepo-and-shared-schemas.md`: npm workspaces with `@skillswap/shared` as single source of truth.

---

## 3. Skill Classification & Taxonomy

### 3.1 Dual-Axis User Skill Model (`packages/shared/src/skills.ts`)
Every user-skill association in SkillSwap (`user_skills` table) is classified along two primary axes plus metadata:
1. **Exchange Intent (`kind`):** `teach` (skills the student can mentor/offer) or `learn` (skills the student wants to acquire), capped at 30 total entries per user (`putMySkillsSchema`).
2. **Proficiency Scale (`proficiency`):** Integer `1` to `5` (`1` = Novice/Beginner, `5` = Advanced/Mentor), used by the matching engine's **Proficiency Fit** (`15%` weight) to pair learners with teachers at an appropriate skill delta.
3. **Taxonomy Lifecycle (`status` & `aliases`):** Canonical skills belong to `skill_categories`, store searchable `aliases` (`TEXT[]`, e.g. for abbreviations/synonyms in trigram & FTS search), and follow a moderated lifecycle (`active`, `pending` via `POST /skills/suggestions`, or `deprecated` via Admin taxonomy management).

### 3.2 Canonical 8-Category Taxonomy (`apps/api/src/db/seed/demo.ts`)
The seeded taxonomy comprises **8 categories** and **83 skills**:

| # | Category (`slug`) | Count | Seeded Skills |
|---|---|---:|---|
| 1 | **Programming & Software** (`programming-software`) | 13 | Python, TypeScript, JavaScript, Java, C++, Go, Rust, React, Node.js, SQL, PostgreSQL, Git & GitHub, Docker |
| 2 | **Data Science & AI** (`data-science-ai`) | 10 | Pandas, NumPy, Data Visualization, Statistics, R Programming, Linear Algebra, Tableau, Power BI, Excel Modeling, Probability |
| 3 | **Design & Creative** (`design-creative`) | 10 | UI/UX Design, Figma, Graphic Design, Adobe Illustrator, Video Editing, Photography, Motion Graphics, Design Systems, Wireframing, 3D Modeling |
| 4 | **Languages** (`languages`) | 10 | Spanish, French, German, Japanese, Mandarin, Korean, Hindi, Academic English, IELTS Prep, Technical Writing |
| 5 | **Mathematics & Science** (`mathematics-science`) | 10 | Calculus, Discrete Mathematics, Physics Mechanics, Organic Chemistry, Linear Optimization, Differential Equations, Biology, Matlab, LaTeX, Econometrics |
| 6 | **Business & Career** (`business-career`) | 10 | Public Speaking, Resume Review, Product Management, Financial Accounting, Digital Marketing, SEO, Pitch Deck Design, Case Study Prep, Project Management, Leadership |
| 7 | **Music & Arts** (`music-arts`) | 10 | Acoustic Guitar, Piano, Music Theory, Audio Production, Digital Illustration, Sketching, Calligraphy, Creative Writing, Storytelling, Theater Acting |
| 8 | **Productivity & Tools** (`productivity-tools`) | 10 | Notion, Obsidian, Linux CLI, Vim, Time Management, Study Techniques, Presentation Skills, Spreadsheet Automation, Research Methods, Academic Citations |

---

## 4. Core Engineering Highlights

### 4.1 Database & Integrity (`apps/api/src/db/`)
- **Exclusion Constraints:** `learning_sessions` uses PostgreSQL `btree_gist` exclusion constraints to prevent overlapping confirmed sessions per participant at the database level.
- **Optimistic Locking & Idempotency:** Session mutations verify `version` numbers and honor `Idempotency-Key` headers to prevent duplicate state transitions.
- **Connection Plumbing:** `createDbClient` + `connectWithRetry` (`apps/api/src/db/client.ts`) expose `/health` and `/health/ready` (`503 DB_UNAVAILABLE` during database outages with automatic recovery).

### 4.2 Security Controls (`docs/security/AUDIT.md`)
- **Authentication & CSRF:** Argon2id password hashing, JWT algorithm pinning (`HS256`, rejecting `alg=none`), rotating refresh cookies with reuse revocation, and `X-Requested-With: XMLHttpRequest` CSRF enforcement on cookie-authenticated endpoints (`/refresh`, `/logout`).
- **Transport & Headers:** Helmet security headers (`X-Content-Type-Options`, CSP, HSTS, `X-Frame-Options`), strict CORS origin allow-listing (`403 CORS_FORBIDDEN`), and `express-rate-limit` per-route throttling.
- **Upload Hardening:** `LocalDiskStorage` verifies magic bytes (rejecting polyglot payloads such as `%PDF-1.4` disguised as PNG/JPEG) and `sharp` re-encodes avatars to sanitized WebP images.
- **RBAC & Read-Only DB Inspector:** Admin routes enforce `admin` vs `moderator` permissions (`admin.permissions.ts`), require password re-verification for role changes, write immutable `audit_logs`, and restrict `/admin/db-inspector` to allow-listed tables with sensitive-column redaction.

### 4.3 Visual & Accessibility Evidence
Screenshots captured in `docs/report/screenshots/` verify responsive layouts across `360px`, `768px`, `1024px`, and `1440px` viewports:
- Landing Page (`1440px`): ![Landing 1440](screenshots/landing-1440.png)
- Design System Gallery (`1440px`): ![Design Gallery 1440](screenshots/design-1440.png)
- Component-level `axe-core` tests in `apps/web/src/design-system/components.test.tsx` pass with zero accessibility violations.

---

## 5. Verification Summary

- **Lint & Typecheck:** `npm run lint` and `npm run typecheck` pass across all 3 workspaces (`@skillswap/shared`, `@skillswap/api`, `@skillswap/web`).
- **Automated Tests (`npm run test`):**
  - `@skillswap/shared`: 1 file, 3 tests passed.
  - `@skillswap/api`: 14 files passed (110 tests passed), 1 file skipped (`tests/db.integration.test.ts`, 2 tests skipped cleanly when local Postgres is unreachable).
  - `@skillswap/web`: 6 files, 32 tests passed (including `axe` accessibility & contrast token tests).
- **Production Build (`npm run build`):** All 3 workspaces compile cleanly; Vite outputs split chunks (`index-*.js` ~269 kB gzip, `AdminDashboardPage-*.js` ~132 kB gzip, `DesignGalleryPage-*.js` ~11 kB gzip, `DataTable-*.js` ~1.5 kB gzip).
- **Web Bundle Secret Scan:** `0` matches for `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `DATABASE_URL`, or dev passwords in `apps/web/dist/assets/*.js`.
- **Known Local Environment Limits:** `docker`, `psql`, `pg_dump`, and `k6` were not installed locally on this machine, so live-DB `EXPLAIN (ANALYZE)`, k6 load tests, Docker container build, and `pg_dump`/`pg_restore` rehearsal are documented in `docs/report/PERFORMANCE.md` and `docs/deployment/GUIDE.md` for execution in a Docker/PostgreSQL-enabled environment.
