# Cấu hình định mức SLA, người nhận nhắc & theo dõi job nền

_Trạng thái: đang bảo trì · từ 2026-09-05 · Spec gốc `docs/superpowers/specs/2026-09-05-sla-settings-design.md` đã gỡ 2026-09-30 (TL-08), bản ở git history (commit `b1715b99`)_

## 1. Bài toán

5 số SLA của luồng Ý tưởng nằm ở hằng lặp hai nơi BE/FE, sửa tay dễ lệch. 12 số "định mức" của Nhiệm vụ KHCN chỉ FE tự khai — BE không biết, chip «Định mức X ngày» là lời hứa không ai theo dõi, và không job nào nhắc khi Nhiệm vụ đứng quá hạn ở một bước. 9 job APScheduler chạy nhưng không màn hình nào cho biết job có chạy hay không, phải đọc log. Tab «Cấu hình» mới gom ba việc: bảng định mức sửa được, job nhắc SLA Nhiệm vụ, bảng job nền chỉ đọc.

## 2. Dữ liệu

### 2.1 `sla_thresholds`

| Cột | Kiểu | Ràng buộc |
|---|---|---|
| `flow` | `VARCHAR(10)` | PK · CHECK IN (`PROPOSAL`,`TASK`) |
| `status` | `VARCHAR(40)` | PK |
| `days` | `SMALLINT` | CHECK BETWEEN 1 AND 365 |
| `updated_by` | `INTEGER` NULL | FK `users.id` ON DELETE SET NULL |
| `created_at`/`updated_at` | `TIMESTAMPTZ` | `TimestampMixin` |

**Không soft-delete**: bảng cấu hình, xoá hàng = bước không còn định mức (hàng vắng mặt là trạng thái hợp lệ, không phải dữ liệu mất cần khôi phục) — ngoại lệ có chủ đích của luật "mọi query lọc `deleted_at`".

### 2.2 Whitelist `SLA_ELIGIBLE_STEPS`

`app/core/constants.py` khai cứng 6 bước Ý tưởng (`SUBMITTED`, `FEASIBILITY_REVIEWING`, `REPORT_LEAD_REVIEWING`, `REPORT_SECRETARY_REVIEWING`, `CS_EVALUATING`, `TCT_EVALUATING`) + 12 bước Nhiệm vụ (`SUBMITTED`, `PENDING_APPROVAL`, `DOSSIER_VALIDATING`, `COUNCIL_ESTABLISHING`, `APPRAISING`, `PENDING_ASSIGNMENT`, `CONTRACT_SIGNING`, `IMPLEMENTATION_CONSENSUS`, `ACCEPTANCE`, `REWARD_PROPOSAL`, `AWARD_REVIEWING`, `AWARD_GRANTING`). Thêm bước là **quyết định code**, không phải nhập liệu: mỗi bước phải có người nhận nhắc khai kèm (§3.4); status ngoài whitelist → 422 `SLA_STEP_NOT_ELIGIBLE`.

### 2.3 Seed `seed_sla_thresholds`

`scripts/seeders/reference.py` — 18 hàng mặc định (6+12, giá trị = `DEFAULT_SLA_DAYS`, đúng số cũ đang chạy; bước `REPORT_LEAD_REVIEWING` 3 ngày thêm 2026-11-13, migration `009` đắp cho env đã có dữ liệu), `INSERT … ON CONFLICT DO NOTHING`: chạy lại trên DB đã có hàng thì KHÔNG ghi đè số admin đã sửa. `make reset-db` thì khác — xoá sạch schema rồi migrate + seed lại, nên mọi tuỳ chỉnh của admin **mất theo**, về lại 18 giá trị mặc định.

### 2.4 `tasks.status_changed_at` — đồng hồ SLA Nhiệm vụ

