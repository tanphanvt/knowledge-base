# ADR-0009: Error contract via `AppException` flow (no decorator wrapper)

- **Status:** Accepted
- **Date:** 2026-05-21 · **Đồng bộ code:** 2026-10-04
- **Deciders:** Tech lead (sau audit T1 + BE-H3)
- **Liên quan:** (audit nội bộ 2026-05-21 — report không còn trong repo), [ADR-0005 API Response Envelope](0005-api-response-envelope.md), [ADR-0008 Module Boundary](0008-module-boundary-enforcement.md)

## Context

API trả về structured error envelope ([ADR-0005](0005-api-response-envelope.md)):

```json
{
  "success": false,
  "data": null,
  "error": {
    "code": "PROPOSAL_NOT_FOUND",
    "message": "Không tìm thấy ý tưởng",
    "details": { "proposal_id": 42 }
  }
}
```

FE consume `error.code`/`error.message` ở [queryClient.ts](../../frontend/src/lib/queryClient.ts):
`pickErrorMessage` hiển thị `message` server trả về, trừ khi `code` thuộc nhóm generic
(`isGenericErrorCode`) thì dùng fallback message phía FE. `code` cụ thể (vd
`SKCT_GENERATION_FAILED`) vẫn đi trọn envelope tới screen nào cần branch riêng.

Required: code/message/details preserved end-to-end từ service raise → FE consume.

**Two failure modes audit phát hiện:**

### Mode 1 (T1): `@handle_proposal_errors` decorator strips structured error

```python
# backend/app/api/exc_handler.py — snapshot lúc audit (BAD — nay đã gỡ theo Decision)
def handle_proposal_errors(func):
    async def wrapper(*args, **kwargs):
        try:
            return await func(*args, **kwargs)
        except NotFoundError as e:
            raise HTTPException(404, "Không tìm thấy ý tưởng")  # ← lost code/details
        except WorkflowError as e:
            raise HTTPException(400, str(e))  # ← lost code/state info
        ...
```

Applied to 23 endpoints. Service raises `ProposalNotFoundError(code="PROPOSAL_NOT_FOUND", details={"id": 42})` → decorator catch → re-raise `HTTPException(404, "Không tìm thấy ý tưởng")` → handler in `main.py` wrap thành `{"code": "HTTP_404", "message": "..."}`. FE branching broken cho 23 endpoints.

### Mode 2 (BE-H3): `fail()` helper returns HTTP 200

```python
# domains.py — snapshot lúc audit (nay service raise AppException, không còn fail())
if domain is None:
    return fail("NOT_FOUND", "Không tìm thấy domain")
```

`fail()` returns JSON `{"success": false, "data": null, "error": {...}}` nhưng FastAPI default status code 200. FE TanStack Query `response.ok` check → treat as success, cache garbage.

## Decision

**Single error path: services raise `AppException` subclass; `app_exception_handler` converts to envelope.**

### Pattern (hiện trạng `backend/app/core/exceptions.py`)

```python
class AppException(Exception):
    def __init__(self, message, code="APP_ERROR", details=None, status_code=400): ...
    # details là None khi không có gì — handler trả "details": null, KHÔNG phải {}

# Lớp nền (mã cố định, status cố định)
BadRequestError(code, message)                            # 400, mã do caller đặt
UnauthorizedError(code="UNAUTHORIZED", message=...)       # 401
NotFoundError(resource, resource_id=None)                 # 404 · code = f"{RESOURCE}_NOT_FOUND"
WorkflowError(message, current_state=None, target_state=None, *, allowed_states=None)  # 400 · WORKFLOW_ERROR
PermissionDeniedError(*, action=None, resource=None, message=...) # 403 · PERMISSION_DENIED
ConflictError(message, code="CONFLICT", details=None)     # 409, mã tuỳ chọn (USER_EMAIL_EXISTS, ROLE_IN_USE, GROUP_ROLE_TAKEN…)
SKCTGenerationError(message, domain_code=None, year=None) # 409 · SKCT_GENERATION_FAILED
ValidationError(message, field=None)                      # 422 · VALIDATION_ERROR

# Lớp nghiệp vụ (kế thừa lớp nền, đặt lại code + message tiếng Việt)
ProposalNotFoundError(proposal_id)        # 404 · PROPOSAL_NOT_FOUND
ProposalAccessDeniedError(message=None, *, action=None)   # 403 · PROPOSAL_ACCESS_DENIED
ProposalNotYourTurnError(...)             # 403 · PROPOSAL_NOT_YOUR_TURN (đúng vai, chưa tới lượt — FE khoá nút thay vì ẩn)
ProposalStateError(message, current_state=None, target_state=None, *, allowed_states=None)  # 400 · PROPOSAL_STATE_ERROR
DepartmentNotSelectableError()            # 422 (ValidationError, field=department_id)
Department*Error                          # DEPARTMENT_NOT_MUTABLE · _LEADER_INVALID · _SECRETARY_* (400/422)
```

