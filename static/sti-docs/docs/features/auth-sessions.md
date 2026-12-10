# Xác thực & phiên đăng nhập

> Ngày cập nhật: 2026-09-27
> Phạm vi: đăng nhập email + mật khẩu, phiên (refresh token), đăng xuất, đặt lại/đổi mật khẩu, quản trị phiên ở `/admin/users/:id`. [SSO Microsoft](microsoft-sso.md) và [Đăng nhập hộ](impersonation.md) có file riêng — cả hai phát **cùng loại phiên** mô tả ở đây.
> Vì sao tự quản JWT thay vì IdP có sẵn: [ADR-0001](../adr/0001-backend-managed-jwt.md). Sơ đồ tuần tự login · 401→refresh · `authLoader`: [sequence-auth-refresh.md](../diagrams/sequence-auth-refresh.md).

---

## 1. Bài toán

Người dùng nội bộ mở app nhiều tab, nhiều máy, cả ngày. Họ không chịu đăng nhập lại mỗi 15 phút; nhưng token lộ phải chết nhanh, admin phải đá được một người ra, và không token nào được nằm ở chỗ JavaScript đọc được (XSS). Lời giải: token truy cập ngắn giữ trong bộ nhớ + token làm mới dài giữ trong cookie httpOnly, có danh sách cho phép phía server.

## 2. Hai loại token, một bảng

| | Access token | Refresh token |
| --- | --- | --- |
| Dạng | JWT HS256: `sub`, `type=access`, `exp` (+ `impersonator_id` khi đăng nhập hộ). Claim `email`/`roles` có ký kèm nhưng BE **không đọc** | JWT: `sub`, `jti`, `remember_me`, `type=refresh`, `exp` |
| Sống | 15′ (`JWT_ACCESS_TOKEN_EXPIRE_MINUTES`) | 7 ngày **trượt** (`JWT_REFRESH_TOKEN_EXPIRE_DAYS`), trần **30 ngày** kể từ lần đăng nhập gốc (`ABSOLUTE_SESSION_MAX_DAYS`) |
| Nơi giữ | Bộ nhớ FE (Zustand `authStore`), gửi qua `Authorization: Bearer` | Cookie `refresh_token`, httpOnly, `path=/` |
| Server kiểm | Chữ ký + hạn + user còn tồn tại; `get_current_active_user` đọc `is_active` / `account_status` từ DB **mỗi request** | Phải có dòng còn sống trong bảng `refresh_tokens` (allow-list theo `jti`) |

- **Quyền không nằm trong token.** `permissions` và `seats` được tính từ DB mỗi request (`GET /auth/me` trả mảng mã phẳng cho FE). Đổi vai trò có hiệu lực ngay ở BE, không đợi token hết hạn.
- **Khoá tài khoản chặn ngay** (request kế tiếp 403 `ACCOUNT_DISABLED`) vì deps đọc `is_active` từ DB. **Thu hồi phiên thì không**: access token đang cầm vẫn dùng được tới khi hết 15′ — JWT không trạng thái.
- Bảng `refresh_tokens`: `jti` · `user_id` · `expires_at` (= min(bây giờ + 7 ngày, trần)) · `absolute_expires_at` · `revoked_at` · `user_agent` · `device_label` · `ip` · `last_seen_at` · `created_at`. Một «phiên» = một dòng chưa thu hồi, chưa hết hạn. Dòng có `revoked_at` luôn là dòng **đã xoay** (§4); mọi kiểu thu hồi chủ động xoá hẳn dòng (§5).

## 3. Đăng nhập

`POST /api/v1/auth/login` `{email, password, remember_me}` → `{access_token, user…}` + `Set-Cookie: refresh_token`.

