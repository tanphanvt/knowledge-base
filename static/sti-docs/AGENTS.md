# AGENTS.md

**Hệ thống quản lý khoa học công nghệ - đổi mới sáng tạo** (tên rút gọn: PTSC STI) — internal web
app quản lý vòng đời sáng kiến cải tiến tại PTSC, từ ý tưởng đến vinh danh.

> File này chỉ giữ LUẬT đang hiệu lực. Lịch sử thay đổi nằm ở `CHANGELOG.md`, lý do ở
> [`docs/adr/`](docs/adr/), chi tiết ở feature spec. Ngân sách số từ khoá ở
> `scripts/ci/check-md-line-width.py` — thêm luật mới thì gọt bớt chỗ khác.

## Bản đồ tài liệu (đọc đúng file, đừng đoán)

| Cần gì                                                     | Đọc                                                                                                                             |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Sản phẩm là gì, người dùng, phạm vi chức năng              | [`docs/project-overview-prd.md`](docs/project-overview-prd.md)                                                                  |
| Kiến trúc, tầng, auth/RBAC/jobs/deploy, soft-delete matrix | [`docs/system-architecture.md`](docs/system-architecture.md)                                                                    |
| **Quy tắc viết code + anti-patterns + checklists**         | [`docs/code-standards.md`](docs/code-standards.md)                                                                              |
| Bản đồ thư mục/module/service, điểm vào                    | [`docs/codebase-summary.md`](docs/codebase-summary.md)                                                                          |
| State machine Ý tưởng / Nhiệm vụ KHCN                      | [`docs/workflow-spec.md`](docs/workflow-spec.md) · [`docs/features/khcn-task-workflow.md`](docs/features/khcn-task-workflow.md) |
| RBAC chi tiết (3 trụ cột, quyền nền, ma trận, neo)         | [`docs/rbac.md`](docs/rbac.md)                                                                                                  |
| Feature specs đang bảo trì · ADR (WHY) · diagrams          | [`docs/features/`](docs/features/README.md) · [`docs/adr/`](docs/adr/) · [`docs/diagrams/`](docs/diagrams/)                     |
| Design system (tokens, palette, layout)                    | [`DESIGN.md`](DESIGN.md)                                                                                                        |
| Deploy + runbooks                                          | [`docs/deployment-plan.md`](docs/deployment-plan.md) · [`docs/operations/`](docs/operations/)                                   |
| Hub điều hướng toàn bộ docs (Diataxis)                     | [`docs/README.md`](docs/README.md)                                                                                              |

**Source of truth:** API contracts = `backend/app/api/v1/*.py` (+ packages `proposals/`, `tasks/`);
DB schema = `backend/app/models/*.py` + `backend/alembic/versions/001_initial_schema.py` (baseline
squash; FREEZE kể từ khi env đầu tiên giữ data thật → từ đó chỉ thêm `002+` — trạng thái, hash và
hạn quyết định ghim ở `backend/alembic/BASELINE_FREEZE`, `tests/test_baseline_freeze.py` chặn).
Docs mâu thuẫn code → tin code.

## 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

- State your assumptions explicitly. If multiple interpretations exist, present them - don't
  pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- Câu hỏi có tính rẽ nhánh (câu trả lời đổi cách làm) mà context chưa trả lời: hỏi trước khi
  bắt đầu.
- Đối với những chức năng chưa quen thuộc, đừng viết từ con số 0, hãy tìm kiếm các dự án mã nguồn mở
  trên GitHub để so sánh ý tưởng trước khi bắt tay vào làm. Sau khi tìm kiếm, hãy đưa ra sự lựa chọn
  trước, thay vì trực tiếp sao chép triển khai

## 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked. No abstractions for single-use code.
- No "flexibility"/"configurability" that wasn't requested. No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

## 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

- Don't "improve" adjacent code/comments/formatting; don't refactor things that aren't broken; match existing style.
- Unrelated dead code: mention, đừng xoá. Orphans do CHÍNH MÌNH tạo ra (import/var thừa): xoá.

The test: Every changed line should trace directly to the user's request.

## 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

- "Add validation" → "Write tests for invalid inputs, then make them pass"; "Fix the bug" → "Write a
  test that reproduces it, then make it pass"; "Refactor X" → "Ensure tests pass before and after".

## Project-Specific Guidelines

- Reply in ASD-STE100 Simplified Technical English (STE)
- Mỗi lần tạo hoặc cập nhật tài liệu, ghi thay đổi vào [`docs/DOCUMENT_CHANGELOG.md`](docs/DOCUMENT_CHANGELOG.md) trước khi bàn giao: timestamp `YYYY-MM-DD HH:mm:ss +07:00`, tên/đường dẫn file, thao tác và nội dung/lý do thay đổi. Áp dụng cả tài liệu ngoài workspace được người dùng yêu cầu chỉnh; giữ lịch sử cũ, không suy đoán timestamp cho thay đổi trước khi bắt đầu sổ.

## Mục tiêu ưu tiên

1. **Vận hành production tin cậy** — đúng nghiệp vụ, không mất dữ liệu, sự cố khôi phục được. Quy mô
   đích: ~500 user toàn Tổng công ty, onboard theo đợt (Cơ quan TCT → 17 Đơn vị) trên CÙNG một
   luồng.
