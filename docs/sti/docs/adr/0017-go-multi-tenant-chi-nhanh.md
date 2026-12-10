# ADR-0017: Gỡ multi-tenant — Chi nhánh về dưới CQTCT, một phạm vi duy nhất

- **Status:** Accepted
- **Date:** 2026-08-28 · **Đồng bộ code:** 2026-09-02
- **Deciders:** Chủ dự án (rà soát cơ cấu tổ chức thật trước đợt triển khai đầu tiên)
- **Liên quan:** [single-tenant-scopes.md](../features/single-tenant-scopes.md) (WHAT — bảng `scopes` sau thay đổi) · [fast-track-intake.md](../features/fast-track-intake.md) (luồng đi tắt) · [ADR-0014 RBAC v7](./0014-rbac-v7-hybrid.md) (nguồn của `VALID_GROUP_ROLES`)
- **Spec:** `docs/superpowers/specs/2026-08-28-go-multi-tenant-chi-nhanh-design.md` — đã gỡ 2026-09-02, bản gốc ở git history (commit `355cc268`).

## Context

> Bối cảnh tại thời điểm quyết định (2026-08-28). Từ 2026-10-01 seed trở lại đủ 17 đơn vị, từ
> 2026-10-02 nhãn «Chi nhánh» đổi thành «Đơn vị» — xem mục **Cập nhật 2026-10-01** ở cuối file;
> quyết định một phạm vi không đổi. Từ 2026-10-03 cây ở §1 thay bởi
> [ADR-0018](./0018-goc-cay-tong-cong-ty.md): gốc là Tổng công ty, Đơn vị ngang cấp Cơ quan TCT.

Hệ thống chia **hai tenant**: Cơ quan Tổng công ty (CQTCT) và 17 "Đơn vị thành viên". Cơ chế
này chồng ba tầng lên nhau:

1. **Cây tổ chức hai gốc** — `CQTCT` (`HEADQUARTERS`, level 1) và 17 hàng `departments`
   `org_type='SUBSIDIARY'` đứng **root riêng** (`parent_id IS NULL`, level 1).
2. **Bảng `scopes`** — partition key: 1 hàng `kind='HQ'` + 1 hàng `kind='SUBSIDIARY'` cho mỗi
   Đơn vị; `proposals.scope_id` denormalize xuống từ đây.
3. **Luồng nghiệp vụ tách đôi** — Đơn vị bị **ép** `intake_mode='FAST_TRACK_CS'` (bỏ hẳn nhịp
   đánh giá khả thi), mỗi scope Đơn vị phải tự dựng HĐ SKCT active đủ ủy viên, và luồng Nhiệm
   vụ KHCN **chặn cứng** mọi Bộ phận nằm dưới `SUBSIDIARY`.

Rà lại danh sách 17 đơn vị thì mô hình ấy không khớp thực tế: **12/17 là CTCP/TNHH — pháp nhân
độc lập**, có hệ thống quản lý sáng kiến riêng, không bao giờ dùng chung hệ thống này. 5 đơn vị
còn lại (`PTSC_GS`, `PTSC_MT`, `PTSC_LP`, `PTSC_MARINE`, `PTSC_HN`) là **chi nhánh / đơn vị hạch
toán phụ thuộc / văn phòng đại diện** — **cùng pháp nhân Tổng công ty**, cùng một quy chế sáng
kiến, cùng một hội đồng.

Tức là toàn bộ bộ máy multi-tenant đang phục vụ một tập rỗng: 12 tenant sẽ không bao giờ đăng
nhập, còn 5 đơn vị thật thì bị mô hình ấy **đối xử sai** — mỗi Chi nhánh phải dựng hội đồng
riêng mới chấm được hồ sơ (không dựng thì hồ sơ đứng vĩnh viễn ở `IMPLEMENTATION_REPORTED`),
người của Chi nhánh không nêu được Nhiệm vụ KHCN, và vai trò Trưởng/Thư ký Chi nhánh **không có
một ô quyền nào** — `grants.py` ghi thẳng "D2 — dự trữ, chưa bật".

## Decision

### 1. Cây tổ chức một gốc: CQTCT → (Ban chức năng | Chi nhánh) → Phòng

5 Chi nhánh trở thành `departments` **cấp 2** dưới `CQTCT`, ngang hàng Ban chức năng. 12 pháp
nhân độc lập bị gỡ khỏi seed.

**WHY:** cây tổ chức phải mô tả **một pháp nhân**. Hai gốc là cách nói "đây là hai tổ chức
không liên quan" — sai với 5 chi nhánh, và thừa với 12 công ty con vì họ không có mặt trong hệ
thống. Một gốc thì mọi câu hỏi phạm vi ("Bộ phận này thuộc đâu") có đúng một đường trả lời.

