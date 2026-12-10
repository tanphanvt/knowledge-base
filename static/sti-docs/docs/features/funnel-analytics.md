# Funnel analytics (Phễu chuyển đổi)

Tài liệu Reference cho **funnel analytics** trên dashboard — khai thác `proposal_status_history` để trả lời
3 câu hỏi của lãnh đạo khi tổng kết phong trào: giai đoạn nào **ngâm** lâu nhất, và **tỉ lệ chuyển đổi**
SUBMITTED→công nhận theo đơn vị và theo quý.

> **Nguồn chân lý:**
> [`backend/app/api/v1/dashboard.py`](../../backend/app/api/v1/dashboard.py) (endpoint `/funnel`),
> [`backend/app/services/dashboard_funnel_service.py`](../../backend/app/services/dashboard_funnel_service.py) (`get_funnel`) + `PROPOSAL_SUCCESS_STATUSES` ở `core/constants.py`,
> [`backend/app/schemas/dashboard.py`](../../backend/app/schemas/dashboard.py) (`FunnelAnalyticsRead`),
> [`frontend/src/features/dashboard/components/FunnelSection.tsx`](../../frontend/src/features/dashboard/components/FunnelSection.tsx),
> [`frontend/src/features/dashboard/api/dashboardApi.ts`](../../frontend/src/features/dashboard/api/dashboardApi.ts) + [`hooks/useDashboard.ts`](../../frontend/src/features/dashboard/hooks/useDashboard.ts).

---

## 1. Tổng quan — không phải funnel "cổ điển"

Đây **không** phải phễu trạng-thái-cố-định với drop-off giữa từng bước. Nó gồm **2 phân tích độc lập**
trên cùng dữ liệu `proposal_status_history`:

1. **`stage_dwell`** — data-driven, "mỗi trạng thái hồ sơ ngâm bao lâu" (phát hiện điểm nghẽn), gộp theo `from_status` của các transition thật.
2. **conversion** — một phễu 2 điểm `SUBMITTED → công nhận`, cắt lát theo **đơn vị** và theo **quý**.

Toàn bộ **loại row annotation** (`from_status == to_status` — khen thưởng cấp Cơ sở ghi ở
[`recognition.py`](../../backend/app/services/proposal_workflow/recognition.py)) để không tính dwell/transition ảo.

---

## 2. Endpoint & schema

`GET /api/v1/dashboard/funnel?year=<YYYY>`

| Thuộc tính | Giá trị |
|---|---|
| Quyền | `require_permission("dashboard", "read")` (như mọi endpoint dashboard) |
| Param `year` | `int \| None`, `ge=2000, le=2100`; mặc định **năm hiện tại (UTC)**; ngoài biên → 422 |
| Response | `ApiResponse[FunnelAnalyticsRead]` qua `ok()` |
| Row-scope | `apply_dashboard_scope(stmt, actor, db, Proposal)` — member thấy của mình, trưởng BP thấy subtree đơn vị, executive/council thấy toàn cục |

```python
class StageDwellItem(BaseModel):
    status: str
    avg_days: float
    exits: int

class ConversionByDeptItem(BaseModel):
    department_id: int | None
    department_name: str
    submitted: int
    recognized: int
    rate: float  # 0–1

class ConversionByQuarterItem(BaseModel):
    quarter: int
    submitted: int
    recognized: int
    rate: float  # 0–1

class FunnelAnalyticsRead(BaseModel):
    year: int
    stage_dwell: list[StageDwellItem]
    conversion_by_department: list[ConversionByDeptItem]
    conversion_by_quarter: list[ConversionByQuarterItem]
```

Cửa sổ năm là nửa mở: `year_start = Jan 1 (UTC)`, `year_end = Jan 1 năm sau (UTC)`; điều kiện `[start, end)`.

---

## 3. Khối 1 — `stage_dwell` (window `LAG`)

Tái dựng thời điểm **vào** mỗi trạng thái bằng `LAG(changed_at)` trên chuỗi transition thật của từng hồ sơ;
dwell của `from_status` = `changed_at − prev_changed_at`.

