# ADR-0007: Wrap sync CPU-bound calls trong `asyncio.to_thread`

- **Status:** Accepted
- **Date:** 2026-05-21 · **Đồng bộ code:** 2026-09-02
- **Deciders:** Tech lead (sau audit Sprint 2A — finding BE-H1)
- **Liên quan:** (audit nội bộ 2026-05-21 — report không còn trong repo) §BE-H1

## Context

FastAPI chạy **một worker uvicorn, một event loop** — ràng buộc cố ý của [ADR-0004](0004-modular-monolith.md) (SSE bus, rate limiter, APScheduler đều process-local). Toàn bộ request lifecycle (auth, DB queries, business logic, response) chia sẻ một event loop duy nhất.

Một số operations là **CPU-bound + sync** (không có async equivalent native trong Python):

- **bcrypt** (`bcrypt.hashpw`, `bcrypt.checkpw`): ~200ms mỗi call do iterations cost cao (intended for password hashing security)
- **zipfile parse** trong attachment magic-byte verification
- **JSON/SHA hash** trên large payloads (rare)

Khi gọi trực tiếp các API này từ `async def` route handler:

```python
@router.post("/login")
async def login(credentials: LoginRequest, db: AsyncSession = Depends(get_db)):
    user = await get_user_by_email(db, credentials.email)
    # ↓ Block event loop ~200ms — TOÀN BỘ requests khác phải đợi
    if not bcrypt.checkpw(credentials.password.encode(), user.hashed_password.encode()):
        raise HTTPException(401)
    ...
```

→ Trong khi `bcrypt.checkpw` chạy, **không request nào khác xử lý được**. Một slow client, một brute-force attempt, hoặc một burst của vài user concurrent login → loop stall, tất cả endpoint freeze.

slowapi rate limit 5/min không giúp: limit kích hoạt sau khi handler bắt đầu, không ngăn bcrypt chạy. Không có worker dự phòng để hấp thụ — 1 worker là ràng buộc kiến trúc, không phải hạ tầng.

**Discovery context:** Audit 2026-05-21 finding BE-H1. Local profiling cho thấy `bcrypt.checkpw` consistent 180-220ms với rounds=12.

## Decision

**Wrap mọi sync CPU-bound call trong `asyncio.to_thread`** khi gọi từ async context.

Python 3.13's `asyncio.to_thread(callable, *args)` offload sync call sang thread pool (default `ThreadPoolExecutor` size = `min(32, cpu_count + 4)`). Async function `await` thread completion mà không block event loop.

```python
# backend/app/core/security.py

import asyncio
import bcrypt


async def hash_password(plain_password: str) -> str:
    """Return bcrypt hash. Runs in threadpool to avoid blocking event loop."""

    def _hash() -> str:
        return bcrypt.hashpw(plain_password.encode(), bcrypt.gensalt(rounds=settings.bcrypt_rounds)).decode()

    return await asyncio.to_thread(_hash)


async def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Return True if plain matches hashed. Runs in threadpool."""
    return await asyncio.to_thread(
        bcrypt.checkpw, plain_password.encode(), hashed_password.encode()
    )
```

`BCRYPT_ROUNDS` mặc định 12; validator trong `config.py` từ chối `<12` ở mọi env trừ `ENVIRONMENT=test` (conftest hạ xuống 4 cho bộ test chạy nhanh) — đây là cách giữ A4 bị bác mà test vẫn nhanh.

Callers cần `await`:

```python
if not await verify_password(credentials.password, user.hashed_password):
    raise HTTPException(401)
```

## Scope

Pattern này áp dụng cho **sync CPU-bound** operations gọi từ async path:

| Operation | Estimated cost | Wrapped? |
|---|---|---|
| `bcrypt.hashpw` / `bcrypt.checkpw` | ~200ms | ✓ Yes ([security.py](../../backend/app/core/security.py)) |
| S3 SDK storage calls — `minio-py` (presign PUT/GET, `put_object`, `fput_object`, `stat_object`, `list_objects`, `remove_object`) | ~100-500ms (network + sync IO inside SDK) | ✓ Yes ([storage.py](../../backend/app/core/storage.py)) — mọi call qua `_run()` → `run_in_executor` trên executor RIÊNG 8 luồng, client có timeout 5 s nối / 60 s đọc (KT-46: dùng chung default executor thì MinIO treo là bcrypt hết luồng) |
| `msal` Auth Code + PKCE (network IO sync) | ~100-500ms | ✓ Yes ([sso_service.py](../../backend/app/services/sso_service.py), ADR-0012) — mỗi lượt HTTP có trần 15 s |
| `openpyxl` render xuất báo cáo `.xlsx` | 100ms – vài giây | ✓ Yes ([report_export_service.py](../../backend/app/services/report_export_service.py)) |
| `zipfile.is_zipfile(io.BytesIO(...))` | < 10ms | Optional (low cost, fine inline) |
| `json.dumps(huge_obj)` | < 50ms typical | Skip — micro-optimization |

**KHÔNG wrap:**
- Pure async libs (`asyncpg`, `httpx.AsyncClient`) — đã native async
- Synchronous I/O đã async equivalent — switch to async lib instead
- CPU work < 10ms — overhead của thread switch không worth it

## Alternatives Considered

### A1: Move login endpoint sang separate worker / process

- Pro: Isolate slow path
- Con: 1 worker là ràng buộc kiến trúc (ADR-0004); thêm tiến trình chỉ cho login không đáng

### A2: Switch bcrypt → argon2-cffi

- argon2-cffi cũng sync CPU-bound, không giải quyết
- argon2 native async không tồn tại

### A3: Pre-hash on FE, send hash to BE

- Security anti-pattern — server must verify, FE can't trust itself
- Rejected outright

### A4: Reduce bcrypt rounds (e.g. 10 instead of 12)

- ~50ms instead of 200ms but vẫn block
- Security tradeoff không chấp nhận (rounds=10 vulnerable to GPU brute-force trong vài tháng theo OWASP 2026)
- Rejected

## Consequences

**Positive:**
- Login flow không freeze toàn bộ traffic; concurrent users login independently
- Event loop tiếp tục serve other requests trong khi bcrypt computing
- Pattern reusable cho mọi sync CPU-bound case sau này
- Test suite không cần redesign (callers chỉ thêm `await`)

**Negative:**
- Thread pool có overhead (~1ms per switch) — acceptable cho 200ms operation
- Every caller phải `await` (breaking change từ sync API)
- Errors trong thread đôi khi khó debug hơn (stack trace có thread boundary)
- Tăng complexity nhỏ — developer phải nhớ rule "sync CPU-bound trong async = wrap"

**Mitigations:**
- Bảng anti-pattern ở [code-standards.md §1](../code-standards.md) ghi rule; AGENTS.md nhắc ở top rules
- Chưa có test đồng thời cho login (`test_login_concurrent.py` chưa viết); khi cần chứng minh, đo bằng k6 (`make perf`) hoặc thêm test

## References

- Python docs: [`asyncio.to_thread`](https://docs.python.org/3/library/asyncio-task.html#asyncio.to_thread)
- FastAPI docs: [Async/Await](https://fastapi.tiangolo.com/async/)
- ASGI spec: single event loop model
- Triển khai ban đầu 2026-05-21 (SHA gốc không còn sau khi viết lại lịch sử lúc chuyển GitLab); hiện trạng ở [`backend/app/core/security.py`](../../backend/app/core/security.py)
