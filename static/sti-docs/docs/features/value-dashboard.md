# Value dashboard (Giá trị làm lợi — A2)

Tài liệu Reference cho section **"Giá trị làm lợi"** trên dashboard Executive + Dept — số mang đi họp
lãnh đạo: tổng **giá trị tự khai** của hồ sơ đã công nhận (gộp theo đơn vị) + tổng **chi thưởng đã chi**
(observability tiền), lọc theo năm.

> **Nguồn chân lý:**
> [`backend/app/api/v1/dashboard.py`](../../backend/app/api/v1/dashboard.py) (endpoint `/value`),
> [`backend/app/services/dashboard_funnel_service.py`](../../backend/app/services/dashboard_funnel_service.py) (`get_value`) + `PROPOSAL_SUCCESS_STATUSES` ở `core/constants.py`,
> [`backend/app/schemas/dashboard.py`](../../backend/app/schemas/dashboard.py) (`DashboardValueRead`, `ValueByDeptItem`),
> [`frontend/src/features/dashboard/components/ValueSection.tsx`](../../frontend/src/features/dashboard/components/ValueSection.tsx),
> [`frontend/src/features/dashboard/api/dashboardApi.ts`](../../frontend/src/features/dashboard/api/dashboardApi.ts) + [`hooks/useDashboard.ts`](../../frontend/src/features/dashboard/hooks/useDashboard.ts) + [`lib/years.ts`](../../frontend/src/features/dashboard/lib/years.ts).

---

## 1. Trạng thái: BẢN RÚT GỌN (chưa bật value-capture)

Thiết kế A2 gốc dựng trên **3 bậc COALESCE có nhãn nguồn** (đã thẩm định → chờ thẩm định → tự khai) từ
bảng `proposal_impact_values` (A1 value-capture — Sprint-1 PR-3). **Bảng đó CHƯA implement**, nên bản
hiện tại rút gọn còn **1 bậc: giá trị tự khai** (`proposals.saving_vnd_year`).

**Defer tới khi bật A1 value-capture** (thêm lại là additive):

- Bậc **đã thẩm định** (`verified_value_vnd`) + **chờ thẩm định** (`estimated_value_vnd`).
- **Tỷ lệ Giá trị / Chi thưởng** (tử số = verified — cố ý KHÔNG dùng số tự khai để tránh phồng số trước
  lãnh đạo → "dashboard trung thực").
