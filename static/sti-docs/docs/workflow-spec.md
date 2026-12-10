# Workflow Specification — Hệ thống quản lý khoa học công nghệ - đổi mới sáng tạo

> Loại: Technical Design — Proposal State Machine
> Dự án: Hệ thống quản lý khoa học công nghệ - đổi mới sáng tạo
> Phiên bản: 2.24
> Ngày: 2026-10-01
> Trạng thái: Active — enforced server-side trong package `proposal_workflow/` (`intake.py`/`implementation.py`/`evaluations.py`/`recognition.py`) + `feasibility_evaluation_service.py`, `cs_evaluation_service.py`, `tct_evaluation_service.py`

---

## A. Proposal Lifecycle

### A.1. State Machine Diagram

```text
○ create() ───────▶ SUBMITTED ──submit_feasibility_evaluation(layer 1)──▶ FEASIBILITY_REVIEWING
                       │
                       └──start_fast_track_implementation() [FAST_TRACK_CS]──▶ IMPLEMENTING
                                (owner tự mở, không ai duyệt; sinh SKCT idempotent,
                                 tạo Implementation record; bỏ feasibility)

REPORT_LEAD_REVIEWING ──lead_review_report(approve) [Lãnh đạo BPCT]──▶ REPORT_SECRETARY_REVIEWING
REPORT_SECRETARY_REVIEWING ──start_cs_evaluation() [Thư ký SKCT]──▶ CS_EVALUATING
                                (hồ sơ đi tắt đi chung hai cổng này — đi tắt chỉ bỏ
                                 nhịp đánh giá khả thi, KHÔNG bỏ nhịp Lãnh đạo/Thư ký)

○ create_draft() ─▶ DRAFT ──submit()──▶ SUBMITTED     (nháp: chỉ chủ nhân + admin thấy;
      ▲   │                                            xoá mềm là lối ra còn lại)
      └─PATCH─┘

[Legacy ASCII below shows FUNCTIONAL_DEPT branch only:]
○ create() ───────▶ SUBMITTED ──submit_feasibility_evaluation(layer 1)──▶ FEASIBILITY_REVIEWING
                       ▲                         │
                       │                         ├──reject at any layer──▶ NOT_FEASIBLE
                       │                         │                               │
                       └────────resubmit()◀──────┼───────────────────────────────┘
                       ▲                         │
                       │                         ▼
                       │              FEASIBILITY_APPROVED
                       │                         │
                       │              approve_implementation() + sinh SKCT
                       │                         ▼
                       │                    IMPLEMENTING
                       │                         │
                       │                   submit_report()
                       │                         ▼
                       │              IMPLEMENTATION_CONSENSUS
                       │             (approve all / reject / withdraw)
                       │                         ▼
                       │                  REPORT_LEAD_REVIEWING
                       │   (Lãnh đạo BPCT: approve / return → IMPLEMENTING / reject)
                       │                         ▼
                       │               REPORT_SECRETARY_REVIEWING
                       │                         │
                       │      ┌──────────────────┼──────────────────┐
                       │ start_cs_evaluation() request_supplement() reject_report()
                       │      ▼                  ▼                  ▼
                       │                    CS_EVALUATING
                       │        IMPLEMENTATION_SUPPLEMENTING  REJECTED_AT_IMPLEMENTATION
                       │                         │                  (TERMINAL)
                       │                         └──submit_report()──┐
                       │                         │
                       │                         ├──stop_cs() (Thư ký, đủ phiếu)──▶ STOPPED (TERMINAL)
                       │      ┌──────────────────┼──────────────────┐
                       │ outcome=CT       outcome=SK_CS        outcome=REJECTED
                       │      ▼                  ▼                  ▼
                       │  RECOGNIZED_CT_CS      RECOGNIZED_SK_CS    REJECTED_AT_CS
                       │  (TERMINAL)             │                  │
                       │                start_tct_evaluation()      │
                       │                (guard: SK_CS)               │
                       │                         ▼                  │
                       │                   TCT_EVALUATING            │
                       │                         │                  │
                       │              ┌──────────┴──────────┐        │
                       │       outcome=SK_TCT       outcome khác     │
                       │              ▼                    ▼        │
                       │       RECOGNIZED_SK_TCT     REJECTED_AT_TCT │
                       │       (TERMINAL)                  │        │
                       └────────resubmit()◀────────────────┴────────┘
```

> **Điểm vào — hai cửa:** `create()` tạo **thẳng ở `SUBMITTED`** (tạo-là-nộp), hoặc `create_draft()` tạo ở **`DRAFT`** rồi `submit()` đưa sang `SUBMITTED`. `DRAFT` chỉ chủ nhân + admin thấy, không sinh mã, không bắn thông báo, không vào thống kê; lối ra duy nhất là `SUBMITTED` (hoặc xoá mềm). Chi tiết: [features/draft-mode.md](features/draft-mode.md).
>
> **intake_mode:** `NORMAL` (mặc định — đi luồng đầy đủ) · `FAST_TRACK_CS` (lối tắt "sáng kiến đã triển khai" — **Ban chức năng hoặc Đơn vị** tick chọn lúc tạo; không ai bị ép, gửi mã này từ Bộ phận khác là 422) · `FAST_TRACK_TCT` (còn trong enum + CHECK nhưng **CHƯA wired** — `_resolve_intake_mode` từ chối thẳng). Chi tiết lối tắt: [features/fast-track-intake.md](features/fast-track-intake.md).
>
> **Không có cửa nào rời sang Nhiệm vụ KHCN** (gỡ 2026-08-28): verdict `khcn`, Section II `khcn_fit`, status `CONVERTED_TO_TASK` và hai cột `tasks.{source_proposal_id,converted_by}` đã gỡ hẳn. Đi hết các lớp của vòng khả thi chỉ có MỘT đích: `FEASIBILITY_APPROVED`. Nhiệm vụ KHCN có cửa vào riêng ở màn Nhiệm vụ — xem [features/khcn-task-workflow.md](features/khcn-task-workflow.md).

### A.2. State Definitions

