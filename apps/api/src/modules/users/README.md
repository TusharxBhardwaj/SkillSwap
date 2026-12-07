# `apps/api/src/modules/users`

User profiles, avatars, availability slots, settings, data export, and account deletion.

## Endpoints (`/api/v1`)
- `GET /me/profile`, `PATCH /me/profile` — Profile view/edit with server-computed `profileCompletion`
- `PUT /me/availability` — Replace weekly availability slots in user's IANA timezone
- `POST /me/avatar` — Upload and resize avatar to 256×256 WebP (strips EXIF)
- `PATCH /me/settings` — Update timezone and discoverability
- `POST /me/password` — Change password and revoke existing refresh tokens
- `GET /me/export` — Download personal profile & settings JSON export
- `DELETE /me` — Soft-delete and anonymize account
- `GET /users/:id` — Public profile respecting `isDiscoverable` and `active` status
