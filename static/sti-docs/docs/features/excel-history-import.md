# Import lịch sử từ Excel (Ý tưởng + Nhiệm vụ KHCN)

Tài liệu Reference cho **pipeline nhập hồ sơ đã kết thúc** (công nhận + không công nhận các năm trước)
từ Excel legacy vào DB — để Thư viện tri thức/cảnh báo trùng, [Wall of Fame](wall-of-fame.md), dashboard
Giá trị/funnel/export có dữ liệu nhiều năm ngay từ ngày đầu, và làm kho nguồn cho C2 "áp dụng lại".
Hiện chạy qua **CLI** (admin UI = follow-up có trigger, chưa làm). Ngoại lệ duy nhất (2026-10-26): nhãn
**«Chờ chấm cấp Cơ sở»** nạp hồ sơ giấy CHƯA chấm cấp Cơ sở vào bước chờ Thư ký HĐ SKCT mở vòng chấm
(§2, đoạn «Hồ sơ chờ chấm cấp Cơ sở»).

**Một gói = 2 luồng.** Cùng một workbook mang sheet `YTuong` (Ý tưởng) và sheet `NhiemVu`
(Nhiệm vụ KHCN); cây `files/` phục vụ cả hai. Hai sheet phụ `KeHoach` + `ChiSo` (2026-09-04) dùng
CHUNG cho cả hai luồng, khoá theo **Mã SKCT / Mã NV**. Sheet nào trống thì luồng đó bỏ qua (gói chỉ-Ý-tưởng
của v2 đầu vẫn chạy y nguyên), nhưng **all-or-nothing áp TOÀN GÓI**: lỗi ở sheet nào cũng chặn cả hai.

> **Nguồn chân lý:**
> [`backend/app/services/proposal_import_service.py`](../../backend/app/services/proposal_import_service.py)
> (luồng Ý tưởng — 4 hàm: `build_template` / `parse_workbook` / `validate` / `commit_rows`;
> `build_template` dựng workbook chung cho cả 2 luồng),
> [`task_import_service.py`](../../backend/app/services/task_import_service.py)
> (luồng Nhiệm vụ — `append_nhiemvu_template` / `parse_nhiemvu_sheet` / `validate_tasks` / `commit_task_rows`),
> [`_import_common.py`](../../backend/app/services/_import_common.py) (helper dùng chung 2 luồng),
> [`plan_import_service.py`](../../backend/app/services/plan_import_service.py)
> (2 sheet Kế hoạch triển khai — `append_plan_template` / `parse_plan_sheets` / `validate_plans` /
> `write_record_plan`; `validate_plans` là hàm THUẦN, không nhận session),
> [`import_package.py`](../../backend/app/services/import_package.py) (quét gói + validate offline),
> [`import_uploader.py`](../../backend/app/services/import_uploader.py) (upload 3 pha),
> [`backend/scripts/import_history.py`](../../backend/scripts/import_history.py) (CLI),
> `Makefile` (targets `import-template` / `import-history`).
> Design-time WHY: spec `2026-07-18-excel-history-import-design.md` (v1) và
> `2026-07-29-history-import-v2-design.md` (v2 — gói file + luồng Nhiệm vụ) — đã dọn khỏi repo,
> xem git history.

---

## 1. Cách chạy

```bash
make import-template OUT=goi-import               # OUT không đuôi .xlsx → sinh GÓI (ho-so.xlsx + files/)
make import-template [OUT=x.xlsx]                 # có đuôi .xlsx → chỉ workbook (4 sheet)
make import-history SRC=goi-import [COMMIT=1] [ACTOR=email] [BATCH=ten] [CLEANUP=1]
```

- `SRC` nhận **file `.xlsx`** (import text-only như v1) hoặc **thư mục gói** — CLI tự nhận diện.
  `FILE=` cũ vẫn chạy (fallback).
- **Dry-run là mặc định** (parse + validate + quét gói + in **bảng đối chiếu** tệp→giai đoạn→kind +
  tổng dung lượng, KHÔNG ghi/KHÔNG upload); `COMMIT=1` mới ghi thật. **All-or-nothing TOÀN GÓI:** 1 dòng
  hoặc 1 tệp lỗi ở BẤT KỲ luồng nào → không ghi gì, exit 1, báo lỗi tiếng Việt có tiền tố luồng
  (`Ý tưởng — dòng 14: Đơn vị "…" không có trong danh mục` · `Nhiệm vụ — dòng 3: …` ·
  `files/YT-001/giai-doan-la: mã giai đoạn không hợp lệ…`). Dry-run cũng in **cảnh báo không chặn**
  (thư mục rỗng, lệch ngưỡng phân loại NV).
- `ACTOR` (mặc định: admin active đầu tiên) → `history.changed_by`/`actor_id` + audit + `uploaded_by`.
- `BATCH` (mặc định: tên thư mục/tên file) = namespace path trên storage. Giá trị truyền tay
  **cũng qua `sanitize_filename`** (batch là một segment của `storage_path` — `BATCH="Đợt 1/2026"`
  thành `Dot_1_2026`). `CLEANUP=1` (chỉ đúng giá trị `1`) mới xoá object mồ côi ở pha đối soát.
- **Một batch chỉ 1 lần chạy tại một thời điểm:** CLI giữ `pg_try_advisory_lock` session-level
  (key blake2b của `import-batch|{batch}`) suốt pha A→C; batch đang bị giữ → exit 1 ngay, chưa
  upload/ghi gì. Vì sao bắt buộc: §3, mục "Khoá đợt".
