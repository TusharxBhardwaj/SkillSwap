# `apps/api/src/modules/notifications`

In-app, real-time Socket.IO, and preference-aware email notification service with `new_message` batching.

## Endpoints (`/api/v1`)
- `GET /notifications` — List notifications and unread count
- `PATCH /notifications/:id/read` / `POST /notifications/read-all` — Mark notifications read
- `GET /notification-prefs` / `PUT /notification-prefs` — Per-type `inApp` & `email` toggles
