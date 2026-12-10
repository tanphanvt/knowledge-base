# Lĩnh vực chính & phụ — danh mục 27 mã

> Ngày cập nhật: 2026-08-07
> Phạm vi: dùng chung **cả 2 luồng** — Ý tưởng (`proposals`) và Nhiệm vụ KHCN (`tasks`).

---

## 1. Tính năng này là gì

Mỗi hồ sơ phải khai **một Lĩnh vực chính** (bắt buộc) và **nhiều Lĩnh vực phụ** (tuỳ chọn), chọn từ cùng một danh mục 27 mã.

Hai loại này không đối xứng — đây là điểm dễ nhầm nhất:

| | Lĩnh vực **chính** | Lĩnh vực **phụ** |
| --- | --- | --- |
| Lưu ở | Cột `proposals.domain_id` / `tasks.domain_id` | Bảng nối `proposal_secondary_domains` / `task_secondary_domains` |
| Số lượng | Đúng 1, **bắt buộc** khi tạo | 0..n, tuỳ chọn |
| Sinh mã hồ sơ | **Có** — là tiền tố mã SKCT (`OPR-26-001`) | Không |
| Khoá sau khi có mã | **Có** (§4) | Không, sửa thoải mái |
| Lọc Thư viện tri thức | Khớp | **Cũng khớp** (§5) |
| Đếm vào thống kê | Có | **Không** (§5) |

## 2. Danh mục 27 mã

Nguồn chân lý: hằng `DOMAIN_SPECS` trong [`scripts/seeders/_shared.py`](../../backend/scripts/seeders/_shared.py). Model `Domain` **cố ý không liệt kê mã** — danh mục đổi thì comment mục rữa.

| # | Mã | Tên | # | Mã | Tên |
| --- | --- | --- | --- | --- | --- |
| 1 | `GOV` | Quản trị nội bộ (HĐQT) | 15 | `ENG` | Thiết kế |
| 2 | `IMS` | Hệ thống quản lý tích hợp | 16 | `TEC` | Kỹ thuật |
| 3 | `HSE` | An toàn, Sức khỏe, Môi trường | 17 | `STI` | Khoa học, Công nghệ, Sáng kiến, Cải tiến |
| 4 | `ERM` | Quản lý rủi ro & Bảo hiểm | 18 | `OFS` | DV Cơ khí Dầu khí và NL tái tạo ngoài khơi |
| 5 | `QUA` | Quản lý Chất lượng | 19 | `ONS` | DV Xây lắp công trình Công nghiệp trên bờ |
| 6 | `LAW` | Luật, Pháp chế | 20 | `TIS` | DV Xây lắp công trình biển |
| 7 | `HRM` | Quản lý nguồn nhân lực | 21 | `OMS` | DV Vận hành và Bảo dưỡng |
| 8 | `ADM` | Quản trị hành chính | 22 | `PLS` | DV Cảng |
| 9 | `COM` | Thương mại, Đấu thầu, Mua sắm, Marketing | 23 | `OSV` | DV Tàu chuyên dụng |
| 10 | `FIN` | Tài chính, Kế toán, Kiểm toán | 24 | `GSS` | DV khảo sát địa vật lý, địa chất CT & CT ngầm |
| 11 | `INF` | Chuyển đổi số, Công nghệ thông tin | 25 | `FLT` | DV Vận hành Kho nổi |
| 12 | `INV` | Đầu tư, Tài sản | 26 | `HSS` | DV Khách sạn và Hậu cần |
| 13 | `PLA` | Kế hoạch | 27 | `SEC` | DV An ninh và Bảo vệ |
| 14 | `OPR` | Quản lý dự án, Sản xuất, Vận hành | | | |

Thứ tự hiển thị ở mọi nơi lấy theo `domains.sort_order` (1→27), **không** theo alphabet.

**Đổi danh mục = tắt, không xoá.** `seed_domains()` chạy `UPDATE domains SET is_active = false WHERE code <> ALL(:codes)` sau khi upsert — mã cũ biến khỏi mọi dropdown nhưng hồ sơ lịch sử vẫn giữ nguyên lĩnh vực của nó. Xoá cứng sẽ `SET NULL` lĩnh vực của hồ sơ cũ (FK `ondelete=SET NULL` ở cột chính) và mất dữ liệu.

## 3. Mô hình dữ liệu

```text
domains (27 dòng active)
  id · code(unique) · name · description · sort_order · is_active · deleted_at
     ▲                              ▲
     │ domain_id (SET NULL)         │ domain_id (CASCADE)
     │                              │
  proposals ────────────────► proposal_secondary_domains (PK kép: proposal_id + domain_id)
  tasks     ────────────────► task_secondary_domains     (PK kép: task_id + domain_id)
```

