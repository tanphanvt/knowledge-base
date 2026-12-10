# ADR-0015: Rút gọn vòng Giải thưởng Nhiệm vụ KHCN + cố định người duyệt hồ sơ

- **Status:** Accepted
- **Date:** 2026-08-17 · **Đồng bộ code:** 2026-09-02
- **Deciders:** Chủ dự án (7 điều chỉnh nghiệp vụ sau vòng dùng thử luồng Nhiệm vụ)
- **Liên quan:** [khcn-task-workflow.md](../features/khcn-task-workflow.md) (WHAT — state machine, biểu mẫu) · [rbac.md](../rbac.md) (ma trận ô) · [ADR-0014 RBAC v7](./0014-rbac-v7-hybrid.md)

## Context

Luồng Nhiệm vụ KHCN chạy hết vòng đời lần đầu ở bản demo. Ba chỗ lộ ra là **nghi thức chứ
không phải kiểm soát** — mỗi chỗ thêm một ghế phải chờ mà không thêm thông tin nào cho
quyết định:

1. Sau khi Hội đồng chấm FM12 và hệ thống tự xếp loại theo ngưỡng điểm cố định
   (51 → Loại B · 71 → Loại A · 86 → Đặc biệt), hồ sơ vẫn dừng ở `AWARD_RECOGNIZING` chờ
   Tổng Giám đốc **công nhận** đúng con số máy vừa tính.
2. Phiếu chấm FM12 do **Hội đồng KHCN** chấm — hội đồng của luồng **Ý tưởng cấp Tổng công
   ty**, không phải hội đồng đã thẩm định FM07 của chính nhiệm vụ đó.
3. Modal «Phân công lập hồ sơ» bắt người phân công **chọn** Người phê duyệt từ một danh
   sách, trong khi thực tế chỉ có đúng một người được ký: Trưởng Bộ phận chủ trì. Danh
   sách ấy còn cho chọn cả Thư ký — người không có thẩm quyền phê duyệt hồ sơ.

Kèm theo là ba chỗ nhỏ hơn cùng tính chất: khối «Hồ sơ kết thúc» gắn nhãn «tuỳ chọn» nhưng
không có bước nào đóng vòng đời lại; mục «Ghi nhận đăng ký SHTT» chưa từng dùng; và FM09
gộp «kiến nghị» vào chung ô «kết luận» nên người đọc báo cáo không tách được đề xuất hành
động khỏi nhận định.

## Decision

### 1. Bỏ hẳn bước «Công nhận xếp loại» của Tổng Giám đốc

`AWARD_REVIEWING --conclude(ELIGIBLE)--> AWARD_GRANTING` — Thư ký Hội đồng chốt xét duyệt
là **ghi luôn** `award_type` / `recognized_at` / `recognized_by`, không qua trạng thái trung
gian.

**WHY:** xếp loại là **hàm của điểm**, không phải phán quyết. Ngưỡng nằm trong code
(`NV_AWARD_TIER_THRESHOLDS`), điểm nằm trong phiếu, hai thứ đó ra đúng một kết quả. Một chữ
ký xác nhận lại con số máy tính ra không thêm thông tin — nó chỉ thêm một ghế phải chờ, và
khi ghế đó là Tổng Giám đốc thì thời gian chờ tính bằng tuần. Thẩm quyền thật của TGĐ nằm ở
**tiền**: `grant_award` (quyết định trao giải, có số quyết định và mức thưởng) vẫn nguyên.

**Hệ quả kèm theo — phải biết trước khi tưởng là bug:** cửa tham mưu `AWARD` của Thư ký
riêng NCTQ chết theo (4 cửa còn 3), vì cửa ấy tồn tại để tham mưu cho đúng chữ ký vừa bỏ.

### 2. FM12 do Hội đồng NHIỆM VỤ chấm, không phải Hội đồng KHCN

Ô `tasks:score_award` và `tasks:conclude_award_review` chuyển từ `(COUNCIL_KHCN, …)` sang
`(COUNCIL_TASK, …)` + Bộ phận đầu mối.