- **Ghi nhầm thì gỡ được:** `python scripts/import_history.py undo-batch <tên-lô>` — dry-run mặc định,
  xem [§8](#8-gỡ-một-lô-đã-ghi--undo-batch-2026-09-03).
- Service seam 4 hàm/luồng là **seam cho admin UI sau này** (upload → preview → commit bọc đúng 4 hàm);
  `commit_rows`/`commit_task_rows` KHÔNG tự commit transaction — caller quản (đúng BE-H5). Admin UI về
  sau tái dùng `import_package`/`import_uploader`, **không** tái dùng CLI.

## 2. Template (hợp đồng dữ liệu)

Template **sinh bằng lệnh** (không phải file tĩnh) vì sheet danh mục + dropdown DataValidation đọc
thẳng từ DB (mã Lĩnh vực, tên Đơn vị luôn khớp hiện trạng). **10 sheet:** `YTuong` (mỗi dòng 1 Ý tưởng,
**30 cột**) · `LoiIch` (chỉ tiêu làm lợi Trước → Sau RIÊNG Ý tưởng, mỗi dòng 1 chỉ tiêu, 6 cột — 2026-11-12,
§4e) · `NhiemVu` (mỗi dòng 1 Nhiệm vụ KHCN, **31 cột**) · `KeHoach` (mỗi dòng 1 **công việc**,
11 cột) · `ChiSo` (mỗi dòng 1 chỉ số, 4 cột) · **3 sheet phụ lục RIÊNG Nhiệm vụ** (2026-09-05, §4d):
`NganSach` (3 cột) · `RuiRo` (5 cột) · `BaoCao` (Mã NV + 8 mục FM09, 1 dòng/nhiệm vụ) · `DanhMuc` (nguồn dropdown: Lĩnh vực
cột A/B, Đơn vị cột C — **không** liệt kê node chứa vì cả hai luồng chặn chúng (§5, KT-40), **Nhóm ngành
cột D**) · `HuongDan` (hướng dẫn 5 nhóm sheet + 2 dòng ví dụ).
Ngày nhận `dd/mm/yyyy` hoặc chỉ `yyyy` (→ quy ước 01/07). Cột tiền là số nguyên VND.

Cột đầu tiên là **mã NGHIỆP VỤ của chính hồ sơ**: `Mã SKCT` ở sheet `YTuong`, `Mã NV` ở sheet
`NhiemVu` (2026-09-04). Nó là **tên thư mục** trong `files/` và là khoá nối sang các sheet
`KeHoach`/`ChiSo`/`LoiIch` — chỉ bắt buộc khi hồ sơ có tệp đính kèm hoặc có dòng ở các sheet đó; hồ sơ
text-only để trống. Vì kiêm tên thư mục nên mã phải nằm trong `[A-Za-z0-9_-]`, ≤50 ký tự. `Mã NV` còn được lưu
nguyên vào DB; **`Mã SKCT` thì không** (2026-10-26): mã SKCT của hồ sơ do hệ thống cấp lúc nạp (§4), mã
ở cột A chỉ được chép vào lịch sử hồ sơ.

> **Trước 2026-09-04 có thêm cột `"Mã HS"` riêng** làm khoá gói, đứng cạnh `Mã SKCT`/`Mã NV`.
> Ngoài đời không có "mã hồ sơ" nào như vậy — hai cột mã cạnh nhau thì người điền chép nhầm cột là
> chuyện sớm muộn. Bỏ hẳn cột ấy và cho mã nghiệp vụ lên cột A: **đây là lần DUY NHẤT bảng cột bị đổi
> giữa chừng**, nên `S→R`, `Y→X` (YTuong) và `K→J`, `M→L` (NhiemVu) đã tính lại trong `build_template`,
> khoá ở `tests/test_proposal_import_template.py`. Hai không gian mã rời nhau (tiền tố SKCT là mã Lĩnh
> vực, tiền tố NV là `MON/MOF/FLT/PLG/OSV`) nên lưới "một mã ở CẢ 2 sheet" của CLI giờ là lưới an toàn,
> không còn là luật người điền phải nhớ.

`Nhóm ngành` phải để trong `DanhMuc` cột D (không dùng list inline) vì label có dấu phẩy
(`Cơ khí, xây lắp trên bờ`) — Excel coi dấu phẩy là dấu tách giá trị.

**Sheet `YTuong` (Ý tưởng).** Cột bắt buộc: Tiêu đề, ít nhất 1 trong (Email / Họ tên người đề xuất),
Đơn vị (tên), Lĩnh vực (mã), Ngày nộp, Kết quả, Ngày kết quả. Dropdown ở cột `E`/`F`/`I`/`R`/`X`
(Đơn vị/Lĩnh vực/Kết quả/Loại giải TCT/Loại khen thưởng CS) — chữ cái đã dịch 2 lần: 2026-08-07 khi
"Lĩnh vực phụ" chen vào giữa, và 2026-09-04 khi bỏ cột "Mã HS" (`S`→`R`, `Y`→`X`).

**Tám cột mở rộng (2026-09-03, NỐI VÀO CUỐI cả 2 sheet).** `YTuong` +6 cột (Đồng tác giả · % tham
gia · Ngày đưa vào áp dụng lần đầu · Phạm vi áp dụng · Cách thức triển khai · Loại khen thưởng CS);
`NhiemVu` +2 cột (Thành viên tham gia · % tham gia). **Nối cuối là quyết định, không phải tiện tay:**
chèn giữa sẽ dịch chữ cái mọi cột phía sau và làm hỏng sqref của từng dropdown đang có — đúng cái bẫy
đã xảy ra hồi thêm "Lĩnh vực phụ" (Kết quả `H`→`I`, Loại giải `R`→`S`). Luật ấy bị phá **có chủ ý đúng
một lần** ngày 2026-09-04 (bỏ cột `Mã HS`, đưa mã nghiệp vụ lên cột `A`) — mọi sqref đã tính lại và
test khoá cả 11 chữ cái; lần sau vẫn nối cuối.

**Sáu cột Hồ sơ kết thúc (2026-09-04, `NhiemVu!U…Z` — NỐI CUỐI, không cột dropdown nào dịch).**
`Ngày ký hợp đồng` · `Số QĐ quyết toán` · `Ngày quyết toán` · `Số tiền quyết toán (VND)` ·
`Số BB thanh lý` · `Ngày thanh lý`. Lý do bổ sung: nhiệm vụ import đậu ở `CLOSED`, mà `CLOSED`
**cố ý vắng mặt** khỏi `CLOSURE_STATUSES` (luật G2 — đóng rồi thì khoá ghi), nên đây là **cơ hội
duy nhất** ghi 2 mục Hồ sơ kết thúc; bỏ trống lúc import là bỏ trống vĩnh viễn, không service nào
nhận nhập bù và `TaskClosureTable.tsx` sẽ vẽ "Đã đóng Nhiệm vụ" kèm 2 dòng bắt buộc trống rỗng.
`contract_signed_at` cũng vậy: nó gate 3 bề mặt của `task_dashboard_service` (KPI "đã ký HĐ giao
NV", biểu đồ tháng tạo-vs-ký, và "Σ kinh phí ký trong kỳ" vốn chỉ cộng `budget_vnd` của nhiệm vụ
ĐÃ ký) — không có nó thì mọi nhiệm vụ lịch sử đóng góp 0đ. Luật: cả 6 cột chỉ dùng cho dòng
**Hoàn thành** (dòng Không phê duyệt chết ở bước NCTQ, chưa từng có hợp đồng); Số ↔ Ngày đi cặp;
tiền quyết toán cần kèm Số QĐ. **Thiếu thì CẢNH BÁO, không chặn** — chặn là không nạp nổi hồ sơ mà
giấy tờ đã thất lạc (cùng lý do `_check_classification` chỉ cảnh báo), nhưng cảnh báo nói thẳng
"KHÔNG nhập bù được sau khi import".

Chỉ **một** cột mới có dropdown: `YTuong!X` "Loại khen thưởng CS", **dùng lại `AWARD_TIER_MAP`** (`Loại B`
→ `LOAI_B` · `Loại A` → `LOAI_A` · `Loại Đặc biệt` → `LOAI_DAC_BIET`) — cùng không gian giá trị với
"Loại giải TCT", không khai dict thứ hai. Cột này **chỉ dùng cho 3 kết quả công nhận**: dòng `Giải
thưởng TCT` đi nhánh `award_*` và cột Số QĐ/Ngày QĐ ở đó đã mang nghĩa QĐ giải TCT, cho khai thêm là
hai nhóm cột đá nhau; dòng `Không công nhận` thì hiển nhiên không có khen thưởng.

Cặp cột (Đồng tác giả / Thành viên tham gia, % tham gia) nhập **tay**, cách nhau bằng `;`, cùng lý do
với "Lĩnh vực phụ". Ô `%` chỉ ghi phần của **thành viên**, đúng thứ tự và đúng số lượng với ô tên;
chủ hồ sơ nhận phần còn lại. Bỏ trống ô `%` thì chia đều 100% cho cả đội (dư về chủ hồ sơ:
2 đồng tác giả → `34/33/33`). Luật ở `parse_team_columns` / `allocate_participation`
([`_import_common.py`](../../backend/app/services/_import_common.py)) — **dùng chung 2 luồng** để câu
lỗi không trôi khỏi nhau, chỉ khác nhãn chủ hồ sơ ("người đề xuất" vs "chủ nhiệm").

"Ngày đưa vào áp dụng lần đầu" **chỉ chặn tương lai**, CỐ Ý cho phép TRƯỚC Ngày nộp — nhiều sáng kiến
áp dụng xong mới làm hồ sơ; ép `>= Ngày nộp` cho "đều" với cặp Ngày nộp/Ngày kết quả là chặn nhầm
chuyện có thật.

**Cột "Lĩnh vực phụ" (2026-08-07, không bắt buộc, cả 2 sheet).** Đứng ngay sau cột "Lĩnh vực";
nhập **tay** nhiều mã cách nhau bằng dấu `;` (vd `HSE; INF`). Cột này **KHÔNG có dropdown**: openpyxl
DataValidation chỉ chọn được 1 giá trị/ô, không mô phỏng nổi multi-select — dropdown 1-giá-trị ở đây
sẽ gợi ý sai rằng chỉ chọn được 1 lĩnh vực phụ. Đổi lại phải chấp nhận gõ sai mã, nên validate bắn 3
lỗi riêng: mã không có trong danh mục · trùng cột "Lĩnh vực" · lặp lại trong cùng ô. **"Không có trong
danh mục" gồm cả mã ĐÃ TẮT** (`is_active=false` — mã của danh mục cũ): cột này gõ tay nên mã cũ chính
là thứ người nhập sẽ gõ, phải chặn ở validate để lỗi gắn đúng dòng, chứ để lọt xuống `commit_rows` thì
nổ `ValidationError` 422 không kèm số dòng và chết cả lô. **Ngược lại cột "Lĩnh vực" (CHÍNH) vẫn nhận
mã đã tắt** — import là dữ liệu lịch sử, hồ sơ cũ vốn mang mã của danh mục cũ; chặn ở đó là không nhập
lại được quá khứ. Bất đối xứng này cố ý, đừng "sửa cho đều". Chèn cột này làm
**dịch chữ cái mọi cột dropdown phía sau** — sheet `YTuong`: Kết quả `H→I`, Loại giải TCT `R→S`; sheet
`NhiemVu`: Nhóm ngành `H→I`, Phân loại `J→K`, Kết quả `L→M`. Test template pin cứng SQREF nên đổi thứ
tự cột mà quên sửa `_dd` sẽ đỏ ngay, không trôi âm thầm.

**4 cột nối cuối 2026-09-05 (rà soát vòng 2) — `Y` Đơn vị chủ trì · `Z` Vấn đề cần giải quyết · `AA` Giải
pháp đề xuất · `AB` Tính mới — tính sáng tạo.** `Y` có dropdown (DanhMuc cột C); trống →
`lead_department_id = NULL` như `ProposalService.create` (luồng Ý tưởng không có bước nào chốt hộ — khác
Nhiệm vụ, xem §4b). Ba cột văn bản KHÔNG có cột riêng trong DB: wizard tạo Ý tưởng ghép chúng vào
`description` bằng marker `## Vấn đề` / `## Giải pháp` / `## Tính mới` / `## Tóm tắt` nối `\n\n`
(`buildProposalDescription` ở `features/proposals/lib/proposalForm.ts`), tab chi tiết tách lại bằng `parseProposalSections`.
`_compose_description` ghép **y hệt** khi có ≥1 khung cấu trúc (khung trống bỏ marker, như
`.filter(Boolean)` của wizard); không có khung nào thì `description` = Tóm tắt trần như gói cũ (FE coi là
`hasStructure=false`, hiện nguyên văn). Dropdown `YTuong` nay `E/F/I/R/X/Y`.

**2 cột nối cuối 2026-11-12 — `AC` Lợi ích định tính · `AD` Email đồng tác giả** (không dropdown, dropdown
cũ đứng yên). Bổ sung 2 trường của form tạo Ý tưởng mà template còn thiếu:

- `AC` → `proposals.benefit_qualitative` (≤4000 ký tự, trần của `ProposalCreate`) — lớp định tính của bước
  «Tác động & Lợi ích». Lớp tiền là 2 cột `L`/`M` có từ đầu; lớp chỉ tiêu Trước → Sau là sheet `LoiIch`
  (§4e). Trước đó đợt ho-so-6 phải `UPDATE` tay cột này sau commit.
- `AD` → uid đồng tác giả theo **đúng vị trí** cột `S` «Đồng tác giả» (gương cột `%`). Ô trống giữa hai
  dấu `;` = người chưa có tài khoản → placeholder theo họ tên như cũ; một `;` thừa ở cuối không tính là
  một vị trí. Email có điền **phải khớp tài khoản** (không phân biệt hoa thường, kể cả tài khoản đã
  khoá) — rơi êm về placeholder khi gõ nhầm là đẻ lại đúng việc gộp tay placeholder → người thật mà cột
  này sinh ra để bỏ. Người khớp email vào `proposal_co_authors` + Đội ngũ bằng **chính tài khoản đó**, và
  tên họ vẫn neo vào bảng tra tên của cột «Phụ trách» (`KeHoach`). Chỉ có ở luồng Ý tưởng: luồng Nhiệm vụ
  chưa có nhu cầu, `collect_co_authors` nhận `known_ids` rỗng thì chạy như trước.

**Mapping cột Kết quả (dropdown 7 giá trị):**

| Giá trị | Status đích | `recognition_type` |
|---|---|---|
| Công nhận Công trình (CS) | `RECOGNIZED_CT_CS` | `CT` |
| Công nhận Sáng kiến cơ sở | `RECOGNIZED_SK_CS` | `SK_CS` |
| Công nhận Sáng kiến TCT | `RECOGNIZED_SK_TCT` | `SK_TCT` |
| Giải thưởng TCT | `AWARDED_TCT` | `SK_TCT` |
| Không công nhận | `REJECTED_AT_CS` | — |
| Không công nhận (cấp TCT) | `REJECTED_AT_TCT` | `SK_CS` |
| Chờ chấm cấp Cơ sở | `REPORT_LEAD_REVIEWING` | — |

> **Gỡ 2026-08-05:** giá trị **"Đã nhân rộng"** (→ `REPLICATED`) và 2 mã thư mục `qd-thu-lao` /
> `qd-nhan-rong` đã bị loại cùng nghiệp vụ Trả thù lao + Nhân rộng. **File lịch sử cũ chứa các giá trị
> này sẽ BÁO LỖI validate** (`Cột Kết quả "Đã nhân rộng" không hợp lệ.` / mã giai đoạn không hợp lệ) —
> cố ý không soft-map để người nhập tự quyết định xếp hồ sơ vào kết quả nào.

Hồ sơ giấy không phân biệt được rớt-khả-thi vs rớt-hội-đồng-cơ-sở → cả hai quy về một điểm rớt chuẩn
`REJECTED_AT_CS` (hồ sơ này theo luật app **được resubmit** — chấp nhận, đúng nghiệp vụ).

**Trượt ở cấp TCT thì phân biệt được, nên có nhãn riêng (2026-09-04).** Hồ sơ lên tới vòng TCT là hồ
sơ ĐÃ có QĐ công nhận Sáng kiến cấp Cơ sở — dấu vết ấy nằm ngay trong tập giấy. Nhãn
`"Không công nhận (cấp TCT)"` giữ `recognition_type = SK_CS`, cho khai đủ bộ cột khen thưởng cấp Cơ
sở (Số QĐ · Ngày QĐ · Tiền thưởng · Loại khen thưởng CS) và cho phép thư mục `qd-cong-nhan`; chỉ
`Loại giải TCT` là cấm. Trước đó mọi dòng trượt đều phải khai gian thành `REJECTED_AT_CS`, xoá sạch
việc hồ sơ từng được công nhận. Giống mọi trạng thái TRƯỢT terminal, nó **không** ghi `completed_at`.

**Hồ sơ chờ chấm cấp Cơ sở (2026-10-26).** Nhãn duy nhất KHÔNG phải kết cục: hồ sơ giấy đã báo cáo
triển khai nhưng chưa chấm cấp Cơ sở, nạp lên để mở vòng chấm ngay trong hệ thống. Validate: `Ngày kết
quả` · `Số QĐ` · `Ngày QĐ` · `Tiền thưởng` · `Loại khen thưởng CS` phải **trống**; `files/` chỉ nhận
`de-xuat` · `kha-thi` · `ke-hoach` · `bao-cao` (danh sách CHO PHÉP — biên bản/QĐ của một vòng chưa mở là
sai sự thật). Commit khác dòng kết cục ở 5 điểm:

- `status = REPORT_LEAD_REVIEWING` (từ 2026-11-13 — báo cáo qua Lãnh đạo BPCT trước Thư ký HĐ SKCT) khi «Đơn vị chủ trì» là Ban/Đơn vị; cột này tuỳ chọn và nhận cả Phòng, nên để trống hoặc chọn Phòng thì vào thẳng `REPORT_SECRETARY_REVIEWING` (không ghế nào duyệt được bước Lãnh đạo — `report_lead_reviewable`), `intake_mode = FAST_TRACK_CS` — bỏ nhịp khả thi như hồ sơ đi tắt,
  nên trượt rồi `resubmit()` thì quay về `IMPLEMENTING` chứ không về `SUBMITTED`.
- **Mã SKCT mang năm nạp** (`code_year()`), không phải năm của Ngày kết quả như dòng kết cục (§4) —
  dòng này chưa có Ngày kết quả. Ghi chú history thứ hai cũng riêng: `Import hồ sơ chờ chấm cấp Cơ sở
  từ Excel` (+ `; mã cũ: …`).
- `updated_at` · `status_changed_at` · dòng history thứ hai · tệp đính kèm neo **giờ transaction**
  (`now()`), không backdate: đó đúng là lúc hồ sơ vào bước chờ Lãnh đạo BPCT, nên nhắc SLA đếm từ hôm
  nạp; audit entry cũng `server_default=now()` nên `undo-batch` không coi là "bị sửa sau import".
- Không qua `_apply_decision_fields`: `reward_status` NULL (chưa qua hội đồng thì chưa có gì để duyệt
  khen thưởng), `completed_at` NULL.
- Luôn dựng vỏ `implementations` + chủ hồ sơ `PRINCIPAL`, kể cả khi không có đồng tác giả — hồ sơ thật
  có vỏ từ lúc vào `IMPLEMENTING`.

Từ đó Lãnh đạo BPCT duyệt rồi Thư ký HĐ SKCT mở vòng như với hồ sơ thật (`lead_review_report` →
`REPORT_SECRETARY_REVIEWING` → `start_cs_evaluation` → `CS_EVALUATING`); lịch sử lên 3
dòng nên `undo-batch` tự chặn lô ấy.

**Tiền phải đi kèm Ngày QĐ (2026-09-04).** `dashboard_funnel_service._paid_in_year` cộng tiền bằng
`case((extract("year", <ngày QĐ>) == year, <tiền>), else_=0)` — tiền không có ngày rơi thẳng vào
`else_`, biến mất khỏi mọi thống kê chi thưởng theo năm mà không một dòng cảnh báo nào. Nên: điền
`Tiền thưởng` ⇒ `Ngày QĐ` bắt buộc; dòng `Giải thưởng TCT` bắt buộc **vô điều kiện** (nó luôn ghi
tiền — thiếu số thì `_apply_decision_fields` lấy SÀN của dải). Dòng `Không công nhận` vốn bị cấm điền
tiền nên không bị đòi.

**`completed_at` neo vào Ngày kết quả (2026-09-04).** `refresh_completion` đóng dấu
`datetime.now(UTC)`, để nguyên thì hồ sơ 2020 hiện "Hoàn thành: <ngày chạy import>".
`_backdate_completion` ghi đè bằng `_vn_noon(result_date)`, và ghi thêm cho **`RECOGNIZED_SK_TCT`** —
`COMPLETABLE_STATUSES` cố ý không có trạng thái này (hồ sơ THẬT ở đó là đang chờ trao giải) nhưng hồ
sơ giấy dừng hẳn ở đó; không ghi thì `is_record_done()` False → mọi người trừ admin chỉ thấy tab Tổng
quan. Ghi ở importer chứ **không** nới `COMPLETABLE_STATUSES` — nới là hồ sơ thật đang chạy bị gắn cờ
hoàn thành sớm. Kèm dấu vết `reward_entered_by/at` + `reward_approved_by/at` = người chạy import (bỏ
trống thì `reward_status='APPROVED'` mà không ai duyệt, đọc như dữ liệu hỏng).

**Sheet `NhiemVu` (Nhiệm vụ KHCN).** Chỉ **field cốt lõi + file scan** — CỐ Ý không đổ text FM05/FM06
(hồ sơ giấy không có dữ liệu cấu trúc cho các form đó). 31 cột: Mã NV · Tên nhiệm vụ · Email chủ nhiệm ·
Họ tên chủ nhiệm · Đơn vị · Đơn vị chủ trì · Lĩnh vực · Lĩnh vực phụ · Nhóm ngành · Phân loại ·
Ngày nộp · Kết quả · Ngày kết quả · Kinh phí (VND) · Tóm tắt · Số QĐ giải · Ngày QĐ giải ·
Lý do không duyệt · Thành viên tham gia · % tham gia · **6 cột Hồ sơ kết thúc** (Ngày ký hợp đồng ·
Số QĐ quyết toán · Ngày quyết toán · Số tiền quyết toán (VND) · Số BB thanh lý · Ngày thanh lý) ·
**5 cột rà soát vòng 2** (2026-09-05: Căn cứ đề xuất · Yêu cầu kỹ thuật · Kết quả dự kiến — 3 field văn
bản của form tạo Nhiệm vụ; `Tiền giải (VND)` — tiền giải THẬT thay cho sàn dải; `Thời hạn (theo HĐ)` →
`due_date`).
Bắt buộc: Tên nhiệm vụ, ít nhất 1 trong (Email / Họ tên chủ nhiệm), Đơn vị, Ngày nộp, Kết quả,
Ngày kết quả. Dropdown ở cột `E`/`F`/`G`/`I`/`J`/`L`
(Đơn vị/Đơn vị chủ trì/Lĩnh vực/Nhóm ngành/Phân loại/Kết quả).

| Giá trị cột Kết quả | Status đích | `award_type` | Ghi chú |
|---|---|---|---|
| Hoàn thành | `CLOSED` | — | set `award_declined_at` → FE hiện "Không đề xuất khen thưởng" |
| Hoàn thành — Giải Loại B | `CLOSED` | `LOAI_B` | mức thưởng = SÀN dải `SK_AWARD_BANDS` |
| Hoàn thành — Giải Loại A | `CLOSED` | `LOAI_A` | |
| Hoàn thành — Giải Loại Đặc biệt | `CLOSED` | `LOAI_DAC_BIET` | |
| Không phê duyệt | `NOT_APPROVED` | — | Lý do vào `comment` dòng history cuối |

`CLOSED` + `NOT_APPROVED` là **2 TaskStatus duy nhất vô hình** với pending-for-me /
Action Center / KPI-overdue → chỗ đậu an toàn cho hồ sơ lịch sử.
⚠️ **Chỗ đậu đổi 2026-08-17** (trước là `AWARD_COMPLETED`): bước «Đóng Nhiệm vụ» biến
`AWARD_COMPLETED` từ terminal thành **việc-cần-làm của BPĐM**
(`task_pending._FOCAL_AUTO_STATUSES`) — để nguyên thì mỗi hồ sơ lịch sử là một dòng
"đóng hồ sơ" không bao giờ đóng được trong queue của họ. `CLOSED` nay là terminal DUY NHẤT
của luồng Nhiệm vụ. Hệ quả CÓ CHỦ ĐÍCH: hồ sơ import **không có** 2 ghi nhận hồ sơ kết thúc
mà vẫn ở `CLOSED` (import ghi ORM trực tiếp, không đi qua `POST /tasks/{id}/close`), và
`CLOSURE_STATUSES` cố ý vắng `CLOSED` nên chúng **khoá ghi** closure về sau — đúng ý: hồ sơ
giấy đã xong, không bổ sung nữa.
Không có status riêng cho "hoàn thành nhưng không được khen thưởng": trong app `decline_award` là
annotation ở `REWARD_PROPOSAL` và KHÔNG đổi status, nên import dùng cặp
`CLOSED` + `award_declined_at` (cặp chốt 2026-07-29, status đổi 2026-08-17).

## 3. Gói file scan (v2)

```
goi-import/
├── ho-so.xlsx                      # đúng template ở §2
└── files/
    └── <Mã SKCT | Mã NV>/<mã giai đoạn>/*.pdf|docx|xlsx|jpg|png|zip
```

Tên thư mục giai đoạn được **chuẩn hoá** trước khi tra từ điển (`normalize_stage`): bỏ số thứ tự đầu,
bỏ dấu, hạ chữ thường, `_`/khoảng trắng → `-` — nên `01-Đề xuất`, `de_xuat`, `Đề xuất` đều ra `de-xuat`.

| Mã giai đoạn (Ý tưởng) | `attachment_kind` | | Mã giai đoạn | `attachment_kind` |
|---|---|---|---|---|
| `de-xuat` | `PROPOSAL_EVIDENCE` | | `de-cu-tct` | `TCT_NOMINATION_CS` |
| `kha-thi` | `FEASIBILITY_DOC` | | `qd-cong-nhan` | `REWARD_DECISION_CS` |
| `ke-hoach` | `IMPLEMENTATION_PLAN_DOC` | | `qd-giai-tct` | `AWARD_DECISION_TCT` |
| `bao-cao` | `IMPLEMENTATION_REPORT_DOC` | | | |
| `hoi-dong-cs` | `COUNCIL_MINUTES_CS` | | | |
| `hoi-dong-tct` | `COUNCIL_MINUTES_TCT` | | | |

Dòng «Chờ chấm cấp Cơ sở» chỉ nhận 4 giai đoạn cột trái từ `de-xuat` tới `bao-cao` (§2).

| Mã giai đoạn (Nhiệm vụ) | `kind` | | Mã giai đoạn | `kind` |
|---|---|---|---|---|
| `de-cuong` | `DOSSIER` | | `quyet-toan` | `BUDGET_SETTLEMENT` |
| `hop-dong` | `CONTRACT` | | `thanh-ly` | `CONTRACT_LIQUIDATION` |
| `bao-cao` | `REPORT` | | | |
| `tham-dinh` | `APPRAISAL_MINUTES` | | `de-xuat-giai` | `AWARD_PROPOSAL` |
| `nghiem-thu` | `ACCEPTANCE_MINUTES` | | `hoi-dong-giai` | `AWARD_REVIEW_MINUTES` |
| `hoi-dong-nt` | `COUNCIL_MINUTES` | | `qd-giai` | `AWARD_DECISION` |
| `hau-kiem` | `POST_AUDIT` | | `khac` | `OTHER` |

Luồng Nhiệm vụ dùng **14 kind sẵn có**, không thêm kind mới. `bao-cao` cố ý tồn tại
ở cả 2 luồng với kind khác nhau — `scan_package` chọn từ điển theo luồng của **mã thư mục**, nên phải
biết mã ấy thuộc sheet nào (lý do CLI chặn cùng một mã xuất hiện ở cả 2 sheet).

**Validate offline (chạy hết TRƯỚC khi upload byte nào):** MIME thật theo magic bytes + zipfile probe
(dùng lại helper của [attachment-upload](attachment-upload.md)) phải nằm trong whitelist VÀ khớp phần
mở rộng · trần **100 MB/tệp** (import mới, API thường vẫn 20 MB) · tệp 0 byte, mã không có trong
sheet, mã giai đoạn lạ (kèm gợi ý mã gần nhất), thư mục con trong giai đoạn, tệp lạc ngoài thư mục
giai đoạn, 2 tên khác nhau nhưng **trùng sau sanitize** (đụng unique index `storage_path`) → **error**.
Rác OS (`.DS_Store`, `Thumbs.db`, `desktop.ini`, `__MACOSX`, mọi tên bắt đầu bằng `.`) **lờ êm ở mọi
cấp, cả tệp lẫn thư mục** — `__MACOSX/` là DIR do zip/unzip trên macOS đẻ ra, không lọc thì 1 lần nén
lại gói là chặn cả đợt; thư mục giai đoạn rỗng → chỉ cảnh báo. Nguyên tắc: không tệp nào rơi im lặng.

**Upload 3 pha (`import_uploader.py`)** — path deterministic `imports/{batch}/{mã}/{giai đoạn}/{tên đã sanitize}`,
không uuid/không DB id nên **chạy lại là resumable**:

| Pha | Việc | Ghi chú |
|---|---|---|
| A | Upload song song (6 luồng, `fput_object` **stream từ đĩa**) — tệp của **cả 2 luồng** | Đã có + size khớp → skip; size lệch → ghi đè. Chạy **NGOÀI** transaction DB (CLI `rollback()` sau validate — không giữ connection idle-in-transaction suốt giờ upload) |
| B | `commit_rows` + `commit_task_rows` trong **CÙNG 1 transaction** | 1 transaction nhanh, `created_at/updated_at` backdate = Ngày kết quả; audit **1 entry/luồng**; luồng 0 dòng hợp lệ thì bỏ qua (không ghi audit rỗng) |
| C | Đối soát `storage.list_paths(imports/{batch}/)` − path có row DB (quét cả 2 bảng attachment) | In object mồ côi; `CLEANUP=1` mới xoá (best-effort) |

**Bẫy `rollback()` trước pha A:** rollback expire MỌI instance ORM đang giữ (kể cả `actor`), nên đọc
`actor.id` sau đó bung lazy-load đồng bộ → `MissingGreenlet`. CLI gọi `await session.refresh(actor)`
ngay đầu pha B trước khi hàm commit chạm tới.

**Guard tái dùng batch (trước pha A):** mọi `storage_path` sắp ghi đã có row DB (cả `attachments` lẫn
`task_attachments`) → dừng ngay, KHÔNG upload/KHÔNG ghi. Storage không có rollback: để lọt là ghi đè
object mà đợt import trước đang trỏ tới.

**Khoá đợt (`import_uploader.try_lock_batch`, bọc pha A→C):** pha C coi **mọi** object trong
`imports/{batch}/` không có row DB là mồ côi, nên 2 lần chạy cùng batch chồng nhau thì `CLEANUP=1` của
lần này xoá object lần kia vừa upload mà chưa kịp commit → để lại row trỏ vào hư không, và vì
`storage_etag` của row import là NULL (guard tráo-file bỏ qua) nên chỉ vỡ lúc người dùng bấm tải về.
Khoá là `pg_try_advisory_lock` **session-level, không xact-level**: giữa pha A và pha B có
`session.rollback()`, khoá xact-level sẽ rơi ngay ở đó — đúng cửa sổ cần bảo vệ. Key động blake2b của
`import-batch|{batch}` (space 1-arg, cùng kiểu `_task_code_lock_key`; không vào registry
`AdvisoryLockNs`).

## 4. Ghi DB — fabrication trung thực (ORM trực tiếp, KHÔNG qua workflow)

Replay chuỗi workflow (chuỗi lớp khả thi, kế hoạch, đồng thuận, phiếu hội đồng) cho hồ sơ đã kết thúc là
bất khả thi + tạo bằng chứng giả → ghi ORM thẳng; hệ quả tự nhiên: **không notification/email/SSE**.

- **Backdate qua `_vn_noon` (12:00 giờ VN — né mép năm khi lưu TIMESTAMPTZ):** `created_at` = Ngày nộp;
  `status_changed_at` + `updated_at` = Ngày kết quả (set explicit). Year-anchor các dashboard nhờ vậy
  đúng năm lịch sử. Dòng «Chờ chấm cấp Cơ sở» không có Ngày kết quả → giờ transaction (§2).
- **History đúng 2 dòng, không bịa bước trung gian:** `NULL → SUBMITTED` (Ngày nộp) và
  `SUBMITTED → <đích>` (Ngày kết quả), note `"Import lịch sử từ Excel"` (+ `"; mã cũ: <cột A>"` +
  `"; Lý do loại: …"` nếu có), `changed_by` = actor. → Wall of Fame (event-based) đọc được ngay.
- **`skct_code` luôn do hệ thống cấp** (2026-10-26, `_assign_skct_code`): `skct_code_service.generate` —
  cùng cửa advisory lock với hồ sơ thật vào `IMPLEMENTING` — với **năm của Ngày kết quả** (gương
  `scripts/backfill_skct_codes.py`), nên hồ sơ lịch sử nằm đúng dãy `{LĨNH_VỰC}-{YY}-{NNN}` của năm
  nó được công nhận. Gọi **trước INSERT**: gán sau flush là một UPDATE, `onupdate` kéo `updated_at` (đã
  neo Ngày kết quả) về giờ nạp. Trước đó cột A được lưu nguyên → hồ sơ nạp mang mã giấy (`POS-001`…)
  lệch chuẩn, và chỉ dòng Chờ chấm được cấp mã.
- `scope_id` qua `resolve_scope(department_id=…)` (đúng cách luồng tạo thật); `lead_department_id=NULL`
  (không suy đoán); `search_text_norm` do trigger DB tự điền (cả mã SKCT vừa cấp)
  → vào index trigram cho Tra cứu/cảnh báo trùng, không cần code thêm.
- Nhóm cột QĐ/tiền đổ theo Kết quả: công nhận CS → `reward_*`; Giải TCT → `award_*` (+ tiền trống →
  mức chuẩn `TCT_AWARD_AMOUNTS_VND` theo loại); SK-TCT → `reward_*` (QĐ công nhận).
- **Placeholder user** (email không khớp / chỉ có họ tên): email synthetic
  `legacy-<slug>-<n>@import.invalid` (RFC 2606 — không bao giờ deliver, không giữ PII email thật),
  `full_name` = tên thật (Wall hiện đúng người có công), `is_active=False`, 0 role, bcrypt(random).
  **1 người = 1 user:** dedupe theo (tên chuẩn hoá + đơn vị) trong file VÀ với placeholder các lần
  import trước (nhận diện qua domain `@import.invalid`).
- **Đính kèm (v2):** mỗi `PackageFile` → 1 row `attachments` với `attachment_kind` theo từ điển giai
  đoạn, `filename` giữ **tên gốc** (kể cả dấu/khoảng trắng), `storage_path` là bản sanitize,
  `uploaded_by` = actor, `created_at`/`updated_at` backdate = Ngày kết quả. `storage_path` **cố ý**
  lệch convention `{prefix}/{id}/{uuid}-` của luồng upload thường (regex guard chỉ áp flow confirm API).
- **Đồng tác giả → `Implementation` + `implementation_team_members`** (2026-09-03; bản gương của
  luồng Nhiệm vụ là `task_implementations` + `task_implementation_team_members`). Người trùng chủ hồ sơ
  bị loại **trước** (`uq_team_member` cấm 2 dòng cùng `(implementation_id, user_id)`, mà người nhập ghi
  lại tên chủ hồ sơ trong danh sách là chuyện rất tự nhiên); còn ai mới tạo — đội chỉ-chủ-hồ-sơ không
  mang thêm thông tin nào nên **không dựng vỏ rỗng** (trừ dòng Chờ chấm — §2). `created_by` = **chủ hồ sơ**, không phải actor
  chạy import. `plan_submitted_at` để NULL (không có kế hoạch nào được nộp trong hệ thống). Backdate
  theo **Ngày nộp** — đội là sự thật có từ lúc nộp, khác tệp đính kèm (neo Ngày kết quả). Vai trò:
  `PRINCIPAL` cho chủ hồ sơ, `MEMBER` cho phần còn lại. Phần của người bị loại **về chủ hồ sơ**, không
  chia lại cho ai — người nhập đã khai số cụ thể. ⚠ `task_implementations` có versioning
  (`uq_task_impl_current` là partial unique index trên `(task_id) WHERE is_current AND deleted_at IS
  NULL`) nên phải ghi `version=1, is_current=True`; bảng `implementations` của luồng Ý tưởng thì không.
- ⚠ **Wall of Fame KHÔNG đọc bảng thành viên.** `wall_of_fame_service` đếm `proposal.created_by`, nên
  nhập đồng tác giả **không** làm đổi con số vinh danh. Ghi ở đây để không ai kỳ vọng nhầm rồi đi tìm
  bug không tồn tại; muốn Wall tính cả đội là một thay đổi RIÊNG của Wall, không phải của importer.
- **Audit:** 1 entry `PROPOSAL_IMPORT_HISTORY` cho cả lần commit (tên file, sha256, số dòng, khoảng năm,
  số tệp).

### 4b. Luồng Nhiệm vụ — khác biệt so với Ý tưởng

- **Backdate qua cột khác:** `task_status_history` KHÔNG có `changed_at` (dùng `TimestampMixin`) → backdate
  bằng `created_at`/`updated_at`; cột note tên `comment` (không phải `note`) và **có** `actor_name`
  (snapshot tên người chạy). `Task.created_at` = Ngày nộp, `updated_at` = Ngày kết quả.
- **History đúng 2 dòng:** `NULL → SUBMITTED` (Ngày nộp) và `SUBMITTED → CLOSED|NOT_APPROVED`
  (Ngày kết quả) — không bịa 17 bước trung gian của state machine thật.
- **`due_date` = cột `Thời hạn (theo HĐ)`** (2026-09-05; trước đó ép `NULL` để né badge quá hạn ở FE).
  Cổng badge nay là `showsTaskOverdue(status, due_date)` (`features/tasks/lib/taskOverdue.ts`):
  `CLOSED`/`NOT_APPROVED` không bao giờ «Quá hạn», nên ghi được thời hạn thật.
- **`lead_department_id` fallback = Đơn vị khi trống, CHỈ ở dòng `CLOSED`** (2026-09-05): luồng thật chốt
  cột này lúc APPROVED (copy từ phiếu phân loại), nhiệm vụ đã đóng mà NULL là hồ sơ không có Bộ phận chủ
  trì — trước đó chỉ phiếu phân loại có fallback, chính `tasks` thì không. Dòng `NOT_APPROVED` giữ nguyên
  ô người điền (chết trước bước chốt).
- **3 field văn bản** `basis`/`technical_requirements`/`expected_outcome` chép nguyên từ 3 cột `AA`–`AC`
  (2026-09-05) — hiện ở tab Tổng quan như hồ sơ tạo bằng form.
- **Có giải** → `award_type` + `award_decision_no/date` + `award_amount_vnd` (= cột `Tiền giải (VND)` nếu điền, không thì
  **sàn** dải `SK_AWARD_BANDS`) + `recognized_at` = Ngày kết quả. Sàn chứ không nội suy:
  hồ sơ lịch sử không có điểm FM12 trong hệ thống, đoán cao lên là ghi khống tiền thưởng.
  **Hoàn thành không giải** → `award_declined_at` = Ngày kết quả.
- **Phiếu phân loại (`task_classifications`) chỉ tạo khi cột Phân loại có giá trị** — version 1,
  `is_current=True`, snapshot `budget_vnd`/`work_category` + **ngưỡng hiện hành**;
  `lead_department_id` fallback = Đơn vị khi Đơn vị chủ trì trống; `proposed_approver_id`/`classified_by`
  = actor (người lập/duyệt **danh nghĩa** — phiếu import giữ số liệu giấy, không giả mạo quy trình duyệt).
- **Đính kèm** → `task_attachments` (bảng riêng), cột kind tên `kind` (không phải `attachment_kind`).
- **Lĩnh vực phụ:** ghi qua `sync_task_secondary_domains` (helper dùng chung với luồng Ý tưởng) sau khi
  `task` đã flush lấy `id`. Cột "Lĩnh vực" của sheet `NhiemVu` **không bắt buộc** → `domain_id` có thể
  `None`; khi đó nhánh so-trùng-lĩnh-vực-chính không bao giờ khớp, đúng như mong muốn.
- **Audit:** 1 entry `TASK_IMPORT_HISTORY` (`task.import_history`).
- **Placeholder user dùng chung `_import_common`** → cùng (họ tên chuẩn hoá + đơn vị) xuất hiện ở CẢ 2
  sheet vẫn chỉ ra **1 user** `@import.invalid`.

### 4c. Kế hoạch triển khai — 2 sheet phụ, dùng chung 2 luồng (2026-09-04)

`KeHoach` (**1 dòng = 1 công việc**, tên phân kỳ lặp ở cột trái) + `ChiSo` (KPI) khoá theo cột A
`Mã SKCT / Mã NV`.
**Không có cột "luồng"**: mã đã unique giữa 2 sheet chính (`_load_package` chặn trùng ngay ở bước
đọc gói) nên mỗi dòng tự biết mình thuộc hồ sơ nào — người điền chỉ phải học MỘT cách điền.

- **Ghi vào 3 bảng/luồng:** `implementation_{phases,tasks,kpis}` · `task_implementation_{phases,tasks,kpis}`.
  `write_record_plan` nhận model class từ luồng gọi — 2 luồng khác nhau đúng ở 3 class ấy.
- **Vỏ `implementations` được dựng cho hồ sơ CÓ kế hoạch dù không khai đồng tác giả** — ngoại lệ DUY
  NHẤT của luật "không dựng vỏ rỗng" ở §4: kế hoạch treo dưới `implementations`, không vỏ thì không có
  chỗ ghi. Khi đó chủ hồ sơ vào đội với `PRINCIPAL` 100%, vì `assert_plan_cross_section` đòi mọi người
  phụ trách phải có mặt trong Đội ngũ.
- **Backdate theo Ngày nộp** (giống đội ngũ, khác tệp đính kèm neo Ngày kết quả).
- `plan_submitted_at` **giữ NULL**: kế hoạch không nộp qua hệ thống thì bịa ngày nộp là bịa bằng chứng.
  Hệ quả nhìn thấy được: nhãn "cập nhật lần cuối" ở đầu tab không hiện. `can_edit` vốn đã `False` ở
  mọi status terminal nên không có gì vỡ.
- **Ngày công việc để trống → thừa kế phân kỳ**; **Trạng thái để trống → `DONE`** (mọi hồ sơ đi qua
  importer đều ĐÃ KẾT THÚC, bảng công việc toàn "Chưa làm" là sai sự thật ngay từ dòng đầu, mà tab Kế
  hoạch vẽ thanh tiến độ từ đúng cột này). Nhãn trạng thái khớp `TASK_STATUS_META` ở FE.
- Ngân sách · Rủi ro · báo cáo FM09 **không nằm ở 2 sheet này** — chúng là 3 sheet phụ lục RIÊNG Nhiệm vụ
  (§4d, 2026-09-05). Luồng Ý tưởng vẫn **không có**: Ngân sách + Rủi ro **ẩn** khỏi tab Kế hoạch của luồng
  Ý tưởng (`showBudget=false` ở `PlanTabView`), FM09 là 8 mục 1-1 với Nhiệm vụ — bên Ý tưởng nộp bằng bản
  scan ở `files/<Mã SKCT>/`.
- ⚠ **Nhóm 7 cột `implementations.{notes,target_date,completion_notes,actual_results,plan_vs_actual,
  roi,benefit_value}`, bảng `implementation_reports` và bảng `scaling_results` là CODE CHẾT** — 0
  consumer trong `app/`, 0 trong `frontend/src`; `implementation_reports` chưa từng được khởi tạo ở đâu.
  Luồng Ý tưởng nộp báo cáo triển khai chỉ ghi **một dòng note vào `proposal_status_history`**
  (`proposal_workflow/implementation.py`), mà importer đã ghi note rồi. Ghi ở đây để lần sau không ai
  tưởng gói import "còn thiếu 7 cột" rồi đi thu thêm dữ liệu không màn nào hiện.

### 4d. Phụ lục Nhiệm vụ — 3 sheet `NganSach` · `RuiRo` · `BaoCao` (2026-09-05)

Module riêng [`task_extras_import_service.py`](../../backend/app/services/task_extras_import_service.py),
cùng seam với §4c (parse thuần → `validate_task_extras` thuần soi `RecordContext` → `write_task_extras`),
khác 2 chỗ: **chỉ nhận Mã NV** (dòng trỏ Mã SKCT là lỗi có tên «là Ý tưởng», không phải «không khớp») và
**không tiêm model class** — một luồng thì import thẳng 3 model.

- `NganSach` (Mã NV · Hạng mục · Số tiền (VND)) → `task_implementation_budget_items`; `RuiRo` (Mã NV · Rủi
  ro · Ảnh hưởng · Xác suất · Biện pháp; dropdown `C`/`D` = Thấp/TB/Cao ↔ `LOW/MEDIUM/HIGH`, khớp
  `planMapping.ts` và CHECK trong DB) → `task_implementation_risks`. Cả hai neo **Ngày nộp** (là phần của
  kế hoạch, như phân kỳ).
- `BaoCao` (Mã NV + 8 cột = 8 mục FM09, nhãn cột = `FM09_FIELDS` ở `fm09Fields.ts`) → **một** hàng
  `task_implementation_reports`/nhiệm vụ (bảng append-only, 2 dòng cùng mã → lỗi); `created_by` = chủ
  nhiệm, `head_approval_status='APPROVED'`, `head_decided_by` = người chạy import, `head_decided_at` =
  `created_at` = **Ngày kết quả** (báo cáo tổng kết viết lúc xong việc). Nhiệm vụ đã đóng nghĩa là báo cáo
  đã qua duyệt — để `PENDING` là treo việc-cần-làm của Trưởng BPCT lên hồ sơ không ai còn xử lý. Vòng
  đồng thuận (`report_approvals`) cố ý **không** dựng: 0 phiếu → badge đồng thuận ẩn (`total_count == 0`),
  đúng sự thật «không có vòng nào chạy trong hệ thống».
- Chỉ **mục 1 (Tóm tắt) bắt buộc**: luồng thật đòi đủ 8 mục (`_assert_fm09_complete`) vì nó gate vòng
  đồng thuận; hồ sơ giấy có gì ghi nấy, ô trống hiện «—» ở `FM09ReportView`.
- **Vỏ `task_implementations` dựng cho hồ sơ CHỈ có phụ lục** (không đội, không kế hoạch) — cùng ngoại lệ
  với §4c (`with_plan = plan is not None or extra is not None`).
- `ImportReport` thêm `budget_items_created` · `risks_created` · `reports_created`; CLI in «Phụ lục Nhiệm
  vụ: …» ở dry-run (`_extras_summary`) và sau commit. `_load_package` trả thêm `extra_rows`
  (`TaskExtraRows`, ngay sau `kpi_rows`); lỗi in dạng `Nhiệm vụ/<sheet> — dòng N`.

### 4e. Chỉ tiêu làm lợi — sheet `LoiIch` (2026-11-12)

Module [`benefit_import_service.py`](../../backend/app/services/benefit_import_service.py), cùng seam với
§4d (parse thuần → `validate_benefits` thuần soi `RecordContext`), khác 2 chỗ: **chỉ nhận Mã SKCT** (dòng
trỏ Mã NV là lỗi có tên «là Nhiệm vụ» — luồng Nhiệm vụ không có lớp này) và **không có bước ghi riêng**:
chỉ tiêu là một cột JSONB `proposals.benefit_metrics`, nên `commit_rows(..., benefits=…)` gán thẳng trong
`_new_proposal`. Hồ sơ không có dòng nào → `NULL`, như form tạo khi bỏ trống.

- Cột: Mã SKCT · Nhóm chỉ tiêu (dropdown `B`, 6 nhãn = `BENEFIT_CATEGORY_LABELS` của `benefits.ts`, khoá
  ở `test_category_labels_match_frontend`) · Tên chỉ tiêu (≤200) · Trước · Sau (số; nhận `2,5` như
  `parseMetricNumber`) · Đơn vị (≤30, tuỳ chọn).
- Mỗi dòng đi qua **chính** `BenefitMetric` của form tạo (`model_validate(...).model_dump()`) → cùng luật,
  cùng hình dạng JSONB với `_benefit_columns`. Tối đa `BENEFIT_METRICS_MAX` (5) chỉ tiêu/hồ sơ, dòng thứ 6
  báo lỗi kèm mã.
- Sheet đặt **ngay sau `YTuong`** (vị trí 1); gói sinh từ template cũ (không có sheet) vẫn chạy.
  `_load_package` trả thêm `benefit_rows` (ngay sau `extra_rows`); lỗi in dạng `Ý tưởng/LoiIch — dòng N`,
  dry-run in «Chỉ tiêu làm lợi: …» (`_benefit_summary`). 6 sheet phụ validate chung ở
  `_validate_side_sheets` của CLI.

## 5. Validate (điểm nhấn ngoài rule cơ bản)

- **Mã SKCT (cột A) chỉ là khoá gói** (2026-10-26): đúng bộ ký tự + unique trong file; **không** so
  DB, **không** chặn năm hiện tại — mã lưu vào DB do hệ thống cấp lúc commit (§4) nên chẳng có gì để
  giẫm. Trước đó cột này phải chưa có trong DB và không mang năm hiện tại vì được lưu nguyên.
- **Nghi trùng:** (lower/trim Tiêu đề + đơn vị + năm nộp giờ VN) đã có trong DB → lỗi kèm `#ID` hồ sơ
  nghi trùng; v1 không có update/ghi đè — đúng là trùng thì xoá dòng khỏi file. Nhờ đó **chạy lại cùng
  file sau commit = tự chặn**, không ghi đúp.
- Loại giải TCT **bắt buộc khi và chỉ khi** Kết quả = Giải thưởng TCT; Số QĐ/Ngày QĐ/Tiền thưởng
  **bị coi là lỗi** trên dòng Không công nhận (chặn dữ liệu vô nghĩa thay vì lặng lẽ bỏ);
  Ngày kết quả ≥ Ngày nộp, không ngày tương lai; Đơn vị/Lĩnh vực phải thuộc danh mục (không auto-create).
- **Tiền ⇒ Ngày QĐ** (`_check_money_needs_date`, 2026-09-04): điền `Tiền thưởng` mà bỏ trống `Ngày QĐ`
  → lỗi; dòng `Giải thưởng TCT` đòi `Ngày QĐ` vô điều kiện. Không phải luật hình thức — thiếu ngày là
  số tiền rơi khỏi `_paid_in_year`, im lặng tuyệt đối.
- **Trần cột tiền** (`_money_or_error`, 2026-10-07 — CẢ 2 luồng + sheet `NganSach`) khớp đúng cửa nhập
  tay: `Giá trị làm lợi` + `Chi phí đầu tư` ≤ 1.000 tỷ (`MONEY_MAX_VND` của `ProposalCreate`); 5 cột còn
  lại (`Tiền thưởng` · `Kinh phí` · `Tiền giải` · `Số tiền quyết toán` · `Số tiền` của `NganSach`) ≤
  2^53 − 1 = 9.007.199.254.740.991 (`JS_MAX_SAFE_INTEGER` — cột `BigInteger`, FE đọc bằng `number`).
  Vượt → lỗi dòng ở dry-run. Trước đó số quá int8 lọt dry-run rồi nổ `DataError` lúc commit; số quá 2^53
  ghi được nhưng màn hình hiện số khác.
- **Email điền nhưng không khớp user nào VÀ Họ tên trống → lỗi** (CẢ 2 luồng): không có tên thì
  `commit_rows` không biết tạo placeholder cho ai → nổ giữa transaction pha B. `base_row_checks` chỉ ép
  "email HOẶC họ tên" nên ca email-lạ-không-tên lọt lưới chung, phải chặn riêng ở mỗi `validate`.
- **Mã SKCT / Mã NV:** đúng bộ ký tự (kiêm tên thư mục) + unique trong sheet (Mã NV thêm: chưa có
  trong DB + không mang năm hiện tại — §5b); thư mục `files/<mã>` không khớp dòng nào → lỗi cấp GÓI.
- **Thư mục quyết định phải khớp Kết quả:** `qd-cong-nhan` chỉ cho dòng đã công nhận,
  `qd-giai-tct` chỉ cho Giải thưởng TCT. Các giai đoạn
  bằng-chứng-quá-trình (khả thi, kế hoạch, báo cáo, biên bản hội đồng) **tự do** — hồ sơ giấy nhiều
  dạng, siết thêm chỉ tạo lỗi giả.
- **`Đơn vị` + `Đơn vị chủ trì`** (cột `E` + `Y`) của `YTuong` phải thuộc danh mục và **không là node
  chứa** — gốc Tổng công ty, chính Cơ quan TCT → lỗi dòng (`reject_container`, như luồng Nhiệm vụ). Trước
  2026-10-04 hai cột này cố ý không siết; nhánh gốc cây thêm gốc TCT vào cùng lỗ nên siết luôn (KT-24).
  `Đơn vị chủ trì` trống → `NULL`.

### 5b. Luồng Nhiệm vụ — rule riêng

> **Rule CQTCT-only đã gỡ 2026-08-28** ([ADR-0017](../adr/0017-go-multi-tenant-chi-nhanh.md)): Đơn vị
> đi chung luồng với Ban nên Bộ phận nào cũng chủ trì được. Import thôi kiểm; `create_task` cũng thôi
> (`is_cqtct_department`/`_assert_cqtct` xoá hẳn). Cờ `reject_container` chỉ còn chặn **node chứa** — gốc
> Tổng công ty và chính Cơ quan TCT (`CONTAINER_TYPES`, [ADR-0018](../adr/0018-goc-cay-tong-cong-ty.md)).
- **Mã NV:** ≤20 ký tự (`String(20)`), unique trong file, chưa tồn tại trong DB (so **toàn bảng** kể cả
  soft-deleted — mã đã in trên giấy tờ thì đừng cấp lại), và **từ chối mã mang năm hiện tại** khi khớp
  format `{PREFIX}-YY-NNN` (không giẫm sequence đang chạy). «Năm hiện tại» theo lịch VN, đọc từ CÙNG
  `code_year()` ([`_sequence_codes.py`](../../backend/app/services/_sequence_codes.py)) với bộ sinh mã —
  lệch đồng hồ thì 7 tiếng đầu năm mới guard nhận đúng năm sequence đang cấp (MA-29).
- **Phân loại (A/B/C)** điền thì **bắt buộc** kèm Nhóm ngành + Kinh phí (thiếu thì không lập nổi phiếu).
  Nếu phân loại khai **lệch** với suy tính theo ngưỡng hiện hành → chỉ **cảnh báo** (ngưỡng lịch sử khác
  ngưỡng hiện hành là hợp lệ), không chặn.
- **6 cột Hồ sơ kết thúc** (`_check_closure_nv`, 2026-09-04): chỉ dùng cho dòng **Hoàn thành**; Số ↔
  Ngày đi cặp ở cả hai mục; Số tiền quyết toán cần kèm Số QĐ; ngày không được ở tương lai hay trước
  Ngày nộp. Thiếu Số QĐ quyết toán / Số BB thanh lý → **cảnh báo** (không chặn) kèm câu
  "KHÔNG nhập bù được sau khi import" — vì `CLOSED` khoá ghi hai mục này vĩnh viễn.
  Điền thì ≤100 ký tự (`String(100)`; chung hằng `DECISION_NO_MAX` với cửa API ghi tay, 2026-10-07) —
  dài hơn → lỗi dòng.
- Số QĐ/Ngày QĐ giải chỉ dùng khi Kết quả **có giải**; Lý do không duyệt chỉ khi **Không phê duyệt** —
  1 lỗi/dòng, không bắn từng cột.
- Tên nhiệm vụ ≤500 ký tự (`String(500)`) — chặn ở dry-run thay vì để truncation nổ khi ghi.
- **Nghi trùng (tên + đơn vị + năm nộp)** so với **DB** (kèm `#ID`) **và** với các dòng khác **trong
  file** → chạy lại cùng gói sau commit tự chặn ở CẢ 2 luồng.
- **Compat file ↔ Kết quả:** nhiệm vụ `Không phê duyệt` chỉ được đính `de-cuong`/`khac` (chết ở bước
  phê duyệt NCTQ, không thể có hồ sơ giai đoạn sau); nhóm `de-xuat-giai`/`hoi-dong-giai`/`qd-giai`
  chỉ dùng khi Kết quả có giải.
- **5 cột rà soát vòng 2** (`_check_extra_nv`, 2026-09-05): `Tiền giải (VND)` chỉ đi với Kết quả có giải
  (điền ở dòng khác → lỗi); `Thời hạn (theo HĐ)` không trước Ngày nộp, dùng được cả dòng `Không phê duyệt`
  (form tạo đặt `due_date` lúc tạo, trước mọi bước duyệt — khác 6 cột Hồ sơ kết thúc); 3 cột văn bản
  không có luật.

### 5c. Hai sheet Kế hoạch — rule riêng

`validate_plans` là hàm **THUẦN, không nhận session**: nó chỉ soi vào `RecordContext` do 2 validator
chính đã dựng (ai hợp lệ, ai được phép có kế hoạch, tên những người có thể đứng tên phụ trách). Danh
mục/đơn vị/người đã kiểm ở tầng trên rồi — kiểm lại là gác hai lần mà tầng này không có gì để báo cho
ra hồn.

- **Mã ở cột A không có ở `YTuong` lẫn `NhiemVu` → lỗi** (mirror lưới thư mục `files/` mồ côi).
- **Nhiệm vụ `Không phê duyệt` KHÔNG được có dòng `KeHoach`/`ChiSo`.** `VIEWABLE_STATUSES` của
  `task_implementation_plan_service` **không có `NOT_APPROVED`** → ghi vào đó là ghi rồi giấu (tab hiện
  "chưa có kế hoạch" dù dữ liệu nằm trong DB); nghiệp vụ cũng vậy, nhiệm vụ chưa duyệt thì chưa từng
  có kế hoạch. Bên Ý tưởng an toàn: cả 5 Kết quả đều map vào status nằm trong `VIEWABLE_STATUSES`.
- **Người phụ trách (phân kỳ VÀ công việc) phải nằm trong Đội ngũ của chính hồ sơ đó** — người đề
  xuất/chủ nhiệm, hoặc một tên ở cột "Đồng tác giả"/"Thành viên tham gia". Đây là luật của API
  (`assert_plan_cross_section` ở `schemas/_plan_common.py`), không phải luật riêng của import: ghi lệch
  thì chip người phụ trách trỏ vào một cái tên không có trong danh sách Đội ngũ ngay bên trên nó.
  So khớp không phân biệt hoa/thường và khoảng trắng đầu-cuối — cùng phép chuẩn hoá với khoá cache
  `placeholder_user_id`.
- **Phân kỳ trùng tên trong CÙNG một mã → gộp làm một**, thứ tự theo lần xuất hiện đầu tiên (người điền
  lặp tên ở cột trái cho từng công việc là cách điền được thiết kế, không phải lỗi).
- Ngày KT ≥ ngày BĐ (chặn trước vì DB có CHECK `ck_phase_dates`/`ck_task_dates` — để nó nổ giữa
  transaction pha B thì cả gói rollback mà không ai biết dòng nào hỏng); tên phân kỳ/công việc/chỉ số
  ≤ 255 ký tự.

### 5d. Ba sheet phụ lục Nhiệm vụ — rule riêng (2026-09-05)

`validate_task_extras` cũng **thuần**, cùng `RecordContext` với §5c. Lỗi gắn tên sheet
(`PlanRowError.sheet` = `NganSach`/`RuiRo`/`BaoCao`).

- **Mã NV** trống / không có ở `NhiemVu` / **là Ý tưởng** / là nhiệm vụ `Không phê duyệt` → 4 lỗi có tên riêng.
- `NganSach`: Hạng mục bắt buộc ≤255 (`String(255)`); Số tiền bắt buộc, số nguyên 0 … 2^53 − 1 (trần
  chung ở §5; ô không đọc được báo kèm nội dung gốc).
- `RuiRo`: Rủi ro bắt buộc ≤500 (`String(500)`); Ảnh hưởng + Xác suất bắt buộc, chỉ nhận Thấp/TB/Cao;
  Biện pháp trống → `""` (cột `NOT NULL DEFAULT ''`).
- `BaoCao`: mỗi Mã NV đúng **một** dòng (dòng sau báo «đã có báo cáo ở dòng N»); mục 1 bắt buộc, 7 mục
  còn lại tuỳ.

## 6. Ảnh hưởng bề mặt hiện có (đã đối chiếu khi thiết kế)

Dashboard Giá trị/export đếm đúng năm nhờ backdate; funnel dwell = nộp→kết quả (2 mốc thật, không stage
giả); **SLA reminder không đụng** (chỉ quét status chờ-xử-lý, hồ sơ import toàn terminal); list
`/proposals` sort `created_at` desc nên hồ sơ cũ tự chìm. KHÔNG API mới, không đụng `gen:api`.
Tệp import hiện **nguyên vẹn** ở tab Tệp đính kèm (FE render cả danh sách, không lọc theo kind).

Luồng Nhiệm vụ: task đậu `CLOSED`/`NOT_APPROVED` **không lọt** pending-for-me / Action Center /
KPI-overdue (kiểm chứng bằng `GET /me/action-items` sau import thật); `due_date` nay mang thời hạn thật
(2026-09-05) nhưng `showsTaskOverdue` ẩn badge quá hạn cho `CLOSED`/`NOT_APPROVED`; **không cron nào quét
task**. FE hiện **chip nhãn giai đoạn** theo kind ở cả 2 phía
(`AttachmentList` cho Ý tưởng — mới ở đợt này; `TaskAttachmentSection` cho Nhiệm vụ), và badge
**"Không đề xuất khen thưởng"** ở card Hồ sơ Giải thưởng cho task hoàn thành-không-giải.

**Xoá tệp import = admin-only.** 5 kind import-only không khớp rule authz nào nên rơi vào nhánh default
của `_assert_can_modify_attachments` (owner + `SUBMITTED`) — nhánh đó **khoá chết** chúng: `created_by`
của hồ sơ import là placeholder user không đăng nhập được, và status luôn terminal, nên KHÔNG ai xoá
được kể cả admin (phải sửa bằng SQL tay). Đã thêm nhánh riêng: `kind ∈ _IMPORT_ONLY_KINDS` → **chỉ
admin**, KHÔNG xét status. Cố ý không mở nhánh default cho admin (thế sẽ cho admin xoá cả
`PROPOSAL_EVIDENCE` ở mọi status — ngoài phạm vi import). Kind quyết định (`REWARD_DECISION_CS`…) vẫn đi
đường `_DECISION_AUTHZ_RULES` như trước.

**3 hệ quả ĐÃ CHẤP NHẬN (đừng re-flag như bug):**

1. **Quota 5 tệp hồ sơ đã NỚI cho path `imports/%`** — quota là **trigger DB** (`enforce_attachment_count`,
   `enforce_task_attachment_count` trong baseline `001`), không phải guard API; hồ sơ giấy nhiều năm
   thường >5 tệp/giai đoạn. App thường vẫn giữ quota 5. Không lách được qua API: `_STORAGE_PATH_RE`
   ở `attachment_service`/`task_attachment_service` chỉ nhận `proposals/{id}/…` · `tasks/{id}/…`,
   client không đặt được path `imports/…`.
2. **Dải KPI TIỀN của dashboard cố ý ALL-TIME** (`task_service` "KHÔNG lọc năm") và
   `ASSIGNED_BUDGET_STATUSES` chứa `CLOSED` → import lịch sử **SẼ làm tổng kinh phí/giải tăng**.
   Đó là hệ quả đúng của việc ghi nhận lịch sử.
3. **Chip phân loại trên FE tính theo ngưỡng HIỆN HÀNH**, còn phiếu `task_classifications` giữ **số liệu
   giấy** → hai chỗ có thể lệch. Lệch là có chủ đích; cảnh báo đã hiện ở dry-run.

**Đụng schema (v2, sửa thẳng baseline `001`):** `ck_attachments_kind` += 5 kind import-only
(`FEASIBILITY_DOC`, `IMPLEMENTATION_PLAN_DOC`, `IMPLEMENTATION_REPORT_DOC`, `COUNCIL_MINUTES_CS`,
`COUNCIL_MINUTES_TCT`) và 2 trigger quota early-return khi `storage_path LIKE 'imports/%'`.
Luồng Nhiệm vụ **KHÔNG cần migration** — mọi bảng/cột đều có sẵn.
Từ **2026-08-25** chỉ còn **4** kind là import-only: `IMPLEMENTATION_PLAN_DOC` nay upload được qua API
ở mục «06 · Tài liệu đính kèm» của màn Kế hoạch triển khai (xem
[attachment-upload.md §4](attachment-upload.md)) — mapping `ke-hoach` ở §5 không đổi.

## 7. Test

20 file trong [`backend/tests/`](../../backend/tests/) (≈320 test):

- `test_benefit_import.py` (**không cần DB**, 2026-11-12) — sheet `LoiIch`: parse (bỏ dòng trống, sheet
  vắng → `[]`, header lệch nêu tên sheet), ra đúng hình dạng `BenefitMetric`, 11 lớp lỗi dòng, trần 5 chỉ
  tiêu/hồ sơ, và nhãn Nhóm chỉ tiêu khớp nguồn FE. Cột `AC`/`AD` nằm ở `test_proposal_import_*`: email
  đồng tác giả khớp theo vị trí, 3 lỗi (lệch số vị trí · không có Đồng tác giả · email lạ), commit gắn
  người thật vào đồng tác giả + Đội ngũ mà không đẻ placeholder cho tên đó.

- `test_task_extras_import.py` (**không cần DB**) + `test_task_extras_import_commit.py` (2026-09-05) — 3 sheet
  phụ lục Nhiệm vụ: parse 3 sheet, 4 lỗi mã (trống/lạ/là Ý tưởng/Không phê duyệt), luật từng sheet, gom vào
  cùng một phụ lục; commit xuống đúng 3 bảng, FM09 `APPROVED` đứng tên actor + neo Ngày kết quả, vỏ
  `task_implementations` dựng cho hồ sơ chỉ có phụ lục.

- `test_proposal_import_{template,parse,validate,commit}.py` — parse 2 dạng ngày + mapping; validate
  từng lớp lỗi gồm mã sai ký tự và thư mục quyết định lệch Kết quả; commit assert đủ field + 2 dòng history +
  mã SKCT hệ thống cấp theo năm Ngày kết quả (`updated_at` vẫn neo ngày cũ, `mã cũ` trong history) +
  placeholder dedupe + audit + attachment rows backdate; template **10 sheet** + DataValidation
  **đúng sqref cột** (cả sheet `NhiemVu` + cột Nhóm ngành trong `DanhMuc`), và ghim `YTuong`/`NhiemVu`
  giữ NGUYÊN dropdown sau khi 2 sheet phụ chen vào workbook.
- `test_proposal_import_pending_cs.py` (10 test, 2026-10-26) — nhãn «Chờ chấm cấp Cơ sở»: cột cấm điền,
  danh sách giai đoạn cho phép, commit (status, mã SKCT hệ thống cấp, mốc = giờ audit, `mã cũ` trong
  history, vỏ triển khai), Thư ký mở được vòng chấm, và `undo-batch` không bị chặn oan.
- `test_import_team_columns.py` (14 test, **không cần DB**) — cặp cột (Đồng tác giả, % tham gia): tách
  theo `;`, token rỗng bỏ im, 8 lớp lỗi (thiếu tên, lệch số lượng, không phải số nguyên, ngoài 1–100,
  tổng không chừa phần cho chủ hồ sơ, trùng tên trong ô, tên >255, quá nhiều để chia đều), và phép chia
  `allocate_participation` cả 3 nhánh (chia đều · khai tay · sau khi loại người trùng chủ hồ sơ).
- `test_plan_import.py` (24 test, **không cần DB**) — 2 sheet Kế hoạch: parse (bỏ dòng trống, ngày 2
  dạng, sheet vắng → `([], [])`, header lệch nêu đúng tên sheet) và mọi lớp luật của `validate_plans`
  (mã mồ côi, chặn Nhiệm vụ Không phê duyệt, gộp phân kỳ trùng tên, thừa kế ngày, mặc định `DONE`,
  người phụ trách ngoài Đội ngũ) · `test_plan_import_commit.py` (7 test) — ghi thật xuống 3 bảng ở CẢ
  2 luồng, tên "Phụ trách" nối đúng `user_id` của Đội ngũ, dựng vỏ `implementations` khi hồ sơ có kế
  hoạch mà không có đồng tác giả, versioning `task_implementations`, và **regression: chủ hồ sơ được
  ghi lại ở cột Đồng tác giả không đẻ ra dòng đội thứ hai**.
- `test_task_import_{parse,validate,commit}.py` — 21 cột + sheet vắng → `[]` + header lệch → `ValueError`;
  validate từng lớp rule 5b (Mã NV, phân loại, ngày, nghi trùng file+DB,
  compat file, độ dài cột, email lạ, cảnh báo lệch ngưỡng); commit assert award vs declined, phiếu phân
  loại snapshot ngưỡng, 2 dòng history backdate + `actor_name`, `TaskAttachment` insert THẬT (qua CHECK
  `ck_task_attachments_kind`), audit `task.import_history`, **6 tệp DOSSIER lọt trigger quota đã nới**.
- `test_attachment_import_kinds.py` (insert row THẬT từng kind mới + miễn quota + owner KHÔNG xoá được /
  **admin xoá được** + ghim drift `_IMPORT_ONLY_KINDS` = `PROPOSAL_STAGE_KINDS` − Literal pre-sign) ·
  `test_import_package.py` (chuẩn hoá tên giai đoạn, từ điển 2 luồng, rác OS **tệp lẫn thư mục gồm
  `__MACOSX` cả 3 cấp**/tệp lạc/dir con/trùng-sau-sanitize/0-byte/oversize) · `test_import_uploader.py`
  (skip theo size, ghi đè khi lệch, orphan, guard tái dùng batch, **khoá đợt sống qua `rollback()` —
  ghim session-level chứ không xact-level**) · `test_import_cli_orchestration.py` (autodetect file/gói,
  gói 2 luồng map đúng từ điển mỗi luồng, cùng mã ở 2 sheet → chặn, bảng đối chiếu, upload fail →
  KHÔNG commit, **`BATCH` truyền tay được sanitize ở cả 3 pha**, **batch bị khoá → exit 1 trước khi
  upload/ghi**, **placeholder dedupe cross-luồng chỉ ra 1 user ma**, **`_resolve_actor` đọc `user_system_roles` của RBAC v7**).
- `test_import_rules.py` (37 test, **không cần DB**) — từng khối luật ở `_import_common.py` gọi độc lập:
  chủ sở hữu · đơn vị (cờ chặn node chứa theo luồng) · lĩnh vực phụ · ngày · mã (chỉ số group năm khác nhau
  giữa 2 luồng) · nghi trùng · thư mục mồ côi. Kèm 2 cổng chống-trôi: cả hai validator phải GỌI đủ 8 khối
  chung, và `validate`/`validate_tasks` không vượt 150 dòng (soi đúng hai hàm ấy, không soi cả file).
- `test_import_undo.py` (19 test) — biên nhận ghi đủ ID kể cả dòng chỉ-có-chữ · placeholder dùng lại
  KHÔNG tính cho lô sau · xoá cứng + cascade · **gỡ xong import lại được** · audit gốc giữ nguyên +
  ghi `import.batch_undo` · dry-run rollback sạch · 7 chốt chặn, mỗi chốt một ca.
- `commit_rows`/`commit_task_rows` thiếu `batch` khi có files → `ValueError` (không còn `assert`,
  `python -O` không strip được); text-only vẫn chạy với `batch=None`.

FE: `AttachmentList.test.tsx` (chip theo kind + kind lạ không vỡ) · `TaskAwardSummary.test.tsx`
(badge declined + gate `hasAwardNarrative` của card «Hồ sơ Giải thưởng»).

_Last updated: 2026-11-12 — `YTuong` +2 cột (`AC` Lợi ích định tính · `AD` Email đồng tác giả) và sheet
`LoiIch` chỉ tiêu làm lợi Trước → Sau (§2, §4e). Trước đó: 2026-10-26 — Mã SKCT luôn do hệ thống cấp (năm
của Ngày kết quả), cột A chỉ còn là khoá gói (§4, §5). Trước đó: 2026-10-26 — nhãn Kết quả «Chờ chấm cấp Cơ sở» (§2). Trước đó: 2026-09-05 — rà soát vòng 2: `YTuong` +4 cột (`Y`–`AB`, dropdown `Y`), `NhiemVu` +5 cột
(`AA`–`AE`), 3 sheet phụ lục riêng Nhiệm vụ `NganSach`/`RuiRo`/`BaoCao` (§4d/§5d), `due_date` thật + FE
`showsTaskOverdue`, fallback `lead_department_id` cho `CLOSED`. Trước đó: 2026-09-04 — bỏ cột `Mã HS`, khoá gói là **Mã SKCT / Mã NV** ở cột `A` của 2 sheet chính; dropdown tính lại (`YTuong` E/F/I/R/X · `NhiemVu` E/F/G/I/J/L). Trước đó: 2026-09-04 — thêm 2 sheet `KeHoach` + `ChiSo`. 2026-09-03 (KT-10) — thêm §8 `undo-batch`; luật validate gom về 8 khối dùng chung ở `_import_common.py`, unit-test được không cần DB. Trước đó: 2026-07-30 — v2 đủ 2 luồng (Plan B + C): 5 kind import-only, cột Mã HS, upload 3 pha
resumable, sheet `NhiemVu` + CLI 1 transaction cho cả gói, chip kind FE. Vá sau review: khoá đợt
session-level bọc pha A→C, sanitize `BATCH` truyền tay, rác OS lờ cả thư mục, xoá tệp import = admin-only,
`batch` thiếu → `ValueError` thay `assert`._

## 8. Gỡ một lô đã ghi — `undo-batch` (2026-09-03)

```bash
python scripts/import_history.py undo-batch "Dot_1_2026"            # dry-run: liệt kê + đếm, KHÔNG ghi
python scripts/import_history.py undo-batch "Dot_1_2026" --commit   # xoá thật
python scripts/import_history.py undo-batch "Dot_1_2026" --actor admin@ptsc.com.vn
```

**Vì sao cần:** hồ sơ import nằm ở trạng thái terminal và mang kind đính kèm import-only, nên không API
nào xoá được (kể cả admin). Một lần `COMMIT=1` sai trên 5.000 dòng mà không có đường lùi là mổ tay SQL
+ MinIO không kịch bản.

**Nhận diện lô = biên nhận trong audit, KHÔNG phải prefix storage.** Thiết kế ban đầu định
quét prefix `imports/{batch}/`. Nhưng hồ sơ **chỉ-có-chữ** không sinh đường dẫn nào — undo theo prefix
sẽ lặng lẽ bỏ sót đúng chúng. Thay bằng: `log_import_audit()` ghi thẳng vào `details` của bản ghi audit
`proposal.import_history` / `task.import_history` bốn khoá `batch` · `record_ids` · `attachment_paths` ·
`placeholder_user_ids`. Không cần cột mới, không cần migration.

⚠️ `placeholder_user_ids` chỉ ghi khi **thực sự tạo mới** người dùng ma. Placeholder dùng lại từ lô
trước thuộc về lô trước — ghi vào đây là lô sau nhận công của lô trước rồi xoá nhầm người của lô trước.

**Xoá CỨNG, cố ý.** Unique index trên `tasks.code` **không** loại hàng đã xoá mềm, nên undo mềm sẽ khoá
vĩnh viễn mã đó — import lại chính lô ấy là đâm vào unique (Mã SKCT từ 2026-10-26 do hệ thống cấp mới
mỗi lần nạp nên không đụng). ⚠️ Undo **không** lùi `skct_sequences`: gỡ rồi import lại thì hồ sơ nhận số
kế tiếp, dãy mã của năm thủng đúng số hồ sơ đã gỡ. Hàng xoá bằng
`delete(Model).where(...)` của SQLAlchemy Core để **DB tự cascade**; ORM `session.delete()` sẽ đi
NULL-hoá FK con vì các quan hệ không khai `passive_deletes=True`.

**Người dùng ma: hỏi DB, đừng mô hình hoá FK trong Python.** Mỗi placeholder thử xoá trong một
`SAVEPOINT` riêng; `IntegrityError` nghĩa là còn hồ sơ khác trỏ tới → giữ lại và báo ở `users_kept`.

**7 chốt chặn — dừng TRƯỚC khi làm gì, và KHÔNG có cờ vượt:**

| Chốt | Vì sao |
|---|---|
| hàng đã xoá mềm | ai đó đã xử lý; undo sẽ ghi đè quyết định ấy |
| `updated_at` muộn hơn giờ import | đã bị sửa tay sau khi import |
| số dòng lịch sử ≠ 2 | hồ sơ đã đi tiếp trong luồng, không còn nguyên trạng import |
| có bình luận | có người đã làm việc trên hồ sơ |
| tệp đính kèm không nằm trong biên nhận | có tệp thêm sau; xoá là mất dữ liệu ngoài lô |
| placeholder đã đăng nhập / đã kích hoạt | không còn là người ma |
| biên nhận đời cũ (lô chạy trước 2026-09-03) | không có `record_ids` → không biết chắc xoá gì |

Hàng đã biến mất khỏi DB chỉ là **ghi chú**, không chặn — lô gỡ dở phải gỡ nốt được.

**Dry-run là mặc định và là phép ĐO:** nó chạy đúng đường xoá thật rồi `rollback()`, nên con số in ra là
đo được chứ không phải ước lượng. Có `--commit` mới `session.commit()`.

**Thứ tự bắt buộc: DB commit ⇒ rồi mới xoá object.** Storage không có rollback; xoá tệp trước khi DB
commit là mất tệp của hồ sơ vẫn còn sống. `apply()` **không** đụng storage — nó trả `storage_paths` cho
caller, và CLI mới gọi `storage.remove()` sau `commit()`. Ràng buộc này khoá bằng test thứ tự
(`session.commit()` và `storage.remove()` ghi vào cùng một danh sách).

Mỗi lần gỡ ghi một bản ghi audit `import.batch_undo`; **bản ghi audit gốc của lô giữ nguyên** — sổ là
sổ, không tẩy.
