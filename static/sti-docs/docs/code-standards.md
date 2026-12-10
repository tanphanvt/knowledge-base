# Code Standards — PTSC STI

> **Quy tắc viết code bắt buộc** cho toàn repo — ranh giới module, anti-patterns kèm ví dụ, checklists,
> và nợ boy-scout. Gộp từ CLAUDE.md cheat sheet + `docs/anti-patterns.md` (2026-07-20; file cũ đã xoá).
> AI / dev **đọc trước khi viết code**; AGENTS.md chỉ giữ bản tóm tắt tối thiểu.
>
> Finding ID (`BE-H*`, `FE-M*`, `CC-*`, `DB-*`, `T*`…) đến từ các audit nội bộ (report đã dọn khỏi repo —
> xem git history); giữ lại để trace.

---

## 1. Ranh giới module & hợp đồng lỗi (Backend)

| ✗ DON'T | ✓ DO | Why / Ref |
|---|---|---|
| `db.execute(select(...))` trong router | `service.method(db, ...)` | Router không đụng DB. [ADR-0008](adr/0008-module-boundary-enforcement.md) |
| `raise HTTPException(...)` trong service | `raise WorkflowError(...)` / `NotFoundError(...)` — subclass `AppException` | Error contract uniform. [ADR-0009](adr/0009-error-contract-appexception.md) |
| `await db.commit()` mid-service-method | `await db.flush()`; commit duy nhất ở `get_db()` yield boundary | Unit-of-work integrity [BE-H5] |
| `@handle_proposal_errors` decorator wrap exceptions | Let `AppException` flow tự nhiên qua `app_exception_handler` | Preserves `code`/`details` [T1] |
| `raise HTTPException(401, "...")` trong deps/router (detail chuỗi → mã `HTTP_401`) | `raise http_error(status, "INVALID_TOKEN", "câu tiếng Việt")` (`app/api/utils.py`) | FE rẽ nhánh theo mã ngữ nghĩa; `HTTP_<status>` không còn từ 2026-10-04 |
| Endpoint không docstring | Docstring tiếng Việt: quyền cần, trạng thái hợp lệ, lỗi trả về | Thành `description` ở Swagger — `tests/test_openapi_contract.py` đỏ khi thiếu |
| `return fail("NOT_FOUND", ...)` → HTTP 200 | `raise NotFoundError("resource", id)` → HTTP 404 | FE TanStack coi 200 = success [BE-H3] |
| `response_model=dict` hoặc bỏ trống | `response_model=ApiResponse[FooRead]` | OpenAPI accuracy + FE codegen [BE-M6] |
| `@router.delete(...) return ok({"deleted": True})` | `@router.delete(..., status_code=204)` return None | REST convention [BE-M7] |
| Skip `AuditLogger.log` trên workflow transition | Notify + audit cùng business transaction (§4) | Compliance [BE-H4] |
| Service với tay `_private` của service khác | Đổi tên public + docstring hợp đồng | [C-6] |
| Service chain A→B→C→D | Tối đa A→B (vd `implementation_plan_service` → `proposal_service`) | Module Boundary Rules |

```python
# ✗ WRONG (auth.py) — router tự query
@router.post("/login")
async def login(creds: LoginRequest, db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(User).options(selectinload(User.roles)).where(User.email == creds.email)
    )
    user = result.scalar_one_or_none()

# ✓ CORRECT
@router.post("/login")
async def login(creds: LoginRequest, db: AsyncSession = Depends(get_db)):
    user = await get_user_by_email(db, creds.email)   # app/core/security.py
```

```python
# ✗ WRONG — service biết HTTP
if p is None:
    raise HTTPException(404, "Not found")

# ✓ CORRECT — AppException flow lo phần HTTP
if p is None:
    raise NotFoundError("proposal", proposal_id)
```

**Hình lỗi** ([ADR-0009](adr/0009-error-contract-appexception.md), đồng bộ 2026-10-04): `error.details` (số
nhiều) là dict ngữ cảnh (vd `{"field": "current_password"}`), riêng 422 của Pydantic là mảng
`{loc, msg, type}` — không vọng lại `input` người dùng gửi. Route lạ (404), sai method (405) và lỗi chưa
bắt (500) cũng mặc envelope; 500 là `INTERNAL_ERROR` kèm `details.request_id` = `trace.id` trên ELK.

**Legacy summary (vẫn hiệu lực):** ❌ Access token trong localStorage · ❌ Supabase Auth (dùng BE JWT) ·
❌ Sync SQLAlchemy (phải asyncpg) · ❌ Business logic / audit log trong routers · ❌ BE proxy multipart upload —
dùng Signed Upload URL ([ADR-0006](adr/0006-signed-upload-url-storage.md)).

---

## 2. Backend — Async + DB