```python
seq = (
    select(
        ProposalStatusHistory.proposal_id.label("pid"),
        ProposalStatusHistory.from_status.label("stage"),
        ProposalStatusHistory.changed_at.label("exited_at"),
        func.lag(ProposalStatusHistory.changed_at)
        .over(partition_by=ProposalStatusHistory.proposal_id,
              order_by=ProposalStatusHistory.changed_at)
        .label("entered_at"),
    ).where(
        ProposalStatusHistory.from_status.is_distinct_from(ProposalStatusHistory.to_status)
    )
).subquery()

dwell_days = func.extract("epoch", seq.c.exited_at - seq.c.entered_at) / 86400.0
# group theo stage: avg(dwell_days) → avg_days (làm tròn 1 chữ số), count → exits
# lọc: Proposal.deleted_at IS NULL, stage/entered_at IS NOT NULL, exited_at ∈ [year_start, year_end)
# order_by avg(dwell_days) DESC → phần tử đầu = điểm nghẽn
```

Điểm mấu chốt:
- Lọc `from_status IS DISTINCT FROM to_status` chạy **bên trong subquery, TRƯỚC khi đánh window** — annotation không được phép cắt một khoảng dwell thật.
- Row `None→SUBMITTED` sống sót (from=None ≠ to) làm **mốc vào SUBMITTED**, nhưng bị loại khỏi output vì `stage` (from_status) NULL.
- **Chỉ tính các lần đã thoát** trạng thái, với thời điểm thoát nằm trong năm. Hồ sơ **đang ngâm dở không tính** (giới hạn có chủ đích; FE ghi chú "Tính trên các hồ sơ đã rời trạng thái trong năm").

---

## 4. Khối 2+3 — conversion cohort

Một query gộp, fold Python 2 chiều (theo đơn vị + theo quý).

- **Cohort** = hồ sơ có row `None→SUBMITTED` với `changed_at` trong năm, dedupe `MIN(changed_at)` per proposal (resubmit **không** tạo row `None→SUBMITTED` mới → không double-count).
- **`recognized`** = trong cohort, hồ sơ **tính đến nay** từng chạm ≥1 trạng thái thuộc:

```python
_SUCCESS_STATUSES = frozenset({
    "RECOGNIZED_CT_CS", "RECOGNIZED_SK_CS", "RECOGNIZED_SK_TCT", "AWARDED_TCT",
})
```

  Xác định "từng đạt" qua **history** (`to_status ∈ _SUCCESS_STATUSES`), không chỉ `Proposal.status` hiện tại.
- **`conversion_by_department`**: group theo `Proposal.department_id` (đơn vị **nêu** ý tưởng), hồ sơ không department gộp nhóm `"Khác"`; sort giảm dần `submitted`.
- **`conversion_by_quarter`**: group theo quý của `submitted_at`; **luôn đủ Q1–Q4** (seed sẵn `{1:[0,0],…,4:[0,0]}`).
- **`rate`** = `recognized / submitted` làm tròn 4 chữ số; `submitted == 0` → `rate = 0.0` (chặn chia 0).

---

## 5. Frontend — `FunnelSection`

[`FunnelSection.tsx`](../../frontend/src/features/dashboard/components/FunnelSection.tsx) — **không dùng chart lib**,
vẽ bằng `BarRow` + `KpiCell`. Props: không có (tự quản `year` state; row-scope do BE quyết).

- **Chọn năm**: danh sách giảm dần từ năm hiện tại xuống `min(FIRST_YEAR, currentYear − 1)`, `FIRST_YEAR = 2026` → luôn ≥2 năm để so sánh.
- **Khối dwell**: mỗi trạng thái 1 `BarRow` (`ratio = avg_days / maxDwell`); hàng `i===0` highlight ochre + badge **"Điểm nghẽn"**, còn lại navy; nhãn trạng thái tiếng Việt từ `STATUS_META`.
- **Khối quý**: lưới `KpiCell` (`grid-cols-4 max-shell:grid-cols-2` — responsive theo token shell, xem [mobile-responsive.md](mobile-responsive.md)); value = `%`, hint `recognized/submitted`.
- **Khối đơn vị**: `BarRow` theo `rate`, color forest, suffix `recognized/submitted`.
- **Chặn chia 0 (FE)**: `maxDwell`/`maxDeptSubmitted` có sàn `1`.
- **Trạng thái**: loading → `skeleton-pulse`; `isEmpty` (dwell rỗng ∧ dept rỗng) → "Chưa có dữ liệu trong năm {year}." (khối quý vẫn render).

