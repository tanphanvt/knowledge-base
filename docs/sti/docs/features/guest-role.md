# Vai trò Guest — đồng tác giả ngoài PTSC

> Ngày cập nhật: 2026-11-25
> Phạm vi: **chỉ luồng Ý tưởng**. Guest không đọc và không được xếp vào bất kỳ vai trò nào của Nhiệm
> vụ KHCN.
> Quyết định và phương án đã loại: [ADR-0023](../adr/0023-vai-tro-guest-tran-quyen.md).

---

## 1. Ý nghĩa

Guest (nhãn «Khách (ngoài PTSC)») là tài khoản cho **đồng tác giả người ngoài PTSC**: email gmail…,
không có tài khoản Entra ID nên không SSO được. Guest đăng nhập bằng email + mật khẩu do admin cấp và
chỉ làm được:

1. **Xem** các Ý tưởng mình tham gia: đồng tác giả ∪ thành viên đội triển khai, không gồm nháp. Đủ
   các tab, chỉ đọc: tải được tệp, đọc bình luận, lịch sử, kế hoạch triển khai.
2. **Đồng ý / từ chối (kèm lý do)** trong vòng đồng thuận báo cáo triển khai khi có phiếu.
3. Đọc thông báo của mình, xem hồ sơ cá nhân, đổi mật khẩu, đăng xuất. Mục «Đổi mật khẩu» ở menu
   người dùng (`Header.tsx`) chỉ hiện với Guest; người nội bộ đăng nhập SSO nên vẫn ẩn.

Guest không tạo Ý tưởng, không bình luận, không tải tệp lên, không sửa kế hoạch.

## 2. Ba lớp chặn độc lập

| Lớp | Ở đâu | Chặn gì |
| --- | --- | --- |
| **Trần quyền** | `authorize()` ngay sau sàn admin (`core/authz/decision.py`) | Mọi ô ngoài `GUEST_CELLS` → `deny_guest`. Không xuống nền / ma trận / vai trò nhóm |
| **Hàng rào route** | `api/guest_fence.py`, chạy ở `get_current_active_user` (Bearer) và `get_sse_user` (SSE) | Mọi endpoint không mang dấu `@guest_allowed` → 403 `PERMISSION_DENIED`, log `deny_guest_route` |
| **Phạm vi đọc** | `proposal_service.get_list`, `proposal_visibility.py` × 3, `record_access.detail_access` | Hồ sơ không tham gia → không có trong danh sách, chi tiết và endpoint phụ trả 404 |

Mỗi lớp tự đứng được. Trần không đụng tới các endpoint chỉ đòi đăng nhập (`/users/active`,
`/settings/sla`…), nên phải có hàng rào. Hàng rào mở `GET /proposals/{id}` cho Guest, nên phải có phạm
vi đọc để Guest không đọc được hồ sơ của người khác.

### 2.1 `GUEST_CELLS` (`core/authz/grants.py`)

`proposals:read` · `implementations:read` · `attachments:read` · `comments:read` ·
`notifications:read` · `notifications:update`.

Là hằng code. `guest` không có cột ở tab «Phân quyền», và `PUT /admin/permissions/matrix` từ chối ghi
cho `guest`. `/auth/me` trả đúng 6 ô này, nên FE tự ẩn mọi nút cần ô khác. Bỏ phiếu đồng thuận không
cần ô: quyền đến từ phiếu được giao.

### 2.2 Route mở cho Guest

Danh sách khoá ở `EXPECTED_GUEST_ROUTES` (`backend/tests/test_guest_fence.py`):

- Phiên: `POST /auth/logout-all`, `POST /auth/sse-ticket`, `GET /auth/me`, `POST /auth/change-password`.
  Đăng nhập, refresh, `/auth/logout`, quên/đặt lại mật khẩu và `/config` không qua cửa dựng user nên
  không cần dấu.
