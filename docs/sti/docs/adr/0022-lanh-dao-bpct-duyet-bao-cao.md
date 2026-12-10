# ADR-0022: Lãnh đạo Bộ phận chủ trì duyệt báo cáo triển khai trước Thư ký HĐ SKCT · Lớp 1 khả thi tránh mặt tác giả

- **Status:** Accepted
- **Date:** 2026-11-13 · **Đồng bộ code:** có (migration `009`, nhánh `feat/lanh-dao-bpct-duyet-bao-cao`)
- **Deciders:** Chủ dự án
- **Liên quan:** [ADR-0014](./0014-rbac-v7-hybrid.md) (3 trụ cột, `authorize`) · [workflow-spec](../workflow-spec.md)
  (§A, §B) · [rbac.md §7](../rbac.md) · [feasibility-layers](../features/feasibility-layers.md) (§6.2)

## Context

Hai chỗ trong luồng Ý tưởng để người có lợi ích trong hồ sơ tự gác cổng, hoặc để báo cáo lên Hội
đồng mà Bộ phận chủ trì chưa xác nhận:

1. **Lớp 1 khả thi** (`hdsk`) chỉ đòi đúng ghế Thư ký HĐ SKCT của phạm vi. Thư ký là tác giả hoặc
   đồng tác giả vẫn tự đánh giá hồ sơ của mình.
2. **Báo cáo triển khai** đi thẳng từ vòng đồng thuận của đội tới Thư ký HĐ SKCT. Bộ phận chủ trì,
   nơi chịu trách nhiệm triển khai, không có bước nào xác nhận báo cáo trước khi lên Hội đồng.

Mã trạng thái `IMPLEMENTATION_REPORTED` nói «đã báo cáo», nhưng bản chất bước đó là «chờ Thư ký HĐ
SKCT xem xét». Thêm một bước xem xét đứng trước nó thì tên cũ càng dễ đọc sai.

## Decision

### 1. Lớp 1 tránh mặt tác giả

Chủ hồ sơ ∪ đồng tác giả không đánh giá Lớp 1, kể cả khi là admin. Thư ký khác của HĐ SKCT đánh
giá. Ba chỗ cùng loại phía tác giả: cửa ghi `_authorize_layer_key`, hàng chờ `my_turn_clause`,
thông báo bước `SUBMITTED`. Lớp 2–5 giữ nguyên (người chấm cố định theo ghế).

### 2. Bước mới `REPORT_LEAD_REVIEWING`, đổi tên bước Thư ký

```text
… → IMPLEMENTATION_CONSENSUS → REPORT_LEAD_REVIEWING → REPORT_SECRETARY_REVIEWING → CS_EVALUATING
```

`IMPLEMENTATION_REPORTED` đổi thành `REPORT_SECRETARY_REVIEWING`, song song với
`FEASIBILITY_REVIEWING`: «báo cáo — ai đang xem xét». Tránh tiền tố `IMPLEMENTATION_LEAD_*` vì đọc
nhầm thành «trưởng nhóm triển khai». Áp cho mọi hồ sơ: luồng thường, đi tắt (`FAST_TRACK_CS`), bản
nộp bổ sung, hồ sơ nạp Excel «Chờ chấm cấp Cơ sở».

### 3. Ai duyệt: Trưởng hoặc MỘT Phó của ĐÚNG Bộ phận chủ trì

`LEAD_REPORT_REVIEWER_SEATS` (`core/report_lead_review.py`) = `\{FUNCTIONAL_DEPT, SUBSIDIARY} ×
\{HEAD, DEPUTY}`: Ban (Trưởng/Phó Ban) và Đơn vị (Giám đốc/Phó Giám đốc). Một người quyết là đủ,
người thứ hai nhận 400 `PROPOSAL_STATE_ERROR`. Cửa ghi, hàng chờ «Việc của tôi» và fan-out thông
báo cùng đọc tập này.

Ô `proposals:lead_review_report` (WORKFLOW) một mình **quá rộng**: neo `dept` của `authorize` quét
cả `department_id` lẫn cây con, nên Lãnh đạo Bộ phận nguồn hay Ban cấp trên cũng qua. Vì thế
service chặn thêm bằng cổng danh tính `lead_report_reviewer_ids`: người giữ ghế tại ĐÚNG
`proposals.lead_department_id` (không leo cây), trừ phía tác giả (chủ ∪ đội triển khai ∪ đồng tác
giả). Admin qua sàn admin trừ khi thuộc phía tác giả. Thông báo vào bước này cũng không leo cây
(`_EXACT_DEPT_STATUSES`).