- Sai email **hoặc** sai mật khẩu → cùng 401 `INVALID_CREDENTIALS` «Email hoặc mật khẩu không đúng.». Email không tồn tại (hoặc tài khoản SSO chưa có mật khẩu) vẫn chạy bcrypt trên một hash giả để thời gian phản hồi không lộ email nào có thật.
- Đúng mật khẩu nhưng tài khoản khoá → 403 `ACCOUNT_DISABLED`; đang chờ duyệt (SSO) → 403 `ACCOUNT_PENDING_APPROVAL` «Tài khoản đang chờ phê duyệt».
- Thành công: ghi `users.last_login_at` (không dời `updated_at`), phát refresh token mới với trần 30 ngày tính từ lúc này, log `event.code = auth.login_ok` kèm `client.ip` — không ghi email vào log.
- **Rate limit 5/phút theo IP** (`LOGIN_RATE_LIMIT`). Validator cấu hình cấm nới con số này ở mọi môi trường trừ `ENVIRONMENT=test`. Vượt → 429 `RATE_LIMITED` «Quá nhiều yêu cầu, vui lòng thử lại sau ít phút.»
- Không có khoá tài khoản sau N lần sai, không có MFA — rate limit theo IP là lớp duy nhất ([ADR-0001](../adr/0001-backend-managed-jwt.md) ghi là «chưa làm»).

### «Duy trì đăng nhập»

Ô tick ở `/login` (nhãn «Duy trì đăng nhập trong N ngày», N đọc từ `GET /api/v1/config` → `refresh_token_days`) chỉ đổi **vòng đời cookie phía trình duyệt**: bỏ tick → cookie không có `Max-Age` → đóng trình duyệt là mất. TTL phía server **không đổi**. Cờ được ký vào claim `remember_me` của chính refresh token để mỗi lần rotation phát lại đúng loại cookie.

### Thuộc tính cookie

| Thuộc tính | Giá trị | Cấu hình |
| --- | --- | --- |
| `HttpOnly` | luôn bật | — |
| `Secure` | `COOKIE_SECURE` nếu đặt; không thì bật khi `ENVIRONMENT=production` | `COOKIE_SECURE` |
| `SameSite` | `lax` mặc định; `none` bắt buộc đi kèm `Secure` (validator chặn) | `COOKIE_SAMESITE` |
| `Path` | `/` | — |
| `Max-Age` | 7 ngày; bỏ khi `remember_me=false` | `JWT_REFRESH_TOKEN_EXPIRE_DAYS` |

`/auth/refresh` còn kiểm nguồn gọi (`_validate_refresh_origin`): có header `Origin` thì phải nằm trong `CORS_ORIGINS`; riêng khi `SameSite=none`, request thiếu cả `Origin` lẫn `Referer` bị từ chối. Sai → 403 `ORIGIN_REJECTED`.

## 4. Làm mới phiên (rotation)

`POST /api/v1/auth/refresh` (chỉ cần cookie) → access token mới + cookie refresh **mới**. Mỗi lần gọi:

1. Soi dòng `refresh_tokens` theo `jti` trong cookie (`check_refresh_record`).
2. Hợp lệ khi: dòng tồn tại, chưa quá `expires_at` lẫn `absolute_expires_at`, và chưa thu hồi — **hoặc** mới bị thu hồi do rotation trong vòng **60 giây** (`REFRESH_ROTATION_GRACE_SECONDS`).
3. Phát dòng mới giữ nguyên `absolute_expires_at` của phiên gốc, thu hồi dòng cũ với `revoked_at = bây giờ` (mở cửa sổ 60 giây). `last_seen_at` của dòng mới = lúc phát, nên nó cũng là «lần cuối phiên còn hoạt động».
4. Không ghi `last_login_at` — rotation là phiên cũ trôi tiếp, không phải lần đăng nhập mới.

Mọi lý do từ chối (không có dòng, hết hạn, đã thu hồi) trả **cùng một** 401 `REFRESH_TOKEN_INVALID` «Phiên đăng nhập đã hết hạn…», để người ngoài không dò được `jti` nào có thật.

### Cửa sổ 60 giây — vì nhiều tab

Hai tab cùng hết access token sẽ cùng gọi refresh gần như một lúc với **cùng** cookie cũ. Không có cửa sổ này thì tab chậm hơn bị 401 và văng về `/login`. Hệ quả phụ (đã kiểm trên DB tạm): cả hai lượt đều thành công và sinh **hai dòng sống** từ một phiên — trình duyệt chỉ giữ cookie của lượt về sau cùng, dòng kia không ai cầm và nằm trong «Phiên đang mở» tới khi hết hạn.

### Phát hiện dùng lại (RFC 9700)

