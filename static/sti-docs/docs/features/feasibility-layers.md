# Đánh giá khả thi — vòng lớp động (5 + 2N)

> Ngày cập nhật: 2026-09-04
> Phạm vi: luồng **Ý tưởng**, chỉ Ban/Phòng chức năng (`org_type='FUNCTIONAL_DEPT'`) đi luồng thường.
> State machine + ma trận chuyển trạng thái là của [workflow-spec.md §B.0](../workflow-spec.md) — file này đi sâu vào mô hình lớp, phân quyền theo ghế, và các bẫy khi sửa.

---

## 1. Bài toán

Một ý tưởng cần nhiều người gật trước khi được coi là khả thi, và **số người phụ thuộc vào chính kết luận của người đầu tiên**: nếu ý tưởng chỉ nằm gọn trong một bộ phận thì 5 chữ ký là đủ; nếu nó cần Ban khác phối hợp thì mỗi Ban đó phải có tiếng nói riêng.

Thiết kế cũ cố định 5 lớp nên không diễn đạt được vế thứ hai — Ban phối hợp hoặc bị bỏ ngoài quy trình, hoặc phải nhét ý kiến vào ô ghi chú của người khác.

Từ 2026-08: **số lớp là động**. Mở vòng sinh 5 lớp base; nếu **Lớp 2** kết luận `cross` ("Triển khai liên bộ phận") thì mỗi Ban phối hợp được chọn sinh thêm **2 lớp** (Thư ký → Trưởng của Ban đó) → tổng `5 + 2N`, tối đa `MAX_COORDINATING_DEPARTMENTS = 20` Ban.

## 2. Cấu trúc một vòng (round)

```text
round_no = 1                                        proposals.feasibility_current_layer
┌──────────────────────────────────────────────┐    (lớp đang chờ; NULL = xong/đã trả về)
│ Lớp 1  hdsk             Thư ký HĐ SKCT       │──► ĐÁNH GIÁ (chỉ Tính mới, không quyết)
│ Lớp 2  truong_phong_rd  Lãnh đạo phòng R&D   │──► KẾT LUẬN (verdict) — lớp DUY NHẤT có
│ Lớp 3  truong_ban_ncpt  Lãnh đạo Ban NCPT&CĐS│──► PHÊ DUYỆT
│ Lớp 4  thu_ky_bp        Thư ký BP chủ trì    │──► THAM MƯU
│ Lớp 5  truong_bp        Trưởng BP chủ trì    │──► PHÊ DUYỆT  ◄── chỉ lớp này trả hồ sơ về
└──────────────────────────────────────────────┘
   ▼ chỉ khi Lớp 2 kết luận 'cross'
┌──────────────────────────────────────────────┐
│ Lớp 6  thu_ky_bp_ph     Thư ký Ban PH #1     │──► THAM MƯU
│ Lớp 7  truong_bp_ph     Trưởng Ban PH #1     │──► PHÊ DUYỆT (không trả hồ sơ về)
│ Lớp 8  thu_ky_bp_ph     Thư ký Ban PH #2     │
│ Lớp 9  truong_bp_ph     Trưởng Ban PH #2     │   … theo ĐÚNG thứ tự chọn
└──────────────────────────────────────────────┘
```

Mỗi lớp = 1 dòng `feasibility_evaluations`, sinh sẵn `decision='pending'` ngay khi mở vòng (lớp phối hợp sinh muộn hơn, cùng transaction với việc ghi nhận Lớp 2). Hồ sơ đi tuần tự, không nhảy cóc.

- Lớp 2 và 3 gắn cứng theo **mã bộ phận**: `BAN_NCPT_NCPT` (Phòng R&D) và `BAN_NCPT` (Ban NCPT&CĐS).
- Lớp 4 và 5 gắn theo `proposal.lead_department_id` (Bộ phận chủ trì triển khai) — vì thế `submit` Lớp 1 **bắt buộc** hồ sơ đã chọn Bộ phận chủ trì (lớp 4/5 sinh ngay lúc mở vòng).
- Lớp 1 không gắn bộ phận nào.

**Nộp lại (`resubmit`) sinh vòng mới**, `round_no = max + 1`; vòng cũ giữ nguyên làm lịch sử. Unique index `(proposal_id, round_no, layer_no)` (partial theo `deleted_at IS NULL`) chặn trùng lớp trong cùng vòng.

## 3. Bốn loại phiếu

Loại phiếu suy từ `layer_key`, **không** từ `layer_no` — lớp 6+ có thể là Thư ký hoặc Trưởng tuỳ vị trí.

