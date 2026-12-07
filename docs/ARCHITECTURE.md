# SkillSwap — System Architecture

> **Status:** Living documentation (Phase 0 baseline). Updated at the end of every phase to reflect the real implemented system.

## 1. Overview
**SkillSwap – Peer Learning Redefined** is a peer-to-peer skill-exchange platform for university students. Every student can act as both a teacher and a learner. Unlike tutoring marketplaces, SkillSwap is built around **reciprocity** (mutual skill exchange), **non-monetary trust/reputation**, and **time-zone-safe scheduling**.

## 2. High-Level Architecture

```
Browser (React 18 SPA, Vercel)
   │  HTTPS REST (JSON, /api/v1)      │  WSS (Socket.IO)
   ▼                                 ▼
┌───────────────────── API (Node/Express/TS, Render) ─────────────────────┐
│ Middleware: request-id → helmet → CORS → body-limit → rate-limit →       │
│             auth → RBAC → Zod validation → handler → error handler      │
│                                                                         │
│ Modules: auth · users · skills · matching · discovery · connections ·   │
│          sessions · chat · groups · reviews · notifications · search ·  │
│          admin · reports                                                │
│                                                                         │
│ Pure Engine: matching/engine.ts (no DB / no I/O)                        │
│ Realtime: Socket.IO gateway & presence                                  │
│ Background Jobs: pg-boss workers (email, reminders, auto-complete)      │
└───────────────┬───────────────────────────────┬─────────────────────────┘
                │ DATABASE_URL / parts (SSL)    │ SMTP
                ▼                               ▼
        PostgreSQL 16+                    Email Provider
 (pgcrypto, pg_trgm, citext,             (Mailpit locally)
  btree_gist, pg-boss queues)
```

### 2.1 Backend Layering Rules
1. **Routes** (`*.routes.ts`): Map URLs to controllers and attach middleware only.
2. **Controllers** (`*.controller.ts`): Validate input via Zod, call exactly one service method, and shape the HTTP response.
3. **Services** (`*.service.ts`): Contain business rules, authorization/ownership checks, and database transactions. No Express types (`Request`, `Response`) allowed.
4. **Repositories** (`*.repository.ts`): The only layer that touches SQL or Drizzle ORM.
5. **Matching Engine** (`modules/matching/engine.ts`): Pure functions (`input → score + breakdown + explanation`), zero DB or I/O dependencies.
6. **Shared Package** (`packages/shared`): Single source of truth for Zod schemas, enums, constants, and API types imported by both `apps/api` and `apps/web`.

### 2.2 Middleware Pipeline & Error Format
Order: `request-id` → `helmet` (strict CSP) → `cors` (env allow-list) → body size limit → `express-rate-limit` → `auth` → `RBAC` → Zod `validate` → route handler → central `errorHandler`.

All API errors return a single consistent JSON envelope:
```json
{
  "error": {
    "code": "SESSION_CONFLICT",
    "message": "Human-readable explanation",
    "details": {},
    "requestId": "uuid-or-trace-id"
  }
}
```

## 3. Repository Layout

```
skillswap/
├─ apps/
│  ├─ api/
│  │  ├─ src/
│  │  │  ├─ config/        Env parsing (Zod), DB config resolver
│  │  │  ├─ db/            Pool client, Drizzle schema, SQL migrations, seed/, health
│  │  │  ├─ middleware/    requestId, helmet, cors, rateLimit, auth, rbac, validate, errorHandler
│  │  │  ├─ modules/       auth, users, skills, matching, discovery, connections,
│  │  │  │                 sessions, chat, groups, reviews, notifications,
│  │  │  │                 search, admin, reports
│  │  │  ├─ realtime/      Socket.IO gateway, presence
│  │  │  ├─ jobs/          pg-boss workers (email, reminders, auto-complete, cleanup)
│  │  │  └─ server.ts
│  │  └─ tests/
│  └─ web/
│     ├─ src/
│     │  ├─ design-system/ Tokens, primitives, reusable components
│     │  ├─ features/      Feature-sliced UI, hooks, pages
│     │  ├─ routes/        Guards, layout shells
│     │  └─ lib/           Typed API client, socket client, time utils
│     └─ e2e/              Playwright tests
├─ packages/shared/src/    Shared Zod schemas, enums, types
├─ docs/                   Architecture, API, DB, deployment, ADRs, reports
├─ docker-compose.yml      Postgres 16 + Mailpit
├─ .github/workflows/ci.yml
├─ PROJECT_CHECKLIST.md
├─ CHANGELOG.md
└─ README.md
```