Một refresh token **đã xoay** mà bị dùng lại **sau** cửa sổ 60 giây được coi là dấu hiệu token bị lộ (kẻ cắp và chủ thật cùng giữ một token, ai refresh sau thì dùng lại). Phản ứng: thu hồi **mọi** phiên của người đó, ghi audit `auth.reuse_detected` (`details.jti`), log cảnh báo, rồi vẫn trả 401. Đã chạy thật: sau vi phạm, cả cookie cũ lẫn cookie mới nhất đều 401, số phiên sống về 0.

**Chỉ token bị xoay mới là bẫy.** Mọi kiểu thu hồi chủ động (§5) xoá hẳn dòng, nên cookie đã đăng xuất hoặc bị thu hồi mà quay lại (tab khác đang refresh dở, máy cũ vừa thức dậy) chỉ nhận 401 thường, log `auth.refresh.rejected` với `reason=unknown`: không hạ phiên nào khác, không ghi audit. Trước 2026-09-27, thu hồi cứng được làm giả bằng cách lùi `revoked_at` 61 giây, nên những lần quay lại ấy bị đọc thành lộ token.

`check_refresh_record` **commit** ngay trong service — ngoại lệ có chủ ý duy nhất với luật «service chỉ flush»: router sắp raise 401, và `get_db()` rollback trên mọi exception; không commit tại chỗ thì lệnh thu hồi toàn bộ + dòng audit bị cuốn đi đúng lúc cần nhất.

Phát hiện chỉ làm được khi dòng đã thu hồi **còn trong DB**: job 03:00 xoá dòng thu hồi quá 1 ngày (§9). Token lộ đem dùng lại sau đó chỉ nhận 401 thường, không kích hoạt thu hồi toàn bộ.

## 5. Đăng xuất

| Cửa | Làm gì |
| --- | --- |
| `POST /auth/logout` | Không cần access token (đọc cookie). **Xoá** dòng của `jti` hiện tại (chết ngay, không có cửa sổ) rồi xoá cookie. Không rate limit |
| `POST /auth/logout-all` — menu tài khoản «Thoát mọi thiết bị» | Xoá mọi dòng còn dùng được của chính mình, kể cả dòng vừa xoay còn trong cửa sổ; audit `auth.logout_all` kèm số phiên; xoá cookie |
| Admin `POST /users/{id}/revoke-sessions` — «Buộc đăng xuất tất cả» | Như trên cho người khác; audit `user.force_logout` |
| Admin `DELETE /users/{id}/sessions/{jti}` — nút «Thu hồi» trên từng phiên | Xoá dòng của **đúng** phiên đó: lần refresh kế tiếp của thiết bị ấy bị 401 ngay, các phiên khác giữ nguyên; audit `user.revoke_session` kèm `jti`. Phiên không có hoặc đã thu hồi → 404 |

«Thu hồi mọi phiên» (`revoke_all_user_tokens`) còn được gọi khi: đổi mật khẩu, đặt lại mật khẩu, khoá tài khoản hoặc đổi vai trò hệ thống, gỡ tư cách ở `/admin/groups`, và khi phát hiện dùng lại.

Luật chung: **thu hồi chủ động luôn xoá dòng**, chỉ lượt xoay mới để lại dòng có `revoked_at`. Nhờ vậy cửa sổ 60 giây và phát hiện dùng lại (§4) chỉ áp cho token bị xoay; thiết bị cũ còn cầm cookie đã bị thu hồi không bao giờ kéo đổ phiên khác. Dòng xoay đã quá cửa sổ thì thu hồi toàn bộ để nguyên — chúng không dùng được nữa và vẫn là bẫy. Mọi kiểu thu hồi đều chỉ giết refresh token; access token đang cầm sống tới hết 15′.

## 6. Luồng SSE

`EventSource` không gửi được header `Authorization`. FE gọi `POST /auth/sse-ticket` (120/phút/người) lấy một JWT `type="sse"` sống **60 giây**, rồi mở `GET /api/v1/notifications/stream?token=<ticket>`. Luồng stream chỉ nhận ticket `sse`; access/refresh token không bao giờ đi qua query string (tránh lọt vào access log của Nginx), và ticket không dùng được cho REST API. Chi tiết thông báo: [notifications.md](notifications.md).

## 7. Mật khẩu

