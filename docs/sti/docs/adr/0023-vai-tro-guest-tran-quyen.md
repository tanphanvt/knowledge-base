# ADR-0023: Vai trò Guest cho đồng tác giả ngoài PTSC — trần quyền, ngoại lệ trừ đầu tiên của RBAC v7

- **Status:** Accepted
- **Date:** 2026-11-25 · **Đồng bộ code:** có (migration `011`, nhánh `feat/vai-tro-guest`)
- **Deciders:** Chủ dự án
- **Liên quan:** [ADR-0014](./0014-rbac-v7-hybrid.md) (3 trụ cột, `authorize`) · [rbac.md §1, §5.1](../rbac.md) ·
  [guest-role](../features/guest-role.md) · [draft-mode](../features/draft-mode.md) (khuôn 404-không-403) ·
  [proposal-co-authors](../features/proposal-co-authors.md)

## Context

Ý tưởng cải tiến có khi có **đồng tác giả là người ngoài PTSC**. Họ dùng email `@gmail.com`…, không
có tài khoản Entra ID nên không SSO được, và chỉ cần hai việc: **xem** các Ý tưởng mình tham gia và
**bỏ phiếu** trong vòng đồng thuận báo cáo triển khai.

RBAC v7 là mô hình **cộng dồn thuần**: quyền hiệu lực = nền ∪ vai trò hệ thống ∪ vai trò nhóm ∪ tư
cách theo hồ sơ. Không nguồn nào trừ được. Một tài khoản active, dù không giữ vai trò nào, vẫn:

1. có 26 ô quyền NỀN: tạo Ý tưởng và Nhiệm vụ, đọc Thư viện, Dashboard…;
2. thấy danh sách Ý tưởng mở cho mọi người, và đọc đủ mọi hồ sơ đã đi hết luồng;
3. gọi được khoảng 17 endpoint chỉ đòi đăng nhập, không đòi ô nào. Ví dụ `/users/active` trả cả danh
   bạ nhân sự.

Cấp tài khoản cho người ngoài theo mô hình đó là mở cho họ gần như toàn bộ dữ liệu nội bộ.

## Decision

### 1. Vai trò hệ thống `guest`, đứng riêng

`SystemRoleCode.GUEST = "guest"`, nhãn «Khách (ngoài PTSC)». Migration `011` thêm dòng
`system_roles` (`INSERT … ON CONFLICT DO NOTHING`, bump `rbac_cache_version`), seeder đắp cho DB mới.
`is_guest(user)` đọc `user.system_roles` (selectin) như `is_admin`, không thêm truy vấn.

- **Đứng riêng:** `set_user_system_roles` là cửa ghi vai trò hệ thống duy nhất (form tạo/sửa,
  `/approve`, `/bulk-approve`, `/bulk-assign-role` đều qua đây). Trạng thái cuối có `guest` kèm mã
  khác → 422 `GUEST_ROLE_EXCLUSIVE`.
- **Không thành Guest khi còn ràng buộc:** người đang giữ ghế vai trò nhóm, dòng `record_assignees`,
  `task_assignments`, thành viên đội triển khai Nhiệm vụ, hoặc là `created_by` của Ý tưởng/Nhiệm vụ
  chưa xoá mềm → 422 `GUEST_HAS_ASSIGNMENTS`. Hai lý do. Bước chỉ chủ hồ sơ làm được (nộp báo cáo, nộp lại, sửa kế hoạch)
  sẽ bị hàng rào §3 khoá, hồ sơ kẹt. Và phạm vi đọc §4 chỉ đúng khi Guest giữ 0 ghế.
- Gán hoặc gỡ `guest` → `revoke_all_user_tokens`: phạm vi quyền đổi lớn theo cả hai chiều.
- Phòng/Ban **chỉ** không bắt buộc với Guest. Gỡ `guest` khỏi tài khoản chưa có Phòng/Ban → 422.

### 2. Trần quyền trong `authorize()`, là hằng code

```text
sàn admin  →  TRẦN GUEST  →  quyền NỀN  →  ma trận vai trò HỆ THỐNG  →  vai trò NHÓM + neo
```

Guest dừng ở nhánh 2: được đúng `GUEST_CELLS` (`core/authz/grants.py`) — `proposals:read`,
`implementations:read`, `attachments:read`, `comments:read`, `notifications:read`,
`notifications:update`. Reason mới: `guest_ceiling` / `deny_guest`. Không xuống nền, ma trận hay vai trò
nhóm, kể cả khi dữ liệu bẩn để sót một ghế. `permissions_from_roles` (payload `/auth/me`) trả đúng tập
này, nên FE tự ẩn «Tạo Ý tưởng», ô bình luận, nút tải lên mà không cần điều kiện riêng.

