# Single-tenant Scopes & Councils

Tài liệu Reference cho bảng `scopes` sau khi **gỡ multi-tenant** (2026-08-28): hệ thống chỉ còn
**một** phạm vi, **một** HĐ SKCT cấp Cơ sở và **một** HĐ KHCN apex. Suy trực tiếp từ code.

> **Nguồn chân lý:** [`scope.py`](../../backend/app/models/scope.py) ·
> [`scope_service.py`](../../backend/app/services/scope_service.py) ·
> [`scope_access.py`](../../backend/app/core/scope_access.py) ·
> [`council_service.py`](../../backend/app/services/council_service.py) ·
> [`seeders/scopes.py`](../../backend/scripts/seeders/scopes.py).
>
> **WHY:** [ADR-0017](../adr/0017-go-multi-tenant-chi-nhanh.md).

---

## 1. ⚠️ Hai nghĩa "scope" — đừng nhầm

| | (a) RBAC **read-scope** | (b) Bảng **`scopes`** |
|---|---|---|
| Bản chất | Tầm nhìn đọc theo **vai trò** | Phân vùng hồ sơ |
| Giá trị | mệnh đề WHERE đi từ ghế người dùng | Hàng trong bảng `scopes`, `kind='HQ'\|'SUBSIDIARY'` |
| Định nghĩa | `read_clause(db, user, Model)` ([read_scope.py](../../backend/app/core/read_scope.py)) | model [scope.py](../../backend/app/models/scope.py) |
| Áp dụng | WHERE trong service (danh sách, dashboard) | denormalize xuống `proposals.scope_id` |
| Sau 2026-08-28 | **không đổi** | thu về **đúng 1 hàng** `kind='HQ'` |

Tài liệu này nói về **(b)**. Read-scope (a) xem [rbac.md §4](../rbac.md).

---

## 2. Bất biến "một phạm vi" — nó nằm ở SEED, không ở DB

Bảng `scopes` giữ nguyên `CHECK kind IN ('HQ','SUBSIDIARY')`. **`SUBSIDIARY` vẫn là giá trị hợp
lệ ở tầng DB và ở kiểu `ScopeKind` của FE** — đọc code mà thấy nhánh ấy thì đó **không phải chỗ
sót**.

Cái chốt bất biến là **seed** ([`seeders/scopes.py`](../../backend/scripts/seeders/scopes.py)),
khoá bằng [`tests/test_seed_scopes.py`](../../backend/tests/test_seed_scopes.py): sau `make seed`
bảng có đúng một hàng, `kind='HQ'`, trỏ `CQTCT` — không trỏ gốc `TCT`: `resolve_scope` không đọc
cây, trỏ sang gốc chỉ đổi nhãn hội đồng ([ADR-0018](../adr/0018-goc-cay-tong-cong-ty.md)).

**Vì sao không siết `CHECK kind IN ('HQ')`:** siết ở DB làm **108 test đỏ** — không phải test
sai, mà vì bộ test dựng scope `SUBSIDIARY` để kiểm chính cái máy phân vùng ta quyết định giữ
lại. Đánh đổi cả lưới an toàn ấy lấy một dòng ràng buộc là lỗ ([ADR-0017 §3](../adr/0017-go-multi-tenant-chi-nhanh.md)).

**Hệ quả bắt buộc:** `resolve_scope` phải chọn **ổn định** chứ không được `scalar_one()` — nó
chạy trong bộ test có nhiều hàng `scopes`, `scalar_one` sẽ nổ `MultipleResultsFound` ở ~5 suite.

---

## 3. Data model

### `Scope` — [scope.py](../../backend/app/models/scope.py)
Partition key, gắn 1 department. Soft-delete.
- `code` unique · `name`
- `kind` CHECK `IN ('HQ','SUBSIDIARY')` — ⚠️ **`HQ` | `SUBSIDIARY`** (khác `departments.org_type`
  = `HEADQUARTERS`/`FUNCTIONAL_DEPT`/`SUBSIDIARY`/`TEAM`; đừng trộn 2 enum)
