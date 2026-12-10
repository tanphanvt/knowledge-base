# ADR-0011: Database schema rules (FK indexes, CHECK constraints, naming, types)

- **Status:** Accepted
- **Date:** 2026-05-21 · **Đồng bộ code:** 2026-09-02
- **Deciders:** Tech lead (sau audit DB findings DB-H1, DB-H2, DB-H3, DB-M2, et al.)
- **Liên quan:** (audit nội bộ 2026-05-21 — report không còn trong repo), [ADR-0002 Advisory Lock SKCT](./0002-advisory-lock-skct.md)

## Context

Audit 2026-05-21 phát hiện ~15 DB schema findings (5 HIGH + 12 MEDIUM + 10 LOW). Bản chất chung: **Postgres conventions không universal knowledge** — AI assistants + junior devs có defaults từ MySQL/MS SQL/etc dẫn đến drift.

Critical findings:

- **DB-H1**: ~30 FK columns chưa index. **Postgres không auto-index FKs** (unlike MySQL InnoDB, Oracle). Mọi parent UPDATE/DELETE → full table scan trên mỗi child. "List children by parent" query → full scan.
- **DB-H2**: PK type drift — mig 001 dùng `Integer`, mig 003 dùng `BigInteger`. FK join cost implicit cast.
- **DB-H3**: `proposals.status` `String(50)` không CHECK constraint — state machine (14 giá trị lúc audit, nay 18) enforced chỉ ở Python enum. Bad migration / manual UPDATE / future schema-naive code có thể insert `"DARFT"` silently.
- **DB-M2**: Column names `type`, `role` — Postgres reserved words, raw SQL needs double-quoting.
- **DB-M3**: `council_evaluations.total_score` Float khi sibling tables Integer — drift. Hiện trạng: bảng `council_evaluations` không còn trong baseline `001`; phiếu chấm nay ở `cs_evaluation_scorecards` / `tct_evaluation_scorecards`, `total_score` là `Integer`.
- **DB-M7**: `users.email` no case-handling — `Foo@PTSC.vn` ≠ `foo@ptsc.vn` insertable.
- **DB-M9**: `users.department_id` FK no `ON DELETE` clause — default NO ACTION inconsistent với `lead_department_id` SET NULL.
- **LOW L2**: `DateTime` không `timezone=True` ở vài model — TIMESTAMPTZ mọi nơi per AGENTS.md UTC ISO 8601.

## Decision

**Codify 8 schema rules. Apply to all current + future migrations.**

### Rule 1: Every FK column has an index

```python
# ✓ DO — ORM with index
class Proposal(Base):
    created_by: Mapped[int] = mapped_column(
        ForeignKey("users.id"),
        index=True,  # ← critical
        nullable=False,
    )

# OR in migration explicitly
op.create_index("ix_proposals_created_by", "proposals", ["created_by"])
```

Postgres `CREATE INDEX CONCURRENTLY` cho production safe (no table lock):

```python
def upgrade() -> None:
    with op.get_context().autocommit_block():
        op.create_index(
            "ix_<table>_<col>",
            "<table>",
            ["<col>"],
            postgresql_concurrently=True,
            if_not_exists=True,
        )
```

**Partial indexes for soft-delete:**
```python
op.create_index(
    "ix_proposals_status_active",
    "proposals",
    ["status"],
    postgresql_where="deleted_at IS NULL",  # only index active rows
)
```

**Composite indexes for common WHERE + ORDER BY:**
```python
# Detail view: WHERE proposal_id = ? ORDER BY changed_at DESC LIMIT 10
op.create_index(
    "ix_status_history_proposal_changed_at",
    "proposal_status_history",
    ["proposal_id", "changed_at"],
)
```

**GIN for JSONB:**
```python
op.execute("""
    CREATE INDEX ix_audit_logs_details_gin
    ON audit_logs USING GIN (details jsonb_path_ops)
""")
```

### Rule 2: Status / enum columns have CHECK constraint

```python
# ✓ DO
op.create_check_constraint(
    "ck_proposals_status",
    "proposals",
    "status IN ('DRAFT', 'SUBMITTED', 'FEASIBILITY_REVIEWING', ...)",
)
```

Or Postgres ENUM type:
```python
proposal_status = postgresql.ENUM(
    "DRAFT", "SUBMITTED", "FEASIBILITY_REVIEWING", ...,
    name="proposal_status",
)
proposal_status.create(op.get_bind())
op.alter_column("proposals", "status", type_=proposal_status, postgresql_using="status::proposal_status")
```

**Trade-off:** ENUM type stricter but ALTER TYPE ADD VALUE has migration tax. CHECK constraint more flexible. Project default: **CHECK constraint** unless DB-level type strictness critical.

Hiện trạng: baseline `001` mang **107 CHECK**; `ck_proposals_status` liệt kê đủ 18 trạng thái (`DRAFT` gỡ 2026-07-04 rồi nhận lại 2026-08-09 cùng chế độ nháp), `ck_tasks_status` 20.