| State                         | Mô tả                                                | Terminal? | Actor chính                          |
| ----------------------------- | ---------------------------------------------------- | --------- | ------------------------------------ |
| `DRAFT`                       | Bản nháp — **chỉ chủ nhân + admin thấy**; giữ được đính kèm/ảnh bìa; không sinh mã, không thông báo, không vào thống kê | Không (→ `SUBMITTED` hoặc xoá mềm) | Owner |
| `SUBMITTED`                   | Đã nộp; luồng thường chờ đánh giá khả thi lớp 1. Hồ sơ đi tắt chỉ dừng ở đây trong khoảnh khắc tải tệp — owner tự mở bước triển khai ngay sau đó | Không     | `COUNCIL_CS/SECRETARY` (thường) · owner (đi tắt) |
| `FEASIBILITY_REVIEWING`          | Đánh giá khả thi tuần tự theo vòng động (5 lớp base + 2 lớp mỗi Ban phối hợp) | Không     | Người phụ trách lớp hiện tại         |
| `FEASIBILITY_APPROVED` | Đạt khả thi, chờ owner khởi động triển khai          | Không     | Owner (tác giả ý tưởng)                |
| `NOT_FEASIBLE`                | Không khả thi, chờ tác giả ý tưởng chỉnh sửa/nộp lại   | Không (resubmit) | Lớp 2 (kết luận `reject`/`reject_to_task`) hoặc Trưởng BP chủ trì (không phê duyệt) |
| `IMPLEMENTING`                | Đang triển khai                                      | Không     | `*/HEAD` BP chủ trì / implementer |
| `IMPLEMENTATION_CONSENSUS`    | Chờ đội ngũ triển khai đồng thuận báo cáo trước khi gửi Lãnh đạo BPCT | Không | Thành viên đội ngũ triển khai / owner |
| `REPORT_LEAD_REVIEWING`       | Báo cáo đã nộp, chờ Lãnh đạo Bộ phận chủ trì duyệt (Trưởng hoặc một Phó của ĐÚNG `lead_department_id`; Phó thuộc phía tác giả tránh mặt, Trưởng thì không) | Không | `FUNCTIONAL_DEPT`/`SUBSIDIARY` `{HEAD, DEPUTY}` |
| `REPORT_SECRETARY_REVIEWING`  | Lãnh đạo BPCT đã duyệt, chờ Thư ký HĐ SKCT xem xét (tên cũ `IMPLEMENTATION_REPORTED`, đổi ở migration `009`) | Không | `COUNCIL_CS/SECRETARY` |
| `IMPLEMENTATION_SUPPLEMENTING` | Thư ký HĐ SKCT yêu cầu tác giả bổ sung báo cáo triển khai (có hạn) | Không | Chủ sở hữu ý tưởng |
| `CS_EVALUATING`               | Hội đồng SKCT cấp cơ sở đang chấm 3 tiêu chí    | Không     | `COUNCIL_CS/SECRETARY`, `COUNCIL_CS/{CHAIR, DEPUTY_CHAIR, MEMBER}` |
| `RECOGNIZED_CT_CS`                 | Được công nhận là Cải tiến (CT) ở cấp cơ sở; nghỉ tại đây (khen thưởng là annotation, không đổi status) | **Có** (nghỉ) | `COUNCIL_CS/SECRETARY`              |
| `RECOGNIZED_SK_CS`               | Sáng kiến cấp cơ sở (SK_CS), chờ xét cấp TCT hoặc khen thưởng. Chỉ đến từ `conclude_cs()` — nhánh bypass cũ đã gỡ. | Không     | `COUNCIL_CS/SECRETARY`                        |
| `TCT_EVALUATING`              | Hội đồng KHCN/TCT đang chấm 3 tiêu chí               | Không     | `COUNCIL_KHCN/SECRETARY`, `COUNCIL_KHCN/{CHAIR, DEPUTY_CHAIR, MEMBER}` |
| `RECOGNIZED_SK_TCT`              | Sáng kiến cấp TCT (SK_TCT) — chờ trao giải | Không (→ `AWARDED_TCT`) | `COUNCIL_KHCN/SECRETARY`           |
| `REJECTED_AT_CS`              | Bị từ chối tại vòng chấm CS                          | Không (resubmit) | `COUNCIL_CS/SECRETARY`                |
| `REJECTED_AT_TCT`             | Bị từ chối tại vòng chấm TCT                         | Không (resubmit) | `COUNCIL_KHCN/SECRETARY`              |
| `REJECTED_AT_IMPLEMENTATION`  | Báo cáo triển khai bị từ chối                        | **Có**    | `COUNCIL_CS/SECRETARY` / hệ thống             |
| `STOPPED`                     | Thư ký HĐ SKCT dừng hẳn ý tưởng ở bước chốt kết quả CS (2026-12-02, migration `014`) | **Có** (không resubmit) | `COUNCIL_CS/SECRETARY` + admin |
| `AWARDED_TCT`                 | Đã trao giải thưởng cấp TCT (terminal)               | **Có**    | `COUNCIL_KHCN/SECRETARY`                      |

> **Khen thưởng cấp Cơ sở KHÔNG còn là status.** Là thông tin đính kèm: `record_cs_reward()` ghi cột `reward_*`, GIỮ NGUYÊN status `RECOGNIZED_{CT,SK}_CS`. (2 status terminal cũ `REWARDED_CS` / `REMUNERATED_CS` đã gỡ — greenfield.) Từ 2026-08-06 nghiệp vụ này đi **2 bước** (Ban QTNL nhập → Thư ký HĐ SKCT duyệt) — xem [reward-approval-flow.md](features/reward-approval-flow.md).
>
> **Gỡ 2026-08-05:** nghiệp vụ **Trả thù lao** và **Chuẩn hoá nhân rộng** bị loại khỏi hệ thống (status `REPLICATED`, transition `record_cs_remuneration()` / `record_replication()`, 7 cột `remuneration_*` + `replication_*`, 2 attachment kind, 3 permission). `RECOGNIZED_SK_CS` và `AWARDED_TCT` là điểm dừng. Cụm từ "nhân rộng" còn lại trong tài liệu chỉ là **tiêu chí chấm điểm** (30đ "Khả năng áp dụng và nhân rộng") và **nội dung báo cáo FM09/FM10** — không phải bước quy trình.

Quy tắc phân luồng kết luận CS:

- `outcome = CT` → `RECOGNIZED_CT_CS` (terminal, `recognition_type = CT`).
- `outcome = SK_CS` → `RECOGNIZED_SK_CS` (chờ TCT, `recognition_type = SK_CS`).
- `outcome = REJECTED` → `REJECTED_AT_CS` (**bắt buộc** nhập `conclusion_comment`).

Quy tắc phân luồng kết luận TCT:

- `outcome = SK_TCT` → `RECOGNIZED_SK_TCT` (terminal, `recognition_type = SK_TCT`).
- `outcome` khác → `REJECTED_AT_TCT` (**bắt buộc** nhập `conclusion_comment`).

### A.3. Transition Matrix