- `department_id` FK (RESTRICT); partial-unique **1 scope active / department** (`WHERE deleted_at IS NULL`)
- `is_active`

### `Council` — HĐ SKCT cấp Cơ sở (gắn scope) HOẶC HĐ KHCN apex (scope-less)
- `level` CHECK `IN ('CS','TCT')`
- `scope_id` FK (CASCADE), **nullable** — CHECK cặp: `CS ⇒ scope_id NOT NULL`; `TCT ⇒ scope_id IS NULL` (apex)
- Partial-unique: 1 council active / scope; và **chỉ 1 TCT apex active**

Vì `scopes` còn 1 hàng nên partial-unique "1 council active / scope" nay có nghĩa: **toàn hệ
thống đúng 1 HĐ SKCT active**.

### `CouncilMember` — roster (junction **hard-delete**, không `deleted_at`)
- `member_role` chỉ còn `SECRETARY`/`MEMBER` (hoặc `None` cho Chủ tịch/Phó Chủ tịch — họ chỉ mang
  `title_code`) — chỉ `MEMBER` auto-nhận scorecard
- `title_code` (nghi thức, không cấp quyền) · `is_active` · UNIQUE `(council_id, user_id)`

Quan hệ: `Scope 1—N Council 1—N CouncilMember`.

---

## 4. `scope_id` được resolve & denormalize ra sao

`resolve_scope()` ([scope_service.py](../../backend/app/services/scope_service.py)) set
`proposals.scope_id` lúc create/submit/resubmit. Từ 2026-08-28 nó **thôi phân nhánh theo
`org_type`** và **thôi leo cây cha** — hồ sơ nêu từ Ban chức năng, Đơn vị hay Phòng đều rơi
vào cùng một phạm vi:

```python
select(Scope.id)
    .where(Scope.kind == "HQ", Scope.is_active.is_(True), Scope.deleted_at.is_(None))
    .order_by(Scope.id).limit(1)
```

Tham số `department_id` **không còn được dùng tới**, giữ trong chữ ký để 4 call-site không phải
đổi. Trả `None` khi env chưa seed scope nào — không raise; guard 0-ủy-viên ở
`auto_assign_all('CS')` mới là chỗ fail-loud.

Lấy roster theo scope:
- Council active của `(level, scope)`: `council_service.get_active_council_by_level_and_scope`
  (CS theo `scope_id`; TCT theo `scope_id IS NULL`).
- Ủy viên chấm điểm (chỉ `member_role='MEMBER'`): `council_assignment_service._scope_council_member_ids`.
- `auto_assign_all('CS')` lấy `eligible_ids` từ `_scope_council_member_ids(proposal.scope_id)`;
  `scope_id==None` → roster rỗng → guard 0-uỷ-viên raise.

---

## 5. Đơn vị đi chung luồng với Ban chức năng

17 Đơn vị trực thuộc (danh sách ở `_UNITS`, `backend/scripts/seeders/reference.py`) là
`departments` `org_type='SUBSIDIARY'` **cấp 2 dưới gốc Tổng công ty** (`TCT`, loại `CORPORATION`),
ngang hàng Cơ quan TCT; Ban chức năng ở cấp 3 dưới CQTCT ([ADR-0018](../adr/0018-goc-cay-tong-cong-ty.md)). Nhãn hiển thị là
«Đơn vị» (`GROUP_TYPE_LABELS`/`GROUP_TYPE_NOUN`, đổi từ «Chi nhánh» ngày 2026-10-02); **mã enum
vẫn là `SUBSIDIARY`**.

