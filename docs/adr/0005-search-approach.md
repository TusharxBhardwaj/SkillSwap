# ADR 0005: Search Approach — PostgreSQL `pg_trgm` + `tsvector`

- **Status:** Accepted
- **Date:** 2026-11-30

## Context
Users need fast (<100 ms target on seed data) global search and autocomplete across students, skills, groups, sessions, and mentors, with typo tolerance and strict privacy filtering (hiding blocked, non-discoverable, and suspended users and private groups).

## Decision
Use **PostgreSQL `pg_trgm` (GIN trigram indexes) and `tsvector` full-text search** with parameterised SQL ranking (`exact > prefix > trigram > full-text`), keeping global search strictly separate from the admin DB inspector.

## Alternatives Considered
- **Meilisearch / Typesense / OpenSearch:** Better at massive scale, but introduces an extra service to host, sync, and secure with privacy filters.

## Consequences
- Zero extra infrastructure; privacy joins (`connections`, `profiles.is_discoverable`, `groups.visibility`) happen atomically in SQL.
- Performs well up to hundreds of thousands of rows; migrating to Meilisearch/Typesense is the documented path beyond that scale.