`PermissionDeniedError` cố ý keyword-only: `PermissionDeniedError("câu tiếng Việt")` từng nhét câu đó vào
`details.action` còn người dùng nhận câu tiếng Anh mặc định (3 endpoint kỳ họp, 2026-08-02) — bắt buộc
`message=` biến lỗi đó thành `TypeError` ngay lúc gõ. Service mảng khác (task, meeting, storage…) raise
thẳng `ConflictError(code=...)` / `WorkflowError` / `AppException(code=...)` với mã riêng thay vì thêm class.

### Service usage

```python
# app/services/proposal_service.py (rút gọn)
async def get(self, db: AsyncSession, proposal_id: int, user: User) -> Proposal:
    proposal = await load_proposal_or_raise(db, proposal_id, user)   # 404 nếu không có / nháp người khác
    await assert_can_read_proposal(db, proposal, user)               # 403 PROPOSAL_ACCESS_DENIED
    return proposal


# app/services/proposal_workflow/intake.py (rút gọn)
async def submit(self, db: AsyncSession, proposal_id: int, user: User) -> Proposal:
    proposal = await self._load(db, proposal_id, user, allow_draft=True)
    if proposal.status != ProposalStatus.DRAFT:
        raise ProposalStateError(
            "Chỉ nộp được ý tưởng đang ở trạng thái nháp",
            current_state=proposal.status,
            target_state=ProposalStatus.SUBMITTED,
        )
    ...
```

Nháp của người khác trả **404 chứ không 403** (403 tự nó tiết lộ hồ sơ tồn tại) — luật ở `services/_draft_gate.py`.

### Single handler

```python
# backend/app/main.py
@app.exception_handler(AppException)
async def app_exception_handler(_request: Request, exc: AppException) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "success": False,
            "data": None,
            "error": {
                "code": exc.code,
                "message": exc.message,
                "details": exc.details,
            },
        },
    )
```

Đó là **toàn bộ error flow** cho lỗi nghiệp vụ. Không có decorator wrapper, không `fail()` returning 200.
Năm handler anh em trong `main.py` đưa lỗi framework về CÙNG envelope ([ADR-0005](0005-api-response-envelope.md)):

| Exception | Status | `error.code` | Ghi chú |
|---|---|---|---|
| Starlette `HTTPException` (deps auth, `require_permission`, route lạ 404, sai method 405) | theo exc | `detail["code"]` khi detail là dict — dựng bằng `http_error(status, code, message)` ở `app/api/utils.py`; còn lại là tên `HTTPStatus` (`NOT_FOUND`, `METHOD_NOT_ALLOWED`…) | câu tiếng Việt mặc định theo status; giữ `headers` (`WWW-Authenticate`, `Allow`) |
| `RequestValidationError` (Pydantic) | 422 | `VALIDATION_ERROR` | `error.details` = mảng `{loc, msg, type}`, bỏ `input`/`ctx` để không vọng lại giá trị người dùng gửi; `message` nêu tên field, body hỏng thì nêu vị trí ký tự |
| `PyJWTError` | 401 | `INVALID_TOKEN` | kèm `WWW-Authenticate: Bearer` |
| `RateLimitExceeded` (slowapi) | 429 | `RATE_LIMITED` | giữ `Retry-After` |
| `Exception` (chưa bắt) | 500 | `INTERNAL_ERROR` | `details.request_id` + header `X-Request-Id`; câu cho người dùng kèm mã yêu cầu |

