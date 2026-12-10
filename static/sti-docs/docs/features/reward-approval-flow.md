# Khen thưởng cấp Cơ sở — quy trình 2 bước

> Ngày cập nhật: 2026-08-06
> Phạm vi: luồng **Ý tưởng** (Proposal). Trao giải cấp Tổng công ty là nghiệp vụ **khác** — xem §6.

---

## 1. Vì sao tách 2 bước

Trước 2026-08-06, Thư ký HĐ SKCT vừa nhập vừa chốt khoản khen thưởng cấp Cơ sở — không có mắt thứ hai trên một dữ liệu tiền. Nhưng người nắm số quyết định và mức thưởng thực tế là **Ban Quản trị nhân lực (QTNL)**, không phải hội đồng: hội đồng chấm điểm, Ban QTNL làm quyết định khen thưởng.

Nên nghiệp vụ tách đôi theo đúng thực tế tổ chức:

- **Ban QTNL nhập** số quyết định / ngày / **loại giải** / chứng từ → hồ sơ vào trạng thái **chờ duyệt**.
  (Từ 2026-08-17 không còn ô nhập tiền: server nội suy mức thưởng theo điểm vòng chấm — [ADR-0016](../adr/0016-tien-thuong-noi-suy-theo-diem.md).)
- **Thư ký HĐ SKCT duyệt** (hoặc trả lại kèm lý do) → khoản khen thưởng mới có hiệu lực.

Kèm theo đó là một hệ quả quan trọng: hồ sơ chưa duyệt khen thưởng thì **chưa hoàn thành** (§5).

## 2. Ai làm gì

| Vai trò | Action | Ràng buộc |
| --- | --- | --- |
| Vai trò `REWARD_DESK/HEAD` — **Trưởng** Ban QTNL | `proposals.record_cs_reward` | Neo **`NONE`**: **không** giới hạn scope hồ sơ, **không** guard `org_type` — Ban QTNL là đầu mối khen thưởng toàn Tổng công ty. Đọc được **mọi** hồ sơ (view-scope ALL). |
| Vai trò `COUNCIL_CS/SECRETARY` — Thư ký HĐ SKCT | `proposals.approve_cs_reward` | Neo **`SCOPE`**: phải là Thư ký hội đồng **đúng phạm vi** hồ sơ (cùng `scope_id`). Thư ký phạm vi HQ chỉ đọc được hồ sơ phạm vi khác, không duyệt (KT-31); FE ẩn nút theo cờ `viewer_is_scope_secretary`. |
| `admin` | cả hai | Là người duy nhất sửa được khoản đã `APPROVED`. |

Vai trò `REWARD_DESK/HEAD` **không tự phát sinh** — sau khi deploy, admin phải xếp người vào vai trò đó ở `/admin/groups` (node **Đầu mối khen thưởng**, treo dưới Ban QTNL trong khối Cơ quan TCT). Trống vai trò thì ngoài admin ra không ai nhập được khen thưởng, và hồ sơ sẽ không bao giờ đạt cờ hoàn thành. Hai vai trò này là **cặp SoD** duy nhất của hệ thống (`SOD_ROLE_CONFLICTS`): một người không giữ được cả vai trò nhập lẫn vai trò duyệt.

⚠️ **Người ký là TRƯỞNG, không phải Thư ký** (đổi 2026-08-15 theo nghiệp vụ thật): mã vai trò là `HEAD`, nhãn «Trưởng». Bản trước dùng `REWARD_DESK/SECRETARY` — mọi chỗ còn viết `SECRETARY` cho nhóm này là tàn dư, và vì `SECRETARY` **không còn** là vai trò hợp lệ của `REWARD_DESK` nên nó không sinh ra ô nào cả (im lặng, không lỗi).

## 3. Ba trạng thái + đường trả lại

