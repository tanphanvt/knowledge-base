# Dashboard theo persona & Action Center

Tài liệu Reference cho **trang chủ `/dashboard` block-based**: khung "persona + khối cắm" config-driven
phủ đủ 10 persona (trước đây TGĐ/PTGĐ và toàn bộ persona luồng Nhiệm vụ rơi nhầm dashboard Tác giả),
**Action Center** "việc cần tôi làm" hợp nhất 4 nguồn, dải **KPI trends** 7 kỳ, và các khối cá nhân hóa.

> **Nguồn chân lý:**
> [`frontend/src/lib/constants/role-view.ts`](../../frontend/src/lib/constants/role-view.ts)
> (`resolveRolePersona` + `NAV_BY_PERSONA` + `HOME_BY_PERSONA`),
> [`frontend/src/app/routes/dashboard/index.tsx`](../../frontend/src/app/routes/dashboard/index.tsx)
> (registry `HERO_DEFS`/`KPI_DEFS`/`BLOCK_DEFS`) + [`blocks/`](../../frontend/src/app/routes/dashboard/blocks/),
> [`backend/app/services/action_center_service.py`](../../backend/app/services/action_center_service.py),
> [`backend/app/api/v1/me.py`](../../backend/app/api/v1/me.py) ·
> [`dashboard.py`](../../backend/app/api/v1/dashboard.py) · [`dashboard_service.py`](../../backend/app/services/dashboard_service.py),
> [`KpiBand.tsx`](../../frontend/src/features/dashboard/components/KpiBand.tsx) + [`Sparkline.tsx`](../../frontend/src/components/ui/Sparkline.tsx).
> Design-time WHY (3 phase P1/P2/P3 + phương án loại): spec `2026-07-18-persona-home-design.md` — đã dọn khỏi repo, xem git history.

---

## 1. Kiến trúc: khung persona + khối cắm (config-driven)

```
role-view.ts   HOME_BY_PERSONA: Record<RolePersona, {hero, kpis, main[], side[]}>   ← config thuần (string key)
dashboard/index.tsx   HERO_DEFS / KPI_DEFS / BLOCK_DEFS: key → component            ← registry
DashboardPage:  resolveRolePersona(user.roles) → config → <Shell hero kpis>{main+side}</Shell>
```

- `side: []` → layout 1 cột. Khối **tự fetch** (row-scope do BE lo). `Record<RolePersona, …>` ép
  TypeScript đủ entry — thêm persona mà quên config là không compile. Thêm persona = thêm config,
  KHÔNG thêm file dashboard (lý do loại phương án vá 4 file cũ: vỡ FE-H1 >500 LOC).
- **Persona chỉ là trình bày** (chrome/nav/bố cục) — action gating vẫn 100% `can(perms, resource,
  action)`; màu persona = CSS var `--persona-color` theo `[data-persona]` (globals.css).

## 2. 10 persona (resolve ưu tiên trên xuống, multi-role lấy nhánh đầu khớp)

