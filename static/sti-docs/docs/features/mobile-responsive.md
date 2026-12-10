# Giao diện responsive (Mobile)

Tài liệu Reference cho **hệ responsive** của app — dựng trên **một breakpoint hợp nhất "shell" = 900px**.
Dưới 900px: sidebar ẩn, thay bằng **bottom nav persona-aware**; header thu còn 52px; grid gộp 1 cột; bảng
danh sách → card list. Mục tiêu F3: để lãnh đạo **duyệt on-the-go** trên điện thoại thực sự dùng được.

> **Nguồn chân lý:**
> [`frontend/src/styles/globals.css`](../../frontend/src/styles/globals.css) (token `--breakpoint-shell` + media query),
> [`frontend/src/app/AppShell.tsx`](../../frontend/src/app/AppShell.tsx),
> [`frontend/src/app/MobileNav.tsx`](../../frontend/src/app/MobileNav.tsx) + [`MobileMoreSheet.tsx`](../../frontend/src/app/MobileMoreSheet.tsx),
> [`frontend/src/hooks/useMediaQuery.ts`](../../frontend/src/hooks/useMediaQuery.ts),
> [`frontend/src/lib/constants/role-view.ts`](../../frontend/src/lib/constants/role-view.ts) (persona → nav),
> [`DESIGN.md`](../../DESIGN.md) §Responsive.

---

## 1. Breakpoint `shell` = 900px

Token trong khối Tailwind v4 `@theme {}` của [`globals.css`](../../frontend/src/styles/globals.css):

```css
/* Sinh utilities shell: (≥900) và max-shell: (<900). */
--breakpoint-shell: 900px;
```

**Không có `tailwind.config.js`, không `@custom-variant`** (CSS import qua `@import "tailwindcss";`). Tailwind v4
tự sinh variant từ namespace `--breakpoint-*`:

| Utility | Media | Ý nghĩa |
|---|---|---|
| `shell:` | `@media (min-width: 900px)` | desktop (≥900) |
| `max-shell:` | `@media (max-width: 899.98px)` | mobile (<900) |

Dùng ở **~28 site** (login, proposal/task detail, notifications, proposals list, FunnelSection, ConcludeDialog, dashboard…).
Mốc phụ **640px** thu gọn thêm header (ẩn role-chip + tên user).

Khối CSS viết tay tương ứng (cho các class component `.sidebar`/`.mobile-nav`/`.mobile-action-bar` — **không** phải Tailwind utility):

```css
@media (max-width: 900px) {
  :root { --header-height: 52px; --header-h: 52px; }
  .sidebar { display: none; }
  .app-header { height: 52px; }
  .page { padding: 20px 16px 88px; }        /* chừa chỗ bottom nav */
  .mobile-nav { display: flex; }
  .mobile-action-bar {                        /* sticky action bar */
    position: fixed; left: 0; right: 0;
    bottom: calc(56px + env(safe-area-inset-bottom));  /* trên bottom nav */
    z-index: 100; ...
  }
  .page:has(.mobile-action-bar) { padding-bottom: 160px; }  /* bar + nav */
}
```

Chạm cảm ứng: `@media (pointer: coarse)` ép `min-height: 44px` cho nút/nav item (WCAG 2.5.5) — **chỉ** trên coarse pointer, giữ density gọn cho desktop.

---

## 2. App shell

[`AppShell.tsx`](../../frontend/src/app/AppShell.tsx) render **tất cả** (`Sidebar`, `Header`, `main`, `MobileNav`)
không điều kiện — **ẩn/hiện thuần CSS** (không có check breakpoint bằng JS ở đây):

```tsx
<div data-density={density} className="flex min-h-screen bg-paper">
  <Sidebar />
  <div className="app-main"> <ImpersonationBanner /> <Header /> <main>{children}</main> </div>
  <MobileNav />
</div>
```

`.sidebar` `display:none` ở ≤900; `.mobile-nav` `display:flex` ở ≤900.

---

## 3. Bottom nav persona-aware

[`MobileNav.tsx`](../../frontend/src/app/MobileNav.tsx) — 5 slot: **Tổng quan · Ý tưởng · [slot động] · Thông báo · Thêm**.
Props: không có; đọc `user`, `useUnreadCount()`, `useLocation`. `null` khi chưa đăng nhập.