| ✗ DON'T | ✓ DO | Why / Ref |
|---|---|---|
| `bcrypt.hashpw(...)` trực tiếp trong `async def` | `await asyncio.to_thread(bcrypt.hashpw, ...)` | Block event loop ~200ms [BE-H1]. [ADR-0007](adr/0007-async-cpu-bound-threadpool.md) |
| `requests.get(...)` (sync HTTP) trong async | `httpx.AsyncClient` hoặc `asyncio.to_thread` | Cùng lý do blocking |
| `db.query(Model).filter(...)` (SQLAlchemy 1.x) | `await db.execute(select(Model).where(...))` (2.x async) | Stack chuẩn |
| Quên `.where(Model.deleted_at.is_(None))` | Always filter soft-deleted trên bảng user-facing | [BE-M5, DB-M1] — ma trận soft/hard: [system-architecture.md §11](system-architecture.md) |
| FK column không index | `mapped_column(ForeignKey("..."), index=True)` | PG không auto-index FK [DB-H1]. [ADR-0011](adr/0011-db-schema-rules.md) |
| Status col `String(50)` không CHECK | `CheckConstraint("status IN (...)")` hoặc PG ENUM | State machine enforcement [DB-H3] |
| `Float` cho money | `BigInteger` (VND as int) | Precision loss |
| `DateTime` không `timezone=True` | `DateTime(timezone=True)` (TIMESTAMPTZ) | UTC ISO 8601 |
| Column tên `type`, `role`, `user`, `order` | Prefix: `notification_type`, `team_role`, … | PG reserved words [DB-M2] |
| `Integer` PK bảng này, `BigInteger` bảng kia | Một type cho cả project (project này: `Integer`) | Join cost [DB-H2] |
| Query phân trang dựng `stmt` và `count_stmt` riêng, mỗi điều kiện áp hai lần | Dựng `list[ColumnElement]` MỘT lần rồi `.where(*conditions)` cho cả hai. Có JOIN → đếm trên `select_from(base.subquery())` | Thiếu một dòng ở nhánh count → `total` lệch với trang, không kiểu dữ liệu nào ngăn được. Mẫu: `_proposal_list._build_list_conditions` (WHERE thuần) · `user_service.list_users_paginated` (có JOIN) |

```python
# ✗ WRONG — 2 statement song sinh, mỗi điều kiện phải nhớ áp hai lần
stmt = select(Model).where(Model.deleted_at.is_(None))
if scope_cond is not None:
    stmt = stmt.where(scope_cond)
count_stmt = select(func.count(Model.id)).where(Model.deleted_at.is_(None))
# quên scope_cond ở đây → total đếm cả hồ sơ người dùng không được thấy

# ✓ CORRECT — một nguồn điều kiện
conditions = [Model.deleted_at.is_(None)]
if scope_cond is not None:
    conditions.append(scope_cond)
stmt = select(Model).where(*conditions)
count_stmt = select(func.count(Model.id)).where(*conditions)

# ✓ CORRECT — khi bộ lọc cần JOIN (m2m): đếm trên subquery của chính base,
# count không dựng lại JOIN nên không có chỗ để lệch. distinct đi kèm JOIN.
base = select(User).where(*conditions)
if role:
    base = base.join(User.roles).distinct()
total = (await db.execute(select(func.count()).select_from(base.subquery()))).scalar_one()
rows = await db.execute(base.options(...).order_by(User.id).offset(skip).limit(limit))
```

```python
# ✗ WRONG — block event loop, TOÀN BỘ request khác phải đợi
if not bcrypt.checkpw(creds.password.encode(), user.hashed_password.encode()):
    raise HTTPException(401)

# ✓ CORRECT
async def verify_password(plain: str, hashed: str) -> bool:
    return await asyncio.to_thread(bcrypt.checkpw, plain.encode(), hashed.encode())
```

---

## 3. Pydantic v2

| ✗ DON'T (v1) | ✓ DO (v2) | Why |
|---|---|---|
| `Optional[X]` | `X \| None` | PEP 604 |
| `Dict[str, Any]`, `List[T]` | `dict[str, Any]`, `list[T]` | PEP 585 |
| `class Config: orm_mode = True` | `model_config = ConfigDict(from_attributes=True)` | v2 idiom |
| `@validator("field", pre=True)` | `@field_validator("field", mode="before")` | v2 idiom |
| `@root_validator` | `@model_validator(mode="after")` | v2 idiom |

---

## 4. Notification & Audit pattern (bắt buộc trên mọi workflow transition)

Trong workflow service methods — cùng `AsyncSession`, commit cùng business transaction:

```python
await db.execute(...)
# Fan-out theo state change (notify owner + role-based recipients, bỏ actor):
await NotificationService.notify_proposal_change(
    db, proposal_id=proposal_id, proposal_title=p.title,
    new_status=new_status, actor_id=actor.id, actor_name=actor.full_name)
# Gửi 1 user cụ thể: NotificationService.create_notification(
#     db, user_id=..., notif_type=..., message=..., target_proposal_id=..., actor_id=..., category=...)
await AuditLogger.log(db, action="proposal_approve", resource_id=proposal_id, ...)
```

