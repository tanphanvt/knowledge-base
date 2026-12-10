# Sequence — Chấm điểm 3 tiêu chí (CS/TCT) + Notification & Audit Pattern

> 2 vòng chấm: CS (cấp cơ sở) và TCT (cấp Tổng công ty). Mỗi proposal có thể có nhiều round (resubmit).
> Implementation: [`backend/app/services/cs_evaluation_service.py`](../../backend/app/services/cs_evaluation_service.py) + [`tct_evaluation_service.py`](../../backend/app/services/tct_evaluation_service.py).

## Vòng đời 1 round chấm điểm

```mermaid
sequenceDiagram
    autonumber
    actor ThuKy as thu_ky_hdsk
    actor UyVien as uy_vien_hdsk (N người)
    participant Router as POST /api/v1/proposals/{id}/start-cs-evaluation
    participant Proposal as proposal_service.start_cs_evaluation
    participant CsEval as cs_evaluation_service
    participant DB as Postgres
    participant Audit as AuditLogger
    participant Notify as NotificationService

    ThuKy->>Router: Mở vòng chấm CS
    Router->>Proposal: start_cs_evaluation(db, id, actor)
    Proposal->>Proposal: _enforce_role(CS_START_ROLES)
    Proposal->>Proposal: _enforce_status({REPORT_SECRETARY_REVIEWING})
    Proposal->>Proposal: proposal.status = "CS_EVALUATING"
    Proposal->>CsEval: start_round(db, proposal, actor)
    CsEval->>DB: get_latest_round → round_number = N
    CsEval->>DB: SELECT users WHERE role = uy_vien_hdsk → list evaluators
    CsEval->>DB: INSERT CsEvaluationRound(round_number=N+1, required=len(evaluators))
    CsEval-->>Proposal: new round
    Proposal->>DB: INSERT proposal_status_history
    Proposal->>Notify: notify_proposal_change("CS_EVALUATING")
    Notify->>DB: INSERT notifications (gửi evaluators)
    Proposal-->>Router: Proposal
    Router-->>ThuKy: 200 OK

    Note over UyVien,DB: Mỗi evaluator chấm phiếu của mình

    loop N ủy viên
        UyVien->>Router: POST /cs-evaluations/scorecards { scores }
        Router->>CsEval: submit_scorecard(round_id, evaluator, scores)
        CsEval->>CsEval: validate scores (novelty 0-30, effectiveness 0-40, applicability 0-30)
        CsEval->>DB: INSERT CsEvaluationScorecard
        CsEval->>DB: UPDATE round.submitted_evaluator_count += 1

        alt submitted == required
            CsEval->>CsEval: recompute_final_scores (trung bình)
            CsEval->>CsEval: classify_result → auto_outcome (CT|SK_CS|REJECTED)
            CsEval->>DB: UPDATE round.report_ready_at = now, auto_outcome=?, auto_rank=?
        end

        Router-->>UyVien: 200 OK
    end

    Note over ThuKy: Chỉ kết luận được khi report_ready_at != NULL

    ThuKy->>Router: POST /proposals/{id}/conclude-cs { comments }
    Router->>Proposal: conclude_cs(db, id, actor, comments)
    Proposal->>Proposal: _enforce_role(CS_CONCLUDE_ROLES)
    Proposal->>Proposal: _enforce_status({CS_EVALUATING})

    alt round.report_ready_at is NULL
        Proposal-->>Router: 400 ProposalStateError "Chưa đủ phiếu chấm"
    end

    alt outcome=REJECTED và comments rỗng
        Proposal-->>Router: 400 ValidationError "Bắt buộc nhập nhận xét"
    end

    Proposal->>Proposal: switch outcome
    Note over Proposal: CT → RECOGNIZED_CT_CS · SK_CS → RECOGNIZED_SK_CS · REJECTED → REJECTED_AT_CS (or REJECTED_AT_TCT cho vòng TCT)

    Proposal->>DB: UPDATE proposal.status + recognition_type
    Proposal->>DB: UPDATE round.concluded_at, concluded_by, conclusion_comment
    Proposal->>DB: INSERT proposal_status_history
    Proposal->>Audit: AuditLogger.log("proposal.cs_concluded", details)
    Audit->>DB: INSERT audit_log
    Proposal->>Notify: notify_proposal_change(new_status)
    Notify->>DB: INSERT notifications

    Note over DB: Tất cả INSERT cùng 1 AsyncSession transaction → commit atomic

    Proposal-->>Router: Proposal updated
    Router-->>ThuKy: 200 OK
```

