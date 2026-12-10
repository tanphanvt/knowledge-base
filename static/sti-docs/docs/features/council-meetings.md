# Kỳ họp Hội đồng (Council Meetings)

Tài liệu Reference cho **kỳ họp hội đồng** — công cụ ghi nhận việc mời họp, điểm danh, và lưu biên bản
cho một vòng đánh giá (CS hoặc TCT). Suy trực tiếp từ code; khi code đổi, cập nhật tài liệu này.

> **Nguồn chân lý:** [`backend/app/models/council_meeting.py`](../../backend/app/models/council_meeting.py) ·
> [`backend/app/services/meeting_service.py`](../../backend/app/services/meeting_service.py) ·
> [`backend/app/services/meeting_attachment_service.py`](../../backend/app/services/meeting_attachment_service.py) ·
> [`backend/app/api/v1/meetings.py`](../../backend/app/api/v1/meetings.py) ·
> [`backend/app/presenters/meeting_presenter.py`](../../backend/app/presenters/meeting_presenter.py).

---

## 1. Tổng quan & lưu ý quan trọng

Kỳ họp = **một cấp** (`CS` / `TCT`) + **một phạm vi** (`scope_id`), có thể đưa **nhiều hồ sơ** vào chương
trình nghị sự. Nó ghi lại: ai được mời, ai điểm danh, biên bản/tài liệu đính kèm, và **quorum điểm danh**
để hiển thị.

> ⚠️ **Kỳ họp hiện là BẢN GHI THEO DÕI (tracking record) độc lập — KHÔNG chặn việc kết luận đánh giá.**
>
> `conclude_cs()` / `conclude_tct()` ([proposal_workflow/evaluations.py](../../backend/app/services/proposal_workflow/evaluations.py))
> **không** tham chiếu `meeting_id`, không kiểm tra kỳ họp/điểm danh/biên bản. Điều kiện kết luận thực tế
> chỉ là **quorum phiếu chấm** (§4). Từng có module `meeting_gate.py` nhưng **đã bị gỡ** (chưa từng commit).
>
> Docstring model `council_meeting.py` còn tuyên bố "gate ở conclude_*" — đây là **mô tả sai/lệch code**.
> Nếu muốn kỳ họp trở thành cổng bắt buộc thì phải **wire lại gate vào `evaluations.py`** (quyết định
> nghiệp vụ, chưa làm). Tài liệu này mô tả **hành vi thực tế đang chạy**.

---

## 2. Data model (4 bảng)

Tất cả trong [`council_meeting.py`](../../backend/app/models/council_meeting.py); DDL ở
[`001_initial_schema.py`](../../backend/alembic/versions/001_initial_schema.py).

### `council_meetings` — `CouncilMeeting`
Soft-delete (`deleted_at`).

| Cột | Kiểu | Ghi chú |
|---|---|---|
| `level` | `String(10)` CHECK `IN ('CS','TCT')` | Cấp hội đồng |
| `scope_id` | FK→`scopes` (RESTRICT), nullable | CHECK: `CS ⇒ scope_id NOT NULL`; `TCT ⇒ scope_id NULL` (apex) |
| `title`, `location` | `String(255)` | `location` nullable |
| `scheduled_at` | `TIMESTAMPTZ` NOT NULL | Thời gian họp |
| `status` | `String(20)` default `DRAFT`, CHECK `IN ('DRAFT','INVITED','CLOSED')` | Vòng đời (§3) |
| `created_by_id` | FK→`users` (RESTRICT) | Người tạo |

Quan hệ: `agenda_items` (→ `council_meeting_proposals`, cascade), `invitees`, `attachments`.

### `council_meeting_proposals` — chương trình nghị sự (junction, **hard-delete**)
`(meeting_id, proposal_id)` UNIQUE · `agenda_order` · `evaluation_round_id` (Integer, **không FK** — polymorphic
cs|tct round theo `meeting.level`, integrity ép ở service). Copy round hiện hành lúc tạo agenda **chỉ để hiển thị**.

### `council_meeting_invitees` — mời + điểm danh (junction, **hard-delete**)
`(meeting_id, user_id)` UNIQUE · `attended` Boolean (cột điểm danh). **Đây là mẫu số của quorum điểm danh.**
Không có bảng "attendance" riêng.