> **Sửa đổi 2026-12-08 — Trưởng BPCT không tránh mặt.** Trưởng của ĐÚNG Bộ phận chủ trì duyệt
> được cả hồ sơ mình thuộc phía tác giả (chủ, đồng tác giả hay thành viên đội). Phó và admin
> thuộc phía tác giả vẫn tránh mặt như trên. Ngoại lệ CHỈ ở bước này — mọi luật tránh mặt khác
> (Lớp 1 khả thi, chấm điểm, chấm hộ…) giữ nguyên. Ghế miễn khai MỘT chỗ:
> `LEAD_REPORT_UNRECUSED_SEAT` (`core/report_lead_review.py`), đọc chung bởi cửa ghi, hàng chờ và
> fan-out thông báo/nhắc SLA.

Phó Ban/Đơn vị hết là «vai trò 0 ô»: có đúng ô này. `TEAM/DEPUTY` vẫn 0 ô.

**Không có Ban/Đơn vị chủ trì thì không có bước Lãnh đạo** (`report_lead_reviewable`): thiếu BPCT
(hồ sơ đi tắt qua API, nạp Excel bỏ trống cột «Đơn vị chủ trì»), BPCT là Phòng hay node đã xoá
thì không ghế nào duyệt được — vào bước Lãnh đạo là hồ sơ nằm đó không ai thấy, không ai được
báo. Báo cáo sang thẳng `REPORT_SECRETARY_REVIEWING`. Cùng một luật ở `submit_report`, cửa nạp
Excel và bộ lọc chuyển hàng chờ của migration `009`.

### 4. Ba lựa chọn (phương án B)

| Lựa chọn | Đích | Ghi chú |
| --- | --- | --- |
| Phê duyệt | `REPORT_SECRETARY_REVIEWING` | Xoá `supplement_deadline` |
| Trả lại tác giả | `IMPLEMENTING`, hoặc `IMPLEMENTATION_SUPPLEMENTING` nếu là bản nộp bổ sung | Bắt buộc lý do. Hạn bổ sung cộng bù số ngày đã rời bước bổ sung: đồng hồ dừng, không reset |
| Từ chối | `REJECTED_AT_IMPLEMENTATION` (kết thúc) | Bắt buộc lý do; chung lõi `_reject_at_implementation` với Thư ký |

`supplement_deadline` sống qua vòng đồng thuận và bước Lãnh đạo. Cron 03:00 chỉ quét
`IMPLEMENTATION_SUPPLEMENTING`, nên hạn không hết trong lúc hồ sơ chờ Lãnh đạo.

### 5. Hồ sơ đang chờ Thư ký lúc deploy chuyển sang chờ Lãnh đạo BPCT

Migration `009`, sau khi đổi mã:

- Hồ sơ `REPORT_SECRETARY_REVIEWING` chưa xoá mềm, CÓ `lead_department_id` → `REPORT_LEAD_REVIEWING`.
  Mỗi hồ sơ thêm một dòng lịch sử `changed_by = NULL`, note «Chuyển sang luồng mới: báo cáo phải qua
  Lãnh đạo BPCT duyệt trước Thư ký HĐ SKCT». `status_changed_at = now()` để SLA đếm từ ngày deploy.
- Hồ sơ thiếu Bộ phận chủ trì giữ ở bước Thư ký (không ai duyệt được). Migration log số chuyển / giữ.
- Không gửi thông báo hồi tố: hàng chờ «Việc của tôi» và nhắc SLA đã phủ.

## Alternatives Considered

- **Giữ `IMPLEMENTATION_REPORTED`, thêm cột «Lãnh đạo đã duyệt».** Loại: một trạng thái hai nghĩa,
  thông báo, hàng chờ, SLA và số «chờ Thư ký» phải vá riêng từng chỗ.
- **Gắn Lãnh đạo vào vòng đồng thuận đội.** Loại: vòng đồng thuận là «tất cả cùng đồng ý», không có
  từ chối hẳn; engine dùng chung với Nhiệm vụ KHCN.
- **Giữ hồ sơ đang chờ Thư ký ở bước cũ khi deploy.** Loại (chủ dự án chốt): sẽ có một lứa báo cáo
  lên Hội đồng chưa qua Lãnh đạo BPCT.