2. **Modular monolith** — không microservices/event-driven/Kubernetes.
3. **Đơn giản, dễ review, deploy được** — self-host: Docker Compose + Nginx trên server nội bộ (KHÔNG free tier cho production).
4. Artifact có thể bàn giao: plan, DB design, API spec, backlog.

## Stack

- **FE:** React 19, Vite 8, TypeScript 7 (note ↓), Tailwind CSS 4, Zustand 5, TanStack Query 5,
  React Router 8, React Hook Form 7 + Zod 4, date-fns 4, MSW 2.
- **BE:** FastAPI 0.115+, Pydantic v2, SQLAlchemy 2.x async (asyncpg), Alembic, PyJWT, bcrypt, APScheduler. Python **3.13**.
- **DB/Deploy:** PostgreSQL **15.18** (Docker `postgres:15.18-bookworm` — máy chủ, CI và local cùng
  bản; đừng dùng tính năng 16/17 trong migration; local chạy `ptsc_dev` riêng, máy chủ dùng chung
  container `ptsc_uat`/`ptsc_prod`) · GitLab CI + GitLab Container Registry + Docker Compose + host
  Nginx (envs: `local`/`uat`/`production`). File storage: MinIO self-host, S3-compatible (mọi env).
- **TypeScript 7 (Go port):** `pnpm typecheck` chạy `node node_modules/typescript-7/bin/tsc -b`
  (`typescript-7` = alias `typescript@7.0.2`). `typescript` bị **pin `6.0.3`** riêng cho
  typescript-eslint (TS7 chưa có JS API) — ĐỪNG bump/gỡ.

## Commands

Lifecycle commands tập trung ở root `Makefile` (chi tiết: [`README.md`](README.md) ·
[`backend/README.md`](backend/README.md)). FE dùng **pnpm** (pnpm workspaces, KHÔNG npm); BE dùng
**uv** với virtualenv `backend/.venv`, pytest `asyncio_mode=strict`, ruff.

```bash
make env ENV=local   # sinh infra/environments/local/*.env (gitignored)
make dev             # full Docker stack: Postgres + backend + frontend
make dev-local       # Postgres trong Docker, FE+BE chạy host
make up / make down  # chỉ Postgres (Docker)
make install         # host deps (cần cho dev-local/test/lint)
make db-init-docker  # migrate + seed qua Docker  (host-only: make db-init)
make reset-db        # downgrade base → migrate → seed — CHỈ máy dev
make migrate         # alembic upgrade head   ·   make seed
make test            # pytest (BE) + vitest (FE)  ·  make test-be / make test-fe
make lint            # ruff (BE) + eslint (FE)   ·   make typecheck (tsc FE)
```

FE-only (trong `frontend/`): `pnpm gen:api` regen `src/types/api.gen.ts` từ OpenAPI khi đổi BE contract.

⚠️ `make reset-db` KHÔNG BAO GIỜ chạy trên uat/prod: lệnh này downgrade về base, tức xoá trắng DB
đang giữ data thật; ở đó chỉ `alembic upgrade head`.

## Authentication (tóm tắt)

Backend-managed JWT. **Access 15′** → Bearer header, in-memory (Zustand authStore, KHÔNG
localStorage). **Refresh 7 ngày** → httpOnly cookie, allow-list theo `jti` (bảng `refresh_tokens`:
rotation grace 60s multi-tab, logout revoke ngay, cron 03:00 dọn hết hạn; không có row → 401).
`authLoader` → `POST /auth/refresh` (30/min/sub), fail → `/login`. **SSE:** EventSource không gửi
Bearer → đổi ticket `type="sse"` TTL 60s qua `POST /auth/sse-ticket` rồi `?token=<ticket>`
(access/refresh KHÔNG qua query string). **Password self-service:** forgot/reset (token qua URL
fragment, TTL 60′, dùng 1 lần) + change; đều `revoke_all_user_tokens`; cần `EMAIL_MODE≠off`. Chi
tiết: [`docs/system-architecture.md §5`](docs/system-architecture.md).

**SSO Microsoft (Entra ID):** backend confidential client (`msal`), matching `azure_oid` →
email-link → tạo account `pending` chờ admin duyệt tại `/admin/users` (gán Phòng/Ban, vai trò xếp
riêng ở `/admin/groups` — hệ thống không tự gán); flag `SSO_MICROSOFT_ENABLED` (BE là nguồn duy nhất
— FE đọc qua `GET /api/v1/config`), mặc định tắt. Chi tiết:
[`docs/features/microsoft-sso.md`](docs/features/microsoft-sso.md).

