# Codebase Summary — PTSC STI

> **Bản đồ điều hướng code**: thư mục nào chứa gì, module nào làm gì, điểm vào ở đâu. Dùng để định vị
> nhanh trước khi grep/đọc code. Kiến trúc & lý do: [system-architecture.md](./system-architecture.md);
> quy tắc viết code: [code-standards.md](./code-standards.md).
>
> ⚠️ Danh sách dưới là **snapshot điều hướng** — file lẻ có thể thêm/bớt theo thời gian; số lượng chính xác
> luôn lấy từ cây thư mục thật.

---

## 1. Monorepo

```txt
evolution-ptsc/
├── backend/            FastAPI app (uv + .venv, Python 3.13)
│   ├── app/            Code chính (xem §2)
│   ├── alembic/        Migrations — baseline 001_initial_schema.py + BASELINE_FREEZE (mốc/hash FREEZE, test chặn) + 002+
│   ├── scripts/        seed.py + seeders/ · import_history.py (Excel + gói file) · backfill/eval utilities
│   └── tests/          Pytest (asyncio strict, per-test rollback, fixtures + helpers)
├── frontend/           React 19 + Vite 8 (pnpm workspace)  (xem §3)
├── tests/e2e/          Playwright E2E (tag @critical → CI gate)
├── infra/              docker/<env>/docker-compose.yml + environments/<env>/*.env(.example)
├── scripts/            Setup & deploy helpers (host-level) · ci/ (backup, replicate, healthcheck, cổng migration) · ops/ (restore drill, verify TLS files.<domain>)
├── docs/               Tài liệu — hub: docs/README.md
├── Makefile            Facade lệnh: env/dev/test/lint/migrate/seed (xem AGENTS.md §Commands)
├── AGENTS.md           Operating manual cho AI agent (nguồn chân lý quy tắc làm việc; CLAUDE.md gỡ 2026-10-01)
├── DESIGN.md           Design system v5.0 (tokens, palette, typography)
└── CHANGELOG.md        Lịch sử release
```

---

## 2. Backend (`backend/app/`)

### Tầng & thư mục

| Thư mục | Vai trò |
|---|---|
| `main.py` | App factory, middleware, lifespan (wire APScheduler), mount `api/v1/router.py` |
| `api/v1/` | Routers — mỗi file 1 resource (kể cả `health.py`: `GET /health/deep`, khoá bằng `HEALTH_DEEP_TOKEN`, 404 khi token rỗng/sai); 2 router **package**: `proposals/` (crud·evaluation·feasibility·intake·lifecycle·recognition·reporting) và `tasks/` (crud·classification·council·dossier·appraisal·implementation·plan_adjustment·closure·award·attachments) |
| `api/deps.py` · `api/utils.py` · `api/guest_fence.py` | `get_db` (commit boundary), `require_permission`; `ok()`/`paginated()` envelope helpers; hàng rào route Guest `@guest_allowed` (fail-closed, chạy ở `get_current_active_user` + `get_sse_user`) |
| `api/session_meta.py` | `request_session_meta()`/`client_ip()` — dựng `SessionMeta` từ `Request` cho cửa đăng nhập (KT-19: services không biết HTTP) |
| `api/sse.py` | `sse_response()` — MỘT vòng lặp SSE (ping, heartbeat 25 s, đóng an toàn) cho cả luồng thông báo lẫn bình luận |
| `services/` | Toàn bộ business logic + transaction (xem bảng dưới) |
| `models/` | SQLAlchemy ORM — source of truth schema (xem nhóm bảng dưới) |
| `schemas/` | Pydantic v2 request/response (`PROPOSAL_STATUSES` enum sống ở `schemas/proposal.py`; `related_person.py` = `RelatedPersonRead` dùng chung 2 luồng, `task.py` re-export) |
| `presenters/` | Shape ORM → Read schema phức tạp (`proposal_presenter.proposal_to_read` **pure** + `build_proposal_related_people` async, `proposal_detail_presenter.build_proposal_detail_read` = chi tiết `GET /proposals/{id}` (field theo người xem — router không tự bơm, MA-61), `task_presenter.build_task_read`, `meeting_presenter`, `effective_access_presenter.build_effective_access` = vai trò + «vì đâu có» đọc ngược 2 bảng tư cách v7) |
| `core/` | `config` (env), `security` (JWT/bcrypt), `exceptions` (AppException tree), `middleware`, `limiter` (per-user rate limit), **`authz/`** (RBAC v7 — 7 file, xem dưới), `read_scope` + `scoped_query` + `scope_access` (row-scope), `feasibility_layers`, `council_constants`, `storage` (S3/MinIO pre-sign — 2 client) |
| `db/` | Async engine + session factory |
| `jobs/` | 10 cron: `send_email_outbox` (2′) · `sla_reminders` (07:30) · `task_sla_reminders` (07:40) · `expire_supplements` (03:00) · `cleanup_refresh_tokens` (03:00) · `cleanup_password_reset_tokens` (03:10) · `cleanup_email_outbox` (03:20) · `cleanup_notifications` (03:30) · `cleanup_audit_logs` (03:40, giữ 24 tháng) · `cleanup_storage_orphans` (03:50, object không ai trỏ tới quá 7 ngày) — giờ VN; mọi job qua `_tracking.tracked` → một hàng `job_runs`/job; `registry.py` nuôi `GET /admin/jobs` |
| `audit/` | `AuditLogger` (append-only `audit_logs`) + `changes.diff()` (hình dạng "cũ → mới" trong `details`) |

