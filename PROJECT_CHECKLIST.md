# SkillSwap — Project Checklist

## Phase 0: Analysis and Architecture Lock
- [x] Create repository skeleton (folders and `README.md` stubs only, no application code)
- [x] Write `docs/ARCHITECTURE.md`
- [x] Write ADRs `0001` through `0007` in `docs/adr/`
- [x] Create `PROJECT_CHECKLIST.md` and `CHANGELOG.md`
- [x] Review prompt for contradictions, missing details, and risky assumptions in `docs/PHASE0_REVIEW.md`
- [x] Verify local toolchain (`node`, `npm`, `docker`, `git`)

## Phase 1: Project Setup and Development Environment
- [x] Initialize npm workspaces (`apps/web`, `apps/api`, `packages/shared`)
- [x] Configure root scripts (`dev`, `build`, `lint`, `typecheck`, `test`, `format`, `db:*`)
- [x] Create `docker-compose.yml` (Postgres 16 + Mailpit) and `.env.example`
- [x] Implement Zod-validated env loader with password redaction
- [x] Configure ESLint, Prettier, `.editorconfig`, `.gitattributes`, `.nvmrc`
- [x] Build API skeleton (`/health`, `/api/v1/ping`, pino, helmet, CORS, error handler)
- [x] Build Web skeleton calling `/api/v1/ping` via typed API client
- [x] Configure GitHub Actions `.github/workflows/ci.yml`
- [x] Configure Vitest across all three workspaces with passing smoke tests

## Phase 2: Design System and Frontend Foundation
- [x] Implement CSS-variable design tokens (light + dark) and Tailwind mapping
- [x] Self-host Inter and JetBrains Mono fonts
- [x] Build full Radix-based component library in `apps/web/src/design-system/`
- [x] Build public and authenticated app shells (desktop, tablet, mobile)
- [x] Configure React Router v6, lazy routes, error boundary, Toast provider, network banner
- [x] Build `/design` component gallery (dev-only) and Landing page
- [x] Implement and test `lib/api`, `lib/time` (UTC ↔ IANA + DST), `cn()`, formatters
- [x] Run axe-core accessibility and contrast checks; capture screenshots

## Phase 3: Database and Backend Foundation
- [x] Write Drizzle schema and SQL migrations for all tables, constraints, extensions, and indexes
- [x] Document migration vs. least-privilege runtime roles (`docs/database/ROLES.md`)
- [x] Implement DB pool, `DB_MODE=url|parts` resolver, retry/backoff, redacted `db_error_log`
- [x] Implement `db:migrate`, `db:status`, `db:check`, `db:seed:demo` (dev-only)
- [x] Implement `/health/ready` and `503 DB_UNAVAILABLE` handling
- [x] Build repository/transaction helpers, domain errors, rate-limit factory, pagination, `Idempotency-Key`, OpenAPI, audit-log helper
- [x] Write `docs/database/{SCHEMA,CONFIGURATION,MIGRATIONS}.md`
- [ ] Verify constraints, Option A & Option B, and simulated DB outage recovery against live PostgreSQL (unit/outage tests pass; live Postgres execution requires Docker or hosted `DATABASE_URL`)

## Phase 4: Authentication and User Profiles
- [x] Implement auth endpoints (register, login, logout, refresh, verify, reset, Google OIDC, me, sessions, delete, export)
- [x] Implement Argon2id, in-memory JWT, rotating refresh cookies with reuse detection, CSRF check, rate limits
- [x] Implement Nodemailer + email templates + Mailpit-compatible SMTP transport
- [x] Implement profile endpoints, avatar upload/resize (swappable `StorageProvider` + `sharp`), availability, settings
- [x] Build frontend auth pages, onboarding wizard, profile, and settings
- [ ] Run unit, API, security, and Mailpit E2E tests (unit, security guard, and form tests pass; Mailpit/live-DB E2E requires Docker/Postgres)

## Phase 5: Skills, Search v1 and Discovery
- [x] Implement skills taxonomy API, trending, and skill suggestions
- [x] Implement `PUT /me/skills` and frontend TagInput skill editors
- [x] Implement global search service (`pg_trgm` + `tsvector`, ranking, privacy filters, history)
- [x] Build `Ctrl/⌘+K` command palette and search results page
- [x] Build Discovery home page
- [ ] Measure `suggest` query latency and record `EXPLAIN` notes (requires live PostgreSQL)

## Phase 6: Matching Engine
- [x] Implement pure `apps/api/src/modules/matching/engine.ts` (40/15/20/10/10/5 weights)
- [x] Implement candidate retrieval via `user_skills(skill_id, kind)` and `match_scores` cache
- [x] Implement `GET /matches` and `GET /matches/:userId/explanation`
- [x] Build Matches page, MatchRing, and "Why you match" breakdown UI
- [x] Write `docs/algorithm/MATCHING.md` with worked examples matching ≥25 unit tests

## Phase 7: Connections and Session Scheduling
- [x] Implement connections (request, accept + create conversation, decline, block/unblock, pending cap)
- [x] Implement sessions (1:1 & group, respond, reschedule, cancel, complete, auto-complete job, no-show)
- [x] Enforce `user_busy_slots` exclusion constraint, optimistic locking, and `Idempotency-Key`
- [x] Implement `.ics` export, Google Calendar link, and reminder/notification dispatcher hook
- [x] Build Connections UI and Sessions page (tabs, WeekCalendar, booking/respond/cancel flows)
- [ ] Run concurrency double-booking test, DST tests, and E2E journey against live PostgreSQL (unit, transition, ICS, and API guard tests pass; live DB concurrency test requires Docker/Postgres)