**Pre-flight in migration:**
```python
def upgrade() -> None:
    # Verify existing data conforms BEFORE adding constraint
    bad = conn.execute(text(
        "SELECT DISTINCT status FROM proposals WHERE status NOT IN (...)"
    )).fetchall()
    if bad:
        raise RuntimeError(f"Cannot add CHECK — invalid values: {bad}")

    op.create_check_constraint(...)
```

### Rule 3: Soft-delete via mixin, partial index for active

```python
# app/models/base.py
class SoftDeleteMixin:
    deleted_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True, default=None
    )


# Usage
class Proposal(Base, TimestampMixin, SoftDeleteMixin):
    ...
```

Service queries filter:
```python
result = await db.execute(
    select(Proposal).where(Proposal.id == id, Proposal.deleted_at.is_(None))
)
```

Migration add partial index nếu query thường:
```python
op.create_index(
    "ix_<table>_active",
    "<table>",
    ["<filter_col>"],
    postgresql_where="deleted_at IS NULL",
)
```

**Categories (bảng chuẩn: [system-architecture.md §11](../system-architecture.md)):**
- **Soft delete:** bảng user-facing (proposals, tasks, users, departments/groups/councils, attachments, implementations + children cascade theo cha…). ⚠️ `groups` là satellite PK = FK của `departments`/`councils` — xoá mềm một Ban phải xoá mềm CẢ hàng `groups` cùng id, không thì tư cách vẫn sống.
- **Hard delete:** bảng tư cách RBAC v7 (`user_system_roles`, `user_group_roles`, `record_assignees`), history (`proposal_status_history`), audit (`audit_logs` — cron dọn theo retention), danh mục seed (`permissions`, `system_roles`, `group_types`, `group_roles`).

For soft-deleted users, active email uniqueness is enforced by
`uq_users_email_lower` on `LOWER(email) WHERE deleted_at IS NULL`; service code
stores email lowercase.

### Rule 4: Timestamps `TIMESTAMPTZ` always

```python
created_at: Mapped[datetime] = mapped_column(
    DateTime(timezone=True),  # ← always
    server_default=func.now(),
    nullable=False,
)
```

AGENTS.md API envelope rule: UTC ISO 8601 datetime. `DateTime` without `timezone=True` = TIMESTAMP (no tz) → ambiguous. Always use `timezone=True`.

### Rule 5: Money is `BigInteger` (VND as int)

```python
investment_vnd: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
saving_vnd_year: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
```

**Never `Float`/`Numeric` cho VND.** Precision loss + display formatting ambiguous. Backend stores integer VND; FE formats với `Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' })`.

### Rule 6: PK + FK type consistent — `Integer` is project standard

```python
id: Mapped[int] = mapped_column(Integer, primary_key=True)
parent_id: Mapped[int] = mapped_column(ForeignKey("parents.id"), index=True)
```

Internal app O(10⁴) records/year → `Integer` (int4) sufficient. **Don't mix với `BigInteger`** unless documented reason.

Hiện trạng: 70 PK `Integer`; ngoại lệ có chủ đích là `audit_logs.id` `BigInteger` (bảng append-only tăng nhanh nhất), PK **chuỗi mã** cho bảng danh mục (`permissions.code`, `group_types.code`…) và PK ghép ở bảng nối (`group_role_permissions`, `implementation_team_members`).

### Rule 7: Naming conventions

| Object | Pattern | Example |
|---|---|---|
| Table | plural snake_case | `proposals`, `cs_evaluation_rounds` |
| Column | snake_case | `created_by`, `lead_department_id` |
| PK | `id` | (always) |
| FK | `<referenced_table_singular>_id` | `proposal_id`, `user_id` |
| Boolean | `is_*`, `has_*`, `can_*` | `is_active`, `has_attachments` |
| Timestamp | `*_at` | `created_at`, `concluded_at` |
| Status | `status` (single col) OR `<phase>_status` | `status`, `evaluation_status` |
| JSON | descriptive | `details`, `result_quantitative` |
| Index | `ix_<table>_<col(s)>` | `ix_proposals_created_by` |
| Unique | `uq_<table>_<col>` | `uq_users_email_lower` |
| Check | `ck_<table>_<rule>` | `ck_proposals_status` |
| FK constraint | `fk_<table>_<col>_<ref>` | `fk_proposals_department_id_departments` |

**Avoid reserved words:** `type`, `role`, `user`, `order`, `group`, `level`, `mode`. Prefix với context: `notification_type`, `team_role`, etc.

### Rule 8: Explicit `ON DELETE` on every FK

```python
# ✓ DO
created_by: Mapped[int] = mapped_column(
    ForeignKey("users.id", ondelete="RESTRICT"),  # explicit
    nullable=False,
    index=True,
)

department_id: Mapped[int | None] = mapped_column(
    ForeignKey("departments.id", ondelete="SET NULL"),
    nullable=True,
    index=True,
)
```

