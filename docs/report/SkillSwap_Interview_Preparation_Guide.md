# SkillSwap — Interview Preparation Guide

This guide summarizes the real architecture, trade-offs, and implementation details in the **SkillSwap** repository to help explain design decisions in technical interviews.

---

## 1. 60-Second Elevator Pitch

> "SkillSwap is a peer-to-peer skill-exchange platform built as a TypeScript monorepo (`apps/web`, `apps/api`, `packages/shared`). Students list skills they teach and learn, get matched via an explainable 6-factor scoring engine, schedule conflict-free sessions backed by PostgreSQL GiST exclusion constraints, chat in real time over Socket.IO, and build double-blind Bayesian reputations."

---

## 2. Architecture & Trade-Off Questions

### Q1: Why a monorepo with `packages/shared`?
- **Where:** `packages/shared/`, `package.json` workspaces.
- **Answer:** Sharing Zod schemas and TypeScript contracts between `apps/api` and `apps/web` guarantees request/response validation parity at compile time and runtime, eliminating API drift.

### Q2: How does authentication prevent XSS token theft and CSRF?
- **Where:** `apps/api/src/modules/auth/auth.controller.ts`, `apps/api/src/config/env.ts`, `apps/api/tests/auth-security.test.ts`, `apps/api/tests/security-hardening.test.ts`.
- **Answer:**
  - Passwords use **Argon2id**.
  - Access tokens are short-lived JWTs (`HS256` explicitly pinned; `alg=none` rejected).
  - Refresh tokens live in `HttpOnly`, `Secure` (in production / `SameSite=none`), `SameSite` cookies with **token rotation and reuse detection** (reusing an old refresh token revokes the token family).
  - Cookie-authenticated endpoints (`/refresh`, `/logout`) enforce the custom `X-Requested-With: XMLHttpRequest` CSRF header check.

### Q3: How does the Matching Engine work and why isn't it a black-box ML model?
- **Where:** `apps/api/src/modules/matching/`, `docs/algorithm/MATCHING.md`, `apps/api/tests/matching-engine.test.ts`.
- **Answer:** University peer matching benefits from **transparency and cold-start reliability**. Our deterministic weighted engine scores:
  1. Skill complementarity (`40%`)
  2. Proficiency fit (`15%`)
  3. UTC availability overlap (`20%`)
  4. Shared interests (`10%`)
  5. Bayesian reputation (`10%`)
  6. Recency (`5%`)
  - One-way mentor matches (where only one user can teach the other) are capped so reciprocal swaps rank higher.
  - Every score returns a structured `"Why you match"` breakdown (`GET /matches/:userId/explanation`), and `match_scores` caches results with targeted invalidation.

### Q4: How do you prevent double-booked sessions under concurrent requests?
- **Where:** `apps/api/src/db/migrations/0001_initial_schema.sql`, `apps/api/src/modules/sessions/`.
- **Answer:** Application-level checks alone have race conditions. We combine:
  - **PostgreSQL `btree_gist` exclusion constraints** on `learning_sessions` so overlapping confirmed intervals are rejected atomically by the database.
  - **Optimistic locking** (`version` column) for concurrent updates.
  - **`Idempotency-Key`** middleware so retried network requests do not create duplicate bookings.

### Q5: How does Global Search stay fast and respect privacy?
- **Where:** `apps/api/src/modules/search/`, `apps/api/tests/search-skills.test.ts`.
- **Answer:** Uses PostgreSQL `pg_trgm` trigram similarity + `tsvector` FTS (`GIN` indexes) with deterministic ranking (`exact > prefix > trigram > FTS`), excludes suspended/private/blocked users at query time, and escapes/highlights matched segments safely on the frontend (`SearchPage.test.tsx`).

### Q6: How is Real-Time Chat secured and made resilient?
- **Where:** `apps/api/src/realtime/socket.ts`, `apps/api/tests/socket-chat.test.ts`, `apps/web/src/features/chat/`.
- **Answer:** Socket.IO handshakes verify the JWT access token before joining user/conversation rooms (`socket-chat.test.ts` verifies unauthenticated handshakes are rejected). The gateway tracks multi-tab presence, applies per-user socket rate limiting, emits delivery/read receipts, and pairs with an offline retry queue in `MessagesPage`.

### Q7: How are file uploads hardened against polyglot / XSS payloads?
- **Where:** `apps/api/src/modules/users/`, `apps/api/tests/security-hardening.test.ts`.
- **Answer:** Uploaded avatars are checked by **magic bytes** (not just `Content-Type` or file extension, rejecting e.g. `%PDF-1.4` disguised as `.png`) and re-encoded via `sharp` into sanitized WebP images, stripping embedded metadata/scripts.

### Q8: How do you handle database outages and production misconfigurations?
- **Where:** `apps/api/src/db/client.ts`, `apps/api/src/config/env.ts`, `apps/api/tests/db-plumbing.test.ts`, `apps/api/tests/env.test.ts`.
- **Answer:**
  - Startup fails fast in `NODE_ENV=production` if secrets are placeholders, access/refresh secrets are identical, `CORS_ORIGIN` uses `*`, or a non-local Postgres host lacks SSL.
  - At runtime, `/health` reports process liveness (`200`), while `/health/ready` checks Postgres and returns `503 DB_UNAVAILABLE` during outages, recovering automatically when Postgres returns (`db-plumbing.test.ts`).
