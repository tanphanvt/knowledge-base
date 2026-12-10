# ADR-0008: Module boundary enforcement (Routers → Services → Models)

- **Status:** Accepted
- **Date:** 2026-05-21 · **Đồng bộ code:** 2026-09-02
- **Deciders:** Tech lead (sau audit findings BE-H2, BE-H5, BE-H6)
- **Liên quan:** (audit nội bộ 2026-05-21 — report không còn trong repo), [ADR-0004 Modular Monolith](0004-modular-monolith.md)

## Context

Project là **modular monolith** ([ADR-0004](0004-modular-monolith.md)) — không microservices, code organized theo layers trong cùng 1 deployable.

Layers (BE, hiện trạng):
```
HTTP Layer:     app/api/v1/*.py + packages proposals/, tasks/   (routers, request/response shape, cổng authz)
Service Layer:  app/services/*.py + proposal_workflow/          (business logic, transactions, workflow)
Presenters:     app/presenters/*.py                             (model → read schema)
Data Layer:     app/models/*.py                                 (ORM, schema)
Cross-cutting:  app/core/ (config, authz/, storage, limiter) · app/audit/ · app/jobs/
```

Audit 2026-05-21 phát hiện nhiều **boundary violations** đã tích lũy:

- **BE-H2**: 3 routers (`auth.py`, `admin.py`, `domains.py`) query DB trực tiếp bằng `db.execute(select(...))`
- **BE-H5**: 2 services (`attachment_service.py`, `proposal_cover_service.py`) tự `await db.commit()` mid-method
- **BE-H6**: `proposal_service.py` 1068 LOC — god class own CRUD + workflow + SKCT + helpers
- **BE-M1**: `app/api/utils.py` import services (`CsEvaluationService`, `TctEvaluationService`) cho presentation logic — circular concern
- **T1**: `@handle_proposal_errors` decorator catch service exceptions và re-raise `HTTPException` — bypass `AppException` flow

Bản chất chung: **layers leaky**. Khi không enforce, code review mỗi PR phải check boundary từ memory; junior dev + AI assistant dễ vi phạm.

## Decision

**Codify module boundary rules + enforce via convention + future linting:**

### Rule 1: Routers → Services (never Models directly)

Routers chỉ:
- Receive request, validate via Pydantic
- Authz check (`Depends(require_permission("resource:action"))` — RBAC v7, [ADR-0014](0014-rbac-v7-hybrid.md))
- Call service method
- Return service result via `ok()` / `paginated()` envelope

Routers KHÔNG:
- `db.execute(select(Model)...)` — call service instead
- `Model.query` (legacy v1) — không bao giờ
- Business logic, validation logic, audit logic

```python
# ✗ WRONG (auth.py before audit)
@router.post("/login")
async def login(creds: LoginRequest, db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(User).options(selectinload(User.roles)).where(User.email == creds.email)
    )
    user = result.scalar_one_or_none()
    ...

# ✓ CORRECT
@router.post("/login")
async def login(creds: LoginRequest, db: AsyncSession = Depends(get_db)):
    user = await get_user_by_email(db, creds.email)        # app/core/security.py
    ...
    user = await user_service.get_user_with_roles_eager(db, user.id)
```

### Rule 2: Services raise AppException, not HTTPException

Services là layer-agnostic — không biết gì về HTTP.

```python
# ✗ WRONG
async def get_proposal(self, db, proposal_id, actor):
    proposal = ...
    if proposal is None:
        raise HTTPException(404, "Not found")
    if not self._can_view(proposal, actor):
        raise HTTPException(403, "Forbidden")

# ✓ CORRECT
async def get_proposal(self, db, proposal_id, actor):
    proposal = ...
    if proposal is None:
        raise NotFoundError("proposal", proposal_id)
    if not self._can_view(proposal, actor):
        raise ProposalAccessDeniedError(proposal_id)
```

→ `app_exception_handler` ([main.py](../../backend/app/main.py)) convert thành HTTP response với `code`/`message`/`details` envelope. See [ADR-0009](0009-error-contract-appexception.md).

### Rule 3: Services don't commit (unit-of-work boundary at session)

Services manipulate state via session, flush để get IDs, nhưng **never commit**. Commit happens at `get_db()` yield boundary ([db/session.py](../../backend/app/db/session.py)).

```python
# ✗ WRONG (attachment_service.py before audit)
async def delete(self, db, attachment_id):
    attachment = await self._get_or_raise(db, attachment_id)
    attachment.deleted_at = func.now()
    await db.commit()  # ← Service shouldn't commit
    await storage_client.remove(attachment.storage_path)

# ✓ CORRECT
async def delete(self, db, attachment_id):
    attachment = await self._get_or_raise(db, attachment_id)
    attachment.deleted_at = func.now()
    await db.flush()  # Get changes visible to current session
    # No commit here — happens at get_db() yield exit
    # Xoá object storage best-effort ngay sau khi đánh dấu (nuốt lỗi + log) —
    # hiện trạng attachment_service.delete; chưa có job dọn mồ côi (ADR-0006)
```

Why: nếu service commits mid-method, code sau `commit()` không thể rollback nếu fails → partial state.