**API/hook**: `dashboardFunnelApi(year)` → `GET /api/v1/dashboard/funnel?year=`;
`useDashboardFunnel(year)` key `['dashboard','funnel',year]`, `staleTime 60s`, `placeholderData: keepPrevious` (đổi năm không nhảy layout).

**Gắn vào**: dashboard block-based ([`index.tsx`](../../frontend/src/app/routes/dashboard/index.tsx) +
`HOME_BY_PERSONA` trong [`role-view.ts`](../../frontend/src/lib/constants/role-view.ts)) — persona nhóm executive
qua tab trong [`analyticsTabsBlock.tsx`](../../frontend/src/app/routes/dashboard/blocks/analyticsTabsBlock.tsx),
persona dept qua block `funnelSection` (trưởng BP tự thấy phạm vi đơn vị nhờ scope BE).
Reviewer/Proposer dashboard **không** gắn.

---

## 6. Kiểm thử

**Backend** [`test_dashboard_funnel.py`](../../backend/tests/test_dashboard_funnel.py) (5 test):
- Annotation `SUBMITTED→SUBMITTED` **không** cắt dwell (khoảng vẫn = 4 ngày, không tách 1+…).
- Annotation tại trạng thái RECOGNIZED không double-count; quý trống vẫn hiện `submitted=0`; `len(conversion_by_quarter)==4`.
- `year` lọc đúng biên (cohort năm trước → `stage_dwell == []`, mọi quý `submitted=0`).
- RBAC: trưởng BP chỉ thấy đơn vị mình ở cả dwell lẫn conversion.
- Contract endpoint: `200`, envelope, đúng 4 khoá; `year=1999` → **422**.

**Frontend** [`FunnelSection.test.tsx`](../../frontend/src/features/dashboard/components/FunnelSection.test.tsx) (2 test):
render 3 khối (badge "Điểm nghẽn", tên đơn vị, "Quý 1", "50%"); đổi năm ở select → refetch năm mới.

---

## 7. Vì sao thiết kế như vậy (design rationale)

- **`LAG` cho dwell.** `LAG(changed_at) OVER (PARTITION BY proposal_id ORDER BY changed_at)` tái dựng thời điểm vào trạng thái từ transition trước; chỉ đo các lần **đã thoát** — cố ý **không** đo tuổi hồ sơ đang ngâm dở.
- **Lọc `from==to` TRƯỚC window.** `proposal_status_history` lưu cả row annotation (`from==to`); gộp vào sẽ bịa dwell/transition ảo. Đặt filter bên trong subquery trước `LAG` để annotation không cắt một khoảng dwell thật (đúng ca test #1 pin).
- **"recognized" đọc từ history, không phải status hiện tại.** Hồ sơ **từng** đạt success vẫn tính, kể cả sau đó chuyển tiếp.
- **Cohort `None→SUBMITTED` dedupe `MIN`.** Resubmit không tạo row `None→SUBMITTED` mới → cohort sạch, không double-count.
- **Rate cohort gần đây thấp là tự nhiên** (chưa đi hết vòng đời) — FE gắn caption "tính đến hiện tại" ngay trong section để tránh hiểu nhầm.
- **1 endpoint gộp** `GET /dashboard/funnel?year=` + section trên Executive/Dept dashboard, **không** tạo trang analytics riêng.
- **Hiệu năng**: index composite `(proposal_id, changed_at)` sẵn có + lọc năm → query window rẻ ở quy mô vài nghìn proposal; chưa cần materialized view.

**Ngoài phạm vi (v1):** không trang analytics riêng; không filter đơn vị/lĩnh vực (chỉ năm); không tính tuổi hồ sơ đang ngâm; không export.
Chi tiết design: spec `2026-07-08-quality-batch-dup-warning-funnel-mobile-design.md` §F2 (đã dọn — xem git history).

---

## Liên quan

- [../workflow-spec.md](../workflow-spec.md) — state machine Ý tưởng (nguồn của `from_status`/`to_status`, tập success).
- [mobile-responsive.md](mobile-responsive.md) — token `shell` mà khối quý dùng để responsive.
- [knowledge-library.md](knowledge-library.md) — F1 cùng batch (khác feature).
