# Kiến trúc hệ thống — PTSC STI

> **Reference một-trang về kiến trúc**: hình dạng hệ thống, các tầng, ranh giới module, hợp đồng dùng chung,
> auth/RBAC, data layer, background jobs, deployment. Gộp và thay thế `docs/architecture/overview.md` +
> `docs/architecture/repository-structure.md` (2026-07-20).
>
> Đọc kèm: [codebase-summary.md](./codebase-summary.md) (bản đồ thư mục + module) ·
> [code-standards.md](./code-standards.md) (quy tắc viết code) · adr/ (WHY đằng sau mỗi lựa chọn).

---

## 1. Hình dạng hệ thống — Modular Monolith

Một **monolith dạng module**, KHÔNG microservices / event-driven / Kubernetes ([ADR-0004](./adr/0004-modular-monolith.md)).
Lý do: đội nhỏ (1-3 dev), một tenant, deploy + bàn giao IT nội bộ đơn giản (Docker Compose + Nginx
self-host). Ở quy mô ~500 user toàn Tổng công ty, kết luận này **không đổi** — xem
[ADR-0004](./adr/0004-modular-monolith.md) và **§13.1 Ràng buộc 1 worker** bên dưới.

```
┌────────────────────────────────────────────────────────────────────┐
│  Browser (SPA)                                                     │
│  React 19 · Vite 8 · React Router 8 · TanStack Query 5 · Zustand   │
└───────────────┬────────────────────────────────────────────────────┘
                │  HTTPS · ApiResponse{success,data,error} envelope
                │  Bearer access token (in-memory) + refresh cookie
                ▼
┌────────────────────────────────────────────────────────────────────┐
│  Nginx (reverse proxy, SPA fallback)                               │
└───────────────┬────────────────────────────────────────────────────┘
                ▼
┌────────────────────────────────────────────────────────────────────┐
│  FastAPI (async, Python 3.13)                                      │
│                                                                    │
│   Router  ──►  Service  ──►  Model (SQLAlchemy 2.x async)          │
│   (api/v1)     (services/)    (models/)                            │
│      │            │                                                │
│   require_     raise AppException       AuditLogger + Notification │
│   permission   (deps.py → HTTP)         (cùng transaction)         │
│                                                                    │
│   APScheduler (cron in-process) · notification_bus (SSE)           │
└───────────────┬────────────────────────────────────────────────────┘
                │  asyncpg
                ▼
┌────────────────────────────────────────────────────────────────────┐
│  PostgreSQL 15  (container chung: ptsc_dev / ptsc_uat / ptsc_prod) │
└────────────────────────────────────────────────────────────────────┘

   Storage tệp:  MinIO self-host, S3-compatible (Signed Upload URL — ADR-0006/0013)
   Email:        SMTP qua outbox pattern (bảng email_outbox + cron drain)
```

---

## 2. Bố cục monorepo

```txt
backend/      FastAPI app, Alembic migrations, seed scripts, backend tests
frontend/     React/Vite app (pnpm workspace), unit tests
tests/e2e/    Playwright E2E tests
infra/        Docker Compose files + per-environment config (local/uat/production)
scripts/      Setup & deploy automation
docs/         Toàn bộ tài liệu (hub: docs/README.md)
.gitlab-ci.yml + .gitlab/ci/   GitLab CI: quality gate → build image → GitLab Container Registry → deploy stage/production
Makefile      Facade lệnh vòng đời (env/dev/test/lint/migrate/seed)
```

Nguyên tắc: app code độc lập với config môi trường; 1 source tree cho 4 env; env file thật gitignored
(chỉ track `*.example`); `Makefile` là mặt tiền lệnh duy nhất. Bản đồ chi tiết từng thư mục con:
[codebase-summary.md](./codebase-summary.md).

---

## 3. Backend — các tầng & vòng đời request

### Tầng

```txt
backend/app/api/        Routers (v1/) + deps (get_db, require_permission) + utils (ok/paginated)
backend/app/services/   TOÀN BỘ business logic + transaction (router không đụng DB)
backend/app/models/     SQLAlchemy ORM (source of truth schema cùng alembic baseline 001)
backend/app/schemas/    Pydantic v2 request/response
backend/app/presenters/ Shape ORM → Read schema cho response phức tạp (vd proposal_to_read)
backend/app/core/       Config, security (JWT/bcrypt), exceptions, middleware,
                        authz/ (7 file RBAC v7), read_scope + scoped_query (row-scope)
backend/app/db/         Async session factory + metadata
backend/app/jobs/       Cron APScheduler (§8)
backend/app/audit/      AuditLogger (append-only audit_logs)
```

