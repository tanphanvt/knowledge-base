# Xuất danh sách Ý tưởng đang chờ Ban NCPT&CĐS xử lý (`.docx`)

Tài liệu Reference cho nút **«Xuất DS chờ Ban NCPT»** ở trang Danh sách Ý tưởng. Nút chỉ dành cho admin.
File Word liệt kê mọi Ý tưởng đang dừng ở một bước mà **người đang giữ thuộc Ban NCPT&CĐS** (Ban, Phòng
R&D, Phòng CĐS), dù người đó ngồi ghế nào: lớp đánh giá khả thi, duyệt báo cáo, chấm điểm, chốt vòng, khen
thưởng, trao giải. Bước do người Ban khác giữ thì bỏ qua. Định dạng theo phụ lục khen thưởng
([reward-proposal-report.md](reward-proposal-report.md)): logo, Times New Roman, A4 ngang, chân trang địa
chỉ + «Trang x/y». Chân trang **không** có mã biểu mẫu FM14.

> **Nguồn chân lý:**
> [`backend/app/services/ncpt_pending_report_service.py`](../../backend/app/services/ncpt_pending_report_service.py) (ai thuộc Ban, bước, người giữ, mốc, thứ tự),
> [`backend/app/services/_ncpt_pending_report_doc.py`](../../backend/app/services/_ncpt_pending_report_doc.py) (tiêu đề, tên file, render),
> [`backend/app/report_templates/y-tuong-cho-xu-ly-ncpt.docx`](../../backend/app/report_templates/y-tuong-cho-xu-ly-ncpt.docx) (khuôn),
> [`backend/app/api/v1/proposals/ncpt_pending_report.py`](../../backend/app/api/v1/proposals/ncpt_pending_report.py),
> [`frontend/src/features/proposals/components/NcptPendingReportButton.tsx`](../../frontend/src/features/proposals/components/NcptPendingReportButton.tsx).

---

## 1. Endpoint

`GET /api/v1/proposals/ncpt-pending-report` — không tham số.

| Thuộc tính | Giá trị |
|---|---|
| Quyền | `require_permission("users:manage")`. Đây là ô SYSTEM: không uỷ quyền được và không vai trò nào giữ, nên **chỉ admin** qua sàn admin. Không thêm ô mới, không migration. Guest → 403 |
| Rate limit | `10/minute`/user (render CPU-bound, ngang phụ lục khen thưởng) |
| Response | binary `application/vnd.openxmlformats-officedocument.wordprocessingml.document`, `Content-Disposition: attachment; filename="y-tuong-cho-xu-ly-ban-ncpt-{yyyymmdd}.docx"` (ngày xuất, giờ VN), `Cache-Control: no-store` |
| Rỗng | 422 `NCPT_PENDING_REPORT_EMPTY` «Hiện không có Ý tưởng nào đang chờ người của Ban NCPT&CĐS xử lý» |
| Thiếu Ban | 422 `NCPT_DEPT_NOT_FOUND`. Phát sinh khi sơ đồ tổ chức không có node `BAN_NCPT` chưa xoá |

> ⚠️ Ngoại lệ envelope có chủ đích như [`/dashboard/export`](report-export-xlsx.md)
> ([ADR-0005](../adr/0005-api-response-envelope.md)). Route tĩnh này phải include **trước**
> `/{proposal_id}` của `crud` (`api/v1/proposals/__init__.py`).

Kết quả không lọc qua `read_clause`: người xuất là admin, và nhánh hàng đợi của từng thành viên đã tự áp
phạm vi như ở «Chờ tôi xử lý».

---

## 2. Ai «thuộc Ban NCPT&CĐS»

Một tài khoản thuộc Ban khi `User.can_sign_in` (active, chưa xoá) và `users.department_id` nằm trong cây
con của Ban (`get_department_subtree_ids`). Cây con gồm chính Ban, Phòng R&D và Phòng CĐS. Hệ thống tìm Ban
theo `Department.code == NCPT_DEPT_CODE`. Ghế hội đồng và chức danh **không** được xét: Thư ký HĐ SKCT biên
chế ở Ban khác thì không thuộc Ban NCPT&CĐS.

---

## 3. Bước, người giữ, mốc «Chờ từ ngày»