**500 cũng mặc envelope (từ 2026-10-04).** Trước đó lỗi chưa bắt rơi vào 500 plain text của Starlette, FE quy
về `UNKNOWN`, stack nằm ở Sentry. Sentry đã gỡ ([ADR-0019](0019-go-sentry-loi-fe-ve-elk.md)), nên mã yêu cầu là
sợi dây nối màn hình người dùng với log: người dùng báo mã, tra `trace.id` trên ELK ra dòng log lỗi kèm
traceback. Starlette vẫn ném tiếp ngoại lệ sau khi trả response, nên envelope không che mất lỗi lập trình. Lỗi
JS phía FE đi `POST /api/v1/client-errors` (sự kiện `http.frontend_error`).

**Lỗi DB do dữ liệu gửi lên (từ 2026-10-07).** Handler thứ sáu, `db_exception_handler` (bắt `DBAPIError`),
đổi hai lớp lỗi mà id khai `int` trần ở router/schema để lọt: số nguyên vượt kiểu cột (asyncpg từ chối mã hoá
tham số, cuối chuỗi `__cause__` là `OverflowError`) → **404 `RECORD_NOT_FOUND`** nếu số nằm ở đường dẫn, **422
`VALIDATION_ERROR`** nếu ở body/query; khoá ngoại 23503 ở INSERT/UPDATE (trỏ tới bản ghi không có) → 422
`VALIDATION_ERROR`, tên ràng buộc chỉ vào log. Hai 422 này không chỉ được ô nào — chỗ cần chỉ ô thì tự kiểm
trước (`Int4` ở schema Kế hoạch, `_assert_team_users_exist` ở `plan_engine`). Lỗi DB khác (DELETE còn hàng con,
trùng unique, mất kết nối…) ném tiếp xuống handler 500 để giữ traceback.

### Routers thin

```python
# app/api/v1/domains.py — after fix
@router.get("/{domain_id}", response_model=ApiResponse[DomainRead])
async def get_domain(domain_id: int, db: AsyncSession = Depends(get_db)):
    domain = await domain_service.get(db, domain_id)  # raises NotFoundError if missing
    return ok(DomainRead.model_validate(domain))
```

No try/except needed — exception flows through to handler.

## Anti-patterns codified

| ✗ DON'T | ✓ DO |
|---|---|
| `@handle_proposal_errors` decorator | Let `AppException` flow tự nhiên |
| Service `raise HTTPException(...)` | Service `raise WorkflowError(...)` |
| Router `return fail("...", "...")` (HTTP 200) | Service `raise NotFoundError(...)` (HTTP 404) |
| Generic `except Exception: raise HTTPException(500)` trong router | Let exception bubble; `app_exception_handler` catches `AppException`; uncaught → handler 500 `INTERNAL_ERROR` (envelope + `request_id`), traceback vào log ECS |
| Returning `{"error": "..."}` từ route function | Always raise; never return error shape |

## Error code convention

| Prefix | Example | Status |
|---|---|---|
| `<RESOURCE>_NOT_FOUND` | `PROPOSAL_NOT_FOUND`, `USER_NOT_FOUND`, `STORAGE_FILE_NOT_FOUND` | 404 |
| `PERMISSION_DENIED` · `<RESOURCE>_ACCESS_DENIED` · `<RESOURCE>_NOT_YOUR_TURN` | `PROPOSAL_ACCESS_DENIED`, `PROPOSAL_NOT_YOUR_TURN` | 403 |
| `WORKFLOW_ERROR` · `PROPOSAL_STATE_ERROR` (luồng Ý tưởng) | `PROPOSAL_STATE_ERROR` | 400 |
| `<RESOURCE>_STATE_ERROR` · `<RESOURCE>_NOT_<STATE>` · `<RESOURCE>_LOCKED` (Nhiệm vụ, kỳ họp) | `TASK_STATE_ERROR`, `TASK_NOT_IMPLEMENTING`, `MEETING_NOT_DRAFT` | 409 |
| `VALIDATION_ERROR` · `<RESOURCE>_<RULE>` (422) | `DEPARTMENT_LEADER_INVALID`, `TASK_CLOSURE_INCOMPLETE` | 422 |
| `<DOMAIN>_<ACTION>_FAILED` | `SKCT_GENERATION_FAILED`, `STORAGE_SIGN_FAILED` | 409 / 502 |
| `<RESOURCE>_<CONSTRAINT>` (ConflictError) | `USER_EMAIL_EXISTS`, `ROLE_IN_USE`, `GROUP_ROLE_TAKEN`, `ATTACHMENT_MODIFIED` | 409 |
| Framework | `NOT_AUTHENTICATED` · `INVALID_TOKEN` (401) · `ACCOUNT_DISABLED` · `ACCOUNT_PENDING_APPROVAL` · `RATE_LIMITED` (429) · `NOT_FOUND` / `METHOD_NOT_ALLOWED` (route lạ) · `INTERNAL_ERROR` (500) | |

