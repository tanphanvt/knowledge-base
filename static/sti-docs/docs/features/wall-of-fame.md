# Wall of Fame (trang Vinh danh)

Tài liệu Reference cho trang **`/wall-of-fame` — "Vinh danh"**: sân khấu vinh danh company-wide theo năm
— bục top-3 cá nhân, dải KPI, bảng vàng đơn vị/cá nhân, thư viện sáng kiến được công nhận lọc theo tầng.
Xăng cho đợt phát động phong trào; chỉ đếm **công nhận thật** (không điểm ảo/gamification).

> **Nguồn chân lý:**
> [`backend/app/services/wall_of_fame_service.py`](../../backend/app/services/wall_of_fame_service.py),
> [`backend/app/api/v1/wall_of_fame.py`](../../backend/app/api/v1/wall_of_fame.py),
> [`backend/app/schemas/wall_of_fame.py`](../../backend/app/schemas/wall_of_fame.py),
> [`frontend/src/app/routes/wall-of-fame/index.tsx`](../../frontend/src/app/routes/wall-of-fame/index.tsx),
> [`frontend/src/features/wall-of-fame/`](../../frontend/src/features/wall-of-fame/).
> Design-time WHY (phương án đã loại): spec `2026-07-18-wall-of-fame-design.md` — đã dọn khỏi repo, xem git history.

---

## 1. Endpoint

```
GET /api/v1/wall-of-fame?year=<int|omitted>   →   ApiResponse[WallOfFameRead]
    require_permission("knowledge_library", "read")   ·   year 2000–2100; bỏ trống = tất cả các năm
```

- **Gate mirror Thư viện tri thức** (`knowledge_library.read`, mọi role đều có) — trang toàn-công-ty,
  KHÔNG tạo resource RBAC mới, **KHÔNG lọc read-scope** (list/dashboard lọc theo role sẽ làm Wall
  khuyết dữ liệu với đa số người xem — lý do loại Approach B/C trong spec).
- **Riêng tư:** chỉ metadata vinh danh — KHÔNG trả số tiền khen thưởng cá nhân, chỉ `award_type`
  (mức tiền giải TCT vốn là hằng số công khai).
- Read-only thuần: không migration, không bảng mới, không notification/audit.

## 2. Nguồn sự thật: sự kiện trong `proposal_status_history` (KHÔNG phải status hiện tại)

Query các transition **thật** vào 4 status vinh danh, điều kiện
`from_status != to_status` — loại annotation ghi-thưởng (from==to) và đồng thời loại luôn row
`from IS NULL` (NULL != x không true); join `proposals` sống (`deleted_at IS NULL`).

| `to_status` | Section payload |
|---|---|
| `AWARDED_TCT` | `awarded_tct` (item kèm `award_type`) |
| `RECOGNIZED_SK_TCT` | `recognized_sk_tct` |
| `RECOGNIZED_CT_CS` / `RECOGNIZED_SK_CS` | `recognized_cs` (item kèm `recognition_type` phân biệt CT/SK) |

- **Vì sao event-based:** hồ sơ công nhận CS 2024 rồi lên SK cấp TCT 2026 phải hiện ở **cả hai** mục/năm
  (status hiện tại sẽ nuốt mốc 2024); đồng thời khớp hồ sơ **import lịch sử** (history đúng 2 dòng —
  xem [excel-history-import.md](excel-history-import.md)).
- **Năm** = năm `changed_at` theo **giờ VN** (biên `[01/01 year, 01/01 year+1)` tại `VN_TZ`).
- **Dedupe (proposal, mức):** query sort `changed_at` asc → giữ **sự kiện đầu tiên** của mỗi cặp.
- Mỗi section sort `event_date` desc; v1 **không cap** số item/section (chủ đích — nếu all-time phình
  mới thêm cap + "xem thêm", không cắt ngầm).
- `WallItem`: `id · title · skct_code · owner_name (creator.full_name — placeholder import hiện đúng
  tên thật) · department_name · event_date (date VN) · can_view_detail · recognition_type · award_type`.
- `can_view_detail` = bulk check `viewable_proposal_ids_for_actor` (mirror gate `GET /proposals/{id}`)
  — FE chỉ render link khi true, card tĩnh khi false (không tạo 403).

## 3. Leaderboard (cắt top server-side)

Đếm **DISTINCT hồ sơ** được công nhận trong kỳ (đạt bất kỳ mức nào — tránh lạm phát khi 1 hồ sơ leo
nhiều mức cùng năm). Cá nhân theo `created_by`; đơn vị theo `department_id` (hồ sơ không đơn vị bỏ qua
bảng đơn vị). Đơn vị lấy top 5, cá nhân lấy top 8 (3 người lên bục + 5 người ở bảng nối tiếp);
tie-break `count desc → tên asc` (deterministic).

## 4. Frontend — "Sân khấu vinh danh" (redesign 2026-07)

100% dữ liệu từ 1 call `useWallOfFame` — KPI, bục, thư viện đều **suy client-side** từ
`sections + leaderboard` (redesign KHÔNG đổi backend):

- **Bục top-3 cá nhân** (`PodiumStage`): 3 bệ thứ tự 2–1–3, vòng huy chương vàng (token `ochre`) /
  bạc / đồng, bệ trống hiện placeholder mờ; ẩn cả bục khi chưa có ai.
- **Dải KPI + bảng vàng**: đếm suy từ payload; bảng top-5 đơn vị (thanh một màu, cột «Số sáng
  kiến») + bảng «Cá nhân tiếp theo» nối tiếp bục từ hạng 4, không lặp 3 người đã đứng trên bục.
- **Thư viện sáng kiến lọc theo tầng:** 1 hồ sơ được công nhận nhiều tầng → gộp về **tầng cao nhất**
  theo `TIER_RANK` (`awarded_tct > recognized_sk_tct > recognized_cs`). Chip màu theo tầng/loại
  giải (`LOAI_DAC_BIET`/`LOAI_A`/`LOAI_B`, `CT`/`SK`) bằng theme token.
- **Year selector** dùng chung `dashboardYearOptions` (mặc định năm hiện tại, có "Tất cả các năm");
  empty-state riêng khi năm chưa có công nhận.
- **Đường vào:** sidebar item `fame` (icon `trophy` inline SVG — có ở **cả 10 persona**
  `NAV_BY_PERSONA`) + teaser trên Dashboard (lối vào mobile <900px, không chiếm bottom nav).
- Feature module [`features/wall-of-fame/`](../../frontend/src/features/wall-of-fame/) (api/hooks/types,
  barrel, `wallOfFameKeys`); route 1 file `app/routes/wall-of-fame/index.tsx`.

## 5. Test

BE [`test_wall_of_fame.py`](../../backend/tests/test_wall_of_fame.py): 4 section + field, lọc năm,
annotation from==to không đếm, dedupe, leaderboard distinct + tie-break, `can_view_detail` theo role.
FE `index.test.tsx`: render section/leaderboard, đổi năm, empty-state, link theo `can_view_detail`.

## 6. Follow-up có trigger

Chế độ trình chiếu TV/kiosk (khi có TV sảnh); v2 thêm giải thưởng **Nhiệm vụ KHCN** (`AWARD_*`) khi
dữ liệu giải NV đủ nhiều. Ngoài scope v1: route public không login, filter đơn vị/lĩnh vực, export ảnh.

_Last updated: 2026-07-20 — distill từ spec 2026-07-18 + code sau redesign `edc7032` (bục top-3, lọc tầng, KPI client-side)._