**RBAC v7 — Hybrid 3 trụ cột:** quyền hiệu lực = **nền ∪ vai trò HỆ THỐNG ∪ vai trò NHÓM ∪ tư cách
theo HỒ SƠ**, không có nguồn thứ năm. Nền (`BASELINE_GRANTS` ở `core/authz/grants.py` → cột
`permissions.is_baseline`, 26 ô) là của MỌI tài khoản active — vì thế `system_roles` chỉ có
`admin`/`member`/`guest` và `member` KHÔNG có dòng nào trong `system_role_permissions`. Vai trò theo chức
trách là **vai trò NHÓM** `(GroupType, GroupRoleCode)`: 17 loại × 9 mã = **31 cặp hợp lệ**
(`VALID_GROUP_ROLES`), 28 cặp có ô (`group_role_permissions`, seed từ `GROUP_ROLE_GRANT_DEFAULTS`,
149 ô) + 2 vai trò `TASK_TEAM`. Hàng roster hội đồng được phép KHÔNG có vai trò trục 1: Chủ tịch/Phó
Chủ tịch mang `member_role=None` mà vẫn chấm nhờ chính ghế (`COUNCIL_SCORER_CODES`, trừ Thư ký). Router
`require_permission("resource:action")` — **dấu hai chấm**, một tham số; workflow mutations rate
limit `30/minute`/user; catalog **81 ô / 20 resource** (BUSINESS 71 · SYSTEM 10) và vai trò tuỳ chỉnh
chỉ nhận action ∈ `CUSTOM_ASSIGNABLE` (29 ô, `tests/test_rbac_catalog_enforcement.py` khớp 2 chiều
catalog ↔ điểm chặn).

- **Ai giữ vai trò nào = ĐÚNG 2 bảng** (`core/authz/resolver.py`): `user_group_roles` (nhóm thường
  trực) + `record_assignees` (theo hồ sơ, mang `context`) — KHÔNG view, KHÔNG bảng ảnh chiếu, KHÔNG
  nút đồng bộ (đừng tạo lại `role_derivation.py`). `held_roles_cached` cache trên object User (1 lượt
  đọc/request).
- **Satellite PK = FK:** `departments.id === groups.id === councils.id` — không có cột `group_id`. Thứ tự ghi bắt buộc: `groups` TRƯỚC satellite.
- **Decision facade + NEO:** `authorize(db, user, permission="resource:action", target=…)`
  (`core/authz/decision.py`) là MỘT điểm quyết định: admin floor → trần Guest → nền (WORKFLOW chỉ
  trên record của mình) → ma trận vai trò hệ thống → vai trò nhóm + neo. `target=None` = router-mode (chỉ xét có ô);
  truyền `target` = object-mode, vai trò phải đúng **địa hạt** (cột `group_types.anchor_kind`: dept
  · scope · record · authority · none). Neo `record` so **HAI vế**: đúng hồ sơ VÀ đúng `context`
  (`COUNCIL`/`DOSSIER`/`PLAN` — context là thuộc tính của Ô ở `catalog._RECORD_CONTEXT`, không phải
  tham số lời gọi). Mọi lần chặn ghi `authz.deny` có cấu trúc (kèm `group_roles`) ở logger
  `app.authz`.
- **Danh sách MỞ, chi tiết phân tầng:** danh sách Ý tưởng/Nhiệm vụ ai cũng xem được;
  `GET /proposals/{id}` · `/tasks/{id}` trả thêm `access_level` = `full` (admin ∪ hồ sơ **đã đi hết
  luồng** ∪ người «trong luồng») hoặc `overview` (payload rút gọn đúng tab Tổng quan). Luật ở
  `services/record_access.py`; «đi hết luồng» đọc `completed_at` (Ý tưởng) / `CLOSED` (Nhiệm vụ),
  trạng thái TRƯỢT terminal cố ý KHÔNG tính. ⚠️ Nhánh «đã xong» nằm ở luật ĐỌC
  (`proposal_visibility.py` × 3 + `can_read_task` + `_can_view_bulk`), **KHÔNG** ở `read_clause` —
  chỗ đó là «phạm vi thuộc về» nuôi dashboard/thống kê, nới ra là mọi con số «của tôi» phình theo.
  Endpoint PHỤ (lớp khả thi, vòng chấm, tệp, bình luận, lịch sử) vẫn 403 ở mức `overview` qua
  `require_full_access`. Redaction là **whitelist** `_OVERVIEW_FIELDS`: field có ở
  `ProposalListItem` mà quên khai sẽ biến mất khi bấm vào.
- **Phạm vi đọc: `read_clause(db, user, Model)`** (`core/read_scope.py`) là nguồn DUY NHẤT — trả
  WHERE, không trả nhãn. `view_scope_from_seats` chỉ để TRÌNH BÀY, đừng gate bằng nó. ⚠️
  `group_type_code` là chuỗi thô: so `==`, KHÔNG `is GroupType.X` (StrEnum `is` luôn False → mất
  sạch nhánh phạm vi mà không lỗi).
- **Ba lớp hành động** (`ACTION_CLASS`): read 6 · utility 23 · workflow 52. Ô WORKFLOW bắt buộc có
  đúng một cửa ở `STEP_PERMISSION` (`services/workflow_gate.py`) — khoá 2 chiều ở
  `tests/test_workflow_gate_v7.py`.