> Từ 2026-08-28 tới 2026-09-30 seed chỉ giữ 5 Chi nhánh cùng pháp nhân (`PTSC_GS`, `PTSC_MT`,
> `PTSC_LP`, `PTSC_MARINE`, `PVSB`) và `retire.py` xoá mềm 12 mã còn lại. **2026-10-01** chủ dự án
> chốt lại đủ **17 đơn vị** — vẫn cấp 2 dưới CQTCT, KHÔNG dựng lại phạm vi riêng.
> `upsert_department` gỡ `deleted_at` nên env đã chạy bản dọn cũ tự hồi sinh 12 mã ở lần seed kế
> tiếp. **2026-10-02** tên + thứ tự theo danh sách đơn vị chính thức, dạng «Tên đầy đủ (viết
> tắt)»: PMA + G&S sáp nhập thành PTSC Marine GS (mã mới `PTSC_MARINE_GS`), PSB về một mối với
> Supply Base (giữ mã `PVSB`), thêm `PTSC_DN` (Đà Nẵng) + `PTSC_SM` (Sao Mai); `PTSC_MARINE`,
> `PTSC_GS`, `PSB` rời seed nên `retire.py` xoá mềm (§8). **2026-10-03** gốc cây là Tổng công ty:
> Đơn vị lên cấp 2 ngang Cơ quan TCT thay vì nằm dưới nó (ADR-0018).

Không còn nhánh rẽ nào theo `org_type` trong nghiệp vụ:

| Trước 2026-08-28 | Nay |
|---|---|
| `_resolve_intake_mode` **ép** `FAST_TRACK_CS` cho `SUBSIDIARY` | Mặc định `NORMAL`, **tick** đi tắt như Ban. Gửi `FAST_TRACK_CS` từ Bộ phận không phải Ban/Đơn vị → `ValidationError` |
| `feasibility_evaluation_service.submit()` chặn hồ sơ `SUBSIDIARY` | Gỡ — Đơn vị vào vòng khả thi bình thường |
| Nhiệm vụ KHCN chặn cứng mọi Bộ phận dưới `SUBSIDIARY` (`_assert_cqtct`) | Gỡ — `intake` nhận Ban · Phòng · Đơn vị (`TASK_LEAD_DEPT_TYPES`, xem dưới) |
| Đơn vị không làm Bộ phận phối hợp được | Làm được; lớp `5+2N` nhận `(SUBSIDIARY, SECRETARY\|DEPUTY_SECRETARY\|HEAD)` |
| `(SUBSIDIARY, *)` không có ô quyền nào ("D2 — dự trữ") | Sao y `FUNCTIONAL_DEPT` cùng vai + thêm `DEPUTY` (0-ô) |
| Ghế Phó không mở cho `SUBSIDIARY` | `HEAD_SEAT_ORG_TYPES` gồm `SUBSIDIARY` |

Vì chỉ còn một phạm vi nên **một** HĐ SKCT phục vụ cả CQTCT lẫn 17 Đơn vị trực thuộc — không đơn vị nào
phải tự dựng hội đồng riêng nữa.

### 5a. Ban dự án — một node chung, tên Ban gõ trên hồ sơ

«Ban dự án» là tên gọi chung cho nhiều Ban dự án có tên (Nhiệt điện Long Phú, Lô B – Ô Môn…).
Hệ thống giữ **MỘT** node `BAN_DU_AN`, loại `PROJECT_BOARD`, cấp 2 dưới gốc `TCT` — ngang CQTCT và
các Đơn vị. Chủ dự án chốt 2026-10-27:

- **Chỉ để nêu Ý tưởng.** Luật nhận việc của node chỉ có `propose` — không chủ trì Ý tưởng, không
  phối hợp, không chủ trì Nhiệm vụ, không ai thuộc nó. Người làm ở Ban dự án giữ tài khoản ở
  Ban/Đơn vị gốc và chỉ chọn «Ban dự án» lúc nêu ý tưởng. Vì thế `PROJECT_BOARD` có **0 vai trò**
  và node ở `/admin/groups` là chỉ xem (`READONLY_GROUP_TYPES`).
- **Ai cũng chọn được.** `_resolve_source_department` nhận node này trước cả luật «Bộ phận của
  chính mình» (`OPEN_PROPOSING_DEPT_TYPES`). Trừ thành viên HĐQT: người có Bộ phận công tác loại
  `BOARD_OF_DIRECTORS` không tạo Ý tưởng ở bất kỳ Bộ phận nào (`NON_PROPOSER_ORG_TYPES`, chủ dự án
  2026-11-28) — `_ensure_may_propose` chặn ở `create` · `create_draft` · `submit` TRƯỚC luật nhánh,
  FE ẩn «Tạo ý tưởng» theo cờ `proposing_allowed` của `/auth/me`. Đồng tác giả vẫn được.
