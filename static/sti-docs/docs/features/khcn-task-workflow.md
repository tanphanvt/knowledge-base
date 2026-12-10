# Nhiệm vụ KHCN — Quy trình & State Machine

Tài liệu Reference cho luồng **Nhiệm vụ KHCN** (KHCN task): vòng đời một công trình nghiên cứu –
phát triển được **giao** thực hiện tại CQTCT, từ phân loại A/B/C → lập hồ sơ → thẩm định → ký hợp
đồng → triển khai → nghiệm thu → hậu kiểm.

> **Phạm vi tài liệu này:** mô tả đúng phần **đã triển khai** (đợt 1→6). Bước khen thưởng/nhân
> rộng cấp Nhiệm vụ (đợt-6, `AWARD_*`) **đã ship** — xem [§9](#9-đợt-6-khen-thưởng--nhân-rộng-đã-triển-khai).
>
> **Nguồn chân lý:** `backend/app/core/constants.py` (`TASK_STATUSES`), `backend/app/api/v1/tasks/`
> (router), `backend/app/services/task_*_service.py` (logic) + engine dùng chung
> `backend/app/services/plan_engine.py` / `report_consensus_engine.py` (KH triển khai +
> đồng thuận báo cáo, Đợt 4 A-1b). Khi code đổi, cập nhật tài liệu này.

---

## 1. Tổng quan

**Nhiệm vụ KHCN** là một thực thể **song song** với Ý tưởng (Proposal), KHÔNG phải một nhánh của nó.
Nó đại diện cho công trình KHCN được tổ chức **giao** cho một bộ phận chủ trì (BPCT) thực hiện, có
hợp đồng, có kinh phí, có nghiệm thu và hậu kiểm.

Nhiệm vụ sinh ra qua **đúng MỘT cửa**: tạo trực tiếp ở màn Nhiệm vụ — `POST /api/v1/tasks`
(tạo-là-nộp) hoặc `POST /api/v1/tasks/drafts` rồi `submit` (nháp). Cả hai đều cần ô `tasks:create`.

> **Cửa 2 «convert từ Ý tưởng» đã gỡ hẳn 2026-08-28.** Verdict `khcn` của vòng khả thi, status
> `CONVERTED_TO_TASK` bên Ý tưởng, hàm `task_service.create_task_from_proposal` và hai cột
> `tasks.{source_proposal_id,converted_by}` (kèm `uq_tasks_source_proposal_id`) đều không còn.
> Hai luồng nay tách rời hoàn toàn — đừng dựng lại.

Mã Nhiệm vụ format `{PREFIX}-{YY}-{NNN}` (vd `MON-26-001`) — tiền tố là `code_prefix` của nhóm ngành
(`WORK_CATEGORIES` ở `core/constants.py`: `MON`/`MOF`/`FLT`/`PLG`/`OSV`); số thứ tự đếm theo
`(work_category, year)` trong bảng `task_sequences`.

---

## 2. Nhiệm vụ KHCN vs Ý tưởng (Proposal)

| Khía cạnh | Ý tưởng (Proposal) | Nhiệm vụ KHCN (Task) |
|---|---|---|
| Phạm vi | CQTCT + Đơn vị (multi-tenant theo `scope`/council) | **Chỉ CQTCT** (single-scope) |
| Đánh giá đầu vào | Khả thi lớp động (5+2N) | **Phân loại A/B/C** theo kinh phí + nhóm ngành (không chấm khả thi) |
| Hồ sơ | Không | **FM05** (phiếu đề xuất) + **FM06** (thuyết minh, chỉ A/B) — versioned |
| Thẩm định hồ sơ | Không | **FM07** (7 tiêu chí Đạt/Không); A/B qua Hội đồng NV (đồng thuận), C qua BPĐM |
| Giao việc | Không | Có **hợp đồng giao NV** (NCTQ duyệt → ký) |
| Điều chỉnh kế hoạch | Sửa tự do | Mỗi điều chỉnh **phải duyệt 2 cấp** (BPĐM → NCTQ), versioned |
| Báo cáo | 1 bản ghi | **FM09** (báo cáo tổng kết) + vòng đồng thuận đội |
| Nghiệm thu | 2 cấp (Cơ sở + TCT) | **1 bước phân cấp**: HĐ NV (A/B) hoặc BPĐM (C), đính kèm biên bản offline |
| Hậu kiểm | Không | **FM10** (báo cáo hậu kiểm) |
| Khen thưởng | 5 bước (record_cs_reward → award TCT) | Đợt-6 (`AWARD_*`, 5 trạng thái) — **đã triển khai** (§9) |

Các vai trò viết tắt dùng xuyên suốt — **RBAC v6: mỗi vai là một GHẾ `(BodyType, Seat)`**, không phải mã role:

- **BPĐM** — Bộ phận đầu mối (`FOCAL_POINT/{CHAIR,SECRETARY,MEMBER}`): điều phối toàn luồng.
- **BPCT** — Bộ phận chủ trì (ghế `HEAD`/`SECRETARY`/`DEPUTY_SECRETARY` tại `lead_department_id`): lập hồ sơ, kế hoạch, báo cáo.
- **NCTQ** — Người có thẩm quyền (`EXEC_BOARD/TGD` Tổng Giám đốc · `EXEC_BOARD/PTGD` Phó TGĐ): duyệt phân loại, duyệt giao NV.
- **HĐ NV** — Hội đồng Nhiệm vụ (`COUNCIL_TASK/{CHAIR,DEPUTY_CHAIR,SECRETARY,MEMBER}`): thẩm định FM07, nghiệm thu A/B.
- **Thư ký riêng NCTQ** — `AUTHORITY_AIDE/SECRETARY`: ý kiến tham mưu, KHÔNG chặn NCTQ ký.

---

## 3. State machine — 20 trạng thái

### 3.1 Danh sách trạng thái

Nguồn: `TASK_STATUSES` trong [`backend/app/core/constants.py`](../../backend/app/core/constants.py).

| # | Status | Tên tiếng Việt | Ghi chú |
|---|---|---|---|
| 0 | `DRAFT` | Nháp | **Chỉ chủ nhân + admin thấy**; chưa sinh mã NV; lối ra duy nhất là `SUBMITTED` (hoặc xoá mềm). Chi tiết: [draft-mode.md](draft-mode.md) |
| 1 | `SUBMITTED` | Đã nộp (chờ phân loại) | Task vào đây qua `create` (tạo-là-nộp) hoặc `submit` (nộp nháp); chờ BPĐM phân loại |
| 2 | `PENDING_APPROVAL` | Chờ phê duyệt phân loại | BPĐM đã phân loại A/B/C, chờ NCTQ |
| 3 | `APPROVED` | Đã duyệt — Lập hồ sơ | NCTQ duyệt; tái dùng làm bước lập FM05/FM06 |
| 4 | `DOSSIER_VALIDATING` | Kiểm tra hợp lệ hồ sơ | BPĐM kiểm tra FM05/FM06 |
| 5 | `COUNCIL_ESTABLISHING` | Thành lập Hội đồng NV | **Chỉ A/B** — Thư ký BPĐM trình danh sách, Chủ tịch BPĐM duyệt (2026-07) |
| 6 | `APPRAISING` | Thẩm định FM07 | HĐ NV (A/B) hoặc BPĐM (C) |
| 7 | `PENDING_ASSIGNMENT` | Chờ duyệt giao NV | BPĐM forward FM07 → NCTQ |
| 8 | `CONTRACT_SIGNING` | Ký hợp đồng giao NV | NCTQ đã duyệt giao |
| 9 | `IMPLEMENTATION_PLANNING` | Lập kế hoạch triển khai | Người Thực hiện được BPCT phân công soạn KH (§3 stage PLAN) |
| 10 | `IMPLEMENTING` | Đang triển khai | Thi công; điều chỉnh KH; người Thực hiện nộp FM09 |
| 11 | `IMPLEMENTATION_CONSENSUS` | Đồng thuận & duyệt báo cáo | Đội đồng thuận FM09 → Trưởng/Thư ký BPCT duyệt final (`head_approval_status`) |
| 12 | `ACCEPTANCE` | Nghiệm thu | Đính kèm biên bản nghiệm thu |
| 13 | `NOT_APPROVED` | Không duyệt giao NV | **Terminal** — NCTQ từ chối giao NV |
| 14 | `POST_AUDIT` | Hậu kiểm (FM10) | BPĐM điền FM10 |
| 15 | `REWARD_PROPOSAL` | Đề xuất khen thưởng | Đích của đợt-5; đợt-6 tiếp tục từ đây (FM11) |
| 16 | `AWARD_REVIEWING` | Chấm Giải thưởng (FM12) | FM11 đã nộp → **HĐ Nhiệm vụ** (A/B) hoặc BPĐM (C) chấm /100 |
| 17 | `AWARD_GRANTING` | Chờ trao giải | Thư ký HĐ chốt "đủ điều kiện" → set `award_type` ngay → chờ QĐ trao |
| 18 | `AWARD_COMPLETED` | Hoàn tất trao giải | Đã trao giải (QĐ + mức thưởng); còn bước Đóng |
| 19 | `CLOSED` | Đã đóng | **Terminal** — đủ 2 mục hồ sơ kết thúc; đóng rồi thì khoá ghi (G2) |

> Thứ tự đánh số theo `TASK_STATUSES` trong code (base 15 `SUBMITTED..REWARD_PROPOSAL` + 3 `AWARD_*` + `CLOSED`). Trạng thái dừng: **`NOT_APPROVED`** (từ chối giao, không resubmit) và **`CLOSED`**. `AWARD_COMPLETED` **không còn** là terminal — sau khi trao giải vẫn phải đóng Nhiệm vụ.
>
> **2026-08-17 — bước `AWARD_RECOGNIZING` (TGĐ công nhận xếp loại) đã GỠ HẲN.** Xếp loại là hàm của điểm FM12 theo ngưỡng cố định, không phải phán quyết; `conclude_review(ELIGIBLE)` ghi luôn `award_type` rồi đi thẳng `AWARD_GRANTING`. WHY đầy đủ: [ADR-0015](../adr/0015-nhiem-vu-khcn-rut-gon-vong-giai-thuong.md).

### 3.2 Sơ đồ

```mermaid
stateDiagram-v2
    [*] --> DRAFT: create_task_draft (lưu nháp)
    [*] --> SUBMITTED: tạo mới (tạo-là-nộp)
    DRAFT --> SUBMITTED: submit (sinh mã NV)

    SUBMITTED --> PENDING_APPROVAL: classify (BPĐM)
    PENDING_APPROVAL --> APPROVED: approve (NCTQ)
    PENDING_APPROVAL --> SUBMITTED: reject (NCTQ) / withdraw (BPĐM)

    APPROVED --> APPROVED: lưu nháp FM05/FM06 (người Thực hiện)
    APPROVED --> DOSSIER_VALIDATING: phê duyệt hồ sơ (Trưởng BPCT)
    DOSSIER_VALIDATING --> APPROVED: request-supplement (BPĐM)
    DOSSIER_VALIDATING --> APPRAISING: validate (BPĐM) — nhóm C / A·B đã có HĐ
    DOSSIER_VALIDATING --> COUNCIL_ESTABLISHING: validate (BPĐM) — nhóm A/B chưa có HĐ
    COUNCIL_ESTABLISHING --> COUNCIL_ESTABLISHING: trình / từ chối danh sách HĐ
    COUNCIL_ESTABLISHING --> APPRAISING: approve-council (Chủ tịch BPĐM)

    APPRAISING --> APPRAISING: lập/đồng thuận FM07 (HĐ NV / BPĐM)
    APPRAISING --> PENDING_ASSIGNMENT: forward-assignment (BPĐM)
    PENDING_ASSIGNMENT --> APPRAISING: withdraw-assignment (BPĐM)
    PENDING_ASSIGNMENT --> CONTRACT_SIGNING: approve-assignment (NCTQ)
    PENDING_ASSIGNMENT --> APPROVED: request-supplement (NCTQ)
    PENDING_ASSIGNMENT --> NOT_APPROVED: reject-assignment (NCTQ)

    CONTRACT_SIGNING --> IMPLEMENTATION_PLANNING: sign-contract (BPĐM)
    IMPLEMENTATION_PLANNING --> IMPLEMENTING: submit plan (người Thực hiện được phân công)

    IMPLEMENTING --> IMPLEMENTING: điều chỉnh KH 2 cấp (BPCT → BPĐM → NCTQ)
    IMPLEMENTING --> IMPLEMENTATION_CONSENSUS: submit report (người Thực hiện) — mọi trường hợp
    IMPLEMENTATION_CONSENSUS --> ACCEPTANCE: Trưởng/Thư ký BPCT duyệt báo cáo final (head-approve)
    IMPLEMENTATION_CONSENSUS --> IMPLEMENTING: reject / withdraw / head-reject

    ACCEPTANCE --> POST_AUDIT: close acceptance (HĐ NV / BPĐM)
    POST_AUDIT --> POST_AUDIT: lưu nháp FM10 (BPĐM)
    POST_AUDIT --> POST_AUDIT: ghi Quyết toán / Thanh lý (tới AWARD_COMPLETED)
    POST_AUDIT --> REWARD_PROPOSAL: submit FM10 (BPĐM)

    NOT_APPROVED --> [*]

    REWARD_PROPOSAL --> AWARD_REVIEWING: submit FM11 (BPĐM)
    REWARD_PROPOSAL --> REWARD_PROPOSAL: decline award — reversible (BPĐM)
    REWARD_PROPOSAL --> CLOSED: close_task — nhánh đã từ chối khen thưởng (BPĐM)
    AWARD_REVIEWING --> AWARD_GRANTING: conclude ELIGIBLE (Thư ký HĐ Nhiệm vụ) — set award_type luôn
    AWARD_REVIEWING --> REWARD_PROPOSAL: conclude NOT_ELIGIBLE
    AWARD_GRANTING --> AWARD_COMPLETED: grant — QĐ + mức thưởng (BPĐM)
    AWARD_COMPLETED --> CLOSED: close_task — đủ 2 mục hồ sơ kết thúc (BPĐM)
    CLOSED --> [*]
```

### 3.3 Bảng chuyển trạng thái

`Method` = method trong service tương ứng; `Quyền` = `require_permission(...)` ở router (xem [§5](#5-api-endpoints)).

| From | To | Method (service) | Quyền | Điều kiện / Side-effect chính |
|---|---|---|---|---|
| *(∅ khởi tạo)* | SUBMITTED | `create` | `tasks:create` | Vào thẳng SUBMITTED; sinh mã NV; notify BPĐM |
| *(∅ khởi tạo)* | DRAFT | `create_task_draft` | `tasks:create` | Chỉ cần tên; **không** sinh mã, **không** notify |
| DRAFT | SUBMITTED | `submit_task` | `tasks:create` | Kiểm đủ trường (đúng bằng `TaskCreate`); **sinh mã NV tại đây**; đóng dấu `submitted_at`; notify BPĐM |
| SUBMITTED | PENDING_APPROVAL | `classify` | `tasks:classify` | Tạo `TaskClassification` (snapshot A/B/C) + `bpdm_opinion` (tuỳ chọn); notify NCTQ. Bộ phận chủ trì: Ban · Phòng · Đơn vị (`TASK_LEAD_DEPT_TYPES`; picker đọc cờ `task_lead` — KT-28/KT-30) |
| PENDING_APPROVAL | APPROVED | `approve` | `tasks:approve` | Set `lead_department_id`; notify BPCT |
| PENDING_APPROVAL | SUBMITTED | `reject` | `tasks:approve` | Bắt buộc lý do |
| PENDING_APPROVAL | SUBMITTED | `withdraw` | `tasks:classify` | BPĐM thu hồi |
| APPROVED | DOSSIER_VALIDATING | `review_dossier_approve` (APPROVE) | `tasks:approve_dossier` + `assert_lead_head` | **Trưởng Bộ phận chủ trì**, cố định theo cơ cấu (2026-08-17 — không còn picker «Người phê duyệt»). Ô neo `dept` một mình KHÔNG đủ (quét cả `department_id` lẫn cây con) → `assert_lead_head` là thành phần bắt buộc. FM05 đủ (A/B thêm FM06 + ≥1 rủi ro) |
| DOSSIER_VALIDATING | APPROVED | `request_dossier_supplement` | `tasks:validate_dossier` | Bắt buộc lý do; **copy-on-write** hồ sơ version mới |
| DOSSIER_VALIDATING | COUNCIL_ESTABLISHING | `validate_dossier` | `tasks:validate_dossier` | Nhóm A/B **chưa** có HĐ `APPROVED`; đóng băng vòng FM07 cũ (nếu có) |
| DOSSIER_VALIDATING | APPRAISING | `validate_dossier` | `tasks:validate_dossier` | Nhóm C — hoặc A/B đã có HĐ `APPROVED` (vòng bổ sung); đóng băng vòng FM07 cũ |
| COUNCIL_ESTABLISHING | APPRAISING | `approve_council` | `tasks:review_council` | Chỉ **Chủ tịch BPĐM đương nhiệm** (ghế `FOCAL_POINT/CHAIR`) |
| APPRAISING | PENDING_ASSIGNMENT | `forward_assignment` | `tasks:forward_assignment` | FM07 đã `finalized`; chỉ định NCTQ |
| PENDING_ASSIGNMENT | APPRAISING | `withdraw_assignment` | `tasks:forward_assignment` | Phiếu giao đang PENDING |
| PENDING_ASSIGNMENT | CONTRACT_SIGNING | `approve_assignment` | `tasks:approve_assignment` | NCTQ duyệt giao |
| PENDING_ASSIGNMENT | APPROVED | `request_assignment_supplement` | `tasks:approve_assignment` | Bắt buộc lý do; mở lại vòng FM05/06/07 |
| PENDING_ASSIGNMENT | NOT_APPROVED | `reject_assignment` | `tasks:approve_assignment` | **Terminal**; bắt buộc lý do |
| CONTRACT_SIGNING | IMPLEMENTATION_PLANNING | `sign_contract` | `tasks:sign_contract` | ≥1 đính kèm `kind=CONTRACT`; ghi `contract_signed_at` (`TaskImplementation` v1 tạo ở lần `PUT /implementation/plan` đầu tiên) |
| IMPLEMENTATION_PLANNING | IMPLEMENTING | `submit_plan` | `tasks:read` (per-task = người Thực hiện được phân công / admin) | Kế hoạch đủ (phases/tasks/budget/kpis); §3 stage PLAN |
| IMPLEMENTING | IMPLEMENTATION_CONSENSUS | `submit_report` (người Thực hiện) | `tasks:read` (per-task = executor / admin) | Mọi trường hợp (bỏ shortcut solo→ACCEPTANCE); set `head_approval_status=PENDING`; team>1 tạo phiếu đồng thuận |
| IMPLEMENTATION_CONSENSUS | ACCEPTANCE | `head_approve` (Trưởng/Thư ký BPCT) | `tasks:manage_implementation` | Đội đã đồng thuận (hoặc solo) → Trưởng Ban duyệt báo cáo final |
| IMPLEMENTATION_CONSENSUS | IMPLEMENTING | `reject` (thành viên) / `withdraw` (executor·BPCT) / `head_reject` (BPCT) | `tasks:read` / `tasks:manage_implementation` | Hard-delete phiếu; report FM09 GIỮ lại (form nộp lại điền sẵn), thôi chờ Trưởng duyệt |
| ACCEPTANCE | POST_AUDIT | `close_acceptance` | `tasks:close_acceptance` | ≥1 đính kèm biên bản nghiệm thu |
| POST_AUDIT | REWARD_PROPOSAL | `submit_post_audit` | `tasks:post_audit` | FM10 đủ (kỳ hậu kiểm + khuyến nghị) |
| REWARD_PROPOSAL | AWARD_REVIEWING | `submit_proposal` (FM11) | `tasks:propose_award` | `commitment_confirmed` + ≥1 minh chứng `AWARD_PROPOSAL` + có uỷ viên HĐ; seed scorecard `PENDING` |
| REWARD_PROPOSAL | REWARD_PROPOSAL | `decline_award` | `tasks:decline_award` | BPĐM "không đề xuất" — **reversible** (set `award_declined_at`) |
| AWARD_REVIEWING | AWARD_GRANTING | `conclude_review` (ELIGIBLE) | `tasks:conclude_award_review` | Thư ký **HĐ Nhiệm vụ** (A/B) hoặc BPĐM (C). Đủ quorum ⌈2/3⌉ uỷ viên + `final_avg_score` ≥ 51; **set luôn** `award_type`/`recognized_at`/`recognized_by` rồi đi thẳng — không còn bước TGĐ công nhận |
| AWARD_REVIEWING | REWARD_PROPOSAL | `conclude_review` (NOT_ELIGIBLE) | `tasks:conclude_award_review` | `final_avg_score` < 51 → quay lại đề xuất |
| AWARD_GRANTING | AWARD_COMPLETED | `grant` | `tasks:grant_award` | ≥1 file `AWARD_DECISION`; server tự điền `award_amount_vnd` = `award_amount_vnd(SK_AWARD_BANDS, type, điểm FM12)` — nội suy theo điểm, dùng CHUNG bảng dải với Sáng kiến cấp TCT |
| AWARD_COMPLETED | CLOSED | `close_task` | `tasks:close_task` | Đủ **2** mục hồ sơ kết thúc (Quyết toán + Thanh lý), thiếu thì 422 nêu đích danh; **Terminal** |
| REWARD_PROPOSAL | CLOSED | `close_task` | `tasks:close_task` | Nhánh đã `decline_award` (`award_declined_at != NULL`) — không đi tiếp Giải thưởng thì vẫn phải đóng được; cùng điều kiện 2 mục |

**Self-loop (giữ nguyên status):**

- `APPROVED → APPROVED`: **vòng phân công lập hồ sơ** (§2.2 2026-07, sửa 2026-08-17). Trưởng/Thư ký BPCT `upsert_dossier` (phân công **2 vai** Thực hiện/Kiểm tra — `task_assignments`, CHECK còn `('EXECUTOR','CHECKER')`); người **Thực hiện** `save_dossier` (soạn FM05/06) rồi `submit_dossier_for_check` (DRAFTING→CHECKING); người **Kiểm tra** `review_dossier_check` (Đạt→APPROVING / Trả lại→DRAFTING); **Trưởng Bộ phận chủ trì** `review_dossier_approve` (APPROVE→nộp / Trả lại→DRAFTING) — không phân công, đến từ cơ cấu. Guard **G1**: Trưởng BPCT **không** xếp được vào 2 vai kia (soạn/kiểm mà cũng duyệt thì bốn mắt còn hai). Sub-state ở `task_dossiers.review_stage`; assignee có thể ngoài BPCT (read-scope/comment/pending có nhánh riêng).
- `COUNCIL_ESTABLISHING → COUNCIL_ESTABLISHING`: Thư ký BPĐM trình/trình lại danh sách (`propose`); Chủ tịch BPĐM từ chối (`reject` — ghi 1 dòng history `from == to` kèm lý do, task ở lại bước này).
- `APPRAISING → APPRAISING`: lập/mở đồng thuận/bỏ phiếu/chốt FM07 (`save_appraisal`, `open_appraisal_consensus`, `vote_appraisal`, `submit_appraisal_c`).
- `IMPLEMENTING → IMPLEMENTING`: cả vòng điều chỉnh kế hoạch 2 cấp (`start/save/submit/withdraw/approve-bpdm/approve-nctq/reject` adjustment).
- `POST_AUDIT → POST_AUDIT`: lưu nháp FM10 (`save_post_audit`).
- `AWARD_REVIEWING → AWARD_REVIEWING`: uỷ viên **HĐ Nhiệm vụ** (Chủ tịch/Phó/Uỷ viên của chính task — **không** Thư ký, để Thư ký không tự chấm rồi tự chốt) chấm theo mẫu FM04c — 3 tiêu chí 30/40/30, tổng /100 server tính (`submit_score`, POST `/award/score`). Nhóm C không có hội đồng → BPĐM vừa chấm vừa chốt.
- `POST_AUDIT` … `AWARD_COMPLETED` (`CLOSURE_STATUSES` — KHÔNG gồm `ACCEPTANCE`, ghi sớm trả 409
  `TASK_NOT_CLOSURE_PHASE`): ghi **2** mục đính kèm closure (Quyết toán / Thanh lý) như **annotation** — ghi 1 dòng `task_status_history` `from == to`, giữ nguyên status. `CLOSED` **cố ý vắng mặt** trong `CLOSURE_STATUSES` (G2): đóng rồi thì hồ sơ kết thúc khoá lại.

---

## 4. Các đợt tính năng (1→6)

| Đợt | Phạm vi | Trạng thái thêm | Bảng/khái niệm chính |
|---|---|---|---|
| **1** | Nền: tạo trực tiếp *(cửa «convert từ Ý tưởng» gỡ 2026-08-28)*; sinh mã `{PREFIX}-{YY}-{NNN}`; điểm đầu mối | `DRAFT` *(gỡ 2026-07-04, khôi phục 2026-08-09 qua cửa riêng `create_task_draft` — [draft-mode.md](draft-mode.md))* | `tasks`, `task_sequences` |
| **2** | Phân loại A/B/C + phê duyệt NCTQ | `SUBMITTED`, `PENDING_APPROVAL`, `APPROVED` | `task_classifications`, `task_approvals` |
| **3** | Lập hồ sơ FM05/FM06 (phân công + kiểm duyệt) + kiểm tra hợp lệ | `DOSSIER_VALIDATING`, `APPRAISING` | `task_dossiers` (+ `review_stage`), `task_dossier_risks` (versioned), `task_assignments` |
| **4** | Thẩm định FM07 + duyệt giao + ký HĐ + triển khai + báo cáo | `PENDING_ASSIGNMENT`, `CONTRACT_SIGNING`, `IMPLEMENTATION_PLANNING`, `IMPLEMENTING`, `IMPLEMENTATION_CONSENSUS`, `ACCEPTANCE`, `NOT_APPROVED` | `task_council_members`, `task_appraisals`, `task_appraisal_approvals`, `task_assignment_approvals`, `task_implementation*` |
| **5** | Điều chỉnh KH 2 cấp + nghiệm thu phân cấp + hậu kiểm FM10 + 2 mục đính kèm | `POST_AUDIT`, `REWARD_PROPOSAL` | `task_plan_adjustments`, `task_post_audits`, `task_post_audit_metrics` |
| **6** | Giải thưởng NV: FM11 đề xuất → chấm **HĐ Nhiệm vụ** theo FM04c (/100) → trao giải → đóng NV (§9) | `AWARD_REVIEWING`, `AWARD_GRANTING`, `AWARD_COMPLETED`, `CLOSED` | `task_award_proposals`, `task_award_rounds`, `task_award_scorecards` |

Design spec chi tiết (WHY) theo đợt — `2026-06-23` (phân loại) · `2026-06-24` (hồ sơ) ·
`2026-06-25` (thẩm định/giao/triển khai) · `2026-06-26` (điều chỉnh/nghiệm thu/hậu kiểm) ·
`2026-06-27` (giải thưởng) — đã dọn khỏi repo (xem git history); WHY chính đọng ở §8.

---

## 5. API endpoints

Tất cả dưới prefix `/api/v1/tasks`. Nguồn: [`backend/app/api/v1/tasks/`](../../backend/app/api/v1/tasks/).
Mutation đều rate-limit `30/minute` theo user; response bọc `ApiResponse[...]`.

### CRUD + danh mục

| Method | Path | Quyền | Mục đích |
|---|---|---|---|
| POST | `/` | `tasks:create` | Tạo Nhiệm vụ |
| POST | `/drafts` | `tasks:create` | Lưu nháp — chỉ cần tên, chưa sinh mã |
| GET | `/` | `tasks:read` | Danh sách (row-scope theo role) — filter `status`, `department_id`, `q` |
| GET | `/{id}` | `tasks:read` | Chi tiết |
| PATCH | `/{id}` | `tasks:update_own` | Người tạo sửa khi còn `DRAFT`/`SUBMITTED` (trước khi phân loại) |
| DELETE | `/{id}` | `tasks:delete_own` | Xoá mềm khi `DRAFT`/`SUBMITTED`; người tạo hoặc admin (nháp của người khác → 404; người khác → 403 `TASK_NOT_OWNER`; đã phân loại → 403 `TASK_NOT_SUBMITTED`) |
| GET | `/work-categories` | (auth) | Danh mục nhóm ngành + ngưỡng A/B/C |
| GET | `/approver-options` | `tasks:classify` | Slim list TGĐ/PTGĐ active (picker) |
| GET | `/{id}/history` | `tasks:read` | Lịch sử chuyển trạng thái |

### Workflow sơ cấp (đợt 2)

| Method | Path | Quyền |
|---|---|---|
| POST | `/{id}/submit` | `tasks:create` |
| POST | `/{id}/classify` | `tasks:classify` |
| POST | `/{id}/approve` | `tasks:approve` |
| POST | `/{id}/reject` | `tasks:approve` |
| POST | `/{id}/withdraw` | `tasks:classify` |

### Hồ sơ FM05/FM06 (đợt 3 · phân công §2.2 2026-07)

Vòng Soạn→Kiểm tra→Phê duyệt trong `APPROVED`. `POST /dossier/submit` cũ **đã bỏ** —
nộp hồ sơ = bước `/dossier/approve` (APPROVE). Router: GET/PUT `/dossier` = `tasks:read` (service
chặn theo ghế trong `task_assignments`); ba bước Soạn → Kiểm → Duyệt đòi ô riêng (bảng dưới).
Phân công **chốt khi hồ sơ rời bước Soạn** (`review_stage` ∈ CHECKING/APPROVING → `can_assign=false`,
`upsert_dossier` raise 409 `TASK_ASSIGNMENT_LOCKED`); admin là van xả. Trả lại về DRAFTING → mở lại.
Picker chọn người dùng `UserPicker` chung (nguồn `/users/active`, cây Khối → Ban/Đơn vị → Phòng
dựng ở `buildMemberTree` — cùng luật với hộp «Thêm thành viên»; đơn vị ngoài cây như HĐQT là nhóm
riêng trước «Chưa gán đơn vị»).

| Method | Path | Quyền |
|---|---|---|
| GET | `/{id}/dossier` | `tasks:read` |
| PUT | `/{id}/dossier/assignment` | `tasks:draft_dossier` |
| PUT | `/{id}/dossier` | `tasks:read` |
| POST | `/{id}/dossier/submit-for-check` | `tasks:execute_dossier` (ghế Thực hiện) |
| POST | `/{id}/dossier/check` | `tasks:check_dossier` (ghế Kiểm tra) |
| POST | `/{id}/dossier/approve` | `tasks:approve_dossier` + `assert_lead_head` (Trưởng Bộ phận chủ trì) |
| POST | `/{id}/dossier/request-supplement` | `tasks:validate_dossier` |
| POST | `/{id}/dossier/validate` | `tasks:validate_dossier` |

### Thành lập Hội đồng NV (bước `COUNCIL_ESTABLISHING`, A/B — 2026-07)

`GET`/`propose`/`approve`/`reject` đều trả **`TaskCouncilStateRead`** = `{ council, can_propose,
can_approve, award_quorum_ratio }` — FE gate nút bằng 2 cờ này, KHÔNG suy từ role. `propose`
**không nhận** `approver_id`: server tự lấy Chủ tịch BPĐM đương nhiệm (409 `TASK_BPDM_NO_CHAIR`
nếu ghế trống). `award_quorum_ratio` là `TASK_AWARD_QUORUM_RATIO`: roster đang soạn chưa có vòng
chấm nên chưa có `quorum_required`, trang `/tasks/:id/council` nhân tỷ lệ này với số người chấm
(Hội đồng trừ Thư ký) để báo trước mốc quorum FM12 — FE KHÔNG giữ ⌈2/3⌉ (MA-60).

| Method | Path | Quyền | Ghi chú |
|---|---|---|---|
| GET | `/{id}/council` | `tasks:read` | Council + 2 cờ quyền + tỷ lệ quorum FM12 (nuôi tab Bên liên quan + gate FE) |
| GET | `/{id}/council-member-options` | `tasks:propose_council` | Ứng viên + cờ khóa Điều 18 |
| POST | `/{id}/council/propose` | `tasks:propose_council` | Chỉ **Thư ký BPĐM** (403 `TASK_NOT_BPDM_SECRETARY`); trình lại được khi chưa duyệt |
| POST | `/{id}/council/approve` | `tasks:review_council` | Chỉ **Chủ tịch BPĐM** (403 `TASK_NOT_BPDM_CHAIR`) → `APPRAISING` |
| POST | `/{id}/council/reject` | `tasks:review_council` | Bắt buộc lý do; task ở lại `COUNCIL_ESTABLISHING` |
| PATCH | `/{id}/council/members` | `councils:manage` | Van admin thay **toàn bộ** danh sách HĐ đã duyệt (thân là mảng trần; HĐ chưa duyệt → 409). FE: nút «Sửa thành phần Hội đồng NV» ở cột action Chi tiết ([TaskCouncilAdminEdit](../../frontend/src/features/tasks/components/TaskCouncilAdminEdit.tsx)), ẩn ở hồ sơ kết thúc — lối ra của `reopen_blocked_reason` |

### Thẩm định FM07 + giao NV + hợp đồng (đợt 4)

| Method | Path | Quyền |
|---|---|---|
| GET | `/{id}/appraisal` | `tasks:read` (`consensus.members`: tên đọc theo chính lá phiếu; `member_role` là ghế hiện tại, `null` = đã rời HĐ mà phiếu còn chờ mở lại vòng — FE ghi «Đã rời HĐ») |
| PUT | `/{id}/appraisal` | `tasks:appraise` |
| POST | `/{id}/appraisal/open-consensus` | `tasks:appraise` (vòng đang mở → 409, trừ admin và vòng kẹt: cờ `consensus.can_reopen`; HĐ không có đúng một Chủ tịch đang hoạt động → không có nút, `consensus.reopen_blocked_reason` nói vì sao) |
| POST | `/{id}/appraisal/vote` | `tasks:appraise_vote` |
| POST | `/{id}/appraisal/submit` | `tasks:appraise` |
| GET | `/{id}/assignment` | `tasks:read` |
| POST | `/{id}/forward-assignment` | `tasks:forward_assignment` |
| POST | `/{id}/withdraw-assignment` | `tasks:forward_assignment` |
| POST | `/{id}/approve-assignment` | `tasks:approve_assignment` |
| POST | `/{id}/request-assignment-supplement` | `tasks:approve_assignment` |
| POST | `/{id}/reject-assignment` | `tasks:approve_assignment` |
| POST | `/{id}/sign-contract` | `tasks:sign_contract` |

### Triển khai + báo cáo (đợt 4)

| Method | Path | Quyền |
|---|---|---|
| GET | `/{id}/implementation/plan` | `tasks:read` |
| PUT | `/{id}/implementation/plan` | `tasks:read` (per-task = executor PLANNING / lead-dept IMPLEMENTING / admin) |
| POST | `/{id}/implementation/plan/submit` | `tasks:read` (per-task = executor được phân công / admin) |
| GET | `/{id}/implementation/assignment` | `tasks:read` — §3: người Thực hiện lập KH hiện hành + cờ can_assign/is_executor |
| PUT | `/{id}/implementation/assignment` | `tasks:manage_implementation` — Trưởng/Thư ký BPCT phân công executor (stage PLAN) |
| GET | `/{id}/implementation/report/state` | `tasks:read` (+ `head_approval_status`/`head_decided_at`) |
| POST | `/{id}/implementation/report/submit` | `tasks:read` (per-task = executor / admin) |
| POST | `/{id}/implementation/report/approve` | `tasks:read` (gate = là thành viên) |
| POST | `/{id}/implementation/report/reject` | `tasks:read` (gate = là thành viên) |
| POST | `/{id}/implementation/report/withdraw` | `tasks:read` (per-task = executor·BPCT / admin) |
| POST | `/{id}/implementation/report/head-approve` | `tasks:manage_implementation` — §3: Trưởng/Thư ký BPCT duyệt final → ACCEPTANCE |
| POST | `/{id}/implementation/report/head-reject` | `tasks:manage_implementation` — §3: từ chối → IMPLEMENTING (kèm lý do) |

### Điều chỉnh kế hoạch 2 cấp (đợt 5)

| Method | Path | Quyền |
|---|---|---|
| GET | `/{id}/plan-adjustment` | `tasks:read` |
| POST | `/{id}/plan-adjustment/start` | `tasks:adjust_plan` |
| PUT | `/{id}/plan-adjustment/plan` | `tasks:adjust_plan` |
| POST | `/{id}/plan-adjustment/submit` | `tasks:adjust_plan` |
| POST | `/{id}/plan-adjustment/withdraw` | `tasks:adjust_plan` |
| POST | `/{id}/plan-adjustment/approve-bpdm` | `tasks:review_plan_adjustment` |
| POST | `/{id}/plan-adjustment/approve-nctq` | `tasks:review_plan_adjustment` |
| POST | `/{id}/plan-adjustment/reject` | `tasks:review_plan_adjustment` |

### Nghiệm thu + hậu kiểm + closure (đợt 5)

| Method | Path | Quyền |
|---|---|---|
| POST | `/{id}/acceptance/close` | `tasks:close_acceptance` |
| GET | `/{id}/post-audit` | `tasks:read` |
| PUT | `/{id}/post-audit` | `tasks:post_audit` |
| POST | `/{id}/post-audit/submit` | `tasks:post_audit` |
| POST | `/{id}/closure/budget-settlement` | `tasks:record_closure` + `can_record_closure` (admin · BPĐM · Trưởng/Thư ký/Thư ký phụ CHÍNH BPCT) |
| POST | `/{id}/closure/contract-liquidation` | `tasks:record_closure` + `can_record_closure` |
| POST | `/{id}/close` | `tasks:close_task` |

### Đính kèm (signed upload flow)

| Method | Path | Quyền |
|---|---|---|
| POST | `/{id}/attachments/signed-url` | `attachments:create` (service: trạng thái × loại tệp × vai trò) |
| POST | `/{id}/attachments` | `attachments:create` — confirm upload |
| GET | `/{id}/attachments` | `attachments:read` (read-scope) |
| GET | `/{id}/attachments/{aid}/download` | `attachments:read` (read-scope) |
| DELETE | `/{id}/attachments/{aid}` | `attachments:delete` (cùng luật tải lên: trạng thái × loại tệp × vai trò — không xét ai đã tải) |

> **2026-08-25:** mục «06 · Tài liệu đính kèm» của màn Kế hoạch triển khai nay upload thật, mượn
> `kind=OTHER` (kind này đã có trong CHECK constraint lẫn pattern schema nhưng chưa nhánh authz nào
> cho ghi → mọi upload trước đó rơi xuống `_wrong_status`, nên nối vào không cần migration và không
> giẫm dữ liệu cũ). Cửa: status ∈ `{IMPLEMENTATION_PLANNING, IMPLEMENTING}` (mirror
> `task_implementation_plan_service.EDITABLE_STATUSES`), người ghi = Trưởng/Thư ký Bộ phận chủ trì ∪
> người Thực hiện được phân công lập kế hoạch (admin là sàn). Quota 5 tệp đếm RIÊNG theo kind — trigger
> DB chỉ phủ `DOSSIER`, nên chốt chặn thật cho `OTHER` nằm ở `confirm_upload`, cùng transaction với
> INSERT và sau `pg_advisory_xact_lock`.

> Đợt 2026-07 (điểm 4): ở `APPRAISING` đính kèm thêm `kind=APPRAISAL_REPORT` (báo cáo thẩm định) +
> `APPRAISAL_MINUTES` (biên bản họp Hội đồng) cho FM07 — A/B: Thư ký HĐ NV hoặc BPĐM; C: chỉ BPĐM.
> Chỉ thêm/xoá được **khi phiếu còn đang soạn**: mở vòng đồng thuận hoặc đã chốt → 409
> `TASK_APPRAISAL_LOCKED` (admin KHÔNG miễn — khoá theo state, khớp `save_appraisal`); uỷ viên từ chối
> đồng thuận thì `consensus_opened_at` về `NULL` → mở lại. Ngược lại, nộp FM07 (`submit_appraisal_c` /
> `open_appraisal_consensus`) yêu cầu **≥1 tệp** trong 2 kind, thiếu → 422 `TASK_APPRAISAL_NO_ATTACHMENT`.

> Quản lý roster Hội đồng NV không nằm ở router `tasks` mà ở `admin` —
> xem [admin-ia.md](admin-ia.md).

---

## 6. Mô hình dữ liệu

Tất cả bảng có prefix `task_`. Cột tiền tệ là `BigInteger` (VND), thời gian là `TIMESTAMPTZ`.

| Bảng | Vai trò | Xoá |
|---|---|---|
| `tasks` | Bản ghi gốc + metadata + 2 mục đính kèm closure + `status_changed_at` (đồng hồ SLA) | soft |
| `task_sequences` | Đếm mã `{PREFIX}-{YY}-{NNN}` theo `(work_category, year)` | hard (seed) |
| `task_classifications` | Phân loại A/B/C (versioned, `is_current`) | hard (append-only) |
| `task_approvals` | Quyết định NCTQ duyệt phân loại | hard |
| `task_dossiers` + `task_dossier_risks` | Hồ sơ FM05/FM06 (versioned copy-on-write) | hard (versioned) |
| `task_council_members` | Roster Hội đồng NV (CHAIR/SECRETARY/MEMBER) | hard (junction) |
| `body_members` (`body_type='FOCAL_POINT'`) | Ghế trong BPĐM: `CHAIR`/`SECRETARY`/`MEMBER` — Chủ tịch/Thư ký tối đa 1 người active (partial-unique `uq_body_members_singleton`), một người ≤1 ghế/nhóm (`uq_body_members_user`). Roster này CHÍNH LÀ ghế RBAC v6: ghế `CHAIR` có `review_council`, ghế `SECRETARY` có `propose_council` | hard (toggle `is_active`, trả ghế về `MEMBER`) |
| `task_appraisals` | FM07 (versioned, 7 tiêu chí) | hard (versioned) |
| `task_appraisal_approvals` | Vòng đồng thuận FM07 (A/B) | hard |
| `task_assignment_approvals` | NCTQ duyệt giao NV | hard |
| `task_implementations` (+ `_phases/_tasks/_budget_items/_kpis/_risks`) | Kế hoạch triển khai (versioned, `is_current`) | soft (cascade) |
| `task_implementation_team_members` | Đội triển khai | hard (junction) |
| `task_implementation_reports` | FM09 báo cáo tổng kết (+ `head_approval_status`/`head_decided_by`/`head_decided_at` — §3 duyệt final) | hard (append-only) |
| `task_implementation_report_approvals` | Vòng đồng thuận báo cáo | hard |
| `task_plan_adjustments` | Vòng điều chỉnh KH 2 cấp | hard (DRAFT hard-delete) |
| `task_post_audits` + `task_post_audit_metrics` | FM10 hậu kiểm | hard |
| `task_attachments` | Đính kèm theo `kind` | soft |
| `task_status_history` | Lịch sử chuyển trạng thái (kể cả annotation `from==to`) | hard (append-only) |
| `task_advisory_notes` | Ý kiến tham mưu của Thư ký riêng NCTQ (§7 "Nhịp tham mưu") | hard (CASCADE theo task) |
| `user_secretaries` | Quan hệ NCTQ ↔ Thư ký riêng (N–N, không prefix `task_`) | hard (vết ở audit log) |

---

## 7. Khái niệm đặc biệt

### Phân loại A/B/C

Sinh tự động từ `budget_vnd` + nhóm ngành (`WORK_CATEGORIES` — 5 nhóm, mỗi nhóm có `threshold_c_vnd`,
`threshold_b_vnd`). Mức đầu tư ≤ ngưỡng C → loại C; ≤ ngưỡng B → loại B; còn lại → loại A.
**FM06 (thuyết minh)** chỉ bắt buộc cho A/B; **C** chỉ cần FM05. **Thẩm định FM07** A/B qua Hội đồng
NV (đồng thuận nhiều phiếu), C do BPĐM tự lập.

Kết quả là **SNAPSHOT** của phiếu BPĐM (`task_classifications`, kèm ngưỡng của lúc phân loại). Mọi
cửa đọc nó qua `services/_task_classification.py`: thiếu phiếu thì trả `None`, cửa nào cần mặc định
«C» tự nói ở chỗ gọi. Payload chi tiết mang `TaskRead.classification` để FE khỏi suy lại từ kinh phí
theo ngưỡng hiện tại — ngưỡng đổi, hoặc hồ sơ import mang ngưỡng lịch sử, là hồ sơ A/B đang chạy hiện
thành C và mất nút thẩm định (KT-27). FE chỉ suy **dự kiến** khi chưa có phiếu, ở bước Phân loại.

### FM05 → FM10

| Form | Tên | Khi nào | Ai lập |
|---|---|---|---|
| FM05 | Phiếu đề xuất Nhiệm vụ | `APPROVED` (lập hồ sơ) | BPCT |
| FM06 | Thuyết minh (**9** mục + ma trận rủi ro) — chỉ A/B; mục 10 «Kế hoạch hậu kiểm» thêm 2026-08-17 | `APPROVED` | BPCT |
| FM07 | Phiếu thẩm định (7 tiêu chí Đạt/Không) — kèm đính kèm `APPRAISAL_REPORT`/`APPRAISAL_MINUTES` | `APPRAISING` | HĐ NV (A/B) / BPĐM (C) |
| FM09 | Báo cáo tổng kết Nhiệm vụ (**8** mục — mục 7 «Kiến nghị & phương án khai thác» tách khỏi mục 8 «Kết luận» 2026-08-17) + đính kèm `REPORT` | `IMPLEMENTING` → nghiệm thu | BPCT |
| FM10 | Báo cáo hậu kiểm | `POST_AUDIT` | BPĐM |

7 tiêu chí FM07 (cột `c1..c7` của `task_appraisals`): định hướng chiến lược, cơ sở khoa học, tính
khả thi, mục tiêu/sản phẩm, giá trị đầu ra, dự toán hợp lý, kiểm soát rủi ro. Kết luận FM07 là
**khuyến nghị** — quyết định ràng buộc do NCTQ ra ở bước duyệt giao NV.

### Copy-on-write versioning

Áp dụng cho `task_dossiers`, `task_appraisals`, `task_implementations`. Mỗi bảng có `version` +
`is_current` (partial-unique: chỉ 1 row `is_current=true` mỗi `task_id`). Khi mở lại để sửa:

1. `UPDATE ... SET is_current = false` cho bản hiện tại, rồi **`await db.flush()`**.
2. **Sau đó** mới INSERT bản mới (`version + 1`, `is_current = true`).

> ⚠️ **Thứ tự flush quan trọng**: insert trước khi flush việc tắt cờ cũ → 2 row `is_current=true`
> cùng lúc → vi phạm partial-unique. Đây là bug đã gặp & sửa khi làm versioned dossier.

> ⚠️ **Hệ quả lookup**: vì `task_implementations` có thể có 2 row non-deleted cùng `task_id` (bản
> hiệu lực + bản nháp điều chỉnh đang chờ duyệt), **mọi truy vấn phải thêm `AND is_current = true`**,
> nếu không sẽ `MultipleResultsFound`.

Bản bị **từ chối/thu hồi** → hard-delete (kèm cây con). Bản đã áp dụng → giữ lại làm lịch sử.

### Advisory lock (serialize)

- `TASK_WORKFLOW_LOCK_NS = 42133021` — lock chung cho **mọi** mutation workflow (FM05/06, FM07, giao NV…) trên cùng `task_id`.
- `TASK_CONSENSUS_LOCK_NS = 42133022` — lock thứ hai của vòng đồng thuận **báo cáo** ở `IMPLEMENTING`, luôn lấy SAU `TASK_WORKFLOW` (MA-30: `_acquire_lock` giữ khoá chung rồi mới khoá này), nên vòng đồng thuận serialize với mọi mutation khác trên cùng task.

### Notify exact-match (không leo cây vai trò)

Khi cần báo cho BPCT, hệ thống lấy đúng người đang giữ **ghế** `HEAD`/`SECRETARY`/`DEPUTY_SECRETARY`
**tại chính** `lead_department_id` (exact-match). KHÔNG leo cây phòng ban — vì gate authz cũng
exact-check, leo cây sẽ notify nhầm người rồi 403 khi họ thao tác.

### Nhịp tham mưu của Thư ký riêng NCTQ (2026-08-06)

Người có thẩm quyền (giữ ghế `EXEC_BOARD/TGD` hoặc `/PTGD`) có thể có **nhiều thư ký riêng**; một thư ký phục vụ được
nhiều sếp (quan hệ N–N `user_secretaries`, admin gán ở `/admin/users/{id}`). Thư ký **soát xét
và ghi ý kiến tham mưu**, KHÔNG ký thay và KHÔNG phải một bước workflow: không đổi status,
không sinh `task_status_history`, không chặn NCTQ bấm duyệt lúc nào cũng được.

| Cửa NCTQ | `gate` | `ref_id` trỏ tới | Trạng thái Nhiệm vụ |
|---|---|---|---|
| Duyệt phân loại | `CLASSIFICATION` | `task_classifications.id` (bản `is_current`) | `PENDING_APPROVAL` |
| Duyệt giao nhiệm vụ | `ASSIGNMENT` | `task_assignment_approvals.id` (phiếu `PENDING`) | `PENDING_ASSIGNMENT` |
| Duyệt điều chỉnh KH (cấp 2) | `PLAN_ADJUSTMENT` | `task_plan_adjustments.id` (`PENDING_NCTQ`) | `IMPLEMENTING` |

> **2026-08-17 — cửa `AWARD` (công nhận giải thưởng) gỡ hẳn: 4 nhịp còn 3.** Cửa ấy chỉ tồn
> tại nhờ bước TGĐ công nhận xếp loại; bước chết thì cửa chết theo. `GATE_AWARD` xoá khỏi
> `task_advisory_service`, `'AWARD'` xoá khỏi CHECK `ck_task_advisory_notes_gate`.

Ghi được khi **đủ cả 3**: (1) người ghi là thư ký của một NCTQ đang **giữ ghế Ban TGĐ**;
(2) Nhiệm vụ đang đứng ở đúng cửa; (3) NCTQ giữ cửa đó chính là sếp của mình. Mỗi thư ký có **một
phiếu cho mỗi cửa** (`uq_task_advisory_note_slot`), ghi lại là ghi đè. Verdict:
`AGREE` / `NOTE` / `DISAGREE` — chỉ là ý kiến, không có hiệu lực chặn.

Ý kiến hiển thị cho **mọi người đọc được Nhiệm vụ**; ý kiến ở cửa đã đóng hiện mờ (`locked`).
Mở cửa mới → thư ký nhận `TASK_ADVISORY_REQUESTED`; thư ký ghi xong → NCTQ nhận
`TASK_ADVISORY_SUBMITTED`. Nhiệm vụ đang ở cửa của sếp mà thư ký chưa ghi thì nằm trong
"Việc cần làm" của thư ký ([task_pending.py](../../backend/app/services/task_pending.py)).

Đừng lẫn với **ghế Thư ký Ban** (`departments.secretary_user_id`) — cái đó là 1 ghế/1 Ban,
phục vụ Lớp Thư ký của vòng đánh giá khả thi luồng Ý tưởng.

### Interlock xung đột lợi ích HĐ NV (Điều 17.5/18/21 QC KHCN-ĐMST R3.0)

Khi Thư ký BPĐM trình HĐ NV (`task_council_service.propose`), hệ thống KHÓA (422
`TASK_COUNCIL_CONFLICT_OF_INTEREST`):

| Ghế HĐNV | Phòng ∈ {BPCT, BP đề xuất} | Ghế BPĐM bất kỳ | Ghế Chủ tịch/Thư ký BPĐM | Trong đội triển khai |
|---|---|---|---|---|
| CHAIR / DEPUTY_CHAIR / MEMBER | khóa | khóa | khóa | khóa |
| SECRETARY | khóa | **cho phép** (Điều 21.1: Thư ký do BPĐM cử) | **khóa** | khóa |

Dòng "ghế Chủ tịch/Thư ký BPĐM" (2026-07) **chặt hơn Điều 21.1**: người trình danh sách và
người duyệt danh sách không được tự đưa mình vào hội đồng — kể cả ghế Thư ký HĐNV. Nhãn lý do
FE hiển thị: `Chủ tịch Bộ phận đầu mối` / `Thư ký Bộ phận đầu mối`.

Chiều ngược: `upsert_plan` (kể cả điều chỉnh 2 cấp — delegate) chặn thêm người đang
giữ ghế active của council hiệu lực (`TASK_TEAM_COUNCIL_CONFLICT`) — bất biến: không
ai vừa trong HĐ vừa trong đội của cùng nhiệm vụ. **Admin `admin_update_members`
BYPASS có chủ đích** (van sửa khẩn, audit `TASK_COUNCIL_ADMIN_EDIT`); HĐ duyệt trước
khi có interlock không bị retro-invalidate. Màn FE của van này vì thế chỉ **cảnh báo** người
vướng Điều 18 (dòng ở ghế + thẻ trong hộp xác nhận), không khoá chọn như màn trình. FE disable sẵn ứng viên qua
`GET /tasks/{id}/council-member-options` (cờ `blocked_voting`/`blocked_secretary` +
`reasons`); picker đội lọc councillor bằng `activeCouncilMemberIds`
([councilInterlock.ts](../../frontend/src/features/tasks/lib/councilInterlock.ts)).

### Tab "Bên liên quan & Lịch sử" — người GIỮ VAI TRÒ, không phải người vừa bấm nút

`related_people` (`TaskRead` / `ProposalRead`) chỉ liệt kê ai **đang giữ một vai** trong hồ sơ.
"Ai vừa thao tác bước nào" nằm ở Lịch sử xử lý hiển thị ngay dưới trong cùng tab — hai câu hỏi
khác nhau, hai khối khác nhau.

Hệ quả cụ thể ở luồng Ý tưởng: chuỗi lớp khả thi lấy `expected_evaluator_id` (người **được giao**
lớp đó) chứ **không** lấy `evaluator_id` (người **đã chấm**). Hai cột này lệch nhau khi có người
chấm thay. Chỉ lấy vòng `round_no` lớn nhất, để hồ sơ nộp lại không nhân đôi danh sách.

Nhóm rỗng thì **ẩn hẳn**, không render nhãn trống — thà thiếu còn hơn bịa cấu trúc chưa tồn tại.

Presenter: [`task_presenter.build_task_read`](../../backend/app/presenters/task_presenter.py) (Nhiệm vụ) ·
[`proposal_presenter.build_proposal_related_people`](../../backend/app/presenters/proposal_presenter.py)
(Ý tưởng — hàm async **riêng**, gọi tại endpoint `GET /proposals/{id}`; `proposal_to_read()` giữ
nguyên pure vì hàng chục đường workflow dùng chung nó, thêm `db` vào là lan ra hết).

Trình bày: một bảng dùng chung
[`RelatedPeopleTable`](../../frontend/src/components/ui/RelatedPeopleTable.tsx) (cột Nhóm + bộ lọc
+ ô tìm), mỗi luồng chỉ khai tập nhóm đầu mối của mình —
[`TaskRelatedPeople`](../../frontend/src/features/tasks/components/TaskRelatedPeople.tsx) ·
[`ProposalRelatedPeople`](../../frontend/src/features/proposals/components/ProposalRelatedPeople.tsx).
Hai bản chép riêng (2026-08) đã lệch độ rộng cột nên gộp lại ngày 2026-10-01 (MA-24).

Lịch sử hai luồng đều xếp mới nhất trên cùng nhưng **khác hình** (từ 2026-11): Nhiệm vụ giữ bảng 4
cột (Bước · Người thực hiện · Thời điểm · Ghi chú); Ý tưởng là **dòng thời gian gom theo ngày**
([`HistoryTab`](../../frontend/src/app/routes/proposals/HistoryTab.tsx)) — ngày in một lần ở đầu
nhóm, mỗi mục ghi «trạng thái nguồn → trạng thái đích» · người thực hiện · giờ:phút · ghi chú nếu
có, cuối thẻ là chú giải 4 màu chấm. Hai điểm riêng của Ý tưởng, đều có lý do:

- Sự kiện ghi-nhận `from_status == to_status` (khen thưởng cấp Cơ sở) hiện là **"Ghi nhận"** thay vì
  lặp lại tên trạng thái hiện hành — nếu in nhãn trạng thái, người đọc sẽ tưởng hồ sơ vừa chuyển
  bước trong khi thực tế nó đứng yên. Luồng Nhiệm vụ không có loại sự kiện này.
- Mỗi mục giữ **giờ:phút** (Nhiệm vụ chỉ ngày): Ý tưởng thường đi nhiều bước trong cùng một ngày
  (nộp → tiếp nhận → chấm khả thi), chỉ hiện ngày thì các mục liền nhau không phân biệt được.

### Nhắc SLA theo bước (2026-09-05)

Job `task_sla_reminders` (07:40 giờ VN) quét 12 bước có định mức trong bảng `sla_thresholds`
(luồng `TASK`), so với `tasks.status_changed_at` (đồng hồ SLA — reset qua ORM attribute listener
ở cuối `models/task.py`, KHÔNG qua `TaskWorkflowBase._history`; chi tiết cơ chế:
[sla-settings.md §2.4](sla-settings.md)). Người nhận (`_task_sla_recipients.py`) đọc lại đúng
các nhóm `task_pending.py` đã định — KHÔNG lọc "ai chưa xử lý":

| Bước | Người nhận | Cách lấy |
|---|---|---|
| `SUBMITTED`, `DOSSIER_VALIDATING`, `COUNCIL_ESTABLISHING`, `CONTRACT_SIGNING`, `REWARD_PROPOSAL`, `AWARD_GRANTING` | Roster BPĐM | `body_member_ids(db, GroupType.FOCAL_POINT)` |
| `PENDING_APPROVAL`, `PENDING_ASSIGNMENT` | TGĐ + PTGĐ | `body_member_ids(db, GroupType.EXEC_BOARD, (GroupRoleCode.TGD, GroupRoleCode.PTGD))` |
| `APPRAISING`, `AWARD_REVIEWING` | Loại A/B: roster HĐ Nhiệm vụ (`APPROVED`). Loại C: roster BPĐM | `_task_classification.current_classification` rồi rẽ nhánh |
| `ACCEPTANCE` | Loại A/B: Thư ký HĐ Nhiệm vụ. Loại C: roster BPĐM | A/B: `roster_user_ids(..., roles=COUNCIL_SECRETARY_CODES)` |
| `IMPLEMENTATION_CONSENSUS` | Người còn phiếu `PENDING` | `TaskImplementationReportApproval.decision == PENDING` của bản `is_current` |

Thư ký riêng NCTQ (`AUTHORITY_AIDE/SECRETARY`) **không** nhận — ý kiến tham mưu không chặn luồng
(nhất quán với §"Nhịp tham mưu" ở trên). Người nhận rỗng → bỏ qua task, không tạo watermark dedup
(hôm sau job thử lại). Loại thông báo `TASK_SLA_REMINDER` là loại Nhiệm vụ **đầu tiên** có email.

---

## 8. Vì sao thiết kế như vậy (design rationale)

- **HĐNV lập sau hồ sơ, trước thẩm định (2026-07)** — hội đồng thẩm định *hồ sơ đã hợp lệ*, nên
  lập trước khi có hồ sơ là ngược nghiệp vụ và chặn oan BPCT (gate `require_approved` cũ đã gỡ). Nâng
  thành status riêng `COUNCIL_ESTABLISHING` (không dùng sub-state) vì đây là bước người dùng phải thấy
  trên trục tiến trình và trong việc-cần-làm. Duyệt nhân sự chuyển từ NCTQ sang **Chủ tịch BPĐM** —
  ghế trong roster BPĐM (v6: `review_council` thuộc ghế `FOCAL_POINT/CHAIR`, không
  cần đẻ mã vai trò nào). Quyền duyệt đối chiếu **ghế đương nhiệm** chứ
  không phải `approver_id` đã lưu, nên đổi người giữ ghế giữa chừng không kẹt hồ sơ. Cả Chủ tịch lẫn
  Thư ký BPĐM bị khóa khỏi mọi ghế HĐNV — người quyết nhân sự không tự đưa mình vào hội đồng.
- **Phân loại A/B/C thay vì chấm khả thi nhiều lớp** — Nhiệm vụ là việc *đã được giao*, không cần sàng lọc
  ý tưởng; cái cần là xác định quy mô (kinh phí) để chọn mức độ kiểm soát (A/B nặng hơn C).
- **Copy-on-write thay vì sửa tại chỗ** — hồ sơ/thẩm định/kế hoạch là tài liệu pháp lý; mỗi vòng bổ
  sung cần giữ được bản trước để đối chiếu. `is_current` cho phép "bản hiệu lực" rõ ràng mà không mất lịch sử.
- **Điều chỉnh kế hoạch duyệt 2 cấp** — kế hoạch gắn hợp đồng + kinh phí, nên thay đổi phải qua BPĐM
  rồi NCTQ; bản nháp điều chỉnh là một version chờ duyệt, từ chối thì hard-delete để không rác dữ liệu.
- **Nghiệm thu phân cấp đính kèm offline** — biên bản nghiệm thu A/B (Hội đồng) và C (BPĐM) thực hiện
  ngoài hệ thống; hệ thống chỉ giữ điểm chốt trạng thái + file biên bản, tránh số hoá nửa vời.
- **2 advisory-lock tách biệt** — vòng báo cáo chạy ở `IMPLEMENTING` song song với các mutation khác;
  tách namespace để không deadlock/chặn chéo.
- **Người Thực hiện lập KH + nộp báo cáo, Trưởng Ban duyệt final (§3 2026-07)** — BPCT phân công 1 user
  Thực hiện (bảng chung `task_assignments` stage `PLAN`, tái dùng B1) soạn/nộp kế hoạch + soạn/nộp FM09
  thay Trưởng Ban; sau đồng thuận (hoặc solo) báo cáo **chờ Trưởng/Thư ký BPCT duyệt final** rồi mới sang
  `ACCEPTANCE`. Duyệt final gộp vào `IMPLEMENTATION_CONSENSUS` bằng **sub-state cột `head_approval_status`**
  (`PENDING`/`APPROVED`) trên `task_implementation_reports`, KHÔNG thêm status mới — thêm status làm phình
  blast-radius (dashboard/notif/timeline/pending/status-meta). Bỏ shortcut solo→`ACCEPTANCE`: mọi nộp báo
  cáo đều dừng ở head-pending để Trưởng Ban là mắt duyệt cuối. Lý do từ chối (`head_reject`) lưu ở
  `task_status_history.comment` + notification (report row bị hard-delete khi reject → không thêm cột note).
  Phân công executor **chốt khi kế hoạch đã nộp** (task rời `IMPLEMENTATION_PLANNING`): đổi người giữa chừng
  làm lệch trách nhiệm của bản KH đã nộp; admin vẫn gỡ được khi executor nghỉ việc.
- **FM12 chấm theo FM04c thay vì 1 tổng điểm** — phiếu giấy FM04c là căn cứ của HĐ KHCN; 3 tiêu chí
  30/40/30 mirror pattern `cs/tct_evaluation_scorecards` (FE tái dùng `CriterionCard` + rubric).
  `total_score` do server tính nên engine quorum/trung bình/xếp loại giữ nguyên; TC3=0 chỉ cảnh báo
  UI (nhiệm vụ đã Đạt nghiệm thu mới tới bước này), KHÔNG chặn; phiếu chấm trước FM04c giữ nguyên
  tổng (3 cột tiêu chí NULL).

Chi tiết đầy đủ + phương án đã loại bỏ: các design spec lịch sử đã dọn khỏi repo — xem git history.

---

## 9. Đợt-6: Giải thưởng Nhiệm vụ KHCN (đã triển khai)

Luồng Giải thưởng Nhiệm vụ KHCN (FM11 đề xuất → FM12 chấm theo FM04c → trao giải → đóng NV)
tiếp tục **từ `REWARD_PROPOSAL`** qua 3 trạng thái `AWARD_*` + `CLOSED` (§3). **Đã ship đủ:**

- **Service:** [`task_award_service.py`](../../backend/app/services/task_award_service.py) (~681 dòng, class `TaskAwardService`).
- **Models:** `task_award_proposal` (FM11), `task_award_round` (FM12 vòng chấm, `source_form='FM04C'`), `task_award_scorecard` (phiếu FM04c: 3 tiêu chí 30/40/30 + tổng; phiếu trước FM04c chỉ có tổng) — versioned theo `attempt_no` (soft-delete, `current = max(attempt_no) WHERE deleted_at IS NULL`).
- **Router:** [`tasks/award.py`](../../backend/app/api/v1/tasks/award.py) — prefix `/api/v1/tasks/{id}/award/*`, mọi mutation rate-limit `30/minute`.

Luồng + gác cửa (bảng transition ở [§3.3](#33-bảng-chuyển-trạng-thái)):

1. **FM11 lập hồ sơ** (BPĐM, `tasks:propose_award`): PUT `/award/proposal` lưu nháp; POST `/award/proposal/submit` nộp — gate `commitment_confirmed` + ≥1 minh chứng `AWARD_PROPOSAL` + có uỷ viên HĐ → `REWARD_PROPOSAL → AWARD_REVIEWING`, seed 1 scorecard `PENDING`/người chấm. Ô «Xếp loại đã đạt» là **nhị phân** `DAT`/`KHONG_DAT` (`FM11_PRIOR_GRADE_OPTIONS`) — KHÁC xếp loại Giải thưởng B/A/Đặc biệt.
2. **Chấm FM12** (`tasks:score_award`): A/B → **HĐ Nhiệm vụ của chính task** (`CHAIR`/`DEPUTY_CHAIR`/`MEMBER` — **không** Thư ký); C → BPĐM. Mỗi người chấm theo mẫu FM04c — TC1 Tính mới và hàm lượng KHCN (0–30), TC2 Hiệu quả/ứng dụng/thương mại hoá (0–40), TC3 Hoàn thành mục tiêu/chất lượng/tiến độ (0–30); server tính tổng /100 (POST `/award/score`). Đủ **quorum ⌈2/3⌉** (`TASK_AWARD_QUORUM_RATIO`) → `final_avg_score` (round-half-up trên tổng) + xếp loại tự động.
3. **Chốt xét duyệt** (Thư ký HĐ Nhiệm vụ, hoặc BPĐM với nhóm C — `tasks:conclude_award_review`): `ELIGIBLE` → **ghi luôn** `award_type`/`recognized_at`/`recognized_by` rồi sang `AWARD_GRANTING`; `NOT_ELIGIBLE` (< 51đ) → quay `REWARD_PROPOSAL`. Tệp `AWARD_REVIEW_MINUTES` (biên bản chấm) do chính người chốt tải — cổng tải đọc `task_award_service.award_concluders`, không khai lại ghế (KT-29).
4. **Trao giải** (BPĐM, `tasks:grant_award`): ≥1 file `AWARD_DECISION`; server **nội suy** `award_amount_vnd` theo điểm trung bình FM12 trong dải của xếp loại (`SK_AWARD_BANDS`: B 51–70đ ⇒ 10–20tr · A 71–85đ ⇒ 30–50tr · Đặc biệt 86–100đ ⇒ 70–100tr) → `AWARD_COMPLETED`. Bảng dải dùng CHUNG với Sáng kiến cấp TCT — hằng riêng `NV_AWARD_AMOUNTS_VND` đã xoá ([ADR-0016](../adr/0016-tien-thuong-noi-suy-theo-diem.md)). ⚠ Mức mới THẤP hơn mức cố định cũ 40/80/150tr.
5. **Đóng Nhiệm vụ** (BPĐM, `tasks:close_task`, POST `/close`): đòi đủ **2** mục hồ sơ kết thúc → `CLOSED` (**terminal — bước cuối vòng đời**). Đi được cả từ `REWARD_PROPOSAL` khi đã `decline_award`.

> **Gỡ 2026-08-05:** bước **Chuẩn hoá nhân rộng** (`AWARD_REPLICATING`, `replicate_award`, attachment kind `REPLICATION_DECISION`, 4 cột `tasks.replication_*`) bị loại khỏi hệ thống — `grant` đi thẳng `AWARD_GRANTING → AWARD_COMPLETED`. Cụm từ "nhân rộng" còn lại trong FM09 §5 và khuyến nghị FM10 (`REPLICATE`) là **nội dung báo cáo**, KHÔNG phải bước quy trình — giữ nguyên.

Phụ: `decline_award` (BPĐM, POST `/award/decline`) — "không đề xuất khen thưởng", **reversible**, giữ `REWARD_PROPOSAL`.

Ngưỡng xếp loại `TASK_AWARD_SCORE_THRESHOLDS`: B ≥ 51, A ≥ 71, Đặc biệt ≥ 86 (< 51 = không đủ điều kiện giải).

- **FE màn `/tasks/:id/award-review`** (redesign 2026-07): bố cục 2 cột ≥900px — phiếu chấm FM04c cột trái (sticky bar tổng + xếp loại; sau nộp hiện `AwardMyScorecard` read-only), rail phải sticky gồm Hồ sơ FM11 (`AwardDossierCard`) + Tiến độ Hội đồng (`AwardCouncilProgress`: quorum bar ⌈2/3⌉, roster gập mặc định); `TaskAwardSummary` không render ở status này (tránh trùng rail). WHY: uỷ viên cần hồ sơ cạnh phiếu khi chấm; roster 16 dòng cũ chôn form dưới fold.

> Design gốc: spec `2026-06-27-nhiem-vu-award-replication-design.md` (đã dọn khỏi repo — xem git history); phần "replication" của spec đó đã bị gỡ 2026-08-05.

---

## Liên quan

- [implementation-plan.md](implementation-plan.md) — cấu trúc kế hoạch triển khai (dùng chung mô hình với Ý tưởng).
- [attachment-upload.md](attachment-upload.md) — cơ chế đính kèm (signed upload URL).
- [admin-ia.md](admin-ia.md) — quản trị roster Hội đồng NV.
- [../workflow-spec.md](../workflow-spec.md) — state machine của Ý tưởng (Proposal).
- [../rbac.md](../rbac.md) — vai trò & quyền.