Reset **không** nằm ở `TaskWorkflowBase._history` — 12 service tự construct `TaskStatusHistory(...)` trực tiếp (task_award, task_acceptance, task_closure, task_close, task_post_audit, task_report_consensus, task_council, task_service ×2, task_implementation_plan, task_import, task_workflow/base; `task_award_service` còn không kế thừa `TaskWorkflowBase`) nên `_history` không phải chốt điểm duy nhất. Chốt thật là một **ORM attribute listener** ở cuối `backend/app/models/task.py`: `@sa_event.listens_for(Task.status, "set", active_history=True)` gọi `_reset_status_changed_at`, set `status_changed_at = datetime.now(UTC)` khi trạng thái THẬT SỰ đổi (bỏ qua lúc khởi tạo object và annotation `from == to`) — móc thẳng vào phép gán `task.status = …` mà cả 12 nơi đều làm, không có `UPDATE tasks SET status` thô nào trong `app/`. Import lịch sử (`task_import_service.py`) gán qua constructor kwarg `status_changed_at=_vn_noon(v.result_date)`, để hồ sơ cũ không bị tính "đứng nhiều năm" kể từ lúc import.

### 2.5 `job_runs` — một hàng mỗi job

Cột: `job_id` PK · `last_started_at` · `last_finished_at` (NULL khi đang chạy) · `last_status` (CHECK `RUNNING`/`OK`/`ERROR`) · `last_result` (≤200 ký tự) · `last_error` (≤1000 ký tự; job đi hết lượt mà có mục hỏng ghi `ERROR` + «3/40 mục lỗi: \<mã>», `last_result` giữ số mục đã xong) · `consecutive_errors`. Không FK, không soft-delete, upsert theo `job_id` nên số hàng không bao giờ vượt số job. `interrupted` (ở API, không phải cột) = `last_status == RUNNING` và đứng quá 1 giờ — nghĩa là backend restart giữa lúc job chạy, hàng không bao giờ được chốt lại.

### 2.6 `sla_recipients` — người nhận nhắc SLA đã tuỳ chỉnh (2026-09-07)

| Cột | Kiểu | Ghi chú |
|---|---|---|
| `flow` | VARCHAR(10) PK | `PROPOSAL` / `TASK` (CHECK) |
| `status` | VARCHAR(40) PK | Mã bước — hợp lệ ⟺ thuộc `SLA_ELIGIBLE_STEPS[flow]` (service kiểm, DB không CHECK) |
| `seats` | JSONB NOT NULL | Mảng `{"group_type", "role"}` (CHECK `jsonb_typeof = 'array'`); cặp hợp lệ ⟺ ∈ `SLA_PICKABLE_SEATS[flow]` |
| `updated_by` | FK users SET NULL | |
| `created_at` / `updated_at` | | `TimestampMixin` |