### Vòng đời 1 request mutation

1. **Middleware**: SecurityHeaders, CORS; rate limit (slowapi, key = JWT `sub` per-user).
2. **Router** (`api/v1/*.py`): `Depends(require_permission("resource:action"))` → gọi đúng 1 service method.
   Router KHÔNG chứa business logic, KHÔNG `db.execute()`.
3. **Service**: validate state/scope → mutate ORM → `flush()` (KHÔNG `commit()` giữa chừng) →
   `NotificationService` + `AuditLogger` ghi **cùng transaction** → lỗi nghiệp vụ `raise AppException` subclass.
4. **Commit** duy nhất tại `get_db()` — unit of work `Depends(..., scope="function")`, commit TRƯỚC khi gửi
   response (COMMIT bị từ chối → 500, không thành 200 giả); `AppException` được deps/handler đổi thành HTTP
   đúng mã ([ADR-0009](./adr/0009-error-contract-appexception.md)).
5. **Response** bọc envelope `{success, data, meta?}` ([ADR-0005](./adr/0005-api-response-envelope.md)).

Chi tiết quy tắc từng tầng + anti-pattern: [code-standards.md](./code-standards.md).

---

## 4. Hợp đồng dùng chung

| Hợp đồng | Mô tả | Tham chiếu |
|---|---|---|
| API envelope | `{success, data, meta?}` / `{success:false, data:null, error:{code,message}}`; datetime UTC ISO 8601; tiền tệ VND `int` | [ADR-0005](./adr/0005-api-response-envelope.md) |
| Auth | JWT backend-managed: access 15′ in-memory + refresh 7d httpOnly cookie (allow-list `jti`) | §5, [ADR-0001](./adr/0001-backend-managed-jwt.md) |
| RBAC | Hybrid 3 trụ cột (vai trò hệ thống ∪ vai trò nhóm ∪ tư cách theo hồ sơ) + quyền nền, `require_permission("res:act")` ở router, row-scope trong service | §6, [rbac.md](./rbac.md) |
| Upload | Signed Upload URL → object storage S3 (MinIO), BE chỉ pre-sign + confirm | §10, [ADR-0006](./adr/0006-signed-upload-url-storage.md), [ADR-0013](./adr/0013-minio-self-host-storage.md) |
| SKCT code | `{LĨNH_VỰC}-{YY}-{NNN}` (vd `OPR-26-001`), sequence per `(domain, year)`, `pg_advisory_xact_lock` | [ADR-0002](./adr/0002-advisory-lock-skct.md), [workflow-spec.md §C](./workflow-spec.md) |
| Task code | Mã Nhiệm vụ KHCN theo work category | [features/khcn-task-workflow.md](./features/khcn-task-workflow.md) |

---

## 5. Authentication

- **Access token 15′** → Bearer header, giữ **in-memory** (Zustand `authStore`, KHÔNG localStorage).
- **Refresh token 7 ngày** → httpOnly cookie, allow-list theo `jti` (bảng `refresh_tokens`): rotation grace 60s
  (multi-tab), logout revoke ngay, cron 03:00 dọn hết hạn; không có row → 401. Thu hồi chủ động (logout, thu
  hồi một phiên, thu hồi toàn bộ) **xoá** row; chỉ row bị xoay giữ `revoked_at`, nên grace 60s và phát hiện
  dùng lại (row đã xoay bị gửi lại sau 60s → thu hồi mọi phiên + audit `auth.reuse_detected`) chỉ áp cho
  chúng — cookie cũ của thiết bị đã bị thu hồi quay lại chỉ nhận 401 thường.
- **Ô tick "Duy trì đăng nhập"** (`LoginRequest.remember_me`, mặc định `True` cho client không gửi field) chỉ
  đổi **vòng đời cookie phía trình duyệt**, KHÔNG đổi TTL server: bỏ tick → cookie phiên (không `Max-Age`,
  đóng trình duyệt là mất). Cờ được ký kèm claim `remember_me` trong chính refresh token để rotation phát lại
  đúng loại cookie — quên mang sang là cookie phiên hoá cookie bền ngay lần refresh đầu.
