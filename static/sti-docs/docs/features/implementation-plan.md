# Kế hoạch triển khai (Implementation Plan)

Tài liệu Reference cho **kế hoạch triển khai** của Ý tưởng (Proposal) sau khi được duyệt khả thi:
cấu trúc kế hoạch (giai đoạn / công việc / ngân sách / KPI / rủi ro), cơ chế nộp kế hoạch để vào
triển khai, và vòng đồng thuận báo cáo.

> **Nguồn chân lý:** [`backend/app/services/implementation_plan_service.py`](../../backend/app/services/implementation_plan_service.py),
> [`backend/app/services/report_consensus_service.py`](../../backend/app/services/report_consensus_service.py),
> [`backend/app/api/v1/implementations.py`](../../backend/app/api/v1/implementations.py).
> Luồng chung (skeleton get/upsert/submit + vòng phiếu) nằm ở generic base dùng chung với
> Nhiệm vụ KHCN: [`plan_engine.py`](../../backend/app/services/plan_engine.py) ·
> [`report_consensus_engine.py`](../../backend/app/services/report_consensus_engine.py) (Đợt 4 A-1b).
>
> Đây là kế hoạch của **Ý tưởng**. Nhiệm vụ KHCN dùng mô hình tương tự nhưng bảng `task_implementation*`
> riêng + có vòng duyệt điều chỉnh — xem [khcn-task-workflow.md](khcn-task-workflow.md).

---

## 1. Cấu trúc kế hoạch

Một `implementation` (1:1 với proposal) gồm 5 nhóm con (đều soft-delete, cascade khi
`implementations.deleted_at` set):

| Bảng | Nội dung |
|---|---|
| `implementation_phases` | Giai đoạn: tên, mô tả, ngày bắt đầu/kết thúc |
| `implementation_tasks` | Công việc trong giai đoạn: tiêu đề, người phụ trách, trạng thái |
| `implementation_budget_items` | Hạng mục ngân sách: loại, số tiền (`BigInteger`, VND) |
| `implementation_kpis` | Chỉ tiêu: mô tả, mục tiêu, đơn vị |
| `implementation_risks` | Rủi ro: tiêu đề, nhóm, xác suất, tác động, biện pháp |

**Ngân sách + Rủi ro KHÔNG hiển thị trong kế hoạch triển khai Ý tưởng.** Hai phần này thuộc riêng
luồng Nhiệm vụ KHCN (`task_implementation_*`) — hai luồng tách rời nhau từ 2026-08-28, không có hồ sơ
nào đi từ Ý tưởng sang Nhiệm vụ.

### 1.1. Đội triển khai — vai trò + % tham gia (2026-08-17)

Mỗi dòng `*_team_members` mang **`team_role`** (danh sách ĐÓNG 5 mã) và **`participation_pct`**:

| Mã | Nhãn |
|---|---|
| `PRINCIPAL` | Chủ nhiệm nhiệm vụ |
| `SCI_SECRETARY` | Thư ký khoa học |
| `KEY_MEMBER` | Thành viên chính |
| `MEMBER` | Thành viên |
| `SUPPORT` | Kỹ thuật viên, nhân viên hỗ trợ |

- ⚠ **KHÔNG phải `GroupRoleCode` của RBAC.** Trùng chữ `MEMBER` là trùng ngẫu nhiên — hai không
  gian tên khác nhau, đừng gộp, đừng import chéo. Mọi surface ĐỌC phải đi qua
  `plan_team_role_label()`, in thẳng `team_role` là hiện chữ `KEY_MEMBER` lên màn hình.
- **Không chặn số lượng mỗi vai** (quyết định 2026-08-17): 3 người cùng làm Chủ nhiệm là hợp lệ.
- `participation_pct` là **tỷ lệ đóng góp** chia nhau trong sáng kiến (thay khái niệm FTE cũ),
  không phải % thời gian cá nhân — nên mỗi người 1–100% và **tổng cả đội ≤ 100%**
  (`participation_total_error()`, dùng chung cho CẢ HAI luồng để câu chữ không lệch).

### 1.2. Nhân sự phụ trách và hỗ trợ · nhiều hiện trạng