Trần là **hằng code**, không phải dòng ma trận: `guest` không có cột ở tab «Phân quyền», và API ma
trận từ chối ghi quyền cho `guest`. Trần là ranh giới bảo mật, không phải chính sách admin chỉnh.

Bỏ phiếu đồng thuận **không cần ô**. Quyền đến từ phiếu được giao trong vòng đồng thuận, nên Guest chỉ
cần qua cửa đọc kế hoạch.

### 3. Hàng rào route fail-closed `@guest_allowed`

Trần §2 không đụng tới các endpoint chỉ đòi đăng nhập. Endpoint thêm sau cũng mặc định mở. Vì thế
có thêm lớp thứ hai: Guest chỉ vào được endpoint mang dấu `@guest_allowed`
(`api/guest_fence.py`). Mọi endpoint khác trả 403 `PERMISSION_DENIED` và ghi `authz.deny` với reason
`deny_guest_route`.

- **Khoá theo HÀM endpoint** (`request.scope["endpoint"]`), không theo chuỗi đường dẫn. Trên FastAPI
  0.141, `path_format` không mang prefix `/api/v1` và `app.routes` là router lười chưa trải phẳng, so
  chuỗi dễ lệch. Dấu nằm ngay trên endpoint nên người đọc route biết luôn Guest có vào được không.
- **Hai cửa dựng user:** `get_current_active_user` (mọi route Bearer, chạy TRƯỚC kiểm quyền) và
  `get_sse_user` (mọi route SSE; gọi thẳng `user_from_query_token` là đi vòng hàng rào).
- **Khoá hai chiều** ở `tests/test_guest_fence.py`. Tập route mang dấu phải khớp
  `EXPECTED_GUEST_ROUTES`, nên mở thêm cửa là một dòng diff để review. Test còn trải phẳng cây
  router và gọi mọi route Bearer không mang dấu bằng Guest, kỳ vọng 403.
- **Cố ý không mở:** `/me/action-items` (chỉ nuôi Dashboard), `POST …/attachments/signed-url` (cửa tải
  LÊN), stream bình luận Nhiệm vụ, `/users/active`, `/settings/sla`, `/councils/cs-readiness`.

### 4. Phạm vi đọc: chỉ hồ sơ mình tham gia, hồ sơ khác 404

«Tham gia» = đồng tác giả ∪ thành viên đội triển khai Ý tưởng. Guest giữ 0 vai trò nhóm, nên
`read_clause` tự rút còn đúng các nhánh danh tính đó: **không sửa `read_clause`**. Phải chặn thêm ba
chỗ nằm ngoài nó:

1. **Danh sách** (`proposal_service.get_list`) vốn mở cho mọi người: với Guest thì AND `read_clause`,
   cùng draft-gate. Rows và count đọc chung điều kiện.
2. **Nhánh «đã đi hết luồng»** tắt với Guest ở cả 3 biến thể `proposal_visibility.py` và ở
   `record_access.detail_access`. Hồ sơ đã xong là tri thức chung của người trong công ty, không phải
   của khách.
3. **Hồ sơ không tham gia (không phải nháp) → 404 `PROPOSAL_NOT_FOUND`**, không trả `overview`. Áp ở
   trang chi tiết và **mọi** endpoint phụ: lịch sử, tệp, kế hoạch, `report-consensus` (GET, approve,
   reject — 404 đứng trước cổng trạng thái), `feasibility-layers`, danh sách và stream bình luận. Id
   hồ sơ tuần tự, nên 403 / `overview` / 409 đều cho Guest dò được hồ sơ nào tồn tại. Đây là khuôn
   draft-gate.

Bình luận: `can_post = false` với Guest, kể cả khi Guest là bên liên quan của hồ sơ.

**Nhiệm vụ đóng hẳn ở luật đọc** (`can_read_task` và ba hình còn lại của nó), kể cả `CLOSED` và kể
cả khi Guest giữ `department_id` trùng Bộ phận chủ trì. Hàng rào route không đủ: @mention, ô gợi ý
`/mentionable` và thông báo trả lời bình luận hỏi luật đọc thay cho người khác, rồi đưa tên hồ sơ tới
người được hỏi.