| Cửa | Ai | Hành vi |
| --- | --- | --- |
| `POST /auth/forgot-password` `{email}` | Công khai, 5/phút/IP | **204 đồng nhất** dù email có hay không. `EMAIL_MODE=off` → 400 `PASSWORD_RESET_DISABLED` (trả trước khi tra email nên vẫn không lộ gì). Xin lại trong 60 giây → im lặng bỏ qua |
| `POST /auth/reset-password` `{token, new_password}` | Công khai, 5/phút/IP | Token sai/hết hạn/đã dùng → 401 `INVALID_RESET_TOKEN` «Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.» Thành công: xoá mọi token đặt lại còn lại, thu hồi mọi phiên, audit `auth.password_reset_complete` |
| `POST /auth/change-password` `{current_password, new_password}` | Đang đăng nhập, 30/phút | Sai mật khẩu hiện tại → 422 (`field=current_password`). Thu hồi mọi phiên (kể cả phiên đang dùng), xoá cookie, audit `user.password_change` |
| `POST /users/{id}/reset-password` — nút «Đặt lại mật khẩu» ở `/admin/users/:id` | `users:manage` | **Gửi mail**, không đặt hộ. Báo lỗi rõ: `PASSWORD_RESET_SSO_ACCOUNT` · `PASSWORD_RESET_INACTIVE` · `PASSWORD_RESET_COOLDOWN` (vừa gửi < 60 giây). Audit `user.password_reset_send` |
| `POST /users/{id}/password` `{new_password}` | `users:manage` | Admin **đặt thẳng** mật khẩu, không cần mật khẩu cũ, thu hồi mọi phiên. FE không gọi — chỉ dùng qua API làm đường lùi khi mail chưa tới được người dùng ([rbac.md §10](../rbac.md)). **Không ghi audit** |

Chung cho mọi cửa: mật khẩu mới tối thiểu 8 ký tự. Token đặt lại = `secrets.token_urlsafe(32)`, DB chỉ lưu SHA-256, sống 60′, dùng một lần; link dạng `{FRONTEND_BASE_URL}/reset-password#token=…` — token nằm ở **URL fragment** nên không lên access log. Mail đi qua outbox, nên chịu `EMAIL_MODE` và `EMAIL_ALLOWLIST` (rỗng = không gửi ai). Cửa tự-quên không chặn tài khoản SSO — người dùng SSO được phép tự đặt mật khẩu cục bộ để đăng nhập song song ([microsoft-sso.md](microsoft-sso.md)); cửa admin thì chặn.

FE **ẩn** mục «Đổi mật khẩu» ở menu tài khoản từ 2026-09-23 theo yêu cầu chủ dự án — `ChangePasswordModal` và endpoint vẫn còn. Hiện người dùng chỉ đổi được mật khẩu qua «Quên mật khẩu».

## 8. Card «Phiên đang mở» (`/admin/users/:id`)

`GET /users/{id}/sessions` (`users:manage`) trả các dòng chưa thu hồi và chưa hết hạn, mới hoạt động nhất lên đầu.

- **Nhãn thiết bị** dựng ở BE từ User-Agent (`device_label_from_user_agent`): trình duyệt Edge / Opera / Chrome / Firefox / Safari · nền tảng iPhone / iPad / Android / Windows / macOS / Linux, ví dụ «Chrome · Windows». Không nhận ra thì `null`, FE tự hiện chữ mặc định.
- **IP** là `request.client.host` sau `ProxyHeadersMiddleware` — header `X-Forwarded-For` chỉ được tin khi kết nối đến từ proxy khai trong `FORWARDED_ALLOW_IPS` (bắt buộc đặt ở uat/production). Header do client tự gửi bị bỏ qua, nên không ai tự viết IP của mình lên card được. Rate limit `/login` đọc cùng nguồn.
- Metadata này chỉ để **hiển thị**, không cổng quyền nào đọc.

## 9. Job nền

| Job | Giờ (VN) | Xoá |
| --- | --- | --- |
| `cleanup_refresh_tokens` | 03:00 | Dòng đã hết hạn, và dòng đã xoay quá 1 ngày (`REVOKED_RETENTION`). Dòng thu hồi chủ động không đợi tới đây: bị xoá ngay lúc thu hồi (§5) |
| `cleanup_password_reset_tokens` | 03:10 | Token đặt lại đã hết hạn hoặc đã dùng |