| Loại | Lớp | Bắt buộc | Cấm | Ảnh hưởng |
| --- | --- | --- | --- | --- |
| **Đánh giá** | Lớp 1 (`hdsk`) | **CHỈ** tiêu chí `novelty` + ghi chú của nó | `verdict`, `verdict_comment`, `coordinating_department_ids`, `approve`, `reason`, `tech_level`, `timeline` (kèm 2 ghi chú của chúng) | Luôn advance — lớp này KHÔNG quyết định gì |
| **Kết luận** | Lớp 2 (`truong_phong_rd`) | `verdict` ∈ `internal\|cross\|reject\|reject_to_task`. Hai verdict reject phải kèm **3 tiêu chí + ghi chú + `reason`**; `cross` phải kèm ≥1 `coordinating_department_ids` | `approve`; `internal`/`cross` cấm chấm tiêu chí + `reason` | Quyết đích cuối của cả vòng (§5) |
| **Tham mưu** | Lớp Thư ký (`thu_ky_bp`, `thu_ky_bp_ph`) | 3 tiêu chí ở **mọi** nhánh + `approve: bool` (1 trong 3 kiến nghị). `approve=false` phải kèm `reason` | `verdict` khác `reject_to_task`; `approve=true` cấm `reason` + `verdict` | Luôn advance, chỉ là ý kiến |
| **Phê duyệt** | Lớp Trưởng (`truong_ban_ncpt`, `truong_bp`, `truong_bp_ph`) | `approve: bool`. `approve=false` phải kèm 3 tiêu chí + `reason` | `approve=true` cấm chấm tiêu chí, `reason`, `verdict` | Chỉ `truong_bp` mới trả hồ sơ về (§4) |

**Phiếu Tham mưu và phiếu Phê duyệt cùng một hình** (từ 2026-09-04): cùng đọc `approve`, cùng 3 lựa chọn, nhánh «không» của cả hai kèm được nhãn `reject_to_task`. Khác đúng **hai** chỗ: (1) lớp Thư ký phải chấm đủ 3 tiêu chí ở MỌI nhánh — chấm tiêu chí chính là việc của họ — còn lớp Trưởng chỉ chấm khi không phê duyệt; (2) hệ quả, xem §4. Trước đó lớp Thư ký chỉ có một ô tick kiến nghị: người tham mưu không nói được «tôi thấy nên duyệt» hay «tôi thấy không nên», mà đó mới là phần lớp phê duyệt cần đọc.

3 tiêu chí = `novelty` (Tính mới) · `tech_level` (Kỹ thuật/Công nghệ) · `timeline` (Thời gian & Chi phí).

**Lớp 1 chỉ ĐÁNH GIÁ, không kết luận** (từ 2026-09-04): Thư ký HĐ SKCT đối chiếu kho giải pháp — việc mà không lớp nào khác làm nổi vì chỉ họ nhìn toàn bộ hồ sơ của phạm vi; nhưng đó là công việc thư ký, không phải phán quyết, nên ô Kết luận (kèm việc chọn Ban phối hợp) **đã dời xuống Lớp 2**. Gửi `tech_level`/`timeline`/`verdict`/`approve`/`reason` ở Lớp 1 → 422.

**4 lựa chọn Kết luận ánh xạ 1:1 vào Phê duyệt/Không phê duyệt của lớp Trưởng:** `internal`/`cross` là «khả thi» nên không kèm chấm tiêu chí; `reject`/`reject_to_task` trả hồ sơ về nên phải chấm đủ 3 + ghi chú + lý do. Nhờ vậy Lớp 2 không mọc luật mới, chỉ đổi nhãn của cái đã chạy.

**Nhãn kiến nghị `reject_to_task` có ở MỌI lớp từ 2 trở đi**: ngoài lớp Kết luận, lớp Thư ký và lớp Trưởng cũng ghi được giá trị này vào `verdict` — đó là giá trị duy nhất họ được ghi. Nó **không đổi luồng** và chỉ đi kèm nhánh `approve=false` của hai lớp ấy (hệ quả y hệt «Không phê duyệt»/«Kiến nghị không phê duyệt» của chính lớp đó — xem §4). `approve=true` kèm `reject_to_task` → 422.