- **`GET /api/v1/config`** (public, KHÔNG auth, không chạm DB) trả `refresh_token_days` + `sso_microsoft_enabled`
  cho màn `/login` — nơi duy nhất FE lấy được hai giá trị này trước khi có token. FE **không giữ bản sao**:
  chưa có config thì nhãn bỏ số ngày và ẩn nút SSO chứ không đoán (issue #74: nhãn từng hứa 14 ngày trong khi
  BE là 7). Response ai cũng đọc được → chỉ thêm giá trị đã coi là công khai. Khoá thứ ba
  `impersonation_enabled` (2026-09-23) để FE ẩn lối vào «Đăng nhập hộ» khi BE tắt cờ.
- `authLoader` (FE) → `POST /auth/refresh` (rate 30/min/sub), fail → `/login`. `/auth/refresh` có Origin check
  (`_validate_refresh_origin`) vì cookie `SameSite=None`.
- **SSE**: EventSource không gửi Bearer → đổi ticket `type="sse"` TTL 60s qua `POST /auth/sse-ticket` rồi
  `?token=<ticket>` (access/refresh KHÔNG bao giờ qua query string).
- **Password self-service**: `POST /auth/forgot-password` (5/min, cooldown 60s, uniform 204 chống enumeration)
  → email link `/reset-password#token=…` (token qua **URL fragment**, SHA-256 hash trong DB, TTL 60′, dùng 1 lần)
  → `POST /auth/reset-password`; `POST /auth/change-password` khi đang đăng nhập. Cả hai `revoke_all_user_tokens`.
  Cần `EMAIL_MODE≠off`. Service: `password_reset_service.py`. Chi tiết: [rbac.md §11](./rbac.md).
  Trang reset đọc token xong gỡ fragment khỏi URL — để lại thì token theo URL người dùng chép, chụp màn hình.
  FE **ẩn mục «Đổi mật khẩu»** ở menu tài khoản từ 2026-09-23 (yêu cầu chủ dự án): endpoint và
  `ChangePasswordModal` vẫn giữ để bật lại, còn hiện giờ người dùng chỉ đổi được qua «Quên mật khẩu».
- **Đăng nhập hộ (impersonation)**: admin mint access token của target (claim `impersonator_id`),
  **không đụng refresh cookie admin** — cookie đó là gốc tin cậy để thoát. Gate `users.impersonate`
  (admin-only, khoá khỏi `CUSTOM_ASSIGNABLE`) + cờ `IMPERSONATION_ENABLED` (FE đọc qua `GET /config`, tắt
  thì ẩn cả hai lối vào). Chi tiết:
  [features/impersonation.md](./features/impersonation.md).
- CPU-bound (bcrypt) chạy `asyncio.to_thread` — không block event loop ([ADR-0007](./adr/0007-async-cpu-bound-threadpool.md)).

> Chi tiết đầy đủ (rotation + phát hiện dùng lại, 4 cửa đăng xuất/thu hồi, card «Phiên đang mở», rate limit, điểm mù đã biết, how-to «cứ bị văng ra»): [features/auth-sessions.md](./features/auth-sessions.md).

### SSO Microsoft (Entra ID)

Bật bằng `SSO_MICROSOFT_ENABLED` (+4 env `ENTRA_*`, validator fail-closed). Toàn bộ
OAuth (Auth Code + PKCE, single-tenant) chạy ở BE qua `msal` ([ADR-0012](./adr/0012-microsoft-sso-backend-confidential-client.md)):
`GET /auth/microsoft/login` → Microsoft → `GET /auth/microsoft/callback` → matching
3 bậc (`azure_oid` → link theo email một lần → tạo account `account_status='pending'`
không role/dept/password, notify admin) → phát phiên nội bộ y hệt login thường →
302 về FE `/sso-complete`. Account pending bị chặn ở login/refresh/deps/impersonate
và bị loại khỏi mọi user-picker; admin duyệt tại `/admin/users` (`POST
/users/\{id}/approve` — bắt buộc department + ≥1 role). Không lưu token Microsoft.
Chi tiết: [docs/features/microsoft-sso.md](./features/microsoft-sso.md).

---

## 6. RBAC (v7 — Hybrid 3 trụ cột)

Quyền hiệu lực = **nền ∪ vai trò hệ thống ∪ vai trò nhóm ∪ tư cách theo hồ sơ**:

