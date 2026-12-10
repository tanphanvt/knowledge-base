# Dashboard Nhiệm vụ KHCN (view `?view=tasks`)

Tài liệu Reference cho **view Nhiệm vụ của `/dashboard`**: trước đây trang chủ chỉ có số liệu luồng
**Ý tưởng**, luồng **Nhiệm vụ KHCN** chỉ được 2 khối nhỏ (hero + pipeline) trên home của 2 persona.
Nay `/dashboard` có **nút switch Ý tưởng ⇄ Nhiệm vụ**; view Nhiệm vụ là dashboard đầy đủ: KPI, giai
đoạn, phòng chủ trì, cơ cấu (A/B/C · nhóm ngành · nguồn), tài chính, giải thưởng, xu hướng 12 tháng,
hoạt động gần đây.

> **Nguồn chân lý:**
> [`backend/app/api/v1/dashboard.py`](../../backend/app/api/v1/dashboard.py) (`/task-analytics`, `/task-activity`),
> [`backend/app/services/task_dashboard_service.py`](../../backend/app/services/task_dashboard_service.py) (`get_analytics`, `get_kpi_trends`, `get_activity`, `ASSIGNED_BUDGET_STATUSES`),
> [`backend/app/schemas/dashboard.py`](../../backend/app/schemas/dashboard.py) (`TaskAnalyticsRead`, `TaskActivityRead`),
> [`frontend/src/app/routes/dashboard/taskDashboard.tsx`](../../frontend/src/app/routes/dashboard/taskDashboard.tsx) + [`blocks/taskAnalyticsBlocks.tsx`](../../frontend/src/app/routes/dashboard/blocks/taskAnalyticsBlocks.tsx) + [`blocks/taskBlocks.tsx`](../../frontend/src/app/routes/dashboard/blocks/taskBlocks.tsx),
> [`frontend/src/features/dashboard/hooks/useDashboardView.ts`](../../frontend/src/features/dashboard/hooks/useDashboardView.ts),
> [`frontend/src/lib/constants/role-view.ts`](../../frontend/src/lib/constants/role-view.ts) (`HomePersonaConfig.defaultView`).
> Khung persona của view Ý tưởng: [persona-dashboard.md](persona-dashboard.md).

---

## 1. Switch Ý tưởng ⇄ Nhiệm vụ

- State ở **URL** (`?view=tasks`) qua `useDashboardView` — share link được, back/forward đúng.
  `ideas` = **không param** (URL sạch); `setView` dùng `{ replace: true }` và giữ nguyên các param
  khác (vd `period`).
- Toggle chỉ render khi `can(perms, 'tasks', 'read')`; user thiếu quyền **luôn** về `ideas` kể cả khi
  URL ép `?view=tasks` (gate bằng **quyền**, không suy từ role).
- **Default theo persona:** `HOME_BY_PERSONA[persona].defaultView === 'tasks'` → vào thẳng view
  Nhiệm vụ. Hiện bật cho `dau_moi` (BPĐM) và `hd_nv` (HĐ Nhiệm vụ) — họ sống bằng luồng NV.
- Home **Ý tưởng** của 2 persona đó chuyển sang **proposer-config** (hero/KPI proposer + myJourney +
  myContribution): proposal-scope của họ là `own`, nên dashboard tác giả là đúng thứ họ thấy được.
  3 key registry cũ (`taskCentric`, `task`, `taskStageBars`) đã bị **gỡ hẳn** khỏi
  `HERO_DEFS`/`KPI_DEFS`/`BLOCK_DEFS` — view Nhiệm vụ không đi qua registry persona.

## 2. Vì sao MỘT layout thống nhất (không persona-hoá)

Số liệu **tự co theo row-scope** của BE (`task_service.scope_rows` → `read_clause` ở
`core/read_scope.py`, đi từ ghế) — cùng một layout, người ít quyền thấy ít số. Persona-
hoá thêm ở FE sẽ nhân đôi ma trận (persona × view) mà không thêm thông tin nào.

## 3. Endpoint

```
GET /api/v1/dashboard/task-analytics?year=<int|omitted>     →  ApiResponse[TaskAnalyticsRead]
GET /api/v1/dashboard/task-kpi-trends?period=month|quarter|year → ApiResponse[TaskKpiTrendsRead]
GET /api/v1/dashboard/task-activity?limit=1..50             →  ApiResponse[TaskActivityRead]   (mặc định 10)
    cả ba: require_permission("tasks:read")   ·   row-scope task_service.scope_rows
```

- **1 endpoint gộp** cho analytics (khác luồng Ý tưởng vốn có ~15 endpoint rời): bảng `tasks` nhỏ và
  single-scope CQTCT, ~8 query aggregate nhẹ; gộp để mọi con số là **một snapshot cùng thời điểm** và
  tránh 6 file boilerplate. Activity tách riêng vì là list và có `staleTime` khác (30s vs 60s);
  kpi-trends tách riêng vì **đổi theo `?period=`** — gộp vào analytics sẽ bắt refetch cả 8 query mỗi
  lần đổi kỳ.