- Ý tưởng: `GET /proposals`, `GET /proposals/{id}`, `…/history`, `…/feasibility-layers`,
  `…/report-consensus` (GET + `approve` + `reject`), `GET /implementations/{id}/plan`.
- Tệp: danh sách + `…/attachments/{aid}/download`. **Không** `signed-url` (cửa tải lên).
- Bình luận Ý tưởng: danh sách + stream. **Không** stream bình luận Nhiệm vụ.
- Thông báo: danh sách, `unread-count`, `counts`, chi tiết, `PATCH …/read`, `POST /read-all`, stream.

**Thêm endpoint mới:** mặc định Guest bị 403. Muốn mở thì đặt `@guest_allowed` ngay dưới
`@router.<method>(...)` (trên `@limiter.limit`) và thêm dòng vào `EXPECTED_GUEST_ROUTES`. Test thứ hai
trải phẳng cây router và gọi mọi route Bearer không mang dấu bằng Guest, kỳ vọng 403.

## 3. Tài khoản Guest

- **Tạo:** tab «Thành viên» → «Thêm thành viên», tick «Khách (ngoài PTSC)». Tick vào thì các vai trò
  khác bị bỏ tick và khoá; Phòng/Ban thành không bắt buộc (`UserCreate.department_id` chỉ được trống
  khi `role_codes` có `guest`). Hộp thoại duyệt tài khoản SSO và duyệt/gán vai trò hàng loạt **không**
  có ô Khách: tài khoản chờ duyệt là nhân sự nội bộ đăng nhập Microsoft, và `approve_user` vẫn đòi
  Phòng/Ban.
- **Đứng riêng:** `set_user_system_roles` (cửa ghi vai trò hệ thống duy nhất) chặn `guest` kèm mã
  khác → 422 `GUEST_ROLE_EXCLUSIVE`.
- **Chuyển người sẵn có thành Guest** bị chặn 422 `GUEST_HAS_ASSIGNMENTS` khi người đó còn ghế vai
  trò nhóm, `record_assignees`, `task_assignments`, thành viên đội triển khai Nhiệm vụ, hoặc là chủ
  (`created_by`) của Ý tưởng/Nhiệm vụ chưa xoá mềm. Guest không bao giờ là chủ hồ sơ.
- **Gỡ `guest`** khỏi tài khoản chưa có Phòng/Ban → 422, phải chọn Phòng/Ban cùng lúc.
- Gán hoặc gỡ `guest` → `revoke_all_user_tokens` (đăng xuất mọi phiên), như mọi lần đổi vai trò hệ
  thống ở form sửa.
- Bảng Thành viên hiện chip «Khách».

## 4. Đọc hồ sơ

- **Danh sách** `GET /proposals`: Guest → AND `read_clause` (giữ 0 vai trò nhóm nên rút về đồng tác giả
  ∪ đội triển khai) + draft-gate. Danh sách mở cho mọi người là của tài khoản nội bộ; Guest là ngoại lệ
  duy nhất. Rows và count đọc chung điều kiện.
- **Hồ sơ đã đi hết luồng** không mở cho Guest: nhánh `is_record_done` / `completed_at` tắt với Guest
  ở cả 3 biến thể `proposal_visibility.py` và ở `detail_access`. Sửa luật đọc thì phải sửa đồng bộ cả
  bốn chỗ.
- **Hồ sơ không tham gia (không phải nháp) → 404 `PROPOSAL_NOT_FOUND`**, không bao giờ `overview`.
  Áp ở `GET /proposals/{id}` và mọi endpoint phụ: lịch sử, tệp, kế hoạch, `report-consensus`
  (GET/approve/reject; 404 đứng trước cổng trạng thái để 409 không lộ trạng thái), lớp khả thi, danh
  sách và stream bình luận. Id hồ sơ tuần tự, nên 403 là kênh dò hồ sơ tồn tại. Người nội bộ vẫn nhận
  403 như cũ.