**Ghi chú lý do của hạng mục ĐƯỢC chấm là BẮT BUỘC** (`_require_criterion_comments`): đọc theo hạng mục thực chấm chứ không theo loại lớp, nên Lớp 1 chỉ đòi `novelty_comment`, lớp Thư ký đòi đủ 3, lớp Trưởng và lớp Kết luận chỉ đòi khi trả hồ sơ về, và `novelty='duplicate'` chỉ đòi ghi chú của 01. Chuỗi toàn khoảng trắng cũng là thiếu.

**Ngoại lệ trùng lặp:** `novelty='duplicate'` thì `tech_level`/`timeline` **không bắt buộc** — ý tưởng đã trùng thì chấm tiếp hai tiêu chí kia là vô nghĩa. Trước 2026-09-04 Lớp 1 dùng đường này để short-circuit thẳng `NOT_FEASIBLE`; nay Lớp 1 chỉ **ghi nhận** trùng lặp và hồ sơ vẫn chạy sang Lớp 2 để người có thẩm quyền quyết.

**`verdict_comment` chỉ tồn tại ở Lớp 2.** Lớp khác gửi trường này bị 422. Section II («phù hợp Nhiệm vụ KHCN», 2 cột `khcn_fit`/`khcn_fit_comment`) đã **gỡ hẳn 2026-08-28** cùng cả luồng nhảy sang Nhiệm vụ — form FM02 nay còn 2 mục.

Mỗi hạng mục chấm có ô ghi chú riêng (`novelty_comment`, `tech_level_comment`, `timeline_comment`) — **bắt buộc** theo luật trên; `verdict_comment` (ghi chú kết luận) vẫn tuỳ chọn, còn cột `comments` giữ ghi chú chung của lớp.

## 4. Ai trả hồ sơ về `NOT_FEASIBLE`

Chỉ **hai** trường hợp:

1. **Lớp 2** kết luận thuộc `REJECT_VERDICTS` = {`reject`, `reject_to_task`}.
2. **Trưởng BP chủ trì** (`truong_bp`, tức Lớp 5) chọn `approve=false`.

`reject_to_task` («Không khả thi và cần chuyển thành nhiệm vụ», thêm 2026-09) đi **y hệt**
`reject` — cùng `decision='rejected'`, cùng về `NOT_FEASIBLE`, cùng nộp lại được. Khác nhau
đúng một thứ: NHÃN, mang khuyến nghị «nên lập Nhiệm vụ KHCN» cho người đọc hồ sơ. Nó
**KHÔNG** sinh Nhiệm vụ và **KHÔNG** phải nhánh convert đã gỡ 2026-08-28 (§5) — người có
thẩm quyền tự lập ở màn Nhiệm vụ KHCN. `REJECT_VERDICTS` khai ở
[`core/feasibility_layers.py`](../../backend/app/core/feasibility_layers.py) và có bản gương
ở FE (`lib/feasibility-labels.tsx`): thêm nhánh một bên mà quên bên kia thì FE giấu mất ô Lý
do trong khi BE vẫn đòi.

Mọi lớp Trưởng khác chọn `approve=false`, và **mọi lớp Thư ký** kiến nghị không phê duyệt → **ghi nhận ý kiến, flow đi tiếp** — kể cả khi kèm nhãn `reject_to_task`; nhãn là khuyến nghị chứ không phải cửa trả hồ sơ về. Trưởng Ban NCPT&CĐS và Trưởng Ban phối hợp không có quyền phủ quyết — họ cho ý kiến chuyên môn, còn người chịu trách nhiệm triển khai mới quyết được là làm hay không.

⚠️ Vì thế `decision='rejected'` **không** đồng nghĩa «hồ sơ bị trả về»: `_decision_for` chỉ ghi lại lựa chọn của lớp, còn cửa trả về khoá riêng theo `layer_key` ở `submit` (`returns_not_feasible`). Đọc `decision` để suy ra trạng thái hồ sơ là sai — đọc `proposal.status`.

FE hiển thị nhãn phân biệt theo LOẠI lớp: `"Không khả thi"` cho `truong_phong_rd`/`truong_bp` · `"Không phê duyệt · đã ghi nhận"` cho lớp Trưởng còn lại · `"Kiến nghị phê duyệt"` / `"Kiến nghị không phê duyệt"` cho lớp Thư ký · `"Đã đánh giá"` cho Lớp 1 (lớp duy nhất không chọn gì).

## 5. Đích cuối của vòng

Qua **hết** lớp cuối cùng của vòng (5 hoặc 5+2N) mà không bị trả về:

