# ADR-0012: Microsoft SSO qua backend confidential client

- **Status:** Accepted
- **Date:** 2026-07-24 · **Đồng bộ code:** 2026-09-02
- **Deciders:** Tech lead
- **Liên quan:** [ADR-0001 Backend-managed JWT](./0001-backend-managed-jwt.md), [ADR-0007 async CPU-bound threadpool](./0007-async-cpu-bound-threadpool.md), [docs/features/microsoft-sso.md](../features/microsoft-sso.md), [docs/operations/entra-id-setup.md](../operations/entra-id-setup.md)

## Context

Cần định danh tập trung bằng account Microsoft (Entra ID) của PTSC: trùng email
thì dùng chung account sẵn có, account mới phải chờ admin duyệt tại `/admin/users` (gán Bộ phận + quyền hệ thống `admin`/`member`/tuỳ chỉnh; chức danh xếp riêng ở `/admin/groups` — RBAC v7).
ADR-0001 đã chốt backend-managed JWT (access in-memory + refresh cookie httpOnly).

## Decision

- **Toàn bộ OAuth (Auth Code + PKCE) chạy ở backend** qua `msal`
  (`ConfidentialClientApplication`, single-tenant authority) — FE chỉ có 1 nút
  redirect. SSO chỉ thay bước *xác minh danh tính*; phiên nội bộ
  (refresh/rotation/logout) giữ nguyên ADR-0001. msal là sync + network IO nên
  luôn chạy qua `asyncio.to_thread` (ADR-0007).
- **Flow state trong cookie httpOnly ký JWT** (`ms_auth_flow`, TTL 10′,
  samesite=lax cố định) — stateless, multi-worker safe, không thêm bảng.
- **Matching 3 bậc:** `azure_oid` → link theo email (một lần) → tạo account
  `pending` (không role/department/password) chờ admin duyệt.
- **Không lưu bất kỳ token Microsoft nào** — không gọi Graph.

## Alternatives rejected

- MSAL.js trên FE + POST id_token về BE: token Microsoft lộ vào JS context, BE
  vẫn phải tự validate JWKS, config Azure rải 2 nơi, +~100KB bundle.
- oauth2-proxy / dịch vụ auth ngoài: thêm hạ tầng, không nhét được logic
  pending/duyệt tuỳ chỉnh vào giữa flow.

## Consequences

- `users.hashed_password` nullable (login password path phải timing-safe với NULL).
- `users.account_status` ('active'|'pending') tách khỏi `is_active`; mọi picker
  user phải lọc `account_status='active'`.
- Env mới `SSO_MICROSOFT_ENABLED` + `ENTRA_*` (validator fail-closed khi bật thiếu). BE là
  nguồn duy nhất của cờ: FE đọc qua `GET /api/v1/config` (không cần auth); tắt cờ thì các
  endpoint `/auth/microsoft/*` trả 404.
- Callback **luôn 302** về `/sso-complete[?error=CODE]` — lỗi không bao giờ hiện JSON cho người
  dùng; rate-limit dùng chung với login, callback khoá theo cookie flow; cookie flow scope path
  `/api/v1/auth/microsoft`.
- `deps.py` chặn `account_status != active` ở MỌI request đã xác thực, không chỉ lúc đăng nhập.
  Chi tiết: [docs/features/microsoft-sso.md](../features/microsoft-sso.md) ·
  [docs/operations/entra-id-setup.md](../operations/entra-id-setup.md).