Email đi qua **outbox pattern** trong cùng transaction (enqueue `EmailOutbox`, cron drain) — KHÔNG gửi SMTP
inline trong request. Chi tiết: [system-architecture.md §8–9](system-architecture.md).

---

## 5. Migrations

| ✗ DON'T | ✓ DO | Why |
|---|---|---|
| Sửa/fold baseline `001` sau khi BẤT KỲ env nào giữ data thật | **FREEZE 001** — mọi thay đổi = migration `002+` incremental. Mốc + sha256 ghim ở `backend/alembic/BASELINE_FREEZE`; `tests/test_baseline_freeze.py` đỏ khi 001 đổi sau mốc, hoặc khi quá hạn `decide_by` mà chưa quyết | [A-2, audit 2026-07-14] · KT-01 |
| `CREATE INDEX` (lock) trên busy table | `CREATE INDEX CONCURRENTLY` trong `op.get_context().autocommit_block()` | Production safe [DB-H1] |
| Filename không match `upgrade()` | Filename + docstring honest về data side-effects | Auditability [DB-H4] |
| `downgrade(): raise NotImplementedError` | Implement reversal (hoặc explicit data-loss note) | Best practice |
| Edit migration đã merge | Tạo migration mới revert + replace | Prod `alembic_version` conflict |

---

## 6. Frontend — State & Forms

| ✗ DON'T | ✓ DO | Why / Ref |
|---|---|---|
| Manual `useState` cho form + manual validation | `useForm` + `zod` schema + `zodResolver` | Reuse + a11y + perf. [ADR-0010](adr/0010-fe-forms-rhf-zod.md) |
| `useState` cho complex multi-field state | `useReducer` với explicit actions | Predictability [FE-M8] |
| `localStorage.setItem('access_token', ...)` | In-memory (Zustand `authStore`) | Security |
| Duplicate server state vào Zustand | TanStack Query owns server state; Zustand chỉ client state (auth/ui/toast) | [ADR-0003](adr/0003-tanstack-zustand-separation.md) |
| `fetch('/api/v1/foo')` từ store/component | Feature API module (`@/features/foo/api`) trả `ApiResponse<T>` | Module boundary |
| `interface GroupNode { … }` chép tay payload BE | `type GroupNode = ReadFull<Schemas['GroupNodeRead']>` từ `@/types/api` | Bản chép không ai đối chiếu — `src/types/api-types-are-generated.test.ts` chặn trùng tên lẫn trùng hình (KT-06, KT-38) |
| Query lỗi muốn toast nhưng quên `meta` | Opt-in `meta: { toastOnError: true }` — CHỈ query; mutation tự toast mọi lỗi, tắt bằng `skipGlobalError` / `skipGlobalErrorWhen` | Convention (`queryClient.ts`); TS chặn khoá sai phía |

```tsx
// ✗ WRONG — manual state
const [title, setTitle] = useState('');
const [titleError, setTitleError] = useState('');

// ✓ CORRECT
const schema = z.object({ title: z.string().min(1, 'Tên là bắt buộc').max(200) });
const { register, handleSubmit, formState: { errors } } = useForm<z.infer<typeof schema>>({
  resolver: zodResolver(schema),
});
<input {...register('title')} aria-invalid={errors.title ? 'true' : 'false'} />
{errors.title && <p role="alert">{errors.title.message}</p>}
```

---

## 7. Frontend — Components & Styling

| ✗ DON'T | ✓ DO | Why / Ref |
|---|---|---|
| `<div style={{ display: 'flex', gap: 12 }}>` | `<div className="flex gap-3">` | Theme tokens + density [FE-H2] |
| `style={{ color: '#003d7c' }}` hardcoded | `text-navy` (token từ `@theme`) | Design system ([DESIGN.md](../DESIGN.md)) |
| `window.confirm('Delete?')` | `await dialog.confirm({...})` (`components/ui/dialog/`) | UX consistency [FE-H3] |
| `import { useFoo } from '@/features/x/hooks/useFoo'` | `import { useFoo } from '@/features/x'` (barrel) | Refactor cost [FE-M2] |
| `(err as any).response` | `(err as AppError)` / narrow via `instanceof` | Type safety [FE-M4] |
| `lucide-react`, `react-icons`, Material Symbols | Inline SVG ở `components/ui/Icons.tsx` | Bundle size (DESIGN.md) |
| Tự gắn `document.addEventListener('mousedown', …)` để đóng popover | `useClickOutside(open, ref, close)` (`components/ui/useClickOutside.ts`, lo cả Escape) | Lock test `click-outside.lock.test.ts` · MA-24 |
| Form dài không chặn rời trang | `const allowLeave = useLeaveGuard(dirty)` (`hooks/useLeaveGuard.ts`), gọi `allowLeave()` ngay trước `navigate()` sau khi lưu; thêm tên file vào `leave-guard.lock.test.ts` | Mất công nhập · MA-21 |
| Page component > 500 LOC | Extract sub-components vào `features/<x>/components/` | Review cost [FE-H1] |
| `useMemo`/`useCallback` cho O(1) trivial | Skip cho phép tính rẻ — nhưng repo **KHÔNG** chạy React Compiler, nên giá trị/hàm đi vào deps của effect hay prop của `memo` vẫn phải ổn định (lint `react-hooks/exhaustive-deps`) | [FE-M6] · MA-19 |
| `getByTestId('btn-submit')` trong test | `getByRole('button', { name: /tiếp tục/i })` | RTL philosophy [FE-M7] |

