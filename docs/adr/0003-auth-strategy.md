# ADR 0003: Authentication Strategy — Own Auth + OIDC

- **Status:** Accepted
- **Date:** 2026-11-30

## Context
SkillSwap requires email/password registration with institution-domain verification, password reset, Google sign-in, active session management, and strict database-provider independence.

## Decision
Implement authentication directly in the API using:
- **Argon2id** password hashing.
- Short-lived **JWT access tokens (15 min)** held in client memory (never `localStorage`).
- **Rotating refresh tokens (30 days)** stored in `httpOnly`, `Secure`, `SameSite` cookies with token-family reuse detection.
- Cryptographically random, single-use, hashed email verification and password reset tokens.
- **Google OIDC** via `openid-client`.
- Custom header / CSRF check on cookie-authenticated endpoints.

## Alternatives Considered
- **Managed Auth (Supabase Auth / Firebase Auth):** Faster initial setup, but ties user identity and session lifecycle to a specific database/cloud vendor.

## Consequences
- Switching PostgreSQL providers does not affect authentication.
- We own security-critical flows (token rotation, reuse detection, rate limiting, lockout), mitigated by proven libraries and dedicated security tests.
