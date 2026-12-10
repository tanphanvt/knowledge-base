# Luồng đi tắt — sáng kiến đã triển khai (`FAST_TRACK_CS`)

> Ngày cập nhật: 2026-08-28
> Phạm vi: luồng **Ý tưởng**. Ma trận chuyển trạng thái đầy đủ ở [workflow-spec.md §A](../workflow-spec.md) — file này đi sâu vào cách chốt `intake_mode`, cửa mở bước triển khai, và những chỗ luồng đi tắt **không** được cắt.

---

## 1. Bài toán

Phần lớn hồ sơ đi theo trình tự: nộp ý tưởng → đánh giá khả thi → lập kế hoạch → triển khai → báo cáo. Nhưng có một nhóm hồ sơ mà trình tự đó vô nghĩa: **sáng kiến đã triển khai xong rồi** mới đem đi công nhận. Bắt đánh giá "có khả thi không" một việc đã chạy trong sản xuất là hình thức.

Lối tắt cho nhóm ấy: **bỏ nhịp đánh giá khả thi**, vào thẳng bước lập kế hoạch triển khai.

> Trước 2026-08-28 còn một nhóm thứ hai bị **ép** đi tắt: Đơn vị thành viên, vì vòng khả thi dựa vào Phòng R&D và Ban NCPT&CĐS của Cơ quan TCT mà họ không có. Nhóm ấy **không còn** — 17 Đơn vị trực thuộc nay là Bộ phận cấp 2 **dưới** CQTCT nên dùng chung đúng hai bộ phận đó ([ADR-0017](../adr/0017-go-multi-tenant-chi-nhanh.md)). Đi tắt nay **luôn là lựa chọn của tác giả**.

Điều quan trọng nhất phải nhớ: **đi tắt chỉ bỏ nhịp đánh giá khả thi, KHÔNG bỏ nhịp Lãnh đạo BPCT và nhịp Thư ký.** Hồ sơ đi tắt vẫn dừng ở `REPORT_LEAD_REVIEWING` chờ Lãnh đạo Bộ phận chủ trì duyệt báo cáo, rồi ở `REPORT_SECRETARY_REVIEWING` chờ Thư ký HĐ SKCT mở vòng chấm cấp Cơ sở, y như mọi hồ sơ khác.

## 2. Đường đi

```text
LUỒNG THƯỜNG (Ban chức năng / Đơn vị / Ban dự án, không tick)
  create() ─► SUBMITTED ─feasibility(5+2N lớp)─► FEASIBILITY_APPROVED ─plan/submit─► IMPLEMENTING ─►…

LUỒNG ĐI TẮT (intake_mode = 'FAST_TRACK_CS')
  create() ─► SUBMITTED ─start-implementation─► IMPLEMENTING ─► IMPLEMENTATION_CONSENSUS
              ↑ owner tự mở,   (sinh mã SKCT +                        │
              │ KHÔNG ai duyệt   tạo Implementation)                  ▼
              │                                            REPORT_LEAD_REVIEWING
              │                                                       │ lead_review_report(approve) ◄── Lãnh đạo BPCT
              │                                                       ▼
              │                                            REPORT_SECRETARY_REVIEWING
              │                                                       │
     chỉ để owner upload đính kèm                    start_cs_evaluation() ◄── Thư ký HĐ SKCT
     (attachment_service: owner + SUBMITTED)          — CỔNG DUY NHẤT, không đi tắt được
                                                                      ▼
                                                              CS_EVALUATING ─►…
```

**Vì sao vẫn phải ghé qua `SUBMITTED`?** Vì `attachment_service` chỉ cho phép owner đính kèm khi hồ sơ ở `SUBMITTED`. Nhảy thẳng vào `IMPLEMENTING` ngay trong `create()` sẽ làm **mọi tệp** của luồng đi tắt bị 403. Trong thực tế nhịp này chỉ tồn tại vài giây — wizard gọi `start-implementation` ngay sau khi tải tệp xong.

## 3. Chốt `intake_mode` — server quyết, không tin payload

`_resolve_intake_mode(requested, department_id)` trong [`proposal_service.py`](../../backend/app/services/proposal_service.py):

