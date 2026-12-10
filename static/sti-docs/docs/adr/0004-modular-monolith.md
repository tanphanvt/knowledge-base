# ADR-0004: Modular monolith thay vì microservices

- **Status:** Accepted
- **Date:** 2026-04-08 · **Đồng bộ code:** 2026-09-02
- **Deciders:** Tech lead

## Context

> Bối cảnh tại thời điểm quyết định (2026-04-08). Quy mô và hạ tầng thật đã đổi — xem mục
> **Cập nhật 2026-08-04** ở cuối file; quyết định không đổi.

App quản lý vòng đời sáng kiến nội bộ PTSC. Yêu cầu:

- Bản chạy được end-to-end trong vài tháng.
- Hạ tầng lúc đó là free tier (Vercel + Render + Supabase) → low budget. *(Nay: self-host Docker Compose
  + Nginx trên server nội bộ — [ADR-0013](0013-minio-self-host-storage.md), [deployment-plan.md](../deployment-plan.md).)*
- Team nhỏ (~1-3 dev).
- Single tenant (1 công ty dùng).
- ~7 user roles, ~13 workflow states, ~21 DB models (số lúc đó; hiện trạng ở mục Cập nhật).

Quyết định: kiến trúc gì?

## Decision

**Modular monolith** — 1 FastAPI app duy nhất với layer rõ ràng (cây thật ở `backend/app/`):

```
backend/app/
├── api/v1/            # thin HTTP handlers (+ packages proposals/, tasks/); deps.py (auth/authz), utils.py (envelope)
├── services/          # business logic, 1 service / domain; proposal_workflow/ tách theo giai đoạn
├── presenters/        # dựng payload đọc cho FE (read-model), không chứa luật nghiệp vụ
├── models/            # SQLAlchemy ORM
├── schemas/           # Pydantic
├── core/              # config, security, authz/ (RBAC v7), read_scope, exceptions, constants
└── audit/ jobs/ db/   # audit logger · APScheduler jobs · engine/session
```

Boundary rules (đầy đủ ở [code-standards.md §1](../code-standards.md) và [ADR-0008](0008-module-boundary-enforcement.md)):

- Routers KHÔNG query DB trực tiếp → qua service.
- Services KHÔNG raise `HTTPException` → raise `AppException`/`WorkflowError`; `app_exception_handler` ở `backend/app/main.py` đổi sang envelope ([ADR-0009](0009-error-contract-appexception.md)).
- Services có thể gọi nhau (vd `implementation_plan_service → proposal_service`) nhưng tránh chain `A→B→C→D`.
- Mọi query trên user-facing table phải `.where(deleted_at.is_(None))`.

## Alternatives considered

### A. Microservices (proposal-service, evaluation-service, notification-service, auth-service)

- ✅ Scale independently.
- ✅ Team có thể own service riêng.
- ❌ Bối cảnh 2026-04: KHÔNG có lý do scale độc lập (1 db, ~100 user, ~1000 proposal/năm).
- ❌ Network overhead, distributed transaction (vd: state transition + notification + audit log phải atomic — microservices phải dùng saga/outbox).
- ❌ Operational cost: 4 service × deploy + monitoring + log aggregation.
- ❌ Team nhỏ → mỗi dev phải hiểu nhiều service.

### B. Event-driven (Kafka / Redis Stream)

- ✅ Decoupled, replay-able event log.
- ❌ Overengineering. Audit log đã đủ để replay.
- ❌ Infrastructure cost (broker + consumer monitoring).

### C. Modular monolith (CHOSEN)

- ✅ 1 process → atomic transaction "free" (state change + notify + audit cùng commit).
- ✅ Deploy 1 unit → debug + rollback đơn giản.
- ✅ Module boundary enforced bằng convention + code review, không bằng network.
- ❌ Khi cần scale, phải refactor (nhưng yagni — chưa cần).
- ❌ Single point of failure (mitigated by stateless app + Docker `restart: unless-stopped`; đánh đổi còn lại là **không HA** — deploy/restart = downtime ~30-60s).

## Consequences

### Tích cực

- Transaction guarantees: notification + audit log cùng business mutation. Không bao giờ có "đã chuyển trạng thái nhưng quên notify".
- Local dev: `make dev-local` (Postgres + MinIO trong Docker, `uvicorn --reload` trên host) → xong.
- Test integration: pytest + 1 Postgres → đủ (`ptsc_test` clone theo từng worker xdist).

