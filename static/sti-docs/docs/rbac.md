# RBAC — Phân Quyền Người Dùng

> Phiên bản: **RBAC v7 (Hybrid — 3 trụ cột)**
> Ngày cập nhật: 2026-08-15

---

## 1. Tổng quan — 3 trụ cột + quyền nền

Quyền của một người là **HỢP của 4 nguồn**, không có nguồn thứ năm:

| Nguồn | Trả lời câu | Sống ở đâu | Ai đổi được |
|---|---|---|---|
| **Quyền NỀN** (26 ô) | *Tài khoản active thì đương nhiên làm được gì?* | Cột `permissions.is_baseline` (seed từ `BASELINE_GRANTS`, [core/authz/grants.py](../backend/app/core/authz/grants.py)) | Không ai — sửa code rồi seed lại |
| **Trụ cột 1 — vai trò HỆ THỐNG** | *Vào được module nào?* | `system_roles` · `user_system_roles` · `system_role_permissions` | Admin (`/admin/users` + ma trận) |
| **Trụ cột 2 — vai trò NHÓM** (contextual) | *Đứng ở đâu trong tổ chức, và trong địa hạt nào?* | `groups` · `group_roles` · `user_group_roles` · `group_role_permissions` | Admin (`/admin/groups` xếp người, `/admin/permissions` chỉnh ô) |
| **Trụ cột 3 — tư cách theo HỒ SƠ** (ReBAC) | *Được phân công vào hồ sơ NÀO?* | `record_assignees` | Không phải admin — **sinh/tan theo nghiệp vụ** (lập HĐ Nhiệm vụ, phân công đội hồ sơ) |

Ba mã vai trò hệ thống dựng sẵn: `admin` (sàn toàn quyền, không khoá được), `member` (chip hiển thị «Chuyên viên», **không cấp gì** — quyền thật của nó là quyền NỀN, nên nó không có dòng nào trong `system_role_permissions`) và `guest` (ngoại lệ dưới đây).

**Ngoại lệ TRỪ duy nhất — Guest** ([ADR-0023](adr/0023-vai-tro-guest-tran-quyen.md), [guest-role.md](features/guest-role.md)). Bốn nguồn trên chỉ CỘNG; Guest (đồng tác giả ngoài PTSC) là chỗ duy nhất mô hình TRỪ: quyền hiệu lực của Guest = **đúng `GUEST_CELLS`** (6 ô đọc, hằng code ở [grants.py](../backend/app/core/authz/grants.py)), không nguồn nào cộng thêm — kể cả quyền nền. Ba lớp độc lập giữ ngoại lệ này: **trần** trong `authorize()` (§5.1), **hàng rào route** fail-closed `@guest_allowed` (§5.1a) và **phạm vi đọc** chỉ hồ sơ mình tham gia (§4.2). Guest đứng riêng (không kiêm mã nào) và chỉ được xếp làm đồng tác giả / thành viên đội triển khai Ý tưởng.

**Vai trò theo chức trách = vai trò trong NHÓM, không phải role gán tay.** «Trưởng Ban», «Thư ký HĐ SKCT», «Uỷ viên HĐ Nhiệm vụ», «TGĐ»… là một dòng `user_group_roles` (hoặc `record_assignees`), cấp/thu bằng đúng thao tác nhân sự có thật. Không có bảng ảnh chiếu, không có nút «đồng bộ», không có CLI backfill.

- **Một guard duy nhất** ở router: `require_permission("resource:action")` ([deps.py](../backend/app/api/deps.py)). Mã ô dùng **dấu hai chấm**; dạng `resource, action` hai tham số của v6 đã chết.
- **Một điểm quyết định**: `authorize(db, user, permission="resource:action", target=…)` ([core/authz/decision.py](../backend/app/core/authz/decision.py)) — §5.
- FE nhận `permissions` là **mảng mã phẳng** (`["proposals:read", …]`) từ login + `/auth/me`, gate UI bằng `can(perms, "resource:action")`; **không** hardcode ma trận, **không** suy quyền từ vai trò.

### 1a. Cây module `core/authz/` — 7 file, một chiều

```
vocabulary  ←  grants  ←  catalog  ←  cache  ←  decision
                             ↑          ↑        ↑
                          labels     resolver ───┘
```

`vocabulary.py` là **đáy**: nó không import gì trong `app/`. Mọi file khác đi xuống, không có chiều ngược — đó là thứ cho phép gỡ trọn v6 ở Plan 4 mà không kéo sập v7.

---

## 2. Từ vựng: 17 loại nhóm × 9 mã vai trò = 31 cặp hợp lệ

`GroupRoleKey = (GroupType, GroupRoleCode)`. Chỉ 31 cặp hợp lệ (`VALID_GROUP_ROLES`, [core/authz/vocabulary.py](../backend/app/core/authz/vocabulary.py)) — cặp ngoài danh sách là lỗi khai báo, không phải «vai trò chưa dùng». Bảng `group_roles` có **33 hàng**: 31 cặp trên + 2 vai trò `TASK_TEAM` khai riêng (§7a).

| `GroupType` | Nhóm | Neo (§5.2) | Satellite | Vai trò hợp lệ |
|---|---|---|---|---|
| `FUNCTIONAL_DEPT` | Ban chức năng | dept | `departments` | HEAD, DEPUTY, SECRETARY, DEPUTY_SECRETARY |
| `TEAM` | Phòng | dept | `departments` | HEAD, DEPUTY |
| `SUBSIDIARY` | Đơn vị (Bộ phận cấp 2 dưới gốc Tổng công ty, ngang CQTCT) | dept | `departments` | HEAD, DEPUTY, SECRETARY, DEPUTY_SECRETARY |
| `HEADQUARTERS` | Cơ quan Tổng công ty | dept | `departments` | *(không vai trò — node chứa các Ban)* |
| `CORPORATION` | Tổng công ty ([ADR-0018](adr/0018-goc-cay-tong-cong-ty.md)) | dept | `departments` | *(không vai trò — gốc cây)* |
| `PROJECT_BOARD` | Ban dự án (MỘT node cấp 2, ngang CQTCT và Đơn vị) | dept | `departments` | *(không vai trò — chỉ là chỗ nêu Ý tưởng, không ai thuộc; xem [single-tenant-scopes §5a](features/single-tenant-scopes.md))* |
| `COUNCIL_CS` | Hội đồng SKCT (per scope) | scope | `councils` | CHAIR, DEPUTY_CHAIR, SECRETARY, MEMBER |
| `COUNCIL_KHCN` | Hội đồng KHCN (apex TCT) | none | `councils` | CHAIR, DEPUTY_CHAIR, SECRETARY, MEMBER |
| `COUNCIL_TASK` | Hội đồng Nhiệm vụ (per record) | record | — | CHAIR, DEPUTY_CHAIR, SECRETARY, MEMBER |
| `FOCAL_POINT` | Bộ phận đầu mối | none | — | CHAIR, SECRETARY, MEMBER |
| `EXEC_BOARD` | Ban Tổng giám đốc | none | `departments` | TGD, PTGD |
| `BOARD_OF_DIRECTORS` | Hội đồng Quản trị (từ 2026-10-28, trước là Ban chức năng) | none | `departments` | CHAIR («Chủ tịch HĐQT»; người 0 chức danh hiện «Thành viên») |
| `SUPERVISORY_BOARD` | Ban Kiểm soát (từ 2026-10-28, trước là Ban chức năng) | none | `departments` | HEAD («Trưởng Ban Kiểm soát»; 0 chức danh hiện «Kiểm soát viên») |
| `REWARD_DESK` | Đầu mối khen thưởng (dưới Ban QTNL) | none | `departments` | HEAD |
| `AUTHORITY_AIDE` | Thư ký riêng của NCTQ | authority | — | SECRETARY |
| `OVERSIGHT` | Nhóm giám sát / rà soát | none | — | *(vai trò do ADMIN TẠO lúc chạy — §8)* |
| `TASK_TEAM` | Đội triển khai Nhiệm vụ (per record) | record | — | *(2 vai trò cấu trúc — §7a)* |

**Đã GỠ 2026-08-17: `OBSERVER` (Quan sát viên) và `STANDING_SECRETARY` (Thư ký thường trực)** — hai chức danh này không tồn tại ngoài đời. Hệ quả duy nhất đáng nhớ:

- Một hàng roster nay được phép **KHÔNG có vai trò trục 1**. Chủ tịch / Phó Chủ tịch chỉ mang chức danh trục 2 (`title_code`), và `member_role` của họ là `None` — trước đây phải mượn `OBSERVER` cho đủ cột `NOT NULL` của `council_members` (bảng đã drop ở v7, nên `None` giờ nói thẳng được điều đó). Họ vẫn CHẤM điểm nhờ chính ghế `CHAIR`/`DEPUTY_CHAIR` (`COUNCIL_SCORER_CODES`, từ 2026-10-29) — điền `MEMBER` vào thay chỉ làm Chủ tịch bị đếm thêm là Ủy viên.
- `COUNCIL_SECRETARY_CODES` còn **đúng một mã** nhưng vẫn là `frozenset`: 6 nơi hỏi «ai là Thư ký HĐ» đọc qua nó, và giữ nguyên hình dạng tập hợp là giữ nguyên chỗ để thêm mã sau này mà không phải sửa lại 6 chỗ. Có test khoá (`test_council_secretary_codes_locked.py`).

**Nhãn tiếng Việt** ở `GROUP_TYPE_LABELS` / `GROUP_ROLE_LABELS` / `ANCHOR_LABELS` — BE dựng nhãn, FE không tự ghép chuỗi.

### 2a. Satellite: PK = FK — `departments.id === groups.id === councils.id`

Mỗi Ban/Phòng/Đơn vị/Hội đồng vừa là một hàng `groups` (mang tư cách + neo) vừa là một hàng ở bảng nghiệp vụ của nó, và **hai hàng dùng CHUNG khoá chính**. Không có cột `group_id` nào cả.

| Hệ quả | Nghĩa |
|---|---|
| Không cần tra cứu | `/admin/groups?group=<department_id>` mở đúng Ban đó; `read_clause` biết Bộ phận của một vai trò bằng `LEFT JOIN departments d ON d.id = g.id` |
| **Thứ tự ghi bắt buộc** | `groups` **TRƯỚC** satellite. Ngược lại là FK bắn — seeder/migration nào tạo Ban trước khi tạo nhóm sẽ chết |
| Xoá mềm một cửa | `groups.deleted_at` + `groups.is_active` lọc ở **mọi** câu đọc tư cách (`resolver._MEMBERSHIP_SQL`) |

`group_types.satellite` là cột khai bảng vệ tinh; ràng buộc `ck_group_types_record_no_satellite` chặn loại nhóm neo `record` mang satellite (HĐ Nhiệm vụ / đội triển khai sinh-rồi-tan, không có hàng `groups`).

### 2b. Hai bảng tư cách — nguồn của `HeldRole`

`held_roles(db, user)` ([core/authz/resolver.py](../backend/app/core/authz/resolver.py)) đọc **đúng hai** câu SQL, không có nguồn thứ ba:

| Bảng | Nhóm | Neo mang theo |
|---|---|---|
| `user_group_roles` | THƯỜNG TRỰC (Ban/Phòng/Đơn vị · HĐ SKCT/KHCN · BPĐM · Ban TGĐ · HĐQT · Ban Kiểm soát · Khen thưởng · Thư ký riêng NCTQ) | `group_id`, `scope_id`, `department_id`, `authority_user_id` |
| `record_assignees` | THEO HỒ SƠ (HĐ Nhiệm vụ · đội lập hồ sơ · đội kế hoạch) | `record_type`, `record_id`, **`context`** |

`held_roles_cached` cache **trên object User** → một request đúng một lượt đọc. Thêm một nguồn nghĩa là thêm nhánh ở đây **VÀ** ở `_SOURCE_TABLE_CACHES` cuối file; thiếu vế sau thì cache trả tư cách cũ ngay trong request vừa ghi.

⚠️ **`context` là cột phân biệt ba đội trên CÙNG một hồ sơ**: `COUNCIL` (HĐ Nhiệm vụ) · `DOSSIER` (đội lập hồ sơ) · `PLAN` (đội kế hoạch). Mọi câu đọc/ghi `record_assignees` phải lọc `context` ở **cả hai vế** — quên là ghi nhánh này dọn mất nhánh kia.

---

## 3. Quyền NỀN (26 ô) — mọi tài khoản active

`BASELINE_GRANTS` seed vào cột `permissions.is_baseline`; không tắt được ở ma trận, và là lý do `member` không cần dòng nào trong `system_role_permissions`. **Trừ Guest**: trần Guest đứng trước nhánh nền (§5.1) nên Guest không có ô nền nào.

| Resource | Actions |
|---|---|
| `proposals` | read, create, update_own, resubmit, submit_report |
| `tasks` | read, create, update_own, delete_own |
| `implementations` | read, edit_plan, submit_plan |
| `comments` | read, create, update_own, delete_own |
| `attachments` | read, create, delete |
| `knowledge_library`, `departments`, `domains`, `council_assignments`, `dashboard` | read |
| `notifications` | read, update |

⚠️ Ô nền thuộc lớp WORKFLOW (§5.3) chỉ hiệu lực **trên hồ sơ của chính mình** — `authorize` kiểm `target.created_by == user.id`. Hồ sơ người khác thì rơi xuống nhánh vai trò nhóm. Ô READ/UTILITY qua thẳng (phạm vi DÒNG do `read_clause` lọc — §4).

---

## 4. Phạm vi đọc (row-scope) — `read_clause` là nguồn duy nhất

`read_clause(db, user, Proposal|Task)` ([core/read_scope.py](../backend/app/core/read_scope.py)) trả về **điều kiện WHERE**, không phải nhãn. Mọi danh sách/đếm/biểu đồ đi qua nó.

| Tư cách | Đọc được |
|---|---|
| `admin` | tất cả (`None` = không thêm WHERE) |
| `COUNCIL_KHCN` (mọi vai trò), `REWARD_DESK`, `EXEC_BOARD` (từ 2026-09-29), `BOARD_OF_DIRECTORS` (Chủ tịch HĐQT, từ 2026-10-28) | **toàn bộ Ý tưởng** (`PROPOSAL_ALL_BODIES`) |
| `COUNCIL_KHCN`, `FOCAL_POINT`, `EXEC_BOARD`, `BOARD_OF_DIRECTORS`, `AUTHORITY_AIDE` | **toàn bộ Nhiệm vụ KHCN** (`TASK_ALL_BODIES`) |
| Vai trò HEAD của Bộ phận **hub** (Ban SK/NCPT) | toàn bộ Ý tưởng |
| Vai trò Bộ phận khác (HEAD/DEPUTY/SECRETARY/DEPUTY_SECRETARY) | hồ sơ có `department_id` **hoặc** `lead_department_id` trong **cây con** Bộ phận của vai trò |
| `COUNCIL_CS/SECRETARY` của phạm vi `HQ` | **toàn bộ Ý tưởng** — giám sát, chỉ ĐỌC (KT-31); thao tác vẫn neo đúng phạm vi hồ sơ (§5.2) |
| `COUNCIL_CS/*` khác | hồ sơ thuộc **đúng `scope_id`** của hội đồng đó |
| `COUNCIL_TASK/*` | đúng hồ sơ mình là uỷ viên (`record_id`) |
| Không vai trò nào | hồ sơ của chính mình + hồ sơ mình là thành viên nhóm triển khai (+ Nhiệm vụ do Bộ phận mình chủ trì) |

- **Nháp (`DRAFT`) chỉ chủ nhân + admin thấy** — luật riêng ở [`_draft_gate.py`](../backend/app/services/_draft_gate.py), nằm NGOÀI `read_clause` ([draft-mode.md](features/draft-mode.md)).
- ⚠️ `group_type_code` là **chuỗi thô** từ DB: so bằng `==` chứ **không** `is GroupType.X` — `is` với StrEnum luôn False và mất sạch nhánh phạm vi mà không lỗi.
- `view_scope_from_seats()` chỉ dựng **nhãn** `all`/`department`/`own` để TRÌNH BÀY; đừng gate bằng nhãn.
- Row-scope là trục riêng, KHÔNG đưa vào ma trận quyền (anti-pattern: trộn visibility với action permission).

### 4.1 Danh sách mở, chi tiết phân tầng (`access_level`, 2026-08-28)

Danh sách Ý tưởng và Nhiệm vụ **mở cho mọi tài khoản active**. Cái phân tầng là TRANG CHI TIẾT:

| `access_level` | Ai | Payload |
|---|---|---|
| `full` | admin ∪ hồ sơ **đã đi hết luồng** ∪ người «trong luồng» của chính hồ sơ đó | đủ, mọi tab |
| `overview` | phần còn lại | rút gọn đúng bằng tab Tổng quan, FE ẩn các tab sau |

Luật ở [`services/record_access.py`](../backend/app/services/record_access.py):