`DISABLE_SCHEDULER=1` tắt cả hai (và mọi job khác). Theo dõi lần chạy ở tab «Cấu hình» — [sla-settings.md](sla-settings.md).

## 10. Điểm mù đã biết

Các hành vi dưới đây là **hiện trạng của code**, đã chạy thật trên DB tạm ngày 2026-09-27. Đọc trước khi hứa gì với người dùng.

> Đã sửa 2026-09-27 (không còn là điểm mù): thu hồi MỘT phiên trước đây rơi vào cửa sổ 60 giây (thiết bị bị thu hồi vẫn xin được phiên mới), quá 60 giây thì lần refresh của thiết bị ấy kéo đổ **mọi** phiên kèm một dòng `auth.reuse_detected` giả; cookie cũ quay lại sau logout hay sau thu hồi toàn bộ cũng sinh báo động giả y như vậy. Nay mọi kiểu thu hồi chủ động xoá dòng (§5). Chạy lại đúng kịch bản cũ trên DB tạm: refresh thiết bị C ngay sau khi thu hồi → 401; sau 63 giây → vẫn 401; thiết bị D → 200; không thêm dòng audit nào.

- **Thu hồi một phiên không đụng tới dòng tiền nhiệm còn trong cửa sổ.** Thiết bị vừa xoay (dòng cũ còn trong 60 giây) rồi bị thu hồi dòng mới: một request đang bay mang cookie cũ trong khoảng đó vẫn đổi được phiên mới. Bảng không lưu chuỗi xoay nên không lần ra dòng tiền nhiệm; «Buộc đăng xuất tất cả» thì quét cả dòng trong cửa sổ.
- **Thu hồi ≠ chặn ngay.** Access token đã phát sống tới 15′ sau mọi kiểu thu hồi. Chỉ khoá tài khoản mới chặn ngay.
- **Phát hiện dùng lại chỉ nhìn được khoảng 1 ngày** — giới hạn bởi job dọn 03:00 (§4).
- **Admin đặt thẳng mật khẩu không để lại dấu vết.** `POST /users/{id}/password` không ghi audit.
- **Hai tab refresh cùng lúc sinh phiên mồ côi** (§4) — card có thể hiện hai phiên cho một thiết bị, và thu hồi nhầm dòng mồ côi (không ai cầm cookie của nó) thì thiết bị vẫn sống. Hai dòng cùng nhãn, cùng IP, cùng giờ → thu hồi cả hai, hoặc «Buộc đăng xuất tất cả».

## 11. Giới hạn tần suất & lỗi thường gặp

| Endpoint | Giới hạn | Khoá theo |
| --- | --- | --- |
| `POST /auth/login` | 5/phút | IP |
| `POST /auth/forgot-password` · `/auth/reset-password` | 5/phút | IP |
| `POST /auth/refresh` | 30/phút | `sub` trong cookie refresh (không đọc được thì theo IP) |
| `POST /auth/sse-ticket` | 120/phút | người dùng |
| `POST /auth/logout-all` · `/auth/change-password` · các cửa admin về phiên/mật khẩu | 30/phút | người dùng |

| Mã / thông điệp | Nghĩa |
| --- | --- |
| 401 `INVALID_CREDENTIALS` «Email hoặc mật khẩu không đúng.» | Sai email hoặc mật khẩu (cố ý không phân biệt) |
| 401 `INVALID_TOKEN` «Phiên đăng nhập không hợp lệ hoặc đã hết hạn…» | Access token hỏng/hết hạn → FE tự refresh rồi thử lại một lần |
| 401 `REFRESH_TOKEN_INVALID` · `REFRESH_TOKEN_MISSING` | Phiên hết, bị thu hồi, hoặc bị thu hồi toàn bộ do dùng lại → về `/login` |
| 403 `ACCOUNT_DISABLED` · `ACCOUNT_PENDING_APPROVAL` | Tài khoản khoá / chờ duyệt |
| 403 `ORIGIN_REJECTED` | `/auth/refresh` gọi từ origin lạ |
| 429 `RATE_LIMITED` | Vượt giới hạn trên |

## 12. Phía frontend