Naming: component `PascalCase.tsx`, utility/hook `kebab-case.ts`; function component (class chỉ cho
ErrorBoundary); logic > 30 LOC → extract custom hook; ARIA labels + keyboard nav bắt buộc.

---

## 8. Security

| ✗ DON'T | ✓ DO | Why / Ref |
|---|---|---|
| Log full email PII | Mask `kx***@domain.vn`; giữ IP cho forensics | [CC-M6] |
| Demo accounts + passwords vào prod bundle | Gate `import.meta.env.DEV`; seed script env-guard | OWASP A07 [T3] |
| `/docs` accessible production | `docs_url=None if env == "production"` | Reconnaissance [CC-M10] |
| `/auth/refresh` không Origin check (`SameSite=None`) | `_validate_refresh_origin(request)` vs `cors_origins_list` | CSRF [CC-H2] |
| Rate limit `key_func` trả IP (slowapi default) | Decode JWT `sub` từ Authorization header → per-user | Corporate NAT share bucket [CC-H1] |
| Quên security headers | `SecurityHeadersMiddleware` (HSTS/X-Frame/CSP/Referrer) | OWASP A05 [CC-H3] |
| Access/refresh token qua query string | SSE dùng ticket TTL 60s riêng (`POST /auth/sse-ticket`) | Token leak vào access log |

---

## 9. Testing

- Per-test DB rollback (no global commit); BE dùng `@pytest.mark.asyncio` (`asyncio_mode=strict`).
- Test HTTP: dùng `client_real_txn` / `client_real_txn_ctx` / `api_client_for` từ `tests/conftest.py`
  — chúng chỉ thay NGUỒN session (`get_session`), commit/rollback của `get_db` chạy code thật. KHÔNG
  tự override `get_db`: bare-yield giấu bug ghi-rồi-raise [T-1], còn bản sao có commit thì chép luôn
  lỗi của production (commit sau khi gửi response — sửa 2026-10-07).
  Nợ này đã trả hết ngày 2026-08-01 (34/34 file); giữ nguyên luật cho test mới.
  Hệ quả cần nhớ: request LỖI nay rollback thật → SQLAlchemy expire mọi ORM object, nên `user.id`
  đọc SAU một request 4xx sẽ nổ `MissingGreenlet`. Chụp primitive (id/tên) TRƯỚC block client.
- FE ưu tiên `getByRole > getByLabelText > getByText > getByTestId`. KHÔNG assert tên class Tailwind
  (`toHaveClass`, `className.toContain`): jsdom không nạp CSS nên class bị đè vẫn xanh — assert
  role/nhãn/`aria-*`, bố cục thì đo `boundingBox` ở E2E. Trần 333 ghim ở
  `src/test/class-assert.lock.test.ts` (TE-19), chỉ được hạ.
- FE dựng dữ liệu bằng MSW `server.use()`, KHÔNG `vi.mock` module API lẫn hook dữ liệu (`hooks/…`,
  `./useX`) — mock hook thì component xanh mà payload/URL sai vẫn lọt. ESLint chặn (`HOOK_MOCK`); 22 file
  cũ nằm trong `HOOK_MOCK_EXEMPT`, trần ghim ở `src/test/hook-mock-exempt.lock.test.ts`, chỉ được hạ.
  URL `apiClient.*` khớp `api.gen.ts` nhờ `src/test/api-contract.lock.test.ts` — BE đổi đường thì
  `pnpm gen:api` rồi sửa FE, đừng nới test.
- Assert `error.code`, không chỉ `status_code` — khoá bằng ratchet theo từng mã
  (`tests/test_error_code_assert_ratchet.py`, 422 + 409 đã về 0); không `@pytest.mark.skip`/`.only` trong merged code.
- Security paths tag `@critical` (Playwright) → CI gate.
- **Coverage FE là RATCHET** (`vitest.config.ts` thresholds = sàn thật −3): thêm test làm coverage tăng rõ →
  nâng threshold cùng PR; **CẤM hạ số để cho qua**. «Tăng rõ» có cổng (TE-18): thực tế vượt sàn **quá 4
  điểm** là CI đỏ (`check-coverage-ratchet.py --slack`, chạy ngay sau bước đo ở cả hai job) — nâng sàn lên
  (thực tế − 3) trong cùng MR. Đo 2026-11-27: FE 87/86/80/84 → sàn 84/82/76/80; BE 97% → sàn 94.