Hai bảng nối ([`models/secondary_domain.py`](../../backend/app/models/secondary_domain.py)) chỉ có đúng 2 cột:

- **PK kép** đã chặn trùng — không cần unique index riêng.
- **Không có cột thứ tự** — hiển thị sắp theo `domains.sort_order`.
- **`ondelete=CASCADE` cả 2 chiều** (khác cột chính dùng `SET NULL`): xoá hồ sơ hoặc xoá lĩnh vực thì dòng nối biến mất, không để mồ côi.
- Index phụ trên `domain_id` để lọc "hồ sơ nào có lĩnh vực phụ X" không phải quét bảng.

### Relationship là `viewonly` — ĐỪNG ghi qua ORM collection

```python
secondary_domains: Mapped[list["Domain"]] = relationship(
    "Domain", secondary="proposal_secondary_domains",
    order_by="Domain.sort_order", viewonly=True, lazy="selectin",
)
```

- `viewonly=True`: **đường ghi duy nhất** là [`services/_secondary_domains.py`](../../backend/app/services/_secondary_domains.py). Không mở 2 đường ghi vào cùng một bảng.
- `lazy="selectin"`: `Proposal`/`Task` được load ở rất nhiều chỗ; quên `selectinload` một chỗ là nổ `MissingGreenlet` lúc serialize. Giá phải trả là 1 query gộp cho cả batch — chấp nhận được.

## 4. Luật nghiệp vụ

### 4.1. Phụ không được trùng chính

Bất biến giữ ở **hai** nơi, vì có hai đường vào:

1. `sync_*_secondary_domains(...)` — khi payload gửi kèm `secondary_domain_ids` → `ValidationError` 422 `"Lĩnh vực phụ không được trùng Lĩnh vực chính"`.
2. `drop_*_secondary_domain(...)` — khi PATCH **chỉ** gửi `domain_id` (không kèm danh sách phụ) thì không vòng sync nào chạy, nên service tự nhả mã vừa lên làm chính ra khỏi danh sách phụ. Không có bước này, cùng một lĩnh vực hiện 2 chip.

FE cũng mirror luật ở `SecondaryDomainPicker` (`useEffect` bỏ `excludeId` khỏi `value`) để người dùng không bị BE từ chối cả form.

### 4.2. Đã có mã hồ sơ thì khoá Lĩnh vực chính

Mã SKCT mang tiền tố lĩnh vực nên đổi lĩnh vực sau khi cấp mã sẽ khiến mã nói dối. Mã Nhiệm vụ thì mang tiền tố **nhóm ngành** (`{PREFIX}-{YY}-{NNN}`), không mang lĩnh vực — khoá vì tiền tố ở luồng này là khoá `work_category` (cùng lỗi `TASK_CODE_ALREADY_ISSUED`); khoá Lĩnh vực chính phía Nhiệm vụ là để giữ **một luật chung cho cả 2 luồng** (comment tại guard trong `task_service.update_task`).

| Luồng | Guard | Lỗi trả về |
| --- | --- | --- |
| Ý tưởng | `proposal.skct_code is not None` | `ProposalStateError` → **400** `PROPOSAL_STATE_ERROR` |
| Nhiệm vụ KHCN | `task.code is not None` | `TaskError` → **409** `TASK_CODE_ALREADY_ISSUED` |

Hai mã HTTP **cố ý lệch nhau** vì đi qua 2 hệ ngoại lệ khác nhau (`WorkflowError` vs `TaskError`); đừng "sửa cho đồng bộ" mà không đổi cả hệ. Guard phía Ý tưởng hiện là **lưới phòng thủ**: cửa sửa chỉ mở ở `SUBMITTED`, mà mã SKCT sinh sau `SUBMITTED` — luồng hiện tại chạm không tới.

Lĩnh vực **phụ** không bị khoá — nó không nằm trong mã.

### 4.3. `require_active` — chỉ cửa nhập liệu mới ép "mã đang bật"

`_validated_ids()` luôn chặn id không tồn tại / đã xoá mềm. Điều kiện `is_active` thì **bật/tắt theo caller**:

| Caller | `require_active` | Vì sao |
| --- | --- | --- |
| `proposal_service.create/update`, `task_service.create_task/update_task` | `True` (mặc định) | Người dùng vừa bấm picker — picker chỉ hiện mã đang bật |
| `proposal_import_service.commit_rows`, `task_import_service.commit_task_rows` | `False` | `validate()` đã chặn mã tắt và báo **đúng dòng**; ép lại ở commit là gác 2 lần mà tầng này không có `row_no` để báo lỗi cho ra hồn |