| Kết luận Lớp 2 | Trạng thái đích |
| --- | --- |
| `internal` \| `cross` | `FEASIBILITY_APPROVED` |
| `reject` \| `reject_to_task` | không tới đây (đã dừng ở Lớp 2) |

Chỉ có **một** đích. Nhánh thứ hai `khcn` → `CONVERTED_TO_TASK` (nâng thành Nhiệm vụ KHCN) đã **gỡ hẳn 2026-08-28**: hai luồng tách rời nhau, Nhiệm vụ KHCN có cửa vào riêng là tạo trực tiếp ở màn Nhiệm vụ. Đừng dựng lại.

## 6. Ai được chấm lớp nào

Hai tầng, chạy theo thứ tự **authz trước, validate payload sau** — đảo lại thì người không có quyền vẫn đọc được trạng thái nội bộ của hồ sơ qua nội dung lỗi 422.

### 6.1. Tầng 1 — GHẾ đúng loại, đúng chỗ

`LAYER_SEAT` ([`core/feasibility_layers.py`](../../backend/app/core/feasibility_layers.py)) là **nguồn chân lý duy nhất** «ai chấm lớp nào»: mỗi `layer_key` khai bộ ghế `(BodyType, Seat)` được chấm + **neo** (`LayerAnchor`) nói ghế đó phải đặt ở đâu. RBAC v6 (Đợt 3) thay 5 ô action `submit_feasibility_layer_1..5` — chúng đã rời catalog, đừng khai lại.

| `layer_key` | Ghế được chấm | Neo |
| --- | --- | --- |
| `hdsk` | `COUNCIL_CS/SECRETARY` | `SCOPE` — Thư ký HĐ SKCT của **chính phạm vi hồ sơ** |
| `truong_phong_rd` | `TEAM/HEAD` | `AT` — tại Phòng `BAN_NCPT_NCPT` |
| `truong_ban_ncpt` | `FUNCTIONAL_DEPT/HEAD` | `AT` — tại Ban `BAN_NCPT` |
| `thu_ky_bp`, `thu_ky_bp_ph` | `{FUNCTIONAL_DEPT,SUBSIDIARY}/{SECRETARY,DEPUTY_SECRETARY}` (lớp phối hợp chỉ Ban chức năng) | `DEPT` — tại **Bộ phận của lớp** |
| `truong_bp`, `truong_bp_ph` | `{FUNCTIONAL_DEPT,TEAM,SUBSIDIARY}/HEAD` (lớp phối hợp chỉ Ban chức năng) | `DEPT` — tại **Bộ phận của lớp** |

Lớp phối hợp **dùng lại** bộ ghế của lớp base cùng loại, nên thêm lớp động **không phải seed lại gì**. `admin` là floor un-lockoutable (return sớm). ⚠️ Fallback «Trưởng chấm thay khi Bộ phận chưa có Thư ký» **cố ý KHÔNG** khai trong `bodies` của lớp Thư ký — cho ghế Trưởng vào đó là Trưởng qua cửa cả khi Bộ phận **có** Thư ký, mất nguyên tắc hai mắt; nó là fallback theo trạng thái dữ liệu, nằm ở `_authorize_secretary_layer`.

Endpoint còn một cổng nữa ở router: `require_permission("proposals", "submit_feasibility_evaluation")` — ô này thuộc **ghế Bộ phận** và **ghế Thư ký HĐ SKCT** trong `SEAT_GRANT_DEFAULTS`.

### 6.2. Tầng 2 — danh tính / subtree

Ghế đúng loại + đúng chỗ mới nói "được chấm lớp loại này"; còn chấm được **hồ sơ này** hay không thì:

| Lớp | Ràng buộc |
| --- | --- |
| `hdsk` | Đúng ghế Thư ký HĐ của phạm vi, **trừ** chủ hồ sơ và đồng tác giả (tránh mặt — áp cả admin kiêm tác giả). Thư ký khác của HĐ SKCT chấm thay; cửa ghi `_authorize_layer_key`, hàng chờ `my_turn_clause` và thông báo bước `SUBMITTED` cùng loại phía tác giả |
| Lớp Thư ký | `actor.department_id` phải nằm trong subtree của `department_id` của lớp; nếu bộ phận **chưa có ai** giữ ghế Thư ký thì Trưởng BP chấm thay |
| Lớp Trưởng | `actor.id` phải **đúng bằng** người kỳ vọng (`_resolve_expected_for`) |

Phần này là **ownership refinement, không phải quyền** — nó tinh chỉnh "đúng người" sau khi tầng 1 đã trả lời "đúng ghế".

