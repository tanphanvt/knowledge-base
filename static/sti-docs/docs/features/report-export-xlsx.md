# Xuất báo cáo tổng hợp `.xlsx`

Tài liệu Reference cho nút **"Xuất báo cáo (.xlsx)"** ở dashboard — một cú bấm ra file Excel thay
cho việc ngồi tổng hợp tay. File gồm 2 sheet: tổng quan (giá trị + phễu) và danh sách hồ sơ chi tiết
của năm được chọn.

> **Nguồn chân lý:**
> [`backend/app/services/report_export_service.py`](../../backend/app/services/report_export_service.py),
> [`backend/app/api/v1/dashboard.py`](../../backend/app/api/v1/dashboard.py) (`GET /dashboard/export`),
> [`backend/app/services/dashboard_funnel_service.py`](../../backend/app/services/dashboard_funnel_service.py) (`get_value` · `get_funnel`) + `PROPOSAL_SUCCESS_STATUSES` ở `core/constants.py`,
> [`backend/app/core/read_scope.py`](../../backend/app/core/read_scope.py) (`apply_dashboard_scope`),
> [`frontend/src/features/dashboard/components/ExportReportButton.tsx`](../../frontend/src/features/dashboard/components/ExportReportButton.tsx).

---

## 1. Endpoint

`GET /api/v1/dashboard/export?year=<YYYY>`

| Thuộc tính | Giá trị |
|---|---|
| Quyền | `require_permission("dashboard", "read")` |
| Rate limit | **`10/minute`**/user — endpoint đắt nhất của dashboard |
| `year` | optional, `ge=2000, le=2100`; bỏ trống → năm hiện tại theo giờ VN |
| Response | **binary**, `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` |
| Headers | `Content-Disposition: attachment; filename="bao-cao-sang-kien-{year}.xlsx"` · `Cache-Control: no-store` |

> ⚠️ Đây là **ngoại lệ có chủ đích** với hợp đồng envelope `{success, data, meta}`
> ([ADR-0005](../adr/0005-api-response-envelope.md)): envelope chỉ áp cho JSON. `Cache-Control:
> no-store` vì file mang dữ liệu nội bộ — không để proxy/browser giữ lại.

---

## 2. Phạm vi dữ liệu — row-scope giống hệt dashboard

Service gọi lại **đúng hai hàm** dashboard đang dùng (`DashboardService.get_value` và
`get_funnel`), cộng thêm một query danh sách hồ sơ có `apply_dashboard_scope(...)`. Nghĩa là:

**Người bấm nút thấy gì trên dashboard thì file xuất ra đúng bấy nhiêu.** Thư ký một đơn vị xuất ra
báo cáo phạm vi đơn vị mình; không có đường vòng nào để lấy dữ liệu rộng hơn quyền.

**Ranh giới năm theo lịch VN (UTC+7)**, khớp với `get_value`/`get_funnel`:

```python
start = datetime(year, 1, 1, tzinfo=VN_TZ)
end   = datetime(year + 1, 1, 1, tzinfo=VN_TZ)
```

Hồ sơ tạo rạng sáng 1/1 giờ VN thuộc về năm đó, không rơi ngược về năm trước như khi cắt theo UTC.

---

## 3. Nội dung file

### 3.1 Sheet "Tổng quan"

| Khối | Nội dung |
|---|---|
| Tiêu đề | `BÁO CÁO TỔNG HỢP SÁNG KIẾN NĂM {year}` + dòng "Xuất lúc: dd/mm/yyyy HH:MM UTC" |
| KPI | Số hồ sơ có giá trị ghi nhận · Giá trị ghi nhận (VNĐ) · Chi thưởng (VNĐ) |
| Thời gian ngâm | Mỗi trạng thái: số ngày trung bình + số lượt thoát |
| Tỉ lệ công nhận theo quý | Quý · Đã nộp · Được công nhận · Tỉ lệ (format `0%`) |

Ba dòng chú thích in nghiêng được nhúng thẳng vào sheet (quyết định D15) vì **file rời khỏi hệ
thống** — người mở nó không có tooltip nào để hiểu ngữ nghĩa:

- Khối giá trị + sheet danh sách tính trên hồ sơ **TẠO** trong năm.
- Thời gian ngâm tính trên các **lượt thoát trạng thái trong năm**, gồm cả hồ sơ nộp năm trước.
- Tỉ lệ công nhận là **cohort NỘP trong năm**, tính đến hiện tại — cohort gần đây chưa đi hết vòng đời.

### 3.2 Sheet "Danh sách hồ sơ"

13 cột, freeze dòng tiêu đề (`A2`), 4 cột tiền format `#,##0`:

`STT · Mã · Tiêu đề · Tác giả · Đơn vị · Lĩnh vực · Trạng thái · Ngày nộp · Giá trị (VNĐ) ·
Nguồn giá trị · Khen thưởng CS (VNĐ) · Thù lao CS (VNĐ) · Giải TCT (VNĐ)`

- **Mã**: `skct_code`, chưa có thì fallback `ĐX-{id}`.
- **Giá trị / Nguồn giá trị**: chỉ điền khi hồ sơ **đã công nhận** (`_SUCCESS_STATUSES` =
  `RECOGNIZED_CT_CS` · `RECOGNIZED_SK_CS` · `RECOGNIZED_SK_TCT` · `AWARDED_TCT`)
  **và** có `saving_vnd_year` → giá trị + `"Tự khai"`. Còn lại → `None` + `"—"`.
- **Trạng thái** hiển thị nhãn tiếng Việt (`PROPOSAL_STATUS_VN_LABELS`), không phải mã enum.
- **Ngày nộp** đổi sang giờ VN rồi format `dd/mm/yyyy`.

> **Bản rút gọn (khớp PR-4):** chưa có bảng `proposal_impact_values`, nên giá trị chỉ có đúng một
> bậc **TỰ KHAI**; không phân biệt "đã thẩm định" vs "chờ thẩm định". Cùng giới hạn với
> [value-dashboard.md](value-dashboard.md).

---

## 4. Hai chốt kỹ thuật dễ bỏ sót

### 4.1 Chống XLSX formula injection

Excel coi chuỗi bắt đầu bằng `=`, `+`, `-`, `@` là **công thức sống**. Tiêu đề hồ sơ, tên người,
tên đơn vị, tên lĩnh vực đều do người dùng nhập, nên mọi ô string **dẫn xuất từ dữ liệu** phải đi
qua:

```python
_FORMULA_PREFIXES = ("=", "+", "-", "@")

def _safe_cell(value: str | None) -> str | None:
    if isinstance(value, str) and value.startswith(_FORMULA_PREFIXES):
        return f"'{value}"      # nháy đơn dẫn đầu → Excel đọc là text
    return value
```

Thêm cột string mới lấy từ DB thì **phải bọc `_safe_cell`** (soát eng-review D12).

### 4.2 openpyxl là sync → chạy trong `to_thread`

```python
return await asyncio.to_thread(_render_xlsx, data)
```

Render workbook là CPU-bound thuần; gọi thẳng trong coroutine sẽ block event loop cả tiến trình
([ADR-0007](../adr/0007-async-cpu-bound-threadpool.md)). `_render_xlsx` tách hẳn thành hàm sync
nên test gọi trực tiếp được, không cần event loop.

### 4.3 Entity đã xoá vẫn hiện dòng

Ba `outerjoin` (user / department / domain) đặt điều kiện `deleted_at IS NULL` **trong mệnh đề ON**,
không phải `WHERE` (quyết định D13):

```python
.outerjoin(User, and_(User.id == Proposal.created_by, User.deleted_at.is_(None)))
```

Tác giả đã bị xoá mềm → ô Tác giả hiện `"—"` nhưng **dòng hồ sơ và số tiền vẫn được liệt kê**. Đưa
điều kiện lên `WHERE` sẽ làm mất nguyên dòng, khiến tổng tiền trong file lệch với dashboard.

---

## 5. Frontend