**WHY:** Hội đồng KHCN là hội đồng của luồng **Ý tưởng** cấp Tổng công ty — nó không đọc
FM06/FM07 của nhiệm vụ này, không dự nghiệm thu, không biết hồ sơ. Hội đồng Nhiệm vụ thì
**đã thẩm định chính nhiệm vụ đó** ở `APPRAISING`; chấm khen thưởng là việc của người biết
hồ sơ. Nhóm C không lập hội đồng → Bộ phận đầu mối chấm, đúng khuôn `appraise` /
`close_acceptance` đã dùng từ đợt-4, không đẻ luật mới.

Chốt (`conclude_award_review`) tách khỏi chấm (`score_award`): Thư ký chốt nhưng **không**
có phiếu — bỏ `SECRETARY` khỏi tập người chấm để Thư ký không tự chấm rồi tự chốt.

### 3. Người phê duyệt hồ sơ là Trưởng Bộ phận chủ trì, cố định theo cơ cấu

Ô `tasks:approve_dossier` rời vai `TASK_TEAM/APPROVER` (3 vai còn **2**: `EXECUTOR`,
`CHECKER`) về `(FUNCTIONAL_DEPT, HEAD)` + `(TEAM, HEAD)`. Modal phân công mất picker
«Người phê duyệt».

**WHY nghiệp vụ:** phê duyệt hồ sơ là thẩm quyền gắn với **chức vụ**, không phải phân công
theo việc. Cho chọn tức là cho phép chọn sai — và danh sách cũ có cả Thư ký.

**WHY kỹ thuật (phần dễ bị gỡ nhầm):** ô neo `dept` **một mình là chưa đủ**.
`decision._target_dept_ids` quét **cả hai** cột `department_id` và `lead_department_id`, rồi
so với **cả cây con** của bộ phận mà vai trò đứng — nên một Trưởng phòng thuộc Ban chủ trì
vẫn lọt cửa `dept`. Vì thế `assert_lead_head` (khớp **đúng** `lead_department_id`) là **thành
phần bắt buộc của luật**, không phải phòng thủ thừa. Gỡ nó đi thì cổng test vẫn xanh còn
nghiệp vụ thì sai — cấm gỡ.

Đi kèm là guard **G1**: không xếp Trưởng BPCT vào ghế **Thực hiện** (`EXECUTOR`) — soạn rồi
tự duyệt là còn một mắt (`422 TASK_ASSIGNMENT_HEAD_CONFLICT`, `task_assignment_service.py`).
Ghế Kiểm tra **cố ý KHÔNG chặn**: «Kiểm tra kiêm Phê duyệt vẫn cho phép» là quyết định cũ còn
hiệu lực — Bộ phận 2 người vẫn lập nổi hồ sơ mà hồ sơ vẫn đủ hai mắt (soạn ≠ kiểm); siết cả
hai ghế là Bộ phận nhỏ không lập được hồ sơ.

### 4. `CLOSED` — terminal duy nhất, đòi đủ hồ sơ kết thúc

Thêm status `CLOSED` + ô `tasks:close_task` + `POST /tasks/{id}/close`. Hai mục «Quyết toán
kinh phí» và «Thanh lý hợp đồng» **bỏ nhãn «tuỳ chọn»** và trở thành điều kiện đóng; mục
«Ghi nhận đăng ký SHTT» **gỡ hẳn** (3 mục còn 2).

**WHY:** hai mục ấy là chứng từ tài chính bắt buộc của một nhiệm vụ đã tiêu ngân sách — gọi
chúng là «tuỳ chọn» thì trên thực tế chúng không bao giờ được nhập. Nhưng **chặn giữa luồng**
cũng sai: quyết toán thường xong sau khi trao giải. Cách duy nhất đúng là chặn ở **cửa cuối**:
ghi lúc nào cũng được từ `POST_AUDIT`, nhưng thiếu thì không đóng được (422 nêu **đích danh**
mục còn thiếu). SHTT gỡ vì đăng ký sở hữu trí tuệ là quy trình pháp lý riêng, không phải
chứng từ kết thúc nhiệm vụ.