### 2. `org_type` vẫn là mã `SUBSIDIARY`, chỉ đổi nhãn hiển thị thành «Chi nhánh»

Không thêm mã `BRANCH`.

**WHY:** đổi mã enum là đổi `GroupType`, `ANCHOR_BY_TYPE`, `VALID_GROUP_ROLES`, dữ liệu
`group_type_code` trong DB và mọi so sánh chuỗi rải khắp service — một lượng rủi ro lớn để mua
đúng một thứ: cái tên. Nhãn nằm ở `GROUP_TYPE_LABELS` / `GROUP_TYPE_NOUN`, sửa một chỗ là
xong. Mã là danh tính kỹ thuật, nhãn là thứ người dùng đọc; hai cái không cần trùng nhau.

### 3. `scopes` thu về đúng **một** hàng `kind='HQ'` — giữ nguyên schema, KHÔNG drop

Bảng `scopes`, cột `proposals.scope_id`, `AnchorKind.SCOPE` và `CHECK kind IN ('HQ','SUBSIDIARY')`
đều **giữ nguyên**. `resolve_scope()` thôi phân nhánh theo `org_type` và thôi leo cây cha —
mọi Bộ phận đều ra cùng một phạm vi:

```python
select(Scope.id).where(Scope.kind == "HQ", Scope.is_active.is_(True), ...)
    .order_by(Scope.id).limit(1)
```

**WHY giữ bảng:** hội đồng, kỳ họp, neo `scope` của RBAC đều bám `scope_id`. Drop bảng là viết
lại ba nhánh đó để rồi phải dựng lại nếu Tổng công ty mở phân vùng theo khối. Giữ bảng với một
hàng: chi phí bằng không, đường lùi còn nguyên.

**WHY bất biến "một phạm vi" chốt ở SEED chứ không ở CHECK:** siết `CHECK kind IN ('HQ')` ở DB
làm **108 test đỏ** — không phải vì test sai, mà vì bộ test dựng scope `SUBSIDIARY` để chứng
minh chính cái máy phân vùng còn chạy đúng. Siết ở DB là đánh đổi một dòng tài liệu lấy toàn
bộ lưới an toàn của cơ chế mình vừa quyết định giữ lại. Bất biến ấy nay do **seed** giữ, khoá
bằng `tests/test_seed_scopes.py`; đổi lại, `resolve_scope` phải chọn ổn định
(`ORDER BY id LIMIT 1`) chứ không được `scalar_one` — nếu không nó nổ 500 ở đúng môi trường
test mà nó vừa cho phép tồn tại.

### 4. Quyền của Chi nhánh: sao y Ban chức năng, thêm vai trò `DEPUTY` (0-ô)

`(SUBSIDIARY, HEAD\|SECRETARY\|DEPUTY_SECRETARY)` nhận đúng bộ ô của `FUNCTIONAL_DEPT` cùng vai;
`(SUBSIDIARY, DEPUTY)` vào `VALID_GROUP_ROLES` nhưng **không có ô nào** (đọc theo địa hạt, không
ký thay — y như Phó Ban).

Số đếm đổi theo: `VALID_GROUP_ROLES` **28 → 29** cặp; `GROUP_ROLE_GRANT_DEFAULTS` **19 → 22** cặp
/ **116 → 133** ô.

**WHY:** "đi chung luồng" mà không có ô quyền thì Trưởng Chi nhánh không phê duyệt được hồ sơ
của chính đơn vị mình — luồng chung trên giấy, tắc trong thực tế. Neo `dept` của `SUBSIDIARY`
đã lo phần địa hạt: cùng bộ ô không có nghĩa cùng tầm nhìn.

**Hệ quả bắt buộc ở bản dịch v5:** hai ghế mới phải khai vào `V5_EQUIV` (`dept_head`,
`dept_secretary`) chứ **không** đẩy sang `POST_TRANSLATION_GRANTS`. Khai đúng thì test hai chiều
`test_direction_a/b` vẫn soi được cả hai đầu; đẩy sang ngoại lệ là tự tắt một chiều của bất biến.

### 5. Chi nhánh đi **y hệt** Ban chức năng ở cả hai luồng

- **Ý tưởng:** mặc định `NORMAL` (có đánh giá khả thi), được **tick** đi tắt như Ban. Luật ép
  `FAST_TRACK_CS` cho `SUBSIDIARY` gỡ hẳn — nay gửi `FAST_TRACK_CS` từ Bộ phận không phải
  Ban/Chi nhánh thì **báo lỗi**, không âm thầm ép.
