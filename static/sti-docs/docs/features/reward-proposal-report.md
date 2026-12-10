# Xuất Phụ lục đề xuất khen thưởng Sáng kiến / Cải tiến (`.docx`)

Tài liệu Reference cho nút **«Xuất phụ lục khen thưởng»** ở trang Danh sách Ý tưởng. Sau khi vòng chấm
cấp Cơ sở **đủ phiếu**, Thư ký HĐ SKCT lập Phiếu đề xuất công nhận và khen thưởng; hai phụ lục đính kèm
phiếu đó (PL1 Sáng kiến, PL2 Cải tiến) trước đây gõ tay, nay sinh thẳng từ hệ thống **đúng mẫu PTSC**:
logo, Times New Roman, A4 ngang, chân trang địa chỉ + mã biểu mẫu `PTSC-ADM-RG08-FM14` + «Trang x/y».

> **Nguồn chân lý:**
> [`backend/app/services/reward_report_service.py`](../../backend/app/services/reward_report_service.py) (chọn hồ sơ, tiền, thứ tự),
> [`backend/app/services/_reward_report_doc.py`](../../backend/app/services/_reward_report_doc.py) (định dạng, tiêu đề, cây khối, render),
> [`backend/app/report_templates/phu-luc-khen-thuong.docx`](../../backend/app/report_templates/phu-luc-khen-thuong.docx) (khuôn),
> [`backend/app/api/v1/proposals/reward_report.py`](../../backend/app/api/v1/proposals/reward_report.py),
> [`frontend/src/features/proposals/components/RewardReportExportModal.tsx`](../../frontend/src/features/proposals/components/RewardReportExportModal.tsx).

---

## 1. Endpoint

`GET /api/v1/proposals/reward-proposal-report`

| Thuộc tính | Giá trị |
|---|---|
| Quyền | `require_permission("proposals:conclude_cs")` — Thư ký HĐ SKCT + admin; không thêm ô mới vào catalog |
| Rate limit | `10/minute`/user (render CPU-bound, ngang `/dashboard/export`) |
| `kind` | `ALL` (mặc định) · `SK` · `CT` |
| `submitted_from`, `submitted_to` | bắt buộc, `from ≤ to` (sai → 422 `VALIDATION_ERROR`, `details.field = "submitted_from"`) |
| `org` | `HQ` (mặc định) · `ALL` · `UNIT` — `UNIT` bắt buộc `unit_id` là một Đơn vị `SUBSIDIARY` (sai → 422, `details.field = "unit_id"`) |
| `doc_no` (≤ 20) · `doc_date` | tuỳ chọn — in vào dòng «(Đính kèm Phiếu đề xuất số …/ĐX-HĐSK, ngày …)», bỏ trống thì để chấm chấm điền tay |
| `sk_ranks` · `ct_ranks` | tuỳ chọn, **lặp được** (`?sk_ranks=LOAI_A&sk_ranks=LOAI_DAC_BIET`), mỗi giá trị ∈ `LOAI_B` · `LOAI_A` · `LOAI_DAC_BIET` (sai → 422 `VALIDATION_ERROR`). PL1 chỉ đọc `sk_ranks`, PL2 chỉ đọc `ct_ranks`; bỏ trống = mọi loại |
| `criteria` | tuỳ chọn, lặp được, ∈ `novelty` · `effectiveness` · `applicability` — mỗi giá trị thêm một cột điểm tiêu chí (§3) |
| Response | binary `application/vnd.openxmlformats-officedocument.wordprocessingml.document`, `Content-Disposition: attachment; filename="phu-luc-de-xuat-khen-thuong-{sk\|ct\|sk-ct}-{yyyymmdd}-{yyyymmdd}.docx"`, `Cache-Control: no-store` |
| Rỗng | 422 `REWARD_REPORT_EMPTY` (sau mọi bộ lọc, kể cả lọc loại) — không trả file trắng để khỏi đính kèm nhầm |

> ⚠️ Ngoại lệ envelope có chủ đích như [`/dashboard/export`](report-export-xlsx.md)
> ([ADR-0005](../adr/0005-api-response-envelope.md)). Route tĩnh này phải include **trước**
> `/{proposal_id}` của `crud` (`api/v1/proposals/__init__.py`), nếu không bị nuốt thành 422 parse id.

---

## 2. Chọn hồ sơ

Một hồ sơ vào phụ lục khi **đồng thời**:

1. Vòng chấm cấp Cơ sở **mới nhất** (`round_number` lớn nhất, chưa xoá) có `report_ready_at` (đủ phiếu)
   và `auto_outcome` = `SK_CS` (→ PL1) hoặc `CT` (→ PL2). Vòng chưa chốt vẫn ra — file phản ánh kết quả tại
   lúc xuất.
2. `status` ∈ `CS_EVALUATING` · `RECOGNIZED_CT_CS` · `RECOGNIZED_SK_CS` · `TCT_EVALUATING` ·
   `RECOGNIZED_SK_TCT` · `AWARDED_TCT` (`REPORTABLE_STATUSES`). Trượt TCT hoặc nộp lại thì hệ thống xoá
   `recognition_type` nhưng **không** xoá vòng Cơ sở cũ — thiếu chốt này hồ sơ lọt phụ lục với tiền mà
   màn khen thưởng không hiện.
