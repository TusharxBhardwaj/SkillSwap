# `apps/api/src/modules/skills`

Canonical skill taxonomy, categories, trending skills, skill suggestions, and user teach/learn skill management.

## Endpoints (`/api/v1`)
- `GET /skills/categories` — List canonical skill categories
- `GET /skills` — List active skills (filterable by `categoryId`, `q`)
- `GET /skills/trending` — Trending skills by recent additions and completed sessions
- `POST /skills/suggestions` — Suggest a new pending skill for admin review (rate-limited)
- `GET /me/skills` / `PUT /me/skills` — Get/replace user teach & learn skills (max 15 per kind)
