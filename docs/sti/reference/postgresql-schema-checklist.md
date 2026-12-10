---
sidebar_position: 1
sidebar_label: PostgreSQL schema checklist
---

# PostgreSQL schema checklist

## When to use this

Use this reference when you design a schema or review a database migration. It helps teams prevent performance drift and keep integrity rules in the database.

## Before you start

Apply these rules to new tables and migrations. Check existing data before adding constraints. Replace `<table>` and `<column>` with your schema names.

## Schema rules

### Indexes and constraints

| Rule | Reason |
| --- | --- |
| Add an index for every foreign-key column. | PostgreSQL does not create these indexes automatically. Parent updates or deletes and child lookups can otherwise scan the child table. |
| Add a `CHECK` constraint to every status or enum-like column. | Application enums alone cannot stop invalid values from manual SQL or other code. A database constraint protects the state machine. |
| Use a partial index for frequent queries that exclude soft-deleted rows. | It keeps inactive rows out of the index and supports the active-row query pattern. |
| Use a composite index for common filter-and-sort queries. Put the equality filter column before the ordering column. | The index can support the query pattern without scanning and sorting all matching rows. |
| Consider a GIN index for JSONB content queries. Use `jsonb_path_ops` only when its supported query operations match the application. | Without a suitable index, JSONB content searches can scan rows. The operator class limits which searches the index supports. |
| Check existing values before adding a constraint. Stop the migration if invalid values exist. | A pre-flight check exposes data that would violate the new rule instead of failing later during constraint creation. |

### Types, timestamps, and names

| Rule | Reason |
| --- | --- |
| Use `DateTime(timezone=True)` for timestamps. Store and expose UTC ISO 8601 values. | A timestamp without a time zone is ambiguous and can shift when systems interpret it differently. |
| Store VND as integer units in `BigInteger`. Never use `Float` or `Numeric` for money. | Floating-point values can lose precision, and fractional VND values do not match the intended representation. |
| Keep primary-key and foreign-key types consistent. Use `Integer` as the default for internal application identifiers unless a documented scale requirement needs another type. | Mixed types can require implicit casts in joins and create schema drift. |
| Use plural `snake_case` table names and `snake_case` columns. Name the primary key `id`; name a foreign key `<referenced_table_singular>_id`. | Consistent names make relationships and schema changes easier to read. |
| Name booleans `is_*`, `has_*`, or `can_*`; timestamps `*_at`; status fields `status` or `<phase>_status`. Give JSON columns descriptive names. | Names communicate the meaning and role of each field. |
| Name indexes `ix_<table>_<columns>`, unique constraints `uq_<table>_<columns>`, checks `ck_<table>_<rule>`, and foreign keys `fk_<table>_<column>_<reference>`. | Predictable constraint names simplify review and migration operations. |
| Avoid reserved or ambiguous words such as `type`, `role`, `user`, `order`, `group`, `level`, and `mode`. Add context, such as `notification_type`. | Raw SQL may require double quotes around these identifiers, which increases mistakes and reduces readability. |

### Deletion behavior

| Rule | Reason |
| --- | --- |
| Declare `ON DELETE` explicitly for every foreign key. Choose `RESTRICT` when a parent must remain, `SET NULL` when an orphan is valid, and `CASCADE` when the child belongs to the parent. | An implicit default can produce inconsistent behavior. Explicit actions document lifecycle rules and prevent accidental data loss. |
| Use a nullable `deleted_at` field for soft deletion of user-facing records. Filter soft-deleted records from normal service queries. | The application can hide records without removing their history or references. |
| Hard-delete association, history, audit, and seed records only when their lifecycle requires it. Define retention for audit data. | Soft deletion is not appropriate for every record; retention and relationship rules determine whether removal is permanent. |
| Enforce active-only email uniqueness with a unique index on `LOWER(email)` filtered by `deleted_at IS NULL`, when the application uses this pattern. Normalize email values in service code. | Case-only differences should not create duplicate active identities, while deleted records can release an address. |

## Migration checks

- [ ] Every foreign-key column has an index, including indexes for common composite queries.
- [ ] Status values have a database constraint; existing rows pass the pre-flight check.
- [ ] Timestamp, money, and key types follow the rules above.
- [ ] Every foreign key has an explicit deletion action.
- [ ] Soft-delete queries and their partial indexes match the actual filters.
- [ ] JSONB indexes match the operators used by the application.
- [ ] Implement `downgrade()`, check the upgrade/downgrade round trip, and confirm the migration filename matches its `upgrade()` behavior.
- [ ] For a large table, create an index concurrently inside the migration framework's autocommit block. This avoids blocking writes during index creation. `TODO(owner): verify against current PostgreSQL documentation`.

## Notes and gotchas

A PostgreSQL `ENUM` gives a database-level type, but adding values creates migration costs and can be difficult to reverse or rename. Prefer a `CHECK` constraint for flexibility. Choose `ENUM` only when strict database-level typing justifies that cost.

A separate deleted-records table adds query complexity, such as unions or trigger-based mirroring. A `deleted_at` column is simpler for typical application use. UUID keys support distributed generation, but use more storage than 4-byte integer keys and provide no natural pagination order. Use integer sequences for internal applications unless requirements say otherwise. A repository-and-DTO layer was rejected because services can own queries with less indirection.

Check deployment behavior before applying a migration that changes a live table. For backup and restore practices, see [PostgreSQL backup and restore](../operations/postgresql-backup-restore.mdx). For query performance checks, see [PostgreSQL query observability](../how-to/postgresql-query-observability.mdx).

## Source

Rewritten and translated from `sti` document `docs/adr/0011-db-schema-rules.md`. For project background, see [About STI](../getting-started/about-sti.md).
