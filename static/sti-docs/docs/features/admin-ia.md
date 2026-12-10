# Admin IA — Trang quản trị một cửa

Tài liệu Reference cho khu vực **`/admin`**: kiến trúc thông tin (IA) **4 tab mảng lọc theo quyền
+ tab Nhật ký**, 2 khối xuyên suốt (Health hub · Quyền hiệu lực), và các endpoint backend tương ứng.

> **Nguồn chân lý:** [`backend/app/api/v1/admin.py`](../../backend/app/api/v1/admin.py),
> [`backend/app/api/v1/admin_groups.py`](../../backend/app/api/v1/admin_groups.py),
> [`backend/app/api/v1/users.py`](../../backend/app/api/v1/users.py),
> [`frontend/src/app/routes/admin/adminTabs.ts`](../../frontend/src/app/routes/admin/adminTabs.ts),
> [rbac.md](../rbac.md).

---

## 1. Nguyên tắc IA

- **Một cửa `/admin`** với 4 tab mảng + tab Nhật ký; mỗi tab **chỉ hiện khi user có quyền tương ứng**
  (`can(perms, "resource:action")` — đọc `user.permissions` từ backend, KHÔNG suy từ vai trò ở FE).
- Tab nào user không có quyền thì **ẩn hẳn**, không disable. Gõ thẳng URL của tab đó cũng ra
  màn 403 chứ không redirect ngầm — im lặng chuyển hướng làm admin tưởng mình gõ sai đường.
- `/admin` (không tab) → chuyển tới tab **đầu tiên** user xem được; không tab nào xem được → 403.
- Deep-link: `/admin/users/<id>` (trang chi tiết) · `/admin/users/<id>/edit` (trang sửa) —
  `?user=<id>` của v2 nay **redirect** sang trang chi tiết; `/admin/groups?group=<id>` (chọn node ở
  cây, `&descendants=1` bật chế độ gộp người của đơn vị trực thuộc),
  `/admin/permissions?tab=business&role=<group_role_id>` (`?role=` **phải** kèm `tab=business`, nếu
  không link rơi vào ma trận Vai trò hệ thống và cột vai trò không hiện —
  `adminPaths.permissions({roleId})` gắn sẵn cả hai). Nguồn duy nhất: `adminPaths.ts`.

| Tab | Nội dung | Quyền gate |
|---|---|---|
| **Thành viên** | CRUD user, gán **quyền hệ thống**, 3 dropdown lọc (Bộ phận · Quyền hệ thống · Chức danh), 5 thao tác hàng loạt (§3h); modal chi tiết mang Quyền hiệu lực + Thư ký riêng của NCTQ (**chỉ đọc**) | `users:manage` |
| **Phân quyền** | Hai ma trận (`?tab=` mặc định **hệ thống** · `business` vai trò nghiệp vụ). **Nơi DUY NHẤT tick ô quyền** | `permissions:manage` |
| **Sơ đồ tổ chức** | Split-view: cây đơn vị bên trái (Ban → Phòng phân cấp · hội đồng/nhóm chuyên trách phẳng), roster bên phải. **Nơi DUY NHẤT xếp người** | `departments:manage` **hoặc** `councils:manage` |
| **Cấu hình** | Định mức SLA 2 luồng (sửa được) + trạng thái job nền (chỉ đọc) — §3g | `settings:manage` |
| **Nhật ký** | Ai đổi gì, lúc nào, cũ → mới (giữ 24 tháng) | **bất kỳ** quyền nào trong 4 quyền trên |

Hai ngoại lệ có chủ đích của luật "một tab một quyền":

- Tab **Nhật ký** phục vụ cả 4 mảng nên cửa vào nhận bất kỳ quyền quản trị nào, và **route tự cắt lại
  nội dung** theo đúng mảng người đó quản (§3b). Bỏ bước cắt là biến nó thành cửa sau đọc trọn nhật
  ký của mảng khác.
- Tab **Sơ đồ tổ chức** gate bằng **HỢP** hai quyền vì nó chứa cả cơ cấu (Ban/Phòng/Đơn vị) lẫn
  hội đồng lẫn nhóm chuyên trách. Giữ riêng `departments:manage` đồng nghĩa admin-hội-đồng không thấy
  tab chứa chính hội đồng của mình. Bù lại, **từng loại nhóm được soi lại ở BE** (`_allowed_types` ở
  `admin_groups.py`) — vào được tab không có nghĩa sửa được mọi node.

**Bốn màn đã gỡ** (IA v2, 2026-08-15) — cả bốn còn sống dưới dạng **redirect** về `/admin/groups` để
bookmark cũ và link backend sinh ra vẫn tới nơi:

| Đường cũ | Vì sao gộp |
|---|---|
| `/admin/departments` · `/admin/seats` | Cơ cấu và xếp người là **cùng một cây**; tách hai màn thì sửa Ban ở đây, xếp người ở kia |
| `/admin/councils` | Hội đồng cũng là `groups` — tách ra là bắt admin nhớ tập thể nào sửa ở đâu |
| `/admin/focal-point` | BPĐM là một nhóm, không phải danh mục nhân sự riêng |

`/admin/task-council` **không** còn và không quay lại: Hội đồng Nhiệm vụ là **per-task**
(`/tasks/{id}/council`, ghi ở `record_assignees`), không có roster toàn hệ thống để quản trị.

---

## 2. Ba khối xuyên suốt

### 2a. Health hub — "cấu hình đang hỏng chỗ nào"

Cảnh báo gom trong **một modal mở từ nút "Tình trạng cấu hình" trên Header** (`ConfigHealthModal`),
nút đeo sẵn **số lỗi** nên thấy được từ mọi màn trong `/admin` — kể cả khi đang mở modal chi tiết
một người. Trước đây là panel chèn ở đầu mỗi tab: chỗ đó vừa đẩy nội dung chính xuống, vừa biến mất
đúng lúc admin đi vào màn con để sửa. Mỗi item mang **link tới đúng nơi sửa**, không phải link trần
tới màn danh sách.

| Section | Mã cảnh báo | Quyền để thấy section |
|---|---|---|
| `departments` | Ban thiếu vai trò Trưởng/Thư ký, cây hỏng (đọc từ `/departments/health`) | `departments:manage` |
| `councils` | `SCOPE_NO_COUNCIL` · `NO_TCT_COUNCIL` · `COUNCIL_NO_SECRETARY` · `COUNCIL_SECRETARY_UNUSABLE` · `COUNCIL_NO_MEMBER` | `councils:manage` |
| `sod` | `SOD_CONFLICT` — một người giữ cặp **vai trò** xung khắc | `permissions:manage` |
| `authority_secretary` | `SECRETARY_NO_AUTHORITY` — thư ký còn liên kết nhưng sếp không còn ở Ban TGĐ | `users:manage` |

Link của mọi item đi qua **`app/core/admin_links.py`** — hai hàm, không hơn: `group_href(id)` mở đúng
node ở cây (`departments.id`/`councils.id` **chính là** id nhóm — satellite PK = FK), `groups_href()`
về gốc cây khi thứ cần sửa **chưa tồn tại**. Phạm vi chưa có hội đồng là ca duy nhất dùng gốc: Phạm vi
không phải nhóm nên không có node nào để trỏ, và id phạm vi ≠ id nhóm — bịa `?group=<scope_id>` thì
link vẫn trả 200 nhưng mở nhầm node.

RBAC v6 đã **gỡ hẳn section `role_drift`**, v7 giữ nguyên quyết định đó: khi quyền đọc trực tiếp từ
vai trò đang giữ thì không còn hai bản sự thật để mà lệch — không giữ vai trò là không có quyền, ngay
lúc đó, chẳng cần ai đi đồng bộ. Đừng thêm lại mã `ROLE_MISSING`/`ROLE_STALE`.

Vai trò hội đồng đếm theo **người còn dùng được** (chưa xoá mềm · `is_active` · `account_status` active
— đúng bộ điều kiện của cửa đăng nhập), không đếm số dòng roster: Thư ký còn nguyên trong roster mà
tài khoản bị khoá thì hồ sơ vẫn kẹt ở `REPORT_SECRETARY_REVIEWING` y hệt lúc trống. Hai tình huống tách
**hai mã** vì cách khắc phục khác nhau — `COUNCIL_NO_SECRETARY` là đi cử người,
`COUNCIL_SECRETARY_UNUSABLE` (nêu đích danh tên) là mở khoá hoặc thay người.

Soi **cả hai cấp** bằng cùng một hàm: hội đồng SKCT theo từng Phạm vi, và **HĐ KHCN Tổng công ty**
(apex duy nhất, `scope_id` NULL — không nằm trong vòng lặp theo Phạm vi nên phải gọi riêng). Bỏ trắng
apex thì hồ sơ đã `RECOGNIZED_SK_CS` đứng im không lên được cấp TCT, đúng kiểu hỏng mà cả section này
sinh ra để bắt. Cả section chỉ chạy khi **đã có Phạm vi** — DB chưa có Phạm vi nào là hệ thống chưa
dựng, không phải cấu hình hỏng.

`GET /admin/config-health` chỉ cần **một** trong các quyền quản trị để vào cửa, nhưng **lọc lại từng
section** theo quyền thật của người gọi — thiếu bước lọc là biến endpoint tổng hợp thành cửa sau xem
dữ liệu mảng khác.

Nút trên Header gate theo **đúng 4 ô của cửa đó** (`canViewConfigHealth`), không theo đường dẫn: khu
`/admin` còn mở cho `settings:manage`, gate theo đường dẫn là người chỉ giữ ô Cấu hình thấy nút mà bấm
vào luôn 403, còn «Đăng nhập hộ» từ trang một thành viên thì bắn một lượt 403 bằng token người bị
mượn danh (đổi người lúc route còn ở `/admin`).

**Nút "Đồng bộ ngay" đã gỡ** (endpoint `POST /admin/role-derivation/sync` và module
`role_derivation.py` không còn tồn tại): quyền của vai trò đọc trực tiếp từ `group_role_permissions`,
không có bản sao nào trong `user_roles` để mà đồng bộ. Cần đổi quyền của một nhóm thì sửa **ma trận
vai trò nghiệp vụ** ở `/admin/permissions` — một lần sửa ăn ngay cho mọi người đang giữ vai trò đó.

### 2b. "Quyền hiệu lực" — trả lời *vì đâu* có quyền

Nằm ở cột phải **trang chi tiết một người** (`/admin/users/<id>`, gate `users:manage`, §3f), đọc
`GET /api/v1/users/{id}/effective-access`. Bảng `user_system_roles` chỉ còn `admin`/`member` + vai trò
tuỳ chỉnh, nên nhìn nó **không** biết người này làm được gì — khối này ghép các trục vào một chỗ:

- **Hai mục tách rời**: «**Vai trò đang giữ**» (`seats[]`, nơi sinh ra hầu hết quyền) và «**Quyền hệ
  thống**» (`manual_roles[]`). Gộp một danh sách thì admin không phân biệt được thứ gỡ được bằng cách
  **rút người khỏi nhóm** với thứ phải **bỏ tick** ở form.
- **Bảng danh sách thành viên cũng tách hai cột** đúng theo hai trục đó (§4a) — cột gộp `role_sources`
  của v6 đã gỡ. Đó chính là lý do màn này từng khiến người ta tick nhầm quyền hệ thống để cấp chức danh.
- **Nguồn gốc** từng vai trò, mỗi nguồn kèm link **mang định vị** (`group_href` — mở đúng node ở cây):
  `Vai trò Trưởng — <Ban>` · `Vai trò Phó — <Ban>` · `Vai trò Thư ký — <Ban>` · `Thư ký phụ — <Ban>` ·
  `Roster HĐ SKCT/KHCN — <tên> (<vai trò>)` · `Roster Bộ phận đầu mối (<vai trò>)` ·
  `Thư ký riêng của <tên sếp>` · `Hội đồng Nhiệm vụ đang tham gia: N (<vai trò>)`. Vai trò hệ thống ghi
  nguồn `Gán tay`.
- Mỗi nguồn gốc phải đọc **đúng điều kiện qualifier**, không chỉ "quan hệ còn tồn tại". Ví dụ
  `Thư ký riêng của <sếp>` đòi sếp **vẫn ở Ban TGĐ**: sếp thôi chức thì quan hệ còn trong
  `user_secretaries` nhưng vai trò `AUTHORITY_AIDE/SECRETARY` hết hiệu lực (`refresh_authority_aides`
  tắt `groups.is_active` của nhóm Thư ký riêng), và Health hub cùng lúc báo `SECRETARY_NO_AUTHORITY` —
  panel nói ngược lại là hồ sơ kiểm soát nội bộ tự mâu thuẫn với báo cáo lệch. `user_seats_presenter`
  là trục ngược của presenter này nên hai bên lệch nhau là bug.
- **Phạm vi hồ sơ** hiệu lực (hợp nhất mọi vai trò, lấy mức mạnh nhất mỗi luồng) và **xung đột SoD**.

### 2c. ~~Xuất rà soát quyền (.xlsx)~~ — ĐÃ GỠ 2026-08-15

`GET /admin/access-review/export`, `access_review_service.py`, `AccessReviewExportButton` và
`build_effective_access_bulk` đã **xoá hẳn** theo yêu cầu của chủ dự án. Câu hỏi "ai đang có quyền
gì" vẫn trả lời được tại chỗ: panel **Quyền hiệu lực** (§2b) cho từng người, ma trận Phân quyền cho
từng vai trò, cột «Chức danh» ở bảng Thành viên (lọc được, §4a) cho cả danh sách.

⚠️ Đừng dựng lại bằng một đường mới: nếu cần bản .xlsx, nó phải đi qua **chính** presenter của §2b
(`build_effective_access`) — hai cách trả lời cùng câu hỏi "vì đâu có quyền" là hai cách sẽ trôi khỏi
nhau, và bản trôi lệch lại đúng là bản in ra ký duyệt.

---

## 3. API endpoints

Prefix `/api/v1/admin` (CRUD user ở router `users` riêng — prefix `/api/v1/users`). Năm cửa thao tác
hàng loạt `POST /api/v1/users/bulk-*` của bảng Thành viên: §3h.

### Tổng hợp & rà soát

| Method | Path | Quyền |
|---|---|---|
| GET | `/config-health` | một trong `users` / `departments` / `councils` / `permissions` `:manage` — **lọc lại theo section** |
| GET | `/audit` | một trong `users`/`departments`/`councils`/`permissions`/`settings` `:manage` — **lọc lại theo nhóm**; `?chip=all\|users\|seats\|councils\|permissions\|settings`, `?q=`, con trỏ `?before_id=`, `?limit=` (mặc định 30) |
| GET | `/api/v1/users/{user_id}/effective-access` | `users:manage` |
| GET | `/api/v1/users/{user_id}/sessions` | `users:manage` — phiên còn sống (§3f) |
| DELETE | `/api/v1/users/{user_id}/sessions/{jti}` | `users:manage` · rate limit `30/minute` |
| POST | `/api/v1/users/{user_id}/reset-password` | `users:manage` · rate limit `30/minute` — **gửi mail**, không đặt hộ |
| GET | `/storage/usage` | `storage:read` |
| GET | `/api/v1/settings/sla` | mọi tài khoản active — badge/chip SLA hiện cho mọi người |
| PUT | `/settings/sla/{flow}` | `settings:manage` |
| GET | `/jobs` | `settings:manage` |

### Nhóm — cây, roster, xếp người

| Method | Path | Quyền |
|---|---|---|
| GET | `/groups` | một trong `departments` / `councils` `:manage` — trả `sections[]`, mỗi section có `layout: hierarchy\|flat` |
| GET | `/groups/{id}` | như trên — `?include_descendants=true` gộp người của node con (FE **luôn** gửi cờ này) · `?page`/`?page_size` phân trang **danh sách thành viên** (mặc định 20, trần 500) · `?q`/`?role_code`/`?member_group_id` lọc và `?sort=full_name\|group&order=` sort bảng thành viên **trước** khi cắt trang |
| GET | `/groups/{id}/candidates` | như trên — ứng viên đã lọc theo luật của LOẠI nhóm |
| POST | `/groups/{id}/members` | như trên |
| PATCH | `/groups/{id}/members/{user_id}` | như trên — đặt **TRỌN** bộ vai trò (roster hội đồng là hai trục) |
| DELETE | `/groups/{id}/members/{user_id}` | như trên — gỡ = mất quyền ngay ⇒ **đăng xuất** người đó |

Cửa vào nhận **hợp** hai quyền, nên mỗi endpoint soi lại `_allowed_types(db, actor)`: Ban/Phòng/Đơn vị + Ban Kiểm soát →
`departments:manage`, hội đồng/BPĐM/khen thưởng → `councils:manage`, **Ban TGĐ + HĐQT → `users:manage`**
(HĐQT từ 2026-10-28 — Chủ tịch HĐQT đọc toàn bộ Ý tưởng + Nhiệm vụ). Gate
không đồng nhất là **có chủ ý** — thiếu bước này thì admin-hội-đồng bổ nhiệm được Tổng giám đốc.

Ba cửa ghi đều trả **TRỌN `GroupDetailRead`** thay vì dòng vừa đổi: panel vẽ lại một lần chứ không ghép
tay dòng mới vào danh sách cũ. ⚠️ Response là chi tiết **KHÔNG gộp cấp dưới**, **trang 1** của **một**
node, trong khi panel có thể đang xem bản GỘP ở trang khác — ghi thẳng nó vào cache là âm thầm làm bảng
mất người của Phòng con, nên FE **invalidate** chứ không `setQueryData` (xem `useAdmin.ts`).

**Phân trang (2026-08-17).** `members` là **một trang**; `total_member_count`/`direct_member_count` vẫn
đếm **cả** scope — mọi câu chữ đếm người phải đọc hai trường ấy, lấy `len(members)` là lede tụt về 20
trên mọi Ban đông người. Cắt trang ở Python **sau** khi hợp hai nguồn chứ không `LIMIT` ở SQL: SoD hỏi
trên toàn hệ thống rồi gắn ngược vào mọi dòng, và thứ tự «người của node gốc trước» được sắp sau khi
HỢP `user_group_roles` ∪ `users.department_id` — không ORDER BY nào của một câu SQL đơn tái lập được.
Trang vượt cuối trả `members` rỗng chứ **không** 404. ⚠️ Modal «Sửa chức danh» vì thế **không** mượn
`GroupDetail.members` nữa mà tự đọc TRỌN roster của node (`useGroupRoster`, `page_size=500`): mượn bảng
đã phân trang là danh sách chọn thủng đúng những người không ở trang đang xem, và luật «vai trò 1-người
đã có ai giữ» mù nốt — cả hai đều im lặng.

**Lọc + sort panel thành viên (2026-11-07).** Ô tìm «Tìm họ tên / email…» + chip «Chức danh» + chip
«Thuộc» (chỉ khi node có cấp dưới) + sort cột «Nhân sự»/«Thuộc». BE lọc/sort ở Python **giữa** bước
dựng roster và bước cắt trang (`_filter_members`/`_sort_members`). Ba luật:

- `q` khớp **chuỗi con** họ tên hoặc email, không phân biệt hoa thường, **có** phân biệt dấu — y hệt ô
  tìm `/admin/users` (`ilike`). Bỏ dấu là việc của cả HAI ô, đừng sửa một bên.
- `role_code` so theo **mã** (`none` = chưa có chức danh), nên ở node gộp cấp dưới «Trưởng» ra cả
  Trưởng Ban lẫn Trưởng Phòng. Option của chip là `member_role_options` — mã THẬT SỰ có trong roster
  (trước lọc), không phải `roles` của node gốc (mở TCT/CQTCT thì mã của node con không nằm trong đó).
- `member_group_id` = node đó **+ cả cây con** của nó.

Thanh phân trang đọc `filtered_member_count`; lede và badge cây vẫn đọc `total_member_count`. State
lọc/sort sống ở `groups.tsx` cạnh `page` (không vào URL — `?group=` là deep-link gửi cho người khác),
và reset khi đổi node. Modal «Sửa chức danh» (`useGroupRoster`) **không** nhận bộ lọc.

### Cơ cấu tổ chức (CRUD đơn vị)

| Method | Path | Quyền |
|---|---|---|
| GET | `/departments/structure` · `/departments/health` | `departments:manage` |
| POST · PATCH · DELETE | `/departments[/{id}]` | `departments:manage` |

Cụm này giờ chỉ còn **cơ cấu** (tạo/sửa/xoá đơn vị, đổi cha, đổi tên) — mọi cửa **xếp người** của v6
(`/departments/{id}/secretary`, `/departments/{id}/deputies`, `/focal-point/members`,
`/councils/{id}/members`) đã gỡ, thay bằng 3 cửa ghi `/groups/{id}/members` ở trên. FE gọi
`/departments/structure` từ chính panel phải (`GroupStructureActions`) để có `parent_id`/`org_type` —
`GroupDetailRead` cố ý không mang hai field đó vì chúng chỉ có nghĩa với nhánh `dept`.