**Hàng có mặt = bước đã tuỳ chỉnh** (job dùng đúng `seats`, kể cả rỗng); vắng = mặc định trong code. Gửi đúng bộ mặc định thì service XOÁ hàng (không coi là tuỳ chỉnh). Không seed, không soft-delete, bảng nằm ở baseline `001`. Danh mục ghế được chọn (`services/_sla_recipient_labels.py::SLA_PICKABLE_SEATS`) lọc 31 cặp của từ vựng theo neo mà luồng giải được lúc gửi: Ý tưởng = DEPT + SCOPE + NONE, Nhiệm vụ = DEPT + RECORD + NONE; Thư ký riêng NCTQ (`AUTHORITY`) không nhận nhắc ở cả hai, HĐQT/BKS (neo `none` nhưng không giữ bước nào) cũng không. **Ghế Bộ phận là MỘT chip cho mỗi mã vai trò** (`canonical_seat` gộp về `FUNCTIONAL_DEPT`, nhãn danh từ chung «Trưởng Bộ phận»), nên mỗi luồng còn **18 ghế**: cửa neo (`dept_seat_holder_ids` → `seat_holder_ids(…, body_type=None)`) chỉ so bộ phận đang xét với MÃ vai trò, không so loại nhóm — «Trưởng Ban» / «Trưởng Phòng» / «Trưởng Đơn vị» là cùng một ghế, chào ba chip là hứa một thứ không có thật (bỏ chip này mà chip kia còn thì mã `HEAD` vẫn đóng góp người nhận). Hàng cũ còn giữ cặp `TEAM/HEAD` vẫn đọc được: `parse_seats`/`_normalize` chuẩn hoá trước khi kiểm/so/ghi. **Ghế Bộ phận ở bước không neo được Bộ phận bị từ chối** (422 `SLA_SEAT_INVALID`, «không có Bộ phận để neo ở bước này»): bước Ý tưởng vắng mặt ở `STEP_COORDINATORS` — hiện là `SUBMITTED` — không có `scoped_department_id` nên nhánh ghế Bộ phận bị bỏ, thay cả danh sách bằng ghế Bộ phận là bước ấy im lặng không nhắc ai (danh sách KHÔNG rỗng nên `SLA_RECIPIENTS_EMPTY` không bắt được). Luồng Nhiệm vụ neo theo `task.lead_department_id` là dữ liệu lúc chạy → không kiểm tĩnh được, chỉ cảnh báo bằng lời ở `recipients_note` + log `sla.recipients_empty` của job. **Hai dòng log, hai ca khác nhau:** `sla.recipients_empty` (mỗi HỒ SƠ) là danh sách ghế còn phần tử nhưng neo xong không còn ai; `sla.empty_seats` (MỘT dòng mỗi luồng+bước mỗi lượt job) là bước đã tuỳ chỉnh về danh sách RỖNG — cả bước không nhắc ai, không hồ sơ nào tới được dòng thứ nhất. Rỗng đi được hai đường: admin bỏ hết chip ở bước có `fixed_recipients`, hoặc mọi ghế đã lưu rơi khỏi từ vựng và `parse_seats` bỏ hết. Hai luật CẤU TRÚC khoá trong code, không phụ thuộc cấu hình: nhịp đồng thuận của `IMPLEMENTATION_CONSENSUS` nhắc đúng người còn phiếu chờ (chip khoá «Thành viên đội triển khai còn phiếu chờ», `fixed_recipients`); Nhiệm vụ nhóm C không lập Hội đồng nên mọi ghế `COUNCIL_TASK` đổ về BPĐM. Spec gốc `docs/superpowers/specs/2026-09-07-sla-recipients-design.md` đã gỡ 2026-09-30, bản ở git history (commit `b1715b99`).

## 3. Backend

### 3.1 `sla_settings_service`

Cửa đọc/ghi DUY NHẤT của bảng, 3 hàm: `get_thresholds(db)` (đủ whitelist 2 luồng, dùng cho cả badge lẫn trang admin), `get_flow_map(db, flow)` (dict `status → days`, cho job + KPI quá hạn), `update_thresholds(db, flow, values, actor)` (upsert `int`/xoá `None` từng bước, hàng không đổi giá trị không đụng). Lỗi 422 `SLA_FLOW_INVALID` (flow lạ) / `SLA_STEP_NOT_ELIGIBLE` (status ngoài whitelist). Audit `settings.sla_update`, `details.changes` hình `{status: {from, to}}`, chỉ ghi khi có ít nhất một thay đổi thật.

`sla_recipients_service` (cửa đọc/ghi DUY NHẤT của `sla_recipients`): `get_seat_map(db, flow)` (dict `status → tuple ghế`, CHỈ bước đã tuỳ chỉnh — bỏ cặp lạ, log mức `debug` — đường ĐỌC chạy ở mọi `GET /settings/sla`, kêu mức `warning` là kêu theo nhịp request), `effective_seats(flow, status, overrides)` (override nếu có, không thì `default_sla_seats`), `update_recipients(db, flow, values, actor)` (`list` đặt / `None` về mặc định; bỏ trùng; bằng mặc định → xoá hàng; kiểm HẾT rồi mới ghi; audit `settings.sla_recipients_update` một dòng, `details.changes` hình `{status: {from: [«GT/ROLE»…] \| None, to: …}}`, presenter dịch «Mặc định» / nhãn đủ tên hội đồng). 422: `SLA_FLOW_INVALID` · `SLA_STEP_NOT_ELIGIBLE` · `SLA_SEAT_INVALID` (`details {status, seats}`) · `SLA_RECIPIENTS_EMPTY` (`details {statuses}` — chỉ bước không có người nhận cố định). Module này KHÔNG import `sla_settings_service` (chiều ngược lại đã có) — router ghép hai service để trả bản mới sau khi ghi.

