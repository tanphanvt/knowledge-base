# Đăng nhập hộ (Impersonation)

Tài liệu Reference cho tính năng **admin mượn danh một người dùng khác** để nhìn hệ thống đúng như
họ thấy — công cụ hỗ trợ/chẩn đoán khi có người báo "tôi không thấy nút X". Đây là tính năng
**quyền lực nhất trong hệ thống**, nên tài liệu này ghi rõ cả những gì nó **không** làm.

> **Nguồn chân lý:**
> [`backend/app/api/v1/auth.py`](../../backend/app/api/v1/auth.py) (`/impersonate`, `/stop-impersonation`),
> [`backend/app/api/v1/users.py`](../../backend/app/api/v1/users.py) (`/impersonation-candidates`),
> [`backend/app/services/user_service.py`](../../backend/app/services/user_service.py) (`list_impersonation_candidates`),
> [`backend/app/schemas/auth.py`](../../backend/app/schemas/auth.py) (`impersonator_id` trong token + user),
> [`backend/app/core/authz/catalog.py`](../../backend/app/core/authz/catalog.py) (`users:impersonate`), [`core/config.py`](../../backend/app/core/config.py) (`IMPERSONATION_ENABLED`),
> [`frontend/src/features/impersonation/`](../../frontend/src/features/impersonation/) (banner + picker + cổng `useCanImpersonate`),
> [`frontend/src/stores/authStore.ts`](../../frontend/src/stores/authStore.ts) (`startImpersonation`/`stopImpersonation` + nhánh refresh).

---

## 1. Mô hình — access-only, refresh cookie không đụng tới

Nguyên tắc trung tâm: **mượn danh chỉ đổi access token, tuyệt đối không đụng refresh cookie.**

```
Admin đăng nhập bình thường
  ├── access token (15′, in-memory)      ← sẽ bị THAY bằng token của target
  └── refresh cookie httpOnly (7 ngày)   ← GIỮ NGUYÊN của admin, là gốc tin cậy để thoát

POST /auth/impersonate {user_id}
  → access token mới:  sub = target.id,  claim thêm  impersonator_id = admin.id
  → refresh cookie:    KHÔNG set-cookie, KHÔNG rotate, KHÔNG revoke

POST /auth/stop-impersonation
  → đọc access token hiện tại  → lấy impersonator_id
  → đối chiếu với refresh cookie (phải cùng người)  → mint lại access token admin
```

Hệ quả trực tiếp: phiên mượn danh **tự hết sau tối đa 15 phút** nếu không làm gì; và vì cookie vẫn
là của admin nên đường thoát luôn còn, kể cả khi tab bị đóng.

---

## 2. Cổng vào — ai được mượn danh, mượn được ai

### 2.1 Quyền

Action `users:impersonate` ([catalog.py](../../backend/app/core/authz/catalog.py)):

- **Không** thuộc quyền nền và **không vai trò nào** cấp → chỉ tới được qua **sàn admin**
  (`admin_floor` ở [decision.py](../../backend/app/core/authz/decision.py)); sàn này un-lockoutable
  nên admin luôn có kể cả khi chưa seed DB.
- Ô SYSTEM khai `is_delegable=False` (`_SYSTEM_CELLS`), và **KHÔNG nằm trong
  `CUSTOM_ASSIGNABLE["users"]`** (chỉ có `read_department`) → không thể ủy quyền cho role tuỳ chỉnh
  qua ma trận quyền runtime của trang admin. Đây là chốt chặn cố ý: quyền này không được rò ra
  ngoài admin bằng thao tác cấu hình.

### 2.2 Cờ môi trường

`IMPERSONATION_ENABLED` ([config.py](../../backend/app/core/config.py)), **mặc định `false`** từ
2026-09-30 (KT-16) — local/uat khai `true` trong `backend.env`; thiếu dòng là tắt.
Đặt `false` → `POST /auth/impersonate` trả **403 "Chức năng đăng nhập hộ đã tắt"** ngay trước mọi
xử lý khác. Dùng để tắt hẳn ở production thật.

FE đọc cùng cờ qua `GET /api/v1/config` (khoá `impersonation_enabled`, 2026-09-23) và ẩn **cả hai**
lối vào: mục «Đăng nhập hộ (test)» ở menu Header và nút «Đăng nhập hộ» ở `/admin/users/:id`, qua hook
chung `useCanImpersonate`. Config chưa về thì coi như tắt: hiện trước rồi rút lại là mời admin bấm
vào một lỗi 403.