Lý do sâu hơn: ép `is_active` ở cửa ghi biến **một lần đổi danh mục** thành mìn hẹn giờ nổ ở giao dịch không liên quan. Cụ thể với import — nếu seeder tắt một mã sau khi lô đã `validate()` xong, cả lô chết ở commit, mà người nhập **không có đường tự gỡ**: mã đã tắt không hiện ở picker để sửa lại.

### 4.4. Ghi kiểu thay-trọn

`sync_*` xoá hết rồi ghi lại (`DELETE` + `INSERT`), không tính diff — danh sách ngắn, không đáng phức tạp. Chỉ `flush()`, commit ở `get_db()` yield như mọi service.

Vì ghi bằng DML thẳng nên ORM không tự biết collection đã đổi. Ở `task_service.update_task` phải `await db.refresh(task, ["secondary_domains"])` sau khi sync — `load_task_or_raise` **không** có `populate_existing` (khác `load_proposal_or_raise`) nên truy vấn lại vẫn trả object cũ trong identity map.

## 5. Lọc khớp cả hai — thống kê chỉ đếm chính

**Thư viện tri thức** lọc theo lĩnh vực khớp **cả chính lẫn phụ** ([`knowledge_library_service.py`](../../backend/app/services/knowledge_library_service.py)):

```sql
WHERE proposals.domain_id = :domain_id
   OR EXISTS (SELECT 1 FROM proposal_secondary_domains
              WHERE proposal_id = proposals.id AND domain_id = :domain_id)
```

Lý do: người đi tra cứu muốn thấy **mọi** hồ sơ có dính tới lĩnh vực đó, kể cả khi nó chỉ là mối quan tâm phụ.

**Thống kê thì ngược lại — chỉ đếm Lĩnh vực chính**, để tổng tỷ trọng không vượt 100% (một hồ sơ 3 lĩnh vực sẽ đếm 3 lần). Hiện tại backend **chưa có** biểu đồ/thống kê nào group theo lĩnh vực; luật này là ràng buộc đặt sẵn cho người viết nó sau — nếu bạn đang thêm `GROUP BY domain_id`, chỉ join cột chính, đừng `UNION` bảng nối vào.

**Xuất báo cáo `.xlsx`** để 2 cột riêng ("Lĩnh vực" và "Lĩnh vực phụ", phụ nối bằng `; `). Danh sách phụ lấy bằng **1 query gộp cho cả trang** rồi map theo `proposal_id` — query chính chọn cột phẳng nên không dùng được relationship, và làm từng dòng là N+1.

## 6. Import Excel

Cả 2 sheet (`YTuong` và `NhiemVu`) có thêm cột **"Lĩnh vực phụ"** ngay sau cột "Lĩnh vực".

| | Cột "Lĩnh vực" (chính) | Cột "Lĩnh vực phụ" |
| --- | --- | --- |
| Nhập kiểu | Dropdown từ sheet `DanhMuc` | **Gõ tay**, nhiều mã cách nhau bằng `;` — vd `HSE; INF` |
| Mã đã tắt | **Chấp nhận** — import là dữ liệu LỊCH SỬ, hồ sơ cũ vốn mang mã của danh mục cũ | **Từ chối** ngay ở `validate()` |
| Bắt buộc | Sheet `YTuong`: có · Sheet `NhiemVu`: không | Không |

Cột phụ phải chặn ngay ở `validate()` vì nó gõ tay: lỗi mới gắn được vào **đúng dòng**. Không chặn ở đó thì dòng lọt qua validate rồi chết ở commit bằng `ValidationError` 422 không gắn với dòng nào.

Ba lỗi cấp dòng: `"Lĩnh vực phụ "X" không có trong danh mục."` · `"... trùng cột Lĩnh vực."` · `"... lặp lại."`

**Chèn cột làm dịch chữ cái cột Excel** — dropdown trong template phải dịch theo: sheet `YTuong` Kết quả `H→I`, Loại giải TCT `R→S`; sheet `NhiemVu` Nhóm ngành `H→I`, Phân loại `J→K`, Kết quả `L→M`. Thêm cột lần sau nhớ rà lại `_add_dropdown`/`_dd`.

## 7. API

| Method | Path | Permission | Ghi chú |
| --- | --- | --- | --- |
| `GET` | `/api/v1/domains/` | `domains.read` | Chỉ mã `is_active`, sắp theo `sort_order`; envelope `paginated` |
| `GET` | `/api/v1/domains/{id}` | `domains.read` | Trả cả mã đã tắt (để hiển thị hồ sơ cũ) |