### 3.2 API

| Method | Path | Quyền |
|---|---|---|
| GET | `/api/v1/settings/sla` | Bất kỳ tài khoản active (`get_current_active_user`) |
| PUT | `/api/v1/admin/settings/sla/{flow}` | `settings:manage` |
| PUT | `/api/v1/admin/settings/sla/{flow}/recipients` | `settings:manage` — body `{values: {status: [{group_type, role}] \| null}}`, trả `SlaThresholdsRead` cả hai luồng |
| GET | `/api/v1/admin/settings/sla/seat-options` | `settings:manage` — `{proposal: [SlaSeatRef], task: [SlaSeatRef]}` (18/18, thuần từ vựng) |
| GET | `/api/v1/admin/jobs` | `settings:manage` |

Router đọc (`api/v1/settings.py`) tách khỏi các endpoint quản trị ở `api/v1/admin.py` (2 PUT ghi + seat-options + jobs) vì badge SLA và chip «Định mức» hiện cho mọi người dùng — không thể đòi quyền quản trị chỉ để đọc.

**Payload «ai nhận» (2026-09-06, đổi hình 2026-09-07):** mỗi `SlaThresholdRow` mang `seats` (ghế HIỆU LỰC — hàng `sla_recipients` nếu có, không thì mặc định trong code), `default_seats` (để FE «Khôi phục mặc định» vẽ được ngay), `is_customized`, `fixed_recipients` (nhãn người nhận CẤU TRÚC, khoá) và `recipients_note` (biến thể theo hồ sơ: nhóm C, nhịp Trưởng duyệt, neo Bộ phận — tính theo ghế hiệu lực). Mỗi ghế là `SlaSeatRef{group_type, role, label, group_label}`; `label` dùng `group_role_label_qualified` (từ vựng) gọi đủ tên hội đồng («Thư ký Hội đồng SKCT» thay vì «Thư ký Hội đồng») vì ba loại hội đồng chung danh từ mà chip đứng một mình. `SlaThresholdsRead` có `email_mode` (`off`/`log`/`send`) để FE vẽ dòng kênh. Mặc định trong code đọc từ **chính nguồn job dùng để gửi**: Ý tưởng `NotificationService.seat_recipients_for`, Nhiệm vụ `TASK_SLA_RECIPIENT_SPECS` (§3.4). Đây là DANH MỤC — ai nhận thật vẫn do neo theo hồ sơ quyết lúc gửi (§3.4).

### 3.3 Ô quyền `settings:manage`

Resource mới `settings` (`RESOURCES["settings"] = ["manage"]`), kind SYSTEM, lớp `utility`, `is_delegable=True`, vào `CUSTOM_ASSIGNABLE` — admin giao được cho vai trò tuỳ chỉnh mà không cần full admin. Catalog sau khi thêm: **78 ô / 20 resource** (BUSINESS 68 · SYSTEM 10), `utility` 23, `is_delegable` 6, `CUSTOM_ASSIGNABLE` 29 ô / 15 resource. Chip Nhật ký (`/admin/audit`) thêm mã `settings` (nhãn «CẤU HÌNH»).

### 3.4 Job `task_sla_reminders` — 07:40 giờ VN

`app/jobs/task_sla_reminders.py`, gương `sla_reminders.py` (Ý tưởng, 07:30). Ngưỡng đọc `sla_settings_service.get_flow_map(db, "TASK")`; map rỗng → log rồi return 0, không lỗi. Watermark dedup = đã tồn tại `Notification` loại `TASK_SLA_REMINDER` của task với `created_at >= status_changed_at` — restart chạy 2 lần/ngày vẫn đúng 1 nhắc/task/lượt trạng thái.

Người nhận (`app/services/_task_sla_recipients.py::resolve_task_sla_recipient_ids`) đọc lại đúng các nhóm `task_pending.py` đã định. Bản TRÌNH BÀY của cùng bảng này là `TASK_SLA_RECIPIENT_SPECS` (dataclass `TaskSlaRecipientSpec{seats, extra_labels, note}`) khai ngay cạnh resolver và dựng từ chính các frozenset status — đổi nhánh là đổi nhãn cùng chỗ; `tests/test_sla_recipient_labels.py` khoá hai chiều `set(TASK_SLA_RECIPIENT_SPECS) == set(SLA_ELIGIBLE_STEPS["TASK"])`.

