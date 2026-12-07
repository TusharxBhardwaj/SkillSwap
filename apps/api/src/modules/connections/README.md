# `apps/api/src/modules/connections`

Consent-based peer connections and user blocking.

## Endpoints (`/api/v1`)
- `POST /connections` — Send connection request (max 20 pending, rate-limited)
- `PATCH /connections/:id` — `accept` (transactionally creates direct conversation), `decline`, or `cancel`
- `GET /connections` — List connections for current user
- `POST /blocks/:userId` / `DELETE /blocks/:userId` — Block/unblock user (cancels active 1:1 sessions & releases busy slots)