**Semantic guide:**
- `RESTRICT` (default): prevent parent delete (audit trail, ownership) — e.g. `created_by`
- `SET NULL`: orphan child (acceptable) — e.g. `department_id` (user survives dept dissolution)
- `CASCADE`: child deleted with parent (component-of relationship) — e.g. `attachments.proposal_id`, `cs_evaluation_rounds.proposal_id`, `council_meeting_attachments.meeting_id`

Hiện trạng: **170/170** FK trong `app/models/` khai `ondelete` tường minh.

Attachment quota is serialized by a transaction-scoped advisory lock in the
service and guarded by the baseline trigger for direct inserts.

## Migration checklist (bản bắt buộc ở [code-standards.md §10](../code-standards.md))

Baseline `001` là bản squash và **FREEZE kể từ khi env đầu tiên giữ data thật** — từ đó chỉ thêm `002+`. Tính đến 2026-09-02 repo vẫn chỉ có `001` (mọi thay đổi schema tới nay fold thẳng vào baseline + `make reset-db`); mốc + hash ghim ở `backend/alembic/BASELINE_FREEZE`, `tests/test_baseline_freeze.py` chặn (KT-01 trả 2026-09-02). **Đã FREEZE từ 2026-10-15** — thay đổi schema từ đó là `002+`.

When add/alter column/table:

- [ ] FK column has `index=True` OR explicit `CREATE INDEX`
- [ ] Status/enum column has `CHECK constraint`
- [ ] Soft-delete via `SoftDeleteMixin` if user-facing
- [ ] Timestamps `DateTime(timezone=True)`
- [ ] Money columns `BigInteger`
- [ ] Reserved words avoided (or prefixed)
- [ ] PK type matches project standard (`Integer`)
- [ ] `ON DELETE` explicit on every FK
- [ ] Naming follows convention (table plural, FK `<ref>_id`, index `ix_*`, etc.)
- [ ] Partial index nếu query thường filter
- [ ] GIN index trên JSONB nếu query nội dung
- [ ] `CREATE INDEX CONCURRENTLY` trong `autocommit_block()`
- [ ] `downgrade()` implemented — CI `backend_quality` chạy round-trip `upgrade → downgrade base → upgrade` (đếm bảng còn sót) + `alembic check` mỗi MR (port 2026-09-02, HT-03)
- [ ] Pre-flight check existing data conforms to new constraints
- [ ] Migration filename match `upgrade()` actual behavior

## Alternatives Considered

### A1: Postgres ENUM types instead of CHECK constraints

- Pro: type-level constraint, queries can use enum type
- Con: ALTER TYPE ADD VALUE migration tax — irreversible, can't rename
- Decision: CHECK constraints (more flexible)
- Note: revisit if FE codegen could leverage ENUM types

### A2: Soft delete via separate `deleted_records` table (audit trail)

- Pro: clean separation of live + deleted data
- Con: query complexity (UNION ALL or trigger-based mirror)
- Rejected: `deleted_at` column pattern simpler for app scale

### A3: UUID primary keys

- Pro: distributed-friendly, no sequence contention
- Con: 16 bytes vs 4 bytes, no natural ordering for pagination
- Rejected: internal app, sequence performance fine

### A4: Repository pattern + DTOs (Cosmic Python style)

- Considered post-Sprint 1 cleanup (deleted dead `crud/` folder)
- Rejected — services own DB queries directly (less indirection)

## Consequences

**Positive:**
- Query performance predictable — FK lookups hit index
- Data integrity DB-enforced (state machine, ranges, FKs)
- Schema readable — naming + types consistent
- Migrations safer — checklist catches gotchas
- AI/junior dev có concrete rules to follow

**Negative:**
- Migration files longer (CHECK, partial index, GIN syntax)
- Pre-flight checks add migration runtime
- Some indexes unused if query patterns change — accept

**Mitigations:**
- Pre-squash Sprint 2A migrations 004 + 005 codified the pattern (FK indexes + CHECK)
- Pre-squash Sprint 2D + 2F migrations 006-008 extended it (renames, PK unification, schema cleanup)
- Checklist «thêm migration» ở [code-standards.md §10](../code-standards.md) enforce trong code review
- ADR-0011 (this doc) document rationale

## References

- Audit DB findings: DB-H1, DB-H2, DB-H3, DB-H4, DB-H5, DB-M1, DB-M2, DB-M3, DB-M5, DB-M7, DB-M9, DB-M11
- Historical context before squashing into baseline 001: Sprint 2A migrations 004 (CHECK), 005 (FK indexes); Sprint 2D migration 006 (renames), 007 (PK unification); Sprint 2F migration 008 (schema cleanup)
- Postgres docs: [Indexes](https://www.postgresql.org/docs/current/indexes.html), [CONCURRENTLY](https://www.postgresql.org/docs/current/sql-createindex.html#SQL-CREATEINDEX-CONCURRENTLY)
- SQLAlchemy 2.x docs: [Type Map](https://docs.sqlalchemy.org/en/20/orm/declarative_tables.html)
- [ADR-0002 Advisory Lock SKCT](./0002-advisory-lock-skct.md) — example of CHECK + advisory lock pattern