- Giai đoạn và công việc đều có bảng nối riêng (`implementation_phase_supporters` /
  `implementation_task_supporters`, bản Nhiệm vụ là `task_implementation_*`) cho **nhiều** người
  hỗ trợ. Ghi qua `app/services/_plan_supporters.replace_supporters`, **KHÔNG** qua ORM collection.
- KPI: nhãn hiển thị là **Hiện trạng** (`baseline`) và **Hiệu quả** (`target`); một sáng kiến có
  **nhiều dòng KPI**, mỗi dòng một cặp hiện trạng–hiệu quả.

---

## 2. Nộp kế hoạch → vào triển khai

Có **2 đường vào** `IMPLEMENTING`, và chỉ đường thứ nhất đi qua `/plan/submit`:

**(a) Luồng thường** — transition `FEASIBILITY_APPROVED → IMPLEMENTING` **chỉ** xảy ra qua:

```
POST /api/v1/implementations/{proposal_id}/plan/submit
```

Owner soạn kế hoạch (PATCH plan nhiều lần) rồi submit. Bên trong, `implementation_plan_service.submit_plan`
gọi `proposal_service.approve_implementation(..., skip_actor_check=True)` để đẩy trạng thái proposal.

> Endpoint cũ `POST /proposals/{id}/approve-implementation` **đã bỏ** — đừng tham chiếu.

Endpoint submit trả về `ProposalRead` (vì side-effect chính là đổi trạng thái proposal).

**(b) Hồ sơ đi tắt** (`intake_mode='FAST_TRACK_CS'`) — vào `IMPLEMENTING` **thẳng từ `SUBMITTED`** qua
`POST /api/v1/proposals/{id}/start-implementation`, không có `FEASIBILITY_APPROVED` để nộp từ đó.
Plan vẫn sửa + nộp được ngay tại `IMPLEMENTING`:

- `PlanEngine._can_submit_status(entity)` là seam cho việc này; `ImplementationPlanService` override để
  chấp nhận thêm cặp (`FAST_TRACK_CS`, `IMPLEMENTING`) ngoài `submit_from_status` mặc định.
- `_finalize_submit` thấy entity đã ở `IMPLEMENTING` thì **bỏ qua** `approve_implementation` (SKCT +
  history đã do `start_fast_track_implementation` lo) — chỉ ghi `plan_submitted_at` + audit.
- Hệ quả: `can_submit` của hồ sơ đi tắt vẫn `true` sau lần nộp đầu (nộp lại chỉ dời mốc), khác luồng
  thường — nơi chính lần nộp đó đẩy hồ sơ rời `FEASIBILITY_APPROVED` nên `can_submit` tắt hẳn.

---

## 3. Vòng đồng thuận báo cáo

### 3.1. Khai «Ngày đưa vào áp dụng lần đầu» (2026-08-28)

`POST /proposals/{id}/submit-report` đòi body `{ first_applied_date, note? }` — ngày **bắt buộc**
và **không được ở tương lai** (validator so theo ngày giờ VN; dùng UTC thì trước 07:00 giờ VN
"hôm nay" của người nhập bị chặn oan). Ghi vào cột `proposals.first_applied_date`.

Ba điểm dễ sai:

- **Chỉ luồng Ý tưởng có mốc này.** Nhiệm vụ KHCN quyết toán theo hợp đồng — đừng "sửa cho đều"
  sang `task_report_consensus_service`.
- **Ghi ngay tại `_pre_round_mutate`, không đợi chốt vòng.** Hồ sơ có đội ngũ sẽ nằm ở
  `IMPLEMENTATION_CONSENSUS` hàng tuần, mà mốc áp dụng là lời khai lúc NỘP.
- **`extra` của `_submit_report_flow` giờ là DICT** (`{note, first_applied_date}`), trước đó là
  chuỗi note trần. `_finalize` phải đọc `extra["note"]` — quên là ghi chú của tác giả rơi mất
  khỏi history mà không có gì báo.

FE: `SubmitReportDialog` thay `dialog.confirm` cũ (confirm không có chỗ nhập). Ô ngày mang
`max=hôm nay`, nộp lại sau bổ sung thì prefill ngày đã khai lần trước. Trang chi tiết hiện hàng
"Ngày đưa vào áp dụng lần đầu" ở tab Tổng quan **chỉ khi đã có** giá trị.