- Gate **`tasks.read`**, KHÔNG `dashboard.read` — tránh lộ số Nhiệm vụ cho role chỉ có quyền dashboard.

### `TaskAnalyticsRead`

| Field | Nội dung |
|---|---|
| `kpis` | `{total, active, overdue, contracted, budget_assigned_vnd}` — **luôn toàn thời gian** (ảnh chụp hiện tại). `active` = status ∉ `{NOT_APPROVED, AWARD_COMPLETED}`; `overdue` = `due_date < hôm nay (giờ VN)` ∧ active; `contracted` = đã ký HĐ (`contract_signed_at` NOT NULL) |
| `by_status` | đếm theo status thô — FE gom 6 giai đoạn qua `TASK_FLOW` (`groupByStage`) |
| `by_lead_department` | theo phòng **CHỦ TRÌ** (`lead_department_id`), sort giảm dần |
| `by_category` | phân loại A/B/C, `null` = chưa phân loại |
| `by_work_category` | nhóm ngành; `label` do **BE resolve** từ `WORK_CATEGORIES` (FE không giữ map) |
| `finance` | `{budget_assigned_vnd, settled_vnd, award_paid_vnd}` (VND int) |
| `awards` | đếm theo `award_type` (`LOAI_B`/`LOAI_A`/`LOAI_DAC_BIET`) |
| `months` | 12 tháng gần nhất: `created` (tạo mới) + `contracted` (ký HĐ giao NV) |

**Phạm vi của `?year=`** (cohort = **năm TẠO** theo lịch VN, mirror `DashboardService.get_value`;
bỏ trống = toàn thời gian): chỉ lọc `by_lead_department` · `by_category` · `by_work_category` ·
`source` · `finance` · `awards`. **KHÔNG** lọc `kpis`/`by_status`/`months` — dải KPI là ảnh chụp
hiện tại và xu hướng là cửa sổ 12 tháng cuộn; lọc chúng theo năm sẽ nói dối "đang có bao nhiêu NV".
Vì vậy tiền xuất hiện ở **2 chỗ khác nghĩa**: `kpis.budget_assigned_vnd` (toàn thời gian → ô KPI)
và `finance.budget_assigned_vnd` (cohort theo năm → tab Tài chính).

### `TaskKpiTrendsRead` — dải KPI theo kỳ

4 chuỗi **7 kỳ** cũ→mới (index 6 = kỳ hiện tại), chọn kỳ bằng toggle Tháng/Quý/Năm:
`total_series` (NV tạo mới/kỳ) · `implementing_series` (lượt **vào** `IMPLEMENTING`/kỳ, đọc từ
history) · `contracted_series` (NV ký HĐ/kỳ) · `budget_series` (Σ kinh phí VND của NV ký HĐ trong kỳ).

- Dùng **chung helper** `period_starts`/`to_series` với `DashboardService.get_kpi_trends` (2 luồng chia
  kỳ y hệt). Hai helper này đã đổi từ private `_period_starts`/`_to_series` sang public vì có consumer
  thứ hai.
- **KHÔNG trả `overdue`** (khác bản Ý tưởng): FE lấy từ `task-analytics.kpis.overdue` vốn đã fetch cùng
  màn — khỏi đếm 2 lần.
- ⚠️ **Bucket giờ VN** (`date_trunc(period, timezone('Asia/Ho_Chi_Minh', col))`), khác `months` của
  analytics vốn bucket **UTC**. Không phải nhầm lẫn: mỗi cái mirror đúng bản Ý tưởng tương ứng
  (`get_kpi_trends` VN vs `get_by_month` UTC).

## 4. Semantics đã chốt (đọc trước khi sửa số)

- **`budget_assigned_vnd` chỉ tính NV từ `CONTRACT_SIGNING` trở đi, loại `NOT_APPROVED`.** Trước bước
  ký HĐ, `budget_vnd` mới là *dự kiến xin duyệt* — cộng vào sẽ thổi phồng "tiền đã giao". Tập status
  derive từ `TASK_STATUSES` (hằng `ASSIGNED_BUDGET_STATUSES` trong `task_dashboard_service.py`) nên thêm status
  mới sau `CONTRACT_SIGNING` là tự vào, không lệch.
- **Activity chỉ lấy transition thật** (`from_status IS DISTINCT FROM to_status`): self-loop
  (lưu nháp, annotation giữ nguyên status) nhiều vô kể, để lọt sẽ nhấn chìm feed. `actor_name` NULL →
  hiển thị "Hệ thống".
- **`by_category` chỉ đếm phiếu `is_current`** — `task_classifications` là versioned append-only, đếm
  cả bản cũ sẽ nhân đôi task đã phân loại lại.
- **Phòng chủ trì:** LEFT JOIN, `lead_department_id` NULL → **"Chưa giao BPCT"**; phòng đã soft-delete
  → gộp **"Khác"** (lọc `deleted_at` trong ON, không phải WHERE — lọc ở WHERE sẽ rớt cả row).