- **Nhiệm vụ KHCN:** cổng CQTCT-only (`is_cqtct_department` / `_assert_cqtct`) **xoá hẳn**.
  `intake` chỉ còn từ chối đúng `HEADQUARTERS` (không ai chủ trì bằng chính Cơ quan TCT).
- **Bộ phận phối hợp** vòng khả thi: Chi nhánh được chọn; lớp `5+2N` nhận cả
  `(SUBSIDIARY, SECRETARY\|DEPUTY_SECRETARY\|HEAD)`.
- Ghế Phó (`add_deputy`) mở cho `SUBSIDIARY` để khớp `_ROLES_BY_TYPE`.

**WHY:** ba cổng trên đều là hệ quả của giả định "Đơn vị ở ngoài cơ cấu". Bỏ giả định mà để lại
cổng thì hồ sơ Chi nhánh **kẹt im lặng** — cổng ở
`feasibility_evaluation_service.submit()` là ca đúng như vậy: nó chặn mọi hồ sơ Chi nhánh khỏi
vòng khả thi trong khi mọi nơi khác đã mở, và không có test nào bắt được vì trước đó
`_resolve_intake_mode` đã ép Chi nhánh sang đi tắt nên không hồ sơ nào chạm tới nó.

### 6. Gỡ hẳn block «Xếp hạng theo Phạm vi» ở dashboard + endpoint `/dashboard/scope-leaderboard`

**WHY:** bảng xếp hạng một dòng không phải bảng xếp hạng. So sánh giữa các phạm vi là câu hỏi
chỉ có nghĩa khi có nhiều phạm vi.

## Alternatives Considered

| Phương án | Vì sao loại |
|---|---|
| **Giữ multi-tenant, chỉ xoá 12 công ty con khỏi seed** | Rẻ nhất, nhưng để nguyên 5 Chi nhánh ở thế "tenant riêng": vẫn phải dựng 5 hội đồng, vẫn không nêu được Nhiệm vụ KHCN. Chữa triệu chứng, giữ nguyên bệnh. |
| **Thêm mã `org_type='BRANCH'` riêng cho Chi nhánh** | Đúng về ngữ nghĩa nhưng đắt: đổi `GroupType`, `ANCHOR_BY_TYPE`, `VALID_GROUP_ROLES`, dữ liệu `group_type_code`, và mọi so chuỗi `== "SUBSIDIARY"`. Đổi nhãn mua được cùng kết quả với gần như không rủi ro. |
| **Drop bảng `scopes` + cột `proposals.scope_id`** | "Sạch" hơn nhưng phải viết lại hội đồng, kỳ họp và neo `scope` của RBAC; và nếu sau này TCT phân vùng theo khối thì dựng lại từ đầu. Giữ 1 hàng tốn 0 đồng. |
| **Siết `CHECK kind IN ('HQ')` ở DB** | Chốt bất biến ở tầng cứng nhất, nhưng giết 108 test dựng scope `SUBSIDIARY` để kiểm chính cơ chế phân vùng ta vừa giữ lại. Đổi lưới an toàn lấy một dòng ràng buộc là lỗ. |

## Consequences

**Tích cực**

- Một gốc · một phạm vi · một HĐ SKCT · một HĐ KHCN apex. Hồ sơ Chi nhánh không còn đường nào
  kẹt vì "chưa dựng hội đồng riêng".
- Trưởng/Thư ký Chi nhánh có quyền thật (`19 → 22` cặp có ô), thay cho ghế trang trí "dự trữ".
- Cả hai luồng bớt một trục rẽ: `PROPOSAL_FLOW` ở FE còn **một** mảng, `getWorkflowStepsForOrgType`
  xoá hẳn — trục tiến trình thôi phụ thuộc `org_type`, chỉ còn phụ thuộc `intake_mode`.
- `resolve_scope` thôi leo cây cha; hồ sơ nêu từ đâu cũng ra cùng phạm vi.

**Chi phí / rủi ro**

- **Bắt buộc `make reset-db`** để seed lại cây tổ chức. Baseline `001` KHÔNG đổi (xem §3) nên
  đây là lý do **dữ liệu**, không phải lý do schema — env nào đã `upgrade head` vẫn hợp lệ về
  schema, chỉ là còn 17 root cũ trong bảng.
- Seeder chỉ **THÊM** (upsert / `ON CONFLICT`) nên gỡ 12 mã khỏi seed KHÔNG xoá hàng cũ —
  `backend/scripts/seeders/retire.py` (`retire_legacy_org`, chạy cuối cả `init` lẫn `baseline`) là chỗ
  DUY NHẤT xoá **mềm** 12 Bộ phận đã rời seed + 17 phạm vi `SUBSIDIARY` + hội đồng pilot; Bộ phận
  còn nhân sự / Phòng con / hồ sơ thì bỏ qua kèm cảnh báo chứ không xoá.