- **Bình luận:** `can_post = false` với Guest. FE ẩn ô soạn và nút «Trả lời» theo cờ này.
- **Nhiệm vụ: không đọc được gì**, kể cả `CLOSED`, kể cả khi `department_id` trùng Bộ phận chủ trì
  (tài khoản chuyển sang Guest giữ nguyên Phòng/Ban). Một luật ở bốn chỗ: `can_read_task`,
  `_can_view_bulk`, `viewable_task_ids_for_actor`, `detail_access` (Task → `overview`,
  `get_task_for_detail` 404). Hàng rào route không đủ: @mention, ô gợi ý `/mentionable` và thông báo
  trả lời bình luận hỏi luật đọc thay cho người khác, nên Guest không được nhắc tên, không nhận tên
  Nhiệm vụ qua thông báo.
- **Thông báo trả lời bình luận** gửi tác giả bình luận cha là Guest chỉ khi Guest còn đọc được hồ sơ
  (`CommentEngine._parent_author_if_reader`). Người nội bộ giữ hành vi cũ.
- **Hộp thư:** thẻ tóm tắt Ý tưởng (`proposal`) dựng từ dữ liệu hiện tại, nên với Guest là `null` khi
  họ không còn đọc được hồ sơ (`viewable_proposal_ids_for_actor`); hình payload giữ nguyên.
- Tab «Đánh giá sáng kiến» không bao giờ gọi `GET /proposals/{id}/council-members` với Guest: Guest
  luôn thuộc phía tác giả, nên BE trả `scorecards_visible = false`.

## 5. Đồng thuận báo cáo và thông báo

Guest nằm trong đội triển khai thì có phiếu trong vòng `IMPLEMENTATION_CONSENSUS` như mọi thành viên
(`report_consensus_service`). Cửa đọc là `assert_can_read_implementation_plan`. Guest biết đến lượt
qua thông báo trong app, email (khi allowlist cho phép, §8.2) và trạng thái hồ sơ trên danh sách của
mình. `/me/action-items` **không** mở: route đó đòi `dashboard:read` và chỉ nuôi Dashboard.

## 6. Xếp người: Guest chỉ đứng ở hai ô

Hai ô duy nhất: **đồng tác giả Ý tưởng** (`sync_proposal_co_authors`) và **thành viên đội triển khai
Ý tưởng** (`implementation_plan_service`, `allows_guest_team = True`). Mọi cửa khác dùng
`services/_guest_gate.py`:

| Cửa | Cơ chế |
| --- | --- |
| Nhóm thường trực (`group_member_service`): Ban/Phòng/Đơn vị, Trưởng/Phó, Hội đồng, Ban TGĐ, Thư ký riêng, khen thưởng… | `assert_no_guests` trên id mới thêm → 422 `GUEST_NOT_ASSIGNABLE` |
| `record_assignee_service` (HĐ Nhiệm vụ, đội hồ sơ Nhiệm vụ) | như trên |
| `task_assignment_service` | như trên |
| Kế hoạch Nhiệm vụ (`PlanEngine`): Đội ngũ, phụ trách và hỗ trợ của phân kỳ/công việc | `allows_guest_team = False` mặc định → `assert_no_guests` |
| Ứng viên `/admin/groups/{id}/candidates`, ứng viên Hội đồng Nhiệm vụ, `GET /users/department/{id}` | `non_guest_clause()` |
| `GET /users/active` | loại Guest, trừ khi `?include_guests=true` |

Nhóm thường trực và `record_assignees` chỉ kiểm id **mới thêm**: lưu lại một danh sách có sẵn ghế cũ
không nổ.

`include_guests=true` chỉ dùng ở ô Đồng tác giả, trang soạn kế hoạch Ý tưởng và bước xem lại của
wizard tạo. Payload có cờ `is_guest`; ô chọn người gom Guest vào nhóm **«Khách ngoài PTSC»**, đứng ngay
trước «Chưa gán đơn vị».