- **Tên Ban dự án** ở cột `proposals.project_board_name` (≤200 ký tự): nộp thì bắt buộc, nháp được
  trống, Bộ phận khác thì BE rũ về `NULL` (đổi Bộ phận cũng thế). Tên nằm trong whitelist mức
  `overview` vì hiện ở tab Tổng quan («Ban dự án — <tên>») và cột danh sách. Export Excel và biểu
  mẫu in KHÔNG đổi; thống kê gộp mọi Ban dự án vào một dòng «Ban dự án».
- **Được đi tắt** như Ban/Đơn vị (`_resolve_intake_mode`).
- **Import lịch sử từ chối** node này (`NOT_IMPORTABLE_DEPT_TYPES`) — mẫu Excel không có cột tên Ban.

`PTSC_LP` (Ban dự án Nhiệt điện Long Phú) từng nằm trong 17 Đơn vị; nay thuộc Ban dự án nên rời
`_UNITS` và vào `RETIRED_DEPARTMENT_CODES`. Cột `project_board_name` fold thẳng vào baseline `001`
(prod chưa go-live, `BASELINE_FREEZE` ghim lại sha256); node, loại nhóm và việc xoá mềm `PTSC_LP` là
dữ liệu do seed lo — UAT/prod nhận bằng reset DB.

**2026-11-02** chủ dự án chốt lại: PTSC Long Phú là một **Chi nhánh ngang cấp Đơn vị** —
`PTSC_LP` về lại `_UNITS` («Chi nhánh PTSC Long Phú (PTSC Long Phu)», rời
`RETIRED_DEPARTMENT_CODES`). Prod đã dựng node bằng chính `upsert_department` nên lượt seed sau
khớp sẵn. Ý tưởng của Ban dự án Nhiệt điện Long Phú vẫn nêu dưới node «Ban dự án».

**Bộ phận nhận việc** (KT-28, 2026-10-05) — bốn cửa ghi đọc luật ở MỘT module
`services/_assignable_departments.py`, đứng chung nền `selectable_clause()` với cửa đọc (picker, cây
tổ chức: loại hàng đã xoá, đầu mối khen thưởng `REWARD_DESK` và HĐQT `HDQT`):

| Cửa ghi | Hằng | Loại nhận |
|---|---|---|
| Nêu ý tưởng (`proposals.department_id`) | `PROPOSING_DEPT_TYPES` | Ban · Ban TGĐ · Ban Kiểm soát · Đơn vị · Ban dự án |
| Chủ trì Ý tưởng (`proposals.lead_department_id`) | `PROPOSAL_LEAD_DEPT_TYPES` | Ban · Đơn vị |
| Phối hợp (lớp `5+2N`) | `COORDINATING_DEPT_TYPES` | Ban · Đơn vị |
| Chủ trì Nhiệm vụ (`classify`) | `TASK_LEAD_DEPT_TYPES` | Ban · Phòng · Đơn vị |

Khác nhau ở Phòng và Ban TGĐ là có chủ đích: lớp Thư ký → Trưởng của vòng khả thi cần Bộ phận có đủ
hai ghế ấy, còn Ban TGĐ chỉ có ghế TGĐ/PTGĐ nên không chủ trì gì (Ban Kiểm soát cũng vậy — một
chức danh Trưởng 0 ô). `tests/test_assignable_departments.py`
so hai chiều từng luật với cửa đọc. Import lịch sử giữ luật riêng — chỉ chặn node chứa (KT-24).