## Notification & Audit Pattern (cross-cutting)

Quy ước trong codebase: **mọi state transition và mọi action có ý nghĩa nghiệp vụ phải ghi audit + notification trong CÙNG `AsyncSession`** để đảm bảo atomic.

```mermaid
sequenceDiagram
    participant Service as workflow service
    participant DB as AsyncSession
    participant Audit as AuditLogger
    participant Notify as NotificationService

    Service->>DB: UPDATE proposal SET status=? (chưa commit)
    Service->>DB: INSERT proposal_status_history (chưa commit)
    Service->>Audit: log(action, actor_id, resource_id, details)
    Audit->>DB: INSERT audit_log (chưa commit)
    Service->>Notify: notify_proposal_change(...)
    Notify->>DB: INSERT notifications (chưa commit)
    Service->>DB: flush() ✓
    Note over DB: Router-level get_db() sẽ commit() khi handler return
    Note over DB: Hoặc rollback() nếu exception → tất cả 4 INSERT rollback cùng nhau
```

**Anti-pattern (CẤM trong codebase):**

```python
# ❌ SAI: notification ở router → không cùng transaction với state change
@router.post("...")
async def my_endpoint(...):
    await service.do_thing(db, ...)
    await NotificationService.notify(db, ...)  # ❌
    return ok(...)
```

```python
# ✅ ĐÚNG: notification + audit nằm trong service method
class MyService:
    async def do_thing(self, db, ...):
        await db.execute(...)
        await AuditLogger.log(db, ...)         # ✅
        await NotificationService.notify(db, ...)  # ✅
```

## Auto-classify result (CS level)

`cs_evaluation_service._classify_result()` chuyển điểm trung bình thành outcome:

```
final_total_score = mean(scorecards.total_score)

if final_total_score >= 85   → SK_CS  (cấp cơ sở, đủ điều kiện xét TCT)
elif final_total_score >= 70 → CT     (Cải tiến — dừng ở cấp cơ sở)
elif final_total_score >= 50 → CT     (Cải tiến — rank thấp hơn)
else                          → REJECTED
```

Ngưỡng cụ thể nằm trong [`cs_evaluation_service.py`](../../backend/app/services/cs_evaluation_service.py); khi cần đổi, sửa cả `_classify_result()` và `auto_rank` mapping. Quyết định ngưỡng đến từ quy chế nội bộ HĐ SKCT — chưa có ADR riêng.

## Edge cases

| Tình huống | Xử lý |
|---|---|
| Evaluator submit phiếu trùng (cùng round_id, cùng evaluator_id) | Unique constraint → 409. Service catch + raise ValidationError "Bạn đã chấm rồi". |
| Evaluator rời khỏi role giữa chừng | Round vẫn chờ đủ `required_evaluator_count` từ thời điểm `start_round`. Snapshot, không re-evaluate. |
| Resubmit sau khi REJECTED_AT_CS | `resubmit()` reset `recognition_type=None`. Round CS cũ vẫn lưu trong history. Round mới được tạo khi vào lại `start_cs_evaluation`. |
| TCT round chỉ start khi `recognition_type=SK_CS` | `start_tct_evaluation` raise `ProposalStateError` nếu CT (recognition_type=CT) cố gắng lên TCT. |
| Conclude trước khi đủ phiếu | `report_ready_at is None` → raise `ProposalStateError`. UI nên ẩn nút "Kết luận". |
| Conclude với outcome=REJECTED không comment | `ValidationError` bắt buộc — không cho phép từ chối không lý do. |
