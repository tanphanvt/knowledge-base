# Microsoft SSO (Entra ID) — Định danh tập trung

Spec cho **đăng nhập bằng tài khoản Microsoft** (Entra ID, single-tenant PTSC): trùng email với account
có sẵn → **link ngay** (không tách account); email chưa có → **tạo account chờ duyệt**, admin gán
Phòng/Ban + role rồi phê duyệt — hệ thống KHÔNG tự gán role/department, chỉ tạo account.

> **Trạng thái:** đã implement 2026-07-24. Nguồn chân lý là code:
> `backend/app/api/v1/auth_sso.py` · `backend/app/services/sso_service.py` ·
> [`user_service.py`](../../backend/app/services/user_service.py) · [ADR-0012](../adr/0012-microsoft-sso-backend-confidential-client.md).

---

## 1. Quyết định đã chốt (WHY)

| Quyết định | Chọn | Vì sao |
|---|---|---|
| Phạm vi account | **Single-tenant PTSC** (`ENTRA_TENANT_ID`) | Email do tổ chức quản lý → auto-link theo email an toàn; loại rủi ro tenant lạ tự đặt email trùng. |
| Kiến trúc OAuth | **Backend confidential client** — Auth Code + PKCE, toàn bộ ở BE | Khớp [ADR-0001](../adr/0001-backend-managed-jwt.md): SSO chỉ thay bước *xác minh danh tính*; session/refresh/logout giữ nguyên. `client_secret` không ra browser. Không thêm MSAL.js vào FE. |
| Thư viện | `msal` (Python, chính chủ Microsoft) | Tự quản state/nonce/PKCE + validate id_token; sync → bọc `asyncio.to_thread` ([ADR-0007](../adr/0007-async-cpu-bound-threadpool.md)). |
| Password login | **Giữ song song** | User cũ đăng nhập mật khẩu như thường. User sinh từ SSO không có mật khẩu (đặt sau qua forgot-password nếu muốn). |
| Màn admin duyệt | **Gộp vào `/admin/users`** | Tab/bộ lọc "Chờ duyệt" + tái dụng DepartmentTreePicker + role checkbox từ form sẵn có. |
| Account mới | **Pending, không phiên** | Đúng yêu cầu: hệ thống chỉ tạo account; admin duyệt mới vào được app. |

**Ngoài phạm vi (YAGNI):** không sync department/role từ Entra groups, không SCIM, không đổi luồng
forgot/reset password, không provider khác (Google…), không lưu bất kỳ token Microsoft nào.

---

## 2. Data model — baseline `001`

Bảng `users` ([user.py](../../backend/app/models/user.py)) thêm/sửa:

| Cột | Kiểu | Ghi chú |
|---|---|---|
| `azure_oid` | `VARCHAR(64) NULL` | Claim `oid` — định danh **bất biến** của account Entra (sống sót khi đổi email/UPN). Partial-unique `uq_users_azure_oid` `WHERE deleted_at IS NULL AND azure_oid IS NOT NULL` (nhất quán index email lower). |
| `account_status` | `VARCHAR(20) NOT NULL DEFAULT 'active'` + CHECK `IN ('active','pending')` | Lifecycle account. **Không trộn** với `is_active` (kill-switch của admin — nghĩa khác). Data cũ mặc `active`. |
| `hashed_password` | → **nullable** | User sinh từ SSO chưa có mật khẩu. Login password gặp `NULL` → vẫn chạy dummy bcrypt rồi 401 (timing-safe, không lộ account SSO-only). |

Không bảng mới (flow state OAuth nằm trong cookie ký JWT — §4). Seed thêm 1 user demo
`account_status='pending'` (không role/dept/password, `azure_oid` giả) để dev/e2e thấy màn duyệt.

---

## 3. Endpoints mới

### `GET /api/v1/auth/microsoft/login` (public, rate limit như login 5/min/IP)
1. `settings.sso_microsoft_enabled == False` → 404.
2. msal `initiate_auth_code_flow(scopes=[], redirect_uri=ENTRA_REDIRECT_URI, prompt="select_account")`
   — scopes rỗng = chỉ OIDC mặc định (openid/profile/offline_access; refresh token MS bị bỏ, không lưu).
3. Flow dict (state, nonce, code_verifier…) → JWT ký `JWT_SECRET_KEY`, `type="oauth_flow"`, TTL 10′ →
   cookie `ms_auth_flow` httpOnly, `secure=settings.cookie_secure`, **`samesite=lax` cố định**
   (cookie này chỉ round-trip top-level navigation BE ↔ Microsoft, không dính cross-origin FE→BE
   nên không cần theo `COOKIE_SAMESITE`), path hẹp `/api/v1/auth/microsoft`.
4. `302` → `auth_uri` của Microsoft.

