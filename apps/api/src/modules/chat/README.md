# `apps/api/src/modules/chat`

Direct and group messaging with cursor pagination, delivery/read receipts, and idempotent `client_msg_id` persistence.

## REST Endpoints (`/api/v1`)
- `GET /conversations` — List user conversations with last message & unread count
- `GET /conversations/:id/messages?before=&limit=` — Cursor-paginated history
- `POST /conversations/:id/read` — Update `last_read_message_id`