### `meeting_attachments` — biên bản & tài liệu
Soft-delete. File thật ở object storage (MinIO) prefix `meetings/{id}/`.
- `kind` CHECK `IN ('MINUTES','RELATED_DOCUMENT')`
- `confirmed_at` = upload đã verify; `accepted_at` + `accepted_by_id` = thư ký **xác nhận biên bản hợp lệ**
  (chỉ `MINUTES` mới có `accepted_at`).

> **Proposal KHÔNG có FK ngược tới meeting** → không coupling ở tầng DB. Liên kết meeting↔round là
> **một chiều** (copy `evaluation_round_id` lúc tạo agenda), conclude không đọc ngược lại.

---

## 3. Vòng đời kỳ họp

Status: **`DRAFT` → `INVITED` → `CLOSED`** (không có trạng thái riêng cho quorum/kết luận trên kỳ họp).

| Bước | Method (`meeting_service.py`) | Điều kiện |
|---|---|---|
| Tạo (soạn) | `create` | Status=`DRAFT`; mỗi hồ sơ agenda phải đúng status `{level}_EVALUATING`, **vòng chấm hiện hành đã đủ phiếu**, đúng scope (CS). Invitee phải là member active của council |
| Sửa | `patch` | **Chỉ khi `DRAFT`** (`MEETING_NOT_DRAFT` nếu khác) |
| Xóa | `delete` | Chỉ `DRAFT`; soft-delete meeting + cascade attachments |
| Gửi thư mời | `send_invitations` | `DRAFT → INVITED`; cần ≥1 invitee; bắn notif `MEETING_INVITATION` |
| Điểm danh | `set_attendance` | Phải đã `INVITED`; bulk set `attended` theo `attended_user_ids` |
| Biên bản | `meeting_attachment_service` | Upload → confirm → `accept` (chỉ `MINUTES`, set `accepted_at`) |
| Đóng | `close` | **Chỉ `INVITED → CLOSED`**; CLOSED khóa mọi mutation |

**Không có bước "conclude" trên kỳ họp** — kết luận hồ sơ là hành động riêng ở proposal workflow (§4).

---

## 4. Quorum & gate — làm rõ để tránh nhầm

Có **hai loại quorum khác nhau**, dễ nhầm:

### (a) Quorum điểm danh kỳ họp — **2/3 nghiêm ngặt**, chỉ để HIỂN THỊ
Tính trong [`meeting_presenter.py`](../../backend/app/presenters/meeting_presenter.py), trả ra `MeetingDetailRead.gate`:

```
quorum_required      = attendance_quorum(invited)   # ⌈2/3 × invited⌉, số nguyên
quorum_met           = invited > 0 AND attended >= quorum_required
has_accepted_minutes = có ≥1 MINUTES với accepted_at != None
is_locked            = status == CLOSED
```

→ Thuần **advisory/UI**. Service **không** đọc lại các cờ này để chặn bất kỳ transition nào.

Tỷ lệ nằm ĐÚNG MỘT chỗ: `MEETING_ATTENDANCE_QUORUM_RATIO` + `attendance_quorum()` ở
[`core/constants.py`](../../backend/app/core/constants.py) (KT-39). FE không khai lại 2/3: rail
điều khiển và panel điểm danh trừ từ `gate.quorum_required` (panel đếm cả lựa chọn chưa Lưu); trang
tạo kỳ họp — chưa có `gate` — nhân `attendance_quorum_ratio` của `/meetings/host-councils` với số
người đang chọn mời. Chữ «2/3» trong câu dẫn của các màn là copy, đổi tỷ lệ thì rà lại cùng lúc.

### (b) Quorum phiếu chấm — **ceil 2/3**, thứ THỰC SỰ gate `conclude_*`
`conclude_cs()` / `conclude_tct()` chỉ yêu cầu vòng chấm hiện hành có `report_ready_at != None` và
`auto_outcome != None`. `report_ready_at` được set trong
[`evaluation_round_base.py`](../../backend/app/services/evaluation_round_base.py) khi số phiếu nộp đạt
`submission_quorum = ⌈2N/3⌉` (**ceil 2/3** — "3 người cần 2; 4 cần 3; 16 cần 11"; trước
2026-11-12 là ceil 70%).