| From                          | To                            | Method                     | Actor                  | Ghi chú                                  |
| ----------------------------- | ----------------------------- | -------------------------- | ---------------------- | ---------------------------------------- |
| *(∅ khởi tạo)*                | `SUBMITTED`                   | `create()`                 | owner                  | Tạo & nộp ý tưởng — vào thẳng SUBMITTED |
| *(∅ khởi tạo)*                | `DRAFT`                       | `create_draft()`           | owner                  | Lưu nháp — chỉ cần tiêu đề; không sinh mã, không thông báo, `scope_id`/`intake_mode` để dành cho `submit()` |
| `DRAFT`                       | `SUBMITTED`                   | `submit()`                 | owner / admin          | Nộp nháp — kiểm đủ trường (đúng bằng `ProposalCreate`), chốt `scope_id` + `intake_mode` + `submitted_at`, fan-out thông báo như tạo-và-nộp |
| `SUBMITTED`                   | `FEASIBILITY_REVIEWING`          | `submit_feasibility_evaluation()` | `COUNCIL_CS/SECRETARY`          | Branch **luồng thường** (Ban chức năng lẫn Đơn vị) — chặn `intake_mode=='FAST_TRACK_CS'` (lựa chọn đi tắt là quyết định của tác giả, Thư ký không kéo ngược được); cổng `org_type=='SUBSIDIARY'` **gỡ 2026-08-28**. Lớp 1 HĐ SKCT đánh giá Tính mới; tạo round 5 lớp base (kết luận `cross` ở Lớp 2 sinh thêm 2 lớp mỗi Ban phối hợp) rồi chuyển sang lớp kế tiếp |
| `SUBMITTED`                   | `IMPLEMENTING`                | `start_fast_track_implementation()` | owner / admin | Guard `intake_mode='FAST_TRACK_CS'`; sinh SKCT idempotent + tạo Implementation record; bỏ feasibility. Không ai duyệt — tác giả tự mở |
| `FEASIBILITY_REVIEWING`          | `FEASIBILITY_REVIEWING` | `submit_feasibility_evaluation()` | Người phụ trách lớp hiện tại | Chưa phải lớp cuối → advance lớp kế tiếp (kể cả lớp Trưởng không phê duyệt, trừ Trưởng BP chủ trì). **Không** auto-skip: cùng một người phụ trách 2 lớp thì vẫn phải chấm đủ 2 lần |
| `FEASIBILITY_REVIEWING`          | `FEASIBILITY_APPROVED` | `submit_feasibility_evaluation()` | Người phụ trách lớp cuối cùng của vòng | Qua hết lớp của vòng (5 hoặc 5+2N) mà không bị trả về |
| `FEASIBILITY_REVIEWING`       | `NOT_FEASIBLE`                | `submit_feasibility_evaluation()` | `TEAM/HEAD` tại `BAN_NCPT_NCPT` | Kết luận Lớp 2 ∈ `REJECT_VERDICTS` (`reject`/`reject_to_task`) |
| `FEASIBILITY_REVIEWING`          | `NOT_FEASIBLE`                | `submit_feasibility_evaluation()` | Trưởng BP chủ trì (`truong_bp`) | **Chỉ** Trưởng BP chủ trì không phê duyệt mới trả hồ sơ về; các lớp Trưởng khác chỉ ghi nhận ý kiến |
| `NOT_FEASIBLE`                | `SUBMITTED`                   | `resubmit()`               | owner                  | Reset `recognition_type` và `feasibility_current_layer` về `NULL` |
| `REJECTED_AT_CS`              | `SUBMITTED`                   | `resubmit()`               | owner                  | Reset `recognition_type` về `NULL`       |
| `REJECTED_AT_TCT`             | `SUBMITTED`                   | `resubmit()`               | owner                  | Reset `recognition_type` về `NULL`       |
| `REJECTED_AT_CS` \| `REJECTED_AT_TCT` | `IMPLEMENTING`        | `resubmit()`               | owner                  | Hồ sơ đi tắt (`intake_mode='FAST_TRACK_CS'`) — không có bước khả thi để quay lại, về thẳng bước triển khai; revive Implementation record nếu đã soft-delete |
| `FEASIBILITY_APPROVED` | `IMPLEMENTING`                | `plan_service.submit_plan()` | owner                  | Submit kế hoạch (team≥1, phases≥1, mỗi phase ≥1 task) → sinh SKCT + tạo `Implementation`. Endpoint cũ `approve-implementation` đã bỏ public. |
| `IMPLEMENTING`                | `IMPLEMENTATION_CONSENSUS`           | `submit_report()` → `ReportConsensusService.submit_report()` | owner + admin | Có ≥1 thành viên active khác owner trong `implementation_team_members`; tạo phiếu `PENDING`, notify từng thành viên |
| `IMPLEMENTING`                | `REPORT_LEAD_REVIEWING`              | `submit_report()`          | owner + admin          | Shortcut khi không có thành viên active khác owner (giữ hành vi cũ cho proposal không có team) |
| `IMPLEMENTING` / `IMPLEMENTATION_CONSENSUS` / `IMPLEMENTATION_SUPPLEMENTING` | `REPORT_SECRETARY_REVIEWING` | `submit_report()` | như hàng tương ứng | Bộ phận chủ trì KHÔNG phải Ban/Đơn vị chưa xoá (thiếu BPCT ở hồ sơ đi tắt qua API, BPCT là Phòng) → không ghế nào duyệt bước Lãnh đạo, sang thẳng bước Thư ký, xoá `supplement_deadline` (`report_lead_reviewable`, cùng luật migration `009`) |
| `IMPLEMENTATION_CONSENSUS`    | `REPORT_LEAD_REVIEWING`              | `report_consensus/approve` | Thành viên có phiếu `PENDING` | Người cuối cùng đồng ý → tự động gửi báo cáo sang Lãnh đạo BPCT |
| `IMPLEMENTATION_CONSENSUS`    | `IMPLEMENTING`                       | `report_consensus/reject` hoặc `withdraw` | Thành viên có phiếu `PENDING` / owner + admin | Từ chối phải có lý do; withdraw/từ chối xóa phiếu vòng hiện tại để owner sửa và nộp lại. Chỉ khi vòng KHÔNG mở từ bước bổ sung (`supplement_deadline` rỗng) |
| `IMPLEMENTATION_CONSENSUS`    | `IMPLEMENTATION_SUPPLEMENTING`       | `report_consensus/reject` hoặc `withdraw` | Thành viên có phiếu `PENDING` / owner + admin | Vòng mở từ bước bổ sung: về lại bước đó, `supplement_deadline` cộng số ngày (lịch VN) từ lúc vào vòng — đồng hồ dừng trong lúc chờ, cron không quét `IMPLEMENTATION_CONSENSUS` |
| `REPORT_LEAD_REVIEWING`       | `REPORT_SECRETARY_REVIEWING`         | `lead_review_report(approve)` | Trưởng ĐÚNG Bộ phận chủ trì (không leo cây, kể cả khi thuộc phía tác giả) + Phó (trừ phía tác giả) + admin (trừ khi là phía tác giả) | Một người là đủ — người thứ hai nhận 400 `PROPOSAL_STATE_ERROR`. Xoá `supplement_deadline` |
| `REPORT_LEAD_REVIEWING`       | `IMPLEMENTING` / `IMPLEMENTATION_SUPPLEMENTING` | `lead_review_report(return)` | như trên | Bắt buộc comment. Bản nộp bổ sung (còn `supplement_deadline`) về lại bước bổ sung, hạn cộng bù số ngày đã rời bước đó — đồng hồ dừng chứ không reset |
| `REPORT_LEAD_REVIEWING`       | `REJECTED_AT_IMPLEMENTATION`         | `lead_review_report(reject)` | như trên | Bắt buộc comment; terminal, chung lõi `_reject_at_implementation` với Thư ký |
| `REPORT_SECRETARY_REVIEWING`  | `CS_EVALUATING`               | `start_cs_evaluation()`    | `COUNCIL_CS/SECRETARY` | Cổng DUY NHẤT vào vòng chấm CS — hồ sơ đi tắt cũng phải qua. Mở `CsEvaluationRound`; guard `cs_round_readiness()`: council active theo `proposal.scope_id`, roster ghế chấm (`CHAIR` · `DEPUTY_CHAIR` · `MEMBER`) không rỗng, mọi ghế chấm `COUNCIL_CS/*` còn ô chấm (roster CHÍNH LÀ ghế nên điều kiện này chỉ còn kiểm ô ma trận của ghế chưa bị tắt). Chưa đủ → `ValidationError` nêu đúng lý do, hồ sơ giữ nguyên `REPORT_SECRETARY_REVIEWING` |
| `REPORT_SECRETARY_REVIEWING`  | `IMPLEMENTATION_SUPPLEMENTING`       | `request_report_supplement()` | `COUNCIL_CS/SECRETARY` + admin | Bắt buộc comment + deadline; set `supplement_deadline` |
| `REPORT_SECRETARY_REVIEWING`  | `REJECTED_AT_IMPLEMENTATION`         | `reject_report()`          | `COUNCIL_CS/SECRETARY` + admin | Bắt buộc comment; terminal, không resubmit |
| `IMPLEMENTATION_SUPPLEMENTING` | `IMPLEMENTATION_CONSENSUS`          | `submit_report()` → `ReportConsensusService.submit_report()` | owner + admin | GIỮ `supplement_deadline` (đồng hồ dừng, xoá khi Lãnh đạo BPCT duyệt); có team active khác owner thì mở consensus |
| `IMPLEMENTATION_SUPPLEMENTING` | `REPORT_LEAD_REVIEWING`             | `submit_report()`          | owner + admin          | GIỮ `supplement_deadline` (cron không quét `REPORT_LEAD_REVIEWING`); shortcut khi không có thành viên cần đồng thuận |
| `IMPLEMENTATION_SUPPLEMENTING` | `REJECTED_AT_IMPLEMENTATION`        | cron `sweep_overdue_supplements()` | hệ thống | Quá `supplement_deadline`; `changed_by = NULL` |
| `CS_EVALUATING`               | `RECOGNIZED_CT_CS`                 | `conclude_cs()`            | `COUNCIL_CS/SECRETARY`          | `auto_outcome = CT`                      |
| `CS_EVALUATING`               | `RECOGNIZED_SK_CS`               | `conclude_cs()`            | `COUNCIL_CS/SECRETARY`          | `auto_outcome = SK_CS`                   |
| `CS_EVALUATING`               | `REJECTED_AT_CS`              | `conclude_cs()`            | `COUNCIL_CS/SECRETARY`          | `auto_outcome = REJECTED`, cần comment   |
| `CS_EVALUATING`               | `STOPPED`                     | `stop_cs()` (`POST /proposals/{id}/stop-cs`) | `COUNCIL_CS/SECRETARY` **đúng scope** + admin (ô `conclude_cs`) | Cùng điều kiện với chốt: vòng phải đủ phiếu (thiếu → 400 `PROPOSAL_STATE_ERROR`). Bắt buộc lý do — ghi vào lịch sử + `conclusion_comment` của vòng, vòng đóng băng (`concluded_at`) giữ kết quả tính để tra cứu. Bất kể `auto_outcome`. `recognition_type = NULL`, giữ `skct_code`; terminal: không resubmit, không khen thưởng, không lên TCT |
| `RECOGNIZED_SK_CS`               | `TCT_EVALUATING`              | `start_tct_evaluation()`   | `COUNCIL_KHCN/SECRETARY` | Guard: `recognition_type = SK_CS`, có apex council TCT active, roster ghế chấm (`CHAIR` · `DEPUTY_CHAIR` · `MEMBER`) không rỗng, mọi ghế chấm `COUNCIL_KHCN/*` còn ô chấm |
| `TCT_EVALUATING`              | `RECOGNIZED_SK_TCT`              | `conclude_tct()`           | `COUNCIL_KHCN/SECRETARY`        | `auto_outcome = SK_TCT`                  |
| `TCT_EVALUATING`              | `REJECTED_AT_TCT`             | `conclude_tct()`           | `COUNCIL_KHCN/SECRETARY`        | `auto_outcome` khác SK_TCT, cần comment  |
| `RECOGNIZED_CT_CS` … `REJECTED_AT_TCT` (`REWARD_EDITABLE_STATUSES`) | *(giữ nguyên)* | `record_cs_reward()` | `REWARD_DESK/HEAD` — Trưởng Ban QTNL + admin | **Annotation** — ghi `reward_*` + `reward_status='PENDING'`, KHÔNG đổi status; ghi 1 dòng `status_history` from==to. KHÔNG guard `org_type`, KHÔNG guard scope (Ban QTNL là đầu mối toàn TCT). Sau khi `APPROVED` chỉ admin sửa được |
| *(như trên)* | *(giữ nguyên)* | `approve_cs_reward()` / `return_cs_reward()` | `COUNCIL_CS/SECRETARY` **đúng scope** + admin | Bước 2: `PENDING → APPROVED` (mở cờ hoàn thành) hoặc `PENDING → RETURNED` (bắt buộc lý do, trả về Ban QTNL sửa) |
| `RECOGNIZED_SK_TCT`           | `AWARDED_TCT`                 | `record_tct_award()`       | `COUNCIL_KHCN/SECRETARY` + admin | Áp dụng cho cả FUNCTIONAL_DEPT lẫn SUBSIDIARY; payload bắt buộc decision_no/date/award_type ∈ {LOAI_B/LOAI_A/LOAI_DAC_BIET}; mức thưởng **nội suy theo điểm** trong dải của xếp loại (`SK_AWARD_BANDS`: B 10–20tr · A 30–50tr · Đặc biệt 70–100tr), server tự điền — [ADR-0016](adr/0016-tien-thuong-noi-suy-theo-diem.md). **Guard (2026-08-06): chặn khi khen thưởng cấp Cơ sở chưa `APPROVED`** |

