# ADR-0005: Unified API response envelope `{success, data, error}`

- **Status:** Accepted
- **Date:** 2026-04-09 · **Đồng bộ code:** 2026-09-02
- **Deciders:** Tech lead

## Context

Mỗi endpoint return schema khác nhau → FE phải viết logic riêng cho mỗi response:

```ts
// Inconsistent — endpoint A trả mảng, endpoint B trả object, endpoint C trả {data: ...}
const proposals = await fetch('/api/v1/proposals').then(r => r.json())   // mảng
const me = await fetch('/api/v1/auth/me').then(r => r.json())            // object
const stats = await fetch('/api/v1/dashboard/stats').then(r => r.json()) // { data: ... }
```

Khó:

- Error handling không thống nhất (status code + body shape khác nhau).
- Pagination: `total` đặt đâu (header vs body)?
- TypeScript: `ApiResponse<T>` generic không khả thi nếu shape khác nhau.

## Decision

Mọi response (success + error) đều bọc trong envelope:

```json
// Success — single resource
{ "success": true, "data": { ... } }

// Success — list with pagination
{ "success": true, "data": [ ... ], "meta": { "page": 1, "per_page": 20, "total": 150 } }

// Error
{ "success": false, "data": null, "error": { "code": "PROPOSAL_NOT_FOUND", "message": "...", "details": { ... } } }
```

Quy ước:

- `meta` là metadata ngoài `data`: phân trang (`page, per_page, total`, có thể kèm `draft_count` qua `paginated(extra_meta=)`) và metadata của endpoint (vd `can_post` ở bình luận). Single resource thường không có.
- `data` là object hoặc array — không scalar; được phép `null` cho resource tuỳ chọn (`ApiResponse[X | None]`, vd thẩm định Nhiệm vụ chưa có). Endpoint không có gì để trả dùng **204 No Content, không body** (đổi mật khẩu, thu hồi phiên…).
- `error.code` là enum string (vd `PROPOSAL_NOT_FOUND`, `SKCT_GENERATION_FAILED`) — FE match by code.
- HTTP status code vẫn semantically correct: 200/201/204 success; 400 · 401 · 403 · 404 · 409 · 422 (`VALIDATION_ERROR`) · 429 (`RATE_LIMITED`) error.
- Datetime UTC ISO 8601. Tiền VND `int` (không float).

## Alternatives considered

### A. Raw resource shapes (REST orthodox)

- ✅ Đơn giản, idiomatic REST.
- ❌ Mỗi endpoint tự define error shape → FE viết error handler N lần.
- ❌ Pagination metadata phải dùng custom header → khó test + khó cache.

### B. GraphQL

- ✅ Schema explicit, response shape có thể derive.
- ❌ Overengineering cho app nội bộ 1 tenant. FE đã quen REST + axios.
- ❌ Cost: backend phải implement resolver + dataloader; FE phải có Apollo/urql.

### C. JSON:API spec

- ✅ Chuẩn hoá.
- ❌ Verbose (`data.attributes`, `data.relationships`, `included`...) — overhead lớn cho internal app.

### D. Custom envelope (CHOSEN)

- ✅ Đủ structure cho consistency, không thừa.
- ✅ Generic `ApiResponse<T>` trong TS chỉ cần 1 lần.
- ✅ FE match `error.code` tập trung ở interceptor lỗi; unwrap `data` do hook TanStack Query làm (ADR-0003).

## Consequences

### Tích cực

- FE: module API trả nguyên envelope `ApiResponse<T>` / `PaginatedResponse<T>` (`frontend/src/lib/api/types.ts`), hook TanStack Query lấy `.data` — `client.ts` KHÔNG unwrap (thống nhất với ADR-0003).
- Error handling tập trung: `frontend/src/lib/api/error-interceptor.ts` chuẩn hoá `envelope.error` → `AppError` (toast / redirect).
- Test contract: easier to mock với MSW (1 shape cho tất cả).
- Pagination metadata in-body → caching CDN không strip header.

### Tiêu cực

- 1 lớp wrapper thừa cho mọi response → +20-30 bytes / response.
- Phải nhớ wrap bằng `ok(data, meta=?)` helper ở mọi router — quên = response bare object, FE break.
- Status code vs `success` flag có thể mâu thuẫn — quy ước: status code semantically đúng, `success` mirror status (2xx → true).

### Implementation pointers

- Helper `ok()` + `paginated()`: [`backend/app/api/utils.py`](../../backend/app/api/utils.py); schema `ApiResponse` / `PaginatedResponse` / `ErrorDetail`: [`backend/app/schemas/base.py`](../../backend/app/schemas/base.py)
- Error handlers: [`backend/app/main.py`](../../backend/app/main.py) — `app_exception_handler` (mọi `AppException`), `http_exception_handler` (`HTTP_<status>` cho HTTPException trần), `validation_exception_handler` (422 `VALIDATION_ERROR`), `jwt_exception_handler`, 429 `RATE_LIMITED` ([ADR-0009](0009-error-contract-appexception.md)). ⚠️ Handler 422 đặt mảng lỗi Pydantic ở khoá `detail` (số ít) thay vì `details` — bất nhất đã biết, đổi phải sửa cả FE.
- Chưa có handler `Exception` chung: lỗi 500 rơi về text mặc định của Starlette, không envelope.
- Response schemas: [`backend/app/api/v1/*.py`](../../backend/app/api/v1/)
- FE: types [`frontend/src/lib/api/types.ts`](../../frontend/src/lib/api/types.ts); axios instance + interceptors [`frontend/src/lib/api/client.ts`](../../frontend/src/lib/api/client.ts)

## Error code conventions

- `*_NOT_FOUND` (404): `PROPOSAL_NOT_FOUND`, `USER_NOT_FOUND` (sinh từ `NotFoundError("user", id)`).
- `VALIDATION_ERROR` (422): body không hợp lệ (Pydantic) hoặc `ValidationError` nghiệp vụ (vd `TASK_CLOSURE_INCOMPLETE`).
- Sai trạng thái: thường Ý tưởng **400** (`WORKFLOW_ERROR`, `PROPOSAL_STATE_ERROR`), Nhiệm vụ KHCN và kỳ họp **409** (`TASK_STATE_ERROR`, `MEETING_NOT_DRAFT`) — vài mã lệch, tra từng mã ở danh mục. Chỉ hai guard chung (`enforce_proposal_status` / `enforce_task_status`) trả `details.current_state` + `allowed_states`.
- Sai lượt (403): `PROPOSAL_NOT_YOUR_TURN`.
- `*_DENIED` (403): `PROPOSAL_ACCESS_DENIED`, `PERMISSION_DENIED`.
- Xung đột (409): `SKCT_GENERATION_FAILED`, `USER_EMAIL_EXISTS`, `ATTACHMENT_MODIFIED`, `CONFLICT`.
- Khác: `INVALID_TOKEN` (401), `RATE_LIMITED` (429). Danh mục đầy đủ: [`docs/error-codes.md`](../error-codes.md).

## Re-evaluate when

- Streaming: đã có SSE `GET /notifications/stream` (flag `ENABLE_REALTIME_SSE`) — envelope không áp cho stream, quyết định giữ.
- Có client native (mobile) cần CDN-level caching và envelope cản trở compression.
- Migrate sang GraphQL toàn diện.