### 3.2. Vòng phiếu

Khi owner/admin nộp báo cáo triển khai từ `IMPLEMENTING` (`report_consensus_service.submit_report`):

- Nếu đội triển khai (`implementation_team_members`) có **≥1 thành viên active khác owner** →
  chuyển `IMPLEMENTING → IMPLEMENTATION_CONSENSUS`, tạo phiếu `implementation_report_approvals`
  (`PENDING`), notify từng thành viên.
- Thành viên approve/reject; **người cuối approve** → `IMPLEMENTATION_CONSENSUS → REPORT_LEAD_REVIEWING` (chờ Lãnh đạo BPCT duyệt, rồi mới tới Thư ký HĐ SKCT ở `REPORT_SECRETARY_REVIEWING`).
- Một **reject** (bắt buộc lý do) hoặc owner/admin **withdraw** → quay về `IMPLEMENTING` và hard-delete
  phiếu vòng hiện tại để sửa/nộp lại.
- Nếu đội chỉ có owner (hoặc không có `Implementation`) → shortcut thẳng `IMPLEMENTING → REPORT_LEAD_REVIEWING`.

Chi tiết toàn bộ state machine của Ý tưởng (gồm các bước sau `REPORT_LEAD_REVIEWING`): [../workflow-spec.md](../workflow-spec.md).

### 1.2. Mục «06 · Tài liệu đính kèm» (2026-08-25)

Mục 06 của màn Kế hoạch triển khai KHÔNG có endpoint riêng — nó dùng đường đính kèm của hồ sơ với
`attachment_kind = IMPLEMENTATION_PLAN_DOC` (Nhiệm vụ KHCN: `task_attachments.kind = OTHER`). Hệ quả
cần biết: tài liệu kế hoạch **không đi qua** `PATCH /plan`, nên tải lên/xoá có hiệu lực ngay mà không
phải bấm Lưu nháp, và hạn mức 5 tệp đếm riêng với tệp minh chứng của hồ sơ. Cửa ghi = đúng cửa sổ sửa
kế hoạch của từng luồng. Chi tiết: [attachment-upload.md §4](attachment-upload.md).

> Trước 2026-08-25 mục này là một `<button>` trần — không input, không mutation — và nhãn ghi
> "PDF, XLSX, MPP, DWG · tối đa 50MB", sai cả whitelist lẫn dung lượng thật.

---

## 4. API endpoints

Prefix: `/api/v1/implementations`. Mutation rate-limit `30/minute`/user.

| Method | Path | Quyền | Mục đích |
|---|---|---|---|
| GET | `/{proposal_id}/plan` | `implementations.read` | Đọc kế hoạch |
| PATCH | `/{proposal_id}/plan` | `implementations.edit_plan` | Sửa kế hoạch (giai đoạn/việc/ngân sách/KPI/rủi ro) |
| POST | `/{proposal_id}/plan/submit` | `implementations.submit_plan` | **Nộp kế hoạch** → `IMPLEMENTING` |

Nộp **báo cáo** thì nằm ở prefix khác: `POST /api/v1/proposals/{id}/submit-report`
(`proposals:submit_report`) — body bắt buộc `first_applied_date`, xem §3.1.

> Cụm route tracking (list/detail/reports/completion-report — và approve-completion/score
> gỡ từ trước) đã **gỡ hẳn 2026-07-21** vì FE-orphaned: UI theo dõi tiến độ đi qua trạng
> thái task trong kế hoạch + vòng đồng thuận báo cáo, không qua progress-report rời.
> Bảng `implementations` (cột completion_*/roi/benefit_value) + `implementation_reports`
> + `scaling_results` GIỮ NGUYÊN theo schema freeze; muốn hồi sinh tính năng xem git history.

---

## Liên quan

- [../workflow-spec.md](../workflow-spec.md) — state machine đầy đủ của Ý tưởng.
- [khcn-task-workflow.md](khcn-task-workflow.md) — kế hoạch triển khai của Nhiệm vụ (versioned + duyệt 2 cấp).
- [attachment-upload.md](attachment-upload.md) — đính kèm.
