# ADR-0024: Hiệu ứng chuyển động bằng Motion — chỉ thêm, không đổi UI

- **Status:** Accepted
- **Date:** 2026-11-29 · **Đồng bộ code:** có (nhánh `feat/fe-motion-animation`)
- **Deciders:** Chủ dự án
- **Liên quan:** [DESIGN.md › Performance › Chuyển động](../../DESIGN.md) ·
  `frontend/src/lib/motion/`

## Context

Chủ dự án muốn ứng dụng có cảm giác chỉn chu như một trang landing page: màn đăng nhập, dashboard
và hộp thoại phải có chuyển động khi vào trang, khi dữ liệu về, khi mở/đóng.

Bản demo đầu tiên cho thấy rủi ro thật:

- Nó tự thêm parallax theo chuột. Vì vậy ảnh nền phải dừng ở zoom 1.05 để che mép.
- Nó tách tiêu đề thành từng từ `inline-block`. Chrome dời từ đứng sau chữ nghiêng khoảng 1px.

Hai lỗi này để lại một kết luận và một luật:

- **Kết luận:** «chỉ là hiệu ứng» vẫn đổi được UI.
- **Luật:** UI/UX giữ nguyên, chỉ được thêm chuyển động.

## Decision

### 1. Thư viện: Motion (`motion/react`) v14

- **Dùng `LazyMotion strict`:** chỉ viết `m.*`; viết `motion.*` thì báo lỗi.
- **Tính năng animate tải lười:** `domAnimation` (khoảng 19 KB) nằm ở chunk riêng.
- **Dialog dùng Motion cho cả hiệu ứng đóng:** AnimatePresence, phương án A.
  - Dialog gắn ở gốc app, nên lõi Motion vào entry: khoảng 245 → 262 KB gzip.
  - Chấp nhận vì app chạy mạng nội bộ.
- **Preset dùng chung ở `@/lib/motion`:** `fadeUp`, `fadeUpAt` (so le theo chỉ số cho ô mount muộn
  khi dữ liệu về), `stagger`, `Reveal` (hiện khi cuộn tới, một lần, `amount: 'some'`; khi in
  thì ép hiện đủ) và `countUpValue` (bọc `CountUp`, chỉ đếm số nguyên hoặc `%`).

### 2. Luật «chỉ thêm, không đổi UI»

- **Trạng thái cuối trùng bản gốc:**
  - Scale dừng ở 1.
  - `clipPath` gỡ bằng `transitionEnd`.
  - Thẻ bọc thêm phải trung tính: `grid` cho ô lưới, `empty:hidden` cho khối có thể trả `null`.
  - Chữ bọc theo DÒNG, không bọc theo từ.
- **Không thêm tương tác mới:** không parallax, không hover mới.
- **Không bắt người dùng chờ:** trong ~180ms dialog mờ dần, khung bỏ `role` và thêm `inert` +
  `aria-hidden`; nền cũng thêm `inert`. Bẫy focus tháo ngay lúc bắt đầu mờ (`useFocusTrap(…,
  active)`): focus về trigger liền, Escape/Tab trả cho trang. Bẫy chỉ trả focus khi focus còn
  trong khung hoặc đã rơi về `<body>`, không giật focus người dùng vừa đặt chỗ khác. Trình duyệt coi phần tử `inert` như `pointer-events: none`
  nên cú bấm rơi thẳng xuống trang. Không dùng class `pointer-events-none`, vì test chỉ assert
  được chuỗi class (trần TE-19).
- **Mỗi lần mở dialog là một khung mới:** khung khoá theo object `options` của lần mở. Dialog kế
  tiếp, kể cả khi mở giữa lúc khung cũ đang thoát, vẫn nhận focus như cũ.
- **Soát bằng so pixel:** so bản build gốc với bản có hiệu ứng, chụp sau khi hiệu ứng xong, kèm một
  lượt gốc ↔ gốc làm đối chứng nhiễu vẽ chữ.

### 3. Giảm chuyển động

`MotionConfig reducedMotion="user"` chỉ tắt các khoá transform; opacity và clip-path vẫn chạy.
Vì thế có hai chỗ tự xử lý thêm:

- `RevealLine` (tiêu đề login) chuyển sang chỉ mờ dần.
- `CountUp` hiện ngay giá trị cuối.

### 4. Đợt 2: phủ toàn app qua thành phần dùng chung

Không sửa từng trang. Mỗi hiệu ứng gắn vào đúng một thành phần dùng chung:

- **Luật phân vai:**
  - **CSS keyframes** cho hiệu ứng MỞ thuần tuý, chạy một lần khi phần tử chèn vào DOM. Áp cho
    ModalShell, BottomSheet, DropdownShell và dòng `.table`.
    - Móc bằng thuộc tính `data-enter`, không bằng class: test assert được thuộc tính mà không
      đụng trần TE-19.
    - Fill `backwards`; chỉ chạy ở `@media screen and (prefers-reduced-motion: no-preference)`.
    - Dòng skeleton (`tr.skeleton-pulse`) loại khỏi hiệu ứng dòng, giữ nháy `pulse` của nó.
    - CSS animation chạy lại cả khi phần tử bị DỜI chỗ (React dời `<tr>` có key bằng
      `insertBefore`): `markEnteredRows` (gắn ở `MotionProvider`) đánh dấu `data-entered` khi
      dòng vào xong, luật CSS chừa dòng đã đánh dấu — sort/refetch không làm bảng trồi lại.
    - Dòng cuối chỉ mờ, không dịch: dịch xuống làm vùng cuộn của `.table-wrap` dài thêm, thanh
      cuộn dọc chớp (Windows chiếm chỗ, bảng co lại rồi bật về).
    - `ModalShell enter="fade"` chỉ mờ nền, panel đứng yên — cho panel đo kích thước lúc mount
      (trình cắt ảnh: `react-easy-crop` đo khung bằng `getBoundingClientRect`).
    - `src/styles/enter-motion.test.ts` ghim các luật trên.
  - **Motion** cho thứ có hiệu ứng ĐÓNG, phụ thuộc dữ liệu/cuộn, hay đếm số: toast, `Reveal`,
    `CountUp`.
- **Chuyển trang** (`usePageEnter` trên `<main>`):
  - Chỉ chạy khi đổi `pathname`, không remount trang. Bỏ qua chuyển hướng tự động (`replace`):
    «/» → «/dashboard» sau đăng nhập không mờ chồng lên hiệu ứng vào của dashboard.
  - CHỈ opacity: `transform` trên `<main>` biến nó thành khối chứa của phần tử `fixed` bên trong,
    làm thanh hành động mobile nhảy.
  - Dùng WAAPI gốc để không kéo hàm animate đầy đủ của Motion vào entry.
  - Lúc `<main>` đang mờ, nó là một stacking context: ModalShell mở ngay lúc đó (deep link) gọi
    `settlePageEnter` cho mờ xong luôn, kẻo Header đè lên nền. Hàm này thuần DOM, ModalShell import
    thẳng file chứ không qua barrel `@/lib/motion` (qua barrel làm `vi.mock('motion/react')` ở test
    của `lib/motion` hết hiệu lực).
- **Không làm hiệu ứng đóng cho ModalShell và dropdown:** mỗi nơi gọi tự `{open && …}`. Muốn có
  hiệu ứng đóng thì phải bọc AnimatePresence ở hơn 30 chỗ, kèm toàn bộ xử lý focus/inert như
  Dialog. Đợt 3 làm bằng bóng mờ, không đụng chỗ gọi — xem mục 5.
- **Toast** tắt keyframe `toast-in` cũ (`animate-none`): keyframe ấy viết cho toast đứng lẻ
  (`translate(-50%)`), trong khung xếp chồng nó làm toast lệch nửa bề rộng. Toast đang mờ đi thì
  `inert` như dialog đang thoát.

### 5. Đợt 3: hiệu ứng đóng, panel thả xuống, tab

- **Bóng mờ lúc đóng** (`lib/motion/exitGhost.ts`, `useExitGhostRef`) cho modal và panel mà chỗ
  gọi tự gỡ khỏi cây:
  - Hàm dọn của callback ref (React 19) chạy đúng lúc phần tử bị gỡ, DOM còn nguyên → chụp bản
    sao tĩnh. Một microtask sau, đặt bản sao vào đúng chỗ cũ trong cùng cha (giữ khối chứa, lớp
    xếp chồng), chạy WAAPI rồi xoá.
  - Gắn ở `ModalShell` (phủ `DecisionModalShell`, `BottomSheet`) và `useAnchoredPanel` (phủ
    `DropdownShell`, 3 picker chọn người, `DepartmentTreeCore`, `ScoringGuideHint`), cộng menu
    người dùng và chuông. Panel nào chưa có hiệu ứng mở thì thêm `data-enter="dropdown"`.
  - Modal: nền mờ, panel thu nhẹ (sheet bám đáy / `rise` thì trượt xuống), 160ms. Panel: mờ và
    nhích lên 4px, 120ms.
  - Bản sao `inert` + `aria-hidden` + `pointer-events: none`; `useFocusTrap` bỏ phần tử trong
    `[inert]` (bóng của picker trong modal không được làm «phần tử cuối» của bẫy).
  - **Không có bóng** khi: test, jsdom, giảm chuyển động (`canAnimate`); phần tử chứa media;
    phần tử còn trong document sau microtask (StrictMode); cha cũng bị gỡ (đổi trang); một overlay
    khác mở cùng nhịp — `ModalShell` và `Dialog` gọi `noteOverlayMount`, không thì hai lớp nền
    đen chồng nhau. Overlay mở, hoặc mở lại chính panel đó, khi bóng còn chạy thì bóng mất ngay.
  - Vì sao không AnimatePresence: phải sửa khoảng 50 chỗ gọi, modal mới dễ quên. View Transitions
    chụp cả trang và chặn bấm suốt lúc chạy.