> **Tóm lại:** cổng kết luận = **quorum phiếu chấm 2/3** (b), KHÔNG phải quorum điểm danh 2/3 (a) —
> cùng tỷ lệ nhưng khác mẫu số (người chấm của vòng vs người được mời họp).
> (Task award có `TASK_AWARD_QUORUM_RATIO=(2,3)` riêng — không liên quan council meeting.)

---

## 5. API endpoints

Prefix `/meetings` (đăng ký ở [`router.py`](../../backend/app/api/v1/router.py)). Mutation rate-limit `30/minute`.

| Method | Path | Mục đích | Quyền |
|---|---|---|---|
| POST | `/meetings` | Tạo kỳ họp (+ agenda + invitees) | `meetings.manage` |
| GET | `/meetings` | List (filter level/scope_id/status) | `meetings.read` |
| GET | `/meetings/eligible-proposals` | Hồ sơ đủ điều kiện đưa vào họp (§5.1) | `meetings.manage` |
| GET | `/meetings/host-councils` | Hội đồng actor được tạo kỳ họp + phạm vi + roster mời (§6) | `meetings.manage` |
| GET | `/meetings/{id}` | Chi tiết + `gate` summary | `meetings.read` |
| PATCH | `/meetings/{id}` | Sửa (chỉ DRAFT) | `meetings.manage` |
| POST | `/meetings/{id}/send-invitations` | DRAFT→INVITED + notif | `meetings.manage` |
| POST | `/meetings/{id}/close` | INVITED→CLOSED | `meetings.manage` |
| POST | `/meetings/{id}/attendance` | Điểm danh (bulk) | `meetings.manage` |
| POST | `/meetings/{id}/attachments/signed-url` | Xin signed upload URL | `meetings.manage` |
| POST | `/meetings/{id}/attachments` | Confirm upload | `meetings.manage` |
| POST | `/meetings/{id}/attachments/{aid}/accept` | Thư ký accept biên bản (MINUTES) | `meetings.manage` |
| GET | `/meetings/{id}/attachments` · `/{aid}/download` | List / signed download | `meetings.read` |
| DELETE | `/meetings/{id}/attachments/{aid}` | Xóa attachment (+ xóa object storage) | `meetings.manage` |
| DELETE | `/meetings/{id}` | Xóa kỳ họp (chỉ DRAFT) | `meetings.manage` |

Không có endpoint "quorum-check" hay "conclude meeting" riêng — quorum chỉ lộ qua field `gate` trong GET chi tiết.

### 5.1 «Đủ điều kiện» nghĩa là gì

`list_eligible_proposals` lọc ba vế:

1. `status == CS_EVALUATING` (cấp CS) / `TCT_EVALUATING` (cấp TCT), chưa xoá mềm;
2. cấp CS còn phải đúng `scope_id` của kỳ họp;
3. **đã chấm đủ phiếu** ở vòng hiện tại (`_current_round_report_ready`);
4. cấp CS: **chưa duyệt khen thưởng** — `reward_status IS NULL OR != 'APPROVED'` (2026-08-28).

Vế 4 **cố ý chỉ áp cho cấp CS**. Hồ sơ lên TCT gần như luôn đã có khen thưởng cấp Cơ sở, lọc là
quét sạch danh sách; vế "chưa trao giải TCT" thì đã nằm sẵn trong điều kiện `TCT_EVALUATING`
(trao xong hồ sơ sang `AWARDED_TCT`). Chỉ `APPROVED` mới loại — hồ sơ đang chờ Thư ký duyệt
khen thưởng vẫn vào kỳ họp được.

`_sync_agenda` lặp lại **đúng bốn vế đó** dưới dạng `ValidationError` từng hồ sơ: danh sách không
hiện thì đường tạo/sửa kỳ họp cũng phải chặn, vì `proposal_ids` đi thẳng vào body được.

---

## 6. RBAC

Resource `meetings` có 2 action: `read`, `manage` (**không** thuộc `CUSTOM_ASSIGNABLE` → role tuỳ chỉnh không nhận được, và cũng **không** nằm trong quyền nền).

