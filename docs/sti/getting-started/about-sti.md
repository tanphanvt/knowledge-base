---
sidebar_position: 1
sidebar_label: About PTSC STI
---

# About PTSC STI

PTSC STI is an internal web system that manages the full lifecycle of
innovation and improvement ideas at PTSC. It covers both business flows that
run in parallel:

| Flow | States | Path |
| --- | --- | --- |
| Idea (proposal) | 18 | Draft → Submitted → … → Awarded |
| Science and technology task | 20 | Draft → Submitted → … → Award completed → Closed |

This section of the knowledge base holds the durable knowledge from that
project: design rules, runbooks, and checklists. Each page names its source
document in the project. The project keeps its own documents in its
repository, under `docs/`.

## Stack

| Layer | Technology | Notes |
| --- | --- | --- |
| Frontend | React 19, Vite 8, TypeScript | Zustand for auth, UI, and toast state; TanStack Query v5 for server state; Tailwind CSS 4 |
| Backend | Python 3.13, FastAPI | Pydantic v2, SQLAlchemy 2 async with asyncpg, Alembic, APScheduler |
| Database | PostgreSQL | One container per host, one database per environment |
| Auth | Backend-managed JWT | Access token 15 minutes, held in memory; refresh token 7 days, in an httpOnly cookie |
| Single sign-on | Microsoft Entra ID | Optional, configured per environment |
| File storage | MinIO, self-hosted | S3-compatible API |
| Deploy | Self-hosted GitLab CI, GitLab Container Registry, Docker Compose, host Nginx | Environments: local, UAT, production |

## Environments

| Environment | Purpose |
| --- | --- |
| local | A developer machine. Docker Compose brings up the full stack. |
| UAT | Acceptance testing with realistic data. |
| production | Live use across the company. |

Each environment has its own database and its own application role. The rule
and the reason are in `docs/sti/how-to/`, under "Separate database roles by
environment", when that page lands.

## Where the detail lives

The project documents its own workflow states, permission model, and API
contracts. This knowledge base does not copy them. Read a page here when you
want the rule and the reason. Read the project when you want the current
implementation.

## Source

Written for this knowledge base. Stack facts come from the project README and
its document index. Internal host names, database names, and role names are
replaced with generic names.
