# ADR 0002: Backend Framework — Node.js + Express + TypeScript

- **Status:** Accepted
- **Date:** 2026-11-30

## Context
The backend must serve a versioned REST API (`/api/v1`), maintain persistent WebSocket connections (Socket.IO), run background job workers (`pg-boss`), and share validation schemas and types with the React TypeScript frontend.

## Decision
Use **Node.js 20 LTS + Express + TypeScript (strict)** with a strict 4-layer architecture (`routes → controllers → services → repositories`).

## Alternatives Considered
- **Supabase-only (client-to-DB with RLS):** Pushes business logic (matching, scheduling, moderation) into SQL functions or the browser and complicates manual DB provider switching.
- **FastAPI (Python):** Strong framework, but splits the stack across Python and TypeScript, preventing direct sharing of Zod schemas and types.
- **NestJS:** Provides built-in structure at the cost of heavier decorator/DI boilerplate; our explicit layered Express structure achieves clear separation with less overhead.

## Consequences
- Single language (TypeScript) across frontend, backend, and shared validation schemas.
- Requires a persistent Node process for WebSockets (e.g., Render) rather than pure serverless functions.
- Strict layering keeps Express types out of services and SQL out of controllers.