### `core/authz/` — RBAC v7, cây import MỘT CHIỀU

`vocabulary` là **đáy** (không import gì trong `app/`); mọi file khác đi xuống, không có chiều ngược.

| File | Nội dung |
|---|---|
| `vocabulary.py` | 17 `GroupType` × 9 `GroupRoleCode` = 31 cặp hợp lệ · `AnchorKind` · `RESOURCES` (20 resource / 80 ô) · `ACTION_CLASS` (3 lớp) · nhãn tiếng Việt · `GROUP_TYPE_NOUN` danh từ ngắn của loại («Ban»/«Phòng»/«Hội đồng», khác `GROUP_TYPE_LABELS`) · `group_role_label()` nhãn ĐẦY ĐỦ của một vai trò trong ngữ cảnh loại («Trưởng Ban» ≠ «Trưởng») — nguồn DUY NHẤT cho cột Vai trò, chip «Chức danh», `/auth/me` · `group_role_filter_options()` = 31 cặp dựng phẳng «Loại nhóm — Vai trò» nuôi dropdown lọc «Chức danh» (`GET /admin/group-role-options`) |
| `grants.py` | `BASELINE_GRANTS` · `GROUP_ROLE_GRANT_DEFAULTS` · `TASK_TEAM_GRANT_DEFAULTS` (ô cấu trúc) · `CUSTOM_ASSIGNABLE` · `SOD_ROLE_CONFLICTS` — nguồn **SEED**, không phải runtime |
| `catalog.py` | `ALL_PERMISSIONS: dict[str, PermissionSpec]` + `_RECORD_CONTEXT` (context của ô neo `record`) |
| `cache.py` | Snapshot in-process 4 thứ cùng nhịp (2 ma trận + ô nền + `group_types`), key `rbac_cache_version`, fail-closed |
| `resolver.py` | `held_roles` — ĐÚNG 2 nguồn (`user_group_roles` + `record_assignees`) + `system_role_codes`, cache trên object User |
| `decision.py` | `authorize()` / `authorize_or_raise()` / `granted_permissions()` / `granted_actions()` — MỘT điểm quyết định + neo |
| `labels.py` · `role_labels.py` | Nhãn ô + nhãn vai trò, BE dựng — FE không ghép chuỗi |

### Services chính (nhóm theo miền)