**Người kỳ vọng resolve RUNTIME**, không tin giá trị lưu trên dòng phiếu. `expected_evaluator_id` trên row chỉ phục vụ CTA ở FE + thông báo lúc sinh lớp. Đổi Trưởng/Thư ký giữa vòng thì lớp chưa chấm tự theo người mới.

Thứ tự tìm Thư ký của một bộ phận (`_layer_secretary_id`) — v6 đọc **ghế** `department_seats` tại CHÍNH bộ phận của lớp, không quét role trong cây con nữa (v5 phải quét vì role `dept_secretary` là toàn cục nên không biết người đó thư ký cho bộ phận nào; ghế thì tự mang câu trả lời):

1. Ghế `SECRETARY` — kiểm lại tư cách (active, thuộc subtree) tại thời điểm đọc; ghế trôi dạt thì bỏ qua.
2. Ghế `DEPUTY_SECRETARY` (Thư ký phụ), lấy `min(user_id)` cho tất định.
3. Không có ai → Trưởng BP chấm thay.

Khi bộ phận **đã có** Thư ký thì Trưởng BP bị chặn khỏi lớp Thư ký (`"Lớp này do Thư ký Bộ phận đánh giá"`) — giữ nguyên tắc hai mắt.

> Ghế Thư ký Ban ở đây (`departments.secretary_user_id`) **khác** Thư ký riêng của NCTQ — xem [authority-secretary.md](authority-secretary.md).

## 7. Ban phối hợp

Chọn ở **Lớp 2** khi `verdict='cross'`. Bốn ràng buộc, tất cả trả 422:

| Luật | Lỗi |
| --- | --- |
| ≥1 Ban | `"Phải chọn ít nhất 1 Ban phối hợp khi kết luận Triển khai liên bộ phận"` |
| ≤20 Ban | `"Tối đa 20 Ban phối hợp mỗi vòng đánh giá"` |
| Không lặp | `"Danh sách Ban phối hợp bị trùng"` |
| Không trùng Bộ phận chủ trì | `"Ban phối hợp không được trùng Bộ phận chủ trì"` |
| Phải là **Ban chức năng hoặc Đơn vị** đang hoạt động | `"Bộ phận phối hợp phải là Ban chức năng hoặc Đơn vị đang hoạt động"` |

Điều kiện cuối lọc ngay ở `WHERE Department.org_type IN ('FUNCTIONAL_DEPT','SUBSIDIARY')`, nên id của Phòng / `HEADQUARTERS` rơi vào nhánh lỗi. Đơn vị làm Bộ phận phối hợp được từ 2026-08-28 ([ADR-0017](../adr/0017-go-multi-tenant-chi-nhanh.md)).

Verdict ≠ `cross` mà vẫn gửi `coordinating_department_ids` → 422 `"Chỉ chọn Ban phối hợp khi kết luận Triển khai liên bộ phận"`.

> **Hàng đợi «Chờ tôi xử lý».** Luật «đến lượt ai» ở cửa ghi phiếu cũng nuôi hàng đợi qua `FeasibilityEvaluationService.my_turn_clause` / `is_my_turn` (dùng chung helper, không chép luật); `tests/test_feasibility_my_turn.py::test_clause_matches_write_gate` khoá hai chiều. Đổi luật `_authorize_layer_key` thì phải đổi ở helper chung. Chi tiết: [my-queue.md](my-queue.md).

## 8. Ai KHÔNG đi qua vòng này

`submit()` chặn cứng **một** nhóm ngay đầu hàm:

| Điều kiện | Lỗi (400 `WORKFLOW_ERROR`) |
| --- | --- |
| `intake_mode == 'FAST_TRACK_CS'` | `"Ý tưởng đi lối tắt không qua đánh giá khả thi"` |

> Chốt thứ hai theo `org_type == 'SUBSIDIARY'` đã **gỡ hẳn 2026-08-28** — Đơn vị đi vòng khả thi y hệt Ban ([ADR-0017](../adr/0017-go-multi-tenant-chi-nhanh.md)). Đừng dựng lại.

Chốt còn lại là bắt buộc: hàng đợi `/intake` liệt kê **mọi** hồ sơ `SUBMITTED`, nên không chặn thì Thư ký chấm được Lớp 1 của một hồ sơ đi tắt và hồ sơ đó mất luôn đường vào bước lập kế hoạch. Xem [fast-track-intake.md](fast-track-intake.md).

## 9. Đồng thời & tính nguyên tử

