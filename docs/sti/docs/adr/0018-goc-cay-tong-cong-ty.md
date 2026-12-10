# ADR-0018: Gốc cây tổ chức là Tổng công ty — thêm loại `CORPORATION`

- **Status:** Accepted
- **Date:** 2026-10-03 · **Đồng bộ code:** 2026-10-03
- **Deciders:** Chủ dự án (rà sơ đồ tổ chức ở `/admin/groups` với thực tế)
- **Liên quan:** [ADR-0017](./0017-go-multi-tenant-chi-nhanh.md) (§1 bị thay; §2–§6 giữ nguyên) ·
  [single-tenant-scopes.md](../features/single-tenant-scopes.md) ·
  [admin-ia.md §3c](../features/admin-ia.md) · [rbac.md §2](../rbac.md)
- **Spec:** không đưa vào repo (quy ước TL-08 ở [docs/README.md](../README.md)) — nội dung đã gộp
  vào ADR này và các feature doc ở dòng «Liên quan».

## Context

ADR-0017 §1 dựng cây một gốc `CQTCT → (Ban chức năng \| Đơn vị) → Phòng`: 17 Đơn vị nằm **dưới**
Cơ quan Tổng công ty, ngang hàng Ban chức năng. Về tổ chức thật thì sai — Cơ quan Tổng công ty là bộ
máy văn phòng gồm các Ban; Đơn vị không thuộc bộ máy ấy mà đứng **ngang cấp** với nó, cùng thuộc Tổng
công ty. Sơ đồ ở `/admin/groups` vì thế vẽ 17 Đơn vị trong mục «Cơ quan Tổng công ty», và số người
của Cơ quan TCT gộp luôn người của 17 Đơn vị.

## Decision

### 1. Gốc thật trong DB: `TCT → (CQTCT → Ban → Phòng \| Đơn vị → Phòng)`

Thêm hàng `departments` mã `TCT` («Tổng công ty PTSC», cấp 1). `CQTCT` và 17 Đơn vị là con cấp 2 của
nó; Ban chức năng, Ban TGĐ, HĐQT, BKS cấp 3 dưới CQTCT; Phòng và Đầu mối khen thưởng cấp 4. `level` =
độ sâu thật của node.

**WHY gốc thật, không vẽ gốc ảo ở FE:** số người, picker, panel chi tiết và mọi tính năng sau này
cùng đọc một cây. Gốc ảo thì dữ liệu vẫn sai (CQTCT vẫn gộp người của Đơn vị) và mỗi nơi đọc cây phải
tự dựng lại cái gốc ấy.

### 2. Loại nhóm mới `CORPORATION` — không tái dùng `HEADQUARTERS`

`GroupType.CORPORATION`: 0 vai trò, neo `dept`, satellite `departments`, nhãn «Tổng công ty». Số loại
nhóm **13 → 14**; `VALID_GROUP_ROLES` (29 cặp), ô quyền (22 cặp / 133 ô) và catalog (78 ô) **không
đổi** vì loại mới không có vai trò.

**WHY:** tái dùng `HEADQUARTERS` thì gốc mang nhãn «Cơ quan Tổng công ty», và `seed_scopes` (chọn
phạm vi HQ theo `group_type_code = 'HEADQUARTERS'`) gặp hai hàng. ADR-0017 §2 tránh thêm mã khi
**đổi tên** một loại đang có dữ liệu; ở đây là node mới, không có dữ liệu cũ nào phải chuyển.

### 3. «Node chứa» là một hằng: `CONTAINER_TYPES = {CORPORATION, HEADQUARTERS}`

Khai ở `core/authz/vocabulary.py`. Mọi cổng so với hằng này, không so thẳng một mã: không làm Bộ phận
nêu ý tưởng, không chủ trì Nhiệm vụ, import Nhiệm vụ từ chối, màn admin chỉ xem, «Quyền hiệu lực»
không có dòng ghế. FE (`getProposingDeptDefault`) không gợi ý mặc định khi người dùng gắn thẳng vào
node chứa.

Khác `HEADQUARTERS` đúng một điểm, có chủ ý: `CORPORATION` **không** thuộc `_STAFFED_UNIT_TYPES` —
không ai thuộc thẳng Tổng công ty nên node gốc không nhận người điều chuyển vào.