- **2 ô `TASK_TEAM` là CẤU TRÚC, không lên ma trận admin:** `tasks:{execute,check}_dossier` khai ở
  `TASK_TEAM_GRANT_DEFAULTS` bằng khoá chuỗi → ngoài `VALID_GROUP_ROLES` → không có cột. Chúng là
  hai mắt đầu của luật bốn mắt (soạn ≠ kiểm), khác hẳn `draft_dossier`/`validate_dossier` (ô của
  người ĐI PHÂN CÔNG). Mắt thứ ba — phê duyệt hồ sơ — là **Trưởng Bộ phận chủ trì** theo cơ cấu
  (`tasks:approve_dossier` là ô của `FUNCTIONAL_DEPT/HEAD` · `TEAM/HEAD`, CÓ cột). Ô một mình quá
  rộng vì `decision._target_dept_ids` quét cả `lead_department_id`, nên `assert_lead_head` trong
  service là cổng danh tính BẮT BUỘC, và cửa phân công từ chối xếp chính Trưởng BPCT vào ghế SOẠN
  (`TASK_ASSIGNMENT_HEAD_CONFLICT`; ghế Kiểm tra cố ý để mở — Bộ phận 2 người vẫn lập nổi hồ sơ).
- **Phân nhiệm (SoD):** `SOD_ROLE_CONFLICTS` ở `core/authz/grants.py` → bảng `group_role_conflicts`,
  khai cặp **VAI TRÒ** cấm kiêm (1 cặp: `REWARD_DESK/HEAD` nhập × `COUNCIL_CS/SECRETARY` duyệt khen
  thưởng CS), chặn ở **cửa xếp người**.
- **Guest — ngoại lệ TRỪ duy nhất** ([ADR-0023](docs/adr/0023-vai-tro-guest-tran-quyen.md)): trần
  `GUEST_CELLS` + hàng rào fail-closed `@guest_allowed` (endpoint mới không gắn dấu → 403);
  hồ sơ không tham gia → 404, kể cả đã xong; cửa xếp người mới gọi `assert_no_guests`.
- **Vai trò theo chức trách = VAI TRÒ NHÓM, KHÔNG gán tay:** form `/admin/users` chỉ tick được
  `admin`/`member`/`guest` + vai trò tuỳ chỉnh; muốn cấp quyền chức trách thì **xếp người ở
  `/admin/groups`** — cửa DUY NHẤT. Gate của cửa này KHÔNG đồng nhất có chủ ý: Ban/Phòng →
  `departments:manage`, hội đồng/BPĐM/khen thưởng → `councils:manage`, **Ban TGĐ/HĐQT → `users:manage`**.
  «Lãnh đạo Bộ phận» = `HEAD` ∪ `DEPUTY`; **Phó chỉ có ô duyệt báo cáo triển khai** (còn lại đọc
  theo địa hạt, không ký thay). **Gỡ** kéo theo `revoke_all_user_tokens` (đăng xuất), **xếp** thì không. ⚠️ Ghi tư cách
  phải CÙNG transaction với dữ liệu nhóm — trigger DEFERRED bắn lúc COMMIT, sai thứ tự thì xanh tới
  tận commit rồi nổ `23514`. Chi tiết: [`docs/rbac.md §6`](docs/rbac.md).
- **Admin IA:** 4 tab + Nhật ký — «Thành viên» · «Phân quyền» (nơi DUY NHẤT tick ô quyền) · «Sơ đồ
  tổ chức» (`/admin/groups`, nơi DUY NHẤT xếp người; `/admin/departments`, `/admin/councils` là
  redirect) · «Cấu hình» (`/admin/settings`, ô `settings:manage`: định mức SLA ở `sla_thresholds`,
  người nhận nhắc SLA ở `sla_recipients` — chỉ đổi job nhắc, KHÔNG đổi thông báo chuyển bước; chi
  tiết [`docs/features/sla-settings.md`](docs/features/sla-settings.md)). Bộ lọc bảng Thành viên
  và phân trang panel thành viên node đều ở SERVER (`members` là MỘT TRANG; modal «Sửa chức danh»
  đọc trọn roster qua `useGroupRoster`). Số người của node = **hợp** «giữ chức danh» ∪ «thuộc đơn
  vị» (`users.department_id`). «Đặt lại mật khẩu» GỬI MAIL, không đặt hộ. Chi tiết:
  [`docs/features/admin-ia.md`](docs/features/admin-ia.md).

## Proposal State Machine (tóm tắt)

Happy path:
`SUBMITTED → FEASIBILITY_REVIEWING → FEASIBILITY_APPROVED → IMPLEMENTING → IMPLEMENTATION_CONSENSUS → REPORT_LEAD_REVIEWING → REPORT_SECRETARY_REVIEWING → CS_EVALUATING → RECOGNIZED_CT_CS | RECOGNIZED_SK_CS → TCT_EVALUATING → RECOGNIZED_SK_TCT → AWARDED_TCT`.

Trước `SUBMITTED` có `DRAFT` tuỳ chọn: `create_draft()` → `DRAFT` → `submit()` → `SUBMITTED` (hoặc
xoá mềm). `create()` vẫn là cửa tạo-là-nộp, không đi qua `DRAFT`.

Non-happy: `NOT_FEASIBLE` (resubmit), `REJECTED_AT_CS`/`REJECTED_AT_TCT` (resubmit),
`IMPLEMENTATION_SUPPLEMENTING` (bổ sung báo cáo có deadline; cron 03:00 hết hạn →
`REJECTED_AT_IMPLEMENTATION`), `REJECTED_AT_IMPLEMENTATION`/`STOPPED` (terminal, KHÔNG resubmit).