| Nhóm | Service | Ghi chú |
|---|---|---|
| **Ý tưởng — workflow** | `proposal_workflow/` (package) | Transitions: `intake` (accept/resubmit) · `implementation` (report/supplement/consensus mở-đóng) · `evaluations` (CS/TCT rounds) · `recognition` (reward/tct_award); `base` = guards chung; `proposal_workflow_service.py` = facade re-export |
| | `feasibility_evaluation_service` | Lớp khả thi động (5+2N) — đích duy nhất `FEASIBILITY_APPROVED` (cửa 2 sang Nhiệm vụ gỡ 2026-08-28) |
| | `cs_evaluation_service` · `tct_evaluation_service` · `evaluation_round_base` · `rubric_evaluation_service` | Vòng chấm điểm 3 tiêu chí + scorecards |
| | `report_consensus_service` | Đồng thuận báo cáo team (phiếu approve/reject/withdraw; subclass `report_consensus_engine` — generic base `ReportConsensusEngine[TEntity, TImpl]` dùng chung với bản Nhiệm vụ) |
| **Ý tưởng — CRUD/read** | `proposal_service` | CHỈ create/update/get/history — KHÔNG transition. `get_list(db, actor, ProposalListQuery)` (cụm đọc danh sách sống ở `_proposal_list`, luật Bộ phận của cửa ghi ở `_proposal_org_rules`, MA-68): mọi điều kiện WHERE do `_build_list_conditions` sinh MỘT lần, dùng chung cho rows lẫn count (parity pin ở `tests/test_proposal_list_count_parity.py`) |
| | `proposal_visibility` · `_proposal_lookup` · `_scope` · `_authz` | Read-scope (`viewable_proposal_ids_for_actor`), helpers authz |
| | `implementation_plan_service` · `plan_engine` · `_implementation_record` | Kế hoạch triển khai (phases/tasks/budget/KPI/risks); `plan_engine` = generic base `PlanEngine[TEntity, TImpl]` dùng chung với bản Nhiệm vụ (tracking service gỡ 2026-07-21); `_implementation_record` = get-or-create hàng `Implementation` (hồi sinh hàng xoá mềm) dùng chung với đường chuyển bước |
| | `skct_code_service` | Sinh mã SKCT (advisory lock) |
| | `proposal_cover_service` · `report_export_service` | Ảnh minh hoạ hồ sơ — Signed Upload URL vào cột `cover_image_path` ([spec](./features/proposal-cover-image.md); bản Nhiệm vụ = `task_cover_service` + `api/v1/task_cover.py` + `schemas/task_cover.py`) · export XLSX báo cáo tổng hợp ([spec](./features/report-export-xlsx.md)) |
| | `reward_report_service` · `_reward_report_doc` | Phụ lục đề xuất khen thưởng SK/CT `.docx` — gom hồ sơ vòng Cơ sở đủ phiếu + đạt mức, tiền theo điểm; `_reward_report_doc` = định dạng thuần + cây khối + render khuôn `report_templates/phu-luc-khen-thuong.docx` ([spec](./features/reward-proposal-report.md)) |
| | `ncpt_pending_report_service` · `_ncpt_pending_report_doc` | Danh sách Ý tưởng đang chờ người Ban NCPT&CĐS `.docx` (chỉ admin) — hàng đợi «Chờ tôi xử lý» của từng thành viên + bước chốt vòng/khen thưởng CS/trao giải TCT; `_ncpt_pending_report_doc` = tiêu đề, tên file, render khuôn `report_templates/y-tuong-cho-xu-ly-ncpt.docx` (siêu liên kết hồ sơ) ([spec](./features/ncpt-pending-report.md)) |
| | `proposal_import_service` | Import lịch sử Excel — luồng Ý tưởng (build_template/parse/validate/commit); `build_template` dựng workbook chung 4 sheet cho CẢ 2 luồng |
| | `benefit_import_service` | Sheet phụ `LoiIch` riêng Ý tưởng — chỉ tiêu làm lợi Trước → Sau, mỗi dòng một chỉ tiêu theo Mã SKCT; `commit_rows` gán thẳng `Proposal.benefit_metrics` ([spec](./features/excel-history-import.md)) |
| | `_import_common` · `import_package` · `import_uploader` | Helper chung 2 luồng import (RowError/ImportReport/parse ngày-tiền/placeholder user dedupe cross-luồng; bước GHI chung: chủ hồ sơ, đội, tệp, tally — MA-14) · quét gói `files/<Mã SKCT \| Mã NV>/<giai đoạn>/` + validate offline · upload 3 pha resumable path `imports/{batch}/…` ([spec](./features/excel-history-import.md)) |
| **Nhiệm vụ KHCN** | `task_workflow_service` | Transitions theo `TASK_STATUSES` |
| | `task_service` · `task_pending` · `task_council_service` · `task_appraisal_service` · `task_acceptance_service` · `task_award_service` · `task_closure_service` · `task_implementation_plan_service` · `task_plan_adjustment_service` · `task_post_audit_service` · `task_report_consensus_service` · `task_attachment_service` · `task_comment_service` | CRUD + FM05–FM12 theo giai đoạn (`task_pending` = engine pending-for-me 2 tầng, tách từ task_service Đợt 3; `task_implementation_plan_service`/`task_report_consensus_service` subclass `plan_engine`/`report_consensus_engine` Đợt 4) |
| | `task_assignment_service` · `task_close_service` · `_task_lookup` · `_plan_supporters` | Phân công per-task (DOSSIER + PLAN) · đóng Nhiệm vụ (đủ 2 ghi nhận) · load Task sống hoặc 404 · nhân sự hỗ trợ của phân kỳ/công việc |
| | `_task_classification` | Phiếu phân loại A/B/C HIỆN HÀNH của một Nhiệm vụ — MỘT câu tra, thiếu phiếu trả `None` (cửa nào cần «C» tự nói ở chỗ gọi); nguồn của `TaskRead.classification` ([spec](./features/khcn-task-workflow.md)) |
| | `_task_award_round` | Vòng chấm Giải thưởng HIỆN HÀNH của Nhiệm vụ (attempt mới nhất, chưa xoá mềm) + mức trao giải suy từ nó — MỘT chỗ cho chốt/trao giải, số gợi ý ở panel và hàng chờ (KT-32); `AWARD_SCORER_SEATS` = 3 ghế chấm FM12, Thư ký cố ý vắng |
| | `task_advisory_service` | Ý kiến tham mưu của Thư ký riêng NCTQ tại 4 cửa phê duyệt — KHÔNG chặn, không đổi status ([spec](./features/khcn-task-workflow.md)) |
| | `task_extras_import_service` · `plan_import_service` · `import_undo_service` | Sheet phụ riêng Nhiệm vụ (NganSach · RuiRo · BaoCao) · sheet Kế hoạch dùng chung 2 luồng · xoá CỨNG trọn một đợt import (KT-10) |
| | `task_import_service` | Import lịch sử Excel — luồng Nhiệm vụ (sheet `NhiemVu`: parse/validate_tasks/commit_task_rows + `append_nhiemvu_template`); đậu `AWARD_COMPLETED`/`NOT_APPROVED` ([spec](./features/excel-history-import.md)) |
| **Hội đồng & kỳ họp** | `council_service` · `council_assignment_service` · `focal_point_service` · `meeting_service` · `meeting_attachment_service` | Roster/scope, kỳ họp (quorum điểm danh vs phiếu) |
| **Platform** | `user_service` · `user_secretary_service` · `admin_service` · `admin_department_service` · `department_service` · `domain_service` · `permission_service` · `scope_service` | Quản trị + RBAC runtime (chốt ghế Bộ phận trước khi chuyển/khoá/xoá tài khoản của `user_service` ở `_user_seat_guards`, bốn danh sách cho picker ở `_user_pickers`, MA-68; `user_secretary_service` = danh bạ Thư ký riêng N–N; v7 lưu ngay ở `user_group_roles` dưới nhóm `AUTHORITY_AIDE` — mỗi NCTQ một nhóm — còn hiệu lực thì do `groups.is_active`, `group_member_service.refresh_authority_aides` bật/tắt theo roster Ban TGĐ. Cửa ghi ở **node Ban TGĐ** của `/admin/groups`, panel ở `/admin/users` chỉ đọc — [spec](./features/authority-secretary.md)) |
| | **`group_member_service`** · **`record_assignee_service`** · **`group_admin_service`** | 3 cửa GHI tư cách RBAC v7: nhóm thường trực (`user_group_roles`) · theo hồ sơ (`record_assignees`, có `context`) · điều phối cụm `/admin/groups` + `revoke_all_user_tokens` khi gỡ ([rbac.md §6](./rbac.md)); dòng thành viên của panel chi tiết dựng/lọc/sắp ở `_group_member_rows`, cây nhóm (`list_tree`, cờ ⚠, hằng loại cây/neo) ở `_group_tree` (MA-68) |
| | `_groups` · `_roster` · `_sod` · `_oversight` | Cửa tạo nhóm + satellite (dùng chung seeder) · khung SELECT roster · SoD theo ghế ở cửa xếp người · nhà của vai trò tuỳ chỉnh (nhóm `OVERSIGHT`) |
| | `_seat_lookup` · `config_health_service` | Tra người giữ vai trò qua 2 bảng tư cách v7 · Health hub soi cấu hình RBAC hỏng chỗ nào ([spec](./features/admin-ia.md), [rbac.md](./rbac.md)) |
| | `_department_blockers` | Luật «Bộ phận xoá được»: MỘT câu đếm mọi thứ còn bám vào Bộ phận, dùng chung nút «Xoá đơn vị» (`admin_department_service`) và `retire.py` của seeder ([spec](./features/admin-ia.md)) |
| | `_assignable_departments` | Luật «Bộ phận nhận việc»: nền `selectable_clause()` của cửa đọc (picker, cây) + tập loại của 4 cửa ghi — nêu ý tưởng · chủ trì Ý tưởng · phối hợp · chủ trì Nhiệm vụ (KT-28) + luật `member` của form Thành viên (KT-33); `assign_rules_for` dựng cờ `assignable_for` cho picker FE (KT-30) ([spec](./features/single-tenant-scopes.md)) |
| | `sla_settings_service` · `sla_recipients_service` · `_sla_recipient_labels` · `_task_sla_recipients` · `job_status_service` | Đọc/ghi `sla_thresholds` (badge + trang admin) · người nhận nhắc SLA Nhiệm vụ theo bước · ghép `jobs/registry.py` + `job_runs` cho `GET /admin/jobs` ([spec](./features/sla-settings.md)) |
| | `notification_service` · `notification_bus` · `notification_read` · `notification_catalog` | Fan-out in-app + SSE bus · đọc (cursor/đếm/đánh dấu đã đọc) · bảng type → nhóm + câu chữ ([spec](./features/notifications.md)) |
| | `_publish_on_commit` | Phát SSE CHỈ khi transaction gốc commit — nhả SAVEPOINT không tính, rollback thì bỏ; cả thông báo lẫn `comment.new` đi qua đây |
| | `_remove_on_commit` | Gỡ object MinIO của tệp vừa xoá CHỈ sau khi transaction gốc commit (đi trên `_publish_on_commit`); rollback thì tệp còn nguyên (MA-77) |
| | `email_outbox_service` · `password_reset_service` | Outbox email · reset mật khẩu (`_issue_reset_link` dùng chung 2 cửa: người tự quên trả 204 đồng nhất, admin bấm hộ nói thẳng lý do) |
| | `auth_session_service` · `sso_service` · `user_bulk_service` | Dựng payload phiên cho login/impersonate · SSO Microsoft Entra ID ([spec](./features/microsoft-sso.md)) · thao tác hàng loạt màn Thành viên (một transaction) |
| | `user_session_service` | Phiên đăng nhập còn sống của một người — đọc/thu hồi theo `jti`, suy `device_label` từ User-Agent; đọc `Request` (IP, UA) là việc của `api/session_meta.py` vì services không import `fastapi` ([spec §3f](./features/admin-ia.md)) |
| | `attachment_service` · `_attachment_pipeline` · `_cover_pipeline` · `comment_engine` · `comment_service` | Đính kèm (signed URL) · thảo luận tombstone (`comment_engine` = generic base `CommentEngine[TComment, TParent]`, hai bản proposal/task chỉ còn seam + wrapper) |
| | `dashboard_service` · `dashboard_funnel_service` · `task_dashboard_service` · `action_center_service` · `knowledge_library_service` · `wall_of_fame_service` | Surface đọc tổng hợp (funnel/giá trị Ý tưởng ở `dashboard_funnel_service`; số liệu view Nhiệm vụ ở `task_dashboard_service.get_analytics`/`get_activity` → `GET /dashboard/task-analytics`·`/task-activity` — [spec](./features/task-dashboard.md)) |
| | `_recognition` · `_reward_payout` | «Lần vào mức công nhận» trên `proposal_status_history` — MỘT phép kiểm cho thẻ dashboard, funnel và Vinh danh (MA-28) · «Chi thưởng» = khen thưởng cấp Cơ sở ĐÃ DUYỆT + giải cấp TCT, tính theo năm QUYẾT ĐỊNH — MỘT công thức cho mọi dashboard (MA-32) |
| | `system_issue_service` | Kênh phản ánh vướng mắc — gửi/xử lý + ảnh đính kèm; đọc theo row-scope (`reporter_id` khi không có `system_issues.process`), fan-out theo PERMISSION (không theo role-code) ([spec](./features/report-problem.md)) |
| | `_workflow_coordinators` | Điều phối dùng chung giữa workflow services |
| | `_status_history` | Chốt ghi lịch sử chuyển bước của CẢ hai luồng: dựng dòng `proposal_status_history`/`task_status_history` kèm log `workflow.transition` lên ELK (MA-31; `tests/test_workflow_logging.py` khoá) |
| | `_list_sort` | Sort theo cột ở server cho danh sách phân trang: `SortKey` + `apply_sort` (ô trống luôn cuối, tiêu chí phụ `id` cùng chiều) · `enum_rank` xếp «Trạng thái» theo thứ tự luồng |
| | `_search_norm` | Vế phải `norm_like(term)` = `%unaccent(lower(term))%` cho ô tìm danh sách Ý tưởng/Nhiệm vụ trên cột `search_text_norm` (index GIN trigram): chuẩn hoá THAM SỐ chứ không chuẩn hoá cột nên index vẫn dùng được |
| | `_draft_gate` · `record_access` · `_proxy_scoring` · `_report_anchor` · `_secondary_domains` · `_co_authors` · `_advisory_lock` · `_sequence_codes` · `_guest_gate` | Luật ai thấy nháp · `access_level` full/overview của trang chi tiết · luật «cặp chấm hộ hợp lệ» (Thư ký riêng ↔ lãnh đạo Ban TGĐ) dùng chung cho cửa nộp phiếu, cửa đọc, hàng chờ và thông báo · mốc báo cáo theo kỳ = lúc NỘP · ghi Lĩnh vực phụ · ghi Đồng tác giả · khoá advisory theo hồ sơ · khung cấp sequence mã SKCT/NV · cổng «Guest chỉ làm đồng tác giả / đội triển khai Ý tưởng» (`assert_no_guests` ở cửa xếp người, `non_guest_clause` ở danh sách ứng viên) |