---

## B. Evaluation Model

### B.0. Feasibility Layers (FUNCTIONAL_DEPT)

Đánh giá khả thi của FUNCTIONAL_DEPT dùng một round tuần tự trong bảng `feasibility_evaluations`; proposal giữ `feasibility_current_layer` để biết đang chờ lớp nào. Endpoint ghi phiếu vẫn là `POST /api/v1/proposals/{id}/feasibility-evaluation`.

**Số lớp là ĐỘNG (2026-08):** mở round sinh sẵn **5 lớp base**; nếu kết luận Lớp 2 là `cross` ("Triển khai liên bộ phận") thì mỗi Ban phối hợp được chọn sinh thêm **2 lớp** (Thư ký → Trưởng của Ban đó) nối sau lớp 5, theo đúng thứ tự chọn → tổng `5 + 2N` (tối đa `MAX_COORDINATING_DEPARTMENTS = 20` Ban). Map lớp ở [`backend/app/core/feasibility_layers.py`](../backend/app/core/feasibility_layers.py); CHECK trên `layer_no` chỉ còn `>= 1`.

Mỗi hạng mục chấm điểm trong form FM02 (3 tiêu chí + Kết luận) có ô ghi chú riêng lưu ở 4 cột Text: `novelty_comment`, `tech_level_comment`, `timeline_comment`, `verdict_comment`. Từ 2026-09-04 ghi chú của hạng mục **ĐƯỢC chấm** là **bắt buộc** (`_require_criterion_comments`, đọc theo hạng mục thực chấm); riêng `verdict_comment` vẫn tuỳ chọn. Comment lưu lý do đánh giá của từng lớp, hiển thị cho các lớp sau trong panel "Chi tiết lớp X"; cột `comments` giữ ghi chú chung của lớp.