Trường trong payload hồ sơ:

| Schema | Trường | Ý nghĩa |
| --- | --- | --- |
| `ProposalCreate` / `TaskCreate` | `domain_id: int` | **Bắt buộc** (từ 2026-08-07) |
| | `secondary_domain_ids: list[int]` | Mặc định `[]` |
| `ProposalUpdate` / `TaskUpdate` | `domain_id: int \| None` | `None` = không đổi |
| | `secondary_domain_ids: list[int] \| None` | **`None` = không đổi · `[]` = xoá hết** |
| `ProposalRead` / `TaskRead` | `domain: DomainRead \| None` | Object đầy đủ, FE khỏi tra tên bằng `useDomains().find()` |
| | `secondary_domains: list[DomainRead]` | Đã sắp theo `sort_order` |

## 8. Giao diện

| Component | Dùng ở | Đặc điểm |
| --- | --- | --- |
| [`DomainPicker`](../../frontend/src/features/proposals/components/DomainPicker.tsx) | Wizard tạo, form sửa (cả 2 luồng) | 1 lựa chọn, **có ô tìm** (bỏ dấu, khớp cả mã lẫn tên) |
| [`SecondaryDomainPicker`](../../frontend/src/features/proposals/components/SecondaryDomainPicker.tsx) | như trên | Nhiều lựa chọn, tự loại Lĩnh vực chính, có mục "Không chọn" |
| [`DomainChips`](../../frontend/src/features/proposals/components/DomainChips.tsx) | Màn chi tiết Ý tưởng + Nhiệm vụ | Chip chính (navy) + chip phụ (xám), `data-domain-role` để test bám |

Hai điểm không được "dọn cho gọn":

- **Ô tìm là bắt buộc, không phải trang trí.** 27 mã cuộn tay quá dài; danh mục còn nhiều tên rất giống nhau — **10/27 mã** đều bắt đầu bằng "Dịch vụ" (`OFS`…`SEC`).
- **Không dùng `MultiSelectChip` cho Lĩnh vực phụ.** `MultiSelectChip` là chip 2 dòng cho **thanh lọc**; nhét vào `FormGroup` thì nhãn hiện 2 lần và trigger cao hơn các field đứng cạnh. `SecondaryDomainPicker` dùng thẳng `DropdownShell`.

Chip lọc ở Thư viện tri thức chỉ hiện **tên** cho gọn nhưng ô tìm vẫn nhận cả mã (`searchText: "${code} ${name}"`), và panel neo phải (`left-auto right-0`) vì chip nằm cuối hàng lọc — neo trái sẽ tràn khỏi màn hình.

Hook `useDomains()` cache `staleTime` 10 phút (danh mục hiếm đổi).

## 9. Thao tác thường gặp (how-to)

### Thêm / sửa / tắt một mã lĩnh vực

1. Sửa `DOMAIN_SPECS` trong [`scripts/seeders/_shared.py`](../../backend/scripts/seeders/_shared.py) (thêm dòng mới, hoặc **bỏ dòng** để tắt mã cũ).
2. Cập nhật `EXPECTED_CODES` trong [`tests/test_domain_catalog.py`](../../backend/tests/test_domain_catalog.py) — có test khoá danh mục, quên là suite đỏ.
3. Chạy seed:

```bash
make seed
```

4. Kiểm: mã bỏ khỏi `DOMAIN_SPECS` phải còn dòng trong `domains` với `is_active = false`, và biến khỏi `GET /api/v1/domains/`.

Đừng `DELETE` bằng tay — xem §2.

### Đổi Lĩnh vực chính của một hồ sơ đã nộp

Chỉ làm được khi hồ sơ **chưa có mã**:

- Ý tưởng: còn ở `SUBMITTED` (cửa sửa duy nhất).
- Nhiệm vụ: `task.code is None`.

PATCH chỉ cần gửi `domain_id`; hệ thống tự nhả mã đó khỏi danh sách phụ nếu nó đang nằm trong đó (§4.1). Hồ sơ đã có mã → phải làm hồ sơ mới, không có đường sửa (kể cả admin).

### Thêm lĩnh vực phụ cho một Nhiệm vụ đã có mã

Được — lĩnh vực phụ không bị khoá. `PATCH /api/v1/tasks/{id}` với `secondary_domain_ids` là **danh sách đầy đủ mong muốn** (thay trọn, không phải thêm-dồn). Gửi `[]` để xoá hết; **bỏ trắng trường** thì không đổi gì.

