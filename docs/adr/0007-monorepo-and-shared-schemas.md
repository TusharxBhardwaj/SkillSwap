# ADR 0007: Monorepo and Shared Schemas — npm Workspaces + Zod

- **Status:** Accepted
- **Date:** 2026-11-30

## Context
The React frontend and Express backend must stay in sync on request/response payloads, validation rules, enums, and error shapes without manual duplication or publishing private npm packages.

## Decision
Use **npm workspaces** (`apps/web`, `apps/api`, `packages/shared`) with **Zod** schemas in `packages/shared` acting as the single source of truth for runtime validation (API + React Hook Form), TypeScript types, and OpenAPI generation.

## Alternatives Considered
- **Separate repositories:** Causes type drift and requires publishing or copying shared contracts.
- **Turborepo / Nx:** Useful for larger teams/monorepos, but adds tooling complexity unnecessary for three workspaces.

## Consequences
- One `npm install` at the root wires all workspaces.
- Validation rules are defined once and enforced identically in browser forms and API controllers.
