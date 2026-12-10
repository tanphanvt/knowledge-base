# Backend — Hệ thống quản lý khoa học công nghệ - đổi mới sáng tạo

Python 3.13 + FastAPI. Part of the evolution-ptsc monorepo.

---

## Setup

```bash
# 1. From repo root, copy env template
make env ENV=local
# Edit infra/environments/local/backend.env with your DATABASE_URL and JWT_SECRET_KEY

# 2. Start full Docker local dev services
make dev

# 3. In another terminal, apply schema and seed demo data through Docker
make db-init-docker

# Optional: install host dependencies for backend-only commands and dev-local
make install-be
```

## Commands

Common lifecycle commands are centralized in the repo-root `Makefile`:

```bash
make migrate
make seed       # init seed: reference data + accounts, no business records
                # add SEED_PROFILE=demo for dummy proposals/tasks (QA/e2e)
make db-init
make db-init-docker
make reset-db
make test-db    # rebuild the ptsc_test template DB that pytest clones per xdist worker
make dev-local
```

Backend-only commands below are for framework-specific work and run from the
`backend/` directory:

```bash
# Activate venv first
source .venv/bin/activate

uv run uvicorn app.main:app --reload --port 8000   # dev mode with hot reload (= `make dev-be` from repo root)

# Migrations
alembic -c alembic.ini upgrade head
alembic -c alembic.ini revision --autogenerate -m "description"
alembic -c alembic.ini downgrade -1
alembic -c alembic.ini current      # which revision is applied?
alembic -c alembic.ini history       # full history

# Tests
pytest
pytest tests/api/v1/test_proposals.py -v
pytest --cov=app --cov-report=term-missing
```

## Environment Variables

Backend env contract stays in `backend/.env.example`.

Environment-specific examples live in:

```txt
infra/environments/<env>/backend.env.example
```

Generate active local files with:

```bash
make env ENV=local
```

The setup script writes `infra/environments/<env>/backend.env`. The FastAPI app reads `infra/environments/local/backend.env` by default when present. If `PTSC_ENV` is set to `local`, `uat`, or `production`, it reads the matching `infra/environments/<env>/backend.env` directly. Alias `prod` maps to `production`.

```bash
PTSC_ENV=local uv run uvicorn app.main:app --reload --port 8000
PTSC_ENV=uat uv run uvicorn app.main:app --reload --port 8000
PTSC_ENV=production uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Supported `ENVIRONMENT` values inside the env file are `development`, `test`, `uat`, and `production`.

```bash
DATABASE_URL=postgresql+asyncpg://user:password@localhost:5432/ptsc_dev
JWT_SECRET_KEY=your-secret-key-min-32-chars
JWT_ALGORITHM=HS256
JWT_ACCESS_TOKEN_EXPIRE_MINUTES=15
JWT_REFRESH_TOKEN_EXPIRE_DAYS=7
CORS_ORIGINS=http://localhost:5173
ENVIRONMENT=development
COOKIE_SECURE=false
COOKIE_SAMESITE=lax
```

For deployment, the backend is built into a Docker image from `backend/Dockerfile` and run by `infra/docker/<env>/docker-compose.yml` alongside the frontend image.
Real environment files live under `/opt/evolution-ptsc/infra/environments/<env>/backend.env`.
Deploy does NOT run migrations — run `alembic upgrade head` by hand inside the backend container; use `scripts/seed.py --profile init` for UAT/production bootstrap and do not run the demo seed outside `local`. `--profile baseline` **cannot bootstrap an empty database** — it commits the departments with no users and trips the deferred `validate_department_seat_integrity` trigger, which demands exactly one HEAD seat per live department. On `ENVIRONMENT=production` the `init` profile needs two explicit env vars: `PTSC_ALLOW_INIT_SEED_PROD=1` plus a strong `PTSC_SEED_PASSWORD` (the guard's only objection to `init` is the shared demo password, so supplying a real one removes it). Set `INITIAL_ADMIN_PASSWORD` too so the seeded admin (`admin@ptsc.com.vn`) does not share that password with everyone else. Never run any seed profile on a database that already holds data. The one server procedure, with exact commands: [database-rebuild.md](../docs/operations/database-rebuild.md).

Production notes:

- Use `CORS_ORIGINS` instead of `ALLOWED_ORIGINS`. The app still accepts the legacy name, but `CORS_ORIGINS` is the canonical env var going forward.
- `CORS_ORIGINS` should be a comma-separated list of exact frontend origins. Do not use wildcard values such as `https://*.vercel.app` when `allow_credentials=True`.
- If frontend and backend are on different hosts, set `COOKIE_SECURE=true` and `COOKIE_SAMESITE=none`.
- In the approved one-domain deployment, prefer `COOKIE_SAMESITE=lax` and exact same-origin API routing through host Nginx.