- Bảng admin **Ước tính vs Thẩm định** (chống sandbag — CEO #8).
- Đường **backfill** PATCH admin (upsert row lịch sử có audit).

---

## 2. Cohort + năm-anchor

- **Cohort giá trị** = hồ sơ visible theo scope VÀ `status ∈ _SUCCESS_STATUSES`
  (`RECOGNIZED_CT_CS` / `RECOGNIZED_SK_CS` / `RECOGNIZED_SK_TCT` / `AWARDED_TCT`).
  Hồ sơ chưa được công nhận **KHÔNG** đếm vào tổng giá trị — kể cả khi đã tự khai `saving_vnd_year` to
  (dashboard trung thực). Giá trị mỗi hồ sơ = `COALESCE(saving_vnd_year, 0)`.
- **Năm-anchor** = năm **NỘP**: `submit_anchor(Proposal)` = `COALESCE(submitted_at, created_at)`
  ([`_report_anchor.py`](../../backend/app/services/_report_anchor.py); từ 2026-08-09, khi có tính năng
  lưu nháp thì "lúc tạo" ≠ "lúc nộp"). `submitted_at IS NULL` = hồ sơ có trước tính năng nháp — cố ý
  không backfill, `COALESCE` lùi về `created_at`. Cùng một neo với Thư viện tri thức, funnel, xuất
  `.xlsx` và dashboard Nhiệm vụ — **đổi một chỗ phải đổi cả 9 chỗ** ([draft-mode.md §8](draft-mode.md)).
  `year=None` (bỏ chọn / "Tất cả các năm") → cộng dồn toàn thời gian.
- **Row-scope** dùng chung `apply_dashboard_scope` (`_scope_by_role`): member thấy own+team, trưởng BP
  thấy subtree đơn vị, council/admin thấy tất cả. Hàm này còn loại **tuyệt đối** hồ sơ `DRAFT` — kể cả
  với chủ nhân và admin: một bản nháp chưa nộp không phải một ý tưởng của tổ chức.

## 3. Chi thưởng (payout) — tổng-chi, KHÔNG thu hẹp theo cohort

`payout_total_vnd` = `Σ (reward_amount_vnd + award_amount_vnd)` (mỗi cột
`COALESCE 0`) trên **MỌI hồ sơ visible trong năm** — **không** giới hạn ở cohort giá trị. Chủ ý để khớp
sổ kế toán "tiền đã chi" (đối chiếu được).

Khen thưởng cấp Cơ sở chỉ cộng khi **đã duyệt** (`reward_status = 'APPROVED'`): khoản còn chờ Thư ký HĐ
SKCT duyệt hay bị trả lại chưa phải tiền đã chi (chủ dự án chốt 2026-10-05, MA-32). Giải cấp TCT một bước
nên luôn cộng. Công thức nằm ở **một** chỗ — `services/_reward_payout.payout_sum(year)`, `year=None` = mọi
năm — dùng chung với `reward_vnd` của thẻ «Đóng góp của tôi».

> **Ví dụ ngoài-cohort:** hồ sơ đang `TCT_EVALUATING` đã nhận khen thưởng CS → **không** vào cohort giá trị
> (chưa phải trạng thái công nhận) nhưng tiền khen thưởng **vẫn** hiện trong `payout_total_vnd`.

## 4. Đơn vị đã xoá → "Khác" (tiền không rớt)

Join `Department` lọc `deleted_at IS NULL` **trong mệnh đề ON của OUTER join** (không phải WHERE): đơn vị
soft-deleted → `name` NULL → gộp nhãn **"Khác"**, nhưng row và tiền **vẫn được đếm**. Lọc ở WHERE sẽ rớt
nguyên row → mất tiền.

## 5. Endpoint & schema

```
GET /api/v1/dashboard/value?year=<int|omitted>   →   ApiResponse[DashboardValueRead]
    require_permission("dashboard", "read")   ·   year bỏ trống = cộng dồn toàn thời gian
```

`DashboardValueRead`: `year: int | None`, `total_value_vnd`, `payout_total_vnd`, `proposal_count`,
`by_department: list[ValueByDeptItem]` (sắp giảm dần theo `total_value_vnd`). `ValueByDeptItem`:
`department_id: int | None`, `department_name` ("Khác" khi đơn vị xoá/null), `total_value_vnd`,
`proposal_count`.

## 6. Frontend

- `ValueSection` mount ở **cột trái** dashboard Executive + Dept, **ngay trên** `FunnelSection` (giá trị
  là số lãnh đạo cần thấy trước điểm nghẽn). Vẽ bằng `KpiCell`/`BarRow` (không chart lib). Có empty-state
  khi `proposal_count === 0` và nhãn rõ "giá trị do đơn vị tự khai — chưa qua thẩm định".
- Year-picker dùng chung helper [`lib/years.ts`](../../frontend/src/features/dashboard/lib/years.ts)
  (`dashboardYearOptions`, `FIRST_YEAR = 2026`) — `FunnelSection` cũng đã refactor sang helper này.
- **KPI DeptDashboard đổi nguồn sang `/dashboard/stats`** (`useDashboardStats`) thay cho
  `useProposalList({ per_page: 100 })`: hết lệch phạm vi với ValueSection/Funnel cùng màn (đều BE-scoped
  subtree+lead-dept+own+team) và hết cap 100 hồ sơ. "Đang xử lý" theo định nghĩa BE (`_ACTIVE_STATUSES`
  = mọi bước có định mức SLA + `FEASIBILITY_APPROVED`, nên chip «quá hạn» không vượt ô).
- **KPI «Ý tưởng của tôi»** (persona Tác giả, Đầu mối, HĐ Nhiệm vụ) cũng đọc server: `/dashboard/stats?mine=true`
  (`useMyDashboardStats`), tập = chủ ∪ đồng tác giả, không nháp — cùng luật `my-contribution`. Không dùng
  bản theo phạm vi đọc vì phạm vi của Đầu mối/HĐ Nhiệm vụ rộng hơn «của tôi».
- KPI **"Tiết kiệm"** trên cả 3 dashboard relabel thành **"Tiết kiệm (tự khai)"** — nhãn trung thực,
  phân biệt với giá trị đã thẩm định (khi có).

## 7. Export báo cáo tổng hợp (.xlsx) — A3

Nút **"Xuất báo cáo (.xlsx)"** (kèm year-select) ở hero dashboard Executive + Dept → tải file Excel
2 sheet, thay N giờ thư ký tổng hợp tay ("1-click, mang giấy đi họp"). Component
[`ExportReportButton`](../../frontend/src/features/dashboard/components/ExportReportButton.tsx) gọi
`dashboardExportApi(year)` (responseType blob) rồi tải qua `URL.createObjectURL`. Year-select (D16) để
tháng-1 vẫn xuất được báo cáo tổng kết năm cũ; ở DeptDashboard nút này **thay** nút stub "Báo cáo bộ phận" cũ.

```
GET /api/v1/dashboard/export?year=<N>
    require_permission("dashboard", "read")  ·  rate-limit 10/phút/user (D9 — endpoint đắt nhất)
    year bỏ trống → năm hiện tại (UTC)
```

- **Binary, KHÔNG bọc envelope `ApiResponse`** (ngoại lệ có chủ đích: envelope chỉ áp cho JSON). Trả
  `Response` với `Content-Type` XLSX, `Content-Disposition: attachment; filename="bao-cao-sang-kien-<N>.xlsx"`
  (filename **ASCII không dấu** — tránh lỗi encoding header), `Cache-Control: no-store` (D12 — dữ liệu nội
  bộ, không cho proxy/browser cache).
- **Service** [`report_export_service.py`](../../backend/app/services/report_export_service.py) GOM dữ liệu
  qua `DashboardService.get_value` + `get_funnel` (CÙNG `apply_dashboard_scope` với dashboard → thư ký đơn
  vị xuất **đúng phạm vi mình thấy**) + 1 query danh sách hồ sơ. openpyxl là code **sync** → render trong
  `asyncio.to_thread` (không block event loop — ADR-0007). openpyxl chuyển từ dev-dep → **main dependency**
  (chạy runtime, container production phải có).
- **Sheet "Tổng quan":** 3 KPI (số hồ sơ có giá trị ghi nhận / giá trị ghi nhận / chi thưởng) + khối "Thời
  gian ngâm TB theo trạng thái" + khối "Tỉ lệ công nhận theo quý". **Footnote ngữ nghĩa từng khối (D15)** vì
  file đứng-một-mình: khối giá trị + sheet danh sách = hồ sơ **tạo** trong năm; dwell = **lượt thoát** trạng
  thái trong năm (gồm hồ sơ nộp năm trước); quý = cohort **nộp** trong năm, tỉ lệ tính-đến-nay.
- **Sheet "Danh sách hồ sơ":** mọi hồ sơ tạo trong năm theo scope (kể cả SUBMITTED — thư ký cần đủ danh
  sách đợt). Cột: STT · Mã (`skct_code`, fallback `ĐX-<id>` khi chưa cấp) · Tiêu đề · Tác giả · Đơn vị ·
  Lĩnh vực · Trạng thái (nhãn VN) · Ngày nộp · Giá trị · Nguồn giá trị · Khen thưởng/Thù lao CS · Giải TCT.
  **Bản rút gọn:** nguồn giá trị chỉ **"Tự khai"** (hồ sơ đã công nhận + có `saving_vnd_year`) hoặc **"—"**;
  bậc đã/chờ thẩm định defer tới khi bật value-capture (A1 — bảng `proposal_impact_values`).
- **Chống XLSX formula-injection (D12):** mọi ô string data-derived đi qua `_safe_cell` — chuỗi bắt đầu
  `=`,`+`,`-`,`@` bị prefix `'` (vô hiệu công thức sống như `=HYPERLINK(...)`).
- **Soft-delete các bảng JOIN kèm (D13):** lọc `deleted_at IS NULL` **trong ON** của outer join
  (User/Department/Domain) — entity xoá → "—", row/tiền vẫn được liệt kê (lọc ở WHERE sẽ rớt cả row).
- **Quy mô thiết kế + trigger nâng cấp (D18):** thiết kế cho ≤ vài nghìn hồ sơ/năm, build trọn trong RAM.
  Khi >5.000 hồ sơ/năm **hoặc** export >5s → chuyển openpyxl write-only + file tạm/background job + cap loud
  (ghi rõ số bị cắt vào file khi cắt).
