---
sidebar_position: 7
sidebar_label: Serialize per-key counters
---

# Serialize per-key counters

## When to use this

Use this design when concurrent requests must each receive a unique, gap-free sequence number within one key. A common example is an invoice number within each year. Requests for different years must not block each other.

## Before you start

This page describes a PostgreSQL design. Use a database transaction for each allocation, and keep the lock, counter read, counter update, and related record write in that transaction. The transaction owner must commit only after the allocation is ready. PostgreSQL advisory locks are not portable to other database engines.

Treat the counter row as application-managed state. Do not change it outside the allocation path. A missing counter starts at 1. If a fixed-width format has a maximum, check the limit while holding the lock.

## Steps

1. Define the counter identity. For an invoice series, use the pair `(series, year)`. Include every attribute that makes one counter distinct. Do not include values that vary per request.

2. Derive a stable 64-bit lock key from that identity. The source design hashes the parts with `blake2b` and converts 8 bytes to a signed integer. Use a namespace when different counter families share the same lock-key space. Keep the derivation deterministic across application processes. A collision can cause unrelated counters to wait, so use a collision-resistant hash; never treat a hash as a database uniqueness constraint.

3. Start the transaction, acquire the blocking transaction-scoped lock, then read and update the matching counter row:

   ```sql
   SELECT pg_advisory_xact_lock(:lock_key);

   SELECT sequence
   FROM invoice_sequences
   WHERE series = :series AND year = :year;

   -- If no row exists:
   INSERT INTO invoice_sequences (series, year, sequence)
   VALUES (:series, :year, 1);

   -- Otherwise, after checking the maximum:
   UPDATE invoice_sequences
   SET sequence = sequence + 1
   WHERE series = :series AND year = :year
   RETURNING sequence;
   ```

   The first allocation returns 1. Existing rows return the incremented value. Implement the missing-row and existing-row branches so they cannot race outside the lock.

4. Store the returned value on the invoice in the same transaction. Commit the transaction to release the lock. On rollback, PostgreSQL releases the lock and rolls back the counter change. Use `pg_advisory_xact_lock`, not a session-scoped advisory lock. A session lock can outlive the transaction and block later work when a pooled connection is reused.

5. Make allocation idempotent at the caller when the business operation can be retried. If an invoice already has its number, do not allocate another one. This rule avoids consuming extra numbers during a repeated request.

## Verify

Run a concurrent integration test with two real database connections. Make both requests allocate from the same initially empty `(series, year)` counter at the same time. Assert that they receive 1 and 2, in either order, and that both invoices persist with different numbers. Also assert that the counter ends at 2. The test must fail if the lock is removed or keyed by request rather than counter identity. Then run concurrent allocations for different years and confirm they can proceed independently.

A sequential unit test does not prove serialization. Use PostgreSQL for this test because the lock function is PostgreSQL-specific. The source decision records a concurrency test with separate connections; adapt that pattern to your invoice model and transaction boundaries.

## Notes and gotchas

| Option | Under contention | Cost |
| --- | --- | --- |
| `SELECT ... FOR UPDATE` on a counter row | Requests wait on the locked row until transaction end. | Standard SQL, but the row lock lasts through the transaction. Long transactions increase waits. Lock ordering can also cause deadlocks. |
| Atomic upsert | The database increments atomically; callers contend on the conflicting row. | Concise and avoids a manual lock. A separate maximum check or other business invariant may not be covered by the upsert. |
| `pg_advisory_xact_lock` | Only callers with the same derived key wait. Blocking calls proceed after the holder commits or rolls back. | PostgreSQL-specific. It adds key-derivation logic, and the transaction must include every counter operation. |

The transaction-scoped advisory lock was chosen to isolate contention by counter identity and avoid Python retry loops. The blocking call waits for its turn. The `xact` variant releases automatically on commit or rollback, so it does not leak across pooled sessions.

This design does not protect against code that updates the counter without taking the same lock. It does not protect against duplicate invoice writes that bypass a unique constraint, manual counter edits, or incorrect key derivation. Add a database uniqueness constraint for the invoice identity and number. A 64-bit hash collision can serialize unrelated counters; it must not cause duplicate values if each counter row and invoice constraint are correct. This is not a general distributed lock for other databases.

For related database design rules, see the [PostgreSQL schema checklist](../reference/postgresql-schema-checklist.md). Review [module boundaries](../conventions/module-boundaries.md) to keep transaction ownership clear.

## Source

Rewritten and translated from `sti` documents `docs/adr/0002-advisory-lock-skct.md` and `docs/diagrams/sequence-skct-generation.md`. Project-specific business names and identifiers were replaced with a per-year invoice example. The source does not define an invoice schema; the SQL table and column names here are neutral placeholders.