**Code:** transitions ở package
[`backend/app/services/proposal_workflow/`](backend/app/services/proposal_workflow/);
`proposal_service.py` chỉ CRUD/read/history.

**Gotcha luôn nhớ:**

- **Nháp (`DRAFT`) chỉ chủ nhân + admin thấy** — luật ở `app/services/_draft_gate.py`, cắm vào 4
  chốt (read-scope Ý tưởng, read-scope Nhiệm vụ, `load_*_or_raise` với `allow_draft=False` mặc định,
  `apply_dashboard_scope`). Nháp của người khác trả **404 chứ không 403** ở cả 4 cửa tệp.
  `apply_dashboard_scope` loại nháp **tuyệt đối** kể cả với chủ nhân (khác `draft_clause` ở danh
  sách; không phải bất nhất). Nháp KHÔNG đốt số mã NV; `scope_id`/`intake_mode`
  chốt lúc NỘP. Endpoint nháp tách riêng (`POST /*/drafts`). Mọi báo cáo theo kỳ neo
  `submit_anchor(model)` = `COALESCE(submitted_at, created_at)` (`_report_anchor.py`; `grep
submit_anchor` trước khi sửa — sửa nửa vời thì funnel và biểu đồ đếm lệch năm). Chi tiết:
  [`docs/features/draft-mode.md`](docs/features/draft-mode.md).
- **Đánh giá khả thi = vòng lớp động** `5+2N` (kết luận `cross` sinh thêm Thư ký → Trưởng mỗi Ban
  phối hợp, ≤20 Ban), phiếu có **BỐN hình** (`_validate_payload`; FE đọc `form_kind` của lớp):
  Lớp 1 (`hdsk`) chỉ ĐÁNH GIÁ `novelty`; Lớp 2 (`truong_phong_rd`) giữ phiếu KẾT LUẬN; lớp Thư ký và
  lớp Trưởng CÙNG một hình `approve` 3 lựa chọn. Trả về `NOT_FEASIBLE` **chỉ 2 cửa**: Lớp 2 kết luận
  thuộc `REJECT_VERDICTS`, hoặc Trưởng BP chủ trì (`truong_bp`) không phê duyệt. ⚠️
  `truong_phong_rd` VẪN nằm trong `HEAD_LAYER_KEYS` nên nhánh Kết luận phải xét **TRƯỚC** nhánh
  Trưởng ở cả `_validate_payload` lẫn `_decision_for`. ⚠️ `decision='rejected'` KHÔNG đồng nghĩa hồ
  sơ bị trả về. Verdict `reject_to_task` KHÔNG sinh Nhiệm vụ. Enum verdict nằm ở **4 nơi** —
  `Literal` ở schema (→ `api.gen.ts`) · CHECK model · CHECK baseline `001` · nhãn `VERDICTS` ở FE.
  `ProposalRead.feasibility_evaluation` đọc lớp `truong_phong_rd`, KHÔNG đọc `layer_no == 1`. Thư ký
  là tác giả thì tránh mặt Lớp 1. Chi
  tiết: [`docs/features/feasibility-layers.md`](docs/features/feasibility-layers.md).
- **Luồng Ý tưởng KHÔNG nhảy sang Nhiệm vụ:** đi hết vòng khả thi là `FEASIBILITY_APPROVED`, không
  có nhánh nào khác; Nhiệm vụ KHCN chỉ có MỘT cửa vào: tạo trực tiếp ở màn Nhiệm vụ. Đừng dựng lại
  verdict `khcn`, status `CONVERTED_TO_TASK` hay cột `tasks.source_proposal_id`. Ngân sách/Rủi ro
  thuộc riêng luồng Nhiệm vụ, KHÔNG hiện ở KH triển khai Ý tưởng.
- **Nộp báo cáo triển khai đòi `first_applied_date`** (`POST /proposals/{id}/submit-report`), không
  được ở tương lai (giờ VN), ghi ngay ở `_pre_round_mutate`. **Chỉ luồng Ý tưởng** — Nhiệm vụ KHCN
  quyết toán theo hợp đồng, đừng «sửa cho đều». `extra` của `_submit_report_flow` là DICT
  `{note, first_applied_date}`; `_finalize` đọc `extra["note"]`.
- Vòng đồng thuận báo cáo: team ≥1 member active khác owner →
  `IMPLEMENTING → IMPLEMENTATION_CONSENSUS` (phiếu `implementation_report_approvals`) → người cuối
  approve → `REPORT_LEAD_REVIEWING`; team chỉ-owner shortcut thẳng.
- **Lãnh đạo BPCT duyệt báo cáo** (`REPORT_LEAD_REVIEWING`): Trưởng/Phó ĐÚNG `lead_department_id`
  trừ Phó phía tác giả; cổng `lead_report_reviewer_ids` BẮT BUỘC.
  [ADR-0022](docs/adr/0022-lanh-dao-bpct-duyet-bao-cao.md).
- Report review tại `REPORT_SECRETARY_REVIEWING` (Thư ký SKCT): mở CS-eval / yêu cầu bổ sung
  (→`IMPLEMENTATION_SUPPLEMENTING`, có deadline) / từ chối (→`REJECTED_AT_IMPLEMENTATION`).
