# Security Policy

## Supported Versions

The `main` branch and latest release of **SkillSwap** receive security fixes.

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities.

Instead, report vulnerabilities privately to the repository maintainers with:
- A clear description of the vulnerability and potential impact
- Steps to reproduce or a minimal proof-of-concept
- Any suggested remediation if known

We aim to acknowledge reports within 48 hours and provide a remediation timeline after triage.

## Security Controls Overview

- Password hashing with Argon2id (`apps/api/src/modules/auth/`)
- Short-lived JWT access tokens + rotating `HttpOnly` refresh cookies with reuse detection
- Custom `X-Requested-With: XMLHttpRequest` CSRF guard on cookie-authenticated endpoints
- Helmet security headers, strict CORS origin allow-listing, and per-route rate limiting
- Magic-byte verification and Sharp re-encoding for image uploads
- Full audit matrix in [docs/security/AUDIT.md](docs/security/AUDIT.md)