> Lưu ý: cờ chỉ chặn `/impersonate`. `/stop-impersonation` vẫn hoạt động — tắt cờ giữa chừng không
> nhốt admin trong danh tính đang mượn.

### 2.3 Bốn điều kiện với người bị mượn danh

`POST /auth/impersonate` từ chối nếu target:

| Điều kiện | Mã lỗi | Thông báo |
|---|---|---|
| Chính là admin đang thao tác | 400 | Không thể mượn danh chính mình |
| Không tồn tại | 404 | Không tìm thấy người dùng |
| `is_active = false` | 400 | Tài khoản không hoạt động |
| `account_status != 'active'` (tài khoản SSO chờ duyệt) | 400 | Tài khoản chưa được phê duyệt |
| Có role `admin` | 403 | Không thể mượn danh quản trị viên |

**Admin không mượn danh admin** — chặn leo thang ngang và giữ audit trail đọc được (mỗi hàng
`auth.impersonate_start` luôn là admin → non-admin).

---

## 3. API

| Method | Path | Quyền | Rate limit |
|---|---|---|---|
| GET | `/api/v1/users/impersonation-candidates` | `users.impersonate` | — |
| POST | `/api/v1/auth/impersonate` | `users.impersonate` | `30/minute`/user |
| POST | `/api/v1/auth/stop-impersonation` | (không cần permission — xác thực bằng cặp token) | `30/minute`/user |

### 3.1 `POST /auth/impersonate`

Body `{ "user_id": int }`. Trả nguyên shape `LoginResponse`:

```jsonc
{ "success": true, "data": {
    "access_token": "…",           // sub = target.id, claim impersonator_id = admin.id
    "token_type": "bearer",
    "expires_in": 900,            // = JWT_ACCESS_TOKEN_EXPIRE_MINUTES × 60 (mặc định 15′)
    "user": {                       // UserTokenData của TARGET
      "id": 42, "email": "…", "full_name": "…",
      "roles": ["member"],
      "department_id": 7,
      "permissions": { … },         // effective_permissions(target) — quyền THẬT của target
      "impersonator_id": 1          // cờ để FE biết đang mượn danh
    } } }
```

`permission_cache.ensure_fresh(db)` được gọi trước khi tính `effective_permissions`, để token mượn
danh phản ánh ma trận quyền vừa chỉnh ở trang admin.

### 3.2 `POST /auth/stop-impersonation`

Không có body. Đọc **hai** thứ và bắt chúng khớp nhau:

1. Access token ở header `Authorization` → phải giải mã được và **có** `impersonator_id`; không có
   → 400 "Không ở trạng thái mượn danh".
2. Cookie `refresh_token` → phải giải mã được, và `sub` phải **bằng đúng** `impersonator_id`; lệch
   → 403 "Phiên admin không khớp".

Rồi kiểm tra row refresh token trong DB **đủ 3 mốc**, y hệt `/auth/refresh`:

```python
if (record is None
        or record.revoked_at is not None
        or record.expires_at <= now
        or record.absolute_expires_at <= now):
    raise 401 "Phiên admin đã hết hạn"
```

> ⚠️ **`revoked_at` là mốc dễ quên nhất** (soát CSO 2026-07-28). Thiếu nó thì cookie admin **đã bị
> thu hồi** (do đổi mật khẩu hoặc logout-all) vẫn đúc được access token admin mới, rồi impersonate
> tiếp — lặp mãi tới khi hết hạn tuyệt đối. Đường này **không** áp grace window 60s như rotation
> của `/auth/refresh`: đây không phải đường rotation.

Cuối cùng: admin phải còn `is_active`, rồi mint access token admin **không** kèm `impersonator_id`.

### 3.3 `GET /users/impersonation-candidates`

Trả flat list đã enrich sẵn để picker nhóm/lọc client-side (không phân trang):

```ts
interface Candidate {
  id: number; full_name: string; email: string;
  department_id: number | null; department_name: string | null;
  dept_rank: 'HEAD' | 'DEPUTY' | 'SPECIALIST' | null;
  councils: { council_id, council_name, title_code, title_label }[];
}
```

- Chỉ user `deleted_at IS NULL` + `is_active` + `account_status = 'active'`; **admin bị loại**
  (mượn danh admin vốn đã bị chặn ở §2.3, loại luôn khỏi danh sách cho khỏi bấm nhầm).
