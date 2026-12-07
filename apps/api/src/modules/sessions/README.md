# `apps/api/src/modules/sessions`

Time-zone-safe 1-on-1 and group session scheduling with PostgreSQL GiST exclusion-constraint double-booking prevention, optimistic locking (`version`), `Idempotency-Key`, and RFC 5545 `.ics` export.

## Allowed State Transitions
| From | Allowed To |
|---|---|
| `requested` | `confirmed`, `declined`, `cancelled` |
| `confirmed` | `completed`, `cancelled`, `no_show` |
| `declined`, `cancelled`, `completed`, `no_show` | *(terminal)* |

## Endpoints (`/api/v1`)
- `POST /sessions` — Create session & lock host `user_busy_slots` (idempotent)
- `GET /sessions` / `GET /sessions/:id` — List/inspect participant sessions
- `PATCH /sessions/:id/respond` — Accept (locks participant slot) or decline (releases slots)
- `PATCH /sessions/:id/reschedule` — Propose new time with optimistic locking
- `PATCH /sessions/:id/cancel` / `PATCH /sessions/:id/complete` — Cancel or confirm completion
- `GET /sessions/:id/ics` — Download RFC 5545 calendar file