- **`months` bucket theo UTC** (`extract(year/month)`, cutoff `now - 12 tháng`) — mirror đúng
  `DashboardService.get_by_month` của luồng Ý tưởng để 2 view không lệch nhau 1 tháng ở ranh giới.
- Mọi query `.where(Task.deleted_at.is_(None))`.

## 5. Frontend

```
DashboardPage (index.tsx)
├── DashboardViewSwitch          ← Segmented, gate can(tasks, read)
└── view === 'tasks' ? TaskDashboard : <registry persona Ý tưởng>
```

`TaskDashboard` (cột 2fr/1fr, `max-shell:` 1 cột):

| Khối | Data |
|---|---|
| `TaskHeroBlock` (+ `PeriodToggle` + **year picker**) | `useTaskList({pending_for_me})` cho tiêu đề; toggle ghi `?period=`; year picker (state ở `TaskDashboard`, mặc định năm nay, có "Tất cả các năm") đặt cạnh toggle kỳ — mirror cụm filter đầu trang của hero Ý tưởng |
| `KpiBand` 4 ô (sparkline + delta) | **giá trị = stock** từ `useTaskAnalytics`; **sparkline/delta = flow theo kỳ** từ `useTaskKpiTrends(period)` |
| `ActionCenterBlock` | dùng lại nguyên khối của view Ý tưởng (`/me/action-items` đã gồm `kind=task`) |
| `TaskStageBarsBlock({byStatus})` | **nhận props** từ TaskDashboard (trước đây tự fetch `/task-stats`) |
| `TaskAnalyticsTabsBlock` | 4 tab: Phòng ban · Cơ cấu · Tài chính · Xu hướng (mirror `analyticsTabsBlock` của Ý tưởng); nhận `year` (read-only) từ `TaskDashboard`. Picker ở hero không đổi theo tab → eyebrow gánh việc báo phạm vi: `· <năm>` / `· toàn thời gian`, riêng tab Xu hướng ghi `· 12 tháng gần nhất` vì cửa sổ 12 tháng cuộn không chịu ảnh hưởng của năm |
| `TaskActivityFeedBlock` | `useTaskActivity` (10 item) |
| `NotificationsInlineBlock` | dùng lại khối sẵn có |

Tab **Xu hướng** vẽ bằng `TrendChart` sẵn có — component giữ tên field `proposals`/`skct`, ở đây chỉ
là *series thứ nhất / thứ hai* (Tạo mới / Ký HĐ giao NV), legend đã ghi đúng nhãn.

**4 ô của dải KPI** (mirror 1:1 dải Executive Ý tưởng): Tổng nhiệm vụ (delta %) · Đang xử lý
(mọi Nhiệm vụ chưa terminal — `kpis.active`; KHÔNG gọi «Đang triển khai» vì nằm ngay trên dòng
giai đoạn «Triển khai» mang số khác; badge `N quá hạn`) · Đã ký HĐ giao NV (ochre, delta ±) ·
Kinh phí đã giao (delta ± VND). Ô "Chờ tôi xử lý" của bản `KpiGrid` cũ **bỏ đi có chủ ý** — cùng
con số đã nằm ở tiêu đề hero và ActionCenter.

`PeriodToggle` + `pctDelta`/`absDelta`/`PERIOD_HINT` đã **tách khỏi `execBlocks.tsx`** sang
[`features/dashboard/components/PeriodToggle.tsx`](../../frontend/src/features/dashboard/components/PeriodToggle.tsx)
và [`lib/kpiBand.ts`](../../frontend/src/features/dashboard/lib/kpiBand.ts) khi có consumer thứ hai —
2 view dùng chung một `?period=`, đổi kỳ ở view này giữ nguyên khi chuyển view kia.

## 6. Đã gỡ

- **`GET /dashboard/task-stats`** (+ schema `TaskDashboardStatsRead`, service `get_dashboard_stats`,
  fetcher `dashboardTaskStatsApi`, hook `useTaskDashboardStats`, block `TaskKpisBlock`, file test
  `test_dashboard_task_stats.py`) — bị `/task-analytics` thay thế trọn (semantics KPI/`by_status` giữ
  nguyên, đã migrate sang `test_task_analytics.py`).

## 7. Test

BE: [`test_task_analytics.py`](../../backend/tests/test_task_analytics.py) — scope 3 tầng, soft-delete,
overdue ranh giới giờ VN, bucket phòng chủ trì (chưa giao/đã xoá), `is_current`, nhóm ngành + nguồn,
tài chính + giải thưởng, 12 tháng, activity (self-loop/scope/limit), envelope + 401 + 404 endpoint cũ.
FE: `useDashboardView.test.tsx` (default persona · URL thắng · thiếu quyền · giữ param khác),
`taskDashboard.test.tsx` (smoke KPI/stage/tabs/feed), `index.view-switch.test.tsx` (4 nhánh switch).

_Last updated: 2026-07-29._