| Bước | Người nhận | Cách lấy |
|---|---|---|
| `SUBMITTED`, `DOSSIER_VALIDATING`, `COUNCIL_ESTABLISHING`, `CONTRACT_SIGNING`, `REWARD_PROPOSAL`, `AWARD_GRANTING` | Roster BPĐM | `body_member_ids(db, GroupType.FOCAL_POINT)` |
| `PENDING_APPROVAL`, `PENDING_ASSIGNMENT` | TGĐ + PTGĐ | `body_member_ids(db, GroupType.EXEC_BOARD, (GroupRoleCode.TGD, GroupRoleCode.PTGD))` |
| `APPRAISING`, `AWARD_REVIEWING` | Loại A/B: roster HĐ Nhiệm vụ (`APPROVED`). Loại C: roster BPĐM | `_task_classification.current_classification` rồi rẽ nhánh |
| `ACCEPTANCE` | Loại A/B: Thư ký HĐ Nhiệm vụ. Loại C: roster BPĐM | A/B: `roster_user_ids(..., roles=COUNCIL_SECRETARY_CODES)` |
| `IMPLEMENTATION_CONSENSUS` | Nhịp đồng thuận: người còn phiếu `PENDING`. Nhịp Trưởng duyệt (báo cáo `head_approval_status == PENDING`): Trưởng/Thư ký BPCT (Phó không — vai trò 0-ô) | `TaskImplementationReportApproval.decision == PENDING` của bản `is_current`; nhịp Trưởng: `task_service.lead_dept_actor_ids` (cùng người nhận `TASK_REPORT_HEAD_PENDING`) |

Thư ký riêng NCTQ (`AUTHORITY_AIDE/SECRETARY`) **không** nhận — ý kiến tham mưu không chặn luồng. Người nhận rỗng → bỏ qua task, **không** tạo watermark (hôm sau job thử lại).

**Từ 2026-09-07 resolver nhận `seats`:** `resolve_task_sla_recipient_ids(db, task, status, seats=None)` — `None` = mặc định trong code, job truyền ghế hiệu lực từ `sla_recipients_service.effective_seats`. Neo theo Nhiệm vụ ở `resolve_task_seat_ids`: ghế Bộ phận → đúng `lead_department_id` (không leo cây, gương `lead_dept_actor_ids`); `COUNCIL_TASK` → roster hội đồng APPROVED theo vai trò, nhóm C → BPĐM; `COUNCIL_KHCN` không neo; BPĐM/Ban TGĐ/Khen thưởng/Giám sát không neo; luôn lọc còn hoạt động. Ý tưởng đi đường cũ `NotificationService.resolve_status_recipient_ids(…, seats=…)` (neo Bộ phận điều phối leo cây, HĐ SKCT theo `scope_id`). Cả hai job đọc `get_seat_map` MỘT lần mỗi lượt (dict tuple thuần, không bị `rollback()` của hồ sơ lỗi expire). `notify_proposal_change`/`notify_task_event` (thông báo chuyển bước) KHÔNG đọc cấu hình này — cố ý (spec §1.1).

### 3.5 Loại thông báo `TASK_SLA_REMINDER`

`_TYPE_TO_CATEGORY["TASK_SLA_REMINDER"] = "review"` ở `services/notification_catalog.py` (message dựng trong job vì cần số ngày, không qua `_TASK_NOTIF_MESSAGES`). Có trong `EMAIL_NOTIF_TYPES` (`services/email_outbox_service.py`) — loại thông báo Nhiệm vụ **đầu tiên** được gửi mail, ngang hàng `PROPOSAL_SLA_REMINDER`.

### 3.6 Theo dõi job nền