- **Coverage BE cũng RATCHET** (`--cov-fail-under` trong `.gitlab-ci.yml`, sàn = thực tế −3; đo 96% ngày 2026-09-30):
  cùng quy tắc — tăng rõ thì nâng, cấm hạ. Lõi đo là `sysmon` (`[tool.coverage.run] core`, TE-10) — lõi
  mặc định mù dòng sau `await`, nên đừng gỡ nó rồi chọn chỗ viết test theo coverage từng file.
- Chạy: `make test` (BE+FE) · `make test-be` · `make test-fe`; BE suite vài phút với `uv run pytest -n auto` (đo 256 s ngày 2026-09-27); vòng lặp local rút bằng `-m 'not slow'`.

---

## 10. Checklists

Khi làm task tương ứng, tick từng bước.

**API endpoint mới** (`backend/app/api/v1/*.py`):
- [ ] `response_model=ApiResponse[FooRead]` | status code đúng (POST→201, DELETE→204)
- [ ] `async def`, deps via `Depends`, service call (KHÔNG `db.execute` trong router)
- [ ] Authz: `Depends(require_permission(resource, action))` | service raise `AppException` subclass
- [ ] Soft-delete filter on user-facing queries | rate limit nếu user-facing mutation
- [ ] List → `paginated(items, total, page, per_page)` | integration test happy + 1 error path
- [ ] Docstring tiếng Việt (thành mô tả OpenAPI) | lỗi trong deps/router dùng `http_error(...)` có mã
- [ ] State transition → `AuditLogger.log()` + `NotificationService.notify_proposal_change()`/`create_notification()` cùng transaction
- [ ] Endpoint LIST mới: thêm một case vào `backend/tests/test_soft_delete_visibility.py` (xoá mềm 1 dòng, khẳng định nó biến mất)
- [ ] Endpoint KHÔNG gắn `require_permission`: khai lý do vào `UNGUARDED_BY_DESIGN` (`backend/tests/test_endpoint_guard_invariant.py`) — không khai thì CI đỏ
- [ ] Read path mới trả danh sách: cân nhắc thêm case vào `backend/tests/test_query_budget.py` (số query 1 dòng == N dòng)

**DB migration mới**:
- [ ] FK columns `index=True` | status/enum CHECK constraint | money `BigInteger`
- [ ] `DateTime(timezone=True)` | tránh reserved words | PK type consistent (`Integer`)
- [ ] `ON DELETE` explicit | naming `ix_<table>_<cols>` / `uq_*` / `ck_*`
- [ ] Partial index `WHERE deleted_at IS NULL` cho query filter | GIN cho JSONB
- [ ] `postgresql_concurrently=True` trong `autocommit_block()`, **gỡ index trước khi dựng**
  (`drop_index(..., if_exists=True)` như `007`/`012`): migrate chạy với `lock_timeout` 5s nên
  CONCURRENTLY có thể hỏng giữa chừng, để lại index INVALID mà `if_not_exists` sẽ bỏ qua
- [ ] `downgrade()` implement đầy đủ | pre-flight check existing data conforms
- [ ] Kiểm mốc FREEZE (`backend/alembic/BASELINE_FREEZE`): đã có env giữ data thật → chốt `frozen_at` + `sha256`, CẤM sửa/gộp `001`, chỉ tạo `002+` (§5)

**FE form mới**:
- [ ] `zod` schema | `useForm({ resolver: zodResolver(schema) })`
- [ ] `aria-invalid` cho a11y | inline error `{errors.field?.message}`
- [ ] Submit qua `useMutation` — lỗi tự toast (câu BE, hoặc `meta.errorMessage`), không cần cờ; form tự báo lỗi THAY toast thì `meta.skipGlobalError` / `skipGlobalErrorWhen`
- [ ] `dialog.confirm()` (KHÔNG `window.confirm()`)
- [ ] `isPending` disable submit | field-level server error: lỗi nghiệp vụ mang `details.field`, 422 Pydantic mang `details` = mảng `{loc, msg, type}`

**FE component mới**:
- [ ] Tailwind > inline `style` | `cn()` cho conditional class
- [ ] File: PascalCase component, kebab-case utility/hook
- [ ] Import barrel `@/features/<x>` (no deep paths) | no `as any`
- [ ] Function component (no class trừ ErrorBoundary) | ARIA labels + keyboard nav
- [ ] Custom hook extract logic > 30 LOC | skip `useMemo`/`useCallback` trừ khi profile cho thấy benefit