Sai trạng thái **lệch status giữa hai luồng** từ đầu: Ý tưởng 400, Nhiệm vụ KHCN và kỳ họp 409. FE rẽ
nhánh theo `code` chứ không theo status, nên giữ nguyên thay vì phá client (ghi nhận 2026-10-22). Bảng họ là
quy ước chung, vài mã lệch (`TASK_NOT_DRAFT` 400; `TASK_NOT_SUBMITTED`, `PROPOSAL_NOT_SUBMITTED` 403) — status
thật tra theo từng mã ở danh mục. Hai guard
chung `enforce_proposal_status` / `enforce_task_status` (`services/_authz.py`) nêu trạng thái cần có trong
message và trả `details.current_state` + `details.allowed_states` (mã thô, theo thứ tự luồng). Danh mục mã
đầy đủ: [`docs/error-codes.md`](../error-codes.md).

`HTTP_<status>` không còn (2026-10-04): `HTTPException` trong deps phải mang mã qua `http_error()`. Đổi phá vỡ
cho script gọi API: `HTTP_401`/`HTTP_403` → mã ngữ nghĩa, `error.detail` → `error.details`, câu thông báo
tiếng Việt.

Codes are **machine-readable** (FE branches on them); messages are **human-readable Vietnamese** (UI displays).

## Alternatives Considered

### A1: Keep `handle_proposal_errors` decorator, fix it to preserve code

- Could rewrite decorator to copy `code`/`details` to HTTPException's `detail`
- Then strip them out in main.py handler
- Net: same result as removing decorator + double indirection
- Rejected: simpler to delete

### A2: Service returns `Result[T, Error]` (Rust-style)

- Explicit error handling but Python ecosystem doesn't have this idiom
- Adds boilerplate at every callsite (`.unwrap()` / `match`)
- Rejected for FastAPI/Pydantic convention compat

### A3: Use FastAPI's `status_code` parameter on raise

- `raise HTTPException(status_code=404, detail={"code": "...", "message": "..."})` — works but loses type safety
- AppException subclasses provide better DX
- Rejected

## Consequences

**Positive:**
- Single error path — easier to reason about
- FE branching by `code` works for all endpoints uniformly
- Domain-specific exception classes self-documenting
- Tests assert `response.json()["error"]["code"]` không cần thay đổi
- Service code reads natural: `raise ProposalNotFoundError(id)` not `raise HTTPException(404, "...")`

**Negative:**
- Migration cost: 23 endpoints đã cập nhật 2026-05 (decorator gỡ hẳn, `fail()` không còn call-site)
- New developer phải biết `AppException` taxonomy
- Exception classes proliferation — manage via single `exceptions.py` file

**Mitigations:**
- `backend/app/core/exceptions.py` single file lists all
- Bảng quy ước mã lỗi (trên) + anti-pattern ở [code-standards.md](../code-standards.md)
- Tests cover each AppException subclass envelope shape

## References

- Audit finding T1 (decorator), BE-H3 (`fail()` returns 200)
- FE: `frontend/src/lib/api/error-interceptor.ts` (normalise envelope → `AppError`) · `frontend/src/lib/queryClient.ts` (`pickErrorMessage`)
- [ADR-0005 API Response Envelope](0005-api-response-envelope.md)
- FastAPI docs: [Exception Handlers](https://fastapi.tiangolo.com/tutorial/handling-errors/)