- `authLoader` ([router.tsx](../../frontend/src/app/router.tsx)): chưa có access token trong bộ nhớ → nếu **không** có cookie gợi ý `session_hint` thì về thẳng `/login` (khỏi tốn một request refresh chắc chắn hỏng); có thì gọi refresh, hỏng thì cất `returnTo` rồi về `/login`; xong gọi `GET /auth/me`. `session_hint=1` là cookie **đọc được bằng JS**, không mang bí mật gì, sống 7 ngày, đặt khi đăng nhập/SSO thành công và xoá khi bấm «Đăng xuất» ([sessionHint.ts](../../frontend/src/features/auth/sessionHint.ts)).
- Chống bầy đàn: `authStore.refreshAccessToken` chỉ chạy **một** refresh mỗi tab (`isRefreshing` + hàng đợi); interceptor gặp 401 thì refresh rồi thử lại **một lần** (`_retry`), bỏ qua chính các đường `/auth/login|logout|refresh|forgot-password|reset-password`.
- Menu tài khoản: «Thoát mọi thiết bị» (có xác nhận) · «Đăng nhập hộ (test)» khi BE bật `IMPERSONATION_ENABLED` và người dùng có quyền · «Đổi mật khẩu» đang ẩn (§7).
- `GET /api/v1/config` (công khai, không chạm DB) là nơi duy nhất FE lấy `refresh_token_days`, `sso_microsoft_enabled`, `impersonation_enabled` trước khi có token — và cờ `tasks_menu_enabled` (tắt thì ẩn mục «Nhiệm vụ» ở sidebar và BE chỉ cho ĐỌC luồng Nhiệm vụ — mọi cửa ghi trả `TASKS_FLOW_DISABLED`, KT-44).

## 13. Cấu hình

| Biến | Mặc định | Ghi chú |
| --- | --- | --- |
| `JWT_SECRET_KEY` | placeholder | Validator chặn secret yếu ngoài `ENVIRONMENT=test` |
| `JWT_ALGORITHM` | `HS256` | |
| `JWT_ACCESS_TOKEN_EXPIRE_MINUTES` | `15` | |
| `JWT_REFRESH_TOKEN_EXPIRE_DAYS` | `7` | Cũng là N trong nhãn «Duy trì đăng nhập» |
| `COOKIE_SECURE` · `COOKIE_SAMESITE` | theo env · `lax` | §3 |
| `CORS_ORIGINS` | `http://localhost:5173` | Danh sách `Origin` được gọi `/auth/refresh` |
| `FORWARDED_ALLOW_IPS` | rỗng | Bắt buộc ở uat/production — §8 |
| `LOGIN_RATE_LIMIT` | `5/minute` | Chỉ `ENVIRONMENT=test` được đổi |
| `BCRYPT_ROUNDS` | `12` | < 12 chỉ được phép ở `ENVIRONMENT=test` |
| `EMAIL_MODE` · `EMAIL_ALLOWLIST` · `FRONTEND_BASE_URL` | `off` · rỗng · `http://localhost:5173` | Quyết định mail đặt lại mật khẩu có đi hay không, và link trỏ về đâu |
| `IMPERSONATION_ENABLED` · `SSO_MICROSOFT_ENABLED` | `false` · `false` | [impersonation.md](impersonation.md) · [microsoft-sso.md](microsoft-sso.md) |
| `TASKS_MENU_ENABLED` | `false` | Mở luồng Nhiệm vụ: hiện menu + cho ghi. `false` → ẩn menu, cửa ghi 403 `TASKS_FLOW_DISABLED`, job nhắc SLA Nhiệm vụ nghỉ (KT-44). Bật ở local/uat, production để `false` |

Mọi hằng số cứng khác nằm ở [`core/security.py`](../../backend/app/core/security.py): cửa sổ 60 giây, trần 30 ngày, ticket SSE 60 giây.

## 14. Thao tác thường gặp (how-to)

### Đá một người ra khỏi hệ thống ngay

1. `/admin/users/:id` → khoá tài khoản: request kế tiếp của họ bị 403 ngay, mọi phiên bị thu hồi.
2. Chỉ cần đăng xuất mà không khoá: «Buộc đăng xuất tất cả» ở card «Phiên đang mở» — họ còn dùng được tối đa 15′ nữa.
3. Chỉ một thiết bị: nút «Thu hồi» trên dòng phiên đó. Thiết bị ấy mất quyền gia hạn ngay, còn dùng được tối đa 15′; thiết bị khác không bị ảnh hưởng. Card hiện hai dòng giống hệt nhau cho một thiết bị → thu hồi cả hai (§10).