| `org_type` của Bộ phận nêu ý tưởng | Kết quả | Ghi chú |
| --- | --- | --- |
| `FUNCTIONAL_DEPT` \| `SUPERVISORY_BOARD` \| `SUBSIDIARY` \| `PROJECT_BOARD` | theo lựa chọn của tác giả: `NORMAL` \| `FAST_TRACK_CS` | Tác giả tự quyết. Ban chức năng và Đơn vị **cùng một luật** từ 2026-08-28; node «Ban dự án» vào cùng luật từ 2026-10-27; Ban Kiểm soát rời Ban chức năng 2026-10-28 nhưng giữ quyền đi tắt |
| Khác (`HEADQUARTERS`, `TEAM`, `None`) + tick đi tắt | **422** `"Lối tắt công nhận cấp Cơ sở chỉ áp dụng cho Ban chức năng, Ban Kiểm soát, Đơn vị hoặc Ban dự án"` | |
| Bất kỳ + `FAST_TRACK_TCT` | **422** `"Lối tắt cấp TCT chưa được kích hoạt"` | Giá trị còn trong enum + CHECK của baseline `001` nhưng chưa từng wired |

**KHÔNG còn nhánh «ép»** — luật ép `FAST_TRACK_CS` cho `SUBSIDIARY` gỡ hẳn 2026-08-28. Hàm vẫn chạy **cả ở `update()`**, nhưng nay chỉ để **validate**: đổi Bộ phận nêu ý tưởng sang nơi không được đi tắt thì báo 422 chứ không âm thầm đổi mã.

FE mirror đúng luật này ở [`create-steps/utils.ts`](../../frontend/src/features/proposals/components/create-steps/utils.ts) (`isFastTrack`) để wizard biết có gọi `start-implementation` hay không. Hai bản sao — sửa BE phải sửa FE.

## 4. Cửa mở bước triển khai

`POST /api/v1/proposals/{id}/start-implementation` → `start_fast_track_implementation()`.

| Khía cạnh | Chi tiết |
| --- | --- |
| Ai gọi | **Owner hoặc admin** — không có bước duyệt của ai |
| Permission | `proposals.create` (tác giả đã có sẵn → không đẻ action RBAC mới); chốt owner-or-admin nằm trong service |
| Trạng thái vào | `SUBMITTED` |
| Guard | `intake_mode` phải là `FAST_TRACK_CS`, nếu không → 400 `"Ý tưởng không đi lối tắt: dùng 'Đánh giá khả thi' theo luồng thường"` |
| Guard tệp (2026-08-28) | Phải có **≥1 tệp `PROPOSAL_EVIDENCE`** còn sống, nếu không → 422 `"Sáng kiến đã triển khai cần ít nhất 1 tệp minh chứng trước khi vào bước triển khai"`. Đi tắt bỏ qua vòng khả thi nên minh chứng là thứ DUY NHẤT còn lại để Hội đồng cấp Cơ sở dựa vào. Chặn ở **service** chứ không chỉ ở wizard: trang chi tiết có nút cùng tên, và API thì ai cũng gọi thẳng được |
| Chống double-submit | `acquire_workflow_lock(db, proposal_id)` — wizard có thể bắn 2 lần |
| Việc làm | `status = IMPLEMENTING` · sinh **mã SKCT** nếu chưa có · tạo bản ghi `Implementation` (idempotent) · history + notification + audit `PROPOSAL_FASTTRACK_START_IMPL` cùng transaction |
| Rate limit | `30/minute`/user |

Có **hai** chỗ gọi:

1. **Wizard tạo** — tự gọi ngay sau khi tải tệp xong, rồi điều hướng thẳng tới `/implementations/{id}/plan-edit`.
2. **Nút ở trang chi tiết** — đường cứu khi bước tải tệp lỗi. Wizard cố ý **không** gọi khi upload thất bại (hồ sơ rời `SUBMITTED` là hết đính kèm được); nó để hồ sơ nằm lại `SUBMITTED` và bắn toast hướng dẫn.

## 5. Đi tắt KHÔNG cắt những gì

Đây là phần dễ hiểu nhầm nhất. Ba chốt sau vẫn nguyên vẹn:

### 5.1. Nhịp Thư ký mở vòng cấp Cơ sở

`start_cs_evaluation()` là **cổng duy nhất** vào `CS_EVALUATING`, cho mọi luồng. Hồ sơ đi tắt dừng ở `REPORT_SECRETARY_REVIEWING` (sau khi Lãnh đạo BPCT duyệt) chờ Thư ký HĐ SKCT đúng phạm vi bấm mở vòng.

Hệ quả vận hành: **phạm vi duy nhất phải có HĐ SKCT active + ủy viên đủ RBAC**, không thì **mọi** hồ sơ đi tắt kẹt vĩnh viễn ở `REPORT_SECRETARY_REVIEWING`. `_open_cs_round` kiểm `cs_round_readiness(scope_id)` trước và raise `ValidationError` nêu đúng lý do khi chưa đủ. Từ 2026-08-28 chỉ còn **một** hội đồng phải cấu hình — trước đó là mỗi Đơn vị một cái.

