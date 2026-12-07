# Performance & Optimization Report — SkillSwap

## 1. Matching Engine Benchmark (Measured)
Pure rule-based scorer `scorePair()` (`apps/api/tests/matching-engine.test.ts`):
- **1,000 candidates:** `143.96 ms` – `312.67 ms` (observed across Vitest runs on local Windows Node `v24.15.0`)
- **10,000 candidates:** `1,319.50 ms` – `5,453.49 ms` (single-threaded JS)
- **Production mitigation:** Candidate retrieval uses the `user_skills(skill_id, kind)` B-tree index to pre-filter relevant peers (never full-table scan), and top-K results are cached in `match_scores`.

## 2. Frontend Production Bundle (Measured via `vite build`)
Route-level code splitting via `React.lazy` keeps heavy admin and dev-only routes out of the main bundle:
- `index.js`: ~`976 kB` (`269 kB` gzip)
- `AdminDashboardPage.js` (includes Recharts): `456.23 kB` (`132.21 kB` gzip) — loaded only for admins/moderators
- `DesignGalleryPage.js`: `46.95 kB` (`11.00 kB` gzip) — dev-only
- Self-hosted Inter & JetBrains Mono `.woff2` assets bundled locally (zero external font latency).

## 3. Database Index Plan (`0001_initial_schema.sql`)
- `skills_name_trgm_idx` (`GIN gin_trgm_ops`) — typo-tolerant skill search
- `profiles_display_name_trgm_idx` (`GIN gin_trgm_ops`) — student name search
- `groups_name_trgm_idx` (`GIN gin_trgm_ops`) — group search
- `profiles_bio_fts_idx` / `groups_description_fts_idx` (`GIN to_tsvector`) — full-text search
- `user_skills_skill_kind_idx` (`B-tree (skill_id, kind)`) — matching candidate retrieval
- `messages_conv_id_desc_idx` (`(conversation_id, id DESC)`) — cursor-paginated chat history
- `sessions_active_starts_at_idx` (partial index on `requested`/`confirmed`) — upcoming schedule queries
- `notifications_user_read_created_idx` (`(user_id, read_at, created_at DESC)`) — unread notification badge & feed
- **Note:** `EXPLAIN (ANALYZE)` timings are **not verified locally** (requires running PostgreSQL).

## 4. Load Testing (k6)
Scripts are provided in `docs/report/k6/`:
- [ping_and_health.js](file:///d:/Tushar/PROJECTS/SkillSwap/docs/report/k6/ping_and_health.js)
- [search_and_matches.js](file:///d:/Tushar/PROJECTS/SkillSwap/docs/report/k6/search_and_matches.js)
- **Status:** Not executed locally (requires `k6` binary + running API + PostgreSQL).
