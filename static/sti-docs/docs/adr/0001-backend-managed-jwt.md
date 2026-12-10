# ADR-0001: Backend-managed JWT thay vì Supabase Auth

- **Status:** Accepted
- **Date:** 2026-04-15 · **Đồng bộ code:** 2026-09-02
- **Deciders:** Tech lead
- **Hiện trạng chi tiết:** [system-architecture.md §5](../system-architecture.md) · [rbac.md](../rbac.md) · [ADR-0012 Microsoft SSO](0012-microsoft-sso-backend-confidential-client.md) · [ADR-0014 RBAC v7](0014-rbac-v7-hybrid.md)

## Context

Lúc quyết định (2026-04) dự án chạy thử trên Supabase free tier nên có sẵn Supabase Auth; câu hỏi là dùng IdP managed hay tự quản JWT ở backend FastAPI. Supabase đã gỡ hoàn toàn ([ADR-0013](0013-minio-self-host-storage.md)), production nay self-host Docker Compose + Nginx — nhưng các yêu cầu khiến câu trả lời là «tự quản» vẫn nguyên:

- Một người giữ nhiều vai trò cùng lúc; quyền hiệu lực là hợp của nhiều nguồn (RBAC v7: nền ∪ vai trò hệ thống ∪ vai trò nhóm ∪ tư cách theo hồ sơ — [rbac.md](../rbac.md)); router chặn bằng `require_permission("resource:action")`.
- Phạm vi đọc theo cơ cấu tổ chức (Trưởng Bộ phận chỉ thấy hồ sơ trong địa hạt mình) — luật ở `backend/app/core/read_scope.py`.
- Audit log mọi hành động workflow, cùng transaction với dữ liệu nghiệp vụ.

## Decision

**Backend-managed JWT** bằng thư viện **PyJWT** (`backend/app/core/security.py`): access token 15 phút đi trong header `Bearer`, giữ trong bộ nhớ ở FE (Zustand `authStore`, KHÔNG localStorage); refresh token 7 ngày trong cookie httpOnly, có allow-list theo `jti` ở bảng `refresh_tokens`.

## Alternatives considered

### A. Supabase Auth + RLS policies

- ✅ Không phải quản password hashing, email verification.
- ✅ Built-in OAuth providers.
- ❌ RLS policies viết bằng SQL — khó debug + khó test với nhiều vai trò × cây tổ chức.
- ❌ Multi-role không phải primitive — phải workaround qua `auth.users.app_metadata`.
- ❌ Audit log phải duplicate sang bảng riêng → mất single-source-of-truth.
- ❌ Lock-in với Supabase — khó migrate sang Postgres tự host khi scale.

### B. Backend JWT in localStorage

- ❌ XSS → token bị steal → attacker impersonate user.
- ❌ Không có refresh rotation → token sống lâu = risk cao.

### C. Backend JWT in-memory + refresh cookie (CHOSEN)

- ✅ XSS không đọc được httpOnly cookie.
- ✅ Reload tab vẫn restore session qua `authLoader → POST /auth/refresh`.
- ✅ Multi-role + ma trận quyền là Python code (test được bằng pytest).
- ✅ Audit log là 1 INSERT cùng transaction với business action.
- ❌ Phải tự implement: password hashing (`bcrypt` trực tiếp, chạy qua `asyncio.to_thread` — [ADR-0007](0007-async-cpu-bound-threadpool.md)), refresh rotation, thundering-herd guard ở FE.

## Consequences

### Tích cực

- Toàn quyền kiểm soát auth flow → debug + monitor dễ.
- Quyền là Python code, test bằng pytest (`tests/test_authz_decision_v7.py`, `tests/test_rbac_catalog_enforcement.py`, `tests/test_workflow_gate_v7.py`).
- Không lock-in IdP: SSO Microsoft ([ADR-0012](0012-microsoft-sso-backend-confidential-client.md)) cắm vào sau mà vẫn phát cùng access token + refresh cookie.

### Tiêu cực — những gì phải tự làm (trạng thái hiện tại)

- **Đã làm:** refresh rotation với grace 60s cho multi-tab; phát hiện dùng lại refresh token → thu hồi toàn bộ phiên + audit; trần phiên tuyệt đối 30 ngày; cron 03:00 dọn token hết hạn (`backend/app/jobs/cleanup_refresh_tokens.py`); quên/đặt lại/đổi mật khẩu self-service (`PasswordResetService`: token qua URL fragment, TTL 60′, dùng một lần, cần `EMAIL_MODE≠off`); thundering-herd guard ở `frontend/src/stores/authStore.ts` (`isRefreshing` + hàng đợi subscriber — interceptor chỉ gọi `refreshAccessToken()`).
- **Chưa làm, tự gánh nếu cần:** khoá tài khoản sau N lần sai (hiện chỉ rate-limit `/login` 5/phút theo IP client thật), MFA.

### Implementation pointers

- Token issuing/verify: [`backend/app/core/security.py`](../../backend/app/core/security.py)
- Login/refresh/logout + mật khẩu: [`backend/app/api/v1/auth.py`](../../backend/app/api/v1/auth.py) · SSO: `auth_sso.py` · cookie helpers: `auth_cookies.py`
- Frontend: store [`frontend/src/stores/authStore.ts`](../../frontend/src/stores/authStore.ts) · API [`frontend/src/features/auth/api/`](../../frontend/src/features/auth/api/) · interceptor [`frontend/src/lib/api/auth-interceptor.ts`](../../frontend/src/lib/api/auth-interceptor.ts) · `authLoader` trong [`frontend/src/app/router.tsx`](../../frontend/src/app/router.tsx)
- Sequence diagram: [docs/diagrams/sequence-auth-refresh.md](../diagrams/sequence-auth-refresh.md)

## Re-evaluate when

- Khi scale > 100k users.
- Khi cần OAuth/SSO → **đã xảy ra 2026-08**: Microsoft SSO làm ở backend ([ADR-0012](0012-microsoft-sso-backend-confidential-client.md)), quyết định này giữ nguyên.
- Khi compliance audit yêu cầu certified IdP (SOC2 / ISO 27001).