Báo cáo lấy dữ liệu từ hai nguồn. Mỗi kết quả là một bộ `(hồ sơ, bước, người giữ thuộc Ban)`. Bộ không có
người giữ thuộc Ban bị bỏ. Một hồ sơ có thể chờ **hai** bước cùng lúc, khi đó ra hai dòng. Ví dụ: hồ sơ ở
`TCT_EVALUATING` vừa chờ chấm cấp TCT vừa chờ khen thưởng cấp Cơ sở.

### 3.1. Nguồn 1 — hàng đợi «Chờ tôi xử lý»

Với mỗi thành viên `m`, báo cáo chạy
`select(Proposal.id).where(deleted_at IS NULL, build_assigned_to_me_conditions(db, m))`. Nếu hồ sơ nằm trong
hàng đợi của `m` thì `m` là người giữ. Nhờ vậy «A đang giữ» trùng khớp với «A thấy hồ sơ ở Chờ tôi xử lý»,
và báo cáo không phải đặt ra luật thứ ba ([my-queue.md](my-queue.md)). Nhãn bước suy từ `status`:

| `status` | Bước | Chờ từ |
|---|---|---|
| `SUBMITTED` | Đánh giá khả thi – Lớp 1: {nhãn lớp HĐSK} | `status_changed_at` |
| `FEASIBILITY_REVIEWING` | Đánh giá khả thi – Lớp {n}: {nhãn lớp}. Lớp phối hợp ghi thêm «({tên Ban phối hợp})» | `max(evaluated_at)` các lớp đã chấm của vòng mới nhất; chưa có → `status_changed_at` |
| `REPORT_LEAD_REVIEWING` | Lãnh đạo Bộ phận chủ trì duyệt báo cáo triển khai | `status_changed_at` |
| `REPORT_SECRETARY_REVIEWING` | Thư ký HĐ SKCT xem xét báo cáo, mở vòng chấm | `status_changed_at` |
| `CS_EVALUATING` | Chấm điểm cấp Cơ sở. Gồm cả thư ký riêng chấm hộ lãnh đạo | `status_changed_at` |
| `TCT_EVALUATING` | Chấm điểm cấp TCT | `status_changed_at` |

Nhãn lớp lấy từ `LAYER_LABELS` (`core/feasibility_layers.py`). Hồ sơ của hàng đợi ở trạng thái **khác**
bảng trên bị bỏ, trong đó có `RECOGNIZED_SK_CS`. Đó là bước «chờ đề cử lên TCT» của Thư ký HĐ KHCN. Bước
này cố ý bỏ: đề cử là việc chọn lọc, và Sáng kiến cấp Cơ sở là điểm dừng hợp lệ, nên «chưa đề cử» không phân
biệt được với «không đề cử».

### 3.2. Nguồn 2 — bước hàng đợi chưa phủ (chỉ có trong báo cáo)

Điều kiện chép **đủ mọi chốt** của cửa ghi tương ứng. Thiếu một chốt là hồ sơ hiện ra mà người giữ bấm vào
lại bị từ chối, ví dụ hồ sơ nạp Excel không có vòng chấm. Người giữ được tra theo **ghế mặc định**, như
thông báo chuyển bước (`_SEAT_BASED_RECIPIENTS`), rồi giao với tập thành viên Ban.

| Bước | Điều kiện | Người giữ | Chờ từ |
|---|---|---|---|
| Thư ký HĐ SKCT chốt kết quả chấm cấp Cơ sở | `CS_EVALUATING` ∧ vòng CS mới nhất có `report_ready_at` và `auto_outcome` (`conclude_cs`) | `scope_secretary_user_ids` | `report_ready_at` |
| Ban QTNL nhập khen thưởng cấp Cơ sở | `status ∈ REWARD_EDITABLE_STATUSES` ∧ `reward_status IS NULL` ∧ vòng CS mới nhất có `auto_rank`, `final_total_score` và `auto_outcome ∈ CS_REWARDED_OUTCOMES` (`record_cs_reward` + `_cs_reward_amount`) | `REWARD_DESK/HEAD` | lần gần nhất vào `RECOGNIZED_CT_CS`/`RECOGNIZED_SK_CS` theo lịch sử (`from ≠ to`); không có → `status_changed_at` |
| Ban QTNL nhập lại khen thưởng cấp Cơ sở (bị trả lại) | như trên nhưng `reward_status = 'RETURNED'` | `REWARD_DESK/HEAD` | dòng lịch sử `from = to` mới nhất (dòng trả lại); không có → `status_changed_at` |
| Thư ký HĐ SKCT duyệt khen thưởng cấp Cơ sở | `reward_status = 'PENDING'` (`approve_cs_reward` chỉ xét điều kiện này) | `scope_secretary_user_ids` | `reward_entered_at`; không có → `status_changed_at` |
| Thư ký HĐ KHCN chốt kết quả chấm cấp TCT | `TCT_EVALUATING` ∧ vòng TCT mới nhất có `report_ready_at` và `auto_outcome` (`conclude_tct`) | `COUNCIL_KHCN` ghế Thư ký | `report_ready_at` |
| Thư ký HĐ KHCN ghi nhận trao giải cấp TCT | `RECOGNIZED_SK_TCT` ∧ `reward_status = 'APPROVED'` ∧ vòng TCT mới nhất có `final_total_score` (`record_tct_award`) | `COUNCIL_KHCN` ghế Thư ký | `max(status_changed_at, reward_approved_at)` |