- **Vạch trượt của tab** (`useTabSlide`, 7 dải `role="tablist"`):
  - Lúc đứng yên KHÔNG đụng DOM — tab tự vẽ gạch chân/nền như bản gốc. Vạch là phần tử TẠM
    `[data-tab-slider]` chỉ sống lúc trượt: đè đúng hộp tab mới, chép nền/viền/bóng/bo góc của tab
    mới (computed style), tab mới tạm giấu trang trí đó; mọi tab tạm chỉ chuyển tiếp `color`;
    dải tạm `relative` + `isolate` để vạch `z-index:-1` nằm dưới chữ. Phần tử của React chỉ bị
    bật/tắt `data-tab-sliding` / `data-tab-slide-to` (luật CSS ở globals.css) — ghi style inline
    rồi trả thì Chrome thỉnh thoảng để lại `style=""`. Xong thì gỡ hết.
  - Vì sao không đặt sẵn vạch trong tab: phần tử định vị là lớp vẽ riêng — trên trang có lớp
    sticky, Chrome gộp nó vào lớp ghép, chữ mất khử răng cưa LCD (so pixel bắt ở Kỳ họp); ở màn
    phóng 125% mép vạch làm tròn khác viền nút.
  - FLIP bằng WAAPI, 250ms. Điểm xuất phát là vị trí vạch đã vẽ (ghi sau mỗi lần vẽ, và lúc
    `pointerdown`/`keydown` — đang trượt thì lấy hộp vạch tạm), không đo tab cũ sau khi đổi.
  - Dải vắng mặt qua một lần vẽ (skeleton của Thông báo) thì không trượt; dải dựng lại ngay trong
    một lần vẽ (Phân quyền: dải nằm trong ma trận) vẫn trượt.
- **Nội dung tab mờ vào** (`useFadeOnChange`, `FadePanel`), 200ms, chỉ opacity — khi nội dung có
  sẵn ở máy (3 trang chi tiết, Vinh danh). Thông báo, Thành viên tải lại từ server thì chỉ có vạch
  trượt; Phân quyền cũng vậy — dải tab nằm trong thanh công cụ của ma trận, mờ ma trận là dải chớp
  tắt dưới con trỏ.

## Alternatives Considered

- **B — dialog đóng bằng CSS, Motion chỉ ở route tải lười.** Entry gần như không đổi, nhưng sinh hai
  cơ chế song song và thêm khoảng 30 dòng tự quản trạng thái «đang đóng».
- **Thuần CSS / View Transitions.** 0 KB, nhưng phải tự viết đếm số, so le cho ô về muộn và hiện khi
  cuộn tới (IntersectionObserver).
- **GSAP (+ Lenis).** Mạnh cho landing page thật, nhưng nặng hơn, viết kiểu mệnh lệnh, lệch với
  React. Smooth-scroll là đổi UX.

## Consequences

- **Test:** `src/test/setup.ts` bật `MotionGlobalConfig.skipAnimations` để test cũ không phải chờ.
  - Test nào cần hiệu ứng thật (dialog đóng, CountUp) tự tắt cờ, bọc `LazyMotion` và khôi phục cờ
    trong `finally`.
- **Màn mới muốn thêm chuyển động** dùng preset ở `@/lib/motion` và theo đúng luật mục 2. Đổi hình
  thì phải qua quyết định thiết kế riêng, không lồng vào việc «thêm hiệu ứng».
- **E2E quét bằng axe (`@a11y`)** phải chờ hiệu ứng xong và cuộn hết trang trước khi quét
  (`settleMotion` trong `tests/e2e/a11y.spec.ts`). axe nhân opacity vào màu chữ, và coi khối
  chưa hiện là ẩn.
- **E2E chạy reduced motion** (`use.contextOptions.reducedMotion` ở `tests/e2e/playwright.config.ts`
  — đặt thẳng `use.reducedMotion` bị Playwright bỏ qua im lặng): kiểm chức năng, không
  chờ hiệu ứng. Hiệu ứng có lưới riêng (unit test, so pixel). Opacity của Motion vẫn chạy dưới
  reduced motion nên `settleMotion` của `@a11y` vẫn cần.
- **Khung dialog đang thoát vẫn nằm trong DOM khoảng 180ms.** Test chạy với hiệu ứng thật không được
  đếm `.z-modal` ngay sau khi đóng; truy vấn theo role thì an toàn.