- **Slot động** theo **quyền BE** (không suy từ chuỗi role) qua `can(perms, resource, action)`:
  - `can('proposals','submit_feasibility_layer_1')` (Thư ký HĐ) → **Thẩm định** (`/intake`, ưu tiên).
  - else `can('proposals','create')` (proposer) → nút **"Tạo mới"** (`/proposals/create`).
  - else → không render.
- **Chuông**: badge số chưa đọc (`unread > 99 ? '99+' : unread`) — cùng nguồn `useUnreadCount()` với Header/Sidebar.
- **"Thêm"** (`aria-haspopup="dialog"`) mở `MobileMoreSheet`.

[`MobileMoreSheet.tsx`](../../frontend/src/app/MobileMoreSheet.tsx) — bottom sheet liệt kê **đầy đủ** nav theo persona (để
lãnh đạo với tới Nhiệm vụ/Kỳ họp/Tra cứu/Quản trị). Props `{ onClose }`; `role="dialog" aria-modal="true"`;
scrim + Esc + click nền để đóng; `autoFocus` nút đóng. Data từ `visibleNavItems(user)` — **cùng hàm** với desktop Sidebar.

**Persona nav** [`role-view.ts`](../../frontend/src/lib/constants/role-view.ts): `resolveRolePersona(roles)` chọn 1 trong
7 persona theo ưu tiên → `NAV_BY_PERSONA[persona]`. **Persona chỉ để trình bày** (chrome/nav) — mọi action vẫn gate qua `can(perms, …)`.

---

## 4. Các surface đã responsive (8 gap)

| # | Surface | Kỹ thuật |
|---|---|---|
| 1 | **Trang Thông báo** overlay | [`notifications/index.tsx`](../../frontend/src/app/routes/notifications/index.tsx): container `max-shell:left-0 max-shell:grid-cols-1`; detail pane `max-shell:fixed max-shell:inset-0 max-shell:z-overlay`, ẩn khi `!mobileDetailOpen`; nút "‹ Quay lại" `shell:hidden` |
| 2 | Bottom nav + sheet | §3 |
| 3 | **Sticky action bar** | `TaskActionInlineZone.tsx` + `ProposalActionPanel.tsx`: `.mobile-action-bar` render **chỉ khi** `useMediaQuery('(max-width: 900px)')` (§5) |
| 4 | Modal polish | `ConcludeDialog`: `grid-cols-2 shell:grid-cols-4`, footer `flex-wrap`; footer modal sticky; toolbar `ScoringScreen` `flex-wrap` |
| 5 | **Card list** thay bảng | [`proposals/list.tsx`](../../frontend/src/app/routes/proposals/list.tsx): `.table-wrap max-shell:hidden` + `ProposalCardList` (`shell:hidden`) — cùng data/phân trang |
| 6 | **Tab strip** cuộn ngang | `proposals/detail.tsx` + `tasks/detail.tsx`: `max-shell:flex-nowrap max-shell:overflow-x-auto scrollbar-none` |
| 7 | Token breakpoint | §1 (nền tảng, làm đầu) |
| 8 | **E2E mobile** | Playwright project Pixel 5 (§6) |

---

## 5. Hook `useMediaQuery` + vì sao matchMedia gate

[`useMediaQuery.ts`](../../frontend/src/hooks/useMediaQuery.ts): `useMediaQuery(query)` → `boolean`; môi trường
không có `matchMedia` (SSR/jsdom) → **`false`**.

Sticky action bar dùng hook này **thay vì CSS `max-shell:`**:

```tsx
// Bar ghim đáy CHỈ render trên shell mobile (<900) — desktop/jsdom không có
// matchMedia → false, nên không nhân đôi nút trong panel (giữ test desktop nguyên vẹn).
const isShellMobile = useMediaQuery('(max-width: 900px)');
{isShellMobile && acts.length > 0 && (
  <div className="mobile-action-bar" data-testid="mobile-action-bar"> … </div>
)}
```

**Vì sao không dùng CSS ẩn/hiện:** các nút hành động **đã tồn tại** trong panel bên cạnh (desktop). Nếu render bar
bằng class `max-shell:` thì bar vẫn nằm trong DOM ở mọi kích thước → **nút xuất hiện 2 lần** trong accessibility
tree / test query trên desktop (jsdom không có viewport). Gate bằng `matchMedia` → bar **không render** trên
desktop/jsdom, test desktop thấy đúng 1 bộ nút. Đây là quyết định "render, không chỉ ẩn".