### «Tôi cứ bị văng ra màn đăng nhập»

Tra theo thứ tự:

```sql
-- Phiên của người đó gần đây (thay :uid)
SELECT jti, device_label, created_at, last_seen_at, revoked_at, expires_at, absolute_expires_at
FROM refresh_tokens WHERE user_id = :uid ORDER BY created_at DESC LIMIT 20;

-- Có ai/cái gì thu hồi toàn bộ không
SELECT action, actor_id, created_at, details
FROM audit_logs
WHERE resource_type = 'user' AND resource_id = :uid
  AND action IN ('auth.reuse_detected', 'auth.logout_all', 'user.force_logout',
                 'user.revoke_session', 'user.password_change', 'auth.password_reset_complete')
ORDER BY created_at DESC LIMIT 20;
```

- `absolute_expires_at` đã qua → hết trần 30 ngày, phải đăng nhập lại — đúng thiết kế.
- Có `auth.reuse_detected` → một token **đã xoay** bị gửi lại sau 60 giây (§4): thường là token lộ; cũng có thể lượt xoay trước đã ghi ở server nhưng response không về tới trình duyệt (mất mạng giữa chừng) nên trình duyệt còn cầm cookie cũ. Đối chiếu IP trong log `auth.refresh.reuse_detected`. Từ 2026-09-27, thu hồi chủ động (đăng xuất, thu hồi phiên, đổi mật khẩu…) không còn sinh dòng này.
- Không tick «Duy trì đăng nhập» → đóng trình duyệt là mất cookie.
- Log ELK: lọc `event.code` = `auth.login_failed` / `auth.refresh_rotated` theo `user.id` — [elk-logging.md](../operations/elk-logging.md).

### Thử luồng quên mật khẩu trên máy dev

Đặt `EMAIL_MODE=log` trong `infra/environments/local/backend.env`, khởi động lại backend, gọi `POST /auth/forgot-password`: mail được ghi vào bảng `email_outbox` nhưng job gửi mail chỉ đánh dấu `SKIPPED` chứ không gửi. Link đặt lại nằm ở cột `body` (`SELECT body FROM email_outbox ORDER BY id DESC LIMIT 1;`). Với `EMAIL_MODE=off` (mặc định) cửa này trả 400 `PASSWORD_RESET_DISABLED`.

### Bật lại «Đổi mật khẩu» cho người dùng

Gắn lại một `MenuItem` mở `ChangePasswordModal` ở chỗ comment trong [`Header.tsx`](../../frontend/src/app/Header.tsx). Không cần sửa BE.

## 15. Vì sao thiết kế như vậy (design rationale)

**Vì sao access token trong bộ nhớ, refresh token trong cookie httpOnly?** Mã độc chạy trong trang (XSS) đọc được localStorage nhưng không đọc được cookie httpOnly; đổi lại, mỗi lần tải lại trang phải gọi refresh để lấy lại access token ([ADR-0001](../adr/0001-backend-managed-jwt.md), phương án C).

**Vì sao cần allow-list khi JWT đã tự xác thực được?** JWT thuần không thu hồi được trước hạn. Dòng `refresh_tokens` theo `jti` là thứ để đăng xuất, buộc đăng xuất, và phát hiện dùng lại có nghĩa.

**Vì sao rotation mỗi lần refresh?** Để một refresh token bị lộ chỉ dùng được đến lần refresh kế tiếp của chủ thật — sau đó nó thành «token đã thu hồi», và lần dùng lại bị bắt (§4).

**Vì sao trần 30 ngày trên nền 7 ngày trượt?** 7 ngày trượt nghĩa là người dùng hằng ngày không bao giờ phải đăng nhập lại; trần tuyệt đối buộc xác thực lại định kỳ dù phiên vẫn được dùng đều.

**Vì sao ticket SSE riêng thay vì đưa access token vào query string?** URL nằm trong access log của Nginx; ticket 60 giây, một mục đích, không gọi được REST API, nên lọt vào log cũng vô hại (docstring `SSE_TICKET_TTL_SECONDS`).