### Models (nhóm bảng)

- **Identity/Org**: `user`, `department`, `domain`, `scope`.
- **RBAC v7** (3 trụ cột — [rbac.md](./rbac.md)): `permission` (+ `rbac_cache_version`) ·
  `system_role` (+ `system_role_permissions`, `user_system_roles`) ·
  `group` (satellite **PK = FK** với `departments`/`councils`) + `group_role` (+ `group_types`,
  `group_role_permissions`, `group_role_conflicts`) + `user_group_role` ·
  `record_assignee` (tư cách theo hồ sơ, cột `context` = `COUNCIL`/`DOSSIER`/`PLAN`).
- **Ý tưởng**: `proposal`, `proposal_status_history`, `proposal_comment`, `feasibility_evaluation`,
  `cs/tct_evaluation_round` + `_scorecard`, `implementation`, `implementation_plan` (+ children),
  `attachment`, `skct_sequence`.
- **Nhiệm vụ KHCN**: `task`, `task_status_history`, `task_classification`, `task_approval`,
  `task_assignment_approval`, `task_council` + `task_council_member`, `task_dossier` + `task_dossier_risk`,
  `task_appraisal`, `task_implementation` + `task_implementation_plan` + `task_plan_adjustment`,
  `task_post_audit`, `task_award_round` + `task_award_scorecard` + `task_award_proposal`,
  `task_attachment`, `task_comment`, `task_sequence`.
