# ADR-0014: RBAC v7 Hybrid — 3 trụ cột (System + Contextual + ReBAC)

- **Status:** Accepted
- **Date:** 2026-08-15 · **Đồng bộ code:** 2026-09-02
- **Deciders:** Chủ dự án + tech lead (sau 2 vòng refactor RBAC trong 4 ngày: v5 → v6 ngày 2026-08-12/13, v6 → v7 ngày 2026-08-14/15)
- **Liên quan:** [rbac.md](../rbac.md) (WHAT — từ vựng, ma trận, neo) · [ADR-0008 Module boundary](./0008-module-boundary-enforcement.md) · [ADR-0011 DB schema rules](./0011-db-schema-rules.md)

## Context

Hệ thống đã đi qua ba mô hình phân quyền trong bốn tháng:

- **v5** (đến 2026-08-11): 19 role phẳng. 14/19 là «role vị trí» được `role_derivation.py` **chiếu** từ roster/ghế sang bảng `user_roles`. Hai nguồn chân lý trôi khỏi nhau → phải có nút «Đồng bộ ngay», CLI backfill, báo cáo drift. Quyền không có địa hạt: «Thư ký Ban A» chấm được lớp khả thi của Ban B.
- **v6** (2026-08-12/13): bỏ phép chiếu, quyền đến thẳng từ **GHẾ** `(BodyType, Seat)`, đọc qua view `v_user_seats` UNION 5 nguồn. Địa hạt (`ANCHOR_BY_BODY`) giải quyết được lỗ hổng của v5.

v6 chạy đúng nhưng để lại **bốn vết nứt cùng một gốc: một khái niệm «ghế» phải gánh ba loại quan hệ khác nhau.**

1. **Quyền quản trị không có ghế nào để bám.** `users.manage`, `permissions.manage`, `storage.read` không thuộc chức trách nào trong tổ chức — chúng là quyền *module*. v6 phải nhét chúng vào bảng `roles` cạnh `admin`/`member`, tức hệ thống có hai cơ chế cấp quyền song song mà tài liệu gọi cả hai là «role».
2. **Ghế thường trực và tư cách theo hồ sơ nhét chung một view.** «Trưởng Ban NCPT» tồn tại vô thời hạn; «Uỷ viên HĐ Nhiệm vụ MON-26-014» sinh ra rồi tan theo hồ sơ. Gộp vào `v_user_seats` làm mọi truy vấn phải mang theo `task_id` nullable, và không có chỗ nào diễn tả nổi «đội lập hồ sơ» — nên **8 chốt bốn mắt của vòng lập hồ sơ phải kiểm tay bằng data-check trong service**, ngoài tầm với của `authorize()`, ngoài tầm với của ma trận admin, và ngoài tầm với của mọi cổng test quyền.
3. **View 5 nhánh UNION là một điểm nghẽn nhận thức.** Thêm một loại nhóm = sửa SQL của view + sửa `ANCHOR_BY_BODY` + sửa seeder + sửa 3 chỗ đọc ngược. Không ai đọc view đó mà nói được «ai giữ ghế gì» nếu chưa đọc cả 5 nhánh.
4. **Xếp người rải ba màn** (`/admin/seats`, `/admin/councils`, form user) vì mỗi nguồn ghế là một bảng khác nhau — admin phải biết trước cơ chế nội bộ mới biết vào đâu.

## Decision

**Tách «ghế» thành ba trụ cột, mỗi trụ trả lời đúng một câu hỏi.**

| Trụ cột | Bảng | Câu hỏi |
|---|---|---|
| Quyền NỀN (26 ô) | cột `permissions.is_baseline` | *Tài khoản active đương nhiên làm được gì?* |
| 1 — System RBAC | `system_roles` · `user_system_roles` · `system_role_permissions` | *Vào được module nào?* |
| 2 — Contextual RBAC | `groups` · `group_types` · `group_roles` · `user_group_roles` · `group_role_permissions` | *Đứng ở đâu trong tổ chức, địa hạt nào?* |
| 3 — ReBAC | `record_assignees` | *Được phân công vào hồ sơ nào, với vai gì?* |

Quyền hiệu lực = **HỢP** của bốn nguồn, quyết định tại **một** hàm `authorize()`.

Bảy quyết định con dưới đây là phần dễ bị «sửa cho gọn» nhất — mỗi cái đều có lý do đắt.

### 1. Vì sao 3 trụ cột, không tiếp tục 1 trụ