**Auto-skip đã bỏ:** trước đây lớp có người phụ trách trùng người đã chấm lớp trước được tự đánh dấu `decision='skipped'` và kế thừa comment. Nay **mọi lớp phải chấm thủ công** (khoá bằng `test_no_autoskip_layer5_evaluated_manually`). Giá trị `'skipped'` còn trong CHECK và FE còn nhãn "Kế thừa" chỉ để đọc dữ liệu vòng cũ.

| Lớp | `layer_key` | Loại phiếu | Actor |
| --- | --- | --- | --- |
| 1 | `hdsk` | Đánh giá | `COUNCIL_CS/SECRETARY` |
| 2 | `truong_phong_rd` | Kết luận | Trưởng phòng R&D hiện hành |
| 3 | `truong_ban_ncpt` | Phê duyệt | Trưởng Ban NCPT hiện hành |
| 4 | `thu_ky_bp` | Tham mưu | Thư ký bộ phận chủ trì (lùi về Trưởng BP khi chưa có Thư ký) |
| 5 | `truong_bp` | Phê duyệt | Trưởng bộ phận chủ trì |
| 6, 8, … | `thu_ky_bp_ph` | Tham mưu | Thư ký của Ban phối hợp thứ 1, 2, … |
| 7, 9, … | `truong_bp_ph` | Phê duyệt | Trưởng của Ban phối hợp thứ 1, 2, … |

Người kỳ vọng chấm lớp Thư ký resolve runtime từ `LAYER_SEAT` (`core/feasibility_layers.py`): ghế `SECRETARY`/`DEPUTY_SECRETARY` của Bộ phận **của lớp** (`FUNCTIONAL_DEPT`/`SUBSIDIARY`, `min(user_id)` khi nhiều người) → Trưởng BP chấm thay khi không có ai. Phòng (TEAM) không có ghế Thư ký nên lớp 4 của hồ sơ từ Phòng luôn rơi vào fallback. Đổi Thư ký giữa vòng thì lớp chưa chấm tự theo người mới.

Bốn **loại phiếu** (validate ở `_validate_payload`; presenter gắn `form_kind` + `can_return_not_feasible` lên từng lớp qua `layer_form_kind`/`RETURNING_LAYER_KEYS`, FE đọc cờ chứ không suy từ `layer_key`):

- **Đánh giá** (chỉ Lớp 1): bắt buộc **duy nhất** tiêu chí `novelty` + ghi chú của nó; **cấm** `tech_level`/`timeline`, `verdict`, `verdict_comment`, `approve`, `reason`, `coordinating_department_ids` (2026-09-04 — Thư ký HĐ SKCT chỉ đối chiếu kho giải pháp, không quyết định gì). Luôn advance.
- **Kết luận** (chỉ Lớp 2): bắt buộc `verdict` ∈ `internal|cross|reject|reject_to_task`, cấm `approve`. `internal`/`cross` cấm chấm tiêu chí + `reason`; hai verdict reject bắt buộc 3 tiêu chí + ghi chú + `reason`. Là lớp DUY NHẤT mang `verdict_comment`. `verdict='cross'` bắt buộc ≥1 `coordinating_department_ids` (không trùng Bộ phận chủ trì, không lặp).
- **Tham mưu** (lớp Thư ký): bắt buộc 3 tiêu chí ở **mọi** nhánh + `approve` (1 trong 3 kiến nghị: phê duyệt · không phê duyệt · không phê duyệt & chuyển thành nhiệm vụ). `approve=false` bắt buộc `reason`, được kèm nhãn `reject_to_task`; `approve=true` cấm `reason` + `verdict`. Chỉ là ý kiến, **luôn advance** — kiến nghị không phải cửa trả hồ sơ về.
- **Phê duyệt** (lớp Trưởng): bắt buộc `approve`. `approve=True` cấm chấm tiêu chí, `reason` và `verdict`; `approve=False` bắt buộc 3 tiêu chí + `reason`, được kèm nhãn `reject_to_task`.

Quy tắc:

- Lớp 1 được submit ngay từ `SUBMITTED`; các lớp sau ở `FEASIBILITY_REVIEWING`.
- Decision mỗi lớp là `pending`, `approved`, `rejected`, hoặc `skipped` (`approve=False` → `rejected`, ở CẢ lớp Trưởng lẫn lớp Thư ký). ⚠️ `rejected` chỉ ghi lại lựa chọn của lớp — cửa trả hồ sơ về khoá riêng theo `layer_key`, xem gạch đầu dòng dưới.
- **Chỉ 2 đường trả hồ sơ về `NOT_FEASIBLE`:** kết luận Lớp 2 ∈ `REJECT_VERDICTS` (`reject` hoặc `reject_to_task`), hoặc Trưởng BP **chủ trì** (`truong_bp`) không phê duyệt. Lớp Trưởng khác (R&D / NCPT / Ban phối hợp) không phê duyệt chỉ ghi nhận ý kiến — hồ sơ vẫn đi tiếp.
- Qua hết lớp cuối cùng của vòng → `FEASIBILITY_APPROVED` (đích duy nhất).
- `GET /api/v1/proposals/{id}/feasibility-layers` trả các lớp của round mới nhất; `ProposalRead.feasibility_layers` cũng expose round mới nhất cho UI stepper. `ProposalRead.feasibility_evaluation` lấy từ lớp `truong_phong_rd` (**Lớp 2**) của round mới nhất — nơi duy nhất mang kết luận của vòng.
- RBAC: action `submit_feasibility_layer_4/5` dùng chung cho ghế Thư ký/Trưởng của **cả** bộ phận chủ trì lẫn Ban phối hợp (`PERMISSION_ACTION_BY_KEY`) — không phát sinh action mới, không cần re-seed.

> Chi tiết đầy đủ (phân quyền 2 tầng, luật Ban phối hợp, chống đua khi ghi lớp, how-to gỡ hồ sơ kẹt): [features/feasibility-layers.md](features/feasibility-layers.md).
> Hồ sơ **không** đi qua vòng này: chỉ `intake_mode='FAST_TRACK_CS'` — xem [features/fast-track-intake.md](features/fast-track-intake.md). Cổng theo `org_type='SUBSIDIARY'` đã gỡ ([ADR-0017](adr/0017-go-multi-tenant-chi-nhanh.md)).

### B.1. Evaluation Rounds (CS + TCT)

Vòng chấm cấp cơ sở và cấp Tổng công ty được modeled tách biệt:

- `cs_evaluation_rounds` + `cs_evaluation_scorecards` — vòng chấm điểm ở cấp **CS**.
- `tct_evaluation_rounds` + `tct_evaluation_scorecards` — vòng chấm điểm ở cấp **TCT**.
- Nguồn roster không còn lấy từ role toàn cục. CS lấy `council_members(member_role='MEMBER')` của council active theo `proposal.scope_id`; TCT lấy `MEMBER` từ apex council duy nhất (`councils.level='TCT'`, `scope_id=NULL`). `SECRETARY` không được tạo scorecard; Chủ tịch/Phó Chủ tịch không mang vai trò trục 1 nào (`member_role = None`) nên cũng không có phiếu.

Mỗi `*_round` lưu:

- `proposal_id`, `round_number` (mở nhiều vòng nếu cần làm lại).
- `report_ready_at` — đánh dấu đủ phiếu chấm để được kết luận.
- `auto_outcome` — `CT` / `SK_CS` cho CS; `SK_TCT` cho TCT; hoặc `REJECTED`.
- `auto_rank`, `final_total_score` — tổng hợp từ scorecards.
- `concluded_at`, `concluded_by`, `conclusion_comment` — khi thư ký chốt vòng.

Mỗi `*_scorecard` lưu phiếu của 1 evaluator: `evaluator_id`, 3 điểm tiêu chí — `score_novelty` (Tính mới, 0–30) · `score_effectiveness` (Hiệu quả, 0–40) · `score_applicability` (Khả năng áp dụng và nhân rộng, 0–30) — `total_score` (tổng 3 tiêu chí, 0–100), `comments`, `submitted_by_id` (thư ký riêng nhập thay; NULL = evaluator tự nộp, xem [council-scoring.md §3.3](features/council-scoring.md)). Khoảng điểm chốt bằng CHECK ở cả hai bảng CS/TCT; thang chấm chi tiết (Phụ lục 1/2 quy chế PTSC-STI-RG01) nằm ở `frontend/src/features/proposals/lib/scoring/rubrics.ts`.

Ràng buộc:

- 1 evaluator chỉ có 1 phiếu cho mỗi `(round_id, evaluator_id)`.
- User được assign scorecard CS phải giữ ghế chấm của HĐ SKCT đúng phạm vi — `COUNCIL_CS/{CHAIR, DEPUTY_CHAIR, MEMBER}` (`COUNCIL_SCORER_CODES`; trừ Thư ký, ai cũng chấm). Chính dòng roster đó LÀ ghế (v6: không còn cửa "có tên trong hội đồng mà thiếu vai trò").
- User được assign scorecard TCT phải giữ ghế chấm của apex HĐ KHCN — `COUNCIL_KHCN/{CHAIR, DEPUTY_CHAIR, MEMBER}`.
- Chỗ hỏng còn lại là admin TẮT ô ma trận của ghế; khi đó `cs_round_readiness()` nêu đúng lý do và không auto-assign.
- `auto_outcome` được tính lại sau mỗi phiếu nộp; `conclude_*()` chỉ chạy được khi `report_ready_at IS NOT NULL`.

> Cơ chế một vòng (ai mở/chấm/chốt, roster chụp lúc mở vòng, quorum `(7N+9)//10`, điểm chốt = TB từng tiêu chí làm tròn nửa-lên, how-to khi vòng kẹt): [features/council-scoring.md](features/council-scoring.md). Chạy thử cả hai vòng bằng API: [tutorials/proposal-lifecycle.md](tutorials/proposal-lifecycle.md).

### B.2. Recognition Type

| Giá trị  | Ý nghĩa                                                    | State đi kèm     |
| -------- | ---------------------------------------------------------- | ---------------- |
| `CT`     | Cải tiến — dừng ở cấp cơ sở                                | `RECOGNIZED_CT_CS`    |
| `SK_CS`  | Sáng kiến được công nhận ở cấp cơ sở, đủ điều kiện xét TCT | `RECOGNIZED_SK_CS`  |
| `SK_TCT` | Sáng kiến được công nhận ở cấp TCT                         | `RECOGNIZED_SK_TCT` |

> **Lưu ý:** `recognition_type` được set tại bước `conclude_cs()` / `conclude_tct()`. `resubmit()` reset về `NULL` để tránh leak trạng thái cũ. Quan hệ với `status` là **derived 1-1** ở các state có recognition (xem bảng).

#### Ngưỡng Tính mới ở cấp Cơ sở (2026-08-06)