- `dept_rank` (RBAC v6 — đọc GHẾ tại chính Ban đó): `HEAD` = giữ ghế `HEAD` · `DEPUTY` = giữ ghế
  `DEPUTY`/`SECRETARY`/`DEPUTY_SECRETARY` · `SPECIALIST` = còn lại, miễn có Ban.
- `councils`: chỉ membership còn active của council còn active.

---

## 4. Frontend

### 4.1 Vào — picker ở Header

[Header.tsx](../../frontend/src/app/Header.tsx) gate nút bằng `useCanImpersonate()`, tức `can(perms,
'users:impersonate')` (đọc quyền từ BE, **không** suy từ role) **và** cờ `impersonation_enabled` (§2.2). Mở
[`ImpersonatePicker`](../../frontend/src/features/impersonation/ImpersonatePicker.tsx) qua
`uiStore.impersonatePickerOpen`; picker nhóm ứng viên theo **hội đồng** (sắp Chủ tịch → Phó → Thường
trực → Ủy viên → Thư ký) và theo **Ban** (Trưởng → Phó → Chuyên viên), tìm theo tên/email.

Chọn xong → `impersonateApi(id)` → `authStore.startImpersonation(...)`:

```ts
set({ user: expandAdminRoles(targetUser), accessToken: targetToken,
      impersonatingUserId: targetUser.id, impersonatorName });
queryClient.clear();   // BẮT BUỘC — không dọn thì admin nhìn cache của chính mình dưới danh nghĩa target
```

### 4.2 Đang mượn danh — dải cảnh báo

[`ImpersonationBanner`](../../frontend/src/features/impersonation/ImpersonationBanner.tsx) chèn trên
`<Header>` trong `AppShell`, nền **ochre**, `role="status"`: *"Đang xem với tư cách **{tên}**
({email})"* + 2 nút:

- **Đổi người** → `stopImpersonation()` rồi mở lại picker. Phải về admin trước vì API danh sách ứng
  viên đòi quyền admin.
- **Thoát** → `stopImpersonation()` rồi về `/`.

> Banner bám cờ **`impersonatingUserId` của store**, KHÔNG bám `user.impersonator_id`: `authLoader`
> gọi `/auth/me` → `setUser()` ghi đè user bằng shape không có field đó, banner sẽ biến mất trong
> khi vẫn đang mượn danh.

### 4.3 Nhánh khó nhất — refresh trong lúc đang mượn danh

Access token 15′ hết hạn giữa phiên mượn danh. `refreshAccessToken()` dùng refresh cookie **của
admin**, nên token mới là token admin — không tự nhiên nối lại được danh tính target. Xử lý ở
[authStore.ts](../../frontend/src/stores/authStore.ts):

1. Refresh ra token admin.
2. `impersonatingUserId != null` → **tự impersonate lại** target ngay.
3. Thành công → set lại user/token target, phiên liền mạch.
4. Thất bại (403 do quyền bị rút / cờ bị tắt / mạng) → **không im lặng**: xoá
   `impersonatingUserId` + `impersonatorName`, `queryClient.clear()`, gọi `/auth/me` để hiện đúng
   admin, rồi chạy tiếp bằng phiên admin.

Bước 4 là bản vá **F-02** (quyết 2026-07-14) — giữ user + cache của target trong khi token đã là
admin khiến admin vừa hiểu nhầm mình là ai, vừa nhìn dữ liệu cũ. Đã sửa nên **không** nằm trong sổ
[rủi ro chấp nhận](../security/accepted-risks.md).

`stopImpersonation()` thất bại → `logout()` về `/login`. Không có trạng thái lửng.

---

## 5. Audit & log

| Sự kiện | Action | `actor_id` | `resource_id` | details |
|---|---|---|---|---|
| Bắt đầu | `auth.impersonate_start` | admin | target | `{actor_email}` (đã mask) |
| Kết thúc | `auth.impersonate_end` | admin | target | — |

Cả hai ghi vào `audit_logs` (append-only, **giữ vô hạn**) trong cùng transaction, cộng thêm một
dòng log ứng dụng kèm IP client:

```
auth.impersonate.start: actor=<id> target=<id> ip=<ip>
auth.impersonate.end:   actor=<id> target=<id> ip=<ip>
```