### Tiêu cực

- Module có thể "rò rỉ" nếu code review không strict (vd router gọi DB trực tiếp). Mitigated by convention + code review + bảng anti-pattern ở [code-standards](../code-standards.md); chưa có lint rule ranh giới ([ADR-0008](0008-module-boundary-enforcement.md)).
- Nếu quy mô vượt các ngưỡng ở §Re-evaluate, phải refactor sang microservices hoặc service-mesh — nhưng đó là good problem to have.

### Implementation pointers

- Toàn bộ backend: [`backend/app/`](../../backend/app/)
- Module boundary doc: [docs/code-standards.md](../code-standards.md)
- Deploy unit: modular-monolith backend container plus frontend container via `infra/docker/<env>/docker-compose.yml`; no microservices.

## Re-evaluate when

- User > 10k hoặc proposal > 10k/tháng.
- Cần multi-tenant thật (mỗi công ty một instance) → cân nhắc database-per-tenant. *(2026-08-28 đã quyết
  NGƯỢC lại cho nhu cầu «Chi nhánh»: một phạm vi duy nhất — [ADR-0017](0017-go-multi-tenant-chi-nhanh.md).)*
- Team > 10 dev và conflict merge thường xuyên.
- Một module cần stack/scale khác hẳn (vd ML scoring cho proposal).

---

## Cập nhật 2026-08-04 — quy mô thật là ~500 user, quyết định KHÔNG đổi

Context gốc ở trên viết cho ~100 user. Quy mô go-live thực tế là **~500 user toàn Tổng công ty**
(triển khai theo đợt: CQTCT → 5 Chi nhánh; từ 2026-08-28 hai đợt đi chung một luồng —
[ADR-0017](0017-go-multi-tenant-chi-nhanh.md)), và độ phức tạp nghiệp vụ đã tăng đáng kể so với
2026-04: RBAC v7 với **2 vai trò hệ thống + 29 cặp vai trò nhóm + tư cách theo hồ sơ** thay vì ~7 role
([ADR-0014](0014-rbac-v7-hybrid.md)), **18 trạng thái Ý tưởng + 20 trạng thái Nhiệm vụ KHCN** thay vì ~13.
Quyết định modular monolith vẫn giữ, vì ba lý do gốc đều không bị 5× user làm lung lay:

1. **Tải vẫn I/O-bound, không phải compute-bound.** ~500 tài khoản ⇒ ước 50-80 phiên hoạt động đồng
   thời lúc cao điểm. Một tiến trình FastAPI async thừa sức; chỗ CPU-bound duy nhất (bcrypt) đã đẩy
   sang threadpool ([ADR-0007](0007-async-cpu-bound-threadpool.md)).
2. **Lý do mạnh nhất của monolith ở đây là transaction, không phải hiệu năng.** Mỗi workflow
   transition phải ghi *state + notification + audit log* **atomic**. Tách service ở quy mô này chỉ
   đổi một `COMMIT` lấy saga/outbox + đối soát — thêm hạng mục sai, không thêm năng lực.
3. **Team vẫn 1-3 dev.** Chi phí vận hành nhiều service không có ai gánh.

**Nhưng phải kèm 3 ràng buộc, không được bỏ:**

- **1 worker là bắt buộc**, không phải mặc định tình cờ: notification bus (SSE), rate limiter và cron
  APScheduler đều process-local — thêm worker là hỏng cả ba, âm thầm.
  Xem [system-architecture §13.1](../system-architecture.md).
- **Sizing tối thiểu 4 vCPU / 8 GB / 80 GB SSD** cho một VPS chạy đủ backend + frontend + Postgres +
  MinIO ([deployment-plan §A.4](../deployment-plan.md)).
- **Chấp nhận không HA**: deploy/restart = downtime ~30-60s → lên lịch ngoài giờ làm việc.

**Ngưỡng vận hành buộc xem lại (đo, đừng đoán)** — bổ sung cho danh sách trên: p95 latency API tăng
quá 2× baseline đo cuối Đợt 1 · pool DB (30 connection từ 2026-09-03, trước đó 10) chạm trần thường xuyên · nghiệp vụ yêu cầu
zero-downtime. Cả ba đều dẫn tới cùng một việc: bỏ ràng buộc 1 worker (bus → Postgres
`LISTEN/NOTIFY`, rate limiter → storage dùng chung, scheduler → tiến trình riêng) — **trước khi**
nghĩ tới microservices.