3. `submit_anchor(Proposal)` nằm trong khoảng ngày nộp, ranh giới ngày theo giờ VN.
4. Trong phạm vi đọc của người bấm (`apply_dashboard_scope` → `read_clause`).
5. Đúng **khối** theo `proposals.department_id` leo cây: nhánh Cơ quan TCT **và Ban dự án** → `HQ`; nhánh
   một Đơn vị `SUBSIDIARY` → Đơn vị đó; `ALL` không lọc.
6. `auto_rank` thuộc `sk_ranks` (hồ sơ PL1) hoặc `ct_ranks` (hồ sơ PL2) khi tham số đó có giá trị. Lọc
   xong mà một phụ lục rỗng thì bỏ phụ lục đó, phụ lục còn lại vẫn ra.

**Hồ sơ nạp từ Excel lịch sử không vào phụ lục** — chúng không có vòng chấm nên không «đủ phiếu», và
không có điểm để tính tiền. Khoảng thời gian chỉ có dữ liệu import → 422 `REWARD_REPORT_EMPTY`.

---

## 3. Nội dung

| Cột | Nguồn |
|---|---|
| STT | 1..n |
| Tên sáng kiến / Tên cải tiến | `title` |
| Giá trị làm lợi ước tính | `saving_vnd_year` → `1.172.000.000 VNĐ`; không có → `benefit_qualitative`; không có nốt → «Chưa đánh giá được số tiền làm lợi» |
| Xếp loại | Hai đoạn trong ô: `SK loại B/A/Đặc biệt` · `CT loại …` từ `auto_rank`, rồi `(80 điểm)` từ `final_total_score` (thang 100) để đối chiếu với màn chấm |
| Tính mới (/30) · Hiệu quả (/40) · Ứng dụng (/30) | **Chỉ khi tick** (`criteria`): `final_score_novelty` · `final_score_effectiveness` · `final_score_applicability` của cùng vòng chấm, ô chỉ ghi số. Thứ tự cột cố định, đứng sau Xếp loại; mỗi cột 1100 twips lấy đều từ cột Tên và Tác giả nên tổng bề rộng bảng giữ 15451 (`column_widths`) |
| Tác giả | Chủ hồ sơ rồi đồng tác giả theo `sort_order`, mỗi người **một đoạn**: `Họ tên – {Bộ phận}` |
| Mức thưởng (Triệu đồng) | `award_amount_vnd(bands_for_recognition(auto_outcome), auto_rank, final_total_score)` (đã làm tròn tới trăm nghìn) ghi bằng `millions_label`: một chữ số thập phân, dấu chấm — `24.500.000` → `24.5`, chẵn triệu → `43` |
| Tổng cộng | Cộng tiền VND của các dòng rồi mới đổi sang triệu bằng cùng `millions_label` |

- **Mức thưởng LUÔN tính theo điểm** ([ADR-0016](../adr/0016-tien-thuong-noi-suy-theo-diem.md)) — cùng hàm
  với `reward_suggested_amount_vnd` ở màn khen thưởng; **không** đọc `reward_amount_vnd` đã nhập. Bảng dải
  chọn theo `auto_outcome` vì vòng chưa chốt thì `recognition_type` còn NULL.
- **Bộ phận**: leo từ `users.department_id` lên node ngay dưới node chứa (TCT / Cơ quan TCT) — tức Ban, Đơn
  vị hoặc Ban dự án; in `code` bỏ tiền tố `BAN_`, `_` → khoảng trắng (`BAN_KTSX` → `KTSX`). Hệ thống chưa có
  tên viết tắt bộ phận. Không có bộ phận → chỉ họ tên.
- **Tác giả đã bị xoá mềm vẫn in tên** — tư cách tác giả là sự thật lịch sử (khác báo cáo `.xlsx`).
- **Thứ tự**: Đặc biệt → A → B, rồi điểm giảm dần, rồi ngày nộp, rồi `id`.
- **Tiêu đề**: số phụ lục cố định theo loại (SK luôn PL1, CT luôn PL2). Cụm cấp: `HQ` → «CẤP CƠ QUAN TỔNG
  CÔNG TY», một Đơn vị → «CẤP {TÊN ĐƠN VỊ}», `ALL` → «CẤP CƠ SỞ» (tránh «cấp Tổng công ty» — đó là cấp xét
  cao hơn). Kỳ: trọn một năm dương lịch → «NĂM 2026», khác → «TỪ NGÀY … ĐẾN NGÀY …». Tiêu đề là **3
  đoạn** ngắt đúng chỗ mẫu ngắt (`section_title_lines`) — gộp một dòng là chữ tràn mép ô khi in.
- **Cả hai** → một file: PL1, ngắt trang, PL2. Phụ lục không có hồ sơ thì bỏ hẳn.
- PL2 mẫu 2024 có phần II (hiệu quả thực hiện, «Giải ba») và III (khen thưởng tập thể) — quy chế RG01 hiện
  hành không có hai khoản này nên PL2 dùng **một bảng cùng cột PL1**.