### 5. Guest chỉ được xếp vào hai ô

`services/_guest_gate.py`:

- `assert_no_guests` chạy ở mọi cửa ghi xếp người: nhóm thường trực (Ban/Phòng, Hội đồng, Ban TGĐ,
  Thư ký riêng…), `record_assignees`, `task_assignments`, đội kế hoạch Nhiệm vụ. Vi phạm → 422
  `GUEST_NOT_ASSIGNABLE`. Nhóm thường trực và `record_assignees` chỉ kiểm id mới thêm. `PlanEngine.allows_guest_team` mặc định `False`, chỉ đội triển
  khai Ý tưởng bật: luồng mới nào quên khai thì Guest bị chặn, không lọt vào.
- `non_guest_clause` lọc các danh sách ứng viên: ứng viên nhóm ở `/admin/groups`, ứng viên Hội đồng
  Nhiệm vụ, và `/users/active`. `/users/active` chỉ trả Guest khi có `?include_guests=true`, dùng ở ô
  Đồng tác giả, trang soạn kế hoạch Ý tưởng và bước xem lại của wizard tạo Ý tưởng.
- Đồng tác giả và đội triển khai **Ý tưởng** nhận Guest.
- Import Excel: `check_owner` từ chối Guest làm chủ hồ sơ. Cột «Email đồng tác giả» vẫn khớp Guest
  theo email, đó chính là mục đích.

### 6. FE: vỏ riêng, không gate quyền bằng vai trò

Persona `guest` có 3 mục nav: «Ý tưởng tôi tham gia», «Thông báo», «Hồ sơ cá nhân».
`guestRedirectTarget` đưa mọi đường dẫn khác về `/proposals`. Ô chọn người có nhóm «Khách ngoài
PTSC»; bảng Thành viên có chip «Khách»; form tạo tài khoản có ô «Khách (ngoài PTSC)». Tick ô này thì
khoá các vai trò khác và Phòng/Ban thành không bắt buộc.

Hộp thoại duyệt tài khoản SSO và duyệt/gán vai trò hàng loạt **không** có ô Khách. Tài khoản chờ
duyệt đến từ Microsoft SSO, tức là nhân sự nội bộ, và `approve_user` vẫn đòi Phòng/Ban. Guest chỉ
tạo ở form «Thêm thành viên».

`isGuest` chỉ chọn vỏ. Thao tác vẫn gate bằng `can()` và cờ BE. Bốn chỗ gate theo persona vì không ô
nào phân biệt được: trang chi tiết không dựng badge SLA và cảnh báo HĐ SKCT (hai endpoint bị rào),
trang Hồ sơ ẩn link «Ý tưởng của tôi», và menu người dùng hiện «Đổi mật khẩu» chỉ với Guest — người
nội bộ đăng nhập SSO nên mục này vẫn ẩn (quyết định 2026-09-23), còn Guest không có SSO.

### 7. Email: không sửa code

Thông báo và link đặt lại mật khẩu của Guest đi qua outbox và `EMAIL_ALLOWLIST` như mọi tài khoản,
không có lối vòng. Muốn Guest nhận mail thì thêm địa chỉ của họ (hoặc `*`) vào allowlist.

## Alternatives Considered

| Hướng | Mô tả | Được | Mất |
| --- | --- | --- | --- |
| **1. Vai trò hệ thống `guest`** ✅ | Thêm `guest` vào `system_roles`, tick ở form như `admin`/`member`; `authorize()` có trần Guest đối xứng sàn admin; service bảo đảm Guest đứng riêng | Đúng cách nghĩ «gán vai trò»; không thêm cột; form chỉ thêm một ô tick | «Đứng riêng» chỉ chặn ở service, DB không tự chặn |
| 2. Cột `users.account_type` | Cột mới + CHECK: guest thì không vai trò, không Phòng/Ban | DB tự bảo đảm | Thêm một khái niệm song song với vai trò; form có công tắc riêng; mọi chỗ đọc vai trò phải xét thêm cột |
| 3. Chỉ gỡ quyền nền + vá tay 17 endpoint | Không có hàng rào | Ít code nhất | Endpoint thêm sau mở cho Guest — loại |

Chủ dự án chọn **Hướng 1**. Các lựa chọn con đã loại:

- **Trần là dòng ma trận admin chỉnh được.** Loại: một lần tick nhầm là vỡ trần mà nhật ký chỉ ghi
  «đã sửa ma trận».