**Vì sao thu hồi chủ động XOÁ dòng thay vì đánh dấu `revoked_at`?** Phát hiện dùng lại cần biết một dòng đã thu hồi là do **xoay** (bị gửi lại = dấu hiệu lộ) hay do **người dùng/admin chủ động** (bị gửi lại = máy cũ còn cầm cookie, vô hại). Bảng không có cột lý do; xoá dòng khi thu hồi chủ động biến điều đó thành bất biến «dòng đã thu hồi còn trong bảng ⟺ bị xoay» mà không đổi schema, không cần migration, và hai hàm kiểm tra (`is_refresh_record_valid`, `is_refresh_reuse_after_grace`) giữ nguyên. Đổi lại mất dòng tra cứu của lần thu hồi chủ động (vốn chỉ giữ 1 ngày, không màn nào đọc; audit vẫn ghi), và log từ chối ghi `reason=unknown` thay vì `revoked`. Mã chuỗi phiên (`family_id`, cần migration) là hướng mở rộng nếu sau này muốn «Thu hồi» hạ luôn dòng tiền nhiệm và dòng mồ côi của cùng thiết bị (§10).

**Vì sao lỗi refresh không nói rõ lý do?** Cùng một 401 cho «không có», «hết hạn», «đã thu hồi» để không ai dò được `jti` nào có thật; lý do cụ thể chỉ nằm trong log server.

**Đánh đổi đã chấp nhận:** cửa sổ 60 giây để nhiều tab không đá nhau, đổi lại một token vừa rotation bị lộ vẫn dùng được trong 60 giây, và nhiều tab có thể sinh phiên mồ côi. Access token sống tới 15′ sau thu hồi, đổi lại BE không phải tra bảng phiên ở mỗi request.

## 16. Nguồn chân lý

- Router: [`api/v1/auth.py`](../../backend/app/api/v1/auth.py) (login, logout, logout-all, refresh, sse-ticket, me, mật khẩu) · [`auth_cookies.py`](../../backend/app/api/v1/auth_cookies.py) · admin: [`api/v1/users.py`](../../backend/app/api/v1/users.py)
- Token + allow-list + thu hồi: [`core/security.py`](../../backend/app/core/security.py) (`issue_refresh_token`, `is_refresh_record_valid`, `is_refresh_reuse_after_grace`, `revoke_refresh_token`, `revoke_all_user_tokens`)
- Phiên + phát hiện dùng lại: [`services/auth_session_service.py`](../../backend/app/services/auth_session_service.py) · card phiên: [`services/user_session_service.py`](../../backend/app/services/user_session_service.py)
- Mật khẩu: [`services/password_reset_service.py`](../../backend/app/services/password_reset_service.py) · `UserService.change_password` ở [`user_service.py`](../../backend/app/services/user_service.py)
- Deps: [`api/deps.py`](../../backend/app/api/deps.py) (`get_current_user`, `get_current_active_user`) · rate limit: [`core/limiter.py`](../../backend/app/core/limiter.py) · cấu hình: [`core/config.py`](../../backend/app/core/config.py)
- Job: [`jobs/cleanup_refresh_tokens.py`](../../backend/app/jobs/cleanup_refresh_tokens.py) · [`jobs/cleanup_password_reset_tokens.py`](../../backend/app/jobs/cleanup_password_reset_tokens.py)
- FE: [`authStore.ts`](../../frontend/src/stores/authStore.ts) · [`auth-interceptor.ts`](../../frontend/src/lib/api/auth-interceptor.ts) · [`sessionHint.ts`](../../frontend/src/features/auth/sessionHint.ts) · [`login.tsx`](../../frontend/src/app/routes/login.tsx) · [`Header.tsx`](../../frontend/src/app/Header.tsx) · card phiên: [`UserDetailPanels.tsx`](../../frontend/src/features/admin/components/users/UserDetailPanels.tsx)

## Liên quan

- [system-architecture.md §5](../system-architecture.md) — tóm tắt một trang
- [sequence-auth-refresh.md](../diagrams/sequence-auth-refresh.md) — sơ đồ tuần tự
- [microsoft-sso.md](microsoft-sso.md) · [impersonation.md](impersonation.md) — hai lối phát phiên khác
- [rbac.md §10](../rbac.md) — self-service mật khẩu dưới góc phân quyền
- [admin-ia.md](admin-ia.md) — trang `/admin/users/:id` chứa card «Phiên đang mở»