`jobs/_tracking.tracked(job_id, fn)` bọc mọi entry `run_*_with_new_session`: upsert `job_runs` → `RUNNING` → chạy → upsert `OK`/`ERROR`. Lỗi được log + ghi lại, **không** re-raise (APScheduler không có ai bắt); việc ghi `job_runs` tự bọc try/except riêng nên theo dõi hỏng không làm job hỏng. `jobs/registry.py::JOB_REGISTRY` khai 11 job (nhãn/lịch hiển thị — giờ chạy thật vẫn ở `configure_scheduler` của từng file, đổi giờ phải đổi cả hai); danh sách + lịch đầy đủ ở [system-architecture.md §8](../system-architecture.md). `main.py` lưu scheduler ở `app.state.scheduler` (`None` khi `DISABLE_SCHEDULER=1`); `services/job_status_service.py::build_jobs_status` ghép registry + `job_runs` + `scheduler.get_job(id).next_run_time` thành `GET /api/v1/admin/jobs`.

## 4. Frontend

`features/settings/` dùng chung cho mọi consumer: `api/slaApi.ts` (`GET /settings/sla`), `hooks/useSlaThresholds.ts` (TanStack Query, key `['settings','sla']`, `staleTime` 5 phút, trả thêm `proposalDays`/`taskDays`), `lib/sla.ts` (`toDaysMap`, `slaWaitInfo`). Consumer: `SlaWaitBadge.tsx` (badge "Chờ N ngày" ở Ý tưởng) và `TaskActionPageShell.tsx` (chip «Định mức N ngày») — cả hai đọc map từ hook, đang tải hoặc bước không có định mức thì không vẽ gì (không đoán số). File gương cũ `proposalSla.ts`/`taskSla.ts` đã xoá.

Trang `/admin/settings` (`app/routes/admin/settings.tsx`, `settingsParts.tsx` — ô Người nhận, picker và bảng Job nền tách ra theo ratchet MA-05 500 dòng — và `settings.lib.ts`), tab thứ 4 «Cấu hình» ở `adminTabs.ts` (`canView: p => can(p, 'settings:manage')`). Hai khối: **Định mức SLA** (2 bảng RHF+zod, số 1..365 hoặc để trống — ô là `text` + `inputMode=numeric`, ký tự không phải số bị LỌC ngay khi gõ/dán bằng `setValue` trong `onChange` của `register`, feedback 2026-09-07; vẫn không dùng `number` vì Safari/Firefox trả value rỗng khi gõ chữ) và **Job nền** (bảng chỉ đọc, badge OK/Lỗi/Đang chạy/Gián đoạn). Bảng định mức có 3 cột Bước · Định mức (ngày) · **Người nhận** — cột «Cập nhật» bỏ 2026-09-07 theo feedback: lịch sử thay đổi (ai, lúc nào, từ gì sang gì) đọc ở tab Nhật ký mảng «Cấu hình» (`settings.sla_update` + `settings.sla_recipients_update`), trang có link sang `/admin/audit?chip=settings` (lọc sẵn mảng); BE vẫn trả `updated_at`/`updated_by_name` trong `SlaThresholdRow` (FE không dùng). Cột Người nhận SỬA ĐƯỢC (2026-09-07): chip ghế có ✕ («Bỏ \{nhãn}» — hỏi `dialog.confirm` nút «Bỏ người nhận» trước khi bỏ, vì bỏ nhầm là một vai trò rơi khỏi nhắc dù chỉ có hiệu lực sau khi Lưu), nút «Thêm vai trò» (`DropdownShell` tìm được, gom theo `group_label`, ẩn ghế đã có, đọc `GET /admin/settings/sla/seat-options` qua `useSlaSeatOptions`), chip khoá 🔒 cho `fixed_recipients` (không bỏ được), dòng «Đã tuỳ chỉnh · Khôi phục mặc định» khi TẬP ghế đang khác `default_seats` (tính live); ghi chú `recipients_note` in nhỏ ngay dưới. Ghế nằm chung form RHF với số ngày (`seats.{flow}.{status}`) nên MỘT `isDirty` quyết nút Lưu; `settings.lib.ts` có `toRecipientValues`/`sameSeatSet`/`diffRecipients` (so TẬP, bằng mặc định → gửi `null`, bỏ hết ghế ở bước không có người nhận cố định → lỗi inline «Bước phải có ít nhất một người nhận», không gửi) và `seatLabelIndex` (chip chỉ giữ mã). Dưới tên mỗi bảng là **một dòng kênh** theo `email_mode`: `send` → «Nhắc qua thông báo trong ứng dụng và email.», `log`/`off` → cùng câu nhưng nêu rõ email chỉ ghi log / đang TẮT trên instance (tô `text-amber`). Hành vi đáng nhớ: bấm «Lưu thay đổi» gửi tối đa **hai PUT cho mỗi luồng có thay đổi** (định mức trước, người nhận sau — tối đa 4 request), mỗi PUT 422 theo luồng như nhau; ô để trống nghĩa là tắt định mức bước đó (BE xoá hàng); một luồng trả 422 thì giá trị đã gõ **giữ nguyên** và lỗi hiện ngay dưới bảng của luồng đó, form vẫn dirty (nút Lưu vẫn bật); form chỉ nạp lại giá trị server khi đang **sạch** (không dirty) — tránh nuốt mất chỗ đang gõ dở khi refetch nền sau khi luồng kia lưu thành công.