Người nhận nhắc SLA lưu theo ghế `{group_type, role}`, không lưu người. Guest giữ 0 ghế nên tự đứng
ngoài, không cần chặn.

**Import Excel:** `check_owner` (`_import_common.py`, chung importer Ý tưởng + Nhiệm vụ) từ chối Guest
làm người đề xuất / chủ hồ sơ. Cột «Email đồng tác giả» vẫn khớp Guest theo email.

## 7. FE — vỏ Guest

- `isGuest(roles)` (`features/auth/lib/permissions.ts`) **chỉ chọn vỏ**. Gate thao tác vẫn là `can()`
  và cờ BE.
- Persona `guest` (`role-view.ts`). Sidebar và MobileNav có đúng 3 mục: «Ý tưởng tôi tham gia»
  (`/proposals`) · «Thông báo» · «Hồ sơ cá nhân». Logo trỏ về `/proposals`. Hàng đợi «Chờ tôi xử lý»
  không gọi.
- `guestRedirectTarget` (`app/guestRoutes.ts`), chạy ở `ProtectedLayout`: chỉ `/proposals`,
  `/proposals/:id`, `/notifications`, `/ho-so` ở lại; mọi đường dẫn khác về `/proposals`.
- Danh sách: tiêu đề «Ý tưởng tôi tham gia»; ẩn bộ lọc Phòng/Ban, Lĩnh vực và nút nháp; không gọi
  `/domains/`.
- Chi tiết: không dựng badge SLA (`/settings/sla`) và cảnh báo HĐ SKCT (`/councils/cs-readiness`), vì
  hai endpoint này bị rào. Nút «Lập kế hoạch triển khai» trong tab Kế hoạch gate bằng
  `implementations:edit_plan`.
- Trang Hồ sơ ẩn link «Ý tưởng của tôi».
- Menu người dùng hiện «Đổi mật khẩu» (`ChangePasswordModal`) chỉ với Guest.

## 8. Vận hành

### 8.1 Tạo tài khoản Guest

1. Admin → «Thành viên» → «Thêm thành viên»: email của khách, họ tên, mật khẩu ban đầu, tick «Khách
   (ngoài PTSC)», để trống Phòng/Ban.
2. Gửi mật khẩu cho khách qua kênh riêng. App không bắt đổi mật khẩu lần đầu; khách tự đổi ở menu
   người dùng («Đổi mật khẩu»).
3. Chủ hồ sơ thêm khách ở ô «Đồng tác giả» và/hoặc «Thêm thành viên» đội triển khai, nhóm «Khách
   ngoài PTSC».

### 8.2 Bật email cho Guest

Đường email **không có lối riêng** cho Guest: thông báo và link đặt lại mật khẩu đi qua outbox và
`EMAIL_ALLOWLIST` như mọi tài khoản. Allowlist so khớp **đúng địa chỉ** (hoặc `*`), không theo tên
miền. Ngoài allowlist thì outbox đánh `SKIPPED`.

1. **Thử relay trước:** đặt tạm một địa chỉ gmail thử nghiệm vào `EMAIL_ALLOWLIST`, kích một mail (vd
   «Quên mật khẩu» của tài khoản đó), xem bảng `email_outbox` chuyển `SENT` và mail tới hộp gmail. Chưa
   kiểm relay SMTP của công ty có cho gửi ra ngoài `ptsc.com.vn` không.
2. Thêm email của từng Guest (hoặc `*`) vào `EMAIL_ALLOWLIST` trong env backend, rồi khởi động lại
   backend.

Khi allowlist chưa có địa chỉ Guest: Guest chỉ thấy thông báo trong app, và «Quên mật khẩu» không tới
tay họ. UI admin không có nút đặt hộ mật khẩu («Đặt lại mật khẩu» là gửi mail). Admin đặt mật khẩu mới
qua API `POST /users/{id}/password` ([rbac.md §10](../rbac.md)).