`admin > lanh_dao (ghế `EXEC_BOARD/*` + `BOARD_OF_DIRECTORS/CHAIR`) > hd_sk_approver (`COUNCIL_CS/{MEMBER,CHAIR,DEPUTY_CHAIR}`)
> ban_sk (`COUNCIL_CS/SECRETARY`) > reviewer (`COUNCIL_KHCN/*`) > hd_nv (`COUNCIL_TASK/*` +
`AUTHORITY_AIDE/SECRETARY`) > dau_moi (`FOCAL_POINT/*`) > truong_bp (ghế `HEAD`/`DEPUTY` Bộ phận)
> thu_ky_bp_dr (ghế `SECRETARY`/`DEPUTY_SECRETARY` Bộ phận) > proposer (fallback)`

RBAC v6: chuỗi này đọc **ghế** (`user.seats` trong payload `/auth/me`) chứ không đọc mã vai trò —
14/19 mã v5 đã biến mất khỏi payload. **Thứ tự nhánh giữ nguyên của v5**: persona đổi là
sidebar/nav/dashboard của người ta đổi theo, việc đó không nằm trong phạm vi refactor quyền.

| Persona | Trang chủ (`main` \| `side`) |
|---|---|
| `admin` · `ban_sk` · `hd_sk_approver` · `lanh_dao` | EXEC: `actionCenter · analyticsTabs` \| `spotlight · activityFeed · notificationsInline` |
| `truong_bp` · `thu_ky_bp_dr` | DEPT: `actionCenter · deptRanking · valueSection · funnelSection` \| `spotlight · activityFeed · notificationsInline` (thu_ky từng bị bug xem nhầm Executive — đã fix về cùng config) |
| `dau_moi` · `hd_nv` | PROPOSER (home Ý tưởng): `actionCenter · myJourney · myContribution` \| `tipsCard · notificationsInline` — **mặc định vào view Nhiệm vụ** (`defaultView: 'tasks'`, xem [task-dashboard.md](task-dashboard.md)) |
| `reviewer` | `actionCenter` \| `activityFeed · notificationsInline` |
| `proposer` | `actionCenter · myJourney · myContribution` \| `tipsCard · notificationsInline` |

Hero/KPI theo persona (`HERO_DEFS`/`KPI_DEFS`: executive/dept/proposer/reviewer).
Hệ quả chủ đích: user đa ghế có thể đổi trang chủ (vd ghế Trưởng BP + ghế BPĐM → `dau_moi` — persona
đặc thù hơn thắng). Sidebar theo `NAV_BY_PERSONA` (mọi persona đều có `fame`, `library`, `notifications`).

## 3. Action Center — `GET /me/action-items`

```
GET /api/v1/me/action-items   →   ApiResponse[ActionItemsRead]
    require_permission("dashboard", "read")  — mọi item là "của tôi" theo cấu trúc query, không leak
```

**1 endpoint hợp nhất** (không compose ở FE — 1 request, số đếm nhất quán, tái dùng được cho badge/
digest sau này). `ActionCenterService` **compose helper sẵn có, không chép logic điều kiện**, 4 nguồn:

| `kind` | Nguồn | Deadline |
|---|---|---|
| `review` | Hồ sơ chờ tôi duyệt/đánh giá — `proposal_service.build_assigned_to_me_conditions` (đã public-hoá theo boy-scout C-6) | — |
| `task` | Nhiệm vụ chờ tôi — `task_service.list_pending_for_me` (lọc **2 tầng**, xem §4) | `due_date` |
| `owner` | Việc của tôi trên ý tưởng: (a) `IMPLEMENTATION_SUPPLEMENTING` (owner, deadline cron 03:00), (b) `FEASIBILITY_APPROVED` (owner — nộp KH triển khai), (c) phiếu đồng thuận báo cáo `PENDING` chờ tôi (`IMPLEMENTATION_CONSENSUS`, cả vai team-member) | `supplement_deadline` |
| `meeting` | Kỳ họp sắp tới theo **lời mời** (`meeting_service.list_my_upcoming` — không phải theo council-membership) | `scheduled_at` |

- Group **cap 5 item** (`_GROUP_LIMIT`), sort deadline gần nhất; `total` mỗi group đếm chính xác;
  group rỗng bỏ khỏi list; `total` toàn khối = Σ group.
- Item = `{kind, entity_id, title, code, status thô, deadline}` — **BE trả status thô**, FE map nhãn
  hành động + derive href theo `kind` (nhãn/routing là UI concern).
- FE: khối `actionCenter` cắm vào **mọi persona** (thay 2 khối queue cũ);
  badge deadline đỏ khi quá hạn/cận hạn; empty-state "Không có việc chờ ✓".
  Module [`features/action-center/`](../../frontend/src/features/action-center/) + block
  [`actionCenterBlock.tsx`](../../frontend/src/app/routes/dashboard/blocks/actionCenterBlock.tsx).

## 4. Bề mặt Nhiệm vụ trên trang chủ

- Số liệu Nhiệm vụ nay nằm ở **view riêng** `?view=tasks` của `/dashboard` (switch Ý tưởng ⇄ Nhiệm vụ) —
  xem [task-dashboard.md](task-dashboard.md). `GET /dashboard/task-stats` cũ **đã gỡ**, thay bằng
  `GET /dashboard/task-analytics`; `dau_moi`/`hd_nv` mặc định vào thẳng view đó và home Ý tưởng của họ
  chuyển sang proposer-config (3 key registry `taskCentric`/`task`/`taskStageBars` đã gỡ khỏi bảng dưới).
- **`GET /tasks?pending_for_me=true`** — param trên list (mirror idiom `assigned_to_me` proposal),
  lọc **2 tầng**: tầng 1 SQL prefilter role→status ứng viên; tầng 2 Python exactness (phân loại A/B/C
  qua `classify_task`, phiếu của tôi chưa bỏ, đề xuất HĐ chờ duyệt…). ⚠️ Gotcha đã từng gây bug: thêm
  nhánh tầng 2 **phải** thêm nhánh fetch tầng 1 tương ứng, nếu không nhánh mới chết lặng.

## 5. KPI trends (dải KPI Executive)

```
GET /api/v1/dashboard/kpi-trends?period=month|quarter|year   →   ApiResponse[KpiTrendsRead]
    require_permission("dashboard", "read")
```

`KpiTrendsRead`: `period` + 4 series **7 kỳ** cũ→mới (`total_series`, `active_series`, `skct_series`,
`saving_series` — VND int) + `overdue` (hồ sơ active quá ngưỡng SLA, period-independent). FE
[`KpiBand`](../../frontend/src/features/dashboard/components/KpiBand.tsx) render mỗi KPI kèm
[`Sparkline`](../../frontend/src/components/ui/Sparkline.tsx) (SVG thuần, không chart lib) + delta so
kỳ trước; period switcher ([`PeriodToggle`](../../frontend/src/features/dashboard/components/PeriodToggle.tsx),
dùng chung với dải KPI Nhiệm vụ — cùng một `?period=`) đổi query key. Khối analytics của Executive gom Value/Funnel/xếp hạng vào
[`analyticsTabsBlock`](../../frontend/src/app/routes/dashboard/blocks/analyticsTabsBlock.tsx) (tab),
trong khi persona Dept giữ `valueSection`/`funnelSection` là block rời.

## 6. Khối cá nhân hóa (P3)

| Khối | Data | Ghi chú |
|---|---|---|
| `myJourney` | `useProposalList` của tôi (zero BE) | Thay `MyRecentProposals`; mini-card + rail giai đoạn + bước kế tiếp |
| `myContribution` | `GET /dashboard/my-contribution` → `{year, submitted, recognized, total_saving_vnd, reward_vnd}` | `recognized` đếm theo **sự kiện history trong năm** (cùng cách funnel), không theo status hiện tại; `reward_vnd` cùng công thức chi thưởng với dashboard Giá trị (`payout_sum` — khen thưởng CS chỉ khi đã duyệt) |
| `notificationsInline` | `useNotifications` sẵn có (zero BE) | 5 thông báo chưa đọc, click = mark-read + deep-link; cắm side mọi persona |

Đã **loại có chủ đích** khi design: gợi ý sáng kiến bằng máy, year-picker cho contribution, sidebar
badge tổng, trang `/my-work` riêng (chi tiết: spec Phụ lục B).

## 7. Test

BE: [`test_action_center.py`](../../backend/tests/test_action_center.py) (4 nguồn đúng-người-đúng-việc,
đa vai union), [`test_dashboard_kpi_trends.py`](../../backend/tests/test_dashboard_kpi_trends.py),
pending-for-me trong suite task ([task-analytics](../../backend/tests/test_task_analytics.py) phủ số
liệu view Nhiệm vụ). FE: `resolveRolePersona` 10 persona + priority,
smoke render config từng persona, `actionCenterBlock.test.tsx`, `execBlocks.test.tsx` +
`kpiBand.test.ts` (delta kỳ-trên-kỳ), `KpiBand.test.tsx`, `taskBlocks`/`personalBlocks` tests.

_Last updated: 2026-07-20 — distill từ spec 2026-07-18 (P1/P2/P3) + code (commits `30e2e04` · `cbed6d8` · `249c99e`)._