**Test**:
- [ ] Per-test DB rollback | BE `@pytest.mark.asyncio` | fixture `client_real_txn` cho HTTP test
- [ ] FE prefer `getByRole > getByLabelText > getByText > getByTestId`
- [ ] FE dựng `userEvent` qua `setupUser()` (`@/test/utils`, `delay: null`); test khoá quét `src/`
      dùng `walk`/`readSource`/`parseSource` của `@/test/source-files` (TE-21)
- [ ] Assert `error.code` không chỉ `status_code` | no skip/only trong merged code
- [ ] Security paths `@critical` tag (Playwright) → CI gate
- [x] ~~Coverage FE ratchet: tăng rõ → nâng threshold cùng PR; cấm hạ~~ — **cổng thật từ 2026-09-03**: job `coverage_ratchet` chạy `scripts/ci/check-coverage-ratchet.py` trên mọi MR, so ngưỡng FE (`vitest.config.ts`) và BE (`--cov-fail-under`) với nhánh đích và fail khi có số đi xuống. Ngưỡng vẫn theo quy ước sàn-thực-tế −3.

---

## 11. Boy-scout (trả-khi-đụng — audit 2026-07-14 Phase 3)

> Mục này giữ **quy tắc**, không giữ danh sách. Sổ nợ đầy đủ ở [`docs/tech-debt.md`](tech-debt.md)
> (bảng «Sổ nào ghi gì» ở §0 nói rõ chỗ nào ghi chỗ nào không); danh sách hàm/file cụ thể
> sống trong ratchet test, vì một danh sách chép tay trong docs không có cách nào tự biết là
> nó đã cũ.

Khi PR của bạn ĐỤNG các file/nhóm sau, trả món nợ tương ứng **trong cùng PR** (nhỏ) hoặc PR kế tiếp (to);
KHÔNG lập chiến dịch riêng:

- [ ] Sửa hàm >80 dòng → tách sub-function ngay trong PR đó [C-4]. **Danh sách sống ở [`backend/tests/test_function_size_ratchet.py`](../backend/tests/test_function_size_ratchet.py)**, không ở đây: mọi hàm >120 dòng phải có tên trong `DECLARED_LONG` kèm lý do, và trần số hàm >80 dòng chỉ được đi xuống. Độ phức tạp McCabe ≥20 bị ruff chặn (`C901`, `max-complexity = 19` ở `backend/pyproject.toml`, MA-63): hàm cũ còn vượt mang `# noqa: C901` kèm lý do. Bốn cái tên chép tay ở dòng này trước 2026-09-04 đều đã sai — 3 hàm phình thêm, `can_view_proposal_bulk` đã tách xong mà chưa ai gạch, còn 11 hàm to hơn thì không có tên. Kèm cảnh báo `radon cc -n D` (không chặn) ở job `backend_quality`.
- [x] ~~Đụng `skct_code_service`/`task_service` phần sinh mã → viết test race 2-connection thật thay assert-source-text~~ [T-3] — **trả 2026-09-03**: `test_skct_code_service.py` (khoá đúng cặp lĩnh vực-năm · nhả theo transaction · hai lần sinh song song ra hai số) + `test_task_code.py::test_two_concurrent_task_codes_never_collide`. Assert-source-text đã xoá.
- [x] ~~Đụng `AddTeamMemberDialog` / FM06 boundary / terminal-guard `REJECTED_AT_IMPLEMENTATION` → bù test gap~~ [T-6] — **trả 2026-09-03**: `AddTeamMemberDialog.test.tsx` (8) + `buildMemberTree.test.ts` (15) · `TaskFm06Form.test.tsx` + `test_task_dossier_workflow.py` · `test_report_review_service.py::test_rejected_at_implementation_is_terminal`.
- [ ] Đụng service còn với tay `_private` của service khác → đổi tên public + docstring hợp đồng [C-6]
- [ ] Đụng MR `chore(deps)` do job `deps_update` mở (lịch tuần, [`.gitlab/ci/dependencies.yml`](../.gitlab/ci/dependencies.yml)) → review ngay tuần đó, đừng để dồn: MR sau ghi đè nhánh MR trước [D-3]

---

## 12. Git, nhánh, release

**Nhánh = môi trường** — mapping cứng trong `.gitlab-ci.yml` (job `promotion_guard`) và `.gitlab/ci/`:

| Nhánh | Deploy env | Dùng khi |
|---|---|---|
| `dev` | *(không có env riêng)* | Làm việc thường ngày (nhánh mặc định) |
| `stage` | uat | Merge từ `dev` khi mở vòng UAT |
| `main` | production | Merge khi chốt bản production |

Luồng bắt buộc: `work-branch → dev → stage → main`; `promotion_guard` chặn mọi MR đi tắt. Tên nhánh
`stage` và tên môi trường `uat` cố ý không trùng nhau — thư mục config vẫn là
`infra/environments/uat/`. Nhánh `dev` chỉ chạy CI, KHÔNG deploy đi đâu (môi trường `develop` đã gỡ
2026-08-19).