v6 trộn **«ai là ai»** (danh tính trong tổ chức) với **«làm được gì»** (quyền module) vào một khái niệm. Ba loại quan hệ ở trên có **vòng đời khác nhau** (vĩnh viễn / theo nhiệm kỳ / theo hồ sơ), **cửa ghi khác nhau** (admin / admin / nghiệp vụ), và **neo khác nhau**. Nhồi chung thì mỗi lần thêm một loại phải sửa cả ba.

Bằng chứng cụ thể nhất là Y4 — vòng bốn mắt lập hồ sơ. Ở v6 nó là 8 data-check viết tay; ở v7 nó là các ô quyền `tasks:*_dossier` cấp cho vai trò `TASK_TEAM` neo `record`, và `authorize()` tự giữ luật. (Lúc quyết định là 3 ô cho 3 vai; từ 2026-08-17 còn **2 ô** `tasks:{execute,check}_dossier` cho `EXECUTOR`/`CHECKER` — mắt duyệt `approve_dossier` chuyển sang Trưởng Bộ phận chủ trì theo cơ cấu, xem [ADR-0015 §3](./0015-nhiem-vu-khcn-rut-gon-vong-giai-thuong.md).) Khác biệt không phải số dòng code mà là: **luật bốn mắt giờ nằm trong cùng hệ thống mà cổng test quyền soi được.**

### 2. Vì sao KHÔNG plpgsql, KHÔNG Row-Level Security

**Quyết định của chủ dự án, không phải kỹ thuật thuần.** RLS/plpgsql đẩy luật quyền xuống DB — nơi:

- không review được bằng pull request như code Python;
- không test được bằng pytest cùng fixture với phần còn lại;
- không debug được bằng log ứng dụng (`authz.deny` có cấu trúc là công cụ truy vết chính khi có người kêu «tôi không bấm được nút»);
- và với đội ngũ hiện tại, số người đọc được plpgsql ít hơn hẳn số người đọc được `decision.py`.

Đánh đổi chấp nhận: một câu SQL viết tay đi vòng qua `read_clause` sẽ **không** bị DB chặn. Bù lại bằng kỷ luật «mọi query bảng user-facing đi qua service» ([ADR-0008](./0008-module-boundary-enforcement.md)) + cổng `tests/test_rbac_catalog_enforcement.py` quét AST toàn `app/`.

### 3. Vì sao satellite PK = FK, không cột `group_id` riêng

`departments.id === groups.id === councils.id`. Phương án cột `group_id` nullable trên mỗi bảng nghiệp vụ bị loại vì:

- **Sinh ra trạng thái không hợp lệ biểu diễn được**: một Ban có `group_id = NULL`, hoặc hai Ban trỏ chung một nhóm. PK = FK làm hai trạng thái đó **không tồn tại nổi**.
- **Mất một lượt tra cứu ở mọi đường nóng**: `resolver` biết Bộ phận của một vai trò bằng `LEFT JOIN departments d ON d.id = g.id`, không cần cột neo riêng; `/admin/groups?group=<department_id>` mở đúng Ban.

Giá phải trả — và nó có thật: **thứ tự ghi bắt buộc `groups` TRƯỚC satellite**. Ngược lại là FK bắn. Đây là bẫy đã dính ở seeder Plan 2, nên `docs/rbac.md §2a` ghi rõ.

Rủi ro đã tính: `departments.id` và `councils.id` là hai sequence độc lập ở v6 nên **chồng nhau** — migration phải cấp lại id trong cùng không gian `groups.id`, không map 1:1 được. Vì baseline `001` còn sửa được (§7) nên chi phí này bằng 0.

### 4. Vì sao `context` là thuộc tính của Ô, không phải tham số của `authorize()`

Cùng một `record_id` (một Nhiệm vụ) mang tới **ba** đội: `COUNCIL` (Hội đồng Nhiệm vụ) · `DOSSIER` (đội lập hồ sơ) · `PLAN` (đội kế hoạch). Neo `record` mà chỉ so `record_id` thì người Thực hiện của đội Kế hoạch ký được cả ba cửa Hồ sơ — bốn mắt biến mất **im lặng**.

Hai phương án đã cân:

| Phương án | Vì sao loại / chọn |
|---|---|
| `authorize(..., context="DOSSIER")` — tham số | **Loại.** Mỗi call-site là một chỗ để quên; quên thì `authorize` gật đầu sai chứ không nổ. Kiểu lỗi này không có cổng nào bắt được. |
| `context` khai trong catalog (`_RECORD_CONTEXT`) — **CHỌN** | Chữ ký `authorize()` không đổi → **không call-site nào để quên**. Ô WORKFLOW được vai trò neo `record` cấp mà chưa khai context → **deny** (fail-closed), kèm `authz.deny` với `reason=deny_anchor` — 403 nhìn thấy được, truy ra trong một phút. |

`context` **không có cột trong bảng `permissions`** vì nó là luật cấu trúc, không phải chính sách admin chỉnh được.

### 5. Vì sao các ô `TASK_TEAM` (nay 2) không lên ma trận admin

`EXECUTOR`/`CHECKER` (và `APPROVER` cho tới 2026-08-17) khai ở `TASK_TEAM_GRANT_DEFAULTS` bằng khoá **chuỗi**, nằm ngoài enum `GroupRoleCode` → ngoài `VALID_GROUP_ROLES` → và vì cột ma trận dựng từ `ordered_group_roles()`, chúng **không có cột**.

Đó là mục tiêu, không phải hệ quả phụ: **các ô này CHÍNH LÀ luật bốn mắt** (soạn ≠ kiểm; mắt duyệt nay là ô CÓ cột của `FUNCTIONAL_DEPT/HEAD` · `TEAM/HEAD`, giữ chặt bằng `assert_lead_head` — ADR-0015 §3). Cho chúng lên ma trận là biến một bất biến kiểm soát nội bộ thành một checkbox — bỏ tick một ô là tắt bốn mắt, mà nhật ký chỉ ghi «đã sửa ma trận phân quyền». Không có cách nào để người duyệt sau đó đọc ra chuyện gì đã xảy ra.

Phương án thay thế (mở rộng `GroupRoleCode` thêm mã cho đội hồ sơ) bị loại vì nó thêm cột admin-editable cho đúng thứ không được phép editable. (Số đếm lúc quyết định: `VALID_GROUP_ROLES` 32 → 35; hiện là **29** cặp sau khi gỡ `OBSERVER`/`STANDING_SECRETARY` 2026-08-17 và thêm `(SUBSIDIARY, DEPUTY)` ở [ADR-0017](./0017-go-multi-tenant-chi-nhanh.md).)

Cửa ghi `_apply_group_half` từ chối mọi vai trò ngoài `VALID_GROUP_ROLES` (**422**), nên đường vòng qua API cũng đóng.

### 6. Vì sao `permissions` là mảng mã phẳng, không giữ tương thích ngược

v6 trả `permissions` dạng `{resource: [action, …]}`; v7 trả `["proposals:read", …]` và FE gate bằng `can(perms, "resource:action")` **một tham số**.

- Mã ô dạng `"resource:action"` là **một chuỗi** ở BE (khoá của `ALL_PERMISSIONS`, PK của bảng `permissions`, tham số của `require_permission`). Trả về dict là dịch ngược một lần rồi bắt FE dịch xuôi lại — hai phép dịch để lệch nhau.
- FE dựng `PermissionSet` (một `Set`) ở **đúng một cửa** (`toPermissionSet` tại chỗ nhận payload); gate là `Set.has` O(1), gọi hàng chục lần mỗi render.
- **Không giữ shim tương thích ngược**: FE và BE deploy cùng lúc (một repo, một pipeline), nên shim chỉ tạo hai đường đọc song song sống mãi. TypeScript bắt trọn 49 call-site trong một lượt — chi phí đổi hết một lần thấp hơn chi phí mang hai đường.

### 7. Vì sao sửa thẳng baseline `001`, không thêm `002`

**Chưa env nào giữ dữ liệu thật.** `alembic upgrade head` trên DB đã stamp `001` sẽ không chạy gì, nên mọi env đằng nào cũng phải `make reset-db` — và bản `001` đọc-được-một-lượt có giá trị lâu dài hơn một chuỗi migration incremental mô tả lịch sử của thứ chưa từng chạy ở production.

Quyết định này **hết hiệu lực kể từ khi env đầu tiên giữ data thật**; từ đó chỉ thêm `002+`. `AGENTS.md` ghi luật đó. Tính đến 2026-09-02 repo vẫn chỉ có `001` (các thay đổi 2026-08-17/28 đều fold vào baseline); mốc + hash ghim ở `backend/alembic/BASELINE_FREEZE` với hạn quyết định lại (`decide_by`), `tests/test_baseline_freeze.py` chặn (KT-01, 2026-09-02).