Ghi một lớp dùng **conditional UPDATE**, không đọc-rồi-ghi:

```sql
UPDATE feasibility_evaluations SET ... WHERE proposal_id=? AND round_no=? AND layer_no=?
  AND decision = 'pending' AND deleted_at IS NULL
```

`rowcount != 1` → `ConflictError` **409** `FEASIBILITY_LAYER_ALREADY_DECIDED` (`"Lớp này vừa được đánh giá bởi người khác"`). Đây là chốt duy nhất chống 2 người cùng chấm một lớp — không có advisory lock ở luồng này.

Rate limit `30/minute`/user như mọi workflow mutation.

## 10. Auto-skip đã bỏ

Bản cũ tự đánh dấu `decision='skipped'` cho lớp mà người phụ trách trùng với người đã chấm lớp trước (ví dụ Trưởng Ban NCPT&CĐS đồng thời là Trưởng BP chủ trì). **Hành vi này đã gỡ** — mỗi lớp phải được chấm thủ công, kể cả khi cùng một người bấm hai lần.

Khoá bằng test `test_no_autoskip_layer5_evaluated_manually`. Giá trị `'skipped'` vẫn còn trong CHECK của `decision` và FE vẫn render nhãn `"Kế thừa"` — để đọc được dữ liệu vòng cũ, **không** phải nhánh còn sống.

## 11. API

| Method | Path | Permission |
| --- | --- | --- |
| `POST` | `/api/v1/proposals/{id}/feasibility-evaluation` | `proposals.submit_feasibility_evaluation` + action theo lớp (§6.1) |
| `GET` | `/api/v1/proposals/{id}/feasibility-layers` | `proposals.read` |
| `GET` | `/api/v1/proposals/feasibility-rules` | `proposals.read` |

Cùng một endpoint `POST` dùng cho **mọi** lớp — BE tự biết đang ở lớp nào qua `proposal.feasibility_current_layer`; FE không gửi `layer_no`.

`GET` trả các lớp của **round mới nhất**. `ProposalRead` cũng mang sẵn:

- `feasibility_layers` — round mới nhất, cho stepper. Mỗi lớp mang `form_kind`
  (`screening | conclusion | secretary | head`, `null` = lớp chưa có hình phiếu) và
  `can_return_not_feasible` — FE đọc hai cờ này, không suy từ `layer_key`.
- `feasibility_current_layer` — lớp đang chờ (`null` = xong hoặc đã trả về).
- `feasibility_total_layers` — tổng lớp của round (`max(layer_no)`, gồm lớp Ban phối hợp).

`GET /feasibility-rules` trả luật tĩnh FE cần trước khi round có lớp nào: 5 lớp base (nhãn +
`form_kind`, cho rail của hồ sơ vừa nộp) và trần `max_coordinating_departments`.
- `feasibility_evaluation` — lấy từ **Lớp 2** (`truong_phong_rd`, đã quyết) của round mới nhất — thẻ Kết luận; lớp ấy còn `pending` thì `null`.

Thông báo `notify_feasibility_layer_advanced` bắn cho người kỳ vọng của lớp kế tiếp, kèm nhãn ghế đã ghép tên Ban (`"Thư ký BP phối hợp — Ban Kỹ thuật"`) qua `display_role_label`.

## 12. Giao diện

| Component | Vai trò |
| --- | --- |
| [`FeasibilityEvaluationTab`](../../frontend/src/features/proposals/components/FeasibilityEvaluationTab.tsx) | Tab chỉ-đọc ở trang chi tiết — thẻ Kết luận (đọc lớp `truong_phong_rd`) + ma trận + lý do |
| [`FeasibilityDecisionPanel`](../../frontend/src/app/routes/proposals/FeasibilityDecisionPanel.tsx) | Mục II của phiếu — đổi hình theo 4 loại lớp |
| [`FeasibilityLayersPanel`](../../frontend/src/features/proposals/components/FeasibilityLayersPanel.tsx) | Stepper + panel "Chi tiết lớp X", nhãn kết quả theo loại lớp |
| [`lib/feasibility-layer-access.ts`](../../frontend/src/features/proposals/lib/feasibility-layer-access.ts) | Ai thấy nút chấm ở lớp hiện tại |
| [`lib/build-feasibility-payload.ts`](../../frontend/src/features/proposals/lib/build-feasibility-payload.ts) | Dựng payload đúng luật theo loại lớp trước khi gửi |
| [`lib/feasibility-labels.tsx`](../../frontend/src/features/proposals/lib/feasibility-labels.tsx) | Nhãn tiếng Việt của các enum chấm điểm + `REJECT_VERDICTS` (bản chép có khoá: `feasibility-reject-verdicts.lock.test.ts`) |
| [`feasibility-verdict.ts`](../../frontend/src/app/routes/proposals/feasibility-verdict.ts) | `criteriaPlan` · `missingFeasibilityFields` · `missingCriterionComment` · `applyNoveltyChange` |