- **«Trong luồng» KHÔNG khai lại** — nó chính là `read_clause`. Khai bản thứ hai là tự tạo hai sự
  thật lệch nhau.
- **«Đi hết luồng» đọc từ cột chốt của mỗi miền, KHÔNG suy từ status**: Ý tưởng là `completed_at`
  (do `refresh_completion` ghi), Nhiệm vụ là `CLOSED`. Trạng thái TRƯỢT terminal (`REJECTED_AT_*`,
  `NOT_APPROVED`) **cố ý không tính là xong** — hồ sơ trượt không phải tri thức để mở ra.
- **Nhánh «đã đi hết luồng» nằm ở luật ĐỌC, KHÔNG ở `read_clause`.** Ba biến thể trong
  [`proposal_visibility.py`](../backend/app/services/proposal_visibility.py) + `can_read_task` +
  `_can_view_bulk` đều có nhánh này; `read_clause` thì không. `read_clause` là "phạm vi THUỘC VỀ",
  dùng cho dashboard và thống kê — nới ra sẽ làm mọi con số «của tôi / của phòng tôi» phình theo.
- **Endpoint PHỤ vẫn 403 ở mức `overview`** (`require_full_access`): lớp khả thi, vòng chấm, tệp,
  bình luận, lịch sử. Không thì FE giấu tab mà API vẫn trả đủ dữ liệu — tức là chỉ giấu ở lớp
  trình bày.
- **Draft-gate đứng TRƯỚC**: nháp của người khác vẫn 404 (không phải 403 `overview`).
- **Nhánh đọc cho Thư ký riêng chấm hộ** cũng nằm ở luật ĐỌC chứ không ở `read_clause`, và `AUTHORITY_AIDE` KHÔNG vào `PROPOSAL_ALL_BODIES`: thư ký lên `full` chỉ khi hồ sơ đang ở `CS_EVALUATING`/`TCT_EVALUATING` và có phiếu của lãnh đạo mà họ chấm hộ được; vòng chốt xong thì về `overview`. Luật ở `_proxy_scoring.py`, cắm vào cùng các cửa đọc với nhánh «đã đi hết luồng» (thêm `record_access.detail_access`).
- Redaction là **whitelist** (`_OVERVIEW_FIELDS`): thêm field mới mà quên khai thì nó bị GIẤU —
  hướng an toàn. ⚠️ Field nào đã có ở `ProposalListItem` thì **phải** có trong whitelist, không thì
  badge nhìn thấy ở danh sách biến mất khi bấm vào.
- Guest là ngoại lệ của cả mục này: danh sách không mở, không có mức `overview` (§4.2).

### 4.2 Guest — chỉ hồ sơ mình tham gia, ngoài luồng là 404

Guest giữ 0 vai trò nhóm nên `read_clause` của Guest tự rút về nhánh danh tính (đồng tác giả ∪ đội
triển khai) — **`read_clause` không có nhánh Guest**. Ba chỗ chặn thêm, đều NGOÀI `read_clause`:

1. **Danh sách** `proposal_service.get_list`: Guest → AND `read_clause` (cùng draft-gate; count chung
   điều kiện).
2. **Nhánh «đã đi hết luồng» TẮT với Guest** ở cả 3 biến thể `proposal_visibility.py` và
   `record_access.detail_access` — tri thức chung là của người trong công ty.
3. **Hồ sơ không tham gia (không phải nháp) → 404 `PROPOSAL_NOT_FOUND`**, không `overview` — ở trang
   chi tiết VÀ mọi endpoint phụ (lịch sử, tệp, kế hoạch, `report-consensus` kể cả approve/reject, lớp
   khả thi, bình luận + stream). Id tuần tự nên 403 là kênh dò tồn tại; người nội bộ vẫn 403 như cũ.

**Nhiệm vụ ĐÓNG hẳn với Guest ở luật đọc**, kể cả `CLOSED` và kể cả khi `department_id` (tài khoản
chuyển sang Guest giữ nguyên) trùng Bộ phận chủ trì: `can_read_task`, `_can_view_bulk`,
`viewable_task_ids_for_actor`, `detail_access` (Task → `overview`, `get_task_for_detail` 404). Hàng rào
route không đủ vì @mention, ô gợi ý `/mentionable` và thông báo trả lời bình luận hỏi luật đọc THAY cho
một người khác. Cùng lý do, thông báo trả lời gửi tác giả bình luận cha là Guest chỉ khi Guest còn đọc
được hồ sơ, và thẻ tóm tắt Ý tưởng ở hộp thư của Guest là `null` với hồ sơ họ không còn đọc được.

Dashboard, Thư viện, Vinh danh, Kỳ họp… không sửa riêng: hàng rào route (§5.1a) và trần (§5.1) chặn
trước khi tới luật đọc.

---

## 5. Một điểm quyết định: `authorize()`

### 5.1 Thứ tự luật

```
admin floor  →  TRẦN GUEST  →  quyền NỀN  →  ma trận vai trò HỆ THỐNG  →  vai trò NHÓM + neo
```

Thứ tự **là nghiệp vụ**, không phải tối ưu: đảo nhánh nền lên trên sàn admin thì admin mất sàn; hạ trần Guest xuống dưới nhánh nền thì Guest có lại 26 ô nền; đảo vai trò nhóm lên trên nhánh nền thì một Trưởng Ban hết nộp được ý tưởng của chính mình khi hồ sơ nằm ngoài Ban.

**Trần Guest** đối xứng sàn admin: Guest được đúng `GUEST_CELLS` — `proposals:read`, `implementations:read`, `attachments:read`, `comments:read`, `notifications:read`, `notifications:update` — rồi **dừng**, không xuống nền / ma trận / vai trò nhóm, kể cả khi dữ liệu bẩn để sót một ghế. `permissions_from_roles` (payload `/auth/me`) trả đúng tập này. Trần là hằng code: `guest` không có cột ở ma trận «Phân quyền» và API ma trận từ chối ghi cho `guest`. Bỏ phiếu đồng thuận không cần ô — quyền đến từ phiếu được giao.

| `Decision.reason` | Nghĩa |
|---|---|
| `admin_floor` | user giữ vai trò hệ thống `admin` — không đọc ma trận, không khoá được |
| `guest_ceiling` | user giữ `guest` và ô nằm trong `GUEST_CELLS` |
| `deny_guest` | user giữ `guest`, ô ngoài `GUEST_CELLS` — dừng ngay |
| `baseline` | ô quyền nền; nếu là WORKFLOW thì record phải của chính mình |
| `system_matrix` | một vai trò HỆ THỐNG của user có ô đó trong snapshot DB |
| `group_role` | một vai trò NHÓM của user có ô đó, và thoả neo nếu đang ở object-mode |
| `deny_anchor` | CÓ vai trò cấp ô đó nhưng target nằm ngoài địa hạt của **mọi** vai trò |
| `deny_no_grant` | không nguồn nào cấp ô đó |

- **`target=None` = router-mode**: chỉ xét «có ô hay không» — đúng vai của `require_permission`.
- **Truyền `target` = object-mode**: có ô rồi còn phải nằm trong địa hạt. Service gọi `authorize_or_raise(...)` để tự chọn mã lỗi + câu tiếng Việt của họ lỗi mình.
- Mọi lần chặn ghi một dòng `authz.deny` ở logger **`app.authz`** với payload có cấu trúc (`user_id`, `system_roles`, **`group_roles`**, `permission`, `reason`, `path`) — thiếu `group_roles` thì deny-theo-neo đọc ra y như deny-thiếu-quyền.
- `granted_permissions()` (payload `/auth/me`) **cố ý KHÔNG xét neo** — nó trả lời «user này làm được gì» cho MÀN HÌNH. Cờ bật/tắt nút từng hồ sơ đi `granted_actions()` (CÓ neo). Hai cửa khác nhau có chủ đích, đừng «sửa cho khớp».

### 5.1a Hàng rào route Guest — `@guest_allowed`, fail-closed

Trần chỉ chặn được endpoint CÓ gọi `authorize`; khoảng 17 endpoint chỉ đòi đăng nhập (vd `/users/active` trả danh bạ nhân sự). Vì thế Guest còn qua một hàng rào ở **hai cửa dựng user** ([api/guest_fence.py](../backend/app/api/guest_fence.py)): `get_current_active_user` (mọi route Bearer, chạy TRƯỚC kiểm quyền) và `get_sse_user` (mọi route SSE). Endpoint không mang dấu `@guest_allowed` → 403 `PERMISSION_DENIED` + `authz.deny` reason `deny_guest_route`.