## 4. Data Model (PostgreSQL 16+)
Conventions: `uuid` primary keys (`gen_random_uuid()`), `created_at` / `updated_at` as `timestamptz`, `snake_case`, explicit `ON DELETE` foreign-key rules, `deleted_at` for soft-deleted user content.
Required extensions: `pgcrypto`, `pg_trgm`, `citext`, `btree_gist`.

| Table | Key Columns & Purpose | Constraints / Indexes |
|---|---|---|
| `institutions` | `id, name, email_domains text[], country, is_active` | Multi-college support |
| `users` | `id, email citext, password_hash, role(student\|moderator\|admin), status(active\|suspended\|deleted), email_verified_at, institution_id, timezone, last_seen_at` | `email` unique |
| `auth_identities` | `user_id, provider, provider_subject` | `unique(provider, provider_subject)` |
| `refresh_tokens` | `id, user_id, token_hash, family_id, expires_at, revoked_at, replaced_by` | Rotation + reuse detection |
| `email_tokens` | `user_id, purpose(verify\|reset), token_hash, expires_at, used_at` | Hashed tokens only |
| `profiles` | `user_id PK, display_name, avatar_url, department, academic_year, bio, experience_level, preferred_formats text[], languages text[], links jsonb, profile_completion int, is_discoverable bool` | GIN trigram on `display_name`; GIN `tsvector` on `bio` |
| `skill_categories` | `id, name, slug` | `slug` unique |
| `skills` | `id, category_id, name, slug, aliases text[], status(active\|pending\|rejected)` | `slug` unique; GIN trigram on `name` |
| `user_skills` | `user_id, skill_id, kind(teach\|learn), proficiency smallint(1-5), notes` | `unique(user_id, skill_id, kind)`; B-tree `(skill_id, kind)` |
| `availability_slots` | `user_id, weekday(0-6), start_minute, end_minute` | Wall time in user's IANA zone |
| `connections` | `id, requester_id, addressee_id, status(pending\|accepted\|declined\|blocked), message` | Unique unordered pair; `requester_id <> addressee_id` |
| `match_scores` | `user_id, candidate_id, score, breakdown jsonb, computed_at` | Cached top-K scores |
| `sessions` | `id, host_id, kind(one_to_one\|group), group_id, skill_id, title, description, starts_at, ends_at, status(requested\|confirmed\|declined\|cancelled\|completed\|no_show), meeting_url, created_by, version int` | `ends_at > starts_at`; partial index on active `starts_at` |
| `session_participants` | `session_id, user_id, role(host\|learner\|mentor), response(pending\|accepted\|declined), confirmed_complete_at` | Composite PK `(session_id, user_id)` |
| `user_busy_slots` | `user_id, session_id, time_range tstzrange` | `EXCLUDE USING gist (user_id WITH =, time_range WITH &&)` |
| `conversations` | `id, kind(direct\|group), group_id, direct_key` | `direct_key` unique |
| `conversation_members` | `conversation_id, user_id, last_read_message_id, muted` | Composite PK |
| `messages` | `id bigint identity, conversation_id, sender_id, body, client_msg_id, created_at, delivered_at, edited_at, deleted_at` | `unique(conversation_id, client_msg_id)`; index `(conversation_id, id DESC)` |
| `groups` | `id, name, slug, description, visibility(public\|private), institution_id, created_by` | GIN trigram on `name`; GIN `tsvector` on `description` |
| `group_members` | `group_id, user_id, role(owner\|admin\|member), status(invited\|requested\|active)` | Composite PK |
| `group_posts` | `id, group_id, author_id, body, created_at, deleted_at` | Group discussions |
| `reviews` | `id, session_id, reviewer_id, reviewee_id, rating(1-5), comment, created_at` | `unique(session_id, reviewer_id)` |
| `reputation` | `user_id PK, score numeric, review_count int, completed_sessions int` | Bayesian average |
| `reports` | `id, reporter_id, target_type, target_id, reason, details, status, handled_by` | Moderation queue |
| `notifications` | `id, user_id, type, payload jsonb, read_at, created_at` | Index `(user_id, read_at, created_at DESC)` |
| `notification_prefs` | `user_id, type, in_app bool, email bool` | Per-type preferences |
| `search_history` | `user_id, query, created_at` | Capped per user |
| `audit_logs` | `id, actor_id, action, target_type, target_id, metadata jsonb, ip, created_at` | Append-only (UPDATE/DELETE revoked) |
| `db_error_log` | `id, at, operation, code, message_redacted` | Redacted DB error log for admin view |

