# Design System — Hệ thống quản lý khoa học công nghệ - đổi mới sáng tạo

> **Version**: 5.0 (2026-05-14) — "Production Ready"  
> **Framework**: HTML + React (inline Babel)  
> **Methodology**: Best-practice internal tools (Linear/Notion-inspired)

> ⚠️ **Token canonical = `frontend/src/styles/globals.css`** (`@theme`). Doc này đã refresh màu + Status + Role cho khớp globals.css ngày 2026-06-20 (trước đó stale). Nếu lệch, tin `globals.css`.

---

## 🎯 Design Philosophy

**Practical over decorative** — Hệ thống quản lý nội bộ cần **dense, scannable, efficient**. Mỗi pixel phục vụ mục đích nghiệp vụ. Không có gradient CTA, decorative blob, hay editorial typography quá nặng.

**Enterprise-grade professionalism** — PTSC là DN nhà nước, UI phải nghiêm túc nhưng không cứng nhắc. Dark sidebar + white content area = modern internal tool pattern.

**Accessibility-first** — WCAG AA contrast, keyboard nav, ARIA labels, screen reader support.

---

## 🎨 Color Palette

### Brand Identity

```css
--navy: #003d7c /* PTSC primary — headers, CTAs, active states */
  --navy-deep: #002249 /* Sidebar background */ --navy-wash: #eef3fa
  /* Hover states, selected items */;
```

### Functional Colors

```css
--forest: #1f7a47 /* Success, approved, positive delta */ --ochre: #ae611c
  /* Highlight, spark moments (SKCT badges) */ --rust: #b8341d
  /* Danger, errors, validation */ --slate: #5b616d /* Neutral muted */;
```

### Semantic Tokens

```css
--ink: #0f1115 /* Primary text */ --ink-soft: #2e323a /* Secondary text */
  --ink-mute: #5b616d /* Tertiary, labels */ --ink-faint: #98a0ae
  /* Disabled, hints */ --paper: #ffffff /* Main bg */ --paper-deep: #f3f4f6
  /* Recessed bg */ --card: #ffffff /* Card surface */ --card-alt: #f7f8fa
  /* Alternate card */ --rule: #e5e7eb /* Borders */ --rule-soft: #eff1f4
  /* Subtle dividers */;
```

---

## 🔷 Brand Mark (STI)

Giọt dầu PTSC bọc một giọt lõi màu lục — nghề dầu khí bên ngoài, mầm sáng kiến bên trong.
Mark **đứng cạnh** logo PTSC (lockup), **không thay thế** và không phái sinh từ wordmark
doanh nghiệp — logo PTSC là tài sản nhận diện của Tổng công ty, chỉ dùng nguyên bản.

| File (`frontend/public/`) | Thân | Lõi | Dùng ở |
| ------------------------- | ---- | --- | ------ |
| `sti-mark.svg`            | `navy` #003d7c | #3fbf6f | nền sáng |
| `sti-mark-dark.svg`       | trắng | `forest` #1f7a47 | sidebar, login, mọi nền tối |
| `sti-mark-mono.svg`       | `currentColor` (khoét `evenodd`) | — | in đen trắng, dập nổi |
| `sti-favicon.ico`         | `navy` | #3fbf6f | favicon, 6 cỡ 16→256 |

**Lõi đổi màu theo nền — đây là chủ ý, không phải lỗi lệch màu.** Không màu lục nào đạt
tương phản trên cả thân navy lẫn thân trắng: #3fbf6f được 4,59:1 trên navy nhưng chỉ
2,36:1 trên trắng; #1f7a47 ngược lại, 5,34:1 trên trắng. Nên mỗi nền một token.

Cỡ dùng thực tế: 27px cạnh logo PTSC cao 24px (sidebar), 38px cạnh logo 34px (login),
32px ở sidebar thu gọn. Giọt là hình cao hẹp nên **cùng chiều cao sẽ trông nhỏ hơn logo** —
luôn cho mark nhỉnh hơn ~3–4px thì hai khối mới cân.

