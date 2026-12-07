# `apps/api/src/modules/reviews`

Completed-session-only double-blind reviews and Bayesian reputation scoring.

## Reputation Formula (`reputation.ts`)
- `score = (5 * 4.0 + sumRatings) / (5 + reviewCount)`
- Double-blind visibility: visible to reviewee/public only after both participants review or 7 days after session end.

## Endpoints (`/api/v1`)
- `POST /sessions/:id/reviews` — Submit 1–5 star review + comment for completed session
- `GET /users/:id/reviews` — List visible reviews and Bayesian reputation summary