**Pipeline (GitLab, từ 2026-08-19):** MR / push vào `dev` · `stage` · `main` → quality gate
(`.quality_build_rules`): BE `ruff` + `pyright` + `pytest -n auto` (sàn `--cov-fail-under`, đo 96% ngày
2026-09-30); FE `lint` + `typecheck` + `build` + `test:coverage`; `deps_audit_backend` (`pip-audit`) +
`deps_audit_frontend` (`pnpm audit --audit-level high`) là job riêng không ai `needs` (HT-21), chạy thêm
theo lịch tuần cùng `deps_update`; `secret_scan` (gitleaks trọn lịch sử); build image BE/FE → push **GitLab Container Registry** theo
SHA. Từ 2026-09-02 (HT-03) `backend_quality` chạy thêm round-trip Alembic (`upgrade → downgrade base` đếm
bảng còn sót `→ upgrade`) + `alembic check` (ORM ↔ DDL phải rỗng) + MinIO thật cho
`tests/integration/test_storage_minio_real.py`, và `.gitlab/ci/quality.yml` thêm `api_types_fresh`
(`api.gen.ts` phải khớp `openapi.json` dump từ app) + `e2e_critical` (Playwright `@critical`, seed demo, đỏ
nếu skip/thiếu spec; spec không tag chỉ informational — đỏ thì job VÀNG qua exit 42, TE-17). Nhánh `stage`/`main` chạy tiếp job deploy ở
`.gitlab/ci/deploy-stage.yml` · `deploy-production.yml`: SSH bằng khoá forced-command tới agent cài sẵn
**trên VM** (bản sao ở `infra/vm-agents/`) gọi `install-release` → `migrate-release` →
`activate-release <sha>`. `migrate-release` tự pg_dump rồi `alembic upgrade head` bằng image backend
của release, TRƯỚC khi bật code mới; hỏng thì release mới chưa bật. UAT chạy tự động trong
`deploy_stage`; production vẫn là một nút `deploy_production`, câu xác nhận báo release có migration
(`scripts/ci/check-migration-gate.sh`). Pipeline con sinh sẵn job thủ công `rollback_production` mang
sẵn SHA runtime trước đó — chỉ lùi code, không lùi schema. Hạ tầng chi tiết:
[deployment-plan.md §F.2](deployment-plan.md).

**Phát hành (SemVer, từ 2026-09-03 — TL-03):** phiên bản là `vX.Y.Z` và ba nơi phải khớp nhau —
`VERSION`, mục `## [X.Y.Z] - YYYY-MM-DD` trong [CHANGELOG.md](../CHANGELOG.md), và tag git. Trình tự:
sửa `VERSION` → đổi `## [Unreleased]` thành mục có số + mở `Unreleased` mới → `git tag vX.Y.Z` rồi push
tag. Pipeline tag chạy `release_guard` (`scripts/ci/check-release-tag.py`) — lệch một trong ba là ĐỎ, và
gắn thêm nhãn `:vX.Y.Z` cho image BE/FE. **Deploy vẫn ghim digest** (`...@sha256:…`), nhãn phiên bản chỉ
để đọc và để đối chiếu hai bản khi có sự cố; đừng deploy theo nhãn.

**Hai cổng chống-trôi khác** (cùng đợt): `coverage_ratchet` so ngưỡng coverage FE/BE của MR với nhánh
đích và ĐỎ khi có số đi xuống — hạ sàn là cách nhanh nhất để test đỏ lọt qua (dòng thừa trong
`coverage-baseline-reset.txt` cũng ĐỎ, không chỉ nhắc — TE-18); `docs_check` thêm
`check-makefile-docs.py` bắt mọi target `Makefile` phải có mặt trong README.

**Bốn việc theo LỊCH** (không chạy ở MR — mỗi job GitLab cần một schedule riêng trên nhánh `dev`):

| Job | Lịch gợi ý | Biến bật | Làm gì |
|---|---|---|---|
| `healthcheck` ([healthcheck.yml](../.gitlab/ci/healthcheck.yml)) | `*/20 * * * *` | `HEALTHCHECK_SCHEDULE=1` | uptime FE/BE + (khi có `HEALTHCHECK_DEEP_TOKEN_<ENV>`) `SELECT 1`, pool, đĩa |
| `deps_update` ([dependencies.yml](../.gitlab/ci/dependencies.yml)) | `0 6 * * 1` | `DEPS_UPDATE_SCHEDULE=1` | `uv lock --upgrade` + `pnpm update` rồi mở MR `chore(deps)` — thay Dependabot đã chết (PT-01) |
| `perf_k6` ([nightly.yml](../.gitlab/ci/nightly.yml)) | `0 1 * * *` (giờ VN) | `PERF_SCHEDULE=1` | dựng BE + seed `demo` trong job rồi chạy `perf/k6/api-read-path.js` (admin + member đọc danh sách/chi tiết/dashboard, kèm 200 kết nối SSE giữ suốt pha tải); vượt ngân sách p95 hoặc rớt kết nối SSE là đỏ |
| *(trên VM data, không phải GitLab)* | `30 3 * * 0` | — | `restore-drill-cron.sh` — runner không có đường SSH tới VM data nên việc này là cron trên máy đó (HT-05) |