**Điểm mù đã biết:** các thao tác *trong lúc* mượn danh được audit với `actor_id` = **target**, vì
token mang `sub = target.id`. Muốn dựng lại "admin đã làm gì dưới danh nghĩa ai", phải ghép theo mốc
thời gian giữa cặp `impersonate_start`/`impersonate_end` và các audit row của target trong khoảng
đó. `impersonator_id` là claim trong token, không được ghi xuống từng audit row.

---

## 6. Kiểm thử

**Backend**: `test_impersonation.py` (admin mượn danh member; non-admin 403; chặn tự-mượn và
mượn-admin; stop trả về admin + ghi audit; stop khi không ở trạng thái mượn danh → 400; cờ tắt →
403; **stop bị từ chối khi phiên admin đã revoke**) · `test_impersonation_perm.py` (có trong
catalog + admin floor; khoá khỏi `CUSTOM_ASSIGNABLE`; `impersonator_id` có trong `TokenPayload` +
`UserTokenData`) · `test_impersonation_candidates.py` (enrich + loại admin; non-admin 403).

**Frontend**: `authStore.impersonation.test.ts` (start/stop, nhánh refresh + fallback F-02) ·
`ImpersonationBanner.test.tsx` · `ImpersonatePicker.test.tsx`.

---

## 7. Vì sao thiết kế như vậy (design rationale)

- **Access-only, không đụng refresh cookie.** Rotate/revoke cookie admin thì khi tab crash giữa
  phiên mượn danh, admin mất luôn đường về và phải đăng nhập lại. Giữ cookie làm gốc tin cậy khiến
  "thoát" luôn khả thi, và tự đặt trần 15 phút cho phiên mượn danh.
- **Xác thực `stop` bằng cặp access + cookie.** Chỉ tin access token thì bất kỳ ai chỉnh được claim
  `impersonator_id` sẽ đúc ra danh tính bất kỳ. Bắt cookie khớp nghĩa là phải thực sự **là** admin
  đó, không chỉ nói mình là.
- **Kiểm đủ 3 mốc refresh token khi thoát.** Xem cảnh báo §3.2 — thiếu `revoked_at` biến
  "logout-all/đổi mật khẩu" thành thao tác vô nghĩa với admin đang mượn danh.
- **Khoá khỏi `CUSTOM_ASSIGNABLE`.** Ma trận quyền cho phép admin nặn role custom lúc chạy. Nếu
  `impersonate` nằm trong đó, một role custom vô hại có thể được cấp quyền trở thành bất kỳ ai.
- **Loại admin khỏi cả gate lẫn danh sách.** Hai lớp cho cùng một luật: gate là bắt buộc, loại khỏi
  danh sách là để không ai phải thử rồi ăn 403.
- **`queryClient.clear()` ở cả hai chiều.** Cache TanStack Query bám theo query key, không bám danh
  tính. Không dọn thì dữ liệu của người này hiện dưới tên người kia — lỗi nhìn giống rò rỉ dữ liệu.
- **Tự impersonate lại sau refresh, nhưng nói ra khi hỏng.** Chọn liền mạch cho trường hợp thường,
  và chọn nói thật thay vì im lặng cho trường hợp hiếm.
- **Cờ `IMPERSONATION_ENABLED` mặc định TẮT** (đảo lại 2026-09-30, KT-16). Lý do cũ — «mặc định
  tắt thì công cụ không tồn tại trong thực tế» — thua rủi ro ngược: máy chủ quên khai biến là mở
  cửa mượn danh ở production. Env nào cần (local/uat) khai `true` rõ trong `backend.env`.

**Ngoài phạm vi:** không giới hạn thời lượng riêng cho phiên mượn danh (dựa vào TTL 15′ của access
token); không có chế độ chỉ-đọc — mượn danh xong **ghi được** đúng như target; không thông báo cho
người bị mượn danh; `impersonator_id` không được ghi vào từng audit row (xem §5).

---

## Liên quan

- [../system-architecture.md §5](../system-architecture.md) — auth JWT, refresh allow-list, SSE ticket.
- [../adr/0001-backend-managed-jwt.md](../adr/0001-backend-managed-jwt.md) — vì sao token do backend quản lý.
- [../rbac.md](../rbac.md) — ma trận quyền, role custom, admin floor.
- [microsoft-sso.md](microsoft-sso.md) — `account_status='pending'` (một trong 4 điều kiện §2.3).
- [../security/accepted-risks.md](../security/accepted-risks.md) — sổ rủi ro (F-02 **không** nằm trong đó vì đã fix).
- [admin-ia.md](admin-ia.md) — trang `/admin` nơi quản trị người dùng.