**Tạo/đổi cha** bắt buộc cha đúng loại (`_PARENT_RULES`), sai là `422`: Ban chỉ dưới **Cơ quan TCT**
(so đúng `HEADQUARTERS`, KHÔNG so `CONTAINER_TYPES` — Ban thẳng dưới gốc Tổng công ty là ngang cấp
Cơ quan TCT), Phòng dưới Ban hoặc Đơn vị. Không loại nào được làm gốc: Bộ phận không cha hiện thành
gốc thứ hai cạnh Tổng công ty trên cây nhóm.

**Xoá đơn vị** (`DELETE`, chỉ `FUNCTIONAL_DEPT`/`TEAM`) chặn `409` khi còn bất cứ thứ gì bám vào
Bộ phận, message nêu đủ mọi lý do trong một lượt: người **ngoài Trưởng**, kể cả tài khoản đã khoá
(`DEPARTMENT_HAS_ACTIVE_USERS` — tên cũ giữ trên dây); Phòng trực thuộc; Ý tưởng; Nhiệm vụ; phiếu
phân loại giao chủ trì; lớp đánh giá khả thi. Mã lỗi là mã của lý do đầu tiên. Bộ điều kiện nằm ở
MỘT chỗ, [`_department_blockers.py`](../../backend/app/services/_department_blockers.py), dùng chung
với seeder `retire.py`; chỉ đếm bản ghi còn sống. Trưởng phải trừ ra: trigger
`validate_department_seat_integrity` bắt Trưởng thuộc chính
Bộ phận, cửa điều chuyển lại chặn chuyển Trưởng đi — đếm cả Trưởng là không Bộ phận nào xoá nổi. Qua
được thì trong CÙNG một transaction: gỡ MỌI ghế, `revoke_all_user_tokens` từng người bị gỡ, đưa
Trưởng về Bộ phận cha (Phòng → Ban/Đơn vị, Ban → Cơ quan TCT), rồi xoá mềm — trigger DEFERRED soi lúc
COMMIT, Bộ phận đã chết thì không còn bị đòi ghế Trưởng. Dòng audit `department.delete` mang
`changes.leader_user_id` (Nhật ký hiện «Ghế Trưởng: X → —») và `removed_seats` — ghế bị xoá cứng nên
đây là vết duy nhất để dựng lại.

**Ghế Trưởng/Phó/Thư ký/Thư ký phụ** giờ là **vai trò nhóm** (`HEAD`/`DEPUTY`/`SECRETARY`/
`DEPUTY_SECRETARY` của `FUNCTIONAL_DEPT`), đặt qua `PATCH /groups/{id}/members/{user_id}`. Vai trò
**Phó (`DEPUTY`) không có ô nào**: Phó chỉ **đọc** phạm vi Bộ phận qua `read_clause` chứ không ký thay
— đừng "sửa cho đều". Luật tư cách đầy đủ: [rbac.md](../rbac.md).

### Vai trò & quyền

| Method | Path | Quyền |
|---|---|---|
| GET | `/permissions/matrix` | `permissions:manage` — danh mục 80 ô / 20 resource + **cả hai** ma trận trong MỘT response |
| PUT | `/permissions/matrix` | `permissions:manage` — sửa cả hai ma trận trong MỘT transaction, **hai** dòng nhật ký |
| POST · PATCH · DELETE | `/roles[/{role_code}]` | `permissions:manage` |
| PUT | `/roles/{role_code}/permissions` | `permissions:manage` |
| GET | `/role-options` | `users:manage` — list slim cho form gán quyền hệ thống ở `/admin/users` |

`/role-options` giữ `users:manage` (khác cụm `/admin/roles` dùng `permissions:manage`) **có chủ ý**: nó
phục vụ form GÁN vai trò cho user, không phải màn ma trận.

### Hội đồng & Thư ký riêng

| Method | Path | Quyền |
|---|---|---|
| GET | `/api/v1/scopes` | `councils:read` — mỗi phạm vi kèm `council` (dùng cho picker «+ Hội đồng») |
| POST | `/api/v1/councils` | `councils:manage` — nhận kèm `chair_user_id` + `secretary_user_id` (§3d) |
| GET · POST | `/users/{user_id}/secretaries` | `users:manage` — Thư ký riêng của NCTQ |
| DELETE | `/users/{user_id}/secretaries/{secretary_user_id}` | `users:manage` |

Khối **"Thư ký riêng"** (gán N–N: 1 người nhiều thư ký, 1 thư ký phục vụ nhiều người) **đổi chỗ ở
2026-08-15** — nay nằm **trên DÒNG của từng NCTQ trong node Ban TGĐ** ở Tab 3, không còn ở hồ sơ
người dùng.

| Nơi | Quyền |
|---|---|
| Node **Ban TGĐ** (`/admin/groups?group=<id>`), bấm «Sửa» ở khối Thư ký riêng của một dòng | **đọc + ghi** — cửa ghi DUY NHẤT |
| Trang `/admin/users/<id>` | **chỉ đọc**, kèm link chỉ đường sang Tab 3 |

Vì sao: `AUTHORITY_AIDE` mỗi NCTQ một nhóm, nên để nó thành một nhánh của cây thì nhánh dài bằng số
NCTQ, toàn nhóm một người mà admin không sửa được tại chỗ. Thư ký riêng bám theo **NCTQ** chứ không
theo Bộ phận, nên chỗ của nó là dòng của NCTQ. Hai cửa ghi cho cùng một quan hệ thì cửa nào cũng tưởng
mình là cửa chính — vì thế hồ sơ người dùng bị rút quyền ghi chứ không giữ song song.

Danh sách thư ký **nhúng sẵn** vào `GroupMemberRead.secretaries` (chỉ `EXEC_BOARD` có, loại khác rỗng):
hỏi từng NCTQ một là 7 request cho một lần mở panel. Cờ `has_role` phân biệt «cặp còn trong danh bạ»
với «vai trò còn sống» — cặp chết hiện **MỜ** chứ không ẩn, vì ẩn thì admin tưởng chưa gán ai rồi gán
chồng lên.

Quan hệ lưu được cho **mọi** user, nhưng vai trò `AUTHORITY_AIDE/SECRETARY` chỉ có hiệu lực khi người
được phục vụ **đang ở Ban TGĐ** — gán cho người thường thì panel báo *"chỉ lưu danh bạ, chưa cấp quyền
soát xét"*. Chi tiết: [authority-secretary.md](authority-secretary.md) ·
[khcn-task-workflow.md](khcn-task-workflow.md).

---

## 3b. Nhật ký thay đổi (`/admin/audit`)

Nguồn: [`app/presenters/audit_presenter.py`](../../backend/app/presenters/audit_presenter.py) —
`build_admin_audit()`. Bảng `_LABELS` (~40 hành động quản trị) vừa là bản dịch vừa là **bộ lọc**:
hành động không khai ở đó không hiện. Hai bảng phải khai song song, test khoá không cho lệch:

| Bảng | Việc |
|---|---|
| `_LABELS` | câu tiếng Việt (dùng chung với "Nhật ký của người này" ở modal thành viên) |
| `_CATEGORY` | nhóm badge: `user` · `session` · `seat` · `org` · `group` · `council` · `permission` · `role` · `sync` |
| `CHIP_CATEGORIES` + `CHIP_PERMISSIONS` | chip lọc ⇄ **đúng một quyền**: `users`→`users:manage`, `seats`→`departments:manage`, `councils`→`councils:manage`, `permissions`→`permissions:manage` |

⚠️ Category **`group` cố ý nằm ở CẢ HAI** chip «Ghế & cơ cấu» và «Hội đồng». Từ v7, xếp người vào Bộ
phận và xếp người vào hội đồng đi **chung một cửa ghi** (`group_member.*`) nên chuỗi action không còn
mang loại nhóm — tách chip theo nó là bất khả. Cho vào một chip thôi thì nửa admin còn lại mù hẳn phần
roster của mình. Mở rộng chấp nhận được, thu hẹp thì mất dữ liệu rà soát.

**Khối "cũ → mới"** đọc từ **một khoá duy nhất** `audit_logs.details["changes"]` =
`{field: {"from", "to"}}`, dựng bằng `app/audit/changes.py::diff()`. Trước 2026-08-09 mỗi service tự
bịa một hình dạng (`old_*` phẳng · `before`/`after` lồng · chỉ giá trị MỚI) nên không dựng nổi câu
"trước → sau"; nay các service quản trị đều ghi thêm khoá này (khoá phẳng cũ **giữ nguyên** vì đã có
nơi đọc). **Dòng ghi TRƯỚC ngày đó không có `changes` → không có khối diff, đúng như thiết kế** —
cố ý không viết lớp đọc-ngược 3 hình dạng cũ.

