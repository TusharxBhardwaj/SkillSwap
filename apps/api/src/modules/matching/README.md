# `apps/api/src/modules/matching`

Deterministic, rule-based weighted matching engine (not ML), indexed candidate retrieval, `match_scores` caching, and plain-language match explanations.

## Endpoints (`/api/v1`)
- `GET /matches` — Paged, filterable peer matches with score breakdowns
- `GET /matches/:userId/explanation` — Component-level explanation for a specific pair