### `GET /api/v1/auth/microsoft/callback` (public, rate limit 5/min/IP)
**Luôn `302` về FE, không bao giờ trả JSON** (UX chuẩn OAuth): thành công → `{FRONTEND_BASE_URL}/sso-complete`;
lỗi → `{FRONTEND_BASE_URL}/sso-complete?error=<CODE>`. Xử lý:

1. Đọc + verify cookie `ms_auth_flow` (thiếu/hết hạn → `SSO_STATE_EXPIRED`); clear cookie (one-shot).
2. Microsoft trả `?error=access_denied` (user bấm hủy) → `SSO_CANCELLED`.
3. `acquire_token_by_auth_code_flow(flow, query_params)` qua `asyncio.to_thread` — msal validate
   state/nonce/PKCE + đổi code lấy `id_token` (đến trực tiếp từ token endpoint qua TLS + client secret).
   Lỗi → `SSO_FAILED`.
4. Claims: check `tid == ENTRA_TENANT_ID` (defense-in-depth, authority đã khoá tenant) → sai: `SSO_FAILED`.
   Lấy `oid`, email = claim `email` fallback `preferred_username`, tên = `name`. Email normalize `.lower()`.
   Thiếu `oid` hoặc không rút ra được email dạng hợp lệ → `SSO_FAILED` (không tạo gì).
5. **Matching 3 bậc** (`sso_service.authenticate_microsoft`, mỗi bậc đều bỏ qua row soft-deleted):

| Bậc | Điều kiện | Hành động |
|---|---|---|
| 1 | `azure_oid == oid` | Đăng nhập. Email Entra ≠ email local → **không** tự đổi, chỉ log warning (admin sửa tay nếu cần). |
| 2 | Email khớp account chưa link | **Link**: set `azure_oid=oid`, audit `SSO_ACCOUNT_LINKED`, đăng nhập. Không đụng role/dept/tên sẵn có ("đồng bộ" = cùng account, không phải sync data). Account đó đã link oid **khác** → `SSO_EMAIL_CONFLICT` (không ghi đè). |
| 3 | Không ai khớp | **Tạo pending**: email + `full_name` từ claims, password NULL, dept NULL, roles rỗng, `account_status='pending'`, audit `SSO_ACCOUNT_CREATED`, notification `ACCOUNT_PENDING_APPROVAL` fan-out **role admin** (+ email outbox). KHÔNG cấp phiên → `SSO_ACCOUNT_PENDING`. |

6. Guard trước khi cấp phiên: `is_active == False` → `SSO_ACCOUNT_DISABLED`; `account_status == 'pending'`
   (login lại khi chưa duyệt) → `SSO_ACCOUNT_PENDING`.
7. Cấp phiên = tái dụng nguyên login thường: `issue_refresh_token` + set cookie `refresh_token` → 302
   `/sso-complete`. FE tự silent-refresh lấy access token (§6). `logger.info auth.sso.success` như login.

Transition + notification + audit **cùng transaction** (commit duy nhất ở `get_db()` — chuẩn
[code-standards §4](../code-standards.md)); side-effect DB của bậc 2/3 phải commit được cả khi kết cục là
redirect lỗi (`SSO_ACCOUNT_PENDING` vẫn PHẢI giữ account vừa tạo → router SSO catch domain error và trả
RedirectResponse thay vì raise xuyên `get_db`).

### `POST /api/v1/users/{user_id}/approve` — gate `require_permission("users","manage")`
Body `UserApproveRequest { department_id: int ≥ 1, role_codes: list[str] min 1 }` — **bắt buộc cả hai**,
admin phải chọn tay (hệ thống không auto-gán). Xử lý:
- Target không tồn tại → 404; `account_status != 'pending'` → 409 `USER_NOT_PENDING`.
- Guard gán role như create_user (`_assert_can_assign`: cần `users.assign_role`; gán `admin` phải là admin).
- Set `department_id`, tạo `UserRole` rows, `account_status='active'` + audit `USER_APPROVE`
  + notification `ACCOUNT_APPROVED` cho user (+ email outbox "Tài khoản đã được phê duyệt") — cùng transaction.
- Response: `UserRead`.

**Từ chối** = tái dụng `DELETE /api/v1/users/{user_id}` (soft-delete sẵn có, audit `USER_DELETE`).
Partial-unique index bỏ qua row deleted → user đó SSO lại sau này sẽ tạo yêu cầu pending mới. Không endpoint mới.

`PATCH /users/{id}` với user pending vẫn hoạt động bình thường nhưng **không** đổi được `account_status`
— chỉ `approve` mới kích hoạt.

---

## 4. Bảo mật

- **Authority khoá tenant** `https://login.microsoftonline.com/{ENTRA_TENANT_ID}` + check lại claim `tid`.
- **state + nonce + PKCE** do msal sinh/validate; flow state trong cookie httpOnly ký JWT TTL 10′,
  one-shot — stateless, multi-worker safe, không cần bảng.