`proposals.reward_status` ∈ `NULL | PENDING | APPROVED | RETURNED` (CHECK ở baseline `001`).
Từ vựng là `RewardStatus` (StrEnum, `core/constants.py`). Muốn biết «đã duyệt» thì gọi
`is_reward_approved(p)` hoặc bản SQL `reward_approved_clause()` ở `proposal_workflow/completion.py`.
Bản SQL dùng `IS NOT DISTINCT FROM`, nên `~` vẫn giữ hồ sơ chưa nhập (NULL). Đừng so chuỗi trần:
`tests/test_reward_status_enum.py` chặn, và khoá enum khớp với CHECK. FE đọc union ba mã từ OpenAPI
(MA-33).

```text
   (chưa nhập)                record_cs_reward
      NULL      ─────────────────────────────────────▶  PENDING
                                                          │
                       approve_cs_reward   ┌───────────────┴───────────────┐  return_cs_reward
                                           ▼                               ▼
                                       APPROVED                        RETURNED
                                     (mở cờ hoàn thành)              (kèm lý do bắt buộc)
                                           │                               │
                                           │  chỉ admin                    │  record_cs_reward
                                           └────────── sửa lại ────────────┘   (Ban QTNL nhập lại)
```

- `approve_cs_reward` / `return_cs_reward` **chỉ** chạy từ `PENDING`; gọi ở trạng thái khác raise `ProposalStateError`.
- `return_cs_reward` bắt buộc `reason` (không rỗng sau `strip`), lưu ở `reward_return_reason` và hiện ở tab Khen thưởng cho Ban QTNL sửa.
- Nhập lại (`record_cs_reward`) xoá `reward_approved_by/at` + `reward_return_reason`, đưa về `PENDING`.
- Cả hai bước đều **KHÔNG đổi `status`** của hồ sơ: ghi 1 dòng `proposal_status_history` với `from == to` (annotation, hiện ở tab Lịch sử) + notification + audit log trong **cùng transaction**.

## 4. Cửa sổ thời gian được nhập

`REWARD_EDITABLE_STATUSES` ([completion.py](../../backend/app/services/proposal_workflow/completion.py)):

```text
RECOGNIZED_CT_CS · RECOGNIZED_SK_CS · TCT_EVALUATING
RECOGNIZED_SK_TCT · AWARDED_TCT · REJECTED_AT_TCT
```

Tức là **mọi trạng thái sau khi đã có kết luận cấp Cơ sở**. Đây là lý do CTA khen thưởng nằm trong **tab Khen thưởng** chứ không ở thanh hành động: thanh hành động chỉ hiện ở đúng một bước, còn Ban QTNL cần nhập được cả khi hồ sơ đã đi tiếp lên cấp TCT.

Cùng tập trạng thái này áp cho đính kèm `REWARD_DECISION_CS` ([attachment_service.py](../../backend/app/services/attachment_service.py) import thẳng hằng số, không chép lại) — chứng từ và dữ liệu không bao giờ lệch cửa sổ.

FE cũng không chép tập này. Payload hồ sơ mang cờ `cs_reward_editable`, do presenter dựng từ chính hằng số trên, và nút nhập trong tab Khen thưởng đọc cờ đó (KT-34).

## 5. Cờ hoàn thành hồ sơ

`proposals.completed_at` được `refresh_completion()` set/xoá, idempotent:

| Điều kiện | `completed_at` |
| --- | --- |
| `status ∈ {RECOGNIZED_CT_CS, RECOGNIZED_SK_CS, AWARDED_TCT}` **và** `reward_status == 'APPROVED'` | set |
| Còn lại | `NULL` |

Gọi ở: nhập/duyệt/trả lại khen thưởng, `conclude_cs()`, `record_tct_award()`.

Hệ quả:

- `record_tct_award()` **raise `ValidationError`** khi khen thưởng cấp Cơ sở chưa `APPROVED` — không trao giải TCT trên một hồ sơ còn nợ khen thưởng cơ sở.
- FE: badge `Hoàn thành` / `Chờ khen thưởng` ở trang chi tiết + danh sách; timeline thêm mốc; danh sách lọc `?completion=done|pending` (chỉ đếm hồ sơ **đã tới điểm dừng** — hồ sơ đang chạy không phải việc cần đốc thúc).
- «Điểm dừng» của badge là cờ `completable` (= `status ∈ COMPLETABLE_STATUSES`), do presenter dựng. Cờ này nằm trong whitelist mức `overview`, vì badge ở dải tiêu đề. FE không chép tập (KT-34).