- **Hội đồng/kỳ họp**: `council_assignment`, `council_meeting` (+ attendance/minutes).
- **Platform**: `notification`, `email_outbox`, `refresh_token`, `password_reset_token`, `audit_log`,
  `system_issue` + `system_issue_attachment`.

---

## 3. Frontend (`frontend/src/`)

| Thư mục | Vai trò |
|---|---|
| `app/` | Shell: `AppShell` · `Sidebar` · `Header` · `MobileNav`/`MobileMoreSheet` · `providers` (Query/ErrorBoundary) · `router.tsx` (React Router 8 + `authLoader`) |
| `app/routes/` | Route theo trang: `home` · `dashboard/` (block-based + `blocks/` action center, exec KPI; switch Ý tưởng ⇄ Nhiệm vụ qua `?view=tasks` → `taskDashboard.tsx`) · `intake/` (wizard nộp ý tưởng) · `proposals/` · `implementations/` · `tasks/` · `meetings/` · `knowledge-library/` · `wall-of-fame/` · `notifications/` · `issues/` (kênh phản ánh — gửi + tra cứu chung một màn, row-scope theo quyền) · `admin/` (IA v2: 4 tab mảng — `users` · `permissions` · `groups` (sơ đồ tổ chức + hội đồng, cửa duy nhất xếp người) · `settings` — + `audit`; `departments`/`councils`/`seats`/`focal-point` là **redirect**) · `login`/`forgot-password`/`reset-password` |
| `features/` | 20 feature modules (api/hooks/components/lib + barrel `index.ts`): `action-center` · `admin` · `auth` · `comments` · `config` · `councils` · `dashboard` · `departments` · `impersonation` · `implementations` · `knowledge-library` · `meetings` · `notifications` · `plan-core` · `proposals` · `scopes` · `settings` · `system-issues` · `tasks` · `wall-of-fame` |
| `components/` | `ui/` (primitives + `Icons.tsx` — inline SVG duy nhất, `dialog/`, `ImageUploader.tsx` — khối dùng chung Ý tưởng↔Nhiệm vụ) · `pickers/` · ErrorBoundary/NotFound/RouteError |
| `stores/` | Zustand client-state ONLY: `authStore` (token in-memory + impersonation) · `uiStore` · `toastStore` |
| `lib/` | `api/` (HTTP client trả `ApiResponse<T>`) · `queryClient.ts` (meta.toastOnError) · `constants/` (`role-view.ts` persona) · `utils` (`cn()`) · `env` · `error-reporting` (lỗi JS → BE → ELK) · `motion/` (Motion: `MotionProvider` + preset hiệu ứng; WAAPI tự viết: bóng mờ lúc đóng `exitGhost`, vạch tab `useTabSlide`, [ADR-0024](./adr/0024-hieu-ung-chuyen-dong-motion.md)) |
| `styles/` | `globals.css` — Tailwind 4 `@theme` tokens (source of truth design) |
| `types/` | `api.gen.ts` — sinh từ OpenAPI (`pnpm gen:api`), KHÔNG sửa tay |
| `test/` | Vitest setup + MSW handlers |