| Trụ cột | Bảng | Trả lời câu |
|---|---|---|
| Quyền NỀN (26 ô) | cột `permissions.is_baseline` | *Tài khoản active đương nhiên làm được gì?* |
| 1 — vai trò HỆ THỐNG | `system_roles` · `user_system_roles` · `system_role_permissions` | *Vào được module nào?* (`admin`/`member` + vai trò tuỳ chỉnh) |
| 2 — vai trò NHÓM (contextual) | `groups` · `group_types` · `group_roles` · `user_group_roles` · `group_role_permissions` | *Đứng ở đâu trong tổ chức, địa hạt nào?* |
| 3 — tư cách theo HỒ SƠ (ReBAC) | `record_assignees` | *Được phân công vào hồ sơ nào, với `context` nào?* |

- **Satellite PK = FK**: `departments.id === groups.id === councils.id` — không cột `group_id`; thứ tự ghi `groups` **trước** satellite.
- **Một điểm quyết định**: `authorize(db, user, permission="res:act", target=…)` (`core/authz/decision.py`) — admin floor → nền → ma trận hệ thống → vai trò nhóm + neo. `target=None` là router-mode; truyền `target` bật object-mode (neo đọc từ cột `group_types.anchor_kind`).
- **Row-scope** là trục riêng: `read_clause(db, user, Proposal\|Task)` (`core/read_scope.py`) trả WHERE — KHÔNG trộn vào ma trận quyền.
- Ma trận sống trong DB, admin chỉnh runtime, cache in-process theo `rbac_cache_version`, **fail-closed**.
- Guard duy nhất ở router: `require_permission("resource:action")`. Admin là floor un-lockoutable.
- Workflow mutations rate limit `30/minute`/user.
- FE gate UI bằng `can(perms, "resource:action")` đọc mảng mã phẳng `user.permissions` từ BE — KHÔNG suy quyền từ vai trò.

Ma trận đầy đủ + từ vựng 14×9 + neo + admin UI: [rbac.md](./rbac.md) · quyết định kiến trúc: [ADR-0014](./adr/0014-rbac-v7-hybrid.md).

---

## 7. Hai miền nghiệp vụ + các surface đọc

| Miền | Vòng đời | Spec |
|---|---|---|
| **Ý tưởng** (Proposal) | `DRAFT → SUBMITTED → … → AWARDED_TCT` (danh sách: `ProposalStatus` ở `schemas/proposal.py`) | [workflow-spec.md](./workflow-spec.md) |
| **Nhiệm vụ KHCN** (Task) | `DRAFT → SUBMITTED → … → AWARD_COMPLETED → CLOSED` — 20 trạng thái (terminal: `CLOSED` · `NOT_APPROVED`), FM05–FM12 | [features/khcn-task-workflow.md](./features/khcn-task-workflow.md) |

`DRAFT` ở cả hai miền là **bản nháp chỉ chủ nhân + admin thấy** — luật đọc gom ở
`services/_draft_gate.py`, cắm vào 4 chốt (read-scope Ý tưởng, read-scope Nhiệm vụ, `load_*_or_raise`,
`apply_dashboard_scope`). Chi tiết: [features/draft-mode.md](./features/draft-mode.md).

**Không có cầu nối giữa hai miền** (gỡ 2026-08-28): verdict `khcn` → `CONVERTED_TO_TASK` và hai cột
`tasks.{source_proposal_id,converted_by}` đã gỡ hẳn. Ý tưởng đi hết vòng khả thi là `FEASIBILITY_APPROVED`;
Nhiệm vụ KHCN vào bằng cửa riêng ở màn Nhiệm vụ.

Transitions Ý tưởng đóng gói trong `services/proposal_workflow/` (intake / implementation / evaluations /
recognition — `proposal_service.py` chỉ CRUD/read/history); transitions Nhiệm vụ trong `task_workflow_service.py`
(+ các service FM05–FM12 chuyên trách). Mọi transition: `_enforce_status` → `_enforce_permission` → history →
notify + audit cùng transaction.

**Các surface đọc tổng hợp** (read-only service, không đổi state):

- **Dashboard** persona-based block (`dashboard_service.py`, `action_center_service.py` — hàng đợi "việc chờ tay tôi"
  hợp nhất 2 miền; KPI trends + sparkline theo kỳ) — [features/persona-dashboard.md](./features/persona-dashboard.md).