## 5. Vận hành

Sau merge: `make reset-db` (fold baseline `001`) trên mọi env đang có data, dựng lại `ptsc_test`, `pnpm gen:api`. Scheduler in-process đúng **1 worker** (Dockerfile không `--workers`) — `DISABLE_SCHEDULER=1` hiện banner "Scheduler đang tắt trên instance này" ở khối Job nền thay vì im lặng. Nhắc Nhiệm vụ chỉ tới in-app cho tới khi `EMAIL_MODE ≠ off`. Rollback: gỡ tab + 5 endpoint là đủ; để lại bảng `sla_thresholds`/`job_runs` vô hại vì map rỗng → job im lặng bỏ qua. Rollback người nhận tuỳ chỉnh: xoá hàng `sla_recipients` là job về mặc định ngay lượt kế; để lại bảng vô hại.

## 6. Thao tác thường gặp (how-to)

- **Đổi người nhận nhắc một bước**: `/admin/settings` → ở cột Người nhận bấm ✕ trên chip muốn bỏ hoặc «Thêm vai trò» → Lưu thay đổi. «Khôi phục mặc định» đưa về bộ ghế trong code (BE xoá hàng `sla_recipients`). Chỉ đổi job NHẮC SLA — thông báo chuyển bước không đổi.
- **Thêm ghế vào danh mục được chọn**: KHÔNG có bảng khai riêng — `SLA_PICKABLE_SEATS` lọc từ vựng theo neo (`_PICKABLE_ANCHORS`); ghế mới xuất hiện khi vào `VALID_GROUP_ROLES` với neo phù hợp. Đổi neo được chọn của một luồng thì sửa `_PICKABLE_ANCHORS` và cập nhật số 18 trong `test_sla_recipient_labels.py` + `test_settings_api.py`. Ghế Bộ phận thì thêm ở `VALID_GROUP_ROLES` của `FUNCTIONAL_DEPT` (ba loại Bộ phận gộp chung một chip — xem §2.6).
- **Đổi định mức một bước**: `/admin/settings` → sửa số ô tương ứng → Lưu thay đổi.
- **Tắt định mức một bước**: xoá trắng ô số → Lưu (BE xoá hàng, job/KPI coi như không áp).
- **Thêm bước mới vào whitelist**: khai ở CẢ BA chỗ — `SLA_ELIGIBLE_STEPS` (constants.py), `DEFAULT_SLA_DAYS` (giá trị seed), và người nhận (`NotificationService._SEAT_BASED_RECIPIENTS` cho Ý tưởng — nhãn cột «Người nhận» tự sinh từ đó; `_task_sla_recipients.py` cho Nhiệm vụ — phải thêm CẢ nhánh ở `resolve_task_sla_recipient_ids` LẪN một `TaskSlaRecipientSpec` ở `TASK_SLA_RECIPIENT_SPECS`, `test_sla_recipient_labels.py` đỏ nếu thiếu). Thiếu chỗ thứ ba là job chạy nhưng không nhắc ai.
- **Thêm job mới**: viết file job (entry `run_x_with_new_session` + `configure_scheduler`) → bọc `tracked("<id>", ...)` → thêm `JobInfo` vào `jobs/registry.py` → gọi trong `main.py::_configure_jobs`.
- **Đọc «Gián đoạn»**: badge đỏ ở bảng Job nền nghĩa là job đang `RUNNING` quá 1 giờ — gần như chắc chắn backend đã restart giữa lúc job chạy; job tự chạy lại ở lượt lịch kế tiếp.

