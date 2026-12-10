# Deployment Plan — Hệ thống quản lý khoa học công nghệ - đổi mới sáng tạo

> **Loại:** Operational Guide — Deployment
> **Dự án:** Hệ thống quản lý khoa học công nghệ - đổi mới sáng tạo
> **Phiên bản:** 3.0
> **Ngày cập nhật:** 2026-09-02
> **Trạng thái:** Active — quy trình deploy chuẩn cho go-live ~500 user (triển khai theo đợt)
> **Nguồn sự thật pipeline:** `.gitlab-ci.yml` + `.gitlab/ci/` + `scripts/ci/` (GitLab tự host `sti-devops-01.ptsc.com.vn/ptsc/sti`, từ 2026-08-19). Tài liệu này mô tả topology và quy trình vận hành; mâu thuẫn với pipeline → tin pipeline. Đường GitHub Actions / GHCR cũ đã chết (`.github/` gỡ hẳn 2026-10-04).
> **Target đã chốt:** Server nội bộ public internet qua domain chính thức.

---

## A. Deployment Target

### A.1 Mục tiêu

Hệ thống chạy trên server nội bộ của Tổng công ty, nhưng public qua domain để người dùng bên ngoài internet truy cập được website.

Mục tiêu ưu tiên:

- Không dùng Vercel / Render free tier cho production.
- Chỉ public cổng HTTPS 443 ra internet.
- Backend và database không expose trực tiếp ra internet; object storage chỉ expose
  DUY NHẤT qua path `/<bucket>/` trên chính domain app (Kong) để browser PUT/GET presigned URL (§G.3).
- Deploy đơn giản, dễ bàn giao cho IT nội bộ, phù hợp modular monolith.

### A.2 Stack chuẩn

| Component | Chọn | Ghi chú |
| --- | --- | --- |
| Reverse proxy / TLS | **Nginx** | Terminate HTTPS, proxy `/` về frontend container và `/api` về backend |
| App runtime | **Docker Compose** | Chạy frontend Nginx container, backend FastAPI và các dịch vụ phụ trợ |
| Database | **PostgreSQL** | Nội bộ, private network only |
| File storage | **MinIO self-host (S3-compatible)** | Container chia sẻ 3 env; đã thay Supabase Storage (ADR-0013) |
| Frontend | React/Vite static build | Build thành Docker image, Nginx runtime serve `dist` |
| Backend | FastAPI + Uvicorn | Chạy trong container, không public trực tiếp |
| TLS certificate | Enterprise CA hoặc Let's Encrypt | Tùy hạ tầng domain/firewall của Tổng công ty |

### A.3 Topology khuyến nghị

```text
Internet
  |
  | HTTPS 443
  v
Public DNS / Firewall / WAF
  |
  v
Nginx reverse proxy
  |-- proxy / -> frontend Nginx container
  |-- proxy /api/* -> backend FastAPI container
  |
  v
Docker Compose app network
  |-- backend: FastAPI
  |-- postgres: PostgreSQL
  |-- minio: S3-compatible object storage
```

Không public các cổng sau ra internet:

- FastAPI/Uvicorn: `8000`
- PostgreSQL: `5432`
- MinIO API/console: `9000`, `9001`
- Docker daemon socket

### A.4 Sizing

- **~500 user toàn Tổng công ty: ≥ 4 vCPU / 8 GB RAM / 80 GB SSD** cho một máy chạy cùng lúc backend +
  frontend + Postgres + MinIO; 80 GB để chỗ cho đính kèm (20 MB × 5 tệp/hồ sơ) và bản backup tại chỗ.
  Máy thật đã soát ở [go-live-checklist §A6](operations/go-live-checklist.md).
- **Chạy thử / môi trường nhỏ: ≥ 2 vCPU / 4 GB RAM / 40 GB SSD** — build image tại chỗ ngốn RAM.
- **Không HA:** backend chạy **1 worker** cố ý ([system-architecture §13.1](system-architecture.md)) —
  deploy hoặc restart là downtime ~30–60s, nên lên lịch ngoài giờ làm việc và báo trước.

(Chuyển từ runbook VPS cũ khi gỡ file đó — TL-11, 2026-11-27.)

---

## B. Domain Và Network

### B.1 Domain

Khuyến nghị dùng **một domain duy nhất** cho frontend và API:

```text
https://skct.ptsc.vn
https://skct.ptsc.vn/api/v1/...
```

Lý do:

- Cookie refresh token đơn giản hơn: `COOKIE_SAMESITE=lax`.
- CORS đơn giản hơn: chỉ cần allow đúng origin frontend.
- Giảm lỗi cross-site cookie khi browser thay đổi chính sách privacy.

Nếu bắt buộc tách domain:

```text
https://skct.ptsc.vn
https://api-skct.ptsc.vn
```

khi đó dùng:

```env
COOKIE_SECURE=true
COOKIE_SAMESITE=none
CORS_ORIGINS=https://skct.ptsc.vn
```

> **⚠️ Gotcha — demo split-origin (QA 2026-06-04).** Bản demo đang chạy FE `www.ptscskct.com` + API `evolution-ptsc.onrender.com` (khác origin). Nếu backend **không** set `COOKIE_SAMESITE=none` + `COOKIE_SECURE=true`, cookie refresh (mặc định `SameSite=lax`) **không được gửi** khi reload → `POST /auth/refresh → 401` → user văng về `/login` mỗi lần F5 / mở deep-link. Khi tách origin **bắt buộc** set trên backend (Render): `COOKIE_SAMESITE=none`, `COOKIE_SECURE=true`, và `CORS_ORIGINS` chứa đúng origin FE (`https://www.ptscskct.com`). FE đặt `VITE_API_BASE_URL=https://evolution-ptsc.onrender.com` (EventSource notifications cũng dựa vào biến này).
>
> Kể cả `SameSite=none`, nhiều trình duyệt đang siết third-party cookie → giải pháp bền nhất vẫn là **same-origin** (reverse-proxy `/api` qua cùng domain FE) như khuyến nghị mục B.1. Prod self-host Docker + Nginx same-origin **không** gặp lỗi này.
>
> **Infra free-tier (QA-012):** API onrender.com free-tier spin-down khi nhàn rỗi → cold start chậm + thỉnh thoảng `ERR_CONNECTION_CLOSED`. Chỉ chấp nhận cho demo; prod dùng host nội bộ theo mục A.
>
> **Demo PII (QA-001):** demo role-picker ở `/login` liệt kê tên + email chuyên viên thật và cho đăng nhập không mật khẩu. Production build phải gate picker này sau `import.meta.env.DEV`; nếu demo public, nên dùng tên/email giả trong `seed.py`.