> Trước 2026-08-06 có `accept()` cho Đơn vị thành viên bypass thẳng `RECOGNIZED_SK_CS`. **Đã gỡ hẳn** (cùng alias `/route` và permission `proposals.accept`). Đừng tìm lại.

### 5.2. Vòng đồng thuận báo cáo

Team có ≥1 thành viên active khác owner → `IMPLEMENTING → IMPLEMENTATION_CONSENSUS`, phải đủ phiếu mới sang `REPORT_LEAD_REVIEWING`. Team chỉ-owner thì shortcut thẳng. Luật này không phân biệt luồng.

### 5.3. Kế hoạch + báo cáo triển khai là chứng cứ

Lối tắt bản cũ đòi hồ sơ công nhận kết quả riêng: 2 loại đính kèm `RECOGNITION_PROPOSAL_CS` / `APPLICATION_EVIDENCE` + guard `_assert_fast_track_dossier` + ô tải tệp ở bước cuối wizard. **Đã xoá hẳn** — kế hoạch triển khai, báo cáo triển khai và phiếu đồng thuận nay là chứng cứ thay thế.

## 6. Chặn ngược: hồ sơ đi tắt không quay lại vòng khả thi

`submit_feasibility_evaluation()` từ chối `intake_mode == 'FAST_TRACK_CS'` (400 `"Ý tưởng đi lối tắt không qua đánh giá khả thi"`).

Chốt này bắt buộc chứ không phải phòng xa: hàng đợi `/intake` liệt kê **mọi** hồ sơ `SUBMITTED`, kể cả hồ sơ đi tắt đang trong vài giây chờ upload. Không chặn thì Thư ký chấm được Lớp 1 và hồ sơ mất luôn đường vào bước lập kế hoạch — lựa chọn đi tắt là **quyết định của tác giả**, không phải đề nghị để người khác kéo ngược.

Cùng lý do, `submit()` cũng chặn `org_type == 'SUBSIDIARY'`. Xem [feasibility-layers.md §8](feasibility-layers.md).

## 7. Nộp lại (`resubmit`) về đúng bước của mình

| Luồng | `NOT_FEASIBLE` \| `REJECTED_AT_CS` \| `REJECTED_AT_TCT` → |
| --- | --- |
| Thường | `SUBMITTED` |
| Đi tắt | **`IMPLEMENTING`** |

Hồ sơ đi tắt không có bước khả thi để quay lại; tác giả sửa kế hoạch/báo cáo rồi đồng thuận lại, không phải nộp lại từ đầu. `resubmit` của luồng đi tắt cũng gọi `_ensure_implementation_record` để revive bản ghi `Implementation` nếu nó đã bị soft-delete.

Cả hai luồng đều xoá `recognition_type` + `feasibility_current_layer` và **resolve lại `scope_id`** theo Bộ phận hiện tại (bộ phận có thể đã đổi giữa chừng).

## 8. API

| Method | Path | Permission | Ghi chú |
| --- | --- | --- | --- |
| `POST` | `/api/v1/proposals/{id}/start-implementation` | `proposals.create` | Body tuỳ chọn `{ note }`; owner-or-admin chốt ở service |
| `POST` | `/api/v1/proposals/{id}/resubmit` | `proposals.resubmit` (+ owner-or-admin ở service) | Đích phụ thuộc `intake_mode` (§7) |
| `POST` | `/api/v1/proposals/{id}/start-cs-evaluation` | `proposals.start_cs_evaluation` | Cổng duy nhất vào `CS_EVALUATING`, mọi luồng |

Trường `intake_mode` xuất hiện ở `ProposalCreate` (đầu vào) và `ProposalRead` (FE dùng để dựng CTA).

## 9. Giao diện

