# Contributing to SkillSwap

Thank you for contributing to **SkillSwap – Peer Learning Redefined**.

## Development Workflow

1. Fork the repository and create a feature branch from `main`.
2. Install dependencies (`npm install`) and build the shared workspace (`npm --workspace=packages/shared run build`).
3. Keep shared validation schemas and types in `packages/shared` so both `apps/api` and `apps/web` stay in sync.
4. Add or update unit/integration tests alongside your changes.
5. Before opening a Pull Request, verify all checks pass:
   ```bash
   npm run lint
   npm run typecheck
   npm run test
   npm run build
   ```

## Coding Standards

- TypeScript `strict: true` across all workspaces.
- Parameterized Drizzle ORM / `pg` queries only (no string interpolation in SQL).
- No secrets, `.env` files, or API keys committed to the repository.
- Follow the [Pull Request Template](.github/PULL_REQUEST_TEMPLATE.md).