## Reset / Recreate DB

Runbook chi tiết cho reset database, chạy lại Alembic, seed data ở local Docker và server nội bộ:

- [docs/operations/database-rebuild.md](../docs/operations/database-rebuild.md)

Quick local reset từ repo root:

```bash
make reset-db ENV=local
```

Hard recreate local DB khi schema bị drift hoặc cần sạch tuyệt đối:

```bash
make up
docker exec ptsc_postgres psql -U ptsc -d postgres -v ON_ERROR_STOP=1 \
  -c "DROP DATABASE IF EXISTS ptsc_dev WITH (FORCE);" \
  -c "CREATE DATABASE ptsc_dev OWNER ptsc;"
make db-init ENV=local
```

Khi nâng major version PostgreSQL, không reuse data directory của major cũ. Với server environments, làm theo [runbook nâng major PostgreSQL](../docs/operations/postgres-17-upgrade.md) (máy chủ đang 15.18, đích 17).

---

## Squash Migrations (rare)

**Khi nào**: Sau khi tích lũy nhiều incremental migrations (≥ 5) **trong khi data còn disposable** (chỉ local). Kể từ khi môi trường đầu tiên giữ data thật → **KHÔNG squash nữa**, chỉ thêm `002+`.

**Quy trình tham khảo** (squash 001-009 → 001 ngày 2026-06-04 dùng manual fold
và inventory diff; plan/spec lịch sử đã dọn khỏi repo — xem git history):

```bash
cd backend
source .venv/bin/activate

# 1. Reset DB sạch (clean slate cho autogen so sánh)
docker exec ptsc_postgres psql -U ptsc -d postgres \
  -c "DROP DATABASE IF EXISTS ptsc_dev WITH (FORCE);" \
  -c "CREATE DATABASE ptsc_dev OWNER ptsc;"

# 2. Xóa hết migration files
rm alembic/versions/0*_*.py
rm -rf alembic/versions/__pycache__

# 3. Autogenerate fresh từ models (so sánh empty DB ↔ Base.metadata)
alembic -c alembic.ini revision --autogenerate -m "initial schema"

# 4. Rename file thành 001_initial_schema.py, set revision="001", down_revision=None
mv alembic/versions/<hash>_initial_schema.py alembic/versions/001_initial_schema.py
# Edit file: revision: str = "001" và down_revision: str | None = None

# 5. Thêm Postgres-specific extras vào cuối upgrade() — autogen KHÔNG catch:
#    - GIN index trên JSONB columns (op.execute "CREATE INDEX … USING GIN …")
#    - Functional indexes như LOWER(email) (op.execute "CREATE … LOWER(...) …")
#    - Triggers + functions (op.execute "CREATE OR REPLACE FUNCTION …")
#    Reference: lookup các op.execute() trong git history của 001 cũ.

# 6. Thêm reverse cleanup vào đầu downgrade():
#    op.execute("DROP TRIGGER IF EXISTS …;")
#    op.execute("DROP INDEX IF EXISTS …;")

# 7. Format
uv run ruff check --fix alembic/versions/001_initial_schema.py
uv run ruff format alembic/versions/001_initial_schema.py

# 8. Test trên DB sạch
make db-init
cd backend && pytest tests/test_seed_script.py
```

**Checklist tránh miss:**

- [ ] Models có `index=True` trên FK columns? (ADR-0011 yêu cầu — autogen chỉ catch indexes declared ở model)
- [ ] Composite indexes declared trong `__table_args__` với `Index(...)`?
- [ ] Partial indexes (`postgresql_where=text("deleted_at IS NULL")`) trong `__table_args__`?
- [ ] GIN / functional / trigger được thêm bằng `op.execute()` ở cuối `upgrade()`?
- [ ] `downgrade()` có reverse các thứ trên (drop trigger trước drop bảng)?
- [ ] Filename `001_initial_schema.py`, `revision = "001"`, `down_revision = None`?
- [ ] **Re-stamp MỌI DB đang sống** (dev/test/uat/prod) — revision cũ bị xoá khỏi chain
      nên alembic báo `Can't locate revision identified by '<cũ>'` và cả `stamp 001` lẫn
      `current` đều fail. Fix: `alembic stamp head --purge` (schema không đổi, chỉ ghi lại
      bảng `alembic_version`). DB test còn phải rebuild schema: `DROP SCHEMA public CASCADE`
      + `CREATE SCHEMA public` rồi `alembic upgrade head`.