| Nơi | Hành vi |
| --- | --- |
| Wizard tạo — nhóm «Sáng kiến này đang ở giai đoạn nào?» | Hai lựa chọn dạng thẻ («Ý tưởng mới, chưa triển khai» / «Sáng kiến đã triển khai») ghi vào `intake_mode`, kèm dải «Lộ trình sau khi nộp» 5 chặng đổi theo lựa chọn — thuần minh hoạ (`IntakeModeChoice`, thay ô tick từ 2026-11). Nằm ở **bước cuối "Đính kèm & Nộp"**, ngay dưới khung tệp (dời khỏi bước 1 ngày 2026-08-28). Hiện khi Bộ phận nêu ý tưởng là **Ban chức năng, Ban Kiểm soát, Đơn vị hoặc Ban dự án** — bốn loại này cùng một luật: FE đọc cờ `fast_track_allowed` của `DepartmentRead`, BE tính từ `FAST_TRACK_ORG_TYPES` (`schemas/department.py`) — đúng tập mà `_resolve_intake_mode` chặn (KT-43) |
| «Sáng kiến đã triển khai» khi chưa có tệp | **Khoá**, kèm dòng "Đính kèm ít nhất 1 tệp minh chứng để chọn mục này." Xoá tệp cuối cùng → `intake_mode` tự về `NORMAL` (effect ở `useCreateProposalForm`, đếm gộp tệp staged + tệp đã trên server). Để nguyên là người dùng bấm Nộp mới biết hồ sơ không hợp lệ, mà lỗi lại nằm ở ô họ không còn nhìn thấy |
| Đổi sang Bộ phận không được đi tắt | `DepartmentTreePicker.onChange` nhả cờ ngay ở bước 1 — hồ sơ mang cờ mà BE sẽ 422 lúc nộp |
| Wizard — bước cuối | `isFastTrack()` → gọi `start-implementation` rồi điều hướng `/implementations/{id}/plan-edit`; lỗi thì về trang chi tiết |
| [`proposalActions.ts`](../../frontend/src/features/proposals/components/proposalActions.ts) | Hiện nút `start-implementation` khi `status === 'SUBMITTED' && intake_mode === 'FAST_TRACK_CS' && isOwnerOrAdmin`; và **ẩn** CTA đánh giá khả thi khi `intake_mode === 'FAST_TRACK_CS'` |

## 10. Thao tác thường gặp (how-to)

### Kiểm một hồ sơ đang đi luồng nào

```sql
SELECT id, title, status, intake_mode, skct_code, scope_id
FROM proposals WHERE id = :id;
```

`intake_mode = 'FAST_TRACK_CS'` → đi tắt. Nếu `status = 'SUBMITTED'` và `skct_code IS NULL` thì hồ sơ đang kẹt ở nhịp upload — owner cần bấm nút mở bước triển khai ở trang chi tiết.

### Gỡ khi hồ sơ kẹt ở `REPORT_LEAD_REVIEWING`

Bộ phận chủ trì không có Trưởng/Phó nào ngoài phía tác giả (chủ ∪ đội triển khai ∪ đồng tác giả) thì không ai thấy việc. Xếp thêm Phó ở `/admin/groups` (node Bộ phận chủ trì), hoặc admin KHÔNG thuộc phía tác giả duyệt hộ ở trang chi tiết.

### Gỡ khi hồ sơ đi tắt kẹt ở `REPORT_SECRETARY_REVIEWING`

Gần như luôn là do scope chưa có Hội đồng SKCT sẵn sàng:

1. Gọi `GET /api/v1/councils/cs-readiness?department_id=...` — trả `ready` + `reason` cụ thể (endpoint tự resolve `department_id` → `scope_id`; gate bằng `proposals.read` để tác giả cũng xem được cảnh báo trước khi nộp).
2. Chưa sẵn sàng → vào `/admin` lập HĐ SKCT cho scope đó: đủ Thư ký + ≥1 ủy viên, tất cả active và có RBAC tương ứng.
3. Thư ký bấm mở vòng ở trang chi tiết hồ sơ.

**Đừng** cố `UPDATE` thẳng `status` — `_open_cs_round` còn phải `auto_assign_all` và `start_round`, bỏ qua sẽ ra vòng chấm rỗng.

### Chuyển một hồ sơ từ đi tắt sang luồng thường

Chỉ làm được khi hồ sơ còn ở `SUBMITTED`: `PATCH /api/v1/proposals/{id}` với `intake_mode: "NORMAL"` (cửa sửa chỉ mở ở `SUBMITTED`). Sau khi đã `IMPLEMENTING` thì không có đường lùi — mã SKCT đã cấp và bản ghi `Implementation` đã tồn tại.

## 11. Vì sao thiết kế như vậy (design rationale)

**Vì sao owner tự mở, không cần ai duyệt?** Vì không có gì để duyệt. Bước này không phán xét nội dung — nó chỉ mở form nhập kế hoạch. Đặt một người gác ở đây tạo hàng đợi chờ mà không thêm thông tin nào, trong khi cửa thẩm định thật (Thư ký mở vòng cấp Cơ sở, §5.1) vẫn nguyên vị trí phía sau.