Quy tắc import: page/route → `@/features/<x>` (barrel) → feature api module → `lib/api`. Store không fetch.

---

## 4. Điểm vào quan trọng

| Cần gì | Mở file |
|---|---|
| Wire app BE (middleware, scheduler, routers) | `backend/app/main.py` |
| Đăng ký route API | `backend/app/api/v1/router.py` |
| Enum trạng thái Proposal | `backend/app/schemas/proposal.py` (`PROPOSAL_STATUSES`) |
| Từ vựng RBAC (17 loại nhóm × 9 mã vai trò, 20 resource / 80 ô, 3 lớp hành động) | `backend/app/core/authz/vocabulary.py` |
| Quyền nền + ma trận seed + `CUSTOM_ASSIGNABLE` + SoD | `backend/app/core/authz/grants.py` |
| Một điểm quyết định quyền-action (+ neo + `context`) | `backend/app/core/authz/decision.py` |
| Ai đang giữ vai trò nào (2 bảng tư cách) | `backend/app/core/authz/resolver.py` |
| Bảng cửa workflow → mã ô (mọi ô WORKFLOW, khoá 2 chiều ở `test_workflow_gate_v7.py`) | `backend/app/services/workflow_gate.py` |
| Một nguồn row-scope | `backend/app/core/read_scope.py` |
| Schema DB (DDL baseline) | `backend/alembic/versions/001_initial_schema.py` |
| Seed demo (mật khẩu `password123`) | `backend/scripts/seed.py` + `seeders/` |
| Route map FE | `frontend/src/app/router.tsx` |
| Design tokens | `frontend/src/styles/globals.css` |
| Icon set | `frontend/src/components/ui/Icons.tsx` |
| Gate quyền FE | `frontend/src/features/auth/lib/permissions.ts` (`can()`) |
| Lệnh vòng đời | `Makefile` (root) |

---

## 5. Tests

- **BE**: `backend/tests/` — pytest `asyncio_mode=strict`, per-worker DB clone (`uv run pytest -n auto`, vài phút),
  fixtures ở `conftest.py` (+ `client_real_txn` cho HTTP test), helpers `_meeting_helpers`/`_nv*_helpers`.
- **FE**: co-located `*.test.tsx` cạnh component + `src/test/` setup (Vitest + MSW). Coverage = ratchet.
- **E2E**: `tests/e2e/` Playwright — luồng xuyên vai; tag `@critical` là CI gate.

_Last updated: 2026-07-20 — tạo mới._