### 8.3 Gộp tài khoản tạm từ import Excel

Đồng tác giả nạp từ Excel trước đây nằm ở tài khoản tạm `legacy-…@import.invalid` (đang khoá). Không
có chuyển đổi tự động. Cần gắn hồ sơ cũ cho Guest thì làm bằng **script thủ công**, trong một
transaction, chạy thử rồi rollback trước khi commit:

1. Tạo tài khoản Guest (§8.1).
2. Đổi `user_id` ở `proposal_co_authors` và `implementation_team_members` từ tài khoản tạm sang Guest.
3. Xoá mềm tài khoản tạm.

Tài khoản tạm là **chủ hồ sơ** (`created_by`) thì không gộp sang Guest được, vì Guest không làm chủ
hồ sơ. Các lần nạp sau tự gắn Guest khi cột «Email đồng tác giả» khớp email
([excel-history-import.md](./excel-history-import.md)).

### 8.4 Deploy và lùi

Migration `011` → backend → frontend, không đổi dữ liệu cũ. `alembic downgrade 010` từ chối khi còn
người giữ `guest`. Lùi code khi đã có Guest thì phải khoá các tài khoản Guest trước, vì code cũ không có
trần. Chi tiết: [ADR-0023 §Đường lùi](../adr/0023-vai-tro-guest-tran-quyen.md).

## 9. Vì sao thiết kế như vậy

- **Vai trò hệ thống, không phải cột `account_type`:** đúng cách nghĩ «gán vai trò», không thêm khái
  niệm song song. Đổi lại, «đứng riêng» chỉ chặn ở service.
- **Trần là hằng code:** một lần tick nhầm ở ma trận không được phép mở quyền cho người ngoài.
- **Hàng rào theo hàm endpoint, fail-closed:** endpoint thêm sau tự đóng. Dấu nằm ngay trên endpoint
  nên không lệch prefix như so chuỗi đường dẫn.
- **404 thay 403:** id tuần tự; 403/`overview` cho Guest dò được hồ sơ nào tồn tại (khuôn draft-gate).

## 10. Test khoá

| Test | Khoá gì |
| --- | --- |
| `tests/test_guest_authz.py` | Trần: đúng `GUEST_CELLS`, `deny_guest` kể cả ô nền và khi sót vai trò nhóm; ma trận ẩn và chặn ghi |
| `tests/test_guest_fence.py` | Allowlist khớp `EXPECTED_GUEST_ROUTES`; mọi route Bearer không dấu → 403; cửa SSE |
| `tests/test_guest_visibility.py` | Danh sách + count, hồ sơ đã xong vẫn ẩn, chi tiết và endpoint phụ 404, đồng thuận, Nhiệm vụ đóng ở cả bốn hình câu hỏi |
| `tests/test_guest_comment_notifications.py` | @mention, `/mentionable`, thông báo trả lời bình luận không đưa tên Nhiệm vụ/Ý tưởng tới Guest không đọc được; thẻ tóm tắt ở hộp thư |
| `tests/test_guest_assignment_gates.py` | Từng cửa xếp người 422, ứng viên không có Guest, hai ô nhận Guest, import |
| `tests/test_guest_user_admin.py` | Tạo không Phòng/Ban, đứng riêng, `GUEST_HAS_ASSIGNMENTS`, thu hồi phiên |
| `tests/test_migration_011_vai_tro_guest.py` | Lên/xuống, xuống bị từ chối khi còn Guest |

**Điểm mù đã biết:** cửa xếp người MỚI không có test quét tự động, người review phải kiểm có
`assert_no_guests` / `non_guest_clause`. `user_from_query_token` (cửa SSE) kiểm `is_active` nhưng không
kiểm `account_status`; nằm ngoài phạm vi việc này.
