# ADR 0001: Database Choice — PostgreSQL 16+

- **Status:** Accepted
- **Date:** 2026-11-30

## Context
SkillSwap manages strongly relational data (users, skills, connections, sessions, conversations, messages, groups, reviews, audit logs) and requires:
1. Multi-step ACID transactions (booking sessions, updating reputation alongside reviews, creating conversations on connection accept).
2. Set intersections and indexed candidate retrieval for peer matching.
3. Database-enforced double-booking prevention under concurrent requests.
4. Typo-tolerant and full-text search without operating a separate search cluster.
5. Provider portability (local Docker, Supabase, Neon, RDS, or self-hosted).

## Decision
Use **PostgreSQL 16** (compatible with PostgreSQL 14+ providers) with extensions `pgcrypto`, `pg_trgm`, `citext`, and `btree_gist`, accessed via Drizzle ORM and forward-only SQL migrations.

## Alternatives Considered
- **Firestore / Firebase Realtime DB:** Poor fit for relational joins, set intersections, multi-document transactions at scale, and lacks range-exclusion constraints; creates vendor lock-in.
- **MongoDB:** Lacks native `tstzrange` exclusion constraints and enforces weaker relational integrity across interconnected entities.
- **MySQL:** Lacks `EXCLUDE USING gist` range-exclusion constraints and `pg_trgm` trigram similarity indexes.

## Consequences
- Double-booking is enforced atomically at the DB level via `EXCLUDE USING gist (user_id WITH =, time_range WITH &&)` on `user_busy_slots`.
- `pg-boss` can run background jobs inside Postgres, avoiding a separate Redis dependency initially.
- MySQL and MongoDB are explicitly unsupported; any PostgreSQL 14+ provider with the required extensions is compatible.