- Bước nhập khen thưởng **không** xét `recognition_type`. Lý do: cửa ghi cũng không xét cột này. Hồ sơ trượt
  TCT bị xoá `recognition_type` nhưng vẫn nhập được khen thưởng cấp Cơ sở (MA-74).
- Ba cửa `conclude_tct` · `record_tct_award` · `record_cs_reward` chỉ gác bằng ô quyền. Nếu ma trận
  «Phân quyền» bị tick lệch khỏi mặc định, cả thông báo lẫn báo cáo sẽ cùng lệch. Phải sửa ở ma trận, không
  sửa ở báo cáo.

«Số ngày chờ» là số ngày lịch theo giờ VN, tính từ mốc đến ngày xuất. Cùng ngày thì bằng 0.

---

## 4. Nội dung file

**Tiêu đề** gồm 3 đoạn in hoa, căn giữa:

1. `DANH SÁCH Ý TƯỞNG ĐANG CHỜ XỬ LÝ`
2. `TẠI {Department.name IN HOA}`
3. `TÍNH ĐẾN NGÀY dd/mm/yyyy`

**Bảng** có tổng bề rộng 15451 twips như mẫu (`COLUMN_WIDTHS`):

| Cột | Rộng | Nội dung |
|---|---|---|
| STT | 708 | 1..n theo dòng |
| Ý tưởng | 4200 | Ba đoạn: tên; mã SKCT (nếu có); đường dẫn `{FRONTEND_BASE_URL}/proposals/{id}`. Đường dẫn là **siêu liên kết** và chữ hiện chính là URL, nên in ra giấy vẫn đọc được |
| Tác giả | 2900 | Chủ hồ sơ rồi đồng tác giả, mỗi người một đoạn `Họ tên – {Bộ phận}`. Dùng lại `load_authors` + `author_line` + `OrgTree.unit_code_of` của phụ lục khen thưởng |
| Bước đang chờ | 2600 | Nhãn ở §3 |
| Người đang giữ | 2400 | Chỉ người thuộc Ban, mỗi người một đoạn, sắp theo họ tên |
| Chờ từ ngày | 1500 | `dd/mm/yyyy` (giờ VN), đủ rộng để ngày không gãy dòng (`test_date_column_fits_one_line`) |
| Số ngày chờ | 1143 | số nguyên |

Dòng cuối ghi «Tổng cộng: N ý tưởng». N là số hồ sơ khác nhau, không phải số dòng.

**Thứ tự dòng**: số ngày chờ giảm dần → `submit_anchor` cũ trước → `id` → nhãn bước.

---

## 5. Khuôn Word

Khuôn dựng một lần từ `phu-luc-khen-thuong.docx`. Bản dựng giữ logo, phông chữ, lề và chân trang. Bản dựng
bỏ mã `PTSC-ADM-RG08-FM14` (cùng tab đứng trước nó), dòng «Đính kèm Phiếu đề xuất…», phần «Ghi chú» và vòng
lặp phụ lục. Thẻ `docxtpl`:

- Bảng tiêu đề: `{{ title_lines[0] }}` · `[1]` · `[2]`.
- Dòng dữ liệu `{%tr for r in rows %}` … `{%tr endfor %}`. Ô Ý tưởng chứa `{{ r.title }}`, rồi
  `{%p if r.skct_code %}{{ r.skct_code }}{%p endif %}`, rồi `{{r r.link }}`. Ô tác giả và ô người giữ là
  vòng `{%p for … %}`.