## 5. API Surface (`/api/v1`)
- **Health & Docs:** `GET /health`, `GET /health/ready`, `GET /api/docs` (non-prod OpenAPI)
- **Auth:** `POST /auth/register`, `/login`, `/logout`, `/refresh`, `/verify-email`, `/resend-verification`, `/forgot-password`, `/reset-password`, `GET /auth/google`, `GET /auth/google/callback`, `GET /auth/me`, `GET /auth/sessions`, `DELETE /auth/sessions/:id`
- **Users & Profile:** `GET/PATCH /me/profile`, `PUT /me/skills`, `PUT /me/availability`, `POST /me/avatar`, `PATCH /me/settings`, `POST /me/password`, `GET /me/export`, `DELETE /me`, `GET /users/:id`
- **Skills:** `GET /skills`, `GET /skills/trending`, `POST /skills/suggestions`
- **Matching & Discovery:** `GET /matches`, `GET /matches/:userId/explanation`, `GET /discovery/home`
- **Connections:** `POST /connections`, `PATCH /connections/:id`, `GET /connections`, `POST /blocks/:userId`, `DELETE /blocks/:userId`
- **Sessions:** `POST /sessions`, `GET /sessions`, `GET /sessions/:id`, `PATCH /sessions/:id/respond`, `/reschedule`, `/cancel`, `/complete`, `GET /sessions/:id/ics`
- **Chat (REST + Socket.IO):** `GET /conversations`, `GET /conversations/:id/messages`, `POST /conversations/:id/read`
- **Groups:** `POST/GET /groups`, `GET/PATCH/DELETE /groups/:id`, `POST /groups/:id/join`, `/invite`, `/leave`, `PATCH /groups/:id/members/:userId`, `GET/POST /groups/:id/posts`
- **Reviews:** `POST /sessions/:id/reviews`, `GET /users/:id/reviews`
- **Notifications:** `GET /notifications`, `PATCH /notifications/:id/read`, `POST /notifications/read-all`, `GET/PUT /notification-prefs`
- **Search:** `GET /search`, `GET /search/suggest`, `GET/DELETE /search/history`
- **Reports:** `POST /reports`
- **Admin (`/api/v1/admin`):** `GET /users`, `PATCH /users/:id/status`, `PATCH /users/:id/role`, `GET /reports`, `PATCH /reports/:id`, `GET/POST/PATCH /skills`, `GET /analytics`, `GET /activity`, `GET /system/health`, `GET /db/overview`, `GET /db/tables/:name`, `GET /db/errors`

### Socket.IO Events
`message:send` (ack), `message:new`, `message:delivered`, `message:read`, `typing:start`, `typing:stop`, `presence:update`, `notification:new`, `session:updated`.

## 6. Matching Algorithm (Rule-Based Weighted Scoring)
Pure module `apps/api/src/modules/matching/engine.ts` (`MATCH_WEIGHTS` sum = 100):
1. **Reciprocal skill fit (40):** Harmonic mean of forward and backward weighted skill coverage (teacher level ≥ target → 1.0, one below → 0.6, else 0.3). One-way matches are labelled **"Mentor match"** and capped at 60.
2. **Proficiency fit (15):** Alignment of teacher level to learner target level.
3. **Availability overlap (20):** Overlapping UTC minutes/week ÷ 240, capped at 1.0.
4. **Format compatibility (10):** Intersection of preferred formats (in-person requires same institution or city).
5. **Interest/category alignment (10):** Jaccard similarity of skill categories.
6. **Interaction history (5):** Positive-only boost from prior completed sessions with good ratings.

## 7. UI/UX Design Specification ("The Exchange")
- **Palette:** Light (`--bg #F7F8FA`, `--surface #FFFFFF`, `--surface-2 #F1F3F6`, `--border #E3E6EB`, `--text #12161C`, `--text-muted #5B6472`) & Dark (`--bg #0E1116`, `--surface #151A21`, `--surface-2 #1B222B`, `--border #262E39`, `--text #ECEFF4`, `--text-muted #9AA4B2`).
- **Brand:** Primary Teal (`#0E7C7B` / `#0A6463` / `#E6F4F3`, dark `#36B3B1`), Accent Amber (`#F2A93B` / `#D98E1F` / `#FDF3E1` for exchange moments only).
- **Typography:** Inter (UI, tabular-nums for scores) + JetBrains Mono (codes/IDs). Scale: 12/14/16/18/20/24/30 px; weights 400/500/600.
- **Layout:** 4px spacing grid, 6/10/999px radii, 1px borders at rest, shadows on hover/popover/modal, 120/200/320ms transitions (`cubic-bezier(0.2,0,0,1)`), `prefers-reduced-motion` respected.
- **Navigation:** Desktop (≥1024px) left sidebar + top bar (`Ctrl/⌘+K` search); Tablet (640–1023px) collapsed icon rail; Mobile (<640px) bottom tab bar + sheets.
- **Accessibility:** WCAG 2.1 AA target, keyboard reachable, 2px focus ring, ≥44px touch targets, `aria-live` regions.
