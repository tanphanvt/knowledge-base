# ADR-0020: «Lượt xử lý» — mỗi luồng một module trả lời ai làm được Bước nào

- **Status:** Accepted
- **Date:** 2026-10-25 · **Đồng bộ code:** chưa — lát đầu (3 Bước Nhiệm vụ) chưa vào
- **Deciders:** Chủ dự án (grilling sau lượt rà soát kiến trúc 2026-10-25)
- **Liên quan:** [ADR-0014](./0014-rbac-v7-hybrid.md) (`authorize` là điểm quyết định ô quyền duy
  nhất) · [ADR-0015 §3](./0015-nhiem-vu-khcn-rut-gon-vong-giai-thuong.md) (Trưởng BPCT phê duyệt hồ
  sơ theo cơ cấu) · từ vựng ở [`CONTEXT.md`](../../CONTEXT.md)

## Context

Câu hỏi «người này có giữ Lượt xử lý ở Bước này trên Hồ sơ này không» đang được trả lời ở năm chỗ
mỗi luồng, chép tay:

1. cửa ghi — ô quyền ở router rồi một cổng danh tính viết riêng từng cửa;
2. cờ `can_*` cho FE — 11 cờ trên `TaskRead`, khoảng 15 cờ nữa ở các payload con;
3. bảng thao tác FE (`taskActions.ts`, `proposalActions.ts`) — có nút chỉ hỏi ô quyền, có nút đọc
   cờ, có nút tự ghép lại từ ghế và id;
4. «Việc cần tôi làm» — `task_pending.py` viết luật hai lần (SQL rồi Python) và một test AST giữ hai
   bản khớp nhau; Ý tưởng có một bản SQL riêng;
5. thông báo «tới lượt bạn» — từng cửa tự chọn người nhận.

Các bản chép đã lệch nhau nhiều lần (KT-13, KT-27, KT-29, KT-31, KT-35 trong `docs/tech-debt.md`).
Ngày 2026-10-25 còn thấy: ba nút Nhiệm vụ hiện cho người cùng ô quyền rồi trả 403 (đã vá bằng cờ);
Chủ tịch/Phó Chủ tịch HĐ NV có phiếu FM07 mà không có trong hàng chờ; người duyệt điều chỉnh kế
hoạch cũng vắng mặt; cờ Giải thưởng hỏi ô kiểu router-mode trong khi cửa hỏi object-mode; nút lớp
khả thi so với người lưu lúc sinh lớp trong khi cửa tính lại lúc chạy.

## Decision

### 1. Mỗi luồng một module, module sở hữu bảng bước

Mỗi dòng của bảng: **Bước → Cửa sổ** (trạng thái + trạng thái con) **→ Ô quyền** (khoá
`STEP_PERMISSION`, hoặc «không ô» với Bước thuần danh tính) **→ luật danh tính → tuỳ chọn hay
không → loại thông báo**. `STEP_PERMISSION` giữ nguyên: nó là danh mục ô WORKFLOW, không phải bảng
bước. Nhiệm vụ làm trước; Ý tưởng sau, cùng interface nhưng implementation riêng và **không có base
chung** — phần khác nhau giữa hai luồng chính là phần module phải gánh.

### 2. Interface ba điểm vào

- `door(db, task_id, step, actor)` — context manager của cửa ghi. Vào: khoá, nạp, kiểm theo thứ tự
  cố định 404 → 409 Cửa sổ đóng → 403 thiếu ô → 403/409 không giữ lượt (mã lỗi riêng của từng
  cửa nằm ở dòng của nó). Khối lệnh kiểm Điều kiện dữ liệu (422) rồi ghi. Thoát êm: flush, nạp lại
  ảnh chụp, báo người **mới** thành người được chờ, trả ra `told`. Cấm lồng hai `door()`.
- `mine(db, task, user)` — các Bước người xem làm được ngay lúc này.
- `awaiting(db, user, page, per_page)` — «Việc cần tôi làm».

### 3. `authorize` vẫn quyết ô quyền

Lượt xử lý = Cửa sổ ∧ `authorize(ô, target)` ∧ luật danh tính. Module không đọc ma trận và không có
sàn admin riêng. Hỏi thử (payload, hàng chờ) dùng `authorize()` không ghi `authz.deny`; cửa ghi dùng
`authorize_or_raise`. Cả hai luôn object-mode.

### 4. Hai câu hỏi từ cùng một bảng

**«Được làm»** (cửa ghi, nút FE) tính cả sàn admin. **«Đang được chờ»** («Việc cần tôi làm», thông
báo «tới lượt bạn») không tính sàn admin và không tính Bước tuỳ chọn, nên luôn là tập con của «được
làm». Bước chỉ có ô quyền thì người được chờ suy ngược từ ma trận quyền tại đúng địa hạt.

### 5. Ranh giới

Trạng thái con (vòng đồng thuận mở/khoá, giai đoạn hồ sơ đề xuất, danh sách Hội đồng chờ Chủ tịch,
phiếu còn chờ) thuộc Cửa sổ. **Ngoài module:** Điều kiện dữ liệu (nút vẫn hiện, cửa trả 422 nói rõ
thiếu gì); người nhận nhắc SLA (Tập thể phụ trách do admin cấu hình); thông báo cho người quan sát
(chủ hồ sơ, người phân loại) — nơi gọi gửi sau khối `door`, trừ người đã có trong `told`.

### 6. Seam: luật thuần trên ảnh chụp, hai adapter nạp