- Khoá theo **hàm endpoint** (`request.scope["endpoint"]`), không theo chuỗi đường dẫn — endpoint thêm sau mà không có dấu tự ĐÓNG với Guest.
- `tests/test_guest_fence.py` khoá hai chiều: tập route mang dấu khớp `EXPECTED_GUEST_ROUTES` (mở cửa mới = một dòng diff để review), và gọi mọi route Bearer không dấu bằng Guest phải ra 403.
- Danh sách route mở: [guest-role.md §2.2](features/guest-role.md).

### 5.2 Neo — địa hạt của vai trò

Neo là thuộc tính của **LOẠI NHÓM**, đọc từ `group_types.anchor_kind` qua cache (không phải hằng trong code):

| Neo | Điều kiện thoả |
|---|---|
| `dept` | Bộ phận của target (`department_id` **hoặc** `lead_department_id`) nằm trong **cây con** Bộ phận của vai trò |
| `scope` | `role.scope_id == target.scope_id` |
| `record` | `role.record_id == target.id` **VÀ** `role.context == spec.context` — xem dưới |
| `authority` | Sếp mà Thư ký đang phục vụ **đang giữ lượt** trên hồ sơ (`task_advisory_service.open_authority_ids`); resource ≠ `tasks` → fail-closed |
| `none` | Vai trò toàn TCT (HĐ KHCN, BPĐM, Ban TGĐ, HĐQT, Ban Kiểm soát, Khen thưởng, Giám sát) — không neo |

⚠️ **Neo `scope` KHÔNG có ngoại lệ HQ.** 6 bước cấp Cơ sở (mở/chốt vòng chấm, yêu cầu bổ sung,
từ chối báo cáo, duyệt/trả lại khen thưởng) và cửa tệp tờ trình đề cử gác bằng
[`_scope.is_scope_secretary`](../backend/app/services/_scope.py) — cùng luật «đúng `scope_id`»,
thêm vế phạm vi còn bật. Thư ký phạm vi `HQ` đọc được hồ sơ phạm vi khác (§4) nhưng **không thao
tác** — quyết định D6 «CQTCT giám sát, không thao tác» (KT-31). FE không đoán theo ghế: chi tiết Ý
tưởng trả cờ `viewer_is_scope_secretary` tính bằng đúng hàm này (`actsAsCsSecretary` ở FE).

⚠️ **Neo `record` so HAI vế.** Cùng một `record_id` có tới ba đội (`COUNCIL` · `DOSSIER` · `PLAN`), nên chỉ so `record_id` là người Thực hiện Kế hoạch ký được cả ba cửa Hồ sơ và bốn mắt biến mất im lặng. Vế thứ hai là `context`, và **`context` là thuộc tính của Ô** (`_RECORD_CONTEXT` ở [catalog.py](../backend/app/core/authz/catalog.py)), KHÔNG phải tham số của lời gọi — nhờ đó không call-site nào để quên truyền. Ô WORKFLOW được vai trò neo `record` cấp mà chưa khai context → **deny** (fail-closed có chủ đích).

| Ô | `context` |
|---|---|
| `tasks:appraise` · `tasks:appraise_vote` · `tasks:close_acceptance` · `tasks:score_award` · `tasks:conclude_award_review` | `COUNCIL` |
| `tasks:execute_dossier` · `tasks:check_dossier` | `DOSSIER` |

`context` **không có cột trong bảng `permissions`** — nó sống trong code vì nó là luật cấu trúc, không phải chính sách admin chỉnh được.

### 5.3 Ba lớp hành động — 81 ô catalog / 20 resource

| Lớp | Số ô | Ý nghĩa |
|---|:-:|---|
| `read` | 6 | Chỉ đọc — phạm vi dòng do `read_clause` lo |
| `utility` | 23 | Tiện ích/tra cứu, không đổi trạng thái hồ sơ (picker, danh mục, quản trị) |
| `workflow` | 52 | Đổi trạng thái/ghi nhận nghiệp vụ → **bắt buộc** có neo khi ở object-mode |

Trục thứ hai — `permissions.kind`: **BUSINESS 71** (ô nghiệp vụ, ma trận vai trò nhóm) · **SYSTEM 10** (ô quản trị, ma trận vai trò hệ thống). Trục thứ ba: `is_baseline` **26** ô (§3), `is_delegable` **6** ô.

Ba cổng khoá 2 chiều, thêm ô mà quên khai một trục là **đỏ ngay**, không sinh «ô không ai neo»:

| Cổng | Khoá gì |
|---|---|
| `tests/test_authz_catalog_v7.py` | mọi ô có lớp + có `kind`; ô neo `record` có `context` |
| `tests/test_workflow_gate_v7.py` | mọi ô WORKFLOW có **đúng một** cửa ở `STEP_PERMISSION` ([workflow_gate.py](../backend/app/services/workflow_gate.py)) và ngược lại |
| `tests/test_rbac_catalog_enforcement.py` | mọi ô catalog có điểm chặn THẬT trong `app/` (quét AST), và mọi ô WORKFLOW xếp dứt khoát vào object-mode **hoặc** `ROUTER_MODE_WORKFLOW` kèm lý do |

---

## 6. Vòng đời tư cách: cấp/thu ở đâu, hệ quả gì

**Nguyên tắc**: quyền đổi khi và chỉ khi **tư cách** đổi.

### 6a. Nhóm thường trực — `/admin/groups` là cửa xếp người DUY NHẤT

v6 rải việc xếp người ở `/admin/seats` + `/admin/councils` + form user; v7 gom về một cụm:

| Endpoint | Việc |
|---|---|
| `GET /admin/groups` | Cây nhóm (cắt theo quyền người xem) |
| `GET /admin/groups/{id}` · `…/candidates` | Chi tiết + danh sách người xếp được |
| `POST /admin/groups/{id}/members` | Xếp người vào nhóm |
| `PATCH /admin/groups/{id}/members/{user_id}` | Đổi vai trò trong nhóm |
| `DELETE /admin/groups/{id}/members/{user_id}` | Gỡ khỏi nhóm |

**Gate KHÔNG đồng nhất theo loại nhóm, có chủ ý** (`GROUP_TYPE_PERMISSION`): Ban/Phòng/Đơn vị + Ban Kiểm soát → `departments:manage`; hội đồng + BPĐM + Khen thưởng → `councils:manage`; **Ban TGĐ → `users:manage`** vì xếp ghế đó là mở `tasks:approve`, đổi cho «đều» là admin-hội-đồng tự bổ nhiệm được Tổng giám đốc. **HĐQT cũng → `users:manage`** (từ 2026-10-28): Chủ tịch HĐQT đọc toàn bộ Ý tưởng + Nhiệm vụ (§4). Cửa vào nhận **bất kỳ** quyền quản trị nào rồi **cắt lại** theo từng loại nhóm — thiếu bước cắt là biến endpoint tổng hợp thành cửa sau.

Nhóm `AUTHORITY_AIDE` **đã rời cây hẳn** (2026-08-15). Mỗi NCTQ một nhóm nên nhánh cũ dài bằng số NCTQ, toàn nhóm một người mà admin không sửa được tại chỗ. Nay Thư ký riêng cấu hình ngay **trên DÒNG của NCTQ trong node Ban TGĐ** — cùng gate `users:manage`, không mở thêm cửa nào; quan hệ vẫn bật/tắt theo vai trò Ban TGĐ của SẾP (`refresh_authority_aides`). Trang chi tiết `/admin/users/<id>` giữ khối «Thư ký riêng» ở dạng **chỉ đọc** kèm link chỉ đường: hai cửa ghi cho cùng một quan hệ thì cửa nào cũng tưởng mình là cửa chính.

Loại nhóm read-only còn lại là hai node CHỨA `CONTAINER_TYPES` — `CORPORATION` (gốc) và `HEADQUARTERS` — `roles_for()` trả rỗng nên không có vai trò nào để mà xếp. `manageable` là thuộc tính của **NODE** chứ không của nhánh: khối `HQ` trộn 10 loại, node cha đọc-thôi mà node con xếp được người.

**Hệ quả bắt buộc khi GỠ:** thu quyền hiệu lực ngay với request kế tiếp, nhưng access token đang phát hành còn sống tới 15′ → cửa gỡ gọi `revoke_all_user_tokens` (đăng xuất mọi phiên). **Xếp** thì KHÔNG đụng phiên (thêm quyền không phải rủi ro). Dialog FE có thao tác gỡ phải nói rõ «…và đăng xuất khỏi mọi phiên».