Picker FE không tự khai mảng loại cho bốn cửa này (KT-30): `GET /departments/tree` gắn cờ
`assignable_for` (`propose` · `proposal_lead` · `coordinate` · `task_lead` · `member`) trên từng
node, picker truyền `rule` và chỉ bày node mang cờ ấy. Vì vậy người thuộc Ban TGĐ thấy và chọn được
chính Ban TGĐ khi nêu ý tưởng, picker phối hợp có Đơn vị, picker chủ trì Nhiệm vụ (và bộ lọc «Bộ phận
chủ trì» ở danh sách Nhiệm vụ) có Đơn vị và Phòng — đúng như cửa ghi vốn nhận. Luật `member` (KT-33)
là Bộ phận công tác ở bốn picker của màn Thành viên — Ban · Phòng · Đơn vị · Ban Kiểm soát; nó chỉ
có ở picker, cửa ghi `users.department_id` không kiểm loại, còn cửa «Điều chuyển» ở Sơ đồ tổ chức
nhận thêm Cơ quan TCT, Ban TGĐ và HĐQT (chủ dự án chốt giữ ba loại, 2026-10-05; Ban Kiểm soát vào
luật `member` khi tách khỏi Ban chức năng, 2026-10-28). Mặc định «Bộ phận nêu ý tưởng» cũng là cờ
BE: `DepartmentRead.proposing_default_id`, cùng hàm với cửa ghi `_resolve_source_department`.

---

## 6. Vòng chấm CS đã sẵn sàng chưa?

Điểm chuẩn duy nhất:
`CouncilAssignmentService.cs_round_readiness(db, scope_id) -> CsRoundReadiness(ready, reason, council_id)`
([council_assignment_service.py](../../backend/app/services/council_assignment_service.py)) —
**read-only**, kiểm 3 tầng: có council active → roster `MEMBER` không rỗng → mọi `MEMBER` đủ RBAC.

Khi chưa sẵn sàng:
- BE: `start_cs_evaluation` raise `ValidationError` nêu đúng lý do, hồ sơ giữ nguyên
  `REPORT_SECRETARY_REVIEWING`. Thư ký cấu hình hội đồng xong rồi mở lại.
- FE: `<CsCouncilWarning>` đọc `GET /api/v1/councils/cs-readiness?department_id=` — cảnh báo ngay
  ở bước cuối wizard tạo ý tưởng và trên trang chi tiết suốt giai đoạn triển khai.

Đây vẫn là cổng duy nhất vào `CS_EVALUATING` — **đi tắt chỉ bỏ nhịp đánh giá khả thi, KHÔNG bỏ
nhịp Thư ký**.

---

## 7. Lớp lọc tenant khi đọc (`scope_access.py`)

[`scope_access.py`](../../backend/app/core/scope_access.py) là tầng **bổ sung** trên read-scope (a):
- (a) chạy trước theo predicate own/department/all.
- (b) chỉ **siết thêm** cho **council-CS-thuần** (chỉ mang role `council_cs_*`, không kèm role khác)
  → narrow xuống đúng các scope họ là `council_members`.
- Mọi actor khác (admin, council TCT apex, HQ-council, dept/member, multi-role) → `SCOPE_ALL` ở
  tầng (b), để predicate (a) lo thu hẹp.

Với một phạm vi, tầng (b) trên thực tế không còn thu hẹp gì; giữ nguyên vì nó là cơ chế, không
phải cấu hình — và vì nó là đường lùi nếu TCT phân vùng lại theo khối.

> Tầng này **KHÔNG** đụng `role_permissions`/`permission_cache` (ghi rõ trong docstring `scope_access.py`).

---

## 8. DB đã seed bằng bản cũ — `retire_legacy_org`

Mọi seeder khác chỉ **THÊM**: `upsert_department` là get-or-update, `seed_scopes` là
`INSERT … ON CONFLICT`. Bỏ một mã ra khỏi danh sách seed vì thế **không** làm hàng cũ biến mất —
trên env đã seed bằng bản trước, `make seed` để lại ba lớp dữ liệu chết:

| Lớp                                  | Triệu chứng nếu để nguyên                                                |
| ------------------------------------ | ------------------------------------------------------------------------ |
| Đơn vị đã rời seed (`RETIRED_DEPARTMENT_CODES`) | Vẫn hiện như một đơn vị riêng ở sơ đồ tổ chức và danh mục import |
| 17 phạm vi `kind='SUBSIDIARY'` active | Chiếm `uq_scopes_active_department` của 17 Đơn vị                 |
| Hội đồng SKCT pilot (PTSC Marine)     | HĐ SKCT **thứ hai**, roster Thư ký của nó vẫn còn hiệu lực                |

