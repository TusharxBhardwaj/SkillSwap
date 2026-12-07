# `apps/api/src/modules/search`

Global product search across students, skills, mentors, and (in Phase 9) groups using PostgreSQL `pg_trgm` and `tsvector` with strict privacy filtering.

## Endpoints (`/api/v1`)
- `GET /search` — Paged search across registered providers (`exact > prefix > trigram > full-text`)
- `GET /search/suggest` — Fast autocomplete suggestions
- `GET /search/history` / `DELETE /search/history` — Per-user search history (capped at 50)