Giá trị được dịch sang chữ người đọc ở presenter (`department_id` → tên Ban, `is_active` → "Đang
hoạt động"/"Đã khoá", `grants` → "N quyền"); service chỉ ghi tên field kỹ thuật. Field chưa khai
nhãn vẫn hiện (dùng luôn tên kỹ thuật) — xấu còn hơn nuốt mất một thay đổi.

Phân trang bằng **con trỏ `before_id`** (không offset): nhật ký chỉ ghi thêm, offset thì log mới
chèn vào giữa hai lần bấm "Tải thêm" sẽ làm một dòng hiện hai lần. Hạn giữ 24 tháng thi hành bởi
cron `cleanup_audit_logs` (03:40) — xem [system-architecture.md §8](../system-architecture.md).

Nút **Xuất CSV** trong bản thiết kế chưa làm → **ẩn**, không hiện nút chết.

---

## 3c. Sơ đồ tổ chức (`/admin/groups`)

**Split-view, không phải lưới thẻ.** Trái là **cây nhóm**, phải là **roster của node đang chọn**. Đây
là **cửa duy nhất xếp người** trong toàn hệ thống (§4a) — và từ IA v2, cũng là cửa duy nhất sửa **cơ
cấu**.

**Cây trái trả về theo `sections[]`, mỗi section mang `layout`** — không gom theo loại nhóm:

| Section | `layout` | Vì sao |
|---|---|---|
| Tổng công ty | `hierarchy` | Cùng một cây `departments.parent_id` chạy qua **mười** loại nhóm: `CORPORATION` (gốc) → `HEADQUARTERS` · `SUBSIDIARY` · `PROJECT_BOARD` → `FUNCTIONAL_DEPT` · `EXEC_BOARD` · `BOARD_OF_DIRECTORS` · `SUPERVISORY_BOARD` → `TEAM` · `REWARD_DESK`. Cơ quan TCT, 17 Đơn vị và node «Ban dự án» (chỉ xem — 0 vai trò, không ai thuộc) đứng ngang cấp dưới gốc Tổng công ty ([ADR-0018](../adr/0018-goc-cay-tong-cong-ty.md)). Node con xếp theo `sort_order` rồi tên — A→Z đẩy Cơ quan TCT vào giữa các Đơn vị |
| Hội đồng · Nhóm chuyên trách | `flat` | Không có quan hệ cha–con nào để vẽ |

Gom theo loại nhóm thì Ban và Phòng rơi vào hai khối khác nhau, đúng thứ mà bản v6 làm và là lý do
admin không thấy được "Phòng này thuộc Ban nào". Node `CORPORATION` và `HEADQUARTERS` là **container
thuần** (`CONTAINER_TYPES`): `roles_for()` trả rỗng nên chúng không nhận người và không đeo `issue`.

**`EXEC_BOARD` và `REWARD_DESK` vào CHUNG khối CQTCT từ 2026-08-15** (trước đó là hai mục phẳng
riêng). Cả hai có hàng `departments` thật — `BTGD` treo thẳng dưới Cơ quan TCT, `DAUMOI_KT` treo dưới
Ban QTNL — nên chúng có chỗ đứng trong cây như mọi đơn vị khác. Để chúng ở khối phẳng thì admin thấy
«Ban Tổng giám đốc» **hai lần**, và phải biết trước đầu mối khen thưởng thuộc Ban nào mới tìm ra người
phụ trách. Hệ quả đi kèm: `_GLOBAL_GROUPS` chỉ còn `FOCAL_POINT` — khai lại hai loại kia ở đó là sinh
nhóm THỨ HAI cùng loại, `global_group_id` nhặt bừa một trong hai và vai trò rơi vào cái không có
satellite (im lặng, không lỗi).

**`manageable` là thuộc tính của NODE, không của nhánh.** Khối phân cấp trộn 10 loại nên nhánh không
còn là chỗ đặt nó: node chứa (`CORPORATION`, `HEADQUARTERS`) đọc-thôi trong khi node con xếp được người. Cây vẽ badge «Chỉ
xem» ngay trên **dòng**, không trên tiêu đề khối.

**Mỗi khối tự thu/mở được** (chevron ở tiêu đề, kèm số node gốc). State lưu tập **ĐANG THU** chứ không
tập ĐANG MỞ: lưu tập mở thì khối mới do BE thêm im lặng biến mất cho tới khi có người bấm. Hai luật
bắt buộc đi kèm — đang tìm kiếm thì mọi khối còn lại **đều bung** (thu nó lại là giấu đúng thứ vừa gõ
ra để tìm), và deep-link vào node của một khối đang thu thì **bung khối ấy** (`ancestorIds` trả `[]`
cho node gốc, khác `null` là "không có trong khối này" — gộp hai giá trị thì panel phải hiện đúng nhóm
mà cây trái vẫn kín).

**Panel phải LUÔN gộp người của cấp dưới** (2026-08-15 — công tắc «Gộp người của đơn vị trực thuộc»
đã gỡ). Bấm vào một Ban là hỏi «Ban này có ai», mà người của Ban nằm rải ở các Phòng con: bắt admin
gạt thêm một công tắc mới thấy họ là bắt đoán rằng có thứ đang bị giấu. FE chốt cứng
`?include_descendants=true`, không còn `?descendants=1` trên URL và không còn hai khoá cache.

- Dòng tổng đọc `N người trong <danh từ loại>`, thêm vế `· D tại đây · N−D ở đơn vị trực thuộc` **chỉ
  khi** thật sự có người ở cấp dưới (`total > direct`) — node lá mà in "0 ở cấp dưới" là chữ thừa.
- **Danh từ loại đến từ BE** (`unit_noun`: «Ban» · «Phòng» · «Đơn vị» · «Hội đồng» …), không phải chữ
  "nhóm". Xem §5 Từ vựng.
- Cột «**Thuộc**» nói mỗi dòng đến từ node nào, dòng cấp dưới đeo badge `cấp dưới`. **Không** tô nền
  dòng — hàng gạch chéo mờ làm bảng trông như bị vô hiệu hoá.
- Dòng cấp dưới có nút «**Mở &lt;danh từ&gt;**» (vd «Mở Phòng») thay vì sửa tại chỗ: bộ chức danh của Phòng
  **khác** bộ của Ban, sửa tại chỗ là bày ra checkbox sai. Bấm nó **nhảy sang đúng node** và mở sẵn cửa
  sửa của người đó — vừa lấy đúng bộ chức danh, vừa khoá luôn đích ghi (`member.group_id`, không phải
  node đang mở). Danh từ đọc `member.group_unit_noun` (danh từ của node CHÍNH DÒNG ĐÓ), không phải
  `group.unit_noun` của node đang mở — nếu không thì đứng ở Ban sẽ thấy «Mở Ban» cho một dòng Phòng.

**Nguồn đếm (từ 2026-08-16):** số người của một node = **hợp** «ai giữ chức danh» (`user_group_roles`)
∪ «ai thuộc đơn vị» (`users.department_id`). Cây trái và bảng phải đọc CÙNG phép hợp ấy nên không bao
giờ lệch; tài khoản bị khoá **được đếm** (badge «Đã khoá» trên dòng). Badge ⚠ thì KHÔNG đọc con số đó
— nó đọc riêng số người *đang giữ chức danh với tài khoản đăng nhập được* (`User.can_sign_in`: chưa
khoá, đã duyệt — cùng luật với Health và cửa xếp ghế, KT-26), nên một Phòng 34 người mà chưa ai
được xếp chức danh vẫn gắn cờ «**Chưa có ai giữ chức danh**». Hai con số cố ý khác nhau: một trả lời
«có bao nhiêu người», một trả lời «nhóm này có chạy không».

Hệ quả ở bảng: người thuộc đơn vị mà chưa giữ chức danh nào vẫn **ra dòng**, cột «Chức danh» hiện chữ
mờ «Chuyên viên» (trạng thái mặc định, không phải chức danh — modal «Sửa chức danh» cũng gắn nhãn ấy;
BE trả nhãn này ở `untitled_label`: HĐQT là «Thành viên», Ban Kiểm soát là «Kiểm soát viên»),
và dòng ấy **không có nút Gỡ** — `remove_member` đọc `user_group_roles` nên với họ nó chắc chắn trả
404; muốn cho họ rời đơn vị thì đổi Bộ phận ở `/admin/users`.

**Cửa xếp chức danh** là modal «Sửa chức danh»
(`features/admin/components/groups/EditGroupRolesModal.tsx`) — hai nguồn người: *Người trong
&lt;noun&gt;* và *Điều chuyển từ nơi khác* (dải 2 nguồn chỉ hiện khi `group.is_department`; hội đồng
không phải một đơn vị nên không có). ⚠️ Tên cờ đọc dễ nhầm: nó **không** hỏi «có hàng `departments`
không» mà hỏi «có ai CÔNG TÁC ở đây không» — BE tính từ `_STAFFED_UNIT_TYPES` (7 loại), và **đầu mối
khen thưởng bị loại** dù có hàng `departments` thật. Vai của nó tên là «Trưởng Ban QTNL (khen
thưởng)», người giữ **thuộc Ban QTNL**; cho nó tách hai nguồn thì tab «Người trong…» rỗng sạch và
đường duy nhất còn lại là kéo Trưởng Ban QTNL **ra khỏi** Ban QTNL. Lưới hồi quy:
`test_dau_moi_khen_thuong_KHONG_tach_hai_nguon`. Đổi nguồn thì **xoá từ khoá nhưng giữ người đã
chọn** (giữ cả TÊN chứ không chỉ id — người đã chọn thường không nằm trong danh sách nguồn mới, tra
tên ra rỗng là nhãn tụt về «chọn người trước», đọc lên y như vừa mất lựa chọn). Nguồn thứ
hai bật cờ `transfer` ở `POST /admin/groups/{id}/members`: đổi `users.department_id` **và** ghi
`user_group_roles` trong MỘT transaction, gỡ chức danh cũ ở đơn vị cũ, ghi **một** dòng nhật ký
`group_member.add` kèm cờ (không sinh thêm dòng `user.update`). **Người đang là Trưởng nơi khác không
điều chuyển được** (422 nêu tên đơn vị đang chặn) — trigger `validate_department_seat_integrity` đòi
mỗi Ban/Phòng đúng một Trưởng thuộc chính nó, và trigger ấy DEFERRED nên không chặn trước thì admin
nhận 500 kèm `23514`.

Ở node Bộ phận, lưu với **0 chức danh** là hợp lệ («thuộc Ban nhưng chưa được xếp»); ở hội đồng/BPĐM/
đầu mối khen thưởng thì **không** — rỗng ở đó là gỡ trá hình, `_assert_codes_not_empty` chặn bằng 422.

**Header panel KHÔNG liệt kê vai trò của loại** (khối «Vai trò của loại nhóm này» đã gỡ cùng đợt): bộ
chức danh hợp lệ chỉ có nghĩa lúc đang xếp người, và lúc ấy nó đã hiện ngay trong modal. Muốn xem quyền
của một vai trò thì vào màn Phân quyền.

**CRUD cơ cấu nằm ngay trên panel phải** (`GroupStructureActions`), chỉ mount khi `group.anchor ===
'dept'` vì nó phải gọi thêm `/departments/structure`. Nút nào hiện là do **cờ của BE** trên
`GroupDetailRead` (KT-33), suy từ đúng luật cửa ghi: `structure_editable` gác «Sửa đơn vị» + «Xoá đơn
vị» (`_ensure_structure_editable` — chỉ Ban/Phòng), `allowed_child_types` gác nút thêm con, nhãn theo
loại con: «Thêm Ban chức năng» · «Thêm Phòng nghiệp vụ» (`_PARENT_RULES` đảo chiều — Cơ quan TCT → Ban ·
Ban/Đơn vị → Phòng; MA-45 bỏ nhãn cũ «Đơn vị trực thuộc» vốn trùng tên khối 17 Đơn vị). FE không so
`group_type_code`.
Cha của đơn vị mới dựng từ chính chi tiết nhóm, vì node Cơ quan TCT **vắng mặt** trong
`/departments/structure` — tra cây cơ cấu như node khác là nút biến mất (lỗi có từ bản đầu).

Hộp xác nhận xoá nêu Trưởng về ĐÂU — tên cha tra ở **cây nhóm** (`useGroupTree`, cùng cache với cây
trái), vì `/departments/structure` chỉ có Ban/Đơn vị + Phòng, không có node Cơ quan TCT. Xoá xong
mở node cha. ⚠️ `useDeleteAdminDepartment` làm mới `adminKeys.groups()` **trừ chính node vừa xoá**:
data router còn chờ loader thì chưa đổi `?group=`, trong lúc chờ trang render lại với param cũ —
làm mới (hay gỡ cache) node đó là GET 404 và toast lỗi ngay sau khi xoá thành công. Từ 2026-11-26
đổi query không còn chạy lại `authLoader` (`shouldRevalidate`), nhưng giữ luật này: loader bất
đồng bộ nào khác cũng mở lại khoảng ấy. Test chạy `MemoryRouter` đổi URL tức thì nên không bắt
được; ca này có test riêng trên data router.

**«+ Hội đồng» đứng ở header màn**, không ở cây: hội đồng thuộc về một **Phạm vi**, mà Phạm vi không
phải nhóm nên không có node để bấm. Nút mở picker phạm vi (chỉ liệt kê phạm vi **chưa** có hội đồng —
liệt kê cả phạm vi đã có là để người ta chọn xong mới ăn 409) rồi mới tới form lập hội đồng. Thiếu nút
này thì Health hub báo «Phạm vi X chưa có Hội đồng SKCT» mà không còn chỗ nào lập ra nó.

Banner đỏ **"Thiếu quyền chấm điểm"** dẫn tới **ma trận quyền** (`/admin/permissions`), không có nút
*Cấp quyền cho cả nhóm*. Roster **chính là** nơi giữ vai trò, không có gì trôi được — thiếu quyền chấm
nghĩa là ô «chấm điểm» của **vai trò Ủy viên** đang tắt, và mọi ủy viên cùng cấp thiếu y như nhau, nên
CTA phải trỏ về chỗ duy nhất bật được.

---

## 3d. Lớp modal khu `/admin`

**Một khung, 12 modal.** [`ModalFrame`](../../frontend/src/components/ui/ModalFrame.tsx) bọc trong
`ModalShell` (Escape/backdrop/focus-trap vẫn của `ModalShell`) và giữ **duy nhất** phần khung: header
(tiêu đề + phụ đề + `.icon-btn` đóng) · thân `overflow-y-auto` · footer `card-alt` có `Huỷ` + nút
chính. Trước đó mỗi dialog tự dựng khung nên 12 modal có 12 chiều rộng và 3 kiểu footer khác nhau.
Bề rộng là **tập đóng** `520 | 560 | 620 | 640` tra qua record `WIDTH_CLASS` — Tailwind chỉ compile
class là **chuỗi nguyên vẹn trong source**, nội suy `w-[min(${w}px,94vw)]` sẽ ra modal không có bề
rộng mà lint/typecheck đều xanh.

Ba lối thoát khỏi khung, có chủ đích vì 12 modal không cùng hình dạng:

| Prop | Dùng khi | Ví dụ |
|---|---|---|
| `footerStart` | footer cần **hành động thứ hai** hoặc câu hệ quả, không chỉ Huỷ/Lưu | «Từ chối» ở Duyệt tài khoản |
| `hideConfirm` | modal **không có** hành động chính (mỗi khối tự lưu) | picker phạm vi của «+ Hội đồng» |
| `onSubmit` | cần validate của `<form>` + Enter-để-lưu | các form CRUD |

`ModalNote` (banner ochre trong thân) nói **hệ quả của việc bấm nút chính** — khác `footerStart` ở
chỗ nó phải đọc **trước** khi điền, không phải lúc đã đưa tay tới nút.

**`UserDetailModal` đã gỡ HẲN 2026-08-25** — hồ sơ một người nay là hai trang thật (§3f).
Modal-đè-modal (bấm «Sửa» trong modal chi tiết mở tiếp `UserFormDialog`) là thứ duy nhất nó
sinh ra, và cách duy nhất bỏ được là bỏ modal. `UserFormDialog` **giữ nguyên** cho
`mode="create"`: tạo mới bắt đầu từ bảng danh sách, không có hồ sơ nào để rời khỏi.

**Không còn drawer nào trong `/admin`** (redesign v2, 2026-08-16): `UserDetailDrawer` →
`UserDetailModal`, `ConfigHealthDrawer` → `ConfigHealthModal`. Tên cũ nói sai bản chất — cả hai
là hộp thoại phải xử lý xong mới quay lại việc đang làm, không phải ngăn kéo phụ trợ.
`variant="drawer"` của `ModalShell` nay **0 call-site**; đừng thêm lại chỉ vì prop còn đó.

**Tạo hội đồng nhận 2 vai trò trong MỘT request.** `POST /api/v1/councils` nhận thêm `chair_user_id` +
`secretary_user_id`; service ghi từng người **cùng transaction** với việc tạo, nên người không hợp lệ →
`ValidationError` → rollback cả hội đồng. Ba request nối nhau (tạo → gán → gán) thì hỏng ở giữa để lại
**hội đồng trống Chủ tịch** — đúng thứ Health hub sẽ báo lỗi mà người vừa bấm không biết mình đã đi tới
đâu.

**Dialog xác nhận nhận danh sách cảnh báo.** `DialogOptions.warnings?: string[]` render **mỗi mục một
thẻ** `card-alt` + `IconAlert` ochre (`BaseDialog`). Nhồi danh sách vào `message` bằng `\n` thì nó là
một khối chữ người bấm lướt qua; tách thẻ thì **đếm được** có bao nhiêu hệ quả. Nơi dùng đầu tiên:
xác nhận lưu ma trận phân quyền, liệt kê từng quyền là *cửa duy nhất của một bước* đang bị chạm (§4b).

---

## 3e. Chuẩn control khu `/admin`

Redesign v2 (2026-08-16) **không đổi IA** — giữ nguyên 4 tab, thứ tự, guard quyền, URL param. Nó chỉ
chuẩn hoá *control*, và các luật dưới đây là kết quả cuối cùng, không phải gợi ý.

**Mọi bộ lọc là dropdown kiểu nút** — trừ MỘT ngoại lệ có chủ đích: trạng thái tài khoản ở màn
Thành viên là **dải tab** (2026-10-02, xem §4a). Không panel chip bung ra, không hàng chip nằm
ngang. Nền là [`DropdownShell`](../../frontend/src/components/ui/DropdownShell.tsx) sẵn có + hai prop trình bày
`triggerVariant?: 'chip' | 'button'` và `align?: 'left' | 'right'`, cộng `SelectOption.hint` ở
[`SelectChip`](../../frontend/src/components/ui/SelectChip.tsx) để đeo số đếm lên từng dòng.
⚠️ **Mặc định của cả ba là hành vi CŨ** (`'chip'`/`'left'`/không hint) — đó là lý do đổi được cả khu
`/admin` mà không màn nghiệp vụ nào ngoài `/admin` đổi một pixel. Thêm prop mới ở đây thì cũng phải
giữ luật đó, không thì một lần sửa admin đi rung cả app.

**Nhãn neo 📍 chỉ đọc từ BE** (`group.anchor_label`, vẽ ở `GroupMembersPanel`; badge NEO đã bỏ
khỏi ma trận — §4b). Map `anchorLabel`/`ANCHOR_LABELS` ở FE từng sống nhờ test riêng, đã xoá ở MA-48
khi knip thôi coi test là entry ở `lib/constants/**`.

**Một trang, đúng MỘT nút primary**, cỡ mặc định (`btn btn-primary`, không `btn-sm`), đứng ở header
trang chứ không lẫn trong thanh lọc. Nút cấp node ở cây cũng cỡ mặc định. Hai nút primary cạnh nhau
là hai lời mời ngang giá — người dùng phải đọc mới biết cái nào là việc chính.

**Tab không đeo badge số.** Con số đứng trong nội dung tab (dòng đếm `312 tài khoản · 7 chờ duyệt` ở
Thành viên), không trên nhãn tab: badge trên tab đòi một query chạy sẵn cho tab người ta chưa mở.

**`page-lede` đã gỡ khỏi cả 4 tab** — tiêu đề + thanh công cụ là đủ; câu dẫn chỉ đẩy bảng xuống dưới
màn hình.

**URL param là hợp đồng deep-link, không đổi:** `bucket` · `q` · `department` · `role` · `group_role`
· `chip` · `tab` · `group` · `user`. Modal Tình trạng cấu hình và chip chức danh đều nhảy qua nó
(§2a, §4a). Đổi *control* thì giữ nguyên *param*.

### Hành vi dùng chung của mọi lớp nổi

- `Escape` đóng **lớp trong cùng trước**: dropdown → modal → confirm.
- Click nền đóng modal; click ngoài đóng dropdown. Đổi tab đóng mọi lớp.
- **Một** dropdown mở tại một thời điểm (`menu: string | null`).
- Ô nền (`is_baseline`) và ô không cấp được: bấm → **toast giải thích**, không đổi trạng thái —
  im lặng nuốt cú bấm thì người ta bấm tiếp và tưởng màn bị treo.
- Hành động phá huỷ (`Gỡ`, `Tạm khoá`, `Buộc đăng xuất`) đi qua `useDialog().confirm`, câu nêu rõ
  hệ quả (mất quyền ngay / bị đăng xuất khỏi mọi phiên). ⚠️ **Gỡ** người khỏi nhóm kéo theo
  `revoke_all_user_tokens`; **xếp** thì không ([rbac.md](../rbac.md)).
- Toast sau mỗi thao tác ghi, tự tắt ~2.4s.

---

## 3f. Hồ sơ một người — HAI trang thật (2026-08-25)

`UserDetailModal` (modal 600px) và nhánh `mode="edit"` của `UserFormDialog` đã đổi thành hai route:

| Trang | Đường | Thay cho |
|---|---|---|
| Chi tiết thành viên | `/admin/users/:id` | `UserDetailModal` |
| Sửa thành viên | `/admin/users/:id/edit` | `UserFormDialog` ở `mode="edit"` |

**Vì sao bỏ modal.** Bấm «Sửa» trong modal chi tiết mở tiếp một modal nữa — hai lớp nổi cho cùng một
hồ sơ, `Escape` không còn nghĩa rõ ràng, và nhật ký hoạt động bị đẩy xuống đáy nơi không ai cuộn tới.
Hai trang thật gỡ luôn cả ba.

**Bố cục** (`shell:grid-cols-[minmax(0,1fr)_352px]`):

- **Dải danh tính** trên cùng: avatar · tên · `UserStatusBadge` · badge SSO, rồi **mọi** hành động tài
  khoản — «Sửa hồ sơ» (link, không phải modal) · «Đăng nhập hộ» (ẩn khi BE tắt
  `IMPERSONATION_ENABLED`) · «Đặt lại mật khẩu» · *vạch dọc* ·
  «Tạm khoá»/«Mở khoá». Vạch dọc là ranh giới nhóm rủi ro; mọi nút sau vạch đi qua
  `useDialog().confirm`. Dưới dải là 4 ô mốc: Tạo tài khoản · Sửa lần cuối · **Đăng nhập cuối** ·
  **Phiên đang mở** (kèm link «xem» cuộn tới card phiên).
- **Cột trái**: Liên hệ · Chức danh (**chỉ đọc** — cửa ghi duy nhất vẫn là Tab 3, §4a).
- **Cột phải (rail)**: Quyền hiệu lực (§2b) · **Phiên đang mở** · **Nhật ký hoạt động** — nhật ký ở
  ngang tầm mắt chứ không nằm đáy trang.
- **<900px**: bốn khối nặng thu thành một danh sách bấm-mở, mở ra ở `<BottomSheet>` sẵn có. jsdom
  không áp media query nên test thấy **cả hai** bản trong DOM — đó là lý do `getAllByText('Phiên
  đang mở')` trả về 3 chứ không phải 1.

**Cột mới ở DB** (fold vào baseline `001` — DB đã `upgrade head` trước 2026-08-25 phải `make reset-db`):

| Bảng | Cột | Ghi ở đâu |
|---|---|---|
| `users` | `last_login_at` | login mật khẩu + login SSO, qua `stamp_last_login()`. **KHÔNG** ghi ở rotation refresh: rotation là phiên CŨ trôi tiếp, không phải một lần đăng nhập mới |
| `refresh_tokens` | `user_agent` · `device_label` · `ip` · `last_seen_at` | lúc phát token; rotation chép sang hàng mới, thiếu thì giữ giá trị cũ |

⚠️ `stamp_last_login()` ghi bằng `UPDATE ... SET last_login_at = …, updated_at = users.updated_at`
chứ không gán qua ORM: `TimestampMixin.updated_at` mang `onupdate=func.now()`, nên một phép gán ORM
bình thường sẽ dời luôn ô «Sửa lần cuối» — màn quản trị đọc thành "vừa có người sửa tài khoản này"
mỗi lần người ta đăng nhập. Test khoá ở `test_login_stamps_last_login_and_labels_the_device`, và nó
phải **đẩy `updated_at` về quá khứ trước** khi gọi login: `func.now()` của Postgres là mốc MỞ
transaction, mà cả test chạy trong một transaction.

Đếm phiên = đếm hàng `refresh_tokens` còn sống (`revoked_at IS NULL AND expires_at > now()`) — allow-list
theo `jti` xoay vòng đúng một hàng sống cho mỗi phiên thật, nên con số này là số **thiết bị**, không phải
số lần đăng nhập. `device_label` (`"Chrome · Windows"`) do `user_session_service.py` suy từ `User-Agent`;
phiên phát trước bản này mang `null` và cửa trình bày tự chọn chữ thay thế — BE không bịa dữ liệu.
Ngoại lệ đã kiểm chứng: hai tab refresh cùng lúc trong cửa sổ 60 giây sinh thêm một hàng sống mồ côi
(card hiện hai phiên cho một thiết bị; thu hồi nhầm hàng mồ côi thì thiết bị vẫn sống). Nút «Thu hồi»
xoá đúng hàng đó, có hiệu lực ngay và không kéo đổ phiên khác (sửa 2026-09-27). Vòng đời phiên đầy
đủ ở [auth-sessions.md](auth-sessions.md) (§4, §5, §10).

**«Đặt lại mật khẩu» GỬI MAIL, không đặt hộ.** Dùng chung `_issue_reset_link()` với cửa tự-quên nên
TTL/định dạng link giống hệt; khác ở phần **che**: cửa tự-quên trả 204 đồng nhất để không lộ email nào
có thật, còn ở đây admin đang đứng trên hồ sơ người đó nên nói thẳng lý do
(`PASSWORD_RESET_DISABLED` · `_SSO_ACCOUNT` · `_INACTIVE` · `_COOLDOWN`). Tài khoản SSO: nút **disabled**
kèm `title` nêu lý do.

**Mức nhấn của chip quyền đến từ BE.** `permissions_grouped[].codes[].is_workflow` = ô có
`ACTION_CLASS == WORKFLOW`; nhóm và thứ tự đọc thẳng `PERMISSION_GROUPS` — **cùng bản khai** mà ma trận
`/admin/permissions` dùng. FE không tự gom nhóm cũng không đoán "ô nào quan trọng" từ tiền tố mã: hai
cửa tự đặt tên là cùng một ô mang hai cái tên.

---

## 3g. Cấu hình (`/admin/settings`)

Tab thứ 4, gate `settings:manage` (SYSTEM · utility · delegable). Hai khối trên một trang, đúng
một nút primary «Lưu thay đổi» ở header:

- **Định mức SLA** — hai bảng sửa được (Ý tưởng 5 hàng, Nhiệm vụ 12 hàng), ô số 1..365 hoặc để
  trống (= tắt định mức bước đó). Cột **«Người nhận»** cũng sửa được (2026-09-07): chip vai trò có
  ✕, nút «Thêm vai trò» (dropdown gom theo loại nhóm, chỉ 18 ghế/luồng mà job neo được), «Khôi
  phục mặc định»; người nhận cấu trúc (thành viên còn phiếu chờ ở bước Đồng thuận báo cáo) là chip
  khoá; ghi chú biến thể theo hồ sơ in dưới. Dưới tên mỗi bảng là dòng kênh «Nhắc qua thông báo
  trong ứng dụng và email», đổi thành cảnh báo vàng khi instance chạy `EMAIL_MODE=off`/`log`. Bấm
  Lưu gửi tối đa hai PUT mỗi luồng có thay đổi (`/admin/settings/sla/{flow}` rồi
  `…/{flow}/recipients`); 422 giữ nguyên giá trị đã sửa + lỗi hiện dưới đúng bảng của luồng đó.
  Nhật ký ghi `settings.sla_recipients_update` («đổi người nhận nhắc SLA luồng …», before/after là
  nhãn ghế hoặc «Mặc định»).
- **Job nền** — bảng 10 hàng chỉ đọc (`GET /admin/jobs`): job · lịch · lần chạy cuối · kết quả
  (badge OK/Lỗi/Đang chạy/Gián đoạn) · lần chạy kế; banner khi `scheduler_enabled=false`
  (`DISABLE_SCHEDULER=1`).

Chi tiết bảng `sla_thresholds`/`sla_recipients`/`job_runs`, whitelist bước, danh mục ghế, job nhắc
SLA và người nhận: [`sla-settings.md`](sla-settings.md).

---

## 3h. Thao tác hàng loạt ở bảng Thành viên

Tick từ một dòng trở lên ở `/admin/users` thì **thanh hành động hàng loạt** (`BulkBar` ở
[`usersTableParts.tsx`](../../frontend/src/app/routes/admin/usersTableParts.tsx)) hiện trên bảng, gồm
5 thao tác + «Bỏ chọn». Mỗi nút là **MỘT request cho cả lô**; backend
([`user_bulk_service.py`](../../backend/app/services/user_bulk_service.py)) chạy lô trong một
transaction và báo kết quả **theo từng dòng**.

| Nút | Endpoint | Body (ngoài `user_ids`) | Chạy service đơn lẻ nào | Dòng rơi vào `failed` khi |
|---|---|---|---|---|
| «Duyệt tài khoản» | `POST /api/v1/users/bulk-approve` | `department_id` (≥ 1) · `role_codes` (≥ 1 mã) | `approve_user` | tài khoản không ở trạng thái `pending` — «Tài khoản không ở trạng thái chờ duyệt» (`USER_NOT_PENDING`) |
| «Gán vai trò…» | `POST /api/v1/users/bulk-assign-role` | `role_codes` (≥ 1 mã) | `update_user` với bộ vai trò **đang giữ + mới** | người thao tác thiếu `users:assign_role`; gán `admin` mà người thao tác không phải admin; mã không có trong `system_roles` («Vai trò không tồn tại: […]»); người chưa có Bộ phận, trừ admin («Bắt buộc chọn bộ phận.», ví dụ tài khoản SSO còn chờ duyệt) |
| «Đổi bộ phận…» | `POST /api/v1/users/bulk-change-department` | `department_id` (≥ 1) | `update_user(department_id=…)` | đang là Trưởng một Ban/Phòng khác Bộ phận đích; đang là Thư ký một Ban/Đơn vị mà đích nằm ngoài cây con của nó; ghế Phó Bộ phận / Thư ký phụ không còn hợp lệ ở Bộ phận mới; đang giữ chức danh HĐQT/Ban Kiểm soát mà đích khác chính node ấy |
| «Buộc đăng xuất» | `POST /api/v1/users/bulk-revoke-sessions` | — | `revoke_user_sessions` | id không tồn tại |
| «Tạm khoá» | `POST /api/v1/users/bulk-deactivate` | — | `update_user(is_active=False)` | đang là Trưởng Ban/Phòng, Thư ký Ban/Đơn vị, giữ chức danh HĐQT/Ban Kiểm soát, hoặc giữ ghế Phó Bộ phận / Thư ký phụ; là admin active cuối cùng («Không thể gỡ/khoá admin cuối cùng.»); người chưa có Bộ phận, trừ admin («Bắt buộc chọn bộ phận.») |

Luật chung của cả 5 cửa:

- Quyền `users:manage` ở router (member gọi → `403`); rate limit `30/minute` mỗi người
  (`WORKFLOW_MUTATION_RATE`).
- `user_ids`: 1–200 phần tử (`BulkUserRequest`). Id trùng bị gộp, giữ thứ tự gửi lên.
- Response **luôn `200`** khi lô chạy hết, kể cả khi có dòng hỏng:
  `{"success": true, "data": {"succeeded": [12, 15], "failed": [{"user_id": 14, "message": "…"}]}}`.
  `message` là câu lỗi nghiệp vụ của đúng service đơn lẻ, đọc được nguyên văn.
- Ba lỗi đầu của «Gán vai trò…» nằm ở **payload chung**, nên nếu có thì mọi dòng cùng hỏng một lý do.

**Cách chạy.** Mỗi người một SAVEPOINT (`db.begin_nested()`), bên trong gọi **đúng** service đang
dùng cho thao tác một người. Lỗi nghiệp vụ (mọi lớp con của `AppException`: `ValidationError`,
`ConflictError`, `NotFoundError`, `PermissionDeniedError`…) chỉ rollback savepoint của người đó rồi ghi
vào `failed`; những người còn lại commit cùng nhau lúc request kết thúc. Lỗi **không** phải
`AppException` (lỗi DB, bug) không bị bắt ở từng dòng: cả request `500`, cả lô rollback, không ai đổi gì.

Vì gọi lại service đơn lẻ nên mọi hệ quả phụ đi theo nguyên vẹn: duyệt gửi thông báo `ACCOUNT_APPROVED`
cho từng người; khoá tài khoản hoặc đổi vai trò thật thì **thu hồi mọi phiên** của người đó
(`revoke_all_user_tokens`); khoá tài khoản đồng bộ lại vai trò Thư ký riêng của NCTQ
(`sync_role_for_authority`).

**Nhật ký.** Mỗi lô ghi thêm **một** dòng tổng kết: `user.bulk_approve` · `user.bulk_assign_role` ·
`user.bulk_change_department` · `user.bulk_force_logout` · `user.bulk_deactivate`, với
`resource_type="user"`, `resource_id=NULL`, `details` = tham số lô + `succeeded` + `failed`. Dòng riêng
của từng người (`user.update`, `user.approve`, `user.force_logout`) vẫn do service đơn lẻ ghi như khi
làm tay. ⚠️ `_LABELS` của `audit_presenter.py` (§3b) **không** khai `user.bulk_*`, nên tab Nhật ký chỉ
hiện các dòng riêng từng người; dòng tổng kết chỉ tra được bằng SQL:

```sql
SELECT created_at, actor_id, action, details
FROM audit_logs
WHERE action LIKE 'user.bulk_%'
ORDER BY created_at DESC
LIMIT 20;
```

**Phía FE.**

- «Duyệt tài khoản», «Gán vai trò…», «Đổi bộ phận…» mở modal `BulkUserActionDialog`: chọn Bộ phận bằng
  `DepartmentTreePicker` (chỉ chọn được `FUNCTIONAL_DEPT` · `SUPERVISORY_BOARD` · `SUBSIDIARY` · `TEAM`), tick vai trò từ
  `GET /admin/role-options`. Lô trọn vẹn → toast «Đã áp dụng cho N tài khoản», đóng modal, bỏ chọn. Lô
  hỏng một phần → modal **giữ mở** và liệt kê từng người vướng kèm lý do («Áp dụng được x/y tài khoản»).
- «Buộc đăng xuất», «Tạm khoá» không có tham số nên đi thẳng qua `dialog.confirm` (nút đỏ). Kết quả
  báo bằng toast; lô hỏng một phần chỉ báo số lượng («… được x/y — z tài khoản không thực hiện được»),
  không nêu tên.
- Chạy xong lô nào cũng invalidate `adminKeys.users()`, `adminKeys.permissionMatrix()`,
  `adminKeys.configHealth()` (`useBulkUserAction` ở `useAdmin.ts`).

**Hai bẫy đã có test khoá** ([`test_admin_user_bulk.py`](../../backend/tests/test_admin_user_bulk.py)):

- **Gán vai trò là CỘNG.** `update_user` coi `role_codes` là bộ **thay thế**, nên service đọc bộ vai
  trò đang giữ rồi gửi `[đang giữ, …mới]`. Gửi trần danh sách mới là gỡ hàng loạt mọi vai trò gán tay
  khác của cả lô. `approve_user` tự hợp vai trò cũ với mới, nên duyệt cũng không làm mất `member` mà SSO
  gắn sẵn.
- **Nạp lại người thao tác sau mỗi dòng hỏng.** Rollback savepoint làm object `actor` hết hạn; service
  chốt `actor_id` trước vòng lặp và nạp lại `actor` (`get_user_with_roles_eager`) ngay sau dòng hỏng.
  Thiếu bước đó thì dòng **kế tiếp** nổ `MissingGreenlet`, không phải dòng vừa hỏng, rất khó lần ra.

**Gỡ một người vướng ghế.** Người rơi vào `failed` vì ghế (Trưởng, Thư ký, Phó…) phải được gỡ hoặc
thay ở **Sơ đồ tổ chức** (§3c) trước, rồi chạy lại thao tác cho riêng người đó. Lô không tự gỡ ghế:
gỡ ghế là âm thầm thu quyền và đăng xuất người ta giữa một thao tác nhân sự bình thường.

**Vì sao thiết kế như vậy.**

- **Không để FE lặp N request.** Mỗi thao tác đơn lẻ kéo theo guard ghế, kiểm SoD và thu hồi phiên. N
  request rời không có ranh giới chung: đứt mạng giữa chừng để lại nửa lô đã đổi, và nhật ký thành N
  dòng không ai ghép lại được.
- **Savepoint từng dòng, không «được ăn cả ngã về không».** Một người vướng ghế không được kéo cả lô về
  `400`; admin cần biết chính xác ai vướng để xử tay từng người.
- **Gọi lại service đơn lẻ, không viết guard riêng cho lô.** Hai bản guard song song là hai bản sẽ lệch
  nhau.
- **Trần 200 là trần an toàn, không phải luật nghiệp vụ.** Cả hệ thống khoảng 500 tài khoản và mỗi dòng
  chạy trọn guard, nên một lô lớn hơn thường là gọi nhầm.

---

## 4. Quy tắc vai trò (RBAC)

### 4a. Hai trục, hai cột, hai màn

Đây là quyết định gốc của IA v2: **quyền vào module** và **chức danh** là hai thứ khác nhau, nên chúng
không được đứng chung một ô ở bất cứ đâu.

| Trục | Là gì | Sửa ở đâu | Hiện ở đâu |
|---|---|---|---|
| **Quyền hệ thống** | `admin` / `member` + vai trò tuỳ chỉnh (`user_system_roles`) | form `/admin/users` (tick) | cột «Quyền hệ thống» |
| **Chức danh** | vai trò nhóm + tư cách theo hồ sơ (`user_group_roles` + `record_assignees`) | **chỉ** `/admin/groups` | cột «Chức danh», **read-only** |

Ở bảng danh sách thành viên, chip chức danh **bấm được** khi nó đến từ một nhóm (`group_id != null`) —
link thẳng tới `/admin/groups?group=<id>`, không cần tra thêm bảng nào vì satellite PK = FK. Chip đến
từ **hồ sơ** (`group_id == null`, ví dụ Hội đồng Nhiệm vụ) là `<span>` chứ không phải link, kèm
tooltip *"Tư cách theo hồ sơ — sinh trong luồng nghiệp vụ, không xếp ở màn Quản trị"*: nó không có node
nào để mở, và cố bịa một link là hứa một cửa không tồn tại.

**Trạng thái là dải tab** `Tất cả · Chờ duyệt · Xung đột · Tạm khoá` (2026-10-02; trước đó là dropdown
«Trạng thái»), tham số URL `?bucket=`, số mỗi tab đọc `GET /users/counts` (toàn cục). Giấu «Chờ duyệt»
trong dropdown thì admin không biết có tài khoản SSO đang chờ — tab còn người thì số nhấn ochre. Thông
báo `ACCOUNT_PENDING_APPROVAL` không mang id bản ghi nào nên đích đi theo LOẠI (`TYPE_HREFS` ở
`notifMeta.ts`, đứng sau mọi đích theo id) → `/admin/users?bucket=pending`.

**Ba dropdown lọc trên bảng danh sách** (2026-08-15) đứng RIÊNG một hàng dưới dải tab trạng thái — tab
trả lời «còn bao nhiêu việc», ba cái này trả lời «thu hẹp vào đâu»; xếp chung một hàng thì người đọc
thấy bốn thứ cùng loại:

| Dropdown | Tham số | Luật |
|---|---|---|
| **Bộ phận** | `department_id` | GỘP cả cây con — chọn một Ban thì ra cả người của Phòng trực thuộc. Cây làm phẳng ở FE, thụt lề theo cấp bằng `style` inline (Tailwind **không** compile class nội suy) |
| **Quyền hệ thống** | `role` | Danh mục `GET /admin/role-options` |
| **Chức danh** | `group_role` | Danh mục `GET /admin/group-role-options` — **31 mục PHẲNG** («Loại nhóm — Vai trò»), có ô tìm |

Hai luật của bộ lọc «Chức danh», cả hai đều im lặng nếu làm sai:

- **MỘT tham số ghép cặp** `"LOẠI_NHÓM:VAI_TRÒ"`, không phải hai tham số rời. Hai tham số cho phép gửi
  nửa cặp, mà nửa cặp lọc ra một tập không ai hỏi — «mọi Trưởng của mọi loại nhóm».
- **Soi CẢ HAI bảng tư cách** (`user_group_roles` ∪ `record_assignees`), y như cột chip «Chức danh»
  dựng từ `held_roles_bulk`. Soi một nguồn thì 4/31 mục (`COUNCIL_TASK`) luôn ra 0 dòng TRONG KHI chip
  vẫn hiện — không lỗi, không log, chỉ là danh sách rỗng vô lý.

Dropdown giữ **đủ 31 cặp** thay vì cắt bớt 4 cặp `COUNCIL_TASK`: một mục dropdown chết còn tệ hơn một
câu query hơi dài.

Form gán vai trò ở `/admin/users`:

- **Checkbox** chỉ liệt kê `role-options` (quyền hệ thống). Vai trò theo chức trách **không** ở đây.
- **Chức danh người đó đang giữ** hiện thành **chip read-only** (đọc `seats[]` của `effective-access`,
  query đã có sẵn trong cache do modal chi tiết mở dialog), mỗi chip link tới node của nó, kèm một
  đường dẫn thường trực tới **Sơ đồ tổ chức** — cửa duy nhất, nên chỉ một link chứ không phải
  danh sách màn như v6. Chế độ tạo mới ẩn hẳn khối này.
- Rule "chọn ít nhất 1 vai trò" **tính cả chức danh**: nhiều người thật không có quyền hệ thống nào
  ngoài `member`, quyền của họ đến từ vai trò nhóm — chỉ đếm ô tick là ép admin gán thêm một vai trò
  họ vốn không có (kèm thu hồi phiên) mỗi lần sửa số điện thoại.
- Backend vẫn là nơi cưỡng chế: `create_user`/`update_user`/`approve_user` chỉ ghi được mã có trong
  bảng `system_roles`; vai trò nhóm thì **không** đi qua cửa này.

### 4b. Ma trận phân quyền — hai bảng, hai nguồn

Màn `/admin/permissions` là **một tab, hai bảng** (segmented control) và là **nơi duy nhất tick ô
quyền**:

- **«Vai trò hệ thống»** — mặc định: `admin` (sàn, read-only) + vai trò tuỳ chỉnh.
- **«Vai trò nghiệp vụ»** (`?tab=business`): ma trận `(GroupType, GroupRoleCode)` × ô catalog — nguồn
  quyền của mọi chức danh.

Cả hai đọc/ghi qua **một** cặp endpoint (`GET·PUT /admin/permissions/matrix`): FE ghép danh mục hai
lần là hai lần sẽ lệch. Một transaction khi lưu, nhưng **hai** dòng nhật ký — hai ma trận là hai nghiệp
vụ, hai người quản. Quyền gom theo **nhóm nghiệp vụ** (accordion thu mặc định), mỗi hàng là **một cặp
`resource:action`** kèm nhãn tiếng Việt + mô tả, không phải lưới resource×action trần.

- **Thứ tự hàng do BẢN KHAI quyết, không phải chữ cái.** BE sort `(nhóm, thứ tự trong nhóm, mã)` —
  khoá thứ hai là `permission_order()` đọc chính thứ tự khai ở `PERMISSION_GROUPS`. Bỏ khoá ấy đi thì
  ma trận quay về sort theo mã và luồng đọc ngược (`conclude_cs` đứng trước `start_cs_evaluation` —
  kết luận vòng trước lệnh mở vòng), còn số bước hiện ra `10, 08, 09…`. Mảng `permissions` trả về LÀ
  thứ tự hiển thị; FE gom liên tiếp chứ **không sort lại**.
- Hai nhóm **có luồng** (`Ý tưởng cải tiến (SKCT)` 17 ô · `Nhiệm vụ KHCN` 31 ô) mang **số bước** ở
  máng đầu hàng, sinh ở BE (`permission_step`) theo thứ tự khai ở `PERMISSION_GROUPS`; chỉ ô lớp
  `workflow` nhận số. ⚠️ Số gắn CHẾT vào ô, không đánh lại theo chỗ hiển thị — 5 ô nền của nhóm SKCT
  bị hót lên nhóm `Quyền nền` nên nhóm SKCT ở tab Nghiệp vụ đọc `04, 06 … 16`, **thủng 01/02/03/05 là
  đúng** (bốn số ấy hiện ở tab Hệ thống, nơi không hót nền). `Cộng tác` và `Quản trị hệ thống` không
  đánh số.
- Quyền là **cửa duy nhất** của một bước workflow được cảnh báo trước khi lưu.
- Câu nhắc thường trực *"màn này chỉnh QUYỀN của vai trò; xếp/gỡ NGƯỜI ở Sơ đồ tổ chức"* — hai
  việc khác nhau, đứng chung một khu thì phải nói rõ.
- Ô **quyền nền** (`BASELINE_GRANTS`, 26 ô) **khoá ✓ ở mọi cột của CẢ HAI tab**: nền khai trong code,
  sửa từ UI thì thành cửa hạ quyền cả hệ thống. Ẩn hẳn đi còn tệ hơn — admin tick lại lần nữa
  cho một vai trò và tưởng mình vừa cấp thêm.
  - Tab **Nghiệp vụ** hót chúng lên nhóm `Quyền nền — mọi tài khoản đã có` đứng ĐẦU bảng.
  - Tab **Hệ thống** thì **KHÔNG hót** (2026-08-17) — hót là mất dãy số bước `01 02 03 05` mà tab này
    là nơi duy nhất còn hiện. Nhưng ô nền vẫn phải vẽ **✓ khoá**: 25/35 hàng ở đây là ô nền, mà nền là
    ô `BUSINESS` nên luật khoá xếp chúng vào «không cấp được cho vai trò hệ thống» → trước bản sửa
    chúng hiện `!` **đỏ** ở cột `Chuyên viên`, đọc ra đúng NGƯỢC sự thật.
  - Tooltip của ô khoá tách **hai lý do**: nền là «mọi tài khoản đã có», còn lại là «vai trò này không
    nhận được». Dùng chung một câu là nói sai một nửa.
- **2 ô `TASK_TEAM`** (`tasks:{execute,check}_dossier`) cũng **không** lên ma trận: chúng khai
  bằng khoá chuỗi ngoài `VALID_GROUP_ROLES` nên không có cột. Đó chính là hai mắt đầu của luật bốn
  mắt, không phải một ô cấu hình. **Mắt thứ ba KHÔNG còn ở họ này từ 2026-08-17:**
  `tasks:approve_dossier` nay là ô của `FUNCTIONAL_DEPT/HEAD` · `TEAM/HEAD` · `SUBSIDIARY/HEAD`
  (Đơn vị thêm 2026-08-28) nên nó **CÓ** cột trên ma trận — người phê duyệt hồ sơ là Trưởng
  Bộ phận chủ trì theo cơ cấu, không phải người được phân công.

### 4c. Vai trò tuỳ chỉnh

RBAC là **DB-driven** (2 mã hệ thống `admin`/`member` + vai trò tuỳ chỉnh; quyền theo chức trách ở
`group_role_permissions`):

- Vai trò tuỳ chỉnh **chỉ** nhận action ∈ `CUSTOM_ASSIGNABLE` (29 ô: read + owner-enforced). Verb
  workflow (`accept`, `conclude`, `award`…) và quản trị bị **khoá** — backend cưỡng chế → `422`.
- Vai trò mới tạo ra **rỗng**, không mồi sẵn ô nào: `attachments`/`comments`… đã là quyền **nền** của
  mọi tài khoản active, mồi lại chỉ nhân đôi một sự thật.
- Tên 2 mã hệ thống là **code-owned** (đổi qua seed, KHÔNG qua `PATCH` → `403`).
- Prefix `council_*`/`dept_*` bị **cấm** làm mã vai trò tuỳ chỉnh → `422` (tên dành riêng của v5, giữ
  chặn để không ai dựng lại một hệ vai trò song song).
- Không xoá vai trò còn **user active** → `409 ROLE_IN_USE` (đếm bỏ user đã soft-delete).

Chi tiết ma trận quyền + row-scope: [rbac.md](../rbac.md).

---

## 5. Từ vựng chốt (đừng đổi lẻ)

Một chữ dùng ở 2 màn với 2 cách gọi là 2 hệ thống trong đầu người dùng. Bảng nhãn chức danh hội đồng
nằm ở **một chỗ**: [`frontend/src/lib/constants/council-positions.ts`](../../frontend/src/lib/constants/council-positions.ts)
— BE cung cấp **MÃ**, FE quyết **NHÃN**.

| Khái niệm | Chữ dùng | Không dùng |
|---|---|---|
| Tab gộp cơ cấu + hội đồng | **Sơ đồ tổ chức** | «Sơ đồ tổ chức & Nhóm» (IA v2 đầu), «Nhóm & Cơ cấu» (v7 sớm), «Cơ cấu tổ chức», «Tổ chức đánh giá» |
| Hai trục quyền ở bảng thành viên | **Quyền hệ thống** / **Chức danh** | «Vai trò & nguồn» (cột gộp của v6) |
| Vai trò thành viên hội đồng | **Ủy viên** | «Uỷ viên» (sai chính tả), «Thành viên hội đồng» |
| `DEPUTY_CHAIR` (cả HĐ SKCT và HĐ Nhiệm vụ) | **Phó Chủ tịch** | `VICE_CHAIR` — mã cũ của HĐ Nhiệm vụ, đã gộp |
| Vai trò Bộ phận | **Trưởng Ban** · **Phó Ban** · **Trưởng Phòng** · **Thư ký Ban** … | «Trưởng»/«Phó» trần (phó của cái gì?), mã DB trần (`HEAD`/`DEPUTY`/…) |
| Gọi tên một tập thể | danh từ theo LOẠI: **Ban** · **Phòng** · **Đơn vị** · **Hội đồng** (`unit_noun`) | «nhóm» — từ của mô hình dữ liệu, không phải của người dùng |
| Nguồn cấp quyền | **Ghế** / **Gán tay** | «Tự động» (từ vựng v5), «Gán qua chức trách/chức vụ» |
| Phạm vi `all` / `department` / `own` | **Toàn hệ thống** / **Trong Ban** / **Của mình** | mã tiếng Anh trần |
| Nút thêm người vào nhóm (panel phải Tab 3) | **Thêm nhân sự** | «Xếp người» (bản IA v2 đầu) |
| Người ký khen thưởng cấp Cơ sở | **Trưởng Ban QTNL** (`REWARD_DESK/HEAD`) | «Thư ký Khen thưởng» (`REWARD_DESK/SECRETARY`, đã đổi 2026-08-15) |

---

## Liên quan

_Cập nhật 2026-09-27: thêm §3h thao tác hàng loạt ở bảng Thành viên (5 cửa `bulk-*`, savepoint từng
dòng, dòng nhật ký tổng kết không hiện ở tab Nhật ký)._

_Cập nhật 2026-08-16 (redesign v2, 3 đợt): mọi bộ lọc → dropdown kiểu nút · mỗi trang một nút primary
· bỏ badge tab + `page-lede` · 2 drawer cuối → modal (§3d, §3e) · panel phải hợp nguồn đếm
`user_group_roles ∪ users.department_id` + modal «Sửa chức danh» 2 nguồn ghi nguyên tử (§3c) · 4 nhóm
quyền `proposals` gộp thành `Ý tưởng cải tiến (SKCT)` 17 ô có **số bước**, bỏ badge NEO 📍 và chú
thích chân bảng ở ma trận (§4b). Spec + 3 file plan của đợt này đã gộp vào đây rồi **xoá**._

_Cập nhật 2026-08-15 (đợt feedback): Ban TGĐ + Đầu mối khen thưởng vào chung khối CQTCT · mỗi khối cây
thu/mở được · tab Thành viên thêm 3 dropdown lọc · «Xếp người» → «Thêm nhân sự» · danh sách vai trò ở
tab Phân quyền mở sẵn (Sửa/Xoá không còn nấp sau một cú bấm) · Thư ký riêng chuyển về dòng NCTQ ở node
Ban TGĐ, modal `/admin/users` chỉ còn đọc._

- [rbac.md](../rbac.md) — 3 trụ cột, quyền nền, ma trận vai trò nhóm, neo, row-scope, SoD.
- [ADR-0014](../adr/0014-rbac-v7-hybrid.md) — vì sao bỏ mô hình ghế v6.
- [ADR-0001](../adr/0001-backend-managed-jwt.md) — auth backend-managed JWT.
- [attachment-upload.md](attachment-upload.md) — quota lưu trữ (`/admin/storage/usage`).