**Guard vòng đời tài khoản** (`user_service`): xoá/khoá tài khoản còn giữ vai trò → **422** nêu ĐÍCH DANH từng vai trò để admin gỡ một lượt (soft-delete là `UPDATE` nên FK không bao giờ bắn — không có guard này thì tư cách thành **ma** mà UI đã lọc `deleted_at` nên admin không thấy đường gỡ). Chuyển Bộ phận làm vai trò hết hợp lệ → **422**; chặn chứ KHÔNG tự gỡ. Tạo đơn vị kéo Trưởng mới về đơn vị vừa dựng cũng là một lần chuyển nên đi cùng cửa `assert_department_change_allowed` (KT-23: trước đó Trưởng nơi khác bị kéo đi rồi nổ `23514` lúc COMMIT).

⚠️ **Trigger DB** `validate_department_seat_integrity` (baseline `001`, constraint trigger **DEFERRED**) đòi mỗi Ban/Phòng đang hoạt động có ĐÚNG một vai trò HEAD do người còn sống, đang hoạt động, thuộc chính nó giữ (Luật 1). Đơn vị được để trống ghế HEAD (chưa onboard ai), nhưng ghế đang mở cũng phải do người như thế giữ (Luật 2, KT-23) — test `test_org_type_sets.py` khoá hai danh sách loại này với `HEAD_REQUIRED_TYPES`. Trigger bắn lúc **COMMIT** chứ không phải `flush()` → seed/test sai thứ tự vẫn xanh tới tận commit rồi nổ `23514`.

### 6b. Tư cách theo hồ sơ — không phải việc của admin

`record_assignees` sinh/tan theo nghiệp vụ, qua cửa ghi duy nhất [`record_assignee_service`](../backend/app/services/record_assignee_service.py):

| Cửa | Ghi gì |
|---|---|
| `set_task_council(task_id, desired=…)` | Roster HĐ Nhiệm vụ (`COUNCIL_TASK`, context `COUNCIL`) |
| `set_task_team(task_id, stage, desired=…)` | Đội triển khai (`TASK_TEAM`, context `DOSSIER` \| `PLAN`) |

`task_assignments.stage` **chính là** `record_assignees.context`, và `task_assignments.role` (`EXECUTOR`/`CHECKER`) **chính là** mã vai trò `TASK_TEAM` — 1:1 cả hai trục, nên không có bảng ánh xạ nào.

**Hiện ra sao:** chức danh của đội triển khai dựng nhãn ở `role_labels` theo context — «Người thực hiện Kế hoạch triển khai PLG-26-001», «Người kiểm tra Hồ sơ Nhiệm vụ MON-26-001» (cùng mã `EXECUTOR` ở hai giai đoạn là hai việc, nhãn trùng là hai chip y hệt nhau); panel «Quyền hiệu lực» gộp theo mã như HĐ Nhiệm vụ, kèm dòng nguồn. ⚠️ `EXECUTOR`/`CHECKER` nằm ngoài `GroupRoleCode`: code nào ép `role_code` của `HeldRole` về enum phải rẽ `TASK_TEAM` trước — quên là `ValueError`, tức 500 ở đăng nhập và `/auth/me` của mọi người được phân công.

### 6c. Vai trò phụ (DEPUTY / DEPUTY_SECRETARY)

| Vai trò | Nhãn UI | Nhóm có vai trò | Tư cách người giữ | Quyền |
|---|---|---|---|---|
| `DEPUTY` | Phó | `FUNCTIONAL_DEPT`, `TEAM`, `SUBSIDIARY` | Bộ phận đó **hoặc** một Phòng trực thuộc (Phó Ban kiêm Trưởng Phòng con) | Ban/Đơn vị: **đúng 1 ô** `proposals:lead_review_report` (Lãnh đạo BPCT duyệt báo cáo triển khai); `TEAM/DEPUTY` **0 ô**. Ngoài ra chỉ đọc theo cây con, không ký thay |
| `DEPUTY_SECRETARY` | Thư ký phụ | `FUNCTIONAL_DEPT`, `SUBSIDIARY` | Bộ phận đó **hoặc** một Phòng trực thuộc | Bằng `SECRETARY` |

Không giới hạn số người. **Chặn theo đúng loại vai trò**: đang giữ HEAD thì DEPUTY cùng Bộ phận là thừa → chặn. Nhưng **Trưởng kiêm Thư ký phụ là chuyện thật** (Chánh Văn phòng) — 2 vai trò khác loại, chặn cả cụm là chặn nhầm.

### 6d. Vai trò nào chấm lớp khả thi nào (`LAYER_SEAT`)

Vòng khả thi là **lớp động 5+2N** ([workflow-spec.md](workflow-spec.md)). Ai chấm lớp nào khai bằng VAI TRÒ NHÓM ở `LAYER_SEAT` ([core/feasibility_layers.py](../backend/app/core/feasibility_layers.py)):

| Lớp (`layer_key`) | Vai trò được chấm | Neo |
|---|---|---|
| `hdsk` (Lớp 1) | `COUNCIL_CS` × `COUNCIL_SECRETARY_CODES` (2 mã) | scope của hồ sơ |
| `truong_phong_rd` (Lớp 2) | `TEAM/HEAD` | tại Phòng `BAN_NCPT_NCPT` |
| `truong_ban_ncpt` (Lớp 3) | `FUNCTIONAL_DEPT/HEAD` | tại Ban `BAN_NCPT` |
| `thu_ky_bp` (Lớp 4) | `FUNCTIONAL_DEPT` \| `SUBSIDIARY` × `SECRETARY` \| `DEPUTY_SECRETARY` | Bộ phận chủ trì |
| `truong_bp` (Lớp 5) | `FUNCTIONAL_DEPT` \| `SUBSIDIARY` \| `TEAM` × `HEAD` | Bộ phận chủ trì |
| `thu_ky_bp_ph` / `truong_bp_ph` (lớp 6+) | như trên, phạm vi Ban **phối hợp** | Ban phối hợp đó |

Ô action duy nhất là `proposals:submit_feasibility_evaluation`; «lớp nào» do `LAYER_SEAT` + neo quyết → thêm Ban phối hợp KHÔNG phát sinh action mới, KHÔNG cần seed lại RBAC.

### 6e. Phân nhiệm (SoD)

`SOD_ROLE_CONFLICTS` ([grants.py](../backend/app/core/authz/grants.py) → bảng `group_role_conflicts`) khai cặp **VAI TRÒ** một người không được kiêm. Cặp hiện có: `REWARD_DESK/HEAD` (**nhập** khen thưởng CS) × `COUNCIL_CS/SECRETARY` (**duyệt** khen thưởng CS) — kiêm cả hai là tự nhập tự duyệt. Chặn ở **cửa xếp người** (`/admin/groups`), và `/admin/users/:id` hiện cờ xung đột nếu dữ liệu cũ đã lệch. Hai câu chữ khác nhau có chủ đích: `sod_role_conflict_message` (đang CHẶN) vs `sod_role_conflict_report` (đã RỒI, bảo admin gỡ).

### 6f. Guest không giữ tư cách nào

Guest chỉ đứng ở hai ô không phải tư cách RBAC: đồng tác giả và thành viên đội triển khai **Ý tưởng**. Mọi cửa xếp người khác (nhóm thường trực, `record_assignees`, `task_assignments`, đội kế hoạch Nhiệm vụ) gọi `assert_no_guests` ([_guest_gate.py](../backend/app/services/_guest_gate.py)) → 422 `GUEST_NOT_ASSIGNABLE`; danh sách ứng viên lọc `non_guest_clause()`. Ngược lại, người còn ghế / tư cách / phân công / đội triển khai Nhiệm vụ / hồ sơ do mình tạo thì không thành Guest được (422 `GUEST_HAS_ASSIGNMENTS`), và `guest` kèm mã hệ thống khác → 422 `GUEST_ROLE_EXCLUSIVE`. Đổi vai trò hệ thống nào cũng `revoke_all_user_tokens`, nên gán hay gỡ `guest` đều đăng xuất mọi phiên của người đó.

---

## 7. Ma trận quyền theo vai trò nhóm (28/31 vai trò có ô · 149 ô)