- **Allowlist route theo chuỗi đường dẫn.** Loại: lệch prefix và router lười (§3).
- **403 ở endpoint phụ cho Guest ngoài luồng.** Loại: id tuần tự nên 403 là kênh dò hồ sơ tồn tại.
- **Mở `/me/action-items` để Guest thấy «đến lượt bỏ phiếu».** Loại: route đòi `dashboard:read` và
  chỉ nuôi Dashboard. Guest biết qua thông báo, email và trạng thái hồ sơ trên danh sách của mình.
- **Chuyển tài khoản tạm `legacy-…@import.invalid` thành Guest, cho chủ hồ sơ tự mời Guest, bắt đổi
  mật khẩu lần đầu, 2FA.** Ngoài phạm vi. Hồ sơ cũ cần gắn Guest thì gộp bằng script.

## Consequences

- **RBAC:** catalog giữ **81 ô**, `CUSTOM_ASSIGNABLE` giữ nguyên. `system_roles` 2 → **3 mã**. Công
  thức quyền hiệu lực hết cộng dồn thuần: Guest **chỉ** có `GUEST_CELLS`, không nguồn nào cộng thêm.
- **Endpoint mới mặc định ĐÓNG với Guest.** Muốn mở thì gắn `@guest_allowed` và thêm dòng vào
  `EXPECTED_GUEST_ROUTES`. Endpoint đọc dữ liệu hồ sơ được mở cho Guest phải giữ luật 404 của §4.
- **Cửa xếp người mới** phải gọi `assert_no_guests`, danh sách ứng viên mới phải lọc
  `non_guest_clause`. Chưa có test quét tự động cho việc này: `tests/test_guest_assignment_gates.py`
  khoá từng cửa đã biết, cửa mới là việc của người review.
- **«Guest đứng riêng» không có ràng buộc DB.** Dữ liệu sửa tay bằng SQL có thể làm lệch. Trần §2 vẫn
  chặn quyền, nhưng phạm vi đọc §4 khi đó sẽ rộng theo ghế sót.
- **Mã lỗi mới:** `GUEST_ROLE_EXCLUSIVE`, `GUEST_HAS_ASSIGNMENTS`, `GUEST_NOT_ASSIGNABLE` (đều 422).
- **Hồ sơ nạp Excel cũ** vẫn gắn tài khoản tạm. Không có chuyển đổi tự động.
- **Khe hở đã biết, ngoài phạm vi:** `user_from_query_token` (cửa SSE) kiểm `is_active` nhưng không
  kiểm `account_status` như `get_current_active_user`. Khe hẹp vì cửa cấp vé đã kiểm và vé chỉ sống
  60s, nhưng nên đồng bộ ở một việc riêng.

### Ghi chú phát hành

- Thứ tự deploy: migration `011` → backend → frontend. Không đổi dữ liệu cũ, không cần bảo trì.
- Email cho Guest chỉ đi khi địa chỉ của họ (hoặc `*`) có trong `EMAIL_ALLOWLIST`. Trước khi bật, gửi
  thử tới một địa chỉ gmail để chắc relay SMTP của công ty cho gửi ra ngoài `ptsc.com.vn`. Khi chưa
  bật, Guest chỉ thấy thông báo trong app và không tự lấy lại được mật khẩu. Cách làm:
  [guest-role §8](../features/guest-role.md).

### Đường lùi

Lùi code thuần (`rollback_production`) chỉ an toàn **khi chưa có ai giữ `guest`**: code bản `010`
không biết mã này, dòng `system_roles` còn đó nhưng không cấp gì cho ai. Đã có Guest thì code cũ coi
họ là tài khoản nội bộ đủ 26 ô nền, đọc được danh sách mở và hồ sơ đã xong: trần và hàng rào biến
mất. Phải khoá tài khoản Guest **trước** khi lùi code (gỡ vai trò `guest` cũng được, nhưng khi đó
phải chọn Phòng/Ban cho họ).

`alembic downgrade 010` **từ chối** khi còn tài khoản giữ `guest` (`RuntimeError` nêu số tài khoản).
Xoá dòng role sẽ CASCADE gỡ tư cách và biến Guest thành tài khoản không vai trò mà vẫn có quyền nền,
nên migration không tự làm. Gỡ vai trò `guest` trước rồi hạ cấp lại. Xoá tài khoản không đủ: xoá là
xoá mềm, dòng `user_system_roles` vẫn còn và vẫn bị đếm.