## Phase 8: Real-Time Messaging
- [x] Implement Socket.IO gateway (JWT handshake, membership checks, presence, typing, acks)
- [x] Implement REST conversation/message endpoints with cursor pagination and read receipts
- [x] Build two-pane/mobile Messages UI with offline queue, and reconnect sync
- [x] Run socket integration tests (handshake auth, IDOR room join rejection, idempotent `client_msg_id`) and API guard tests

## Phase 9: Groups and Communities
- [ ] Implement groups CRUD, public/private join/request/invite, roles, and discussion posts
- [ ] Wire group chat and group sessions with capacity limits
- [ ] Register groups in global search and Discovery
- [ ] Build Groups directory and Group Home UI
- [ ] Verify permission matrix and instant access revocation on removal

## Phase 10: Reviews, Notifications and Reputation
- [ ] Implement completed-session reviews (double-blind rule, unique constraint, 24h edit window)
- [ ] Implement Bayesian reputation scoring and data-derived badges
- [ ] Implement reports submission and `notify()` service (in-app + socket + email prefs + batching)
- [ ] Build Reviews UI, Notifications bell/dropdown/page, and Preferences page

## Phase 11: Administration Dashboard
- [ ] Implement RBAC permission map (`admin` vs `moderator`) and audit logging
- [ ] Build Admin UI & API: Overview (Recharts), Users, Reports queue, Skills taxonomy, Activity, System health
- [ ] Build read-only, allow-listed, redacted DB Inspector (strictly separate from global search)
- [ ] Run automated route sweep proving non-admins cannot reach admin routes

## Phase 12: Security, Testing and Optimisation
- [x] Complete OWASP Top 10 / ASVS-L1 audit in `docs/security/AUDIT.md`
- [x] Run IDOR, JWT, CSRF, XSS, SQLi, upload abuse, rate-limit, `npm audit`, and secret scans
- [x] Run DB outage (`tests/db-plumbing.test.ts`), socket auth (`tests/socket-chat.test.ts`), and security hardening tests (`tests/security-hardening.test.ts`)
- [ ] Run live-DB `EXPLAIN (ANALYZE)` on top 10 queries and k6 load tests (scripts & index plan in `docs/report/PERFORMANCE.md`; live execution pending local Docker/Postgres + k6)
- [ ] Verify ≥80% coverage on `matching`, `sessions`, `auth`; run 3× flaky check and Lighthouse (vitest + axe component accessibility checks pass; coverage/Lighthouse pending)

## Phase 13: Deployment
- [x] Add `render.yaml`, `vercel.json`, multi-stage non-root `Dockerfile`, `.dockerignore`, and `npm run smoke` (`scripts/smoke.mjs`)
- [x] Enforce `NODE_ENV=production` guards (SSL DB, secure cookies, no placeholder secrets, distinct JWT secrets, no wildcard CORS)
- [ ] Write `docs/deployment/GUIDE.md` and rehearse `pg_dump` + restore locally (`GUIDE.md` written; live `docker` build and `pg_dump`/`pg_restore` rehearsal pending Docker/PostgreSQL CLI availability)

## Phase 14: Final QA and Documentation
- [ ] Clean-clone verification following `README.md` only (pending clean-clone + Docker Postgres environment)
- [x] Verify and record all live localhost URLs, ports, and HTTP status codes
- [x] Generate `docs/report/SkillSwap_Technical_Report.md` (+ PDF) with real screenshots & evidence
- [x] Generate `docs/report/SkillSwap_Interview_Preparation_Guide.md` from real repo scan (Markdown complete; PDF export optional)
- [x] Polish `README.md`, `CONTRIBUTING.md`, `SECURITY.md`, `LICENSE`, issue/PR templates

---

## Known Limitations
- **Local Docker unavailable at Phase 0:** `docker` CLI was not found on `PATH` during Phase 0 environment check. Local Postgres 16 + Mailpit containers cannot start until Docker Desktop is installed or Option B (hosted Postgres) is used.
- **Node.js version:** `v24.15.0` is installed locally while the blueprint targets Node 20 LTS. Compatibility of native modules (`argon2`, `sharp`) must be verified in Phase 1/4.
- **Single-instance WebSockets:** Socket.IO runs in-memory on a single API instance; horizontal scaling requires sticky sessions and a Redis adapter.
- **Search scale:** `pg_trgm` + `tsvector` is suited up to hundreds of thousands of rows before requiring a dedicated search engine (Meilisearch/Typesense).

## Deferred Features (Out of Scope)
- **Built-in video/audio calling:** Sessions store an external meeting link (Google Meet / Zoom / Jitsi) pasted by the host.
- **Two-way calendar sync (OAuth):** Shipped with `.ics` export and "Add to Google Calendar" deep links only.
- **Native mobile applications:** Responsive web (mobile-first) only.
- **Machine-learning matching:** Matching uses deterministic, transparent, rule-based weighted scoring.