Luật của mỗi dòng là một hàm Python thường nhận ảnh chụp Hồ sơ đã nạp sẵn (không query) và trả tập
người giữ lượt, có sàn admin hay không, lỗi khi từ chối. Ảnh chụp không phụ thuộc người xem. Hai
adapter dùng chung các hàm nạp từng phần: **một Hồ sơ** (cửa ghi, payload, thông báo) và **một lô**
(hàng chờ). Lọc thô SQL của lô = trạng thái thuộc Cửa sổ ∧ người xem có ô của dòng ở đâu đó ∧ (với
dòng không ô) Hồ sơ có tên người xem — luôn rộng hơn luật, không bao giờ hẹp hơn. Không đặt trần
ứng viên: KT-49 (2026-12-09) gỡ trần 300 của hàng chờ hiện hành vì nó cắt việc im lặng và làm tổng
đếm thiếu; lọc thô có neo (đích danh, đúng Hồ sơ) đủ để số ứng viên xấp xỉ số việc thật.

### 7. FE đọc câu trả lời của BE

Payload chi tiết trả `my_steps: list[TaskStep]`. Nút trên Hồ sơ gate bằng `my_steps`; `can()` chỉ
còn cho cổng trang (điều hướng, nút «Tạo»). `TASK_ACTIONS` giữ nhãn, icon, route — chỉ cột `gate`
đổi.

### 8. Hai kiểu chỉ định

**Chỉ định đích danh** — NCTQ mà BPĐM chọn (`proposed_approver_id`, `authority_user_id`,
`nctq_user_id`): lượt không theo ghế; người được chọn rời Ban TGĐ thì mất ô và lượt treo tới khi
BPĐM thu hồi rồi chọn lại. **Chỉ định theo ghế** — Trưởng BPCT phê duyệt hồ sơ, các lớp đánh giá
khả thi: tính lúc đọc theo người đang ngồi ghế. Lớp Thư ký khả thi: mọi Thư ký và Thư ký phụ của Bộ
phận đều giữ lượt (Trưởng chấm thay khi chưa có Thư ký); giữ ghế tại Bộ phận là đủ, không đòi thêm
`users.department_id`.

### 9. Test

Một bảng đối chiếu Bước × nhân vật (người được chọn, cùng ô mà không được chọn, admin, người ngoài):
kết quả cửa ghi thật trùng `mine`; `awaiting` trùng `mine` trừ sàn admin và Bước tuỳ chọn; thông báo
lúc thoát `door` trùng người được chờ của Bước kế; adapter lô trùng adapter một Hồ sơ. Luật được test
thuần, không DB. `test_task_pending_tier_sync.py` và các test cờ ↔ cửa kiểu KT-35 xoá dần khi bảng
đối chiếu phủ tới.

## Alternatives Considered

- **Giữ khuôn cờ `can_*` từng Bước (KT-35).** Loại: mỗi Bước mới là thêm một bản chép, và khuôn này
  đã lệch năm lần.
- **Bảng khai báo công khai, nơi gọi tự duyệt** (khoảng 11 điểm vào, DSL cho từng loại chỉ định).
  Loại: shallow — nơi gọi phải tự xếp thứ tự nạp → kiểm → ghi → báo; luật bốn mắt rơi vào nhánh
  `Custom` và mất vế SQL.
- **Một đối tượng mỗi Hồ sơ, nơi gọi tự gọi hàm báo.** Giữ phần implementation (luật là hàm thường,
  lọc thô không cần DSL), loại phần interface: quên gọi hàm báo là thông báo lệch lặng lẽ.
- **Viết luật hai lần, SQL và Python** (như `task_pending.py` hiện nay). Loại: chính là nguồn lệch.
- **Bỏ yêu cầu ô với dòng chỉ định đích danh.** Loại: người đã rời Ban TGĐ không nên duyệt; BPĐM đã
  có nút Thu hồi.
- **Đưa người nhận nhắc SLA vào module.** Loại: đó là cấu hình của admin, cố ý rộng hơn người được
  chờ.

## Consequences

- **Thứ tự lỗi đổi.** Người không giữ lượt nhận 403 trước 422 (ví dụ «Chuyển Hậu kiểm» thiếu Biên
  bản); người ngoài phiếu ở vòng đã đóng nhận 409 trước 403. Test ghim mã cũ phải sửa.
- **Người nhận thông báo đổi ở vài Bước.** Mỗi nhóm Bước liệt kê thay đổi để chủ dự án duyệt trước
  khi làm.
- **Hàng chờ tự đúng:** Chủ tịch/Phó Chủ tịch HĐ NV có phiếu FM07 và người duyệt điều chỉnh kế hoạch
  vào hàng chờ; Phó Bộ phận (vai trò 0 ô) rời hàng chờ khả thi; «Việc cần tôi làm» của admin không
  còn chứa mọi Hồ sơ.
- **Cả 43 cửa Nhiệm vụ chuyển sang `async with door(...)`.** `door()` chính là nửa đầu của runner
  chuyển bước đề xuất 2026-10-22 — runner sau này thêm trạng thái đích, lịch sử và audit vào cùng
  dòng bảng.
- **Còn một bản ngầm:** neo `authority` ở `core/authz/decision.py` vẫn tự tính «ai giữ lượt NCTQ»
  (ADR-0014). Các dòng đối chiếu của Bước `advise` canh nó.
- **Luật FE trong `AGENTS.md`** («gate action bằng `can()`») đổi cùng lát đầu: `can()` cho cổng trang,
  nút trên Hồ sơ đọc `my_steps`.