> Đây là **default** (`GROUP_ROLE_GRANT_DEFAULTS` → seed `group_role_permissions`). Admin chỉnh runtime ở `/admin/permissions`.
> **3/31 vai trò cố ý 0 ô**: `TEAM/DEPUTY` (Phó Phòng chỉ đọc theo địa hạt, không ký thay) · `BOARD_OF_DIRECTORS/CHAIR`, `SUPERVISORY_BOARD/HEAD`.
> `FUNCTIONAL_DEPT/DEPUTY` · `SUBSIDIARY/DEPUTY` **hết 0 ô từ 2026-11-13**: đúng 1 ô `proposals:lead_review_report` — Trưởng hoặc MỘT Phó của Bộ phận chủ trì duyệt báo cáo triển khai trước Thư ký HĐ SKCT. Ô một mình quá rộng (neo `dept` quét cả cây con + `department_id`), nên cổng danh tính `lead_report_reviewer_ids` trong service (ghế ĐÚNG `lead_department_id`; Phó thuộc phía tác giả bị loại, Trưởng thì không — 2026-12-08) là BẮT BUỘC. Migration `009` đắp 4 ô ([ADR-0022](adr/0022-lanh-dao-bpct-duyet-bao-cao.md)).
> `COUNCIL_CS`/`COUNCIL_KHCN` × {CHAIR, DEPUTY_CHAIR} **hết 0 ô từ 2026-10-28** (`meetings:read` — chủ trì được mời họp thì phải mở được kỳ họp) và **CHẤM điểm từ 2026-10-29** (`cs_evaluations:create` / `tct_evaluations:create` — trừ Thư ký, mọi thành viên Hội đồng đều chấm; tập người xếp vào vòng là `COUNCIL_SCORER_CODES`). Seeder chỉ đắp ô cho mã quyền/vai trò MỚI (KT-12) nên môi trường đã có dữ liệu nhận 6 ô `meetings:read` qua migration dữ liệu `003` và 4 ô chấm qua `004`.
> Ba vai trò `SUBSIDIARY` × {HEAD, SECRETARY, DEPUTY_SECRETARY} **đã bật ô 2026-08-28** — sao y `FUNCTIONAL_DEPT` cùng vai ([ADR-0017](adr/0017-go-multi-tenant-chi-nhanh.md)); ghi chú «D2 — dự trữ, chưa bật» đã hết hiệu lực.

| Vai trò | Ô quyền (ngoài quyền nền) |
|---|---|
| `FUNCTIONAL_DEPT/HEAD`, `TEAM/HEAD`, `SUBSIDIARY/HEAD` | `proposals:submit_feasibility_evaluation` · `proposals:lead_review_report` (trừ `TEAM/HEAD`) · `tasks:{adjust_plan, approve_dossier, draft_dossier, manage_implementation, record_closure}` · `users:read_department` |
| `FUNCTIONAL_DEPT/{SECRETARY, DEPUTY_SECRETARY}`, `SUBSIDIARY/{SECRETARY, DEPUTY_SECRETARY}` | như trên, **trừ** `tasks:approve_dossier` (mắt thứ ba của luật bốn mắt chỉ là Trưởng), `proposals:lead_review_report` (chỉ Trưởng/Phó duyệt báo cáo triển khai) và `users:read_department` |
| `COUNCIL_CS/SECRETARY` | `proposals:{start_cs_evaluation, submit_feasibility_evaluation, conclude_cs, reject_report, request_report_supplement, approve_cs_reward}` · `meetings:{read, manage}` · `users:read_department` |
| `COUNCIL_CS/MEMBER` | `cs_evaluations:create` (chấm điểm cấp CS) · `meetings:read` |
| `COUNCIL_CS/{CHAIR, DEPUTY_CHAIR}` | `cs_evaluations:create` · `meetings:read` |
| `COUNCIL_KHCN/SECRETARY` | `proposals:{start_tct_evaluation, conclude_tct, record_tct_award}` · `meetings:{read, manage}` · `users:read_department` |
| `COUNCIL_KHCN/MEMBER` | `tct_evaluations:create` · `meetings:read` |
| `COUNCIL_KHCN/{CHAIR, DEPUTY_CHAIR}` | `tct_evaluations:create` · `meetings:read` |
| `COUNCIL_TASK/SECRETARY` | `tasks:{appraise, close_acceptance, conclude_award_review}` · `users:read_department` |
| `COUNCIL_TASK/{CHAIR, DEPUTY_CHAIR, MEMBER}` | `tasks:{appraise_vote, score_award}` · `users:read_department` |
| `FOCAL_POINT/MEMBER` | 15 ô `tasks:*` (appraise, classify, close_acceptance, close_task, conclude_award_review, decline_award, forward_assignment, grant_award, post_audit, propose_award, record_closure, review_plan_adjustment, score_award, sign_contract, validate_dossier) · `users:read_department` |
| `FOCAL_POINT/SECRETARY` | như MEMBER **+** `tasks:propose_council` |
| `FOCAL_POINT/CHAIR` | như MEMBER **+** `tasks:review_council` |
| `EXEC_BOARD/TGD` | `tasks:{approve, approve_assignment, review_plan_adjustment}` · `users:read_department` |
| `EXEC_BOARD/PTGD` | **giống hệt** TGD (2026-08-17 — `recognize_award` gỡ hẳn, chỗ khác nhau duy nhất giữa 2 ghế biến mất theo) |
| `REWARD_DESK/HEAD` | `proposals:record_cs_reward` (**nhập** khen thưởng CS) · `users:read_department` |
| `AUTHORITY_AIDE/SECRETARY` | `tasks:advise` (ý kiến tham mưu, **không chặn** NCTQ ký) · `cs_evaluations:proxy_submit` · `tct_evaluations:proxy_submit` (**chấm hộ** lãnh đạo ở Hội đồng, xem ghi chú dưới) · `users:read_department` |

Ghi chú nghiệp vụ:

- **Khen thưởng cấp Cơ sở đi 2 bước**: `record_cs_reward` (**Trưởng** Ban QTNL nhập, neo `none` nên không ràng buộc scope) → `approve_cs_reward` (Thư ký HĐ SKCT duyệt/trả lại, neo `scope`). Chi tiết: [reward-approval-flow.md](features/reward-approval-flow.md).
- **Chấm hộ lãnh đạo** (`AUTHORITY_AIDE/SECRETARY`): hai ô `*_evaluations:proxy_submit` KHÔNG vào `CUSTOM_ASSIGNABLE` (quyền gắn với quan hệ sếp - thư ký, như `tasks:advise`) nhưng có cột trên ma trận `/admin/permissions` nên admin tắt được toàn hệ thống. Ô một mình chưa đủ: thư ký chỉ chấm hộ được khi `(thư ký, lãnh đạo)` là cặp hợp lệ ở `services/_proxy_scoring.py` (lãnh đạo còn ở Ban TGĐ, còn ghế chấm đúng cấp và ô chấm của ghế đó đang bật). Ô này gắn với router-mode `require_permission`, không qua object-mode; nhánh `authority` của `_anchor_satisfied` vẫn fail-closed với resource khác `tasks`. Chi tiết: [council-scoring.md §3.3](features/council-scoring.md), [ADR-0021](adr/0021-thu-ky-cham-ho-lanh-dao.md).
- Quyền quản trị (`users:manage`, `departments:manage`, `councils:manage`, `permissions:manage`, `storage:read`) **chỉ** vai trò hệ thống — không vai trò nhóm nào mang, kể cả Thư ký hội đồng.
- Ma trận `tasks:*` theo trạng thái + FMxx: [khcn-task-workflow.md](features/khcn-task-workflow.md).

### 7a. Hai ô `TASK_TEAM` — cấu trúc, KHÔNG lên ma trận admin

| Vai trò `TASK_TEAM` | Ô | Cửa |
|---|---|---|
| `EXECUTOR` | `tasks:execute_dossier` | `POST /tasks/{id}/dossier/submit-for-check` |
| `CHECKER` | `tasks:check_dossier` | `POST /tasks/{id}/dossier/check` |

Hai vai trò này khai ở `TASK_TEAM_GRANT_DEFAULTS` với khoá **chuỗi**, không phải `GroupRoleKey`: chúng không nằm trong `GroupRoleCode` nên cũng không nằm trong `VALID_GROUP_ROLES`, và vì cột ma trận dựng từ `ordered_group_roles()` nên chúng **không có cột**. Đó là điều mình muốn — **hai ô này CHÍNH LÀ hai mắt đầu của luật bốn mắt** (soạn ≠ kiểm), không phải chính sách admin chỉnh được: bỏ tick một ô là tắt bốn mắt mà nhật ký chỉ ghi «đã sửa ma trận». Cửa ghi `_apply_group_half` từ chối mọi vai trò ngoài `VALID_GROUP_ROLES` (**422**).

**Mỗi vai đúng MỘT ô** — gộp hai vai vào một ô là một người ký được hai bước liên tiếp.