- Dòng tổng là một ô gộp 7 cột: `Tổng cộng: {{ total }} ý tưởng`.

Siêu liên kết cần `tpl.build_url_id(url)`, mà đối tượng `DocxTemplate` chỉ có trong hàm render. Vì vậy
context chỉ mang chuỗi `url`, còn `render_ncpt_pending_report` đổi chuỗi đó thành `RichText` (màu
`0563C1`, gạch chân). Render chạy `autoescape=True` (tên có `&`, `<`) trong `asyncio.to_thread`
([ADR-0007](../adr/0007-async-cpu-bound-threadpool.md)).

**Sửa khuôn bằng Word được**, nhưng thẻ phải gõ liền một mạch hoặc dán nguyên thẻ. Word cắt thẻ qua nhiều run
thì render hỏng. `tests/test_ncpt_pending_report_template.py` khoá các điểm sau: không còn `{{`/`{%`; còn
logo và «Trang»; không còn `FM14`/«Đính kèm»/«Ghi chú»; có quan hệ hyperlink tới URL hồ sơ; lưới và `tcW`
từng ô khớp `COLUMN_WIDTHS`.

---

## 6. Frontend

- Nút `outline` + icon `download`, nhãn «Xuất DS chờ Ban NCPT», đặt cạnh «Xuất phụ lục khen thưởng». Nút chỉ
  hiện khi `can(perms, 'users:manage')`.
- Khi đang tải, nút đổi thành «Đang xuất…» và bị khoá. Tải xong, file được lưu bằng `saveBlob`
  (`lib/utils/save-blob.ts`, dùng chung với modal phụ lục). Tên file dựng bằng `ncptPendingReportFilename`,
  cùng công thức với BE.
- `useMutation` **không** có `meta`, nên lỗi (kể cả 422 rỗng) đi qua toast chung của MutationCache. Body
  422 là Blob JSON; `errorInterceptor` parse sẵn thành `appError`, nhờ đó toast hiện đúng câu của BE.

---

## 7. Kiểm thử

**Backend**:

- `test_ncpt_pending_report_template.py` khoá tiêu đề, tên file, khuôn sạch, escape, siêu liên kết và
  lưới bảng.
- `test_ncpt_pending_report_service.py` khoá các luật sau: thành viên cây con, bỏ tài khoản inactive;
  từng bước ở §3 vào báo cáo khi người giữ thuộc Ban và bị bỏ khi người giữ ở Ban khác; Thư ký là tác giả
  thì tránh mặt Lớp 1; bỏ bước đề cử; bỏ hồ sơ xoá mềm; khớp «Chờ tôi xử lý»; mốc «Chờ từ ngày»; hồ sơ nạp
  Excel không ra bước khen thưởng/trao giải; một hồ sơ hai dòng; thứ tự; rỗng → 422; thiếu Ban → 422.
- `test_ncpt_pending_report_api.py` khoá: non-admin và Guest nhận 403; admin nhận đúng header; rỗng → 422.

**Frontend**:

- `NcptPendingReportButton.test.tsx` khoá: đúng tên file; nút khoá khi đang xuất; 422 hiện toast câu BE
  và không tải file.
- `list.test.tsx` khoá việc nút ẩn/hiện theo `users:manage`.

---

## Ghi nhận ngoài phạm vi

Nhánh `RECOGNIZED_SK_CS` của hàng đợi (`_proposal_list.py`) giữ **mọi** Sáng kiến cấp Cơ sở trong «Chờ tôi
xử lý» của Thư ký HĐ KHCN và không có hạn dừng. Nhóm này gồm cả hồ sơ đã hoàn thành, hồ sơ nạp Excel và hồ
sơ Loại B đang bị khoá nút đề cử. Báo cáo này né nhánh đó bằng cách bỏ trạng thái `RECOGNIZED_SK_CS`. Sửa
chính hàng đợi là việc riêng.

## Liên quan

- [my-queue.md](my-queue.md) — «Chờ tôi xử lý», nguồn 1 của báo cáo.
- [reward-proposal-report.md](reward-proposal-report.md) — phụ lục khen thưởng, khuôn gốc và helper tác giả.
- [reward-approval-flow.md](reward-approval-flow.md) — khen thưởng cấp Cơ sở 2 bước.
- [feasibility-layers.md](feasibility-layers.md) — vòng khả thi lớp động, nhãn lớp.