- Khen thưởng CS = **annotation non-terminal** (`proposal_status_history` from==to, giữ status, ghi
  đè được); chỉ `record_tct_award` (→`AWARDED_TCT`) mới đổi status. **Tiền thưởng nội suy theo
  điểm** ([ADR-0016](docs/adr/0016-tien-thuong-noi-suy-theo-diem.md)): `award_amount_vnd(bands,
rank, score)` ở `core/constants.py`, `CT_AWARD_BANDS` + `SK_AWARD_BANDS` (dùng CHUNG cho SK cấp
  CS + TCT + Nhiệm vụ KHCN). Bước khen thưởng CS chọn `reward_type` (phải KHỚP xếp loại HĐ đã chốt)
  chứ không nhập tiền; FE đọc `reward_suggested_amount_vnd`/`award_suggested_amount_vnd` từ payload,
  KHÔNG có bảng tiền ở FE. «Nhân rộng» là tiêu chí chấm 30đ và nội dung FM09/FM10, không phải nhịp luồng.
- **Kỳ họp chỉ nhận hồ sơ chưa khen thưởng — chỉ ở cấp CS** (`list_eligible_proposals` +
  `_sync_agenda` loại `reward_status == 'APPROVED'`). Cấp TCT cố ý không lọc: hồ sơ lên TCT gần như
  luôn đã có khen thưởng CS.
- **Ngưỡng Tính mới**: điểm TB tiêu chí Tính mới `< 11` ở vòng chấm CS ép kết luận về `CT` dù
  tổng điểm đủ `SK_CS` → hồ sơ KHÔNG lên TCT được. Cấp TCT **KHÔNG** áp ngưỡng này.
- **Khen thưởng cấp Cơ sở đi 2 bước** (`REWARD_DESK/HEAD` — **Trưởng** Ban QTNL — nhập, neo `none`
  → Thư ký HĐ SKCT `approve_cs_reward` duyệt/trả lại, neo `scope`) và **khác** Trao giải cấp TCT (1
  bước, Thư ký HĐ KHCN). Đừng gộp 2 nghiệp vụ. CTA khen thưởng nằm ở **tab Khen thưởng**. Chi tiết:
  [`docs/features/reward-approval-flow.md`](docs/features/reward-approval-flow.md).
- `record_tct_award` **chặn** khi khen thưởng CS chưa `APPROVED`; cột `completed_at` (set/xoá
  bởi `refresh_completion`) là nguồn chân lý "hoàn thành hồ sơ", KHÔNG suy từ status.
- **Một tenant, một phạm vi** ([ADR-0017](docs/adr/0017-go-multi-tenant-chi-nhanh.md),
  [0018](docs/adr/0018-goc-cay-tong-cong-ty.md)): cây MỘT gốc `TCT → (CQTCT → Ban | Đơn vị) → Phòng`;
  TCT/CQTCT là node chứa: cổng chặn so `CONTAINER_TYPES`, đừng so một mã. 17 Đơn vị (`SUBSIDIARY`)
  đi **y hệt Ban** ở CẢ HAI luồng. Node «Ban dự án» (`PROJECT_BOARD`, 0 vai trò, ngang Đơn vị) CHỈ
  để nêu Ý tưởng: ai cũng chọn được, nộp thì bắt buộc `project_board_name` (tên Ban gõ tay). Bảng `scopes` chỉ có **1 hàng `HQ`** → 1 HĐ SKCT + 1 HĐ KHCN
  apex. ⚠️ Bất biến "một phạm vi" chốt ở **SEED** (`tests/test_seed_scopes.py`), KHÔNG ở CHECK — bộ
  test dựng scope `SUBSIDIARY` để kiểm cơ chế phân vùng; nên `resolve_scope` phải
  `ORDER BY id LIMIT 1`, ĐỪNG đổi lại `scalar_one()`. ⚠️ Seeder chỉ THÊM — `scripts/seeders/retire.py`
  (`retire_legacy_org`) là chỗ DUY NHẤT xoá **mềm** dữ liệu tổ chức đã rời seed. Chi tiết:
  [single-tenant scopes](docs/features/single-tenant-scopes.md).
- **Đi tắt (`FAST_TRACK_CS`)** — Ban/BKS, Đơn vị hoặc Ban dự án tự chọn, không ai bị ép; lựa chọn ở **bước cuối**
  wizard, **khoá tới khi có ≥1 tệp minh chứng** (service cũng chặn 422): `SUBMITTED → IMPLEMENTING`
  qua `POST /proposals/{id}/start-implementation` (owner tự mở) → KH + báo cáo → đồng thuận → dừng ở
  `REPORT_LEAD_REVIEWING`. **Đi tắt chỉ bỏ nhịp đánh giá khả thi, KHÔNG bỏ nhịp Lãnh đạo/Thư ký** —
  `start_cs_evaluation` là cổng duy nhất vào `CS_EVALUATING`, raise `ValidationError` nêu lý do khi
  `cs_round_readiness()` chưa đủ. `resubmit()` hồ sơ đi tắt về `IMPLEMENTING`, không phải
  `SUBMITTED`.