---

## 4. Khuôn Word

Khuôn dựng từ chính file PL1 gốc: xoá hết dữ liệu thật năm 2024, xoá `customXml/*` + `docProps/custom.xml`
(metadata SharePoint), đặt người soạn trong `docProps/core.xml` thành `PTSC`, rồi thay dữ liệu bằng thẻ
`docxtpl`:

- `{%p for s in sections %}` bao trọn bảng tiêu đề → bảng dữ liệu → ghi chú; đầu vòng
  `{%p if not loop.first %}` + một đoạn ngắt trang.
- Bảng tiêu đề: 3 đoạn `{{ s.title_lines[0] }}` · `[1]` · `[2]` (đoạn giữa giữ thụt lề phải 0 — mẫu
  gốc thụt âm), `{{ s.attachment_line }}`. Bảng dữ liệu: `{{ s.name_header }}`, dòng
  `{%tr for r in s.rows %}` … `{%tr endfor %}`, ô Xếp loại 2 đoạn `{{ r.rank }}` + `{{ r.score }}`, 3 ô
  tiêu chí `{{ r.novelty }}` · `{{ r.effectiveness }}` · `{{ r.applicability }}`, ô tác
  giả `{%p for a in r.authors %}{{ a }}{%p endfor %}`,
  dòng tổng `{{ s.total }}`. Ghi chú: run đậm «Ghi chú: » + `{{ s.note }}`.
- **Khuôn chứa sẵn đủ 3 cột tiêu chí** (chỉ số lưới 4..6). Trước khi render, `_fit_columns` xoá cột không
  tick khỏi cây XML, bớt `gridSpan` ô gộp (hàng vòng lặp, «Tổng cộng») và đặt lại `tcW` theo
  `column_widths`. Không dùng `{%tc %}` của docxtpl vì thẻ đó không tính lại bề rộng — bảng lệch khổ.
  Sửa khuôn mà dời cột tiêu chí là `test_template_has_criterion_columns` đỏ.

**Sửa khuôn bằng Word được**, nhưng gõ lại thẻ thì phải gõ liền một mạch (hoặc dán nguyên thẻ) — Word cắt
thẻ qua nhiều run là render hỏng. `tests/test_reward_report_template.py` render thử và khẳng định không
còn `{{`/`{%`, còn logo + chân trang, và khuôn không mang dữ liệu 2024. Render chạy `autoescape=True`
(tên có `&`, `<`) trong `asyncio.to_thread` ([ADR-0007](../adr/0007-async-cpu-bound-threadpool.md)).

---

## 5. Frontend

- Nút `outline` + icon `download` cạnh «Tạo ý tưởng», chỉ hiện khi `can(perms, 'proposals:conclude_cs')`.
- Modal RHF + zod: Loại (Cả hai/Sáng kiến/Cải tiến) · Khối (Cơ quan TCT / từng Đơn vị từ
  `useDepartments({ org_type: 'SUBSIDIARY' })` / Tất cả) · Ngày nộp từ–đến (mặc định trọn năm hiện tại) ·
  Số + ngày phiếu đề xuất · «Loại Sáng kiến» / «Loại Cải tiến» (`MultiSelectChip`, chỉ hiện ô của phụ lục
  đang chọn; ô bị ẩn thì không gửi) · «Thêm cột điểm tiêu chí» (3 checkbox).
- `meta.skipGlobalError`: **mọi lỗi hiện ngay trong modal** (modal giữ mở để đổi điều kiện), không toast.
  Lỗi 422 về dạng Blob JSON được `errorInterceptor` parse sẵn thành `err.appError`.
- Tên file phía client dựng bằng `rewardReportFilename` — cùng công thức BE.

---

## 6. Kiểm thử

**Backend**: `test_reward_report_template.py` (khuôn + render, lưới/`gridSpan` theo tổ hợp tiêu chí) ·
`test_reward_report_format.py` (định dạng, cây khối, `column_widths`) · `test_reward_report_service.py`
(chọn hồ sơ, tiền, thứ tự, khối, phạm vi đọc, biên ngày VN, lọc loại, điểm tiêu chí) ·
`test_reward_report_api.py` (403, header, 422, tham số lặp).

**Frontend**: `RewardReportExportModal.test.tsx` (tham số, tải file, 422 inline không toast, chặn ngày ngược,
lọc loại + tiêu chí, ô loại bị ẩn không gửi) ·
`list.test.tsx` (nút ẩn/hiện theo quyền).

---

## Liên quan

- [report-export-xlsx.md](report-export-xlsx.md) — báo cáo tổng hợp `.xlsx` cùng kiểu endpoint binary.
- [reward-approval-flow.md](reward-approval-flow.md) — khen thưởng cấp Cơ sở 2 bước (nơi số tiền thật được nhập).
- [council-scoring.md](council-scoring.md) — đủ phiếu, `auto_outcome`/`auto_rank`.