**Vì sao Đơn vị thành viên từng bị ép, và vì sao thôi ép?** Vòng khả thi phụ thuộc hai bộ phận của Cơ quan Tổng công ty (`BAN_NCPT_NCPT`, `BAN_NCPT`); Đơn vị thành viên đứng **ngoài** cây CQTCT nên không có hai bộ phận ấy, tick "luồng thường" là tự tạo hồ sơ chắc chắn kẹt ở Lớp 2 — ép ở `create()` biến lỗi runtime khó hiểu thành quy tắc rõ ràng. Tiền đề ấy mất từ 2026-08-28: 17 Đơn vị trực thuộc nay là Bộ phận cấp 2 **dưới** CQTCT, dùng chung đúng hai bộ phận đó, nên luật ép mất lý do tồn tại và bị gỡ ([ADR-0017](../adr/0017-go-multi-tenant-chi-nhanh.md)). Nay gửi `FAST_TRACK_CS` từ nơi không được phép là **422**, không âm thầm đổi mã — sai sót của client phải nhìn thấy được.

**Vì sao bỏ `accept()` của Đơn vị thành viên?** Bypass thẳng tới `RECOGNIZED_SK_CS` nghĩa là hồ sơ được công nhận mà **không ai chấm điểm** — chỉ đúng khi Đơn vị thành viên đã có hội đồng riêng ngoài hệ thống. Khi hệ thống phải là nguồn chân lý cho báo cáo toàn Tổng công ty, một nhánh công nhận không đi qua chấm điểm làm mọi thống kê so sánh trở nên vô nghĩa. Giá phải trả: phạm vi buộc phải có HĐ SKCT thật trước khi hồ sơ đầu tiên về đích.

**Vì sao giữ nhịp `SUBMITTED` chỉ để upload thay vì nới quyền đính kèm?** Nới `attachment_service` cho `IMPLEMENTING` sẽ mở cửa đính kèm cho **cả luồng thường** ở một giai đoạn mà nghiệp vụ không muốn. Một nhịp trung gian vài giây rẻ hơn một thay đổi phân quyền chạm tới mọi hồ sơ.

**Đánh đổi đã chấp nhận:** nhịp `SUBMITTED` vài giây tạo ra một trạng thái kẹt thật khi upload lỗi. Đã bù bằng nút mở bước triển khai ở trang chi tiết + toast hướng dẫn, nhưng người dùng vẫn phải tự bấm — hệ thống không tự retry.

## 12. Nguồn chân lý

- Service: [`proposal_workflow/intake.py`](../../backend/app/services/proposal_workflow/intake.py) (`start_fast_track_implementation`, `resubmit`) · [`_proposal_org_rules._resolve_intake_mode`](../../backend/app/services/_proposal_org_rules.py) · [`proposal_workflow/evaluations.py`](../../backend/app/services/proposal_workflow/evaluations.py) (`start_cs_evaluation`, `_open_cs_round`)
- Router: [`api/v1/proposals/intake.py`](../../backend/app/api/v1/proposals/intake.py)
- Readiness HĐ SKCT: [`council_assignment_service.cs_round_readiness`](../../backend/app/services/council_assignment_service.py) · [`api/v1/councils.py`](../../backend/app/api/v1/councils.py)
- Test: `test_fast_track_cs_intake.py` · `test_intake_mode_resolution.py` · `test_intake_scope_resolution.py` · `test_cs_round_readiness.py`
- FE: [`create-steps/utils.ts`](../../frontend/src/features/proposals/components/create-steps/utils.ts) (`isFastTrack`) · [`create-steps/useCreateProposalForm.ts`](../../frontend/src/features/proposals/components/create-steps/useCreateProposalForm.ts) · [`proposalActions.ts`](../../frontend/src/features/proposals/components/proposalActions.ts)
- Liên quan: [../workflow-spec.md](../workflow-spec.md) (state machine) · [single-tenant-scopes.md](single-tenant-scopes.md) (một phạm vi, một hội đồng) · [feasibility-layers.md](feasibility-layers.md) (nhịp bị bỏ) · [implementation-plan.md](implementation-plan.md) (bước kế tiếp)

## 13. Lưu ý deploy

- Baseline `001` bị sửa (CHECK `ck_attachments_kind` + trigger quota, do gỡ 2 loại đính kèm cũ) → **`make reset-db`** cho dev/demo.
- **Seed lại RBAC** — permission `proposals.accept` đã bị gỡ khỏi catalog.
- Kiểm sau deploy: phạm vi duy nhất phải có HĐ SKCT active + ủy viên, nếu không **mọi** hồ sơ đi tắt sẽ kẹt ở `REPORT_SECRETARY_REVIEWING` (§10).
