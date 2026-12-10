---
sidebar_position: 1
sidebar_label: Module boundaries
---

# Module boundaries

## When to use this

Use these rules when you design or review a layered application in which HTTP handlers, business services, and data models run in one deployable. They help prevent boundary violations that make features difficult to test and change safely.

## Before you start

Treat each layer as an explicit boundary. Review the direction of every dependency, the owner of each decision, and the transaction boundary. These conventions do not require a microservices architecture or a separate repository layer. See the [modular monolith decision](../getting-started/modular-monolith-decision.md) for the architectural choice.

## Steps

Apply each rule as a yes-or-no review question. A “no” means the code crosses a boundary and needs correction or an explicit design decision.

| Rule | Yes-or-no review question | Reason |
|---|---|---|
| Handlers call services | Does each HTTP handler delegate data access and business work to a service? | Handlers should receive and validate requests, perform access checks, call services, and shape responses. Direct model queries or business rules in a handler couple HTTP code to persistence. |
| Services use application errors | Does each service raise an application-level error rather than an HTTP-specific exception? | A service should not depend on HTTP. An application error handler can map service errors to a consistent response. See the [API error contract](../how-to/api-error-contract.md). |
| Services do not commit | Does the session or request boundary own the transaction commit? | A service may change state and flush when it needs generated identifiers, but it must not commit. If later work fails after a mid-method commit, the earlier changes cannot roll back. |
| Service calls stay shallow | Does each service-to-service call avoid a long chain of delegation? | Deep chains hide orchestration and make behavior harder to follow. Move orchestration into an explicit workflow service or another clear boundary. |
| Services have focused responsibilities | Can a reviewer identify one main responsibility for each service without navigating a very large class? | Split a service when it accumulates unrelated work. A size threshold can prompt review, but it is a heuristic, not an automatic quality gate. |
| Presentation stays separate | Do response-formatting helpers avoid importing business services? | Keep model-to-read-schema conversion in presentation code. Generic response-envelope helpers should not become a route for service dependencies into presentation code. |
| Authorization has one owner | Does each authorization decision come from its designated shared policy or guard, rather than duplicated logic? | Duplicate permission checks can disagree and create inconsistent access decisions. Keep access policy separate from shared business-state guards. |

## Verify

During review, answer every table question with yes or no. Inspect imports, database calls, exception types, commits, and service call chains. Check that presentation helpers do not depend on business services and that authorization logic has one clear owner.

Code review and team conventions are the primary enforcement for these backend rules. The source decision reports that a search found no direct database queries in HTTP handlers at that time, but no test guarded that condition. Do not treat that result as a permanent guarantee. The general CI quality checks include linting, type checking, and tests; the source does not identify a dedicated CI rule for every boundary above. Frontend lint configuration does restrict some cross-feature imports, but it does not enforce these backend rules.

The application-level error handler converts application errors into HTTP responses. The request-scoped session boundary owns the commit, so service changes remain part of one unit of work. These mechanisms enforce key parts of the design in code; reviewers must still check the other rules.

## Notes and gotchas

Watch for these observable anti-patterns:

- A handler contains a database query such as `execute(select(...))`. Move the query behind a service call.
- A service raises an HTTP exception. The service now knows about transport details; raise an application-level error instead.
- A service calls `commit()` before its method ends. Later failures can leave partial state that rollback cannot undo.
- A request path passes through several services in sequence. The orchestration is hidden in a deep chain; make it explicit.
- One service mixes CRUD, workflow transitions, presentation, and unrelated helpers. The class has become difficult to navigate; split by responsibility.
- A presentation helper imports a business service. Presentation now depends on business logic and may create circular dependencies.
- Multiple modules implement the same permission decision. Their results can diverge; route the decision through one shared policy.
- An error-catching decorator converts service exceptions directly into HTTP exceptions. It bypasses the shared application-error flow; let application errors reach the central handler.

A stricter hexagonal or onion architecture adds explicit ports, adapters, and domain layers. The decision rejected that approach as unnecessary overhead for a single-deployable modular application. A repository layer was also rejected: services can own database queries directly, so an extra abstraction would add complexity without a demonstrated need. Domain-driven aggregates may be reconsidered if the system's scale requires them.

## Source

Rewritten and translated from `sti` document `docs/adr/0008-module-boundary-enforcement.md`. Supporting context came from `docs/code-standards.md`. Project module names, paths, audit history, file counts, and dated status were omitted.
