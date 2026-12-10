# Đăng ký Azure App cho SSO Microsoft (Entra ID)

Runbook cho admin hạ tầng: tạo app registration single-tenant + cấp env cho
từng môi trường. Feature spec: [microsoft-sso.md](../features/microsoft-sso.md).
Quyết định kiến trúc: [ADR-0012](../adr/0012-microsoft-sso-backend-confidential-client.md).

## 1. Tạo App registration

1. Azure Portal → **Microsoft Entra ID → App registrations → New registration**.
2. Name: `PTSC STI – <env>` (tạo RIÊNG mỗi env, hoặc 1 app nhiều redirect URI —
   khuyến nghị tách app cho production).
3. **Supported account types: "Accounts in this organizational directory only
   (Single tenant)"** — bắt buộc, matching email tin cậy dựa trên điều này.
4. Redirect URI: platform **Web**, value = `ENTRA_REDIRECT_URI` của env:

| Env | Redirect URI |
|---|---|
| local | `http://localhost:8000/api/v1/auth/microsoft/callback` |
| uat (stage) | `https://sti-stage.ptsc.com.vn/api/v1/auth/microsoft/callback` |
| production | `https://sti-prod-01.ptsc.com.vn/api/v1/auth/microsoft/callback` |

   ⚠️ Khớp EXACT từng ký tự với env `ENTRA_REDIRECT_URI`. Local lưu ý
   `localhost` vs `127.0.0.1` phải nhất quán: browser mở URL nào thì backend
   phải nghe được ở hostname đó (uvicorn `--host 0.0.0.0` hoặc truy cập đúng
   `http://localhost:8000`).

## 2. Client secret

**Certificates & secrets → New client secret** (khuyến nghị hạn 180 ngày,
đặt lịch xoay vòng trước hạn). Copy **Value** ngay (chỉ hiện 1 lần).

## 3. Lấy 3 giá trị điền env

Overview của app: **Directory (tenant) ID** → `ENTRA_TENANT_ID`;
**Application (client) ID** → `ENTRA_CLIENT_ID`; secret Value →
`ENTRA_CLIENT_SECRET`. Điền vào `infra/environments/<env>/backend.env` +
`SSO_MICROSOFT_ENABLED=true`. Restart backend (validator từ chối boot nếu thiếu giá trị) —
FE tự hiện nút vì đọc cờ qua `GET /api/v1/config`, KHÔNG cần build lại.

## 4. Token claims

Mặc định id_token single-tenant đã có `oid`, `tid`, `preferred_username`,
`name` — đủ cho matching. Nếu tenant có policy lạ về email: App registration →
**Token configuration → Add optional claim → ID → email**.

## 5. Giới hạn ai được đăng nhập (tuỳ chọn)

Mặc định MỌI user trong tenant đăng nhập được (account mới rơi vào hàng chờ
duyệt của admin — an toàn). Muốn chặn từ cổng Azure: **Enterprise applications
→ \<app> → Properties → Assignment required = Yes**, rồi gán user/group ở
**Users and groups**.

## 6. Smoke test sau khi cấu hình

1. `/login` hiện nút "Đăng nhập bằng Microsoft".
2. Login bằng account có email TRÙNG user sẵn có → vào thẳng app, không tạo
   account mới (`users.azure_oid` được set).
3. Login account lạ → màn "Tài khoản đang chờ phê duyệt"; admin thấy
   notification + tab Chờ duyệt ở `/admin/users?status=pending`.
4. Admin duyệt (chọn Phòng/Ban + role) → user login lại → vào app.
5. Admin nhận email (nếu `EMAIL_MODE≠off`).