### Rule 4: Service-to-service calls — shallow, no deep chains

```
✓ OK:  router → ProposalWorkflowService.submit → AuditLogger.log + NotificationService.notify
✗ AVOID: router → A → B → C → D (4+ layer chain) — refactor
```

Khi chain dài, refactor sang explicit orchestration trong router hoặc một workflow service.

### Rule 5: Services single-responsibility — split nếu > 500 LOC

Per audit BE-H6, `proposal_service.py` (1068 LOC lúc audit) đã split thành:
- `proposal_service.py` — CRUD + read/list/history (~860 LOC, vẫn trên ngưỡng)
- `proposal_workflow_service.py` — compatibility facade 12 dòng giữ import path cũ
- `app/services/proposal_workflow/` — workflow transitions split theo responsibility:
  `intake.py`, `implementation.py`, `evaluations.py`, `recognition.py` (+ `base.py` guards/helpers)
- `skct_code_service.py` (68 LOC) — SKCT generation; advisory lock + sequence dùng chung với mã NV ở `_sequence_codes.py` ([ADR-0002](0002-advisory-lock-skct.md))

Heuristic, KHÔNG phải cổng CI: nếu phải scroll > 1 page để tìm method, split. Hiện còn 6 service vượt 500 LOC
(`group_admin_service.py` ~1200, `user_service.py` ~1000, `admin_department_service.py` ~900, `task_service.py` ~800,
`task_pending.py` ~780, `permission_service.py` ~690) — trả khi đụng.

### Rule 6: Presentation helpers ở `app/presenters/`, không `app/api/utils.py`

`api/utils.py` chỉ chứa stateless helpers (`ok`, `paginated`). Logic convert model → read schema nằm ở `app/presenters/` (`proposal_presenter`, `task_presenter`, `meeting_presenter`, `audit_presenter`, `effective_access_presenter`, `user_seats_presenter`) để `utils.py` không import services.

### Rule 7: Authz helpers không duplicate — quyết định quyền ở MỘT chỗ

- Quyết định quyền (ô quyền × vai trò × neo) là `authorize()` ở `app/core/authz/decision.py` ([ADR-0014](0014-rbac-v7-hybrid.md)); router gate bằng `require_permission`.
- Guard nghiệp vụ dùng chung của service (`assert_can_read_proposal`, `enforce_owner_or_admin`, `enforce_proposal_status`, `enforce_task_status`) ở `app/services/_authz.py` — services import từ đó, không chép lại.

## Enforcement

**Phase 1 (đang áp dụng):** Convention + code review. [code-standards.md](../code-standards.md) anti-patterns table list mọi rule rõ ràng.

**Phase 2 — hiện trạng 2026-09-02:**

- ✅ ESLint FE `no-restricted-imports` chặn import xuyên barrel `@/features/<x>` (`frontend/eslint.config.js`).
- ✅ Rule 1 hiện sạch: `grep -rn "db.execute(" backend/app/api/v1` trả 0 dòng — nhưng KHÔNG có test giữ (`test_no_db_query_in_routers.py` chưa viết).
- ❌ ruff custom rule / pre-commit hook: không làm (không có `.pre-commit-config.yaml`); cổng chất lượng là CI GitLab (`ruff` + `pyright` + `pytest`), không phải hook cục bộ.

**Phase 3 (chưa làm):** Module-level Python `__init__.py` exports để define public API per layer.

## Alternatives Considered

### A1: Hexagonal / Onion architecture

- Stricter: explicit ports + adapters + domain layer
- Overkill cho modular monolith (~270 route handler / 32 module router, vẫn một deployable)

### A2: Repository pattern (Sprint 1 cleanup deleted dead `crud/` folder)

- Audit Phase 2: `crud/` folder existed but unused
- Decision: services own DB queries trực tiếp (current pattern), không add repository layer

### A3: Domain-driven design with aggregates

- Heavy for a single-tenant internal app
- May revisit when scale demands

## Consequences

**Positive:**
- Each layer testable in isolation (services mockable in router tests; DB mockable in service tests)
- Refactor safe — internal feature changes don't ripple
- AI assistant + junior dev có rules concrete để follow
- Boundary violations grep-able (`db.execute` trong `api/v1/` = WRONG)

**Negative:**
- More files / smaller functions — initial cognitive load
- Service-to-service calls phải explicit (no shortcut from router)
- Some duplication initially (e.g. each service has `_get_or_raise` helper) — accept

**Mitigations:**
- ADR + AGENTS.md + checklists provide concrete examples
- Các đợt refactor 2026-05/06 đã đưa code về đúng pattern (không còn `db.execute` trong router, không còn `fail()`)
- Code review enforces

## References

- Audit findings: BE-H2 (routers), BE-H5 (services commit), BE-H6 (god class), BE-M1 (utils layering), BE-M8 (duplicate helpers), T1 (decorator)
- Đã trả: `proposal_workflow_service.py` + `skct_code_service.py` (2026-05); `user_service.get_user_with_roles_eager`, `admin_service.py`, `domain_service.py` (2026-06)
- Cosmic Python — architecture patterns (https://www.cosmicpython.com/)