FE phân biệt loại lớp bằng cờ `form_kind` BE gắn trên lớp, **không** bằng `layer_no` (lớp 6+ vừa có Thư ký vừa có Trưởng) và cũng không tự map `layer_key`.

## 13. Thao tác thường gặp (how-to)

### Thêm một giá trị Kết luận mới

Bốn nơi, thiếu một là hỏng lặng: `Literal` `FeasibilityVerdict` ở `schemas/proposal.py` · CHECK ở
`models/feasibility_evaluation.py` **và** một migration `002+` đổi CHECK đó (baseline `001` đã
FREEZE từ 2026-10-15, không sửa thẳng nữa) · `VERDICTS` ở `feasibility-labels.tsx`. Nếu kết
luận mới trả hồ sơ về thì thêm mã vào `REJECT_VERDICTS` ở CẢ hai phía (lock test đỏ nếu quên FE), và thêm một nhánh
câu chữ ở `feasibilityConfirm.ts`.

### Thêm một loại lớp mới

1. Thêm hằng `LAYER_KEY_*` + nhãn trong `LAYER_LABELS` ([`core/feasibility_layers.py`](../../backend/app/core/feasibility_layers.py)).
2. Xếp nó vào `SECRETARY_LAYER_KEYS` hoặc `HEAD_LAYER_KEYS` — `_validate_payload` rẽ nhánh theo hai tập này (`_decision_for` thì không: từ 2026-09-04 cả hai cùng map theo `approve`) (hai loại còn lại là hằng đơn `LAYER_KEY_HDSK`/`LAYER_KEY_TRUONG_PHONG_RD`; nhánh Kết luận phải xét TRƯỚC vì `truong_phong_rd` vẫn nằm trong `HEAD_LAYER_KEYS` để `_resolve_expected_for` tìm đúng Trưởng phòng).
3. Khai một dòng trong `LAYER_SEAT`: bộ ghế được chấm + neo (`SCOPE`/`DEPT`/`AT` — `AT` bắt buộc kèm `at_code`). **Tái dùng** đúng bộ ghế của lớp base cùng loại nếu cùng loại ghế.
4. Bổ sung nhánh trong `_resolve_expected_for` nếu người phụ trách resolve theo cách mới.
5. Cho nó một hình phiếu ở `layer_form_kind` (và vào `RETURNING_LAYER_KEYS` nếu được trả hồ sơ về Không khả thi). FE không cần sửa: hình phiếu đi theo cờ `form_kind` trên payload; lớp chưa có hình (`None`) thì FE chặn mở phiếu.

### Đọc lịch sử các vòng cũ

API chỉ trả round mới nhất. Muốn xem vòng trước, query thẳng:

```sql
SELECT round_no, layer_no, layer_key, decision, verdict, reason, evaluated_at
FROM feasibility_evaluations
WHERE proposal_id = :id AND deleted_at IS NULL
ORDER BY round_no, layer_no;
```

### Gỡ khi hồ sơ kẹt ở một lớp

Triệu chứng: `feasibility_current_layer` trỏ vào lớp mà **không ai** chấm được.

1. Đọc `layer_key` + `department_id` của dòng đang `pending`.
2. Lớp Trưởng → kiểm `departments.leader_user_id` của bộ phận đó còn active không. Trống hoặc trỏ vào tài khoản đã tắt là nguyên nhân thường gặp nhất (`_resolve_expected_for` trả `None` → không ai khớp).
3. Lớp Thư ký → kiểm ghế `SECRETARY` của bộ phận, rồi ghế `DEPUTY_SECRETARY`, rồi tới Trưởng BP.
4. Sửa dữ liệu tổ chức ở `/admin` (gán lại Trưởng/Thư ký) — lớp tự mở cho người mới vì resolve chạy runtime, **không** cần đụng vào bảng `feasibility_evaluations`.

## 14. Vì sao thiết kế như vậy (design rationale)