---

## 6. Kiểm thử

**Unit (vitest):**
- [`MobileNav.test.tsx`](../../frontend/src/app/MobileNav.test.tsx): slot động theo quyền (submit_feasibility_layer_1 → "Thẩm định"; create → "Tạo mới"), badge chưa đọc, "Thêm" mở sheet có "Kỳ họp"/"Thư viện tri thức".
- [`notifications/index.mobile.test.tsx`](../../frontend/src/app/routes/notifications/index.mobile.test.tsx): chọn → mở overlay (class mất `max-shell:hidden`); "Quay lại" → đóng.
- [`TaskActionInlineZone.test.tsx`](../../frontend/src/features/tasks/components/TaskActionInlineZone.test.tsx): **monkey-patch `window.matchMedia`** → `matches:true` → `mobile-action-bar` render; desktop (không patch) không thấy bar.

**E2E** [`tests/e2e/playwright.config.ts`](../../tests/e2e/playwright.config.ts): project `mobile` (devices **Pixel 5**, chỉ chạy `mobile-*.spec.ts`).
[`mobile-approval.spec.ts`](../../tests/e2e/mobile-approval.spec.ts) `@critical`: login → bottom nav hiện + sidebar ẩn → "Thêm" mở sheet (link "Kỳ họp") → Thông báo không tràn ngang → list ý tưởng dùng card (table ẩn) → mở detail → sticky action bar hiện. Mọi bước assert `assertNoHorizontalScroll`.

---

## 7. How-to — làm một surface responsive

1. **Đổi layout desktop↔mobile** → dùng `shell:` / `max-shell:` (KHÔNG viết `<style>@media` per-page nữa):
   ```tsx
   <div className="grid grid-cols-4 max-shell:grid-cols-2">…</div>
   <nav className="flex-wrap max-shell:flex-nowrap max-shell:overflow-x-auto scrollbar-none">…</nav>
   ```
2. **Đổi element trong DOM theo viewport (không chỉ ẩn/hiện)** → gate bằng `useMediaQuery('(max-width: 900px)')`. Dùng khi render CSS-hidden sẽ gây trùng nội dung / trùng nút trong a11y tree hoặc test.
3. **Thêm mục vào bottom nav** → sửa `NAV_BY_PERSONA` trong [`role-view.ts`](../../frontend/src/lib/constants/role-view.ts); gate hiển thị vẫn qua `can(perms, …)`, đừng suy từ role.
4. **Đừng** đụng Tailwind `sm:/md:/lg:` đang ổn ngoài luồng duyệt (meetings/admin) — chỉ chuẩn hoá `shell` cho luồng duyệt lãnh đạo.

---

## 8. Vì sao thiết kế như vậy (design rationale)

- **1 breakpoint hợp nhất (900px).** Mọi đổi layout desktop↔mobile đi qua **một** token `shell` thay vì `<style>@media` rải rác 3 hệ lệch nhau. 900px là mốc sidebar 232px + layout 2 cột hết chỗ.
- **Bottom nav thay hamburger.** Giữ 3–4 đích giá trị cao cách 1 chạm (+ slot động theo quyền + badge chưa đọc), đẩy nav đầy đủ vào sheet "Thêm". Đích ngắm: "lãnh đạo duyệt **on-the-go**". Không có component hamburger trong codebase.
- **matchMedia gate cho action bar** — tránh **nút trùng** trong DOM/a11y tree desktop (§5).
- **Token đặt trong `@theme`** (khác status color đặt trong `:root`): Tailwind v4 scan được token tham chiếu tĩnh → sinh utilities `shell:`/`max-shell:`; token dynamic (template literal) phải ở `:root` kẻo bị tree-shake.

**Ngoài phạm vi:** không rewrite mobile-first toàn cục; không đụng breakpoint meetings/admin; không app native/PWA.
Chi tiết design: spec `2026-07-08-quality-batch-dup-warning-funnel-mobile-design.md` §F3 (đã dọn — xem git history).

---

## Liên quan

- [`../../DESIGN.md`](../../DESIGN.md) — §Responsive (token shell, palette, density) — nguồn chân lý design system.
- [funnel-analytics.md](funnel-analytics.md) — `FunnelSection` dùng `max-shell:grid-cols-2`.
- [../rbac.md](../rbac.md) — `can(perms, …)` + persona (role-view).