- **Thư ký riêng của NCTQ** (`AUTHORITY_AIDE/SECRETARY`, neo `authority`) **khác** Thư ký Bộ phận
  (`FUNCTIONAL_DEPT/SECRETARY`, neo `dept`, dùng cho Lớp Thư ký khả thi). Cửa gán/gỡ DUY NHẤT là
  **node Ban TGĐ** ở `/admin/groups`. Ý kiến tham mưu ở 3 cửa NCTQ luồng Nhiệm vụ **KHÔNG chặn**
  NCTQ ký, không đổi status. Chi tiết:
  [`docs/features/khcn-task-workflow.md`](docs/features/khcn-task-workflow.md).
- **Chấm hộ lãnh đạo:** luật «cặp hợp lệ» ở `services/_proxy_scoring.py`; phiếu giữ `evaluator_id` =
  lãnh đạo; nhánh đọc KHÔNG ở `read_clause`. [`authority-secretary.md §5a`](docs/features/authority-secretary.md).
- **Lĩnh vực chính (bắt buộc) + phụ (nhiều, tuỳ chọn)** dùng chung danh mục 27 mã cho CẢ 2 luồng.
  Phụ ghi ở bảng nối `proposal_secondary_domains`/`task_secondary_domains` qua
  `app/services/_secondary_domains.py` (relationship `secondary_domains` là `viewonly` — ĐỪNG ghi
  qua ORM collection). Đổi Lĩnh vực chính bị chặn khi hồ sơ đã có mã (SKCT/NV). Lọc Thư viện tri
  thức khớp cả chính lẫn phụ; **thống kê dashboard chỉ đếm chính**. Luật "chỉ chọn được mã đang bật"
  chỉ áp ở **cửa nhập liệu** — cửa GHI nhận `require_active=False` khi id đến từ nơi khác (import
  commit). Chi tiết: [`docs/features/domains.md`](docs/features/domains.md).
- `FEASIBILITY_APPROVED → IMPLEMENTING` **chỉ** qua `POST /api/v1/implementations/{id}/plan/submit`
  (owner submit KH; `approve_implementation` gọi nội bộ `skip_actor_check=True`) — KHÔNG có endpoint
  approve-implementation trực tiếp.
  [`docs/features/implementation-plan.md`](docs/features/implementation-plan.md).
- **Nhiệm vụ KHCN — vòng Giải thưởng rút gọn**
  ([ADR-0015](docs/adr/0015-nhiem-vu-khcn-rut-gon-vong-giai-thuong.md)): xếp loại là hàm của điểm
  FM12 theo ngưỡng cố định, nên `conclude_review(ELIGIBLE)` ghi luôn `award_type` rồi đi thẳng
  `AWARD_GRANTING`. **FM12 do Hội đồng NHIỆM VỤ chấm** (`COUNCIL_TASK/{CHAIR,DEPUTY_CHAIR,MEMBER}` —
  `SECRETARY` cố ý KHÔNG có ô chấm), luồng C thì BPĐM; Hội đồng KHCN không đọc hồ sơ này nên đừng
  "sửa cho đều" theo luồng Ý tưởng.
- **`CLOSED` là trạng thái ĐÓNG duy nhất của Nhiệm vụ** (terminal còn `NOT_APPROVED` — NCTQ không
  duyệt phân công) và đòi **đủ 2 ghi nhận hồ sơ kết thúc** (quyết toán kinh phí + thanh lý hợp đồng).
  Hai mục ghi song song, chỉ chặn đúng nút đóng (`POST /tasks/{id}/close` → 422
  `TASK_CLOSURE_INCOMPLETE`). Sau khi đóng thì **khoá ghi** cả hai mục (`CLOSED` cố ý vắng mặt khỏi
  `CLOSURE_STATUSES` ở FE và bị service chặn ở BE).

## SKCT Code Generation

Format: `{LĨNH_VỰC}-{YY}-{NNN}` (VD: `OPR-26-001`) — tiền tố là **mã Lĩnh vực**
(`proposal.domain.code`; fallback `OTH` là lưới an toàn); sequence `NNN` theo `(domain_code, year)`
trong bảng `skct_sequences`. Sinh khi hồ sơ vào `IMPLEMENTING` (`approve_implementation` hoặc đi tắt
`start_fast_track_implementation`), có cửa dự phòng khi chốt vòng CS — KHÔNG sinh lúc draft/submit;
cả ba cửa idempotent. Dùng `pg_advisory_xact_lock` (blocking), **không** `SELECT FOR UPDATE`. Throw
`409 SKCT_GENERATION_FAILED` khi sequence ≥ 999.

Mã Nhiệm vụ: `{PREFIX}-{YY}-{NNN}` (VD: `MON-26-001`) — tiền tố là `code_prefix` của **nhóm ngành**
(`WORK_CATEGORIES` ở `core/constants.py`), sequence `NNN` theo `(work_category, year)` trong bảng
`task_sequences`. Sinh tại `submit_task`, **không** lúc lưu nháp — nháp bỏ dở mà đốt số thứ tự thì
dãy mã của năm thủng lỗ chỗ.

## Quy tắc code cốt lõi (bản đầy đủ + ví dụ + checklists: [`docs/code-standards.md`](docs/code-standards.md))