- `kind='SUBSIDIARY'` vẫn hợp lệ ở tầng DB và ở kiểu `ScopeKind` của FE. Đọc code mà thấy nhánh
  ấy thì **không phải sót** — bất biến "một phạm vi" nằm ở seed, xem `tests/test_seed_scopes.py`.
- `resolve_scope` KHÔNG được đổi lại thành `scalar_one()`: nó chạy trong bộ test có nhiều hàng
  `scopes`, và `scalar_one` sẽ nổ `MultipleResultsFound` ở ~5 suite.
- FE/BE phải lên **cùng lúc**: `/dashboard/scope-leaderboard` biến mất khỏi contract.

---

## Cập nhật 2026-10-01 — seed trở lại đủ 17 Đơn vị trực thuộc, quyết định một phạm vi KHÔNG đổi

Chủ dự án chốt lại: cả 17 đơn vị vào seed, gồm cả 12 đơn vị từng bị gỡ (phần lớn là CTCP/TNHH),
và cả 17 đều là Bộ phận **cấp 2** dưới `CQTCT` (danh sách ở `_UNITS`,
`backend/scripts/seeders/reference.py`).

- **Không còn đúng:** câu «12/17 … không bao giờ dùng chung hệ thống này» ở Context, câu «12 pháp
  nhân độc lập bị gỡ khỏi seed» ở §1 và vế «xoá mềm 12 Bộ phận đã rời seed» ở Consequences.
  `retire_legacy_org` nay chỉ dọn 17 phạm vi `SUBSIDIARY` + hội đồng pilot; `upsert_department` hạ
  hàng gốc riêng cũ xuống cấp 2 và gỡ `deleted_at` của hàng bản trước đã xoá mềm — chạy lại seed
  trên env cũ là 12 đơn vị ấy trở lại.
- **Giữ nguyên:** một gốc, một phạm vi `HQ`, một HĐ SKCT + một HĐ KHCN apex, chung luồng (§1–§6).
  `org_type` vẫn là mã `SUBSIDIARY` (§2), áp cho cả 17 đơn vị.
- **Nhãn hiển thị** (2026-10-02): «Chi nhánh» ở §2 đổi thành «Đơn vị», vai trò đọc «Trưởng Đơn
  vị», «Thư ký Đơn vị». Chỉ đổi chữ ở `GROUP_TYPE_LABELS`/`GROUP_TYPE_NOUN`; mã enum và ô quyền
  giữ nguyên.
- **Đợt onboard 2** nay là 17 Đơn vị trực thuộc
  ([go-live-checklist.md](../operations/go-live-checklist.md)).

Chi tiết dữ liệu và cách dọn: [single-tenant-scopes.md](../features/single-tenant-scopes.md).

## Cập nhật 2026-10-02 — danh sách đơn vị chính thức

Tên và thứ tự 17 đơn vị theo danh sách đơn vị chính thức: PMA + G&S sáp nhập thành PTSC Marine GS
(mã mới `PTSC_MARINE_GS`), PSB về một mối với PTSC Supply Base (`PVSB`), thêm `PTSC_DN` (Đà Nẵng)
và `PTSC_SM` (Sao Mai). Vì vậy `retire_legacy_org` lại xoá mềm Bộ phận đã rời seed — `PTSC_MARINE`,
`PTSC_GS`, `PSB` — bên cạnh phạm vi `SUBSIDIARY` và hội đồng pilot; câu «nay chỉ dọn …» ở mục trên
không còn đúng. Quyết định một phạm vi không đổi.

## Cập nhật 2026-10-03 — gốc cây là Tổng công ty

§1 thay bởi [ADR-0018](./0018-goc-cay-tong-cong-ty.md): cây nay là
`TCT → (CQTCT → Ban → Phòng \| Đơn vị → Phòng)` với loại nhóm mới `CORPORATION` ở gốc. Đơn vị là
con cấp 2 của Tổng công ty, ngang Cơ quan TCT, không còn nằm dưới nó. §2–§6 giữ nguyên: mã `SUBSIDIARY`, một phạm vi `HQ` (vẫn trỏ
`CQTCT`), ô quyền của Đơn vị, chung luồng với Ban. Riêng cổng «`intake` chỉ từ chối đúng
`HEADQUARTERS`» ở §5 nay so với `CONTAINER_TYPES`, gồm cả gốc Tổng công ty.