## 10. Vì sao thiết kế như vậy (design rationale)

**Vì sao không gộp chính + phụ vào một bảng nối kèm cờ `is_primary`?** Vì Lĩnh vực chính có một nghĩa vụ mà phụ không có: sinh tiền tố mã hồ sơ. Nghĩa vụ đó cần "đúng 1, không NULL sau khi tạo" — cột `NOT NULL` + FK làm việc này bằng ràng buộc DB. Bảng nối + cờ sẽ phải mô phỏng bằng partial unique index và một tầng ứng dụng canh cho đủ đúng-một-dòng-primary, đắt hơn mà yếu hơn.

**Vì sao `viewonly=True` thay vì cho ghi qua ORM collection?** Vì đã có `sync_*` ghi bằng `DELETE`/`INSERT` (cần thế để `require_active` gác được và để dedupe giữ thứ tự nhập). Mở thêm đường ghi thứ hai qua collection nghĩa là hai đường có luật khác nhau vào cùng một bảng — nơi này sẽ có một bug im lặng.

**Vì sao lọc khớp cả phụ mà thống kê chỉ đếm chính?** Hai câu hỏi khác nhau. Tra cứu hỏi "có liên quan không" — bỏ sót đắt hơn thừa. Thống kê hỏi "tỷ trọng bao nhiêu" — đếm trùng làm tổng vượt 100% và mọi biểu đồ tròn thành vô nghĩa.

**Đánh đổi đã chấp nhận:** `lazy="selectin"` bắt mọi query đọc hồ sơ gánh thêm 1 round-trip, kể cả màn hình không hiện chip lĩnh vực (ví dụ danh sách rút gọn). Chọn thế vì lỗi ngược lại — `MissingGreenlet` lúc serialize — là lỗi 500 chỉ lộ ở đúng một endpoint bị quên `selectinload`, và `Proposal`/`Task` được load ở quá nhiều nơi để tin vào kỷ luật thủ công.

## 11. Nguồn chân lý

- Model: [`models/domain.py`](../../backend/app/models/domain.py) · [`models/secondary_domain.py`](../../backend/app/models/secondary_domain.py)
- Ghi lĩnh vực phụ: [`services/_secondary_domains.py`](../../backend/app/services/_secondary_domains.py) — **mọi** đường ghi đi qua đây
- Đọc danh mục: [`services/domain_service.py`](../../backend/app/services/domain_service.py) · router [`api/v1/domains.py`](../../backend/app/api/v1/domains.py)
- Danh mục seed: [`scripts/seeders/_shared.py`](../../backend/scripts/seeders/_shared.py) (`DOMAIN_SPECS`) · [`scripts/seeders/reference.py`](../../backend/scripts/seeders/reference.py) (`seed_domains`)
- Nơi tiêu thụ: [`knowledge_library_service.py`](../../backend/app/services/knowledge_library_service.py) (lọc) · [`report_export_service.py`](../../backend/app/services/report_export_service.py) (xuất) · [`skct_code_service.py`](../../backend/app/services/skct_code_service.py) (tiền tố mã) · [`proposal_import_service.py`](../../backend/app/services/proposal_import_service.py) + [`task_import_service.py`](../../backend/app/services/task_import_service.py) (import)
- Test: `test_domain_catalog.py` (khoá 27 mã + tắt mã cũ) · `test_secondary_domains.py` (helper) · `test_proposal_secondary_domains.py` · `test_task_secondary_domains.py` (gồm cửa 2 kế thừa + mã bị tắt)
- FE: [`DomainPicker`](../../frontend/src/features/proposals/components/DomainPicker.tsx) · [`SecondaryDomainPicker`](../../frontend/src/features/proposals/components/SecondaryDomainPicker.tsx) · [`DomainChips`](../../frontend/src/features/proposals/components/DomainChips.tsx) · [`useDomains`](../../frontend/src/features/proposals/hooks/useDomains.ts)
- Liên quan: [excel-history-import.md](excel-history-import.md) (cột import) · [knowledge-library.md](knowledge-library.md) (bộ lọc) · [report-export-xlsx.md](report-export-xlsx.md) (cột xuất)

## 12. Lưu ý deploy

- Baseline `001` bị sửa (thêm 2 bảng nối + index) → **`make reset-db`** cho dev/demo.
- **Phải chạy lại seed** (`make seed`) để danh mục về đúng 27 mã và mã cũ bị tắt.
- **KHÔNG** cần seed lại RBAC — `domains.read` đã có sẵn từ trước, tính năng này không thêm role/action nào.