- **Không lưu access/refresh token Microsoft** — chỉ cần identity, không gọi Graph.
- `oid` là khoá định danh chính; email **chỉ** dùng đúng một lần lúc link đầu (bậc 2).
- Feature flag `SSO_MICROSOFT_ENABLED=false` mặc định — cả 2 endpoint 404 khi tắt; demo public
  (Vercel/Render) không bật.
- Rate limit: `/login` 60/min/IP (`SSO_START_RATE` — bước này không nhận mật khẩu, mà một Đơn vị
  sau NAT ra chung một IP; KT-50). `/callback` chung trần đăng nhập `LOGIN_RATE_LIMIT`, bucket theo
  flow cookie đã ký, cookie thiếu/hỏng thì theo IP.
- Login password: `hashed_password IS NULL` → dummy bcrypt + 401 chung chung (chống enumeration, giữ timing).
- Chặn `pending` ở **mọi cổng phiên**: login password (403 `ACCOUNT_PENDING`), `/auth/refresh`,
  `get_current_active_user` ([deps.py](../../backend/app/api/deps.py)), impersonate (400) — dù pending
  không thể có token, vẫn chặn defense-in-depth.

---

## 5. Blast radius `account_status='pending'` (checklist khi implement)

Nguyên tắc: **mọi query/picker user-facing đang lọc `is_active` phải lọc thêm `account_status='active'`** —
pending chưa phải "người dùng" của hệ thống:

- [`users.py`](../../backend/app/api/v1/users.py): `GET /users/active` (picker), `GET /users/impersonation-candidates`, `GET /users/department/{id}`.
- `GET /users` (list admin): **không** ẩn pending — thêm query param `account_status` để FE lọc tab; `UserRead` thêm `account_status` + `sso_linked: bool` (computed `azure_oid IS NOT NULL`; không expose `azure_oid` raw).
- Notification fan-out `_resolve_role_recipient_ids`: pending không role nên tự loại; không sửa.
- Grep lúc implement: mọi `User.is_active.is_(True)` / `is_active == True` ngoài danh sách trên.
- **Từ 2026-10-05 (KT-26)** luật này có tên: `User.can_sign_in` (hybrid ở `models/user.py` — chưa
  xoá mềm · `is_active` · `account_status='active'`), dùng được cả trong câu SQL lẫn trên object.
  Mọi cửa xếp ghế (`/admin/groups`, ghế Trưởng/Thư ký/Phó Bộ phận, Thư ký riêng NCTQ) trả **422**
  khi người nhận còn chờ duyệt; `_seat_lookup`, lượt chấm lớp khả thi, cờ ⚠ của cây tổ chức và
  Health đọc cùng thuộc tính. Câu lọc người dùng được mới thì gọi nó, đừng chép lại ba vế.

---

## 6. Frontend

| Chỗ | Thay đổi |
|---|---|
| [login.tsx](../../frontend/src/app/routes/login.tsx) | **Nút "Đăng nhập bằng Microsoft" là hành động CHÍNH** — navy đặc, đứng đầu (`window.location.href = {API_BASE}/auth/microsoft/login`); form email/mật khẩu gập sau cửa "Đăng nhập bằng email & mật khẩu" và nút submit lùi về `outline` để chỉ còn MỘT nút primary. Hiện khi `GET /api/v1/config` trả `sso_microsoft_enabled: true`; chưa có config → `SsoSlotSkeleton` giữ chỗ (không đoán bừa, không nhảy layout); cờ tắt/hỏng → không có nút lẫn cửa gập, form mở sẵn như cũ. Đọc `?sso_error=` để hiện banner lỗi tiếng Việt **và mở sẵn form** (thông điệp đang mời dùng mật khẩu). |
| `Icons.tsx` | Thêm `IconMicrosoft` (logo 4 ô, inline SVG — KHÔNG lucide). |
| Route public mới `/sso-complete` | Không query `error` → `setSessionHint()` ([sessionHint.ts](../../frontend/src/features/auth/sessionHint.ts)) → `refreshAccessToken()` → navigate `/`. `error=SSO_ACCOUNT_PENDING` → màn "Tài khoản đang chờ phê duyệt" (icon + giải thích + nút về đăng nhập). `SSO_CANCELLED` → về `/login` lặng lẽ. Code khác → `/login?sso_error=<code>`. |
| `/admin/users` | Tab/bộ lọc "Chờ duyệt" (badge đếm từ `meta.total` của query `account_status=pending`); row pending: badge "Chờ duyệt", nút **Duyệt** (mở `ApproveUserDialog`: DepartmentTreePicker + role checkbox — tái dụng từ [UserFormDialog](../../frontend/src/features/admin/components/users/UserFormDialog.tsx), validate đủ dept + ≥1 role) và **Từ chối** (`dialog.confirm` → DELETE). Duyệt/Từ chối thao tác tại danh sách; trang chi tiết `/admin/users/:id` chỉ hiển thị trạng thái (giữ diff nhỏ — thêm sau nếu cần). |
| `usersApi.ts` | Thêm `approveUser(id, body)`; regen `pnpm gen:api`. |