Không đặt mark trong ô nền/viền: thân đã tự tương phản với `navy-deep`.
Lõi lục trùng họ màu với `forest` (trạng thái "đã duyệt") — chấp nhận được vì mark chỉ
xuất hiện ở sidebar / login / favicon, không bao giờ nằm cạnh status badge.

---

## 📐 Typography

### Fonts

```css
--font-sans:
  "Exo 2", system-ui, sans-serif /* UI text */ --font-display: "Exo 2",
  sans-serif /* Headings */ --font-mono: "Roboto Mono",
  monospace /* Code, SKCT */;
```

**Exo 2** (200–900 weights + italic) — kỹ thuật/công nghiệp, phù hợp PTSC.

**Nguồn font:** tự host qua `@fontsource-variable/exo-2` + `@fontsource-variable/roboto-mono`
(MA-84, nạp ở `main.tsx`, preload 3 tệp Exo 2 nét thường ở `vite.config.ts`). Family thật là
`Exo 2 Variable`/`Roboto Mono Variable`, kèm font dự phòng khớp số đo ở `globals.css`. KHÔNG nạp
từ Google Fonts — CSP chỉ còn `font-src 'self'`.

**Roboto Mono** (2026-08-17, thay JetBrains Mono) — số `0` của JetBrains Mono có **chấm bên
trong**, không tắt được bằng `font-feature-settings` (feature `zero` chỉ đổi sang `0` gạch
chéo). Mã SKCT/NV và số tiền VND đều chạy qua `.mono`, nên chấm đó nằm đúng chỗ người dùng
đọc số nhiều nhất.

**Mono chỉ có 3 vai trò:** mã định danh (SKCT/NV, `#id`, mã Ban/Lĩnh vực/quyền, số QĐ, đường
dẫn, phím tắt, IP, số máy), tiền VND, điểm chấm. Ngày giờ, số đếm, phần trăm, dung lượng tệp,
số thứ tự dùng phông giao diện kèm `tabular-nums` (Exo 2 có `tnum`, cột số vẫn thẳng). Tên
người, tên Ban, email, tên tệp, nhãn chip: không bao giờ mono.

### Scale (Practical)

```css
Page title:    28px / 700 / -0.02em    /* Reduced from 44px editorial */
Page lede:     14px / 400 / normal     /* No italic */
Body:          13.5px / 500
Eyebrow:       11px / 600 / 0.06em uppercase
Big number:    32px / 700 / tabular    /* KPI cards */
```

**Contrast hierarchy**: Weight + size, **không dùng italic** (giảm readability).

**Tiêu đề trang (H1)** — một cỡ cho MỌI trang: 28px, dưới `shell` 24px (`.page-title`; tên hồ
sơ ở trang chi tiết/kế hoạch cũng vậy). H1 nằm trong cột hẹp (rail kỳ họp) dùng luôn 24px.
Không chấm câu cuối. Màu nhấn `.accent` phủ trọn danh từ đối tượng của trang: «Danh sách
**ý tưởng**», «Tạo **kỳ họp** mới»; tiêu đề chỉ là một cụm danh từ thì nhấn cả cụm
(«**Thành viên**», «**Sơ đồ tổ chức**»). Tên hồ sơ không nhấn. Hero Tổng quan là câu — nhấn
cụm mang thông tin chính.

**Chữ HOA** chỉ cho nhãn cố định ngắn (eyebrow, tiêu đề cột), tối đa 30 ký tự: đếm ký tự
chứ không đếm chữ vì âm tiết tiếng Việt ngắn. Nhãn dài hơn viết như câu thường, giữ class
`eyebrow` kèm `normal-case tracking-normal`. Chip mang dữ liệu (chức danh, Lĩnh vực, tên
người, trạng thái) viết như câu thường: `.badge-square` không ép hoa. Mã giữ nguyên dạng gốc
và đi `mono`.

---

## 📏 Spacing & Density

### Compact by default (internal tools best-practice)

