# Sequence — SKCT Code Generation

> Sinh khi owner nộp kế hoạch triển khai (`POST /api/v1/implementations/{id}/plan/submit` → `approve_implementation` nội bộ, FEASIBILITY_APPROVED → IMPLEMENTING).
> Implementation: [`backend/app/services/skct_code_service.py::SkctCodeService.generate`](../../backend/app/services/skct_code_service.py).

## Tại sao dùng advisory lock thay vì `SELECT FOR UPDATE`?

`SELECT FOR UPDATE` giữ row lock đến cuối transaction → có thể block các transaction khác đang cùng đọc/ghi `skct_sequences` cho **các lĩnh vực khác** (vì query không scope hoàn hảo). `pg_advisory_xact_lock` (blocking) là application-level lock, key derive từ `(domain_code, year)` → chỉ block đồng nghiệp đang sinh SKCT cho **cùng lĩnh vực + cùng year**. Caller chờ holder commit rồi proceed (không retry).

## Flow

```mermaid
sequenceDiagram
    autonumber
    actor Owner as Tác giả (owner)
    participant Router as POST /api/v1/implementations/{id}/plan/submit
    participant Service as implementation_plan_service.submit_plan
    participant SKCT as skct_code_service.generate
    participant PG as PostgreSQL
    participant ImplSvc as _ensure_implementation_record
    participant Notify as NotificationService

    Owner->>Router: Nộp kế hoạch triển khai
    Router->>Service: submit_plan(db, proposal_id, actor)
    Service->>Service: validate kế hoạch + owner check
    Service->>Service: approve_implementation(skip_actor_check=True)
    Service->>Service: _enforce_status({FEASIBILITY_APPROVED})
    Service->>Service: proposal.status = "IMPLEMENTING"

    alt skct_code chưa có
        Service->>SKCT: generate(db, proposal)
        SKCT->>SKCT: lock_key = blake2b(domain_code, year) → int64
        SKCT->>PG: SELECT pg_advisory_xact_lock(:lock_key)
        Note over SKCT,PG: blocking — chờ holder commit rồi proceed (không retry)
        SKCT->>PG: SELECT * FROM skct_sequences WHERE domain=? AND year=?
        alt sequence chưa tồn tại
            SKCT->>PG: INSERT skct_sequences(domain, year, sequence=1)
        else đã tồn tại
            alt sequence >= 999
                SKCT-->>Service: raise SKCTGenerationError (đạt giới hạn NNN)
            end
            SKCT->>PG: UPDATE skct_sequences SET sequence = sequence + 1
        end
        SKCT-->>Service: "{domain}-{YY}-{NNN}"
        Service->>Service: proposal.skct_code = generated
    end

    Service->>ImplSvc: _ensure_implementation_record(idempotent)
    ImplSvc->>PG: SELECT Implementation WHERE proposal_id=?
    alt chưa tồn tại
        ImplSvc->>PG: INSERT Implementation(progress=0, started_at=now)
    else đã tồn tại (soft-deleted)
        ImplSvc->>PG: UPDATE deleted_at = NULL, started_at = now (nếu null)
    end

    Service->>PG: INSERT proposal_status_history
    Service->>Notify: notify_proposal_change("IMPLEMENTING")
    Notify->>PG: INSERT notifications (multi-recipient)
    Service-->>Router: Proposal with skct_code
    Router-->>Owner: 200 OK + proposal envelope
```

## Edge cases

| Tình huống | Xử lý |
|---|---|
| 2 actor nộp kế hoạch đồng thời cùng domain+year | 1 acquire lock, 1 chờ (blocking) rồi proceed. Sequence không bị duplicate. |
| Sequence ≥ 999 cuối năm | `SKCTGenerationError` với message "Đã đạt giới hạn SKCT cho {domain}/{year}". Cần escalation nghiệp vụ. |
| Re-approve proposal đã có `skct_code` | Skip generation (chỉ generate khi `skct_code is None`). |
| Implementation record bị soft-delete trước đó | Restore `deleted_at = None` thay vì tạo mới. |
| Domain bị xoá sau khi approve | Code fallback: `"OTH"`. Không raise. |

## Format mã

```
{LĨNH_VỰC}-{YY}-{NNN}
    │        │    │
    │        │    └── Sequence (3 chữ số, padded)
    │        └── Year suffix (2 chữ số)
    └── Mã Lĩnh vực của hồ sơ (proposal.domain.code — danh mục ở link dưới)

Ví dụ: OPR-26-001
```

Danh mục mã Lĩnh vực: [features/domains.md §2](../features/domains.md).