[`ExportReportButton`](../../frontend/src/features/dashboard/components/ExportReportButton.tsx) —
một `<select>` năm + nút, dùng `useMutation`:

```ts
const { data } = await apiClient.get<Blob>(`/api/v1/dashboard/export?year=${year}`,
                                           { responseType: 'blob' });
// onSuccess → createObjectURL → <a download> → click → revokeObjectURL
```

- **Chọn năm** (quyết định D16): kịch bản "tháng 1 xuất tổng kết năm cũ" chính là lúc tính năng cần
  nhất; danh sách năm lấy từ `dashboardYearOptions()`.
- `variant` mặc định `outline` — export là action **phụ** cạnh CTA chính (ví dụ `DeptHeroBlock` có
  "Xem ý tưởng"); `ExecHeroBlock` truyền `primary` vì đây là action duy nhất ở hero.
- Đang xuất → nút và select cùng `disabled`, nhãn đổi thành "Đang xuất…".
- Tên file phía client đặt trùng với `Content-Disposition` của BE.

---

## 6. Kiểm thử

**Backend**: `test_report_export.py` — gọi thẳng `_render_xlsx` (không cần event loop), assert
2 sheet + tiêu đề cột + format tiền + `_safe_cell` với chuỗi bắt đầu bằng `=`, và row-scope.

**Frontend**: `ExportReportButton.test.tsx` — đổi năm, trạng thái pending, tạo/huỷ object URL.

---

## 7. Vì sao thiết kế như vậy (design rationale)

- **Dùng lại `get_value`/`get_funnel` thay vì viết lại query.** Nếu file xuất ra không khớp con số
  trên màn hình, người dùng mất niềm tin vào cả hai. Dùng chung hàm là cách rẻ nhất để đảm bảo
  chúng không bao giờ lệch — kể cả row-scope.
- **Ngoại lệ envelope cho binary.** Bọc `.xlsx` trong JSON envelope buộc phải base64, file phình
  ~33% và trình duyệt mất luôn khả năng tải trực tiếp bằng `Content-Disposition`.
- **Rate limit 10/phút thay vì 30 như mutation khác.** Mỗi lần bấm là ba khối truy vấn tổng hợp
  (`get_value` + `get_funnel` + danh sách hồ sơ cả năm) cộng một lượt render CPU-bound. Đây là
  endpoint đắt nhất của dashboard.
- **Chú thích nhúng trong sheet.** File Excel bị gửi qua email, mở lại sau 6 tháng, dán vào báo cáo
  khác. Ngữ nghĩa "cohort nộp trong năm" phải đi kèm dữ liệu, không thể sống trong tooltip.
- **Escape công thức bằng nháy đơn.** Nhẹ hơn nhiều so với đổi kiểu ô, và giữ nguyên chuỗi gốc cho
  người đọc — chỉ Excel bị buộc hiểu đó là text.
- **Lọc soft-delete trong ON chứ không phải WHERE.** Ưu tiên "tổng tiền đúng" hơn "mọi ô đều có
  tên"; một dấu `—` dễ giải thích hơn một khoản tiền biến mất.

**Ngoài phạm vi:** không xuất PDF; không lập lịch gửi định kỳ; không cho chọn cột/bộ lọc (luôn là
trọn năm trong phạm vi quyền); không có bậc giá trị "đã thẩm định" (chờ `proposal_impact_values`).

---

## Liên quan

- [value-dashboard.md](value-dashboard.md) — nguồn khối giá trị + cùng giới hạn "bản rút gọn".
- [funnel-analytics.md](funnel-analytics.md) — nguồn khối dwell + tỉ lệ công nhận theo quý.
- [persona-dashboard.md](persona-dashboard.md) — nơi nút Xuất báo cáo được đặt trong hero block.
- [excel-history-import.md](excel-history-import.md) — chiều ngược lại (nhập Excel vào hệ thống).
- [../adr/0005-api-response-envelope.md](../adr/0005-api-response-envelope.md) · [../adr/0007-async-cpu-bound-threadpool.md](../adr/0007-async-cpu-bound-threadpool.md).