```css
--density-pad: 12px /* Component padding */ --density-row: 10px
  /* List/table row gap */ --density-gap: 16px /* Section gap */
  --density-card: 20px /* Card internal padding */;
```

Linear/Notion mặc định 8-12px — chúng ta ở mức 12px, vẫn thoải mái nhưng fit nhiều data hơn.

---

## 🧩 Components

### Sidebar (Dark Theme)

- **Background**: `navy-deep` (#002249)
- **Text**: white (rgba(255,255,255,0.7) default, 1.0 active)
- **Active indicator**: left border `forest` (3px)
- **Collapse**: 232px → 64px, toggle button ở footer
- **Logo**: mở rộng = logo PTSC trắng + vạch ngăn + mark STI 27px + wordmark `KHCN/ĐMST`;
  thu gọn = chỉ mark STI 32px (logo PTSC 3.2:1 không nhét vừa bề ngang 40px). Xem [Brand Mark](#-brand-mark-sti).

```css
.sidebar {
  width: 232px;
  background: var(--navy-deep);
  transition: width 250ms;
}
.sidebar[data-collapsed="true"] {
  width: 64px;
}
```

### Tables (Best-practice)

- ✅ **Sticky header** (`position: sticky; top: 0`)
- ✅ **Zebra stripe** (`:nth-child(even)` bg `paper-deep`)
- ✅ **Hover**: `navy-wash`
- ✅ **Bulk select**: checkbox column `.table-select-col`
- Border wrap + rounded corners (8px)

### Forms

- **Inline validation**: error message + alert icon bên dưới field
- **Character counter**: "150/200" ở góc phải
- **Auto-save indicator**: floating toast (spinner + "Đang lưu nháp...")
- **Required fields**: red asterisk `*`

### Filter & Search

- **Status filter**: Dropdown (SelectChip) thay vì horizontal chip strip
- **Picker cơ cấu tổ chức chỉ hiện TÊN** (2026-08-19): danh sách Ban/Đơn vị và breadcrumb ở
  trigger đều bỏ chip mã (`CQTCT`, `BAN_TCKT`…) — tên đơn vị là DUY NHẤT nên mã chỉ là nhiễu.
  Mã vẫn sống để **ô tìm khớp được** (placeholder giữ lời hứa "gõ mã hoặc tên").
- **Search**: Clear button (X icon) khi có query
- **Clear all**: Button "Xóa bộ lọc" khi có filter active
- **Keyboard nav**: Tab, Enter, Space, Escape

### User Menu

- Avatar + name + role chip ở header
- Dropdown: Profile, Settings, Notifications, Logout
- Click outside để đóng
- Logout button màu `rust`

---

## 🎭 Status System

Vòng đời Sáng kiến có **19 trạng thái** (không phải 7). Nguồn chân lý: `backend/app/core/constants.py` (`ProposalStatus`); token màu badge ở `globals.css` (`--status-*-bg` / `--status-*-text`), render qua `StatusBadge` (`data-status`).

Happy path: `DRAFT → SUBMITTED → FEASIBILITY_REVIEWING → FEASIBILITY_APPROVED → IMPLEMENTING → IMPLEMENTATION_CONSENSUS → REPORT_LEAD_REVIEWING → REPORT_SECRETARY_REVIEWING → CS_EVALUATING → RECOGNIZED_CT_CS | RECOGNIZED_SK_CS → TCT_EVALUATING → RECOGNIZED_SK_TCT → AWARDED_TCT`.

Nhánh phụ / kết thúc: `NOT_FEASIBLE`, `IMPLEMENTATION_SUPPLEMENTING`, `REJECTED_AT_IMPLEMENTATION`, `REJECTED_AT_CS`, `REJECTED_AT_TCT`, `STOPPED`.

> **Khen thưởng KHÔNG còn là status** (2026-06-20, ae75085 + design spec §13): là ghi nhận hành chính trên cột `reward_*`; hồ sơ giữ `RECOGNIZED_CT_CS` / `RECOGNIZED_SK_CS`. Status cũ `REWARDED_CS` / `REMUNERATED_CS` đã gỡ khỏi enum + CHECK.
>
> **2026-08-05:** gỡ tiếp nghiệp vụ **Trả thù lao** + **Chuẩn hoá nhân rộng** — status `REPLICATED` và cặp token `--status-replicated-bg/text` không còn.

Badge: pill `border-radius: 999px`, `font-size: 11px`, `font-weight: 700`; mỗi status 1 cặp `--status-*-bg/text` trong `globals.css`.

---

## 👥 Role-Based UI

> **Cập nhật 2026-08-16.** Quyền và cách trình bày là **hai trục tách rời** — đừng suy trục này từ trục kia.

**Trục quyền (backend quyết).** RBAC v7 — quyền hiệu lực = **nền ∪ vai trò HỆ THỐNG ∪ vai trò NHÓM
∪ tư cách theo HỒ SƠ**: vai trò theo chức trách là **vai trò NHÓM** `(GroupType, GroupRoleCode)`,
không gán tay được; bảng `system_roles` chỉ còn `admin`/`member`.
FE gate action **duy nhất** bằng `can(perms, "resource:action")` — **một tham số** — đọc
`user.permissions` (mảng mã phẳng) từ backend; **KHÔNG BAO GIỜ** suy quyền từ vai trò. Danh sách
vai trò nhóm, quyền nền, ma trận, neo, row-scope, SoD: [`docs/rbac.md`](docs/rbac.md) — đừng chép
lại vào đây, bản chép sẽ lỗi thời trước bản gốc.

**Trục trình bày (FE quyết).** `resolveRolePersona(user.roles)` →
[`role-view.ts`](frontend/src/lib/constants/role-view.ts) chọn **1 trong 10 persona** để dựng
*chrome*: nhãn hiển thị, thứ tự sidebar/bottom-nav, bố cục trang chủ. Persona **không mang quyền** —
nó nói "màn hình bày ra sao", không nói "bấm được gì".

| Persona | Nhãn | Trang chủ nghiêng về |
|---|---|---|
| `admin` | Quản trị viên | Toàn hệ thống |
| `lanh_dao` | Lãnh đạo Tổng công ty (Ban TGĐ + Chủ tịch HĐQT) | Ký duyệt Nhiệm vụ, giá trị toàn TCT |
| `dau_moi` | Bộ phận đầu mối | Điều phối Nhiệm vụ KHCN đầu-cuối |
| `hd_nv` | Hội đồng Nhiệm vụ | Thẩm định FM07, nghiệm thu |
| `ban_sk` | Ban Sáng kiến | Tiếp nhận, phân luồng Ý tưởng |
| `hd_sk_approver` | Hội đồng SKCT | Chấm điểm, kết luận cấp Cơ sở |
| `truong_bp` | Lãnh đạo Bộ phận | Hồ sơ trong Ban (gồm cả ghế Phó) |
| `thu_ky_bp_dr` | Thư ký Bộ phận | Đánh giá khả thi lớp Thư ký |
| `reviewer` | Chuyên gia đánh giá | Hàng đợi chấm của tôi |
| `proposer` | Tác giả ý tưởng | Ý tưởng của bản thân (mặc định) |

Người giữ nhiều vai trò vẫn chỉ nhận **một** persona (ưu tiên theo thứ tự khai trong `role-view.ts`)
— đó là quyết định trình bày, không phải giới hạn quyền: sidebar rút gọn nhưng mọi action họ có
quyền vẫn bật. Role mới chưa map persona thì rơi về `proposer`, không vỡ màn.

Khu vực `/admin` có IA riêng (4 tab lọc theo quyền + health hub + panel Quyền hiệu lực):
[`docs/features/admin-ia.md`](docs/features/admin-ia.md).

---

## 🔐 Authentication

**Demo login** — nút "Demo · Chọn nhanh theo vai trò" expand danh sách 7 tài khoản:

```js
{
  id: "admin",
  name: "Nguyễn Văn A",
  email: "admin@ptsc.com.vn",
  role: "admin",
  dept: "BAN_SK",
  avatar: null
}
```

Manual login: `<role>@ptsc.com.vn` / `demo`.

---

## ♿ Accessibility

- ✅ **Keyboard nav**: Tab order, Enter/Space activations, Escape close
- ✅ **ARIA**: `aria-label`, `aria-expanded`, `aria-invalid`, `role="radio"`
- ✅ **Focus rings**: 2px navy outline, 2px offset
- ✅ **Screen reader**: `.sr-only` utility
- ✅ **Color contrast**: WCAG AA minimum (4.5:1 body, 3:1 UI)

---

## 📊 Performance

- **Skeleton loaders**: `SkeletonCard`, `SkeletonTable`, `SkeletonKpi` với pulse animation
- **Chuyển động**: chỉ animate `transform`/`opacity`/`clip-path`; hover và trạng thái chọn chỉ đổi
  màu nền/viền/chữ. Không `transition: all`, không animate width/padding/left (thanh tiến độ nhảy
  thẳng tới giá trị mới). Vòng lặp vô hạn chỉ dành cho lúc đang tải (skeleton, spinner); chấm báo
  trạng thái nháy một lần rồi đứng yên. Ngoại lệ có chủ đích: sidebar thu gọn animate width (spec ở
  mục Sidebar) vì người dùng chủ động bấm.
- **Hiệu ứng vào trang / dữ liệu về** ([ADR-0024](docs/adr/0024-hieu-ung-chuyen-dong-motion.md)):
  dùng preset ở `@/lib/motion` (`fadeUp`, `fadeUpAt`, `stagger`, `Reveal`, `countUpValue`), viết `m.*`
  chứ không viết `motion.*`. Luật: **chỉ thêm, không đổi UI** — trạng thái cuối trùng bản gốc (scale
  dừng ở 1, `clipPath` gỡ bằng `transitionEnd`, thẻ bọc trung tính), không parallax/hover mới, không
  bắt người dùng chờ hiệu ứng mới bấm được. Giảm chuyển động (`prefers-reduced-motion`) thì chỉ còn
  mờ dần, số hiện ngay.
  - **Phân vai:** hiệu ứng MỞ thuần tuý của thành phần dùng chung là CSS keyframes ở khối «Hiệu ứng
    mở» của `globals.css`, móc bằng `data-enter` (`modal`/`sheet`/`fade` trên nền ModalShell,
    `rise` trên panel BottomSheet, `dropdown` trên panel thả xuống) và `.table tbody tr` (dòng
    đã vào xong mang `data-entered`, dời chỗ không chạy lại). Fill `backwards`,
    chỉ chạy ở `screen` + `no-preference`. Phụ thuộc dữ liệu/cuộn, hay đếm số thì dùng Motion.
    Chuyển trang (`usePageEnter` trên `<main>`) chỉ mờ opacity, không transform.
  - **Hiệu ứng ĐÓNG:** chỗ gọi tự gỡ phần tử (`{open && …}` — modal, panel thả xuống) → bóng mờ
    (`useExitGhostRef`, đã gắn sẵn ở `ModalShell` và `useAnchoredPanel`); component tự giữ trạng
    thái đóng (Dialog, toast) → Motion `AnimatePresence`.
  - **Dải tab:** giữ nguyên markup, gắn `useTabSlide(list, active)` (tab cần `role="tab"` +
    `aria-selected`) — vạch tạm trượt rồi tự gỡ; nội dung có sẵn ở máy thì bọc `FadePanel`.
- **No virtualization yet** — cần thêm cho list >100 items
- **No lazy loading images** — future enhancement

---

## 📱 Responsive

Breakpoint **shell** = 900px là mốc hợp nhất (token `--breakpoint-shell` trong `globals.css` → sinh Tailwind utilities `shell:` cho ≥900 và `max-shell:` cho <900). Mọi surface đổi layout desktop↔mobile dùng `shell:`/`max-shell:` thay vì `<style>@media` rải rác.

- **Desktop (≥900px)**: sidebar hiện, layout 2 cột (dashboard).
- **Mobile (<900px)**: sidebar ẩn + bottom nav hiện, header thu gọn còn 52px, các grid gộp về 1 cột, bảng danh sách → card list.
- **Mốc phụ 640px**: thu gọn thêm header (ẩn role-chip/tên user).
- **Mốc `wide` = 1200px** (`--breakpoint-wide` → `wide:`/`max-wide:`; JS `DETAIL_STACK_QUERY`): trang chi tiết Ý tưởng/Nhiệm vụ và trình soạn kế hoạch chỉ chia «nội dung + rail phải» từ 1200px. Dải 900–1199 (tablet, iPad Pro 13 dọc) sidebar 232px vẫn hiện, giữ rail thì cột nội dung chỉ còn ~350px → xếp một cột, trục tiến trình thu một dòng như mobile.
- **Khối nằm TRONG cột nội dung** (dải số + lưới tiêu chí vòng chấm, panel hai cột lồng trong tab) đổi bố cục theo **bề rộng khung** bằng container query (`@container` + `@max-3xl:` …), không theo viewport: bề rộng cột còn tuỳ sidebar và rail.

Bottom nav: Tổng quan, Ý tưởng, [slot động: Tiếp nhận/Tạo mới theo quyền], Thông báo (badge chưa đọc), Thêm (mở sheet điều hướng đầy đủ theo persona).

**Pattern kit & recipes** (P1 2026-07 — dùng đúng các món này, đừng chế mới):

- `<BottomSheet>` (`components/ui/BottomSheet.tsx`) — sheet bám đáy, a11y qua ModalShell. Dùng cho sheet/menu mobile (MobileMoreSheet là mẫu).
- `<ModalShell variant="sheet">` — opt-in per dialog: <900px bám đáy, desktop giữ modal giữa màn. Panel thêm: `max-shell:w-full max-shell:max-w-none max-shell:rounded-t-2xl max-shell:rounded-b-none max-shell:max-h-[85vh] max-shell:overflow-y-auto`.
- `<ResponsiveTable>` (`components/ui/ResponsiveTable.tsx`) — cặp bảng desktop ↔ card list mobile cùng data/pagination (proposals/list là mẫu). Bảng ngoài cặp này luôn nằm trong `.table-wrap` (overflow-x:auto), KHÔNG bao giờ `overflow-hidden`.
- Chọn kiểu bảng dưới 900px:
  - Bảng đọc theo hàng (nhãn–giá trị, người, tệp, lịch sử, sổ khen thưởng, phân kỳ, đội ngũ, thành viên) → lớp `.table-stack` trên `<table>`: mỗi hàng một khối, desktop không đổi. Ô dưới cột có tiêu đề mang `data-label` = tiêu đề cột (bảng nhãn–giá trị thì không: ô «Trường» đã là nhãn); ô có nhãn mà trống tự ẩn. `stack-head` (giãn) + `stack-end` (bám phải) lên dòng đầu khối; `stack-below` đặt nhãn trên giá trị dài (dãy chip, picker); ô ngắn đứng chung dòng bằng `max-shell:flex-initial`, đổi chỗ bằng `max-shell:order-*`; ô không cần trên điện thoại `max-shell:hidden`. Điều khiển nằm trong `<thead>` (ô chọn tất cả) phải `max-shell:hidden`, vì đầu bảng chỉ còn cho trình đọc màn hình.
  - `<ResponsiveTable>` chỉ khi thẻ mobile khác hẳn hàng bảng: danh sách có phân trang và bộ lọc (proposals/list).
  - Ma trận so sánh (điểm × ủy viên × tiêu chí, lớp khả thi) → giữ cuộn ngang, cột tên `.pin-start` dính trái, cột kết quả (Tổng) `.pin-end` dính phải để kết quả thấy mà không cần cuộn. Ma trận quyền × vai trò thì đổi hẳn sang danh sách quyền của MỘT vai trò (`PermissionMobileList`).
- Khối cuộn ngang (bảng/matrix rộng) phải dùng `.table-wrap`, KHÔNG dùng utility `overflow-x-auto` trần: Chrome mobile nở layout viewport theo content bên trong scroller thiếu `position: relative` → pan ra "khoảng trắng" (bug admin/permissions 2026-07). Grid item chứa bảng phải có `min-w-0` (bug admin/councils).
- Tab strip: thêm `max-shell:flex-nowrap max-shell:overflow-x-auto scrollbar-none` + nút tab `whitespace-nowrap`, lớp `.edge-fade` và hook `useTabStrip(active)` (`hooks/useTabStrip.ts`): `listRef` lên `role="tablist"` (mờ mép còn tab khuất, tab đang mở tự cuộn vào giữa bằng `scrollLeft`, không kéo cả trang), `stickRef` lên khối dính chứa dải (đổi tab lúc nội dung đã trôi khuất thì về đầu tab mới). Dải dính: `max-shell:sticky max-shell:top-[var(--header-h)] max-shell:z-20 max-shell:bg-paper` (proposals/detailTabs `ProposalTabStrip` là mẫu).
- Grid con trong page/form: thêm `max-shell:grid-cols-1`. Lưới chỉ số/KPI thì `max-shell:grid-cols-2` (cell có kẻ trái kèm `max-shell:border-l-0`; ô lẻ cuối `max-shell:odd:last:col-span-2`).
- Hàng lọc → `<FilterRow>` (`components/ui/FilterRow.tsx`): ô lọc là children, gập sau «Bộ lọc (n)» dưới 900px; `search` luôn hiện. `searchFirst` đặt ô tìm trước bằng thứ tự DOM (không `order`) để Tab đi đúng thứ tự mắt thấy; `className`/`searchClassName` giữ lề, bề rộng desktop của trang.
- Hành động phụ ở đầu trang/hero dưới 900px → `<MoreActions>` (`components/ui/MoreActions.tsx`): nút «⋯» `shell:hidden` mở `BottomSheet`; bản nút bày thẳng bọc `contents max-shell:hidden`. Hành động nguy hiểm đứng cuối, sau một vạch. Gọi `close()` trước khi mở hộp xác nhận.
- Danh sách dài trên trang tổng quan (hoạt động, lưới thẻ) → `useMobileCap(total, limit)` (`hooks/useMobileCap.tsx`): dưới 900px chỉ bày `limit` mục + «Xem thêm (n)», cắt bằng CSS nên desktop không đổi.
- Master–detail (cây + panel) dưới 900px: chạm mục mở panel thành màn toàn màn (`ModalShell` nền `bg-paper`) có nút «Quay lại …» ở đầu, deep-link vẫn mở thẳng (admin/groups là mẫu). «Quay lại» lùi lịch sử chứ không đẩy thêm mục; trong lúc tải node mới thì hiện khung chờ, không mượn dữ liệu node trước.
- Dưới 900px: số mục trang trí (`display` «01…») 20px; khung rỗng ≤ 80px (bỏ biểu tượng, bớt đệm); thẻ nằm trong sheet/thẻ khác thì bỏ viền ngoài.
- Dialog width: `w-[min(NNNpx,100%)]` hoặc `w-full max-w-[NNNpx]` — không width cứng.
- Thanh dính đáy dưới 900px neo `bottom: calc(var(--mobile-nav-h) + env(safe-area-inset-bottom))`, không viết số cứng. Nav thật cao 66px chứ không phải 56px; neo 56px là bị che mất gần 10px.
- Ô nhập dưới 900px luôn 16px (luật ngoài `@layer` trong `globals.css`): nhỏ hơn thì iOS phóng to trang khi chạm vào. Vì luật nằm ngoài layer nên `text-sm`/`text-xs` trên ô nhập không còn tác dụng ở mobile; đó là cố ý.
- Form/trang dài hơn 2 màn có nút lưu/nộp → `<MobileActionBar hideWhenVisible={ref}>` (`components/ui/MobileActionBar.tsx`): dưới 900px ghim nút trên bottom nav, ẩn khi nút gốc lộ ≥ ½. `ref` trỏ đúng nút hoặc nhóm nút chính; khối gốc còn lời dẫn hay nút phụ thì thêm `watch=":scope > .action-primary"` (kèm `key` theo tập nút nếu tập đổi theo bước). Thanh chỉ mang nút CHÍNH (≤ 2), cùng tông màu nút gốc; nút từ chối/phụ ở lại chỗ cũ. Nút trên thanh bị khoá thì truyền lý do qua `note`.
- Mục lục form dài dưới 900px là một dải «Mục i/n · tên ▾» dính dưới header (z-20, dưới menu của header) mở `<BottomSheet>`, không phải cột mục lục.
- Vùng chạm: control tự dựng ngoài luật `@media (pointer: coarse)` của `globals.css` (`.btn`, `.icon-btn`, `.input`…) thêm `pointer-coarse:min-h-11` (hoặc `pointer-coarse:h-11` khi có `h-*`), desktop không đổi. Checkbox/radio: nhãn bọc ô mới là vùng chạm, cao 44px. Spec «control chính trên 14 màn» chặn tái phát, ngoại lệ phải ghi lý do.

---

## 🎨 Theme Variants (Tweaks)

3 chủ đề color (toggle qua Tweaks panel):

1. **Default** — Navy + White
2. **Cobalt** — Blue cool (#2563eb primary)
3. **Twilight** — Dark mode (#1e293b bg)

Tweaks khác:

- Density: Compact / Comfortable / Spacious
- Font size: 12–16px
- Sidebar: Collapsed / Expanded (persisted)

---

## 🗂️ File Structure

```
PTSC Sáng kiến Redesign.html     # Entry point
tokens.css                        # Design tokens + base styles
data.js                           # Mock data + constants
components.jsx                    # Shared UI (Button, Badge, Avatar, Icons)
shell.jsx                         # AppShell, Sidebar, Header, MobileNav
screens-dash.jsx                  # Dashboard variants (7 roles)
screens-list.jsx                  # Proposals list + table
screens-detail.jsx                # Proposal detail + review panel
screens-aux.jsx                   # New proposal, Notifications, Implementation, Admin
skeleton.jsx                      # Loading states
tweaks-panel.jsx                  # In-page design controls
app.jsx                           # Main app router + state
ptsc-logo-white.png               # Brand asset (white text for dark sidebar)
```

---

## 🚀 Next Steps

**Production-ready enhancements:**

1. Virtualized table (react-window) cho list >100
2. Real-time notifications (WebSocket)
3. Comment threads inline (như Linear)
4. Saved views (filter presets)
5. Bulk actions (multi-select + batch approve/reject)
6. Advanced search (fuzzy, filters, recent)
7. Mobile-optimized responsive (bottom sheet modals)
8. Dark mode toàn ứng dụng
9. i18n (vi/en)
10. Export Excel/PDF reports

**Technical debt:**

- Replace inline Babel với build step (Vite/esbuild)
- Add TypeScript
- Split data.js → API integration
- Add tests (Vitest + Testing Library)
- Performance monitoring (Core Web Vitals)

---

## 📚 References

**Design inspiration:**

- [Linear](https://linear.app) — clean internal tool, keyboard-first
- [Notion](https://notion.so) — sidebar nav, database views
- [Jira](https://jira.atlassian.com) — issue tracking patterns
- [Height](https://height.app) — modern PM tool

**Best-practice guides:**

- Material Design 3 (data density, tables)
- Apple HIG (accessibility, keyboard nav)
- Gov.uk Design System (form validation, plain language)

---

**Designed by**: Claude (Anthropic)  
**For**: PTSC Tổng công ty  
**Date**: May 14, 2026  
**Status**: ✅ Production-ready prototype