**API envelope:** `{ success, data, meta? }` /
`{ success: false, data: null, error: { code, message } }`. Datetime UTC ISO 8601. Tiền tệ VND
`int`. Helpers: `backend/app/api/utils.py`.

**Module boundaries:**

| Rule                | Correct                                                | Wrong                            |
| ------------------- | ------------------------------------------------------ | -------------------------------- |
| Routers → CRUD      | `proposal_service.create(db, data, user)`              | `db.query(Proposal).filter(...)` |
| Services → HTTP     | `raise WorkflowError(...)` (`main.py` handler convert) | `raise HTTPException(...)`       |
| Services ↔ Services | OK: implementation_plan_service → proposal_service     | Avoid: A→B→C→D chains            |
| FE stores → API     | `import('@/features/auth/api/authApi')`                | `fetch('/api/v1/auth/login')`    |

**Top rules (vi phạm nhiều nhất):**

- Service chỉ `flush()`, KHÔNG `commit()` giữa chừng — commit duy nhất ở `get_db()` yield.
- Mọi query bảng user-facing phải `.where(Model.deleted_at.is_(None))` — ma trận soft/hard delete +
  ngoại lệ tombstone comment: [`docs/system-architecture.md §11`](docs/system-architecture.md).
- Workflow transition = history + `NotificationService` + `AuditLogger` **cùng transaction**
  (pattern code: [`docs/code-standards.md §4`](docs/code-standards.md)); email qua outbox, không
  SMTP inline.
- **Log ra ELK** = JSON theo ECS (`core/logging.py`), mã sự kiện lấy từ `LogEvent`
  (`core/log_events.py`) chứ không viết chuỗi trần — `tests/test_log_event_usage.py` khoá hai
  chiều. Hai chốt chặn phủ phần lớn hệ thống: `jobs/_tracking.py` + `services/_status_history.py`.
  Cấm đưa email/họ tên/nội dung hồ sơ/token vào log. Cách tra:
  [docs/operations/elk-logging.md](docs/operations/elk-logging.md).
- CPU-bound (bcrypt) → `asyncio.to_thread`; SQLAlchemy 2.x async style; Pydantic v2 idioms (`X | None`, `ConfigDict`).
- FE: TanStack Query own server state (Zustand chỉ auth/ui/toast); form = RHF + `zodResolver`;
  import qua barrel `@/features/<x>`; Tailwind token (KHÔNG inline style/hex); icon = inline SVG
  `Icons.tsx` (KHÔNG lucide); `dialog.confirm()` thay `window.confirm()`.
- Migration: chỉ thêm `002+` (baseline FREEZE, xem Source of truth); index bảng có data =
  `CONCURRENTLY` trong `autocommit_block()`.
- Coverage FE là RATCHET — cấm hạ threshold.

**Checklists bắt buộc** khi thêm endpoint / migration / form / component / test:
[`docs/code-standards.md §10`](docs/code-standards.md). Nợ boy-scout trả-khi-đụng:
[`§11`](docs/code-standards.md).

## Design System (v5.0)

Đọc [`DESIGN.md`](DESIGN.md) trước mọi quyết định hình ảnh. Tokens source-of-truth: `@theme {}`
trong [`frontend/src/styles/globals.css`](frontend/src/styles/globals.css). Palette: navy `#003d7c`
(primary), ochre, forest (success), rust (error), nền `paper` trắng `#ffffff`. Fonts: Exo 2 + Roboto
Mono (SKCT/số).
Desktop-first, breakpoint **shell 900px** (`shell:`/`max-shell:`) → <900 ẩn sidebar + bottom nav;
animation chỉ `transform`/`opacity`/`clip-path`; WCAG AA.

**Quyền ở FE:** gate action bằng `can(perms, "resource:action")` — **một tham số**
([`permissions.ts`](frontend/src/features/auth/lib/permissions.ts)); `user.permissions` từ BE là
**mảng mã phẳng**, dựng `PermissionSet` đúng một chỗ (`toPermissionSet` ở cửa nhận payload) —
**KHÔNG suy quyền từ vai trò**. Persona trình bày (`resolveRolePersona`):
[`role-view.ts`](frontend/src/lib/constants/role-view.ts) — chỉ chrome/nav, không mang quyền.

## graphify

Knowledge graph in `graphify-out/` (gitignored): god nodes, communities, cross-file relationships.

- When graphify-out/graph.json exists, run `graphify query "<question>"` before your first grep or
  source read for a codebase question, and put this rule in every subagent prompt that explores
  code. Read raw files only at lines the graph or an earlier read located. Relationships:
  `graphify path "<A>" "<B>"`; one concept: `graphify explain "<concept>"`.
- graphify-out/wiki/index.md exists → navigate with it; `GRAPH_REPORT.md` only for broad
  architecture review or when query/path/explain fall short.
- After modifying code, run `graphify update .` (AST-only, no API cost).

## Agent skills

- **Issue tracker:** markdown cục bộ dưới `.scratch/<feature>/`. Xem `docs/agents/issue-tracker.md`.
- **Triage labels:** 5 nhãn mặc định, ghi ở dòng `Status:` của file issue. Xem
  `docs/agents/triage-labels.md`.
- **Domain docs:** single-context (`CONTEXT.md` gốc + `docs/adr/`). Xem `docs/agents/domain.md`.