### B.2 Firewall

Chỉ mở inbound từ internet:

| Port | Service | Public? |
| --- | --- | --- |
| 80 | HTTP redirect sang HTTPS / ACME challenge | Optional |
| 443 | HTTPS qua Nginx | Yes |
| 22 | SSH | Không public rộng; chỉ VPN / bastion / allowlist |
| 8000 | FastAPI | No |
| 5432 | PostgreSQL | No |
| 9000/9001 | MinIO | No |

---

## C. Nginx

### C.1 Vai trò

Nginx làm 3 việc:

1. Terminate HTTPS.
2. Proxy `/` về frontend Nginx container.
3. Proxy `/api/*` về backend FastAPI.

### C.2 Cấu hình tham khảo

```nginx
server {
    listen 80;
    server_name skct.ptsc.vn;
    server_tokens off;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name skct.ptsc.vn;
    server_tokens off;  # không lộ phiên bản Nginx ở header Server và trang lỗi

    ssl_certificate /etc/nginx/certs/skct.ptsc.vn.crt;
    ssl_certificate_key /etc/nginx/certs/skct.ptsc.vn.key;

    client_max_body_size 25m;

    # Nén JSON của API (asset frontend đã nén sẵn trong container frontend). KHÔNG thêm
    # text/event-stream — nén là sự kiện SSE bị giữ lại trong bộ đệm.
    gzip on;
    gzip_vary on;
    gzip_min_length 1024;
    gzip_types application/json;

    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
    add_header X-Frame-Options "DENY" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Permissions-Policy "geolocation=(), microphone=(), camera=()" always;

    location / {
        proxy_pass http://127.0.0.1:18013;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $remote_addr;  # GHI ĐÈ — không $proxy_add_x_forwarded_for (nối thêm → client tự đặt IP, né rate-limit /login)
        proxy_set_header X-Forwarded-Proto https;
    }

    location /api/ {
        proxy_pass http://127.0.0.1:8000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $remote_addr;  # GHI ĐÈ — không $proxy_add_x_forwarded_for (nối thêm → client tự đặt IP, né rate-limit /login)
        proxy_set_header X-Forwarded-Proto https;
        proxy_set_header X-Request-Id $request_id;
        # SSE (thông báo realtime): không buffer, giữ kết nối lâu
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 3600s;
        proxy_set_header Connection '';
    }

    location /health {
        proxy_pass http://127.0.0.1:8000/health;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto https;
    }
}
```

`X-Forwarded-Proto https` là **bắt buộc**: thiếu nó backend không biết đang chạy HTTPS, cookie
refresh không mang `Secure` đúng — đăng nhập xong F5 là văng ra.

Lưu ý: `frontend/vercel.json` chỉ còn phục vụ bản demo public (AR-1), không dùng cho uat/production. Các rewrite và security headers cần được cấu hình tại reverse proxy self-host.

---

## D. Docker Compose

### D.1 Dịch vụ production

Compose production nên gồm:

- `backend`: FastAPI app.
- `postgres`: PostgreSQL, nếu IT không cung cấp DB riêng.
- `minio`: object storage nội bộ, nếu IT không cung cấp S3-compatible storage riêng.
- KHÔNG có service `migrate` trong compose: migration là lệnh riêng `migrate-release` của agent deploy trên VM, chạy giữa `install-release` và `activate-release` — xem F.2.

Khuyến nghị không chạy frontend bằng Vite dev server trong production. Frontend phải build thành Docker image có Nginx runtime serve static bundle.

### D.2 Nguyên tắc container

- Dùng image có tag rõ ràng, không dùng `latest` cho production.
- Dùng `restart: unless-stopped` cho backend/postgres/minio.
- Secret nằm trong env thật của từng môi trường, không commit vào repo.
- Mount volume riêng cho PostgreSQL và MinIO.
- Chỉ bind port backend lên `127.0.0.1:8000`, không bind `0.0.0.0:8000`.

---

## E. Environment Variables

### E.0 Project-level env presets

Repo có env presets để chạy hoặc build theo đúng môi trường ngay trong project:

```txt
infra/environments/local/
infra/environments/uat/
infra/environments/production/
```

Kích hoạt một môi trường local:

```bash
pnpm env:local
pnpm env:uat
pnpm env:production
pnpm env:production -- --force  # switch existing active env files
```

Build frontend theo Vite mode:

```bash
pnpm build:local
pnpm build:uat
pnpm build:production
```

Backend có thể đọc trực tiếp env mode file:

```bash
cd backend
PTSC_ENV=uat fastapi dev app/main.py
PTSC_ENV=production uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Các file `*.env.example` là preset trong repo. Runtime env thật nằm ở `infra/environments/<env>/*.env` trong workspace/self-host bundle hoặc ở vị trí server tương ứng do deploy script copy ra, và không commit vào repo.

### E.1 Frontend build env

Nếu dùng một domain duy nhất:

```env
VITE_API_BASE_URL=https://skct.ptsc.vn
```

Frontend KHÔNG còn biến storage nào: browser PUT thẳng lên presigned URL do backend ký, hostname nằm trong chính URL đó (ADR-0013). Hostname đó là chính domain app nên CSP `'self'` đã đủ (`frontend/nginx.conf`); riêng demo `frontend/vercel.json` vẫn phải khai host storage của nó.

### E.2 Backend env

```env
DATABASE_URL=postgresql+asyncpg://sti_prod_app:<password>@192.168.23.224:5432/ptsc_prod
JWT_SECRET_KEY=<random-secret-min-32-chars>
JWT_ALGORITHM=HS256
JWT_ACCESS_TOKEN_EXPIRE_MINUTES=15
JWT_REFRESH_TOKEN_EXPIRE_DAYS=7

CORS_ORIGINS=https://skct.ptsc.vn
ENVIRONMENT=production
COOKIE_SECURE=true
COOKIE_SAMESITE=lax

ENABLE_REALTIME_SSE=true
```

### E.3 Storage env (MinIO self-host — ADR-0013)

`backend.env` của TỪNG env (Supabase đã gỡ hẳn):

```env
S3_ENDPOINT=http://minio:9000              # BE → storage, mạng nội bộ compose
S3_PUBLIC_ENDPOINT=https://<domain-app>    # = FRONTEND_BASE_URL; Kong route /<bucket>/ → MinIO, chữ ký ký theo Host này
S3_BUCKET=ptsc-attachments-<env>           # uat | prod
S3_ACCESS_KEY=ptsc-<env>-app               # service account per-env do minio-init tạo
S3_SECRET_KEY=<strong-secret>
S3_REGION=us-east-1
```

Root credentials của MinIO KHÔNG nằm trong repo (`minio.env.example` đã gỡ 2026-08-19) —
MinIO chạy trên VM data do đội hạ tầng quản; app chỉ cầm tài khoản IAM có quyền trên
bucket của chính nó. Endpoint **không được chứa path**
(giới hạn minio-py; Settings validator chặn ngay lúc boot).

---

## F. Database

### F.1 PostgreSQL

Production DB:

- PostgreSQL 15.18 — image `postgres:15.18-bookworm` (container `sti-postgres`). CI và local ghim
  CÙNG bản từ 2026-09-30 (HT-16); nâng lên 17 là việc mở ở go-live checklist.
- Database production: `ptsc_prod` trong shared PostgreSQL container.
- User riêng: `ptsc`.
- Backup hằng ngày.
- Không public port `5432`.

Runbook nâng major (15 → 17) / clean rebuild: [docs/operations/postgres-17-upgrade.md](operations/postgres-17-upgrade.md).

### F.2 Migration

**Từ 2026-11-03 migration chạy TỰ ĐỘNG trong job deploy**, cả UAT lẫn production: job deploy gọi
`install-release` → **`migrate-release <sha>`** → `activate-release`. `install`/`activate` vẫn không
bao giờ đụng database (contract giữ `DATABASE_MIGRATION_ALLOWED=false`, thêm
`MIGRATE_RELEASE_ALLOWED=true`); chỉ lệnh riêng `migrate-release` mới đụng
([`infra/vm-agents/common/db-migrate-lib-v1`](../infra/vm-agents/common/db-migrate-lib-v1)):

1. `alembic current` bằng CHÍNH image backend của release vừa cài (`docker compose run`, cùng
   env/network với service thật). Đã `(head)` ⇒ `MIGRATION_STATUS=not-required`, không làm gì.
2. Backup: `pg_dump -Fc` bằng image `postgres:15.18-bookworm` (pin digest), dùng kết nối của chính
   backend, ra file trên VM app — UAT `/opt/evolution-ptsc/runtime/uat/db-backups/`, production
   `/root/sti-ci-backups/db-before-migrate/` (giữ 10 bản mới nhất; bản lưu lâu vẫn là backup hằng
   đêm ở VM data). `pg_restore --list` đọc lại được mới tính là có backup.
3. `alembic upgrade head` — cả lượt trong một transaction nên hỏng là rollback về revision cũ.
   Ngoại lệ: migration có `autocommit_block()` (`007`) commit luôn mọi revision đi trước nó.
4. `alembic current` phải `(head)`.

Bước nào hỏng thì job đỏ và **release mới CHƯA bật** — VM vẫn chạy release cũ trên schema cũ. Nếu
schema đã đổi một phần, restore từ file ở `DATABASE_BACKUP_FILE` trong log job
([backup-restore-runbook](operations/backup-restore-runbook.md)).

Hỏng ở `007` là trường hợp riêng, **KHÔNG restore** (restore mất mọi ghi sau bản dump) dù log job
gợi ý: DB dừng ở `006` đã commit, chạy lại job là đi tiếp và `007` tự dọn index hỏng. Trong lúc chờ,
release cũ chạy trên `006`: chỉ việc lưu cột Thư ký riêng ở ma trận quyền bị 422.

- **UAT:** tự động hoàn toàn trong `deploy_stage`.
- **Production:** vẫn là MỘT nút `deploy_production` (manual). `production_preflight` chạy
  [`scripts/ci/check-migration-gate.sh`](../scripts/ci/check-migration-gate.sh) chỉ để BÁO
  (`MIGRATION_CHANGE=present|none`): release có migration thì câu xác nhận của nút nói rõ trước khi
  bấm. Biến `MIGRATION_APPLIED` cũ (HT-04) đã gỡ.
- **Rollback (`rollback_production`) chỉ lùi CODE**, không gọi `migrate-release` — schema mới vẫn
  ở lại. Code cũ chạy được trên schema mới khi migration chỉ THÊM (cột nullable, bảng mới); migration
  đổi/xoá cột phải tính đường lùi riêng trước khi merge. Ngoại lệ đã biết: lùi qua migration `006`
  thì lưu cột `AUTHORITY_AIDE/SECRETARY` ở ma trận quyền lỗi 422 ([ADR-0021](adr/0021-thu-ky-cham-ho-lanh-dao.md)).
  ⚠️ **Lùi qua migration `009` KHÔNG được chỉ lùi code**: `009` đổi mã trạng thái Ý tưởng, code cũ
  đọc hồ sơ ở `REPORT_*` là lỗi 500 ở danh sách Ý tưởng. Phải `alembic downgrade 008` (bằng image có
  revision `009`) TRƯỚC khi lùi code; hạ cấp mất phân biệt «Lãnh đạo BPCT đã duyệt». Deploy bản có
  `009` lúc vắng người dùng — khoảng giữa `migrate-release` và `activate-release` dính cùng lỗi
  ([ADR-0022](adr/0022-lanh-dao-bpct-duyet-bao-cao.md)).

Chạy tay (lần đầu dựng DB, hoặc ngoài pipeline), trên VM:

```bash
PTSC_ENV=production docker compose -f infra/docker/production/docker-compose.yml run --rm backend alembic upgrade head
```

Nếu chạy backend trực tiếp trên host:

```bash
cd backend
DATABASE_URL=postgresql+asyncpg://ptsc:<password>@localhost:5432/ptsc_prod alembic upgrade head
```

### F.3 Seed

Seed chỉ chạy **một lần, ngay sau `alembic upgrade head` trên schema rỗng** — không bao giờ trên DB
đang có data (phần RBAC đã hợp nhất theo khoá từ KT-12, nhưng các seeder nghiệp vụ chưa ai kiểm
cho DB có người dùng — xem §F.3.1). DB rỗng dựng bằng
`--profile init`; trên `ENVIRONMENT=production` guard chỉ mở khi có `PTSC_ALLOW_INIT_SEED_PROD=1` +
`PTSC_SEED_PASSWORD` thật. `--profile baseline` **không** dựng được DB rỗng (trigger ghế Trưởng nổ
`23514`), `demo` cấm tuyệt đối trên production. Quy trình DUY NHẤT, đủ lệnh:
[operations/database-rebuild.md](operations/database-rebuild.md).

Profile `baseline` ghi ([seeders/authz.py](../backend/scripts/seeders/authz.py) +
[orchestrator.py](../backend/scripts/seeders/orchestrator.py)):

- `permissions` — 80 ô từ catalog v7
- `group_types` + `group_roles` + `group_role_permissions` + `group_role_conflicts` (SoD) + `groups` toàn cục
- `system_roles` + `system_role_permissions` — chỉ `admin` có ô (9 ô SYSTEM); `member` KHÔNG có dòng
  nào, quyền của nó là quyền nền (`permissions.is_baseline`)
- departments/domains ban đầu
- tài khoản admin đầu tiên khi `PTSC_CREATE_INITIAL_ADMIN=1` (`INITIAL_ADMIN_EMAIL` +
  `INITIAL_ADMIN_PASSWORD` ≥ 12 ký tự, chặn `password123` và mọi chuỗi chứa `change-me`)

#### F.3.1 Seed RBAC HỢP NHẤT, không revoke — gỡ quyền phải đi đường riêng

Từ 2026-09-29 (KT-12) seeder RBAC ([authz.py](../backend/scripts/seeders/authz.py)) **hợp nhất theo
khoá tự nhiên** thay cho xoá-rồi-ghi. Trước đó `DELETE system_roles` + `DELETE permissions` với
`ON DELETE CASCADE` cuốn theo mọi dòng `user_system_roles` (mọi admin mất quyền) và ô của vai trò tuỳ
chỉnh. Nay `seed_authz_v7`:

- `permissions` / `system_roles` / `group_roles`: upsert theo mã. Hàng **rời catalog** chỉ bị dọn khi
  không còn ai giữ; còn người giữ thì bỏ qua + in cảnh báo `!`. Vai trò của nhóm `OVERSIGHT` (tuỳ
  chỉnh, admin tạo lúc chạy) không bao giờ bị coi là rời catalog.
- `group_role_permissions`: chỉ **THÊM** ô default của ô quyền MỚI hoặc vai trò MỚI (so với ảnh chụp
  trước lượt seed). Ô cũ admin đã bỏ tick ở `/admin` thì để yên — đắp lại là mỗi lần deploy âm thầm
  cấp lại quyền đã cố ý thu. Hệ quả: đổi default của một ô CŨ cho một vai trò CŨ (thêm hay bớt)
  **không** tới được DB đã seed qua đường này.
- `system_role_permissions` của `admin`: thêm cho đủ các ô SYSTEM.

Vì vậy **gỡ một action khỏi dict KHÔNG còn là revoke** khi seed lại. Muốn ma trận của một env về
đúng default: `python scripts/seed.py --reset-rbac-defaults` (chạy độc lập, không kèm `--profile`;
hợp nhất từ vựng trước nên ô MỚI cũng lên; xoá ô admin tick tay của vai trò chức trách; role tuỳ
chỉnh giữ nguyên; tự bump `rbac_cache_version`; trên production cũng đòi
`PTSC_ALLOW_BASELINE_SEED_PROD=1`).

Env giữ data thật mà một release GỠ quyền và không muốn reset cả ma trận, chọn 1 trong 2:

- Baseline `001` chưa đóng băng (không có data thật) → `make reset-db` cho mọi env đã seed.
- Đã có env giữ data thật → thêm migration `002+`: `DELETE FROM group_role_permissions` (hoặc
  `system_role_permissions`) cho ô bị gỡ, rồi `UPDATE rbac_cache_version SET version = version + 1`
  (không bump thì worker đang chạy vẫn phục vụ cache quyền cũ).

Áp dụng cho release 2026-07 (HĐNV trước Thẩm định): `tasks:review_council` chuyển từ Ban TGĐ sang
Bộ phận đầu mối. Chưa gỡ ô cũ thì TGĐ/PTGĐ qua được cổng router nhưng vẫn bị `task_council_service`
chặn 403 `TASK_NOT_BPDM_CHAIR` — không thủng quyền, nhưng ma trận `/admin` hiển thị sai cho tới khi
dọn. RBAC v7: ô này thuộc vai trò nhóm `FOCAL_POINT/CHAIR`, nên bản dọn tương đương là xoá dòng khỏi
`group_role_permissions` (rồi bump `rbac_cache_version` y như trên).

---

## G. File Storage (MinIO self-host — ADR-0013)

### G.1 Kiến trúc

```text
Browser -> Backend pre-sign -> presigned PUT (https://<domain-app>/<bucket>/…) -> Kong -> MinIO -> Backend confirm
```

MinIO là container **CHIA SẺ 3 env** (mirror cách dùng Postgres): 1 container
`ptsc_minio`, volume `ptsc_minio_data`, network `ptsc_shared`; mỗi env một bucket
`ptsc-attachments-<env>` + một service account riêng do `minio-init` provision
(idempotent, chạy mỗi lần deploy). Backend giữ 2 client: internal (`S3_ENDPOINT`)
cho ops server-side, public (`S3_PUBLIC_ENDPOINT`) để ký URL trả về browser —
chữ ký S3 gắn Host nên hai endpoint phải tách.

Source liên quan: `backend/app/core/storage.py`, `backend/app/services/_attachment_pipeline.py`,
`frontend/src/lib/upload/signedUpload.ts`.

Chưa env nào giữ data thật → **không có bước migrate file** khi chuyển từ Supabase.

### G.2 Bước cài đặt trên server

1. Đặt root creds cho container MinIO trên VM data (giống nhau cho cả hai môi trường máy chủ;
   `MINIO_API_CORS_ALLOW_ORIGIN` liệt kê mọi origin app). ⚠️ Preset `minio.env.example` đã gỡ khỏi
   repo 2026-08-19 — MinIO nay do đội hạ tầng quản trên VM, ngoài repo.
2. Điền khối `S3_*` trong `backend.env` của từng env (§E.3).
3. `S3_PUBLIC_ENDPOINT` = domain app của env (= `FRONTEND_BASE_URL`), KHÔNG phải host máy
   data — tên đó không có trên DNS công khai (§G.3).
4. Kong (`infra/kong/kong.yml`, service `sti-storage`) đi theo release — không có bước tay.
   Đổi `S3_ENDPOINT` hay tên bucket thì sửa route cùng lúc (`test_deploy_config.py` khoá).
5. Deploy như thường. ⚠️ Compose của `uat`/`production` KHÔNG còn service `postgres`/`minio`/`minio-init`
   — Postgres và MinIO chạy trên VM data riêng, dựng độc lập với deploy app.
6. Thêm volume `ptsc_minio_data` vào lịch backup (cùng nhóm với backup DB).
7. **Đặt quota cho từng bucket** (chạy một lần trên VM data, idempotent — chạy lại chỉ ghi đè số):

   ```bash
   mc alias set data http://127.0.0.1:9000 "$MINIO_ROOT_USER" "$MINIO_ROOT_PASSWORD"
   mc quota set data/ptsc-attachments-prod --size 30gi
   mc quota set data/ptsc-attachments-uat  --size 10gi
   mc quota set data/ptsc-attachments-demo --size 5gi
   mc quota info data/ptsc-attachments-prod   # xác nhận
   ```

   Cộng lại 45 GiB trên đĩa 80 GB, còn chỗ cho Postgres + backup tại chỗ. Đổi số thì
   sửa cả ở đây lẫn `infra/docker/local/docker-compose.yml` để local không lệch server.

### G.3 Expose có kiểm soát (ngoại lệ của §A.1)

Đường ra internet DUY NHẤT của MinIO là path `/<bucket>/` trên chính domain app: Kong
(route `sti-storage`) chuyển sang `S3_ENDPOINT` với `preserve_host: true` (chữ ký ký theo
Host — mất Host là 403 `SignatureDoesNotMatch`) và `strip_path: false`. Cùng origin nên
không cần DNS, cert, CORS hay mục CSP riêng, và máy data vẫn chỉ nằm trong LAN. Console 9001
**không** expose ở uat/production (chỉ mở ở compose local). App dùng service account
per-bucket; root credentials không rời server.

Kiểm chứng từ một máy **ngoài mạng nội bộ** (4G): mở một hồ sơ có ảnh bìa và tệp đính kèm,
ảnh hiện, tải được, upload được; DevTools → Network thấy URL tệp bắt đầu bằng domain app.

> **Phương án cũ (không dùng nữa):** host riêng `files.<domain>` qua Nginx trên máy data. Bị
> bỏ 2026-11-07 vì tên đó (và `sti-data-01.ptsc.com.vn`) không có trên DNS công khai, nên
> người dùng ngoài mạng nội bộ không xem/tải/upload được tệp. Phần dưới giữ để tham khảo.

**Chứng chỉ cho `files.<domain>` (phương án cũ — HT-10).** Host cert hiện tại chỉ phủ
`skct.ptsc.vn`, không có wildcard (§C.2), nên tên miền này cần cert riêng. Không có nó thì
presigned URL của tệp đính kèm hoặc hỏng, hoặc chạy plaintext — hỏng luồng lõi, hoặc lộ tài
liệu nội bộ. Hai đường, chọn một:

| Đường | Khi nào | Lệnh / bước |
| --- | --- | --- |
| PKI nội bộ (mặc định) | Tên miền nội bộ, hạ tầng on-prem | Xin IT TCT cấp cert có SAN đúng `files.<domain>`. **Xong phải nạp CA vào biến CI `HEALTHCHECK_CA_BUNDLE`** (kiểu File) — runner chưa tin CA nội bộ. |
| Let's Encrypt DNS-01 | `files.<domain>` là tên công khai | `certbot certonly --dns-<provider> -d files.<domain>`. HTTP-01 KHÔNG chạy được: `location /` nuốt cả `/.well-known/`. |

Cấu hình Nginx đầy đủ (đã có `ssl_certificate`, redirect 80→443, chặn Console, tắt buffering
cho upload 100 MB): [`infra/docker/production/nginx-files.conf.example`](../infra/docker/production/nginx-files.conf.example).

Kiểm chứng — đây là bằng chứng để tick ô TLS trong go-live checklist, không phải trí nhớ:

```bash
bash scripts/ops/verify-files-tls.sh files.<domain>
# CA nội bộ: CA_BUNDLE=/etc/ssl/ptsc/ca.crt bash scripts/ops/verify-files-tls.sh files.<domain>
```

Chạy từ **một máy người dùng thật**, không phải trên chính server: thứ cần chứng minh là chuỗi
cert hợp lệ với client.

### G.4 Bản demo public (Render + Vercel)

Demo dùng CHUNG MinIO này qua `https://files.<domain>`, nhưng bucket + key RIÊNG
(`ptsc-attachments-demo`, service account demo do `minio-init` của production tạo).
Render chỉ cầm key demo — không cầm root và không cầm key của env khác. Đặt trên Render:
`S3_ENDPOINT=S3_PUBLIC_ENDPOINT=https://files.<domain>` + `S3_BUCKET=ptsc-attachments-demo`.
Demo CHỈ có storage sau khi DNS + TLS + Nginx lên sóng.

> **Rủi ro đã chấp nhận (2026-07-29):** demo public cho phép người lạ upload vào
> bucket demo. Chủ dự án chấp nhận để giữ 1 code path duy nhất.
>
> Hardening đã làm (2026-09-03): quota bucket ở §G.2 bước 7 chặn phần "phình vô hạn",
> và job `cleanup_storage_orphans` (03:50 hằng ngày) xoá object không hàng DB nào trỏ tới
> và đã quá 7 ngày. KHÔNG dùng lifecycle policy của MinIO: nó hết hạn theo prefix nên sẽ
> xoá cả tệp đính kèm thật — phân biệt mồ côi với tệp sống phải hỏi DB.

### G.5 Business rules giữ nguyên

20 MB/file, tối đa 5 file/ý tưởng, MIME whitelist, magic-byte verify ở confirm,
etag pin chống tráo file sau verify (attachment ý tưởng + nhiệm vụ + đính kèm cuộc họp
+ ảnh sự cố; chỉ ảnh bìa chấp nhận residual risk — xem ADR-0013).

---

## H. Build Và Deploy Flow

### H.1 Build frontend image

Job `build_frontend` (`.gitlab-ci.yml`) build MỘT image cho mọi môi trường, tag theo commit SHA
(`$CI_REGISTRY_IMAGE/frontend:<sha>` = `sti-registry.ptsc.com.vn:5050/ptsc/sti/frontend:<sha>`), với
duy nhất `--build-arg VITE_API_BASE_URL=/` (same-origin qua Nginx). Tag `:<sha>` ĐỔI ĐƯỢC từ ngoài
cổng review (pipeline MR, nhánh `dev`, token cá nhân của Developer), nên pipeline nhánh protected
(`stage`/`main`) luôn tự build rồi lấy digest từ chính lần push của nó; chỉ pipeline MR, nhánh
thường và pipeline tag (dán nhãn `:vX.Y.Z`) mới dùng lại tag có sẵn (CSO 51fa4326). Build tay
tương đương:

```bash
docker build \
  -f frontend/Dockerfile \
  --build-arg VITE_API_BASE_URL=/ \
  -t sti-registry.ptsc.com.vn:5050/ptsc/sti/frontend:<sha> \
  .
```

Vite bake `VITE_*` vào bundle lúc build: `VITE_*` trong `frontend.env` trên VM KHÔNG ảnh hưởng tới
bundle đã build (file đó chỉ còn `FRONTEND_PORT` có tác dụng). Muốn tắt SSE theo môi trường thì
phải truyền thêm build-arg trong job (CI/CD variable) — hiện chưa làm.

### H.2 Build backend image

Target cần có `backend/Dockerfile` production.

Flow:

```bash
docker build -f backend/Dockerfile -t sti-registry.ptsc.com.vn:5050/ptsc/sti/backend:<sha> backend
PTSC_ENV=production docker compose -f infra/docker/production/docker-compose.yml run --rm backend alembic upgrade head
PTSC_ENV=production docker compose -f infra/docker/production/docker-compose.yml up -d backend frontend
```

### H.3 Verify sau deploy

```bash
curl -fsS https://skct.ptsc.vn/health
curl -I https://skct.ptsc.vn/
```

Kiểm tra trong UI:

- Login.
- Refresh token sau reload.
- Tạo proposal.
- Chạy một workflow happy path ngắn.
- Upload/download attachment.
- Refresh trực tiếp một deep link như `/proposals/1`.

### H.4 Đổi hợp đồng bundle stage (HT-19)

Bên nhận bundle stage là `install-release` của agent
[`infra/vm-agents/stage/sti-stage-deploy`](../infra/vm-agents/stage/sti-stage-deploy) (§H.5), cài
trên `192.168.23.222`. Bản khai phía client là `scripts/ci/stage-release-contract.sh`: số giao thức (`STAGE_DEPLOY_PROTOCOL_VERSION`, cả 3 script
stage đọc chung) và danh sách mục trong archive (`STAGE_ARCHIVE_FILES`).
`build-stage-release.sh` so archive dựng xong với danh sách đó, và
`backend/tests/test_stage_release_contract.py` khoá hai bên với nhau.

Thêm/bớt file trong bundle hoặc đổi giao thức thì làm **đúng thứ tự**:

1. Sửa `install-release` trong `infra/vm-agents/stage/sti-stage-deploy` cho nhận CẢ bộ cũ lẫn bộ
   mới (hoặc báo số giao thức mới), rồi CÀI lên máy chủ stage theo §H.5 — ghi việc đã cài vào MR.
2. Rồi mới sửa `stage-release-contract.sh` + `RELEASE_FILES`, và bump `STAGE_DEPLOY_PROTOCOL_VERSION`
   nếu hình dạng archive đổi.
3. Merge → promote `dev → stage` → xem job deploy stage qua đủ 4 bước.

Làm ngược (client trước) thì deploy stage chết ở bước [1/4] `contract` hoặc [3/4] cài archive.
Test trong repo KHÔNG kiểm được máy chủ — nó chỉ bảo đảm repo tự nhất quán.

### H.5 Agent deploy trên VM (`infra/vm-agents/`)

Bản đang chạy trên VM được giữ trong repo từ 2026-11-03: `stage/sti-stage-deploy`
(`/usr/local/sbin` trên vm-stage), `production/{sti-prod-deploy,activate-v1,migrate-v1}`
(`/usr/local/sbin` + `/usr/local/libexec/sti-prod-ci` trên vm-prod) và thư viện chung
`common/db-migrate-lib-v1` (`/usr/local/libexec/sti-db-migrate/lib-v1`). `readonly-v1`/`install-v1`
của production chưa đổi nên chưa chép vào. `.gitattributes` ép LF — CRLF làm bash hỏng.

Cài/đổi (cần mật khẩu sudo; bản cũ giữ cạnh dạng `<file>.bak-<ngày>`):

```bash
scp -r infra/vm-agents vm-stage:sti-vm-agents
ssh -t vm-stage "sudo bash sti-vm-agents/install-agents.sh stage"   # production: vm-prod … production
```

Đổi agent theo đúng thứ tự §H.4: máy chủ trước, client sau — agent mới phải nhận được client cũ.

---

## I. Monitoring Và Backup

### I.1 Monitoring tối thiểu

- Nginx access/error log; backend structured logs có `X-Request-Id`; Docker container health.
- **Uptime:** scheduled pipeline GitLab chạy `scripts/ci/healthcheck.py` — curl `/health` (frontend)
  và `/api/v1/config` (backend) của cả hai môi trường, đỏ thì hiện ngay trong GitLab, không cần
  SMTP relay. ⚠️ KHÔNG chạm database. Bật theo hướng dẫn trong `.gitlab/ci/healthcheck.yml`.
- **Lỗi FE:** trình duyệt tự gửi lỗi JavaScript về `POST /api/v1/client-errors`, nằm trên ELK cùng log
  BE (`event.code: "http.frontend_error"`). Không còn Sentry, không cấu hình gì thêm
  ([ADR-0019](adr/0019-go-sentry-loi-fe-ve-elk.md)).
- Disk usage cho PostgreSQL volume — xem retention trong
  [backup-restore-runbook](operations/backup-restore-runbook.md).

### I.2 Backup

PostgreSQL:

```bash
pg_dump -Fc ptsc_prod > ptsc_prod_$(date +%F).dump
```

MinIO:

- Backup bucket `ptsc-attachments-<env>` (production: `ptsc-attachments-production`).
- Backup phải cùng retention với DB để tránh DB record tồn tại nhưng object đã mất.

Restore drill cần test định kỳ, không chỉ có file backup.

---

## J. Security Checklist

- [ ] Chỉ public HTTPS 443.
- [ ] TLS cert hợp lệ, auto-renew hoặc quy trình renew rõ ràng.
- [ ] `ENVIRONMENT=production`.
- [ ] `/docs`, `/redoc`, `/openapi.json` bị tắt trong production.
- [ ] `JWT_SECRET_KEY` random và không commit.
- [ ] `COOKIE_SECURE=true`.
- [ ] `COOKIE_SAMESITE=lax` nếu cùng domain; `none` chỉ khi cross-site.
- [ ] `CORS_ORIGINS` là exact origin, không wildcard.
- [ ] PostgreSQL không public internet.
- [ ] MinIO: ra internet DUY NHẤT qua path `/<bucket>/` trên domain app (Kong, §G.3); console 9001 KHÔNG expose; app dùng service account per-bucket, root không rời server.
- [ ] Backup DB và object storage đã test restore.
- [ ] Log không in password/token/full PII.
- [ ] SSH chỉ qua VPN/bastion/allowlist.

---

## K. Rollout Checklist

Pre-production:

- [ ] Domain `skct.ptsc.vn` đã trỏ về firewall/load balancer.
- [ ] Nginx đã proxy `/` về frontend container và proxy `/api`.
- [ ] Docker Compose production file đã tạo.
- [ ] PostgreSQL production DB đã tạo.
- [ ] Alembic migration đã chạy thành công.
- [ ] Admin đầu tiên đã được tạo an toàn.
- [ ] MinIO/S3 internal storage đã sẵn sàng.
- [ ] Attachment upload đã verify end-to-end.
- [ ] Health check `https://skct.ptsc.vn/health` pass.
- [ ] Login/refresh/logout pass.
- [ ] Basic proposal CRUD pass.
- [ ] Một workflow demo pass.
- [ ] Backup và restore dry-run pass.

Go-live:

- [ ] Freeze schema trong thời điểm cutover.
- [ ] Chạy migration.
- [ ] Deploy backend image.
- [ ] Deploy frontend static.
- [ ] Reload Nginx.
- [ ] Smoke test.
- [ ] Bật monitoring alert.

---

## L. Rollback Plan

| Scenario | Rollback |
| --- | --- |
| Frontend hoặc backend lỗi ngay sau deploy | Bấm job thủ công **`rollback_production`** trong CHÍNH pipeline đã deploy bản hỏng. Nó mang sẵn SHA runtime trước đó; lùi xa hơn thì chạy lại pipeline với `ROLLBACK_SHA=<sha40>` |
| Không vào được GitLab | `activate-release <prev-sha>` trên VM (`ls releases/production/`) |
| Migration lỗi | Chạy `alembic downgrade -1` nếu migration reversible, hoặc restore DB backup. **Rollback code KHÔNG lùi schema** |
| Storage lỗi | Tạm dừng upload, giữ download nếu có thể, rollback storage adapter |
| Nginx lỗi | Restore config trước và `nginx -t && systemctl reload nginx` |

Quy tắc: mỗi release production cần có backend/frontend image tag và backup DB trước migration.

---

## M. Three-Environment CI/CD Target

### M.1 Branch và môi trường

| Branch | Environment | Trigger | Gate |
| --- | --- | --- | --- |
| `dev` | *(không có env riêng)* | Merge MR sau khi CI của MR pass | CI chỉ chạy ở pipeline MR (`feature → dev`, `dev → stage`); push vào `dev` không sinh pipeline |
| `stage` | `uat` | Push sau khi CI pass | Nhánh protected + GitLab `resource_group: sti-stage` |
| `main` | `production` | Merge MR `stage → main` (pipeline MR chỉ có `promotion_guard` + `coverage_ratchet`) | KHÔNG test/build lại — deploy đúng digest đang chạy trên UAT. Nhánh protected + provenance (tree `main` = tree `stage` đang chạy) + job `deploy_production` `when: manual` có `manual_confirmation` + Protected environment `production` (approval) |

Quality gate (chạy ở MR vào `dev`/`stage` và ở push `stage`; KHÔNG ở MR `stage → main` lẫn push
`main`, vì cây đó đã test ở `stage`): backend tests + round-trip/`alembic check` + MinIO thật, frontend typecheck/lint/build, `api_types_fresh`, e2e `@critical` (Playwright), `shellcheck` cho mọi `*.sh`, Docker build
backend/frontend. Pipeline MR chỉ sửa tài liệu bỏ các job nặng (`.heavy_rules`, push `stage` vẫn
chạy đủ); mọi MR có `sast` (Semgrep, chỉ phần MR đổi, chặn ở ERROR). Sau `deploy_stage`, `smoke_stage` gọi `healthcheck.py` qua URL UAT thật (kể cả
`/health/deep`, bỏ phần backup); push `main` có `production_image_scan` quét CVE đúng 3 digest sắp
lên production (đỏ = cảnh báo, không chặn nút deploy). Nhánh `stage` deploy vào môi trường tên
`uat` — tên nhánh và tên môi trường cố ý không trùng, thư mục config vẫn là `infra/environments/uat/`.

**MR phát hành `stage → main` được phép để mở suốt đợt QA.** Luật `workflow` (`.gitlab-ci.yml`) bỏ
pipeline NHÁNH khi nhánh đó có MR đang mở để khỏi chạy đôi, mà deploy lại chỉ chạy ở pipeline nhánh —
nên `stage`/`main` có luật riêng, LUÔN sinh pipeline nhánh (HT-15). Hệ quả chấp nhận được: lúc MR
phát hành đang mở, mỗi lần merge vào `stage` chạy HAI pipeline (MR + nhánh); chỉ pipeline nhánh deploy.

> ⚠️ **Pipeline không migrate và không backup.** Hợp đồng deploy (`scripts/ci/deploy-stage.sh`,
> `deploy-production.sh`) bắt agent trên VM trả `DATABASE_MIGRATION_ALLOWED=false` và
> `DATABASE_CHANGED=false`, job đỏ nếu khác. Hai test từng khoá backup-trước-migrate
> (`test_deploy_backs_up_all_envs_before_migrate`, `test_deploy_auto_rolls_back_on_failed_healthcheck`)
> đã gỡ cùng `scripts/deploy/` 2026-08-19. Bản có migration đổi schema: backup bằng
> `scripts/ci/backup-db.sh` rồi `alembic upgrade head` TAY trên VM (F.2) TRƯỚC khi bấm `deploy_production`.
> Từ 2026-09-03 pipeline **chặn** trường hợp này thay vì im lặng cho qua — xem cổng migration ở F.2.

> **⚠ BẮT BUỘC trước lần push `main`/`stage` đầu tiên:** cột "Gate" ở bảng trên
> chỉ có hiệu lực khi đã bật **Protected branch** cho `main`/`stage` và **Approvals**
> cho environment `production` trong GitLab → Settings → CI/CD → Environments. Repo
> không tự enforce được điều này — chưa cấu hình thì merge vào `main` là deploy
> production ngay, không ai duyệt (audit 2026-07-14 I-4, còn nguyên giá trị sau khi
> đổi sang GitLab). Rule của cả 3 job production đều đòi `$CI_COMMIT_REF_PROTECTED == "true"`,
> nên quên bảo vệ nhánh thì job không chạy — im lặng, không báo lỗi.
>
> Cấu hình trong GitLab (không nằm trong repo): **Settings → Repository → Protected branches** cho
> `main` và `stage` (Allowed to push: No one · Allowed to merge: Maintainers); **Settings → CI/CD →
> Protected environments** thêm `production` với «Approvers» là chủ dự án. Kiểm tra lại bằng API:
>
> ```bash
> curl -fsS -H "PRIVATE-TOKEN: $GITLAB_TOKEN" "https://sti-devops-01.ptsc.com.vn/api/v4/projects/ptsc%2Fsti/protected_environments"
> ```

### M.2 Runtime layout trên server

```text
/opt/evolution-ptsc/
  docker/
    uat/docker-compose.yml
    production/docker-compose.yml
  infra/
    environments/
      uat/
      production/
  backups/
  releases/
```

Mỗi environment có một backend container riêng, một frontend container riêng, và một database riêng trong shared PostgreSQL container:

- `ptsc_uat`
- `ptsc_prod`

Cả hai image publish lên **GitLab Container Registry** (`sti-registry.ptsc.com.vn:5050/ptsc/sti/{backend,frontend}`) với tag commit SHA — frontend cũng MỘT image cho mọi env vì chỉ bake `VITE_API_BASE_URL=/` (H.1). Deploy kéo image theo digest ghi ở preflight, không theo tag.

### M.3 Deploy script

> ⚠️ **Đổi đường 2026-08-19.** `scripts/deploy/` đã gỡ khỏi repo cùng `.github/workflows/deploy.yml`.

Entrypoint deploy nay là **GitLab CI**: `.gitlab/ci/deploy-stage.yml` và `.gitlab/ci/deploy-production.yml`
gọi `scripts/ci/deploy-stage.sh` / `scripts/ci/deploy-production.sh`. Hai script này KHÔNG chạy lệnh
trực tiếp trên VM: chúng SSH bằng khoá forced-command và gọi các lệnh của **agent deploy cài sẵn trên VM**
(`contract`, `install-release`, `migrate-release <sha>`, `activate-release <sha>`, các lệnh xem trạng
thái). Mã nguồn agent nằm TRONG repo ở [`infra/vm-agents/`](../infra/vm-agents/) từ 2026-11-03 (§H.5);
pipeline KHÔNG tự cài nó lên VM — sửa agent xong phải cài lại bằng `install-agents.sh`.

Hệ quả cần nhớ:

1. Kích hoạt release (kéo image theo digest, restart container, health-check) là việc của agent trên VM.
   Migration là bước riêng `migrate-release` nằm giữa `install-release` và `activate-release`, chạy TỰ
   ĐỘNG trong job deploy, có `pg_dump` trước khi migrate (F.2); `install`/`activate` không đụng
   database (`DATABASE_MIGRATION_ALLOWED=false`, `MIGRATE_RELEASE_ALLOWED=true`).
2. Rollback: từ 2026-09-03 pipeline con SINH SẴN job thủ công `rollback_production`, mang sẵn SHA
   runtime trước lần deploy đó, gọi `deploy-production.sh activate <sha>` → `activate-release` của agent.
   Rollback *sạch* về mặt provenance vẫn là revert commit rồi đi lại `stage → main`; nút kia là đường
   khẩn cấp có dấu vết trong pipeline. Nút đó **chỉ lùi CODE**, không gọi `migrate-release` — schema mới
   ở lại. Lùi qua `009` phải `alembic downgrade 008` TRƯỚC khi lùi code; lùi qua `006` thì lưu cột
   Thư ký riêng ở ma trận quyền lỗi 422 (F.2).
3. Muốn đọc/sửa hợp đồng deploy thì đọc `infra/vm-agents/`; lệnh `contract` in hợp đồng của bản
   ĐANG CÀI trên VM — lệch với repo nghĩa là lần sửa cuối chưa được cài. `readonly-v1`/`install-v1` của
   production chưa chép vào repo (§H.5).

---

## N. Open Questions

| # | Câu hỏi | Ảnh hưởng |
| --- | --- | --- |
| O1 | Nginx chạy trên host/DMZ hay trong Docker Compose? | Cách quản lý cert, log, reload |
| O2 | PostgreSQL do IT cung cấp hay chạy trong Compose? | Backup, HA, network policy |
| O3 | MinIO/S3 do IT cung cấp hay app tự vận hành? | Storage adapter và backup |
| O4 | Domain chính thức là gì? | Env, CORS, cookie, Nginx server_name |
| O5 | Certificate dùng Enterprise CA hay Let's Encrypt? | Auto-renew và firewall port 80 |
| O6 | Có WAF/load balancer sẵn có không? | Rate limit, IP allowlist, TLS termination |