**Mắt thứ ba — Phê duyệt — KHÔNG còn là một vai phân công** (2026-08-17, [ADR-0015](adr/0015-nhiem-vu-khcn-rut-gon-vong-giai-thuong.md)): người duyệt là **Trưởng Bộ phận chủ trì** theo cơ cấu, nên `tasks:approve_dossier` là ô của **vai trò nhóm** `FUNCTIONAL_DEPT/HEAD` · `TEAM/HEAD` (có cột trong ma trận), và `POST /tasks/{id}/dossier/approve` gate router bằng đúng ô đó. Bốn mắt vẫn đủ vì `assert_lead_head` chặn Trưởng nằm trong đội soạn/kiểm (**G1**: cửa phân công từ chối xếp Trưởng BPCT vào đội).

⚠️ Ô một mình **quá rộng**: `decision._target_dept_ids` quét CẢ `department_id` lẫn `lead_department_id` và khớp cây con của vai trò, nên một Trưởng Bộ phận bất kỳ có dính dáng đều lọt cửa router. `assert_lead_head` trong service là **cổng danh tính BẮT BUỘC**, không phải lớp phòng thủ thừa — gỡ nó là Trưởng Bộ phận khác duyệt được hồ sơ không phải của mình.

⚠️ Hai ô `TASK_TEAM` KHÁC `tasks:draft_dossier` / `tasks:validate_dossier`: hai ô kia là của **vai trò Bộ phận** — người ĐI PHÂN CÔNG. Đừng gộp hai họ.

---

## 8. Cache · Admin UI · vai trò tuỳ chỉnh

**Cache.** [core/authz/cache.py](../backend/app/core/authz/cache.py) giữ snapshot in-process của **bốn** thứ cùng một nhịp — ma trận vai trò nhóm, ma trận vai trò hệ thống, tập ô quyền nền, và `group_types` (loại nhóm neo theo gì) — keyed bởi row `rbac_cache_version`. Nạp lệch nhịp là có lúc ma trận mới đi với neo cũ, kiểu sai không ai đọc log ra được. Mỗi resolve gọi `ensure_fresh(db)` — câu soi version chạy tối đa MỘT lần mỗi session (request) cho tới câu ghi kế tiếp trong session đó (khoá `session.info`, rụng ở mọi câu không-SELECT, mọi flush và mọi rollback kể cả savepoint); admin ghi quyền → bump version → mọi worker reload ở request kế tiếp.

**Fail-closed hai nhịp**: nạp nguội lỗi (chưa có snapshot) → từ chối tất; làm mới lỗi mà đã có snapshot → GIỮ snapshot cũ + cảnh báo. JWT chỉ mang `sub`, quyền fetch tươi mỗi request → không có stale token. **KHÔNG có sàn admin ở cache** — sàn admin là quyết định của `decision.py`; nhét vào cache thì `roles_granting()` (fan-out thông báo, ma trận admin) sẽ nói dối.

**Admin UI** (IA đầy đủ: [admin-ia.md](features/admin-ia.md)) — 3 khối trả lời 3 câu khác nhau:

| Khối | Câu hỏi | Endpoint · gate |
|---|---|---|
| **Ma trận phân quyền** (`/admin/permissions`, 2 tab) | *Vai trò X làm được gì?* | `GET/PUT /admin/permissions/matrix` · `permissions:manage` |
| **Sơ đồ tổ chức** (`/admin/groups`) | *Ai đứng ở đâu?* | cụm `/admin/groups` · §6a |
| **Quyền hiệu lực** (`/admin/users/<id>`) | *Người Y làm được gì, và VÌ ĐÂU?* | `GET /users/{id}/effective-access` · `users:manage` |
| **Health hub** (nút trên Header) | *Cấu hình đang hỏng chỗ nào?* | `GET /admin/config-health` · một trong 4 quyền, lọc theo section |

- Ma trận chỉnh **QUYỀN của vai trò**; xếp/gỡ **NGƯỜI** thì qua `/admin/groups`. Hai việc khác nhau nên UI nói rõ.
- ~~**Xuất rà soát quyền** (`GET /admin/access-review/export`)~~ — **đã gỡ 2026-08-15** (endpoint + `access_review_service` + `build_effective_access_bulk`). Câu hỏi "ai đang có quyền gì" trả lời tại chỗ: panel Quyền hiệu lực cho từng người, ma trận Phân quyền cho từng vai trò, cột «Chức danh» lọc được ở bảng Thành viên cho cả danh sách.
- Form `/admin/users` chỉ tick `admin`/`member`/`guest`/vai trò tuỳ chỉnh. Tick «Khách (ngoài PTSC)» thì khoá các ô khác và Phòng/Ban thành không bắt buộc; ma trận Phân quyền không có cột `guest`.
- **Ba bộ lọc của tab Thành viên** (2026-08-15) đều drive SERVER, không lọc ở FE: «Bộ phận» (`department_id`, GỘP cả cây con — chọn một Ban thì ra cả người của Phòng trực thuộc) · «Quyền hệ thống» (`role`) · «Chức danh» (`group_role`). Danh mục Chức danh lấy ở `GET /admin/group-role-options` (**31 mục**, thuần từ vựng, không chạm DB) và khoá là **một** chuỗi `"LOẠI_NHÓM:VAI_TRÒ"` chứ không hai tham số rời — nửa cặp lọc ra một tập không ai hỏi («mọi Trưởng của mọi loại nhóm»). ⚠️ Bộ lọc `group_role` phải soi **CẢ HAI** bảng tư cách (§2b) y như cột chip «Chức danh» dựng từ `held_roles_bulk`: soi một nguồn là 4/31 mục luôn ra 0 dòng TRONG KHI chip vẫn hiện.

**Vai trò tuỳ chỉnh sống trong nhóm `OVERSIGHT`** — permission-bag thuần (INV-1). Sinh ra RỖNG (quyền nền đã phủ phần chung), chỉ nhận action ∈ `CUSTOM_ASSIGNABLE` (**29 ô / 15 resource**), KHÔNG vào notification fan-out / council eligibility / persona riêng. Đánh giá khả thi **không** assignable (siết từ v6): ai chấm lớp nào do VAI TRÒ quyết (§6d), để lại chỉ tạo đúng loại «nửa quyền» mà INV-1 cấm. `code` regex `^[a-z][a-z0-9_]{2,49}$`, cấm prefix `council_`/`dept_`/`admin`. Vai trò hệ thống (`is_system`, đọc **cột** chứ không so hằng) không sửa/xoá được.

---

## 9. Lịch sử: v5 → v6 → v7

| Bản | Mốc | Mô hình | Vấn đề dẫn tới bản sau |
|---|---|---|---|
| **v5** | đến 2026-08-11 | 19 role phẳng; 14/19 là «role vị trí» được `role_derivation.py` chiếu từ roster sang `user_roles` | Hai nguồn chân lý trôi khỏi nhau → phải có nút «Đồng bộ ngay» + CLI backfill; quyền không có địa hạt nên «Thư ký Ban A» chấm được lớp của Ban B |
| **v6** | 2026-08-12 → 08-13 | **Ghế** `(BodyType, Seat)`, ai giữ ghế nào đọc qua view `v_user_seats` (5 nhánh UNION) | Ghế thường trực và tư cách theo hồ sơ nhét chung một view; ma trận quyền hệ thống và quyền nghiệp vụ nhét chung `roles`; không có chỗ cho «đội lập hồ sơ» nên 8 chốt bốn mắt phải kiểm tay bằng data-check |
| **v7** | 2026-08-14 → 08-15 | **3 trụ cột** (§1) — 2 bảng tư cách, 2 ma trận, satellite PK = FK | — |

### Bảng tra khái niệm v6 → v7

| v6 | v7 |
|---|---|
| Ghế `(BodyType, Seat)` | Vai trò nhóm `(GroupType, GroupRoleCode)` |
| View `v_user_seats` (5 nhánh UNION) | `user_group_roles` (thường trực) + `record_assignees` (theo hồ sơ) |
| `seat_grants` | `group_role_permissions` (nghiệp vụ) + `system_role_permissions` (quản trị) |
| `roles` / `role_permissions` / `user_roles` | `system_roles` / `system_role_permissions` / `user_system_roles` |
| `ANCHOR_BY_BODY` (hằng code) | Cột `group_types.anchor_kind` (qua cache) |
| `core/seats.py`, `seat_resolver.py`, `authz_decision.py`, `permission_cache.py`, `rbac.py` | `core/authz/{vocabulary,grants,catalog,cache,resolver,decision,labels}.py` |
| `authorize(db, u, resource=…, action=…)` | `authorize(db, u, permission="resource:action")` |
| FE `can(perms, resource, action)`, `permissions` = dict | FE `can(perms, "resource:action")`, `permissions` = **mảng mã phẳng** |
| Xếp người ở `/admin/seats` + `/admin/councils` + form user | **`/admin/groups`** (một cửa) |
| 74 ô | **77 ô** (v7 thêm 3 ô đội lập hồ sơ; 2026-08-17 `recognize_award` → `close_task` nên tổng giữ nguyên, còn `approve_dossier` chuyển sang ô vai trò nhóm — §7a); 2026-09-05 +`settings:manage` = 78; 2026-11-04 +2 ô `*_evaluations:proxy_submit` = **80** |