[`seeders/retire.py`](../../backend/scripts/seeders/retire.py) là chỗ **duy nhất** dọn ba lớp đó;
orchestrator gọi nó **sau cùng** ở cả `init` lẫn `baseline` để không giẫm lên chính lượt upsert
vừa chạy. Đường còn lại là `make reset-db`, nhưng nó đòi xoá sạch cả dữ liệu người dùng đã nhập.
Đơn vị **còn** trong `_UNITS` thì không dọn: `upsert_department` tự chuyển hàng cũ về cấp 2 dưới
gốc `TCT` và gỡ `deleted_at`. Danh sách gỡ hiện là `PTSC_MARINE` + `PTSC_GS` (sáp nhập
thành `PTSC_MARINE_GS`) và `PSB` (về một mối với `PVSB`) — test khoá nó không được giao với
`_UNITS`, kẻo seed hồi sinh rồi retire lại xoá ở mỗi lượt.

Xoá **mềm**, theo ma trận ở [`../system-architecture.md §11`](../system-architecture.md). Với
`departments`/`councils` thì `deleted_at` **nằm ở `groups`** (satellite PK = FK) — ghi một chỗ là
tư cách theo nhóm tắt theo, vì `resolver._MEMBERSHIP_SQL` join
`groups … AND g.deleted_at IS NULL AND g.is_active`; **không** phải dọn tay `user_group_roles`.
Xoá cứng thì vướng ba FK `RESTRICT` (`departments.parent_id`, `scopes.department_id`,
`task_classifications.lead_department_id`) và để `ON DELETE SET NULL` âm thầm nuốt
`users.department_id` / `proposals.department_id` / `tasks.lead_department_id`.

**Hai bẫy đã khoá bằng test** ([`test_seed_retire_legacy_org.py`](../../backend/tests/test_seed_retire_legacy_org.py)):

- Bộ phận còn thứ gì bám vào thì **bỏ qua + in cảnh báo**, không xoá. Bộ điều kiện dùng chung
  với nút «Xoá đơn vị» ([`_department_blockers.py`](../../backend/app/services/_department_blockers.py):
  nhân sự, Phòng con, ý tưởng, nhiệm vụ, phiếu phân loại giao chủ trì, lớp đánh giá khả thi), chỉ
  khác là đếm cả Trưởng vì seeder không dời ai về Bộ phận cha.
  `users.department_id` là neo địa hạt của `decision._target_dept_ids`, tắt Bộ phận dưới chân
  người đang thuộc nó là dựng một ghế không neo được vào đâu. Cảnh báo chứ không raise — seeder
  chết giữa chừng vì một dòng dữ liệu lệch thì tệ hơn. Env đang chạy mà PMA/G&S còn người: chuyển
  họ sang PTSC Marine GS ở `/admin/users` rồi seed lại.
- Câu gỡ hội đồng lọc `scope_id IS DISTINCT FROM <HQ>`; trên DB **chưa có** phạm vi HQ thì vế phải
  là `NULL` và điều kiện đúng với **mọi** hàng → phải chặn từ Python trước khi chạy, nếu không nó
  xoá luôn hội đồng HQ.

---

## Liên quan

- [../adr/0017-go-multi-tenant-chi-nhanh.md](../adr/0017-go-multi-tenant-chi-nhanh.md) — WHY của toàn bộ thay đổi.
- [../workflow-spec.md](../workflow-spec.md) — luồng đi tắt `SUBMITTED → IMPLEMENTING → … → CS_EVALUATING`.
- [fast-track-intake.md](fast-track-intake.md) — ai tick được đi tắt.
- [../rbac.md](../rbac.md) — read-scope (a) + roster hội đồng.
- [council-meetings.md](council-meetings.md) — kỳ họp theo `(level, scope_id)`.
