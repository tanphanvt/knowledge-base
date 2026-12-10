# Hệ thống quản lý khoa học công nghệ - đổi mới sáng tạo

> Hệ thống web nội bộ quản lý toàn bộ vòng đời Sáng kiến — Cải tiến tại PTSC.

[![pipeline](https://sti-devops-01.ptsc.com.vn/ptsc/sti/badges/stage/pipeline.svg)](https://sti-devops-01.ptsc.com.vn/ptsc/sti/-/pipelines?ref=stage)
[![Version](https://img.shields.io/badge/version-1.0.0-blue)](CHANGELOG.md)
![Stack](https://img.shields.io/badge/stack-React_19_%7C_FastAPI_%7C_PostgreSQL_15.18-0b7285)

---

## Giới thiệu

Quản lý vòng đời sáng kiến từ tạo ý tưởng → đánh giá khả thi → phê duyệt → triển khai → ghi nhận kết quả → báo cáo và khen thưởng.

Hệ thống có **hai luồng nghiệp vụ** chạy song song:

| Luồng | Trạng thái | Đường đi chính |
|-------|-----------|----------------|
| **Ý tưởng** (Proposal) | 18 | `(DRAFT) → SUBMITTED → … → AWARDED_TCT` — `DRAFT` tuỳ chọn |
| **Nhiệm vụ KHCN** (Task) | 20 | `(DRAFT) → SUBMITTED → … → AWARD_COMPLETED → CLOSED` |

State machine đầy đủ + transition matrix: [docs/workflow-spec.md](./docs/workflow-spec.md) (Ý tưởng) · [docs/features/khcn-task-workflow.md](./docs/features/khcn-task-workflow.md) (Nhiệm vụ KHCN).

---

## Tech Stack

| Layer | Công nghệ | Notes |
|-------|-----------|-------|
| **Frontend** | React 19 + Vite 8 + TypeScript | Zustand (auth/ui/toast), TanStack Query v5 (server state), Tailwind CSS 4 |
| **Backend** | Python 3.13 + FastAPI 0.115+ | Pydantic v2, SQLAlchemy 2.x async (asyncpg), Alembic, APScheduler |
| **Database** | PostgreSQL 15.18 | Docker; local chạy `ptsc_dev` riêng, máy chủ dùng chung 1 container với `ptsc_uat` / `ptsc_prod` |
| **Auth** | Backend-managed JWT | Access token 15′ (in-memory) + refresh token 7 ngày (httpOnly cookie); SSO Microsoft Entra ID tùy chọn |
| **File Storage** | MinIO self-host (S3-compatible) | Mọi env; đã thay Supabase Storage ([ADR-0013](./docs/adr/0013-minio-self-host-storage.md)) |
| **Deploy** | GitLab CI + GitLab Container Registry + Docker Compose + host Nginx | Môi trường: `local` · `uat` · `production` |

---

## Prerequisites

| Công cụ | Bản | Cần cho |
|---------|-----|---------|
| **Docker + Docker Compose** | — | Mọi mode — Postgres + MinIO luôn chạy trong Docker |
| **Node.js** | 24.x (CI dùng 24.14.0) | `dev-local`, `test-fe`, `lint`, `typecheck` |
| **pnpm** | 11 | như trên — repo dùng pnpm workspaces, **không dùng npm** |
| **uv** | ≥ 0.12.21 (CI ghim 0.12.21; sàn ở `backend/pyproject.toml` `[tool.uv]`) | Toàn bộ lệnh backend (`install`, `dev-be`, `migrate`, `seed`, `test-be`, `lint`, `audit-be`, `typecheck-be`) đi qua `uv run`/`uv sync` — uv tự dựng `backend/.venv` theo `uv.lock` + `backend/.python-version` (3.13) |

Kiểm tra nhanh:

```bash
docker --version && node --version && pnpm --version && uv --version
```

**Quyền truy cập repo:** origin `sti-devops-01.ptsc.com.vn` chỉ vào được từ mạng nội bộ PTSC (hoặc VPN), và tài khoản GitLab phải có SSH key đã đăng ký (*Preferences → SSH Keys*). Thử trước bằng `ssh -T git@sti-devops-01.ptsc.com.vn`.

Chỉ chạy `make dev` (full Docker) thì **chỉ cần Docker** — ba công cụ còn lại dành cho dev trên host, test và lint.

---

## Quick Start

```bash
# -b dev: nhánh mặc định của remote là `main` (production); feature branch cắt từ `dev`
git clone -b dev git@sti-devops-01.ptsc.com.vn:ptsc/sti.git
cd sti

# 1. Sinh file env (gitignored — không bao giờ commit secret)
make env ENV=local
#    → infra/environments/local/backend.env + frontend.env

# 2. Dựng stack Docker: Postgres + MinIO + backend + frontend
make dev

# 3. Ở terminal khác — migrate schema + seed dữ liệu khởi tạo qua Docker
#    (thêm hồ sơ dummy cho QA/e2e: make seed-docker SEED_PROFILE=demo)
make db-init-docker
```

Sau khi chạy xong:

| Dịch vụ | URL |
|---------|-----|
| Frontend | [http://localhost:5173](http://localhost:5173) |
| API | [http://localhost:8000](http://localhost:8000) |
| API docs (Swagger) | [http://localhost:8000/docs](http://localhost:8000/docs) |
| PostgreSQL | `localhost:5432` — db `ptsc_dev`, user/pass `ptsc` |
| MinIO (S3 API) | `localhost:9000` — bucket `ptsc-attachments`, key/secret `ptsc-local` / `ptsc-local-secret` |
| MinIO Console | [http://localhost:9001](http://localhost:9001) |

Tài khoản demo (chỉ có ở seed `local`): `admin@ptsc.com.vn` / `password123`.

---

## Common Commands

Toàn bộ lifecycle command tập trung ở `Makefile` tại thư mục gốc. Mặc định `ENV=local`. Gõ `make help` (hoặc `make` trơn) để xem danh sách kèm mô tả.

**Môi trường**

```bash
make env ENV=local        # sinh infra/environments/local/*.env (alias: prod=production; FORCE=1 ghi đè file đã có)
```

**Chạy dev**

```bash
make dev          # full Docker: Postgres + MinIO + backend + frontend
make dev-local    # Postgres + MinIO trong Docker, backend + frontend chạy trên host
make dev-fe       # chỉ frontend (Vite) trên host
make dev-be       # chỉ backend (Uvicorn qua uv run) trên host
make up           # bật hạ tầng (Postgres + MinIO)
make down         # tắt hạ tầng
make logs         # xem log container
make ps           # trạng thái container
make stop         # dừng dev server đang chạy trên host
make install      # cài dependency host (uv sync cho BE + pnpm cho FE)
make install-be   # chỉ backend (uv sync)
make install-fe   # chỉ frontend (pnpm install)
```

**Database**

```bash
make db-init-docker    # migrate + seed qua Docker (khuyến nghị cho lần đầu)
make db-init           # migrate + seed + dựng ptsc_test từ host (cần make install trước)
make migrate           # alembic upgrade head (host)
make migrate-docker    # alembic upgrade head qua Docker
make seed              # seed dữ liệu khởi tạo: role/quyền/đơn vị/lĩnh vực + tài khoản + hội đồng
make seed SEED_PROFILE=demo   # thêm Ý tưởng/Nhiệm vụ dummy (QA/e2e)
make reset-db          # downgrade base → migrate → seed → dựng lại ptsc_test (xoá sạch dữ liệu)
make import-template OUT=<thư-mục>       # sinh GÓI mẫu (ho-so.xlsx + files/); OUT=<x.xlsx> → chỉ workbook
make import-history SRC=<gói|file.xlsx> COMMIT=1 # nhập lịch sử Ý tưởng + Nhiệm vụ (kèm file scan nếu là gói)
```

**Chất lượng**

```bash
make test         # pytest (BE, -n auto) + vitest (FE)
make test-be      # chỉ backend
make test-fe      # chỉ frontend
make test-db      # dựng lại sạch DB ptsc_test cho pytest (test-be tự dựng khi chưa có)
make e2e-db       # dựng lại sạch DB ptsc_e2e (migrate + seed demo) cho Playwright — không đụng ptsc_dev
make lint         # ruff check + ruff format --check (BE) + eslint (FE)
make typecheck    # TypeScript (FE)
make typecheck-be # pyright + import-linter (BE) — blocking, khớp CI
make audit        # pip-audit (BE) + pnpm audit (FE) — blocking, khớp CI
make audit-be     # chỉ backend (pip-audit)
make audit-fe     # chỉ frontend (pnpm audit)
make hooks        # opt-in: hook pre-push chạy make lint + make typecheck (~6s)
```

**Vận hành**

```bash
make restore-drill DUMP=<file.dump>   # diễn tập restore vào DB dùng-một-lần (hằng tháng + trước go-live)
make perf                             # load test read path bằng k6 (cần k6 + make dev-local đang chạy)
```

Backend cũng có thể nạp thẳng một file môi trường:

```bash
cd backend
PTSC_ENV=uat fastapi dev app/main.py
PTSC_ENV=production uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Chi tiết từng workspace: [backend/README.md](./backend/README.md) · [frontend/README.md](./frontend/README.md).

---

## Troubleshooting

**`dev-local`: frontend gọi API bị `connection refused`**
Dùng `http://127.0.0.1:8000`, **không** dùng `localhost` — macOS phân giải `localhost` thành `::1` (IPv6) trong khi Uvicorn bind IPv4.

**`make dev-local` tắt khi đóng terminal**
Script chạy foreground nên backend + frontend chết theo terminal. Giữ terminal mở, hoặc dùng `make dev` (Docker) nếu cần chạy nền. Dừng chủ động bằng `make stop`.

**`make dev`: frontend không lên ở :5173 (container `ptsc_frontend` báo `Exited`)**
Container FE tải pnpm qua corepack rồi `pnpm install` lúc khởi động, nên cần mạng tới registry npm. Lỗi
mạng thoáng qua thì Docker tự thử lại tối đa 5 lần; tải được một lần thì pnpm nằm trong volume
`corepack_cache`, lần sau không cần mạng nữa. Xem lý do bằng `docker logs ptsc_frontend`. Hết lượt thử
thì bật lại riêng FE:

```bash
docker compose -f infra/docker/local/docker-compose.yml up -d frontend
```

Hoặc chạy FE trên host (`make install-fe` một lần rồi `make dev-fe`), backend trong Docker vẫn ở :8000.

**Port 5432 / 8000 / 5173 đã bị chiếm**
Thường là một Postgres cài trên host — dừng service đó:

```bash
lsof -nP -iTCP:5432 -sTCP:LISTEN
```

Hoặc đổi cổng của compose `local` như mục dưới (biến `POSTGRES_PORT`, `BACKEND_PORT`, `FRONTEND_PORT`…).

**Chạy 2 checkout song song (full Docker — `make dev`)**
Compose `local` đọc cổng + tiền tố tên container từ biến môi trường, mặc định giữ nguyên như bảng ở Quick Start. Ở checkout thứ hai, tạo `infra/docker/local/.env` (gitignored — compose tự đọc):

```bash
COMPOSE_PROJECT_NAME=sti2     # tách volume + network khỏi checkout đầu (mặc định: local)
PTSC_CONTAINER_PREFIX=sti2    # container sti2_postgres… thay vì ptsc_postgres…
POSTGRES_PORT=5433
MINIO_PORT=9010
MINIO_CONSOLE_PORT=9011
BACKEND_PORT=8001
FRONTEND_PORT=5174
```

Rồi sửa env của checkout đó cho khớp cổng mới: `infra/environments/local/backend.env` → `CORS_ORIGINS=http://127.0.0.1:5174`, `FRONTEND_BASE_URL=http://127.0.0.1:5174`, `S3_PUBLIC_ENDPOINT=http://127.0.0.1:9010`; `frontend.env` → `VITE_API_BASE_URL=http://127.0.0.1:8001`. Mở checkout này bằng `http://127.0.0.1:5174`: cookie không tách theo cổng, nên hai checkout cùng chạy trên `localhost` sẽ đè refresh cookie của nhau (bên kia bị đăng xuất). Ở checkout thứ hai dùng `make down` thay `make stop` (`make stop` diệt tiến trình host ở cổng 8000/5173 mặc định); `make dev-local` vẫn chỉ chạy trên cổng mặc định. Các target DB chạy trên host (`reset-db`, `test-db`, `e2e-db`, `test-be`) vẫn trỏ cổng 5432 của checkout đầu: ở checkout thứ hai export `DATABASE_URL`, `TEST_DATABASE_URL`, `E2E_DATABASE_URL` sang cổng 5433 trước khi chạy, hoặc chỉ dùng các target `*-docker`.

**Database hỏng hoặc muốn làm lại từ đầu**

```bash
make reset-db
```

Trường hợp phức tạp hơn (đổi migration baseline, rebuild DB trên server): mục *Reset / Recreate DB* trong [backend/README.md](./backend/README.md) và runbook [docs/operations/database-rebuild.md](./docs/operations/database-rebuild.md).

**`make test-be` báo thiếu `pytest-xdist` / `psycopg`**
Toàn bộ dev deps nằm trong dependency-group `dev` (không còn extra `.[dev]`); mọi lệnh BE đi qua `uv run`/`uv sync` (`make install`). Cài `uv` rồi chạy lại.

**pytest báo `Chưa có database ptsc_test` hoặc nổ `UndefinedColumnError`**
DB template `ptsc_test` (conftest clone ra cho mỗi worker xdist) còn thiếu hoặc mang schema cũ — thường sau khi sửa baseline `001` hay đổi nhánh. Chạy `make test-db` để dựng lại sạch.

---

## Project Structure

```
sti/                     # monorepo (pnpm workspaces)
├── frontend/            # React SPA; production build → Nginx Docker image
├── backend/             # FastAPI package; production image từ backend/Dockerfile
├── infra/
│   ├── docker/          # docker-compose theo môi trường (local/uat/production)
│   └── environments/    # file env mẫu + file env thật (gitignored)
├── scripts/             # setup env, dev up/down, migrate, test, CI helper, deploy
├── tests/e2e/           # Playwright E2E (suite @critical chạy trong CI)
├── perf/                # Load test k6 (make perf)
├── docs/                # Toàn bộ tài liệu dự án — xem docs/README.md
├── ds-bundle/           # Bundle design system xuất cho công cụ ngoài
├── Makefile             # Toàn bộ lifecycle command
├── VERSION              # Phiên bản hiện tại
└── CHANGELOG.md         # Lịch sử thay đổi
```

---

## Documentation

| Tài liệu | Mục đích |
|----------|----------|
| 📚 [docs/README.md](./docs/README.md) | **Hub điều hướng toàn bộ tài liệu (Diataxis) — bắt đầu ở đây** |
| [AGENTS.md](./AGENTS.md) | Hướng dẫn cho AI agent — stack, quy tắc code, gotcha nghiệp vụ |
| [DESIGN.md](./DESIGN.md) | Design system v5.0 — token, palette, typography, layout |
| [docs/workflow-spec.md](./docs/workflow-spec.md) · [docs/rbac.md](./docs/rbac.md) | State machine Ý tưởng · RBAC v7 hybrid — 3 trụ cột, catalog 80 ô / 20 resource, ma trận quyền |
| [docs/tutorials/proposal-lifecycle.md](./docs/tutorials/proposal-lifecycle.md) | Tutorial: đưa một Ý tưởng từ lúc nộp tới trao giải TCT trên stack local — lệnh `curl` + đường đi trên giao diện |
| [backend/README.md](./backend/README.md) · [frontend/README.md](./frontend/README.md) | Setup, command, kiến trúc, quy ước sinh mã SKCT theo từng workspace |
| [CHANGELOG.md](./CHANGELOG.md) | Lịch sử thay đổi (Keep a Changelog) |

**Source of truth** — docs mâu thuẫn code thì tin code:

- API contract → `backend/app/api/v1/*.py`
- DB schema → `backend/app/models/*.py` + `backend/alembic/versions/`

---

## Contributing

- **Nhánh = môi trường**: `dev` → `stage` → `main`. Feature branch cắt từ `dev`. (Nhánh `stage` deploy vào môi trường tên `uat` — tên nhánh và tên env cố ý không trùng.)
- **Commit theo [Conventional Commits](https://www.conventionalcommits.org/)**: `feat:`, `fix:`, `refactor:`, `docs:`, `chore:`.
- **CI phải xanh trước khi merge** — GitLab stage `test`, 6 job: `backend_quality` (ruff · pyright · alembic round-trip + `alembic check` · pytest ≥93% với MinIO thật · pip-audit), `frontend_quality` (eslint · tsc · build · vitest · pnpm audit), `secret_scan` (gitleaks trọn lịch sử), `docs_check` (link · Makefile · độ rộng dòng · một file chỉ dẫn AGENTS.md), `api_types_fresh` (`api.gen.ts` khớp OpenAPI), `e2e_critical` (Playwright `@critical` — `.gitlab/ci/quality.yml`).
- Trước khi mở MR, chạy đủ các cổng CI chặn cứng: `make lint && make typecheck && make typecheck-be && make test && make audit` (hoặc bật hook pre-push: `make hooks`). Checklist đầy đủ nằm sẵn trong MR template — xem [CONTRIBUTING.md](./CONTRIBUTING.md).
- Đổi API contract ở backend → chạy `pnpm gen:api` trong `frontend/` để cập nhật `src/types/api.gen.ts` (job `api_types_fresh` kiểm tra file này không stale).

Quy ước Git đầy đủ + pipeline CI→deploy + cách cắt mốc release: [docs/code-standards.md §12](./docs/code-standards.md#12-git-nhánh-release).

Quy tắc code bắt buộc đọc trước khi sửa code: [docs/code-standards.md](./docs/code-standards.md).

---

*Dự án nội bộ PTSC — đang phát triển. Thay đổi gần nhất: xem [CHANGELOG.md](./CHANGELOG.md).*
