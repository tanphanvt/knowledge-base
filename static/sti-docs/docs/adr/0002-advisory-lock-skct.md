# ADR-0002: `pg_advisory_xact_lock` (blocking) cho SKCT sinh mã

- **Status:** Accepted
- **Date:** 2026-04-18 · **Đồng bộ code:** 2026-09-02
- **Deciders:** Backend lead

## Context

SKCT code format: `{domain}-{YY}-{NNN}` (tiền tố là mã Lĩnh vực; xem [sequence-skct-generation.md](../diagrams/sequence-skct-generation.md)). Sinh lần đầu khi hồ sơ vào `IMPLEMENTING` — `approve_implementation()` (nộp KH triển khai) hoặc `start_fast_track_implementation()` (đi tắt) — và có cửa dự phòng khi chốt vòng CS với kết luận `CT`/`SK_CS` (`proposal_workflow/evaluations.py`); cả ba đều idempotent (`if proposal.skct_code is None`). Mỗi `(domain_code, year)` có 1 counter trong `skct_sequences.sequence`, max 999.

Vấn đề: nếu 2 user phê duyệt đồng thời 2 proposal cùng domain + cùng year, không có lock thì cả 2 đọc `sequence = 5`, increment thành 6, → cả 2 lưu cùng mã `{domain}-{YY}-006` → unique constraint vi phạm hoặc duplicate mã.

## Decision

Dùng `pg_advisory_xact_lock(key)` (**blocking**) với key derive từ `blake2b(domain_code, year) → int64 signed`. Caller đồng thời chờ holder commit rồi proceed (không retry).

> **Lịch sử (P2-1):** ban đầu dùng `pg_try_advisory_xact_lock` + retry tối đa 3 lần; đã chuyển sang blocking để bỏ retry loop và đảm bảo thứ tự sinh sequence tuần tự — caller chờ holder release thay vì retry near-instant.

## Alternatives considered

### A. `SELECT ... FOR UPDATE` trên `skct_sequences` row

- ✅ Standard SQL, không cần PG-specific feature.
- ❌ Giữ row lock đến khi transaction commit → block các transaction khác đang INSERT vào `skct_sequences` (vd row mới cho lĩnh vực khác, year khác).
- ❌ Nếu transaction approve_implementation chứa nhiều bước (sinh notification, audit log), lock được giữ lâu → contention.
- ❌ Nếu deadlock với transaction khác cũng đang `SELECT FOR UPDATE` ở thứ tự khác, một transaction phải rollback toàn bộ.

### B. `INSERT ... ON CONFLICT (domain, year) DO UPDATE SET sequence = sequence + 1 RETURNING sequence`

- ✅ Atomic, không cần lock thủ công.
- ❌ Nếu cần check trước (vd `sequence >= 999`) thì atomic invariant không bao quát được — phải có thêm trigger hoặc lock.
- ❌ Logic phân tán giữa SQL upsert + business validation Python — khó test.

### C. `pg_advisory_xact_lock` (blocking, CHOSEN)

- ✅ Application-level lock — chỉ block những transaction cùng key (cùng domain + year).
- ✅ Blocking → caller chờ holder release rồi proceed, không cần retry logic ở Python.
- ✅ Lock tự release khi transaction commit/rollback (`xact_` variant) — không leak.
- ✅ Key derive deterministic + collision-resistant (blake2b 64-bit).
- ❌ PG-specific. Nếu migrate sang DB khác phải viết lại.

## Consequences

### Tích cực

- Throughput tốt cho approve song song khác lĩnh vực hoặc khác year (không bao giờ block nhau).
- Lock leak impossible — auto-release.
- Không retry loop → code đơn giản, thứ tự sinh sequence tuần tự.

### Tiêu cực

- Tăng coupling với PostgreSQL. Migrate sang MySQL/SQLite phải viết lại (vd dùng app-level distributed lock như Redis).
- Race 2 connection thật được khoá bằng test từ 2026-09-03 (nợ [T-3] ở [code-standards §11](../code-standards.md) đã trả): `tests/test_skct_code_service.py::test_two_concurrent_generates_never_hand_out_the_same_number` và `tests/test_task_code.py::test_two_concurrent_task_codes_never_collide`.

### Implementation pointers

- Service: [`backend/app/services/skct_code_service.py::SkctCodeService.generate`](../../backend/app/services/skct_code_service.py) (có tham số `year=` cho backfill) — gọi từ `proposal_workflow/implementation.py`, `intake.py` (đi tắt) và `evaluations.py` (dự phòng khi chốt CS).
- Khung dùng chung: [`backend/app/services/_sequence_codes.py`](../../backend/app/services/_sequence_codes.py) — `stable_advisory_lock_key(*parts)` (blake2b 8 byte → int64 có dấu) + `bump_yearly_sequence()` giữ lock, tăng counter, chặn trần 999. Khung này cũng cấp **mã Nhiệm vụ `{PREFIX}-{YY}-{NNN}`** (tiền tố = `code_prefix` của nhóm ngành, counter theo `(work_category, year)` trong `task_sequences`; namespace `task-code`, sinh ở `submit_task`, không sinh lúc lưu nháp).
- Lock: blocking (`pg_advisory_xact_lock`) — không retry.
- Diagram: [docs/diagrams/sequence-skct-generation.md](../diagrams/sequence-skct-generation.md)

## Re-evaluate when

- Sequence chạm 999 thường xuyên → cần đổi format hoặc reset chu kỳ.
- Contention cao khiến caller chờ blocking lâu → cân nhắc sharding sequence hoặc hàng đợi.
- Migrate khỏi PostgreSQL.