## Alternatives Considered

### A1: Giữ v6, chỉ thêm bảng `record_assignees`

- Pro: thay đổi nhỏ nhất, không đụng ma trận
- Con: quyền quản trị vẫn đội lốt role tuỳ chỉnh (vết nứt 1); view `v_user_seats` thành 6 nhánh (vết nứt 3); vẫn phải xếp người ở 3 màn (vết nứt 4)
- **Loại**: vá được 1/4 vết nứt, để lại nợ cho lần refactor thứ tư

### A2: OpenFGA / SpiceDB (ReBAC engine ngoài)

- Pro: mô hình quan hệ đầy đủ, kiểm thử tốt, có ngôn ngữ khai báo riêng
- Con: thêm một service phải vận hành, đi ngược [ADR-0004 modular monolith](./0004-modular-monolith.md); mọi quyết định quyền thành một lượt network; luật quyền rời khỏi repo nên không review chung với code dùng nó
- **Loại**: quy mô ~500 user không trả nổi chi phí vận hành đó

### A3: Postgres RLS cho row-scope

- Pro: DB chặn tận gốc, query viết tay cũng không lọt
- Con: xem §2 — không review/test/debug được bằng công cụ đội đang dùng
- **Loại** (quyết định của chủ dự án)

### A4: Giữ `permissions` dạng dict + shim tương thích

- Pro: FE đổi dần từng màn
- Con: hai đường đọc song song không có ngày hết hạn
- **Loại**: một repo một pipeline, TypeScript bắt trọn 49 call-site trong một lượt

## Consequences

**Positive:**

- Bốn mắt vòng lập hồ sơ nằm trong hệ thống quyền → cổng test soi được, ma trận admin **không** tắt được.
- Thêm một loại nhóm = 1 dòng `GroupType` + 1 dòng `ANCHOR_BY_TYPE` + 1 dòng seed. Không sửa `decision.py` (neo đọc từ cột `group_types.anchor_kind`).
- Một cửa xếp người (`/admin/groups`) thay ba màn.
- Đọc tư cách = 2 câu SQL phẳng thay 1 view 5 nhánh UNION.
- `core/authz/` là cây import **một chiều** với đáy là `vocabulary.py` (không import gì trong `app/`) — gỡ trọn v6 mà không kéo sập v7 làm được là nhờ chiều này.

**Negative:**

- 11 bảng RBAC thay 6 — nhiều bảng hơn để hiểu lần đầu.
- PK = FK bắt buộc thứ tự ghi `groups` trước satellite; sai thứ tự là FK bắn (bẫy thật, đã dính ở seeder).
- Ba context trên cùng `record_id` bắt buộc lọc `context` ở **cả hai vế** đọc/ghi `record_assignees` — quên là nhánh này dọn mất nhánh kia.
- Tên trường API `seats`/`body_type`/`seat` giữ nguyên của v6 (không đổi hình dạng payload) nên **từ vựng API lệch từ vựng nội bộ** — có chủ đích, đổi là phá contract mọi màn.

**Mitigations:**

- Ba cổng khoá 2 chiều: `test_authz_catalog_v7` (ô ↔ lớp ↔ context) · `test_workflow_gate_v7` (ô WORKFLOW ↔ cửa) · `test_rbac_catalog_enforcement` (catalog ↔ điểm chặn thật, quét AST).
- Fail-closed ở mọi nhịp hỏng: cache nạp nguội lỗi → từ chối tất; ô neo `record` chưa khai context → deny.
- `docs/rbac.md` giữ bảng tra khái niệm v6 → v7 để người đọc code cũ/commit cũ dịch được.

## References

- [rbac.md](../rbac.md) — từ vựng, ma trận, neo, vòng đời tư cách (WHAT)
- [system-architecture.md §6](../system-architecture.md) — vị trí RBAC trong kiến trúc
- [features/admin-ia.md](../features/admin-ia.md) — IA màn quản trị
- [features/khcn-task-workflow.md](../features/khcn-task-workflow.md) — vòng lập hồ sơ FM05/FM06 (nơi bốn mắt sống)
- Lịch sử thi công v7 (6 tài liệu quá cảnh: spec + 5 plan, ~8.5k dòng) đã xoá sau khi đóng refactor. ⚠️ Chúng **chưa từng được commit** nên git history KHÔNG giữ — mọi WHY đáng sống đã chuyển vào ADR này + [rbac.md](../rbac.md); phần bẫy thi công nằm ở memory.
