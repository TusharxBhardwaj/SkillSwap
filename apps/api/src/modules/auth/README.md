# `apps/api/src/modules/auth`

Authentication, registration, email verification, password reset, Google OIDC, and session token management.

## Endpoints (`/api/v1/auth`)
- `POST /register` — Register account, check institution email domain, queue verification email
- `POST /login` — Verify Argon2id password, issue 15m JWT access token & 30d rotating refresh cookie
- `POST /refresh` — CSRF-checked cookie rotation with token-family reuse detection
- `POST /logout` — CSRF-checked session family revocation and cookie clear
- `POST /verify-email` / `POST /resend-verification` — Single-use hashed verification tokens (24h)
- `POST /forgot-password` / `POST /reset-password` — Single-use hashed reset tokens (30m)
- `GET /google` / `GET /google/callback` — Google OIDC flow
- `GET /me` — Authenticated user summary
- `GET /sessions` / `DELETE /sessions/:id` — Active session families management