Map error code → thông điệp: `SSO_ACCOUNT_PENDING` (chờ duyệt — màn riêng, tông trung tính),
`SSO_ACCOUNT_DISABLED` ("Tài khoản đã bị vô hiệu hóa"), `SSO_EMAIL_CONFLICT` ("Email này đã liên kết
tài khoản Microsoft khác — liên hệ quản trị viên"), `SSO_STATE_EXPIRED` ("Phiên đăng nhập hết hạn, thử lại"),
`SSO_FAILED` ("Đăng nhập Microsoft thất bại, thử lại hoặc dùng mật khẩu").

authStore / silent refresh / logout: **không đổi** — phiên SSO là phiên thường.

---

## 7. Notification & email

| Type (UPPER_SNAKE theo convention) | Người nhận | Link FE | Email outbox |
|---|---|---|---|
| `ACCOUNT_PENDING_APPROVAL` | role `admin` (fan-out `_admin_recipients`) | qua inbox `/notifications` (message chỉ rõ; admin mở `/admin/users?status=pending`) | ✅ thêm vào `EMAIL_NOTIF_TYPES` |
| `ACCOUNT_APPROVED` | user vừa được duyệt | qua inbox `/notifications` | ✅ (user thấy in-app lần đầu đăng nhập; email là kênh chính) |

Audit actions mới ([audit/actions/auth.py](../../backend/app/audit/actions/auth.py)): `SSO_ACCOUNT_CREATED`,
`SSO_ACCOUNT_LINKED`, `USER_APPROVE`.

---

## 8. Config

`Settings` ([config.py](../../backend/app/core/config.py)) — nhóm mới, default tắt:

```
SSO_MICROSOFT_ENABLED=false
ENTRA_TENANT_ID=            # GUID tenant PTSC
ENTRA_CLIENT_ID=            # App registration
ENTRA_CLIENT_SECRET=
ENTRA_REDIRECT_URI=         # vd https://api.../api/v1/auth/microsoft/callback — phải khớp EXACT với Azure
```

`model_validator`: `SSO_MICROSOFT_ENABLED=true` ⟹ đủ 4 giá trị còn lại. Thêm vào
`backend.env.example` cả 3 env (local/uat/production). FE **không có cờ riêng** — đọc
`sso_microsoft_enabled` qua `GET /api/v1/config`, nên bật/tắt SSO chỉ cần restart backend,
không build lại FE. Dependency mới: `msal` (backend, uv).

Setup Azure: runbook [`docs/operations/entra-id-setup.md`](../operations/entra-id-setup.md) — đăng ký app
single-tenant, platform **Web**, redirect URI từng env (lưu ý local: hostname trong `ENTRA_REDIRECT_URI`
phải khớp exact và BE phải bind địa chỉ browser gọi được), client secret + hạn xoay vòng, tuỳ chọn
"User assignment required" phía Enterprise App nếu muốn giới hạn nhân sự được dùng app.

---

## 9. Testing

- **BE (pytest, mock msal** — patch `ConfidentialClientApplication` trong `sso_service`): bậc 1/2/3 matching;
  link conflict (`SSO_EMAIL_CONFLICT`); pending re-login; `is_active=False`; `tid` lệch; state cookie
  thiếu/hết hạn; cancel; **account pending vẫn tồn tại sau redirect lỗi** (transaction-boundary — dùng
  real-txn override, xem memory bug cũ); approve happy/404/409/guard role; login password với password NULL;
  refresh + deps chặn pending; picker `/users/active` loại pending.
- **FE (vitest):** nút MS render theo env; `/sso-complete` đủ nhánh; ApproveUserDialog validate + submit;
  banner `sso_error`.
- **E2E:** không chạy Microsoft thật trong CI — luồng admin duyệt chạy ở `admin-user-approval.spec.ts`
  trên tài khoản pending do `createPendingSsoAccount` dựng (`helpers/pending-account.ts` →
  `sso_pending_account.py` gọi đúng hàm matching bậc 3 của callback, không INSERT tay); luồng OAuth
  chỉ smoke thủ công theo runbook.

---

## 10. Deliverables docs khi ship

ADR-0012 (backend confidential client) · cập nhật [`system-architecture.md §5`](../system-architecture.md)
· 1 dòng tóm tắt trong `AGENTS.md` (mục Authentication) · index [`docs/features/README.md`](README.md)
· runbook entra-id-setup · env examples 4 môi trường.