### 6 thay đổi hành vi CÓ CHỦ ĐÍCH ở v7 (không phải hồi quy)

| # | Trước (v6) | Sau (v7) |
|---|---|---|
| 1 | Quan sát viên không sinh ghế → mất khỏi roster | Chức danh này KHÔNG có thật — mã đã gỡ 2026-08-17; hàng roster không có vai trò trục 1 thì `member_role = None` |
| 2 | Thư ký thường trực gộp vào `SECRETARY` ngay ở view | Chức danh này KHÔNG có thật — mã đã gỡ 2026-08-17; chỉ còn `SECRETARY`, vẫn đọc qua `COUNCIL_SECRETARY_CODES` |
| 3 | Bốn mắt vòng hồ sơ = 8 data-check viết tay trong service | 2 ô `TASK_TEAM` + neo `record` + `context` (§7a) |
| 4 | Vai trò tuỳ chỉnh là hàng `roles` cạnh vai trò hệ thống | Sống trong nhóm `OVERSIGHT` — hai ma trận tách hẳn |
| 5 | Role tuỳ chỉnh nhận được ô đánh giá khả thi | `submit_feasibility_evaluation` rời `CUSTOM_ASSIGNABLE` |
| 6 | Neo là hằng trong code | Cột `group_types.anchor_kind` — thêm loại nhóm không phải sửa `decision.py` |

**Triển khai lên env có data thật**: v7 sửa thẳng baseline `001` (thêm 11 bảng RBAC mới, drop 9 bảng + view `v_user_seats` của v6) nên `alembic upgrade head` trên DB đã stamp `001` **không chạy gì**. Phải rebuild schema (`make reset-db`, hoặc `DROP SCHEMA public CASCADE` + `alembic upgrade head` — [operations/database-rebuild.md](operations/database-rebuild.md)) rồi seed lại. FE phải `pnpm gen:api` sau khi BE đổi contract.

---

## 10. Self-service mật khẩu

Ba endpoint auth **không gate RBAC** (pre-auth hoặc self):

| Endpoint | Auth | Kết quả | Ghi chú |
|---|---|---|---|
| `POST /auth/forgot-password` | Public (5/min IP) | **204 uniform** dù email tồn tại hay không | Chống user-enumeration; `EMAIL_MODE=off` → 400 "chưa bật" (raise trước lookup nên vẫn uniform) |
| `POST /auth/reset-password` | Public (5/min IP) | 204; token sai/hết hạn/đã dùng → 401 | Token opaque `secrets.token_urlsafe(32)`, DB lưu **SHA-256 hash**, TTL 60′, single-use, cooldown 60s/email; đi qua **URL fragment** `#token=` (không lên access log) |
| `POST /auth/change-password` | Đăng nhập (30/min user) | 204; sai `current_password` → 422 `details.field=current_password` | Tái dùng `UserService.change_password` (admin flow `POST /users/{id}/password` giữ nguyên) |

- **Revoke-all sau CẢ reset VÀ đổi:** cả hai thu hồi mọi refresh token của user + clear cookie; access token đang phát hành vẫn sống tối đa 15′ (JWT stateless). FE chủ động logout về `/login`.
- Email reset đi qua **outbox** (`enqueue_raw_email`, `notification_id` NULL) → hưởng `EMAIL_MODE` + allowlist fail-closed + cron 2′; sweep token hết hạn/đã dùng ở job 03:10.
- **Đợt 1 — allowlist hẹp:** user ngoài `EMAIL_ALLOWLIST` vẫn nhận **204 uniform** nhưng email bị outbox đánh `SKIPPED` (fail-closed). Admin soi bảng `email_outbox` row `SKIPPED`; fallback: admin reset qua `POST /users/{id}/password`. Cửa sổ này đóng khi mở allowlist toàn Tổng công ty — xem [operations/go-live-checklist.md](operations/go-live-checklist.md).

---

_Cập nhật 2026-08-15 (đợt feedback IA v2): Ban TGĐ + Đầu mối khen thưởng có hàng `departments` thật nên vào CHUNG cây Cơ quan TCT; khen thưởng CS đổi sang `REWARD_DESK/HEAD` (Trưởng Ban QTNL); `AUTHORITY_AIDE` rời cây, cấu hình trên dòng NCTQ ở node Ban TGĐ; tab Thành viên thêm 3 bộ lọc._

_Cập nhật 2026-09-05 (SLA settings): thêm ô `settings:manage` (resource mới `settings`, kind SYSTEM, lớp `utility`, `is_delegable`, vào `CUSTOM_ASSIGNABLE`) — catalog 77 → **78** ô / 20 resource, SYSTEM 9 → **10**, `utility` 22 → **23**, `is_delegable` 5 → **6**; `CUSTOM_ASSIGNABLE` 28 → **29** ô / 15 resource. Admin IA lên **4 tab mảng**, tab mới «Cấu hình» gate đúng ô này. Chi tiết: [features/sla-settings.md](features/sla-settings.md)._

_Cập nhật 2026-11-04 (Thư ký chấm hộ): thêm 2 ô WORKFLOW `cs_evaluations:proxy_submit` / `tct_evaluations:proxy_submit` cho `AUTHORITY_AIDE/SECRETARY` — catalog 78 → **80** ô, BUSINESS 68 → **70**, `workflow` 49 → **51**, ma trận vai trò nhóm 143 → **145** ô. `utility`, `read`, `CUSTOM_ASSIGNABLE` (29 ô) giữ nguyên. Migration dữ liệu `006`. Chi tiết: [ADR-0021](adr/0021-thu-ky-cham-ho-lanh-dao.md)._

_Cập nhật 2026-11-13 (Lãnh đạo BPCT duyệt báo cáo): thêm 1 ô WORKFLOW `proposals:lead_review_report` cho `{FUNCTIONAL_DEPT, SUBSIDIARY}/{HEAD, DEPUTY}` — catalog 80 → **81** ô, BUSINESS 70 → **71**, `workflow` 51 → **52**, ma trận vai trò nhóm 26 → **28** vai trò có ô, 145 → **149** ô. `CUSTOM_ASSIGNABLE` giữ nguyên (ô WORKFLOW không giao cho vai trò tuỳ chỉnh). Migration `009`. Chi tiết: [ADR-0022](adr/0022-lanh-dao-bpct-duyet-bao-cao.md)._

_Cập nhật 2026-11-25 (Vai trò Guest): thêm vai trò hệ thống `guest` (migration `011`) — ngoại lệ TRỪ đầu tiên của mô hình cộng dồn: trần `GUEST_CELLS` (6 ô, hằng code) đứng ngay sau sàn admin, hàng rào route fail-closed `@guest_allowed` ở cửa Bearer + SSE, phạm vi đọc chỉ hồ sơ mình tham gia (ngoài luồng 404). Catalog giữ **81** ô, `CUSTOM_ASSIGNABLE` giữ nguyên; `system_roles` 2 → **3** mã. Chi tiết: [ADR-0023](adr/0023-vai-tro-guest-tran-quyen.md)._

_Last updated: 2026-08-15 — **RBAC v7 (Hybrid 3 trụ cột)**: viết lại toàn bộ. Quyền = nền ∪ vai trò hệ thống ∪ vai trò nhóm ∪ tư cách theo hồ sơ; 2 bảng tư cách thay view `v_user_seats`; 2 ma trận tách hẳn; satellite PK = FK; neo đọc từ cột `group_types.anchor_kind`; neo `record` so thêm `context`; catalog 74 → 77 ô; `/admin/groups` là cửa xếp người duy nhất. Bảng tra v6 → v7 + 6 thay đổi hành vi có chủ đích ở §9. Triển khai: rebuild schema + seed lại + `pnpm gen:api`._

_Lịch sử v6 (ghế, `v_user_seats`, `seat_grants`, `core/seats.py`) và v5 (19 role, `role_derivation`) xem git history của file này — mốc cuối của v6 là commit `d846db9`._