- **Wall of Fame** (`wall_of_fame_service.py`) — bảng vinh danh company-wide theo năm, dedupe sự kiện, gate
  `knowledge_library.read` — [features/wall-of-fame.md](./features/wall-of-fame.md).
- **Thư viện tri thức / Knowledge library** (`knowledge_library_service.py`) — pg_trgm `strict_word_similarity` +
  cảnh báo trùng ([features/knowledge-library.md](./features/knowledge-library.md)).
- **Funnel & value analytics** ([features/funnel-analytics.md](./features/funnel-analytics.md), [features/value-dashboard.md](./features/value-dashboard.md)) +
  **xuất báo cáo `.xlsx`** (`report_export_service.py`, dùng lại `get_value`/`get_funnel` cùng row-scope —
  [features/report-export-xlsx.md](./features/report-export-xlsx.md)).
- **Import lịch sử** (`proposal_import_service.py` + CLI `backend/scripts/import_history.py`) — nhập Excel hồ sơ
  đã kết thúc từ hệ cũ: ghi ORM trực tiếp, history 2 dòng, không notification —
  [features/excel-history-import.md](./features/excel-history-import.md).

---

## 8. Background jobs & Email

**APScheduler in-process** (`AsyncIOScheduler`, wire ở `app/main.py` lifespan; tắt bằng `DISABLE_SCHEDULER=1` — CI dùng).
Chỉ process giữ khoá advisory `SCHEDULER_LOCK_KEY` mới chạy scheduler (`app/jobs/leader.py`, KT-18): process
khác thử giành lại mỗi 60s, leader ping kết nối giữ khoá cùng nhịp — tốn thêm **1 connection** ngoài pool.
Mọi cron theo **giờ VN** (`Asia/Ho_Chi_Minh`), code ở `backend/app/jobs/`:

| Job | Lịch | Việc |
|---|---|---|
| `send_email_outbox` | mỗi 2′ | Drain bảng `email_outbox` → SMTP |
| `healthcheck_watchdog` | mỗi 15′ | Mốc `healthcheck_probe` (ghi khi GitLab gọi `/health/deep`) cũ quá `HEALTHCHECK_SILENCE_ALERT_MINUTES` → mail `ALERT_EMAIL` (HT-27, [runbook §6.2](./operations/backup-restore-runbook.md#62-khi-chính-healthcheck-ngừng-chạy-ht-27)) |
| `sla_reminders` | 07:30 | Nhắc SLA Ý tưởng theo trạng thái; ngưỡng đọc bảng `sla_thresholds`; watermark dedup qua `status_changed_at` |
| `task_sla_reminders` | 07:40 | Nhắc SLA Nhiệm vụ theo trạng thái; ngưỡng đọc `sla_thresholds`; watermark dedup qua `tasks.status_changed_at` |
| `expire_overdue_supplements` | 03:00 | Quá `supplement_deadline` → `REJECTED_AT_IMPLEMENTATION` (biên ngày giờ VN vì cột là `Date`) |
| `cleanup_refresh_tokens` | 03:00 | Dọn refresh token hết hạn |
| `cleanup_password_reset_tokens` | 03:10 | Dọn reset token hết hạn/đã dùng |
| `cleanup_email_outbox` | 03:20 | Dọn row outbox terminal (SENT/FAILED/SKIPPED) quá 90 ngày |
| `cleanup_notifications` | 03:30 | Purge notification soft-deleted >30 ngày + đã đọc >180 ngày (chưa đọc giữ nguyên) |
| `cleanup_audit_logs` | 03:40 | Xoá `audit_logs` quá **24 tháng** (theo `created_at`) |
| `cleanup_storage_orphans` | 03:50 | Xoá object MinIO không ai trỏ tới quá 7 ngày |

**Retention `audit_logs`: 24 tháng (đổi 2026-08-09, thay quyết định "giữ vô hạn" 2026-07-20).** Màn Nhật ký
thay đổi `/admin/audit` nói với người dùng "Giữ 24 tháng", nên hạn giữ phải có job thi hành chứ không phải
lời hứa suông. PK vẫn `BigInteger`. Revisit (partition theo `created_at`) nếu volume trong 24 tháng vẫn vượt
~10M rows.

**Theo dõi job (2026-09-05).** Mọi job đi qua `jobs/_tracking.tracked` → một hàng `job_runs`/job
(`RUNNING`/`OK`/`ERROR`, không re-raise lỗi); `GET /admin/jobs` ghép `jobs/registry.py` (nhãn/lịch,
nguồn sự thật cho danh sách job) + `job_runs` (lần chạy cuối) + `app.state.scheduler` (lần chạy kế).

**Email = outbox pattern** (`email_outbox_service.py`): workflow enqueue row `EmailOutbox` **cùng business
transaction**; cron 2′ xả tới hết hàng đợi, thư giao dịch (không gắn thông báo — đặt lại mật khẩu) đi
trước (at-least-once). SMTP lỗi thì thử lại giãn cách 2 → 60 phút, 12 lần (~7 giờ) rồi mới `FAILED` — ngừng lâu
hơn thế là mất thư, không có cửa gửi lại. `EMAIL_MODE`: `off` (mặc định — không ghi
outbox) · `log` (ghi + log rồi SKIPPED) · `send` (gửi thật, `EMAIL_ALLOWLIST` fail-closed). Chọn sự kiện gửi mail
qua frozenset `EMAIL_NOTIF_TYPES` (theo `notification_type`). Config: `SMTP_*`, `EMAIL_MODE`, `EMAIL_ALLOWLIST`, `EMAIL_FROM`.

---

## 9. Notification & Audit

- **In-app notification**: `NotificationService.notify_proposal_change` (fan-out theo state change) /
  `create_notification` (1 user) — ghi cùng transaction với business change; `notification_bus.py` phát sự kiện
  in-process cho **SSE stream** (FE nhận realtime, auth bằng SSE ticket §5).
- **Audit**: `AuditLogger.log(...)` append-only cho mọi workflow transition + mutation quản trị — cùng transaction.
  Mutation quản trị ghi thêm `details["changes"] = {field: {"from", "to"}}` (dựng bằng `app/audit/changes.py::diff()`)
  — MỘT hình dạng duy nhất cho khối "cũ → mới" ở màn Nhật ký; xem [features/admin-ia.md §3b](./features/admin-ia.md).
- Pattern code bắt buộc: [code-standards.md §Notification & Audit](./code-standards.md).
- Chi tiết đầy đủ (registry 89 loại, scoping người nhận, SSE, hộp thư, guard CI chống sót nhãn):
  [features/notifications.md](./features/notifications.md).

---

## 10. Attachments (Signed Upload URL)

Browser → BE pre-sign → `PUT` **thẳng** lên object storage S3 (MinIO) → BE confirm + verify magic bytes (BE KHÔNG
proxy multipart — [ADR-0006](./adr/0006-signed-upload-url-storage.md); storage provider: [ADR-0013](./adr/0013-minio-self-host-storage.md)). Limits: 20 MB/tệp, max 5 tệp/proposal (DB trigger
`enforce_attachment_count`), MIME whitelist (PDF/DOCX/XLSX/JPG/PNG/ZIP) + zipfile probe. Owner + `SUBMITTED` mới
upload/delete; đọc theo RBAC read-scope. Nhiệm vụ KHCN có bảng đính kèm riêng (`task_attachments`) — đính kèm
proposal-coupled không tái dùng được cho thực thể khác. Chi tiết: [features/attachment-upload.md](./features/attachment-upload.md).

---

## 11. Data layer (PostgreSQL 15.18)

- **Source of truth schema**: `backend/app/models/*.py` (ORM) + `backend/alembic/versions/001_initial_schema.py`
  (baseline DDL squash — **FREEZE kể từ khi env đầu tiên giữ data thật**: từ mốc đó mọi thay đổi =
  migration `002+` incremental; quy trình: [code-standards.md §5](./code-standards.md); mốc + hash: `backend/alembic/BASELINE_FREEZE`, test `test_baseline_freeze.py` chặn).
- Quy tắc schema (FK index, CHECK cho status, `BigInteger` cho VND, `TIMESTAMPTZ`, tránh reserved word, PK `Integer`):
  [ADR-0011](./adr/0011-db-schema-rules.md) + [code-standards.md](./code-standards.md).
- Sơ đồ ER: [diagrams/er-diagram.md](./diagrams/er-diagram.md).

### Soft-delete policy (DB-M1)

Mặc định user-facing = **soft** (`deleted_at`, mọi query phải lọc `deleted_at IS NULL`):
`proposals`, `users`, `departments`, **`groups`**, `domains`, `attachments`, `notifications`, `implementations`,
`proposal_comments`, `task_comments`, evaluations (feasibility + cs/tct rounds/scorecards), implementation-plan
children (phases/tasks/budget/kpis/risks — cascade khi `implementations.deleted_at`), scopes/councils.

⚠️ **`groups` là satellite PK = FK của `departments`/`councils`** — xoá mềm một Ban phải xoá mềm CẢ hàng `groups` cùng id, không thì tư cách vẫn sống. `resolver` lọc `groups.deleted_at IS NULL AND groups.is_active` ở mọi câu đọc tư cách.

**Hard delete** (không có `deleted_at`): bảng tư cách RBAC v7 (`user_group_roles`, `record_assignees`,
`user_system_roles` — dùng cờ `is_active`, vết gỡ nằm ở audit log), junction tables
(`*_council_assignments`, `implementation_team_members`, `proposal_co_authors`, `implementation_report_approvals`),
implementation outputs (`implementation_reports`, `scaling_results`), `task_advisory_notes`
(CASCADE theo task), history/audit (append-only), seed tables (`permissions`, `group_types`,
`group_roles`, `group_role_permissions`, `system_roles`, `system_role_permissions`,
`group_role_conflicts`, `skct_sequences`), bảng cấu hình/vận hành không user-facing
(`sla_thresholds`, `sla_recipients`, `job_runs`).

**Ngoại lệ có chủ đích**: comment list KHÔNG blanket-filter `deleted_at` — giữ tombstone cho comment gốc đã xoá
còn reply sống; `comment_service`/`task_comment_service` shape cây thay vì lọc ở SQL.

---

## 12. Frontend

- **Feature-first**: `src/features/<x>/` (api / hooks / components / lib) + **barrel export** `@/features/<x>`;
  routes ở `src/app/routes/`, shell (`AppShell`/`Sidebar`/`Header`/`MobileNav`) ở `src/app/`.
- **Server state** = TanStack Query 5 (mỗi feature có `*Keys` factory); **client state** = Zustand
  (`authStore`, `uiStore`, `toastStore`) — không trộn ([ADR-0003](./adr/0003-tanstack-zustand-separation.md)).
- **Form** = React Hook Form + `zodResolver` ([ADR-0010](./adr/0010-fe-forms-rhf-zod.md)).
- **Gọi API** qua feature API module trả `ApiResponse<T>`; store/component KHÔNG `fetch()` trực tiếp.
- **Quyền**: `can(perms, resource, action)` (`features/auth/lib/permissions.ts`); **persona** (chrome/nav/dashboard
  block) derive từ role qua `resolveRolePersona` (`lib/constants/role-view.ts`) — chỉ để trình bày, KHÔNG mang quyền.
- **Types API**: `pnpm gen:api` sinh `src/types/api.gen.ts` từ OpenAPI — đổi contract BE phải regen.
- **Design system v5.0**: Tailwind 4 `@theme` tokens trong `src/styles/globals.css`; icon = inline SVG `Icons.tsx`;
  breakpoint shell 900px; desktop-first + mobile bottom nav. Chi tiết: [../DESIGN.md](../DESIGN.md),
  [features/mobile-responsive.md](./features/mobile-responsive.md).
- **TypeScript 7 (Go port)**: `pnpm typecheck` chạy `typescript-7` (alias `typescript@7.0.2`); package `typescript`
  pin `6.0.3` riêng cho typescript-eslint — ĐỪNG bump/gỡ.

---

## 13. Vận hành & triển khai

- **Self-host**: Docker Compose + host Nginx trên server nội bộ; image build qua GitLab CI → GitLab Container Registry.
- **3 môi trường**: `local` / `uat` / `production` — local chạy Postgres riêng (`ptsc_dev`), hai môi trường
  máy chủ dùng chung 1 container trên VM data với 2 database (`ptsc_uat`/`ptsc_prod`); config per-env ở
  `infra/environments/<env>/` (file thật gitignored, sinh bằng `make env ENV=<env>`).
- **Observability**: log JSON theo ECS ra stdout → Filebeat → Elastic (xem
  [operations/elk-logging.md](./operations/elk-logging.md)). Lỗi JavaScript của FE gửi về
  `POST /api/v1/client-errors` rồi vào cùng luồng đó (`http.frontend_error`). Không telemetry nào ra
  dịch vụ ngoài ([ADR-0019](./adr/0019-go-sentry-loi-fe-ve-elk.md)).
- Hardening prod: `/docs` tắt (`docs_url=None`), SecurityHeadersMiddleware, demo credentials gate `import.meta.env.DEV`.
- Chi tiết deploy + env vars: [deployment-plan.md](./deployment-plan.md); runbooks:
  operations/ (VPS production, Cloudflare tunnel, backup/restore, incident, go-live, DB rebuild).

### 13.1 Ràng buộc 1 worker (CỐ Ý — đừng "tối ưu" bằng cách thêm worker)

Backend chạy **đúng một tiến trình uvicorn, một worker**: `backend/Dockerfile`
cố ý **không** truyền `--workers`. Đây không phải thiếu sót — ba thành phần dưới đây đều giữ state
**trong bộ nhớ tiến trình**, thêm worker là vỡ ngay và vỡ âm thầm:

| Thành phần | Code | Hỏng thế nào nếu `--workers > 1` |
|---|---|---|
| Notification bus (SSE) | `app/services/notification_bus.py` | Sự kiện publish ở worker A không tới subscriber đang giữ SSE ở worker B → user **mất thông báo realtime** ngẫu nhiên theo worker được LB chọn |
| Rate limiter | `app/core/limiter.py` — `Limiter(key_func=…)` không có `storage_uri` → in-memory | Hạn mức nhân lên đúng bằng số worker (login `5/minute` thành 5×N) → **thủng chống brute-force** |
| Cron APScheduler | `app/jobs/` wire ở lifespan (§8) | ~~Mỗi worker chạy scheduler riêng → job chạy N lần~~ — đã chặn bằng khoá leader (KT-18, 2026-09-30): N worker vẫn chỉ MỘT scheduler |

**Đủ cho ~500 user?** Đủ. Ứng dụng là async I/O-bound; chỗ CPU-bound duy nhất (bcrypt) đã đẩy sang
`asyncio.to_thread` ([ADR-0007](./adr/0007-async-cpu-bound-threadpool.md)). ~500 tài khoản → ước
50-80 phiên hoạt động đồng thời lúc cao điểm. Kết nối DB: 1 worker × (`DB_POOL_SIZE=20` +
`DB_MAX_OVERFLOW=10`) = **tối đa 30 connection** tới Postgres (nâng từ 10 ngày 2026-09-03, HT-06 —
uat + production dùng chung cluster nên ngân sách thật là 2 × 30 trên `max_connections` mặc định 100).
Mức chiếm dụng đọc được ở `GET /api/v1/health/deep`; job healthcheck theo lịch đỏ từ 80%.
Mỗi connection của app mang trần phía Postgres (`app/db/session.py`): `statement_timeout` 30s,
`idle_in_transaction_session_timeout` 5 phút, `application_name=ptsc-backend-<env>` để phân biệt
hai môi trường trong `pg_stat_activity`. Migrate mang `lock_timeout` 5s (`alembic/env.py`).

**Đánh đổi phải chấp nhận:** không có HA — deploy/restart backend = **downtime ~30-60s**, phải lên
lịch ngoài giờ làm việc.

**Khi nào buộc phải bỏ ràng buộc này** (đo trước, đừng đoán): p95 latency API tăng quá 2× so với
baseline đo lúc kết thúc Đợt 1, hoặc pool DB chạm trần thường xuyên, hoặc nghiệp vụ yêu cầu
zero-downtime. Khi đó phải làm **cả hai** việc còn lại cùng lúc, không được làm lẻ (scheduler đã có khoá leader):
đổi bus sang Postgres `LISTEN/NOTIFY` (interface `subscribe/publish` đã giữ hẹp sẵn cho việc này) ·
chuyển rate limiter sang storage dùng chung (Redis).

---

## Liên quan

- [codebase-summary.md](./codebase-summary.md) — bản đồ thư mục + danh mục module/service.
- [code-standards.md](./code-standards.md) — quy tắc code + anti-patterns + checklists.
- [project-overview-prd.md](./project-overview-prd.md) — sản phẩm, người dùng, phạm vi chức năng.
- adr/ — Architecture Decision Records (WHY của từng quyết định lớn).
- diagrams/ — ER + sequence diagrams (Mermaid).

_Last updated: 2026-08-04 — gỡ định vị MVP ở §1; thêm §13.1 "Ràng buộc 1 worker" (SSE bus ·
rate limiter · cron đều process-local) cho quy mô go-live ~500 user._