## 6. Khen thưởng ≠ Trao giải

Hai nghiệp vụ khác nhau, đừng gộp:

| | Khen thưởng cấp Cơ sở | Trao giải cấp TCT |
| --- | --- | --- |
| Transition | `record_cs_reward` + `approve_cs_reward` | `record_tct_award` |
| Số bước | **2** (nhập → duyệt) | **1** |
| Người làm | Ban QTNL → Thư ký HĐ SKCT | Thư ký HĐ KHCN |
| Đổi status? | **Không** (annotation) | **Có** → `AWARDED_TCT` (terminal) |
| Loại giải | Khai `reward_type`, phải KHỚP xếp loại HĐ cấp Cơ sở đã chốt | Khai `award_type`, phải KHỚP xếp loại HĐ cấp TCT |
| Mức tiền | **Server nội suy** theo điểm trong dải của xếp loại | **Server nội suy** — cùng một hàm, khác bảng dải |
| CTA ở FE | Trong **tab Khen thưởng** | Ở **thanh hành động** (không chuyển) |

## 7. API

| Method | Path | Permission |
| --- | --- | --- |
| `POST` | `/api/v1/proposals/{id}/record-cs-reward` | `proposals.record_cs_reward` |
| `POST` | `/api/v1/proposals/{id}/approve-cs-reward` | `proposals.approve_cs_reward` |
| `POST` | `/api/v1/proposals/{id}/return-cs-reward` | `proposals.approve_cs_reward` |
| `GET` | `/api/v1/proposals?completion=done\|pending` | `proposals.read` |

Cả 3 endpoint POST đều chịu rate limit `30/minute`/user như mọi workflow mutation.

Notification: `PROPOSAL_REWARD_PENDING_APPROVAL` (báo Thư ký HĐ SKCT trong phạm vi) · `PROPOSAL_REWARD_APPROVED` (báo tác giả + người nhập) · `PROPOSAL_REWARD_RETURNED` (báo người nhập).

## 8. Nguồn chân lý

- Service: [`proposal_workflow/recognition.py`](../../backend/app/services/proposal_workflow/recognition.py) · [`proposal_workflow/completion.py`](../../backend/app/services/proposal_workflow/completion.py)
- Router: [`api/v1/proposals/recognition.py`](../../backend/app/api/v1/proposals/recognition.py)
- RBAC: [`core/authz/grants.py`](../../backend/app/core/authz/grants.py) (`GROUP_ROLE_GRANT_DEFAULTS[(REWARD_DESK, HEAD)]`, `SOD_ROLE_CONFLICTS`) · [`../rbac.md`](../rbac.md)
- Phạm vi đọc — **4 bề mặt**, sửa một phải sửa cả bốn:
  [`proposal_visibility.py`](../../backend/app/services/proposal_visibility.py) (3 hàm mirror: detail/bulk/ids) ·
  [`_authz.assert_can_read_proposal`](../../backend/app/services/_authz.py) (cổng đính kèm) ·
  [`proposal_service.get_list`](../../backend/app/services/proposal_service.py) (nâng scope tại chỗ — **KHÔNG** sửa `build_actor_scope`, hàm đó dùng chung với luồng Nhiệm vụ KHCN)
- FE: [`RewardAwardTab.tsx`](../../frontend/src/features/proposals/components/RewardAwardTab.tsx) · [`RewardReviewModal.tsx`](../../frontend/src/features/proposals/components/RewardReviewModal.tsx) · [`CompletionBadge.tsx`](../../frontend/src/features/proposals/components/CompletionBadge.tsx)

## 9. Lưu ý deploy

- Baseline `001` bị sửa (7 cột `reward_*`/`completed_at` + CHECK + index) → **`make reset-db`** cho dev/demo.
- **Seed lại RBAC**: ô `approve_cs_reward` + `group_role_permissions` của vai trò `REWARD_DESK/HEAD`.
- Admin **phải xếp vai trò** "Trưởng" của node **Đầu mối khen thưởng** (dưới Ban QTNL) cho người phụ trách sau khi deploy (`/admin/groups`).