- **Giữ mã cũ, chỉ đổi nhãn.** Loại (chủ dự án chốt): mã sai bản chất làm đọc code, log và ELK dễ
  hiểu nhầm.
- **Chỉ định đích danh một Lãnh đạo, hoặc vòng phiếu nhiều Lãnh đạo.** Ngoài phạm vi: một người là đủ.

## Consequences

- **RBAC:** 1 ô mới, catalog 80 → 81, BUSINESS 70 → 71, WORKFLOW 51 → 52; ma trận vai trò nhóm 26 → 28
  vai trò có ô, 145 → 149 ô. `CUSTOM_ASSIGNABLE` giữ nguyên.
- **SLA:** whitelist Ý tưởng 5 → 6 bước, seed 17 → 18 hàng; bước mới mặc định 3 ngày.
- **Migration `009`:** dựng lại CHECK `ck_proposals_status`; đổi mã ở `proposals.status`,
  `proposal_status_history`, `sla_thresholds`, `sla_recipients`, `notifications.notification_type`
  (cả hàng đã xoá mềm); đắp ô + quyền + định mức SLA bằng `INSERT … ON CONFLICT DO NOTHING`; bump
  `rbac_cache_version`; chuyển hàng chờ (§5). Hạ cấp quy cả hai bước về mã cũ, gỡ ô/quyền/SLA của
  bước mới, giữ dòng lịch sử của bước chuyển (mã đổi ngược).
- **`audit_logs` không đổi mã** (bất biến): bản ghi và log ELK trước ngày deploy vẫn mang
  `IMPLEMENTATION_REPORTED`. Tra cứu xuyên mốc deploy phải tìm cả hai mã.
- **Hành vi đổi có chủ đích:** Lãnh đạo Bộ phận không còn nhận thông báo ở bước Thư ký (họ vừa duyệt
  xong); bộ test «admin chạy hết luồng một tài khoản» chỉ đúng khi admin không thuộc phía tác giả.
- **Vận hành:** hồ sơ kẹt ở `REPORT_LEAD_REVIEWING` khi Bộ phận chủ trì không có Trưởng/Phó nào ngoài
  phía tác giả → xếp thêm Phó ở `/admin/groups`, hoặc admin không thuộc phía tác giả duyệt. Từ
  2026-12-08 Trưởng BPCT không tránh mặt nên chỉ kẹt khi Bộ phận không có Trưởng.

### Ghi chú phát hành

Trước deploy, đếm hồ sơ sẽ chuyển theo Bộ phận chủ trì để báo trước Thư ký HĐ SKCT và các Lãnh đạo
BPCT có hồ sơ sắp vào hàng chờ của họ:

```sql
SELECT COALESCE(g.name, '(thiếu Bộ phận chủ trì)') AS bpct,
       CASE WHEN g.deleted_at IS NULL AND g.group_type_code IN ('FUNCTIONAL_DEPT', 'SUBSIDIARY')
            THEN 'chuyển sang chờ Lãnh đạo BPCT' ELSE 'giữ ở bước Thư ký' END AS sau_deploy,
       count(*)
FROM proposals p LEFT JOIN groups g ON g.id = p.lead_department_id
WHERE p.status = 'IMPLEMENTATION_REPORTED' AND p.deleted_at IS NULL
GROUP BY 1, 2 ORDER BY 2, 3 DESC;
```

Tên và loại Bộ phận nằm ở `groups` (`departments` không còn cột `name`). Cột `sau_deploy` dùng đúng
điều kiện lọc của migration.

### Đường lùi

Migration `009` **đổi giá trị** trạng thái, không chỉ thêm, nên `rollback_production` (chỉ lùi CODE)
không đủ: code bản `008` không đọc được hồ sơ ở `REPORT_*` (danh sách Ý tưởng lỗi 500) và
`submit_report` cũ ghi `IMPLEMENTATION_REPORTED` vi phạm CHECK mới. Lùi qua `009` thì chạy
`alembic downgrade 008` bằng image có revision `009` **trước**, rồi mới lùi code. Hạ cấp gom cả hai
bước về `IMPLEMENTATION_REPORTED`, mất phân biệt «Lãnh đạo đã duyệt»; nâng cấp lại sẽ đưa cả hồ sơ
đã duyệt quay về hàng chờ Lãnh đạo. Khoảng giữa `migrate-release` và `activate-release` (release cũ
chạy trên schema mới) cũng dính lỗi đọc trên, nên deploy bản này lúc vắng người dùng.