**WHY một hằng:** cổng chặn rải ở 5 file backend. So thẳng `"HEADQUARTERS"` thì thêm node chứa là
phải nhớ đủ 5 chỗ; sót một chỗ là gốc TCT lọt vào picker hay validation mà không test nào đỏ.

### 4. Phạm vi HQ vẫn trỏ `CQTCT`

**WHY:** `resolve_scope` không đọc cây. Trỏ sang `TCT` chỉ đổi nhãn hội đồng mà không mua được gì.

### 5. Gốc `TCT` đi qua `_selectable()` của `department_service`

Không đưa `CORPORATION` vào `NON_ORG_UNIT_TYPES` / `NON_SELECTABLE_DEPT_CODES`.

**WHY:** `_build_tree` bỏ node có cha bị lọc, nên lọc gốc là `/departments/tree` rỗng. Picker loại
TCT bằng **loại** (không thuộc loại chọn được). Khoá ở `test_get_tree_giu_goc_tong_cong_ty`.

_Cập nhật 2026-10-05 (KT-28):_ `_selectable()` nay là `selectable_clause()` ở
`services/_assignable_departments.py`, dùng chung cho cửa đọc lẫn bốn cửa ghi; cửa ghi cũng loại
TCT bằng loại.

### 6. Picker hai khối, sơ đồ xếp theo `sort_order`

- Picker Bộ phận và picker chọn người chia khối «Cơ quan Tổng công ty» (con của node `HEADQUARTERS`)
  và «Đơn vị trực thuộc» (mọi `SUBSIDIARY` ngoài nó). Cách nhận hai khối nằm ở một chỗ:
  `features/departments/lib/orgKhoi.ts`.
- Sơ đồ tổ chức xếp node con theo `sort_order` rồi tên. A→Z đẩy Cơ quan TCT vào giữa 17 Đơn vị;
  picker vốn đã theo `sort_order`.

### 7. `get_department_subtree_ids` đi hết các tầng

Hàm cũ chỉ xuống tới cháu. Từ gốc `TCT` cháu mới là Ban, nên Phòng cấp 4 rơi khỏi số người của Tổng
công ty. Nay hàm đi theo chiều rộng, có `DEPARTMENT_MAX_DEPTH` chặn vòng cha–con. Quyền không đổi vì
không ghế nào nằm ở TCT hay CQTCT.

## Alternatives Considered

| Phương án | Vì sao loại |
|---|---|
| **Gốc ảo chỉ vẽ ở màn admin**, DB giữ gốc CQTCT | Rẻ, nhưng dữ liệu vẫn sai: CQTCT gộp người của Đơn vị, và mỗi nơi đọc cây phải tự dựng gốc. |
| **Tái dùng `HEADQUARTERS` cho node TCT** | Nhãn sai, và `seed_scopes` gặp hai hàng `HEADQUARTERS`. |
| **Đưa Đơn vị lên thành gốc riêng** | Quay lại cây hai gốc mà ADR-0017 đã bỏ. |
| **Migration `002` chuyển dữ liệu** | Không đổi schema nên không cần. UAT/prod do chủ dự án reset; dev chạy lại seed là cây tự chuyển. |

## Consequences

**Tích cực**

- Sơ đồ khớp thực tế. Cơ quan TCT chỉ còn đếm người của các Ban; Tổng công ty đếm toàn bộ.
- Quyền, phạm vi đọc, dashboard và hai luồng nghiệp vụ không đổi: hai node chứa đều 0 vai trò.

**Chi phí / rủi ro**

- **Dữ liệu phải chuyển cây.** Baseline `001` không đổi. Dev chạy `make reset-db` hoặc chạy lại seed
  (`upsert_department` cập nhật `parent_id`/`level`/`sort_order` của hàng đã có). UAT/prod reset
  theo [database-rebuild.md](../operations/database-rebuild.md).
- **FE và BE lên cùng lượt.** FE cũ chỉ tìm `HEADQUARTERS` ở tầng gốc, gặp gốc `CORPORATION` thì
  picker rỗng.
- `DEPARTMENT_MAX_DEPTH = 4` đã dùng hết. Thêm tầng thứ năm thì phải nâng hằng này.
- `?level=` của `GET /departments` đổi nghĩa: cấp 2 nay là CQTCT + 17 Đơn vị. FE không dùng tham
  số này.