**Gói có trần — xem lại MỖI QUÝ (PT-09).** `deps_update` dừng ở trần nên ba gói lõi BE không bao giờ
tự lên minor mới: `fastapi`, `alembic`, `sqlalchemy` (`backend/pyproject.toml`). Tuần đầu mỗi quý
(tháng 1 · 4 · 7 · 10), người trực release đọc changelog từ bản đang ghim tới bản mới nhất, nâng trần
trong MỘT MR riêng mỗi gói lớn, chạy đủ full suite BE + `alembic check` + đối chiếu `api.gen.ts` với
`openapi.json` dump từ app. Lượt đầu 2026-11-27: FastAPI 0.141 → 0.165, alembic 1.18 → 1.20 (không
đổi gì ở `api.gen.ts`, `alembic check` sạch). SQLAlchemy 2.1 là một đổi lớn — MR riêng, chưa làm.

`.github/` đã gỡ hẳn 2026-10-04 (job k6 cuối cùng sang `nightly.yml`); trước đó `deploy.yml` gỡ
2026-08-19 cùng `scripts/deploy/`, `dependabot.yml` gỡ 2026-09-03 (PT-01 — nó khai 5 ecosystem cho một
remote đã bỏ và vẫn đọc như đang chạy). Đọc pipeline thật ở `.gitlab-ci.yml` + `.gitlab/ci/`.

**Commit message — Conventional Commits:** `<type>(scope?): mô tả` — type đang dùng: `feat` · `fix` ·
`refactor` · `docs` · `style` · `chore` (+ `test` khi thuần test). Mô tả VI/EN đều được, đọc
`git log --oneline` phải hiểu ngay WHAT. KHÔNG force-push 3 nhánh môi trường.

**Cắt mốc release (thủ công, khi đáng kể):** bump [`VERSION`](../VERSION) (semver `0.x` — hiện chỉ là mốc
đánh dấu, chưa được build/tag nào tiêu thụ) + đổi mục `[Unreleased]` trong [CHANGELOG.md](../CHANGELOG.md)
thành `[x.y.z] - YYYY-MM-DD`, mở `[Unreleased]` mới. Chưa dùng git tag — nếu bắt đầu tag, cập nhật mục này.

---

## 13. Logging (ECS/Kibana)

- Log kỹ thuật: `logger.<mức>(msg, extra={"event.code": LogEvent.X, "ctx": {...}})` — mức theo
  luật ở [operations/elk-logging.md](operations/elk-logging.md); **cấm** email/họ tên/nội dung hồ sơ/token trong `ctx`;
  `event.duration` là NANÔ giây; KHÔNG bọc lời gọi log vào helper (`log.origin` sẽ trỏ sai chỗ —
  cần bọc thì `stacklevel=2`, ví dụ duy nhất trong repo: `_log_login_failed` ở `app/api/v1/auth.py`).
- `ctx` phẳng một cấp. Ngoại lệ duy nhất: một **bản đếm theo nhãn** (như `by_result` của import) được
  phép là dict lồng — Elasticsearch map `ctx` kiểu `flattened` nên vẫn tra được, và tách phẳng nó ra
  sẽ sinh khoá động, làm phình mapping.
- Dòng JSON ra ngoài có khoá **phẳng một cấp** (`"log.origin.file.name"`, `"ctx.job_id"`) —
  formatter tự bung mọi cây ECS, kể cả `ctx`. Elasticsearch gom dấu chấm lại khi index nên
  mapping `flattened` của `ctx` vẫn nhận đúng bản đếm lồng; đừng "sửa cho phẳng" ở chỗ gọi log.
- Mã sự kiện lấy từ `LogEvent` (`app/core/log_events.py`), không viết chuỗi trần —
  `tests/test_log_event_usage.py` khoá hai chiều: mã khai mà không có điểm gọi, hoặc điểm gọi viết
  chuỗi trần thay vì `LogEvent.<TÊN>`, đều đỏ.

---

## See also

- [AGENTS.md](../AGENTS.md) — operating manual tối giản cho AI agent (top rules + pointers).
- [system-architecture.md](system-architecture.md) — kiến trúc, vòng đời request, soft-delete matrix, jobs.
- [adr/](adr/) — decision rationale (WHY).

_Last updated: 2026-07-20 — thêm §12 Git, nhánh, release (quy ước trước đây chưa doc ở đâu). Cùng ngày: tạo mới, gộp CLAUDE.md cheat sheet + checklists + `docs/anti-patterns.md` (đã xoá)._