| Ghế / mã | meetings |
|---|---|
| role `admin` | read + manage (sàn) |
| ghế `COUNCIL_CS/SECRETARY` | read + manage (kỳ họp CS trong scope mình làm thư ký) |
| ghế `COUNCIL_KHCN/SECRETARY` | read + manage (kỳ họp TCT apex) |
| ghế `COUNCIL_CS` · `COUNCIL_KHCN` × {`CHAIR`, `DEPUTY_CHAIR`, `MEMBER`} | read (từ 2026-10-28 — chỉ đọc, không thấy kỳ họp nháp) |
| Ghế khác (Bộ phận, HĐ Nhiệm vụ…) | ✗ |

Vì sao ba ghế không phải Thư ký có `read`: người được mời luôn thuộc Hội đồng, và thông báo
`MEETING_INVITATION` («Mở kỳ họp») cùng ô «Kỳ họp sắp tới» ở Tổng quan dẫn MỌI người được mời tới
`/meetings/{id}`. Trước 2026-10-28 chỉ Thư ký có `read` nên người được mời bấm vào là 403. FE đã
sẵn chế độ chỉ đọc (`canManage = can(perms, 'meetings:manage')` ẩn mọi nút thao tác).

Môi trường đã có dữ liệu **không** nhận 6 ô mới từ seed: seeder chỉ đắp ô cho mã quyền hoặc vai
trò MỚI (KT-12), mà cả `meetings:read` lẫn sáu vai trò đều đã có. Migration dữ liệu
[`003_hoi_dong_doc_ky_hop.py`](../../backend/alembic/versions/003_hoi_dong_doc_ky_hop.py) đắp
đúng 6 ô đó một lần khi `alembic upgrade head`.

**Siết scope ở tầng service** (router chỉ check `meetings.manage`):
- Ghi/tạo qua `_load_for_write` + `council_service.is_council_secretary` → actor phải là **Thư ký council đúng cấp + đúng scope** (hoặc admin).
- Đọc qua `assert_can_read` → admin hoặc actor thuộc council đúng `(level, scope_id)`, không thì `NotFoundError` (ẩn tồn tại). Kỳ họp `DRAFT` thì chỉ Thư ký council đó (và admin) thấy — người khác nhận 404, `list_meetings` lọc cùng luật.
- → Hai secretary khác scope **không** thấy/sửa chéo dù cùng có `meetings.manage`.
- Trang **Tạo kỳ họp** lấy phạm vi + roster từ `GET /meetings/host-councils` — cùng
  `is_council_secretary` với `create`: admin thấy mọi hội đồng active, Thư ký chỉ hội đồng mình.
  **KHÔNG** đọc `/scopes` · `/councils/*`: đó là cửa cấu hình của admin, chặn bằng `councils:read`
  — ô SYSTEM mà ghế Thư ký không giữ được (`ck_group_role_permissions_kind`), gọi là 403.

**"Chủ trì" (chair) không phải action:** ghế `CHAIR`/`DEPUTY_CHAIR` của cả hai hội đồng mang `meetings:read` và ô chấm như Ủy viên (từ 2026-10-29 trừ Thư ký, ai cũng chấm) — họ đọc hồ sơ nhờ quyền nền + row-scope, đọc kỳ họp như Ủy viên, không thao tác kỳ họp. Presenter gắn badge `council_role` cho invitee thuần hiển thị — **không** có logic "người chủ trì mới được kết luận".

---

## 7. Audit & Notification

- Audit actions ([`audit/actions/meetings.py`](../../backend/app/audit/actions/meetings.py)): `meeting.create/update/delete/close/send_invitations/record_attendance/attachment_upload/attachment_accept/attachment_delete`.
- `send_invitations` → notif `MEETING_INVITATION` (category `review`, `target_meeting_id` trỏ về kỳ họp).
- Attachment pipeline: signed upload TTL 30 phút, download TTL 1h; delete xóa cả object trên storage (best-effort, tránh PII tồn đọng).

---

## Liên quan

- [../workflow-spec.md](../workflow-spec.md) — state machine Ý tưởng (`conclude_cs`/`conclude_tct`).
- [../rbac.md](../rbac.md) — vai trò hội đồng & roster.
- [single-tenant-scopes.md](single-tenant-scopes.md) — `scope_id`, council theo scope.