## 7. Kiểm thử

Backend (mới):

- `test_seed_sla_thresholds.py` — 17 hàng mặc định, idempotent, không ghi đè số admin đã sửa.
- `test_sla_settings_service.py` — whitelist 422, upsert/xoá bằng `None`, audit diff, không đụng hàng không đổi.
- `test_task_status_changed_at.py` — listener reset khi đổi trạng thái thật, không reset khi gán lại cùng giá trị hay lúc khởi tạo; import gán theo `result_date`.
- `test_task_sla_reminders_job.py` — ngưỡng đọc DB, watermark dedup, 5 nhóm người nhận, rỗng thì không watermark.
- `test_job_tracking.py` — wrapper ghi OK/ERROR không re-raise; registry khớp scheduler; `GET /admin/jobs`.
- `test_sla_reminders_job.py` (sửa) — ngưỡng đọc DB thay hằng; watermark dedup theo từng stint.
- `test_sla_recipients_model.py` · `test_sla_recipients_service.py` — bảng + service (map override bỏ ghế lạ, upsert/xoá/bằng mặc định, 4 mã 422, kiểm hết rồi mới ghi, audit một dòng).
- `test_sla_recipient_labels.py` — 18/18 ghế được chọn (ghế Bộ phận gộp về cặp chuẩn), mọi ghế mặc định ⊆ tập được chọn, spec Nhiệm vụ khớp hai chiều whitelist, bước Ý tưởng nào cũng có ghế trong bảng gửi, nhãn hội đồng gọi đủ tên, nhãn/ghi chú từng bước tiêu biểu (kể cả câu cảnh báo ghế Bộ phận ở bước không neo được).
- `test_settings_api.py` — GET cho mọi người đăng nhập, PUT định mức cần `settings:manage`, 422 flow lạ; PUT recipients (403/200/422 × 4 mã + ghế Bộ phận ở bước không neo được, nhật ký «đổi người nhận nhắc SLA luồng Nhiệm vụ»); GET seat-options 18/18.
- `test_task_sla_reminders_job.py` · `test_sla_reminders_job.py` — resolver nhận `seats`, luật cấu trúc không phụ thuộc `seats`, job đọc `sla_recipients`.

Frontend:

- `features/settings/hooks/useSlaThresholds.test.tsx` — dựng hai map ngày từ hàng BE, bỏ hàng `days=null`; chưa có dữ liệu → hai map rỗng.
- `features/settings/lib/sla.test.ts` — `slaWaitInfo` quá/dưới/đúng biên ngưỡng; `toDaysMap` bỏ hàng `days=null`.
- `app/routes/admin/settings.lib.test.ts` — `toFormValues` số↔chuỗi rỗng; `diffFlow` chỉ trả bước đổi giá trị; `diffRecipients`/`sameSeatSet`/`seatLabelIndex`.
- `app/routes/admin/settings.test.tsx` — vẽ 2 bảng + bảng job; nút Lưu theo trạng thái dirty; PUT đúng luồng đổi; 422 giữ giá trị gõ + lỗi inline; banner khi scheduler tắt; cột Người nhận (bỏ chip, thêm vai trò, khôi phục mặc định → `null`, lỗi rỗng, chip khoá, 422 recipients, 2 PUT cùng luồng đúng thứ tự, đảo thứ tự chip → không PUT + toast «Không có thay đổi nào») và dòng kênh theo `email_mode` (`send` vs `off`).
- `features/proposals/components/SlaWaitBadge.test.tsx` — hiện khi quá ngưỡng đọc từ BE, ẩn khi dưới ngưỡng hoặc bước không có định mức.

Coverage FE là ratchet — không hạ.