Điểm trung bình chốt của tiêu chí **Tính mới** dưới **11/30** thì hồ sơ chỉ được công nhận **Cải tiến**, dù tổng điểm đủ ngưỡng Sáng kiến. Hệ quả chủ đích: hồ sơ ra `RECOGNIZED_CT_CS` nên **KHÔNG lên được cấp TCT**.

| Tổng điểm | Tính mới | Kết luận cấp Cơ sở |
| --- | --- | --- |
| < 10, hoặc Khả năng áp dụng = 0 | bất kỳ | `REJECTED` |
| ≤ 50 | bất kỳ | `CT` |
| > 50 | **< 11** | `CT` ← *ngưỡng Tính mới ép xuống* |
| > 50 | ≥ 11 | `SK_CS` |

**Cấp TCT KHÔNG áp ngưỡng này** — vòng TCT chỉ xét tổng điểm. Code: `_classify_result()` ở [cs_evaluation_service.py](../backend/app/services/cs_evaluation_service.py) và [tct_evaluation_service.py](../backend/app/services/tct_evaluation_service.py). Số ngưỡng nằm ở MỘT chỗ: `PROPOSAL_AWARD_SCORE_THRESHOLDS` + `NOVELTY_FLOOR` (`core/constants.py`), khoá với bảng tiền `CT_/SK_AWARD_BANDS` bằng `tests/test_award_thresholds.py` (2026-09-02).

#### Xếp loại (`auto_rank`) và mức thưởng (2026-08-17)

Từ 2026-08-17 **cả Cải tiến lẫn Sáng kiến** dùng chung từ vựng 3 bậc `LOAI_B` / `LOAI_A` /
`LOAI_DAC_BIET` (Cải tiến bỏ 4 bậc cũ Khuyến khích/Ba/Nhì/Nhất). Mức thưởng **nội suy tuyến
tính theo điểm** trong dải của bậc, làm tròn nửa-lên đến triệu đồng — [ADR-0016](adr/0016-tien-thuong-noi-suy-theo-diem.md).

| Cấp | Loại B | Loại A | Loại Đặc biệt |
| --- | --- | --- | --- |
| Cải tiến (`CT_AWARD_BANDS`) | 10–20đ ⇒ 3tr | 21–40đ ⇒ 5tr | 41–50đ ⇒ 10tr |
| Sáng kiến CS/TCT + Nhiệm vụ KHCN (`SK_AWARD_BANDS`) | 51–70đ ⇒ 10–20tr | 71–85đ ⇒ 30–50tr | 86–100đ ⇒ 70–100tr |

Dải Cải tiến có `tiền_min == tiền_max` ⇒ **mức cố định**, không nội suy. Điểm ngoài dải bị
**kẹp** về biên (ngưỡng Tính mới có thể đẩy hồ sơ >50đ về nhánh Cải tiến — cố ý, không phải sót).

### B.3. Cờ hoàn thành hồ sơ (`completed_at`)

Khen thưởng cấp Cơ sở không đổi status, nên ở nhánh Cải tiến không có transition nào để chặn "chưa khen thưởng thì chưa xong" — cột `proposals.completed_at` là chỗ neo yêu cầu đó.

| Điều kiện | `completed_at` |
| --- | --- |
| `status ∈ {RECOGNIZED_CT_CS, RECOGNIZED_SK_CS, AWARDED_TCT}` **và** `reward_status == 'APPROVED'` | set (giữ nguyên nếu đã có) |
| Mọi trường hợp khác | `NULL` |

`TCT_EVALUATING` / `RECOGNIZED_SK_TCT` cố ý KHÔNG nằm trong tập trên: hồ sơ còn đang chạy, chưa tới điểm dừng. `refresh_completion()` ([completion.py](../backend/app/services/proposal_workflow/completion.py)) idempotent, được gọi ở mọi chỗ có thể làm điều kiện đổi: nhập/duyệt/trả lại khen thưởng, chốt kết luận cấp Cơ sở, trao giải cấp TCT. API danh sách lọc qua `?completion=done|pending`.

---

## C. SKCT Code Lifecycle

Format:

```text
{LĨNH_VỰC}-{YY}-{NNN}
```

Ví dụ:

```text
OPR-26-001
```

Quy tắc:

- Tiền tố là mã Lĩnh vực **chính** (`proposal.domain.code` — danh mục 27 mã, xem [features/domains.md](features/domains.md)). Fallback `OTH` trong code là **nhánh chết** kể từ khi `domain_id` bắt buộc (2026-08-07); giữ như lưới an toàn.
- Đã cấp mã thì **khoá Lĩnh vực chính** — đổi sau đó khiến mã nói dối ([features/domains.md §4.2](features/domains.md#42-đã-có-mã-hồ-sơ-thì-khoá-lĩnh-vực-chính)).
- Sinh khi owner nộp kế hoạch (`POST /implementations/{id}/plan/submit` → `approve_implementation` nội bộ, `FEASIBILITY_APPROVED` → `IMPLEMENTING`); hồ sơ đi tắt sinh mã tại `start_fast_track_implementation()`.
- Dùng `pg_advisory_xact_lock` (blocking), **không** `SELECT FOR UPDATE` — caller chờ holder commit rồi proceed (không retry).
- Thất bại sinh mã (sequence ≥ 999) → `SKCTGenerationError` (HTTP `409 SKCT_GENERATION_FAILED`).
- Sequence per `(domain_code, year)`, giới hạn `999`.

Chi tiết: [docs/diagrams/sequence-skct-generation.md](diagrams/sequence-skct-generation.md).

---

## D. View Scope

| Ghế / vai trò                                                     | Phạm vi xem proposal                                                                                                       |
| ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `admin`                                                           | Tất cả                                                                                                                     |
| `COUNCIL_CS/SECRETARY`, `COUNCIL_CS/MEMBER`, `COUNCIL_KHCN/SECRETARY`, `COUNCIL_KHCN/MEMBER` | Tất cả proposal **trừ nháp của người khác** — `DRAFT` chỉ chủ nhân + admin thấy ([draft-mode.md](features/draft-mode.md)) |
| `*/HEAD`, `FUNCTIONAL_DEPT/SECRETARY`                                      | Proposal có `department_id` hoặc `lead_department_id` thuộc subtree department của user; cộng thêm proposal do chính mình tạo |
| `member`                                                          | Chỉ proposal do chính mình tạo                                                                                             |

---

## E. Service Ownership

```text
proposal_workflow/  (package — ProposalWorkflowService gộp 4 mixin; file cũ
                     proposal_workflow_service.py nay chỉ là facade re-export)
  intake.py         → start_fast_track_implementation, resubmit
  implementation.py → approve_implementation, submit_report, reject_report,
                       request_report_supplement, open_consensus / cancel_consensus,
                       expire_overdue_supplement
  lead_review.py    → lead_review_report (Lãnh đạo BPCT duyệt / trả lại / từ chối),
                       lead_report_reviewer_ids, can_lead_review_report
  evaluations.py    → start_cs_evaluation / conclude_cs,
                       start_tct_evaluation / conclude_tct
  recognition.py    → record_cs_reward / record_tct_award
  base.py           → guards chung (_enforce_status / _enforce_permission,
                       acquire_workflow_lock, _add_history)

proposal_service.py   (NGOÀI package — CHỈ CRUD/read/history, KHÔNG transition)
  create (→ SUBMITTED) / update / get_one / get_list / get_history

feasibility_evaluation_service.py
  submit_feasibility_evaluation (5+2N lớp) → FEASIBILITY_APPROVED / NOT_FEASIBLE

cs_evaluation_service.py
  start_round / submit_scorecard / submit_scorecard_on_behalf / get_latest_round
  (chấm điểm 3 tiêu chí ở cấp cơ sở)

tct_evaluation_service.py
  start_round / submit_scorecard / submit_scorecard_on_behalf / get_latest_round
  (chấm điểm 3 tiêu chí ở cấp Tổng công ty)

report_consensus_service.py
  submit_report / approve / reject / withdraw / get_state
  orchestrates implementation_report_approvals, targeted notifications, audit

expire_supplements.py
  sweep_overdue_supplements / run_expire_supplements_with_new_session
  auto-rejects overdue IMPLEMENTATION_SUPPLEMENTING proposals daily at 03:00 giờ VN
```

Mọi transition phải:

1. Validate current state (`_enforce_status`).
2. Validate actor role/scope (`_enforce_role`, `_enforce_department_match`).
3. Ghi `proposal_status_history` (from_status, to_status, changed_by, note).
4. Gọi `NotificationService.notify_proposal_change` trong cùng transaction.
5. Với `conclude_cs` / `conclude_tct`: thêm `AuditLogger.log` (round_id, outcome, rank, score, to_status).

Riêng vòng đồng thuận báo cáo triển khai:

- `ProposalWorkflowService.open_consensus()` / `cancel_consensus()` chỉ đổi status + history.
- `ReportConsensusService` tạo/xóa phiếu, notify đúng từng thành viên/owner và ghi audit `report_consensus.*` trong cùng transaction.

Riêng vòng xét báo cáo triển khai (`REPORT_LEAD_REVIEWING` rồi `REPORT_SECRETARY_REVIEWING`):

- Lãnh đạo BPCT: cổng danh tính `lead_report_reviewer_ids` (Trưởng/Phó ĐÚNG `lead_department_id`; Phó trừ `author_side_ids`, Trưởng không — `LEAD_REPORT_UNRECUSED_SEAT`, 2026-12-08) chạy SAU ô `proposals:lead_review_report` — ô một mình quá rộng. Thông báo vào bước này KHÔNG leo cây (`_EXACT_DEPT_STATUSES`). Trả lại và từ chối bắt buộc comment.
- `request_report_supplement()` và `reject_report()` (Thư ký) bắt buộc comment; bổ sung còn bắt buộc `supplement_deadline >= today`.
- Re-submit từ `IMPLEMENTATION_SUPPLEMENTING` dùng lại `ReportConsensusService.submit_report()` và GIỮ `supplement_deadline` qua đồng thuận + bước Lãnh đạo; Lãnh đạo duyệt mới xoá.
- Cron `expire_supplements` chuyển proposal quá hạn sang `REJECTED_AT_IMPLEMENTATION` với `proposal_status_history.changed_by = NULL`.

---

## F. Reference

- API workflow endpoints: [`backend/app/api/v1/proposals/`](../backend/app/api/v1/proposals/) (router package)
- CS scoring endpoints: [`backend/app/api/v1/cs_evaluations.py`](../backend/app/api/v1/cs_evaluations.py)
- TCT scoring endpoints: [`backend/app/api/v1/tct_evaluations.py`](../backend/app/api/v1/tct_evaluations.py)
- DB schema (squashed baseline): [`backend/alembic/versions/001_initial_schema.py`](../backend/alembic/versions/001_initial_schema.py)
- Service code:
  - [`backend/app/services/proposal_workflow/`](../backend/app/services/proposal_workflow/) — workflow transitions (intake/implementation/evaluations/recognition)
  - [`backend/app/services/proposal_service.py`](../backend/app/services/proposal_service.py) — CRUD/read/history
  - [`backend/app/services/feasibility_evaluation_service.py`](../backend/app/services/feasibility_evaluation_service.py) — lớp khả thi động (5+2N)
  - [`backend/app/services/cs_evaluation_service.py`](../backend/app/services/cs_evaluation_service.py)
  - [`backend/app/services/tct_evaluation_service.py`](../backend/app/services/tct_evaluation_service.py)
  - [`backend/app/services/report_consensus_service.py`](../backend/app/services/report_consensus_service.py)
- Cron jobs:
  - [`backend/app/jobs/sla_reminders.py`](../backend/app/jobs/sla_reminders.py) — 07:30, ngưỡng đọc bảng `sla_thresholds`
  - [`backend/app/jobs/task_sla_reminders.py`](../backend/app/jobs/task_sla_reminders.py) — 07:40 (luồng Nhiệm vụ KHCN)
  - [`backend/app/jobs/expire_supplements.py`](../backend/app/jobs/expire_supplements.py)
- Ngưỡng SLA không còn là hằng — admin sửa ở `/admin/settings` (chi tiết: [features/sla-settings.md](features/sla-settings.md)).
- Status enum: [`backend/app/schemas/proposal.py`](../backend/app/schemas/proposal.py) (`PROPOSAL_STATUSES`)
- Feature spec đi sâu từng nhánh:
  - [features/feasibility-layers.md](features/feasibility-layers.md) — vòng lớp động `5+2N` (§B.0)
  - [features/fast-track-intake.md](features/fast-track-intake.md) — lối tắt `FAST_TRACK_CS` (§A)
  - [features/domains.md](features/domains.md) — Lĩnh vực chính/phụ, nguồn tiền tố mã SKCT (§C)
  - [features/reward-approval-flow.md](features/reward-approval-flow.md) — khen thưởng cấp Cơ sở (ngoài state machine)

_Bản v2.24 (2026-10-01). Lịch sử từng bản: `git log -p -- docs/workflow-spec.md`; lý do của các thay đổi lớn nằm ở [ADR](adr/README.md)._
