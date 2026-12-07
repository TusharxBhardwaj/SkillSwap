<p align="center">
  <img src="apps/web/public/brand/logo.svg" width="128" height="128" alt="SkillSwap logo" />
</p>

<h1 align="center">SkillSwap – Peer Learning Redefined</h1>

<p align="center">
  <img src="https://img.shields.io/badge/TypeScript-5.6-1A73C8?style=flat-square" alt="TypeScript" />
  <img src="https://img.shields.io/badge/React-18-0B1F3A?style=flat-square" alt="React" />
  <img src="https://img.shields.io/badge/PostgreSQL-16-1A73C8?style=flat-square" alt="PostgreSQL 16" />
  <img src="https://img.shields.io/badge/License-MIT-4A5D78?style=flat-square" alt="MIT License" />
</p>

A peer-to-peer skill-exchange platform for university students. Students list skills they can **teach** and skills they want to **learn**, get ranked by a rule-based explainable matching engine, connect with peers, schedule timezone-safe learning sessions, chat in real time over Socket.IO, collaborate in study groups, and build double-blind Bayesian reputations.

<p align="center">
  <img src="docs/report/screenshots/landing-1440.png" alt="SkillSwap white-coded landing preview" width="840" />
</p>

---

## Monorepo Architecture

- `apps/web` — React 18 + Vite + TypeScript + Radix UI ("The Exchange" design system)
- `apps/api` — Express + Drizzle ORM + PostgreSQL 16 + Socket.IO + pg-boss
- `packages/shared` — Shared Zod schemas, TypeScript types, and domain constants

---

## Quick Start

### Prerequisites
- **Node.js** 20 LTS (or `>= 20.0.0`) and **npm** `>= 10.0.0`
- **Docker Desktop** (for local PostgreSQL 16 + Mailpit via Option A; or use Option B with any PostgreSQL 14+ provider via `DATABASE_URL`)

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment
```bash
cp .env.example .env
```
The default `.env.example` values match `docker-compose.yml`.

### 3. Start Local Infrastructure (Option A)
```bash
docker compose up -d
```
- PostgreSQL 16: `localhost:5432`
- Mailpit UI: `http://localhost:8025` (SMTP on `1025`)

### 4. Build Shared Package, Migrate, and Run Dev Servers
```bash
npm --workspace=packages/shared run build
npm run db:migrate
npm run db:seed:demo
npm run dev
```
- Web app: `http://localhost:5173`
- API server: `http://localhost:4000` (`GET /health`, `GET /health/ready`, `GET /api/v1/ping`, `GET /api/docs` in non-production)

### 5. Quality, Build & Smoke Checks
```bash
npm run lint
npm run typecheck
npm run test
npm run build
npm run smoke
```

### Database Commands
- `npm run db:check` — Verify database connectivity
- `npm run db:status` — Show migration status
- `npm run db:migrate` — Apply pending SQL migrations (`apps/api/src/db/migrations/`)
- `npm run db:seed:demo` — Seed deterministic demo data (blocked when `NODE_ENV=production`)

---

## Documentation Index

- Architecture & ADRs: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/adr/README.md](docs/adr/README.md)
- Database Schema & Migrations: [docs/database/SCHEMA.md](docs/database/SCHEMA.md), [docs/database/MIGRATIONS.md](docs/database/MIGRATIONS.md)
- Matching Algorithm: [docs/algorithm/MATCHING.md](docs/algorithm/MATCHING.md)
- Security Audit: [docs/security/AUDIT.md](docs/security/AUDIT.md)
- Performance & Load Tests: [docs/report/PERFORMANCE.md](docs/report/PERFORMANCE.md)
- Deployment Runbook: [docs/deployment/GUIDE.md](docs/deployment/GUIDE.md)
- Technical Report: [docs/report/SkillSwap_Technical_Report.md](docs/report/SkillSwap_Technical_Report.md) ([PDF](docs/report/SkillSwap_Technical_Report.pdf))
- Interview Preparation Guide: [docs/report/SkillSwap_Interview_Preparation_Guide.md](docs/report/SkillSwap_Interview_Preparation_Guide.md)

---

## Contact Us

- **Email:** [bhardwajtusharbworks@gmail.com](mailto:bhardwajtusharbworks@gmail.com)
- **Phone:** [+91 7305593931](tel:+917305593931)
- **LinkedIn:** [linkedin.com/in/tushar-bhardwaj-55a240318](https://www.linkedin.com/in/tushar-bhardwaj-55a240318)