**Guard G2:** `CLOSED` **cố ý không** nằm trong `CLOSURE_STATUSES` — đóng rồi thì hồ sơ kết
thúc khoá lại, không ghi đè được nữa. Đây là điểm khác biệt duy nhất giữa `CLOSED` và các
status closure khác; ai «sửa cho đều» sẽ mở lại cửa ghi sau khi đóng.

`CLOSED` đến từ **hai** nhánh: `AWARD_COMPLETED` (đã trao giải) và `REWARD_PROPOSAL` sau
`decline_award` (không đề xuất khen thưởng) — nhánh thứ hai bắt buộc phải có, nếu không hồ
sơ từ chối khen thưởng sẽ treo vĩnh viễn.

### 5. Biểu mẫu: FM09 tách mục 7/8, FM06 thêm mục 10, FM11 nhị phân

- FM09: 7 mục → **8** (tách «Kiến nghị & phương án khai thác» khỏi «Kết luận») + cho đính
  kèm minh chứng (kind `REPORT` mở thêm cho **người Thực hiện** — người nộp FM09 cũng phải là
  người đính kèm được minh chứng cho nó).
- FM06: 8 mục → **9** (thêm «10. Kế hoạch hậu kiểm» — nhóm A/B).
- FM11 «Xếp loại đã đạt»: **`DAT` / `KHONG_DAT`**, hằng riêng `FM11_PRIOR_GRADE_OPTIONS`.

**WHY hằng riêng:** FM11 hỏi «nhiệm vụ này đã từng đạt chưa» (nhị phân), khác hẳn xếp loại
**Giải thưởng** (`SK_AWARD_BANDS`, B/A/Đặc biệt — [ADR-0016](./0016-tien-thuong-noi-suy-theo-diem.md); `NV_AWARD_AMOUNTS_VND` đã xoá) gắn với mức tiền. Mượn chung một hằng
thì lần sau sửa mức thưởng sẽ đổi luôn miền giá trị của câu hỏi kia. Test khoá hai miền
không giao nhau.

### 6. Font mono: Roboto Mono thay JetBrains Mono

**WHY:** số `0` của JetBrains Mono có **chấm bên trong** và không tắt được bằng
`font-feature-settings` (feature `zero` chỉ đổi sang `0` gạch chéo). Mã SKCT/NV và số tiền
VND đều đi qua `.mono` — tức chấm ấy nằm đúng chỗ người dùng đọc số nhiều nhất.

## Consequences

**Tích cực**

- Vòng Giải thưởng ngắn đi một trạng thái và một ghế chờ; `TaskStatus` giữ nguyên **20**
  (−`AWARD_RECOGNIZING`, +`CLOSED`), catalog quyền giữ nguyên **77 ô / 19 resource**
  (−`recognize_award`, +`close_task`).
- Vòng đời có terminal thật: `completed_at` không còn là cách duy nhất biết «xong».
- Luật bốn mắt của vòng lập hồ sơ mạnh lên: người duyệt đến từ cơ cấu, không do người phân
  công chọn.

**Chi phí / rủi ro**

- **Bắt buộc `make reset-db`.** Baseline `001` đổi (`ck_tasks_status`, `ck_task_assignments_role`,
  3 cột SHTT, 2 cột biểu mẫu mới) — chưa reset thì mọi thao tác Nhiệm vụ chết ở tầng DB với
  lỗi không đọc được.
- FE/BE phải lên **cùng lúc**: `can_recognize_award` biến mất khỏi payload, `CLOSED` là giá
  trị status mới.
- Bản dịch v5→v6 (`test_seat_grant_defaults.py`) phải khai **cả hai đầu** của mỗi ô đổi chủ
  (`CELL_MOVES`) — khai một đầu thì một trong hai chiều của bất biến sẽ nới ra trong im lặng.
