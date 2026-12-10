# Đồng tác giả Ý tưởng

> Ngày cập nhật: 2026-11-06
> Phạm vi: **chỉ luồng Ý tưởng** — Nhiệm vụ KHCN không có khái niệm này (đội thực hiện đã là roster `TASK_TEAM`).

---

## 1. Ý nghĩa

Một Ý tưởng có **một chủ hồ sơ** (`proposals.created_by`) và tối đa **10 đồng tác giả**. Đồng tác giả
là người được **ghi nhận** (vinh danh, «của tôi», xuất báo cáo) và được **đọc** hồ sơ; họ **không có
quyền ghi** — chủ hồ sơ vẫn là người duy nhất thao tác luồng. Chủ hồ sơ không bao giờ nằm trong danh
sách đồng tác giả (422 nếu gửi).

## 2. Dữ liệu và cửa ghi

Bảng `proposal_co_authors` (migration `008_dong_tac_gia`, PK `(proposal_id, user_id)`, `sort_order`),
junction **hard-delete**. `Proposal.co_authors` là relationship `viewonly` — ĐỪNG ghi qua ORM collection.
Cửa ghi DUY NHẤT: `sync_proposal_co_authors` (`services/_co_authors.py`, replace-all, chỉ `flush()`).

- Trần 10 người nằm ở schema Pydantic, không ở service.
- Mọi kiểm người dùng (tồn tại, chưa xoá mềm, `is_active`) chỉ áp cho id **mới thêm**: đồng tác giả
  đã gắn mà sau đó bị khoá hay bị xoá mềm vẫn giữ được khi lưu lại danh sách (gửi lại nguyên mảng
  không bị 422). Câu lỗi không liệt kê id thô.
- FE (`CoAuthorField`) giữ id người đã nghỉ qua mọi lượt chọn, hiện tên họ (từ `co_authors` của hồ sơ)
  kèm nhãn «đã nghỉ» và nút gỡ riêng — họ chỉ rời hồ sơ khi chủ hồ sơ chủ động gỡ.
- Import Excel ghi với `require_active=False` (tài khoản placeholder `@import.invalid`). Từ 2026-11-12
  cột «Email đồng tác giả» gắn thẳng tài khoản thật khi email khớp, chỉ vị trí trống mới ra placeholder
  ([excel-history-import.md §2](./excel-history-import.md)).
- Cửa sửa: cùng cửa sổ với các trường khác — `DRAFT`/`SUBMITTED`.
- Audit: `proposal.create` (tạo, lưu nháp, nộp) mang `co_authors` khi danh sách không rỗng; sửa
  ghi `co_authors_added`/`co_authors_removed` ở `proposal.update`.

## 3. Thông báo

`PROPOSAL_CO_AUTHOR_ADDED` bắn **một lần lúc nộp** (báo tất cả) và khi sửa ở `SUBMITTED` (chỉ báo
người **mới thêm**). Ở `DRAFT` không báo gì.

## 4. Đọc hồ sơ

- Đồng tác giả nằm trong `read_clause` (phạm vi «thuộc về», như đội triển khai) và trong
  `can_view_proposal_bulk` → `access_level = full`.
- Cổng nháp **không đổi**: nháp chỉ chủ nhân + admin thấy, đồng tác giả cũng không.

## 5. Xung đột lợi ích — «phía tác giả»

`author_side_ids` (`core/scope_access.py`) = **chủ hồ sơ ∪ đội triển khai ∪ đồng tác giả** là nguồn
duy nhất cho: ẩn chi tiết điểm chấm, loại cặp chấm hộ (Python + SQL: `proxy_read_clause`,
`_proxy_card_clause`) và chặn thông báo tiến độ chấm. Thêm một nơi mới cần «ai là tác giả» thì gọi
hàm này, đừng tự ghép tập.

## 6. «Của tôi», Vinh danh, Xuất báo cáo

- `authored_by_clause` nuôi `get_my_contribution` và bộ lọc danh sách `created_by` — giờ nghĩa là
  **tác giả chính hoặc đồng tác giả**.
- Vinh danh: bảng cá nhân cộng **+1 mỗi người trên mỗi hồ sơ KHÁC NHAU** cho chủ hồ sơ ∪ đồng tác giả
  (người kiêm cả hai vai vẫn +1). Bảng đơn vị không đổi; nhãn đơn vị ở bảng cá nhân là đơn vị của
  **chính người đó**.
- Xuất `.xlsx`: cột «Đồng tác giả» ngay sau «Tác giả».

## 7. Đội ngũ triển khai điền sẵn

Khi kế hoạch triển khai chưa có đội VÀ hồ sơ có ít nhất một đồng tác giả đang hoạt động: điền sẵn
chủ hồ sơ (`PRINCIPAL`) + các đồng tác giả đó (`MEMBER`), chia đều %, người đầu nhận phần dư. Hồ sơ
một tác giả giữ đội trống như cũ (điền mỗi chủ hồ sơ 100% thì thêm ai cũng vượt trần 100%). Sau đó
đội **độc lập** với danh sách đồng tác giả — sửa bên này không kéo bên kia.

## 8. Backfill (migration 008)

Chép các `MEMBER` của đội (≠ chủ hồ sơ) sang đồng tác giả, **chỉ** cho hồ sơ import lịch sử (history
`from_status IS NULL` và note `Import lịch sử từ Excel`). Idempotent.