**Vì sao sinh sẵn dòng `pending` thay vì tạo dòng lúc chấm?** Vì stepper ở FE cần biết "còn mấy lớp nữa" ngay từ lớp 1, và vì conditional UPDATE trên dòng có sẵn (§9) là cách chống đua rẻ nhất — không dòng sẵn thì phải dùng unique constraint + bắt `IntegrityError`, đắt hơn và thông báo lỗi tệ hơn.

**Vì sao verdict nằm ở Lớp 2 chứ không phải lớp cuối?** Đẩy kết luận xuống lớp cuối (thiết kế đầu tiên) nghĩa là số Ban phối hợp phải quyết **trước** khi có ai kết luận cần phối hợp hay không — vòng luẩn quẩn. Kết luận vì thế phải nằm gần đầu vòng. Nhưng nó cũng không được nằm ở Lớp 1: Thư ký HĐ SKCT làm công việc thư ký (đối chiếu kho giải pháp), không phải người phán quyết — nên từ 2026-09-04 verdict ở **Lớp 2**, người đầu tiên có thẩm quyền chuyên môn trong vòng.

**Vì sao chỉ Trưởng BP chủ trì phủ quyết được?** Vì họ là người phải thực sự làm. Cho Trưởng Ban phối hợp phủ quyết nghĩa là một Ban ngoài cuộc chặn được ý tưởng của Ban khác — và với `N` tới 20 Ban thì xác suất có ít nhất một người bấm nhầm gần như chắc chắn. Ý kiến của họ vẫn được lưu và hiển thị đầy đủ, chỉ không mang quyền dừng.

**Vì sao lớp phối hợp tái dùng đúng bộ ghế của lớp base?** Vì quyền gắn với **loại ghế**, không với vị trí trong hàng đợi: Thư ký Ban phối hợp làm đúng việc mà Thư ký BP chủ trì làm. Đẻ ô quyền mới cho mỗi lớp sẽ buộc mọi môi trường seed lại và tạo ra hai cột gần như giống hệt trong ma trận. RBAC v6 đẩy lập luận này tới cùng: 5 ô `submit_feasibility_layer_*` bị **gỡ khỏi catalog**, `LAYER_SEAT` khai trực tiếp ghế + neo — thêm lớp không sinh ô nào.

**Đánh đổi đã chấp nhận:** người phụ trách resolve runtime nghĩa là **không có ảnh chụp** ai đáng lẽ phải chấm tại thời điểm mở vòng. Đổi Trưởng giữa vòng thì lớp chưa chấm chuyển sang người mới, không truy được "vì sao hồi đó lớp này giao cho ông A". Chấp nhận vì cái giá của phương án kia — hồ sơ kẹt vĩnh viễn khi người được chụp ảnh nghỉ việc — đắt hơn nhiều.

## 15. Nguồn chân lý

- Service: [`feasibility_evaluation_service.py`](../../backend/app/services/feasibility_evaluation_service.py) (**không** nằm trong package `proposal_workflow/`)
- Hằng + map lớp: [`core/feasibility_layers.py`](../../backend/app/core/feasibility_layers.py)
- Model: [`models/feasibility_evaluation.py`](../../backend/app/models/feasibility_evaluation.py)
- Router: [`api/v1/proposals/feasibility.py`](../../backend/app/api/v1/proposals/feasibility.py)
- Schema: `ProposalFeasibilityEvaluationCreate` · `FeasibilityLayerRead` · `FeasibilityEvaluationRead` trong [`schemas/proposal.py`](../../backend/app/schemas/proposal.py)
- Presenter: [`proposal_presenter.py`](../../backend/app/presenters/proposal_presenter.py) (lọc round mới nhất, lấy `conclusion` từ lớp `truong_phong_rd`)
- Test: `test_feasibility_layers_service.py` (`cross`, ghế Thư ký, no-autoskip) · `test_feasibility_layers_api.py` · `test_feasibility_payload_rules.py` (luật payload 4 loại phiếu)
- State machine: [../workflow-spec.md §B.0](../workflow-spec.md) · RBAC: [../rbac.md](../rbac.md)

## 16. Lưu ý deploy

- Baseline `001` bị sửa (2 CHECK `layer_no` / `feasibility_current_layer` nới về `>= 1`) → **`make reset-db`** cho dev/demo.
- **KHÔNG** cần seed lại RBAC — lớp phối hợp dùng lại đúng bộ ghế của lớp base cùng loại.
- Kiểm sau deploy: 2 bộ phận `BAN_NCPT_NCPT` và `BAN_NCPT` phải tồn tại và có `leader_user_id` active, nếu không Lớp 2/3 sẽ không ai chấm được.