**Không squash khi:**

- Data đã quan trọng (đã go-live, có user thật) → squash sẽ phá lịch sử + cần data migration phức tạp
- Cần audit trail schema evolution cho compliance
- Branch khác đang dùng migration cũ chưa merge

---

## Architecture

```
backend/
├── app/
│   ├── api/v1/
│   │   └── routers/       # FastAPI routers — thin, delegate to services
│   ├── services/          # Business logic, state machine, SKCT generator
│   ├── crud/              # Data access helpers
│   ├── models/            # SQLAlchemy ORM (async, asyncpg)
│   ├── db/
│   │   └── session.py     # AsyncSession factory, connection pool
│   ├── schemas/           # Pydantic v2 request/response models
│   └── core/
│       ├── config.py      # pydantic-settings
│       ├── security.py    # JWT utils, password hashing
│       └── exceptions.py  # App-level exceptions
└── scripts/
    └── seed.py            # Seed by profile: init (default) / demo / baseline
```

### Layer Rules

```
Routers NEVER call CRUD directly
  ✓ router → service.create(db, data, current_user)
  ✗ router → db.query(Proposal).filter(...)

Services NEVER raise HTTPException
  ✓ service → raise WorkflowError(...)  # let api/deps.py convert it
  ✗ service → raise HTTPException(...)
```

### SKCT Code Generation

Format: `{LĨNH_VỰC}-{YY}-{NNN}` (e.g. `OPR-26-001`) — the prefix is the domain code
(`proposal.domain.code`), not a department code.

- Generated **at the APPROVED step only** — never at draft or submit time. Every call site
  (`proposal_workflow/{intake,implementation,evaluations}.py`) is guarded by `skct_code is None`,
  so a proposal is numbered exactly once.
- Uses `pg_advisory_xact_lock` (**blocking**, not `SELECT FOR UPDATE`) — a concurrent caller waits
  for the holder to commit, then reads the incremented sequence. Lock + sequence framework is shared
  with the Nhiệm vụ KHCN code in [`app/services/_sequence_codes.py`](app/services/_sequence_codes.py).
- `skct_sequences` tracks the count per `(domain_code, year)` — `UNIQUE(domain_code, year)`.
- Throws `409 SKCT_GENERATION_FAILED` once the sequence reaches 999. There is no retry.

---

## API Response Envelope

All endpoints use a consistent envelope:

```json
// Success (list with pagination)
{ "success": true, "data": [...], "meta": { "page": 1, "per_page": 20, "total": 150 } }

// Success (single resource)
{ "success": true, "data": {...} }

// Error
{ "success": false, "data": null, "error": { "code": "PROPOSAL_NOT_FOUND", "message": "...", "details": {...} } }
```

`meta` only appears on paginated list endpoints. `data` is always an object or array — never a scalar.

---

## Database

PostgreSQL via SQLAlchemy 2.x async + asyncpg.

- `pool_size=20, max_overflow=10` (`DB_POOL_SIZE` / `DB_MAX_OVERFLOW`) — the app runs a **single
  uvicorn worker** on purpose, so this caps the whole app at **30 connections** to the self-hosted
  Postgres. uat and production share one cluster, so the real budget is 2 x 30 = 60 out of the
  default `max_connections` 100, leaving room for backups and psql.
  Raised from `5+5` on 2026-09-03 (HT-06): 10 was a visible bottleneck at the ~500-account target,
  and exhausting the pool has no symptom until requests queue for `DB_POOL_TIMEOUT` seconds and then
  500. Watch it through `/api/v1/health/deep`, which reports `checked_out`/`capacity`; the scheduled
  healthcheck turns red at 80%. (Historical note: the original `5+5` figure was chosen against a
  Supabase free-tier connection cap — Supabase was dropped entirely in
  [ADR-0013](../docs/adr/0013-minio-self-host-storage.md).)
- All queries on user-facing tables MUST include `.where(Model.deleted_at.is_(None))`.
- `result_quantitative` is `JSONB` — the shape of "giá trị làm lợi" varies per proposal, so it is kept
  free-form rather than modelled as columns.

## Auth

JWT access token (15 min) + refresh token httpOnly cookie (7 days). Backend-managed — no Supabase Auth.
