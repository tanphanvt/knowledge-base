---
sidebar_position: 4
sidebar_label: Offload synchronous work
---

# Offload synchronous work in async Python

## When to use this

Use this pattern when synchronous work inside an `async` request handler makes unrelated requests slow or unresponsive. It applies when profiling shows that the event loop waits during a synchronous call.

## Before you start

Know whether the operation is CPU-bound or I/O-bound, and measure its duration under realistic concurrent load. A single-worker deployment is the context behind this design, not a general deployment rule. See the [modular monolith decision](../getting-started/modular-monolith-decision.md) for that architecture context.

A synchronous call runs on the event-loop thread until it returns. While it runs, the loop cannot schedule other coroutines or advance other request tasks. One expensive call can therefore delay every request that shares the loop, even when those requests are waiting on unrelated work.

## Steps

1. **Confirm the symptom.** Look for broad latency spikes or brief freezes across endpoints when a synchronous operation runs. A slow endpoint alone does not prove event-loop blocking.
2. **Measure the operation.** Profile the suspected call and compare its runtime with the latency spike. The source measured `bcrypt.checkpw` at 180–220 ms with 12 rounds. Use your own measurement; do not assume that range applies to your environment.
3. **Choose a fix.** For a synchronous operation that must remain in the request flow, run it in a worker thread and await the result. For work that does not need to finish before the response, move it out of the request path. Choose the second option when the product can accept deferred processing; it avoids making request completion wait for the work. Use a managed background worker or queue when the work needs durable delivery or retry behavior.
4. **Offload the synchronous call.** `asyncio.to_thread` submits a callable to the default thread pool and returns an awaitable. The event loop can serve other tasks while the thread runs.

```python
import asyncio
import bcrypt

async def verify_password(plain: str, hashed: str) -> bool:
    return await asyncio.to_thread(
        bcrypt.checkpw, plain.encode(), hashed.encode()
    )
```

5. **Await it at the call site.** Keep the request flow asynchronous while the thread performs the synchronous call.

```python
if not await verify_password(password, user.hashed_password):
    raise HTTPException(401)
```

## Verify

Measure endpoint latency while the operation runs alongside other requests. The expected result is that unrelated requests continue to make progress instead of stalling for the full synchronous call duration. Also measure pool wait time and saturation under concurrent load; the source does not define a queue limit or a full-pool rejection policy.

## Notes and gotchas

Thread offloading protects event-loop responsiveness. It does not make CPU-bound Python work faster. Threads share the process, and CPU-heavy work still competes for processor time. Use threads when the operation is synchronous and blocking, especially for I/O waits inside a synchronous library. For substantial CPU-bound work, move it to a process or external worker if parallel CPU execution is required. The source does not specify that alternative's deployment design.

Pure asynchronous libraries do not need thread offloading. Use native async APIs such as `asyncpg` or `httpx.AsyncClient`. Replace synchronous I/O with an async library when one is available. Very short CPU work, such as a ZIP check under 10 ms in the source, can stay inline when thread-switch overhead would outweigh the benefit. The source also lists large JSON serialization as a case to skip because typical cost is under 50 ms; measure before applying that estimate elsewhere.

The source gives the default `ThreadPoolExecutor` size as `min(32, cpu_count + 4)`. It does not state a queue capacity or what the pool does when full. Do not treat the worker count as an application-level concurrency limit. The source separately describes an 8-thread executor for synchronous storage I/O, to prevent a stalled storage call from consuming the default pool's threads. That is an implementation example, not a universal pool size.

The rejected alternative was to pre-hash passwords in the frontend. The server must verify credentials, and it cannot trust a value produced by an untrusted client. Switching from `bcrypt` to another synchronous CPU-bound hash does not remove event-loop blocking. Reducing bcrypt rounds also leaves the call synchronous and weakens password-hash security.

## Source

Rewritten and translated from `sti` document `docs/adr/0007-async-cpu-bound-threadpool.md`.
