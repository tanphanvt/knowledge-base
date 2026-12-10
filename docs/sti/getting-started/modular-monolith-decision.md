---
sidebar_position: 2
sidebar_label: When a modular monolith fits
---

# When a modular monolith fits

## When to use this

Ask: does your system need strong transactions, a small team, and simple deployment more than independent service scaling? Use this decision when you must choose a deployable architecture for a growing application.

## Before you start

Compare transaction requirements, team capacity, deployment cost, and operational capacity. Do not use user count alone as the reason to split an application. A service split adds network calls and distributed failure modes, even when traffic remains modest.

This project began at about 100 users and later served about 500 users. These numbers describe this project's scale, not general thresholds. The architecture remained a modular monolith because increased user count did not remove its transaction needs or increase its small team and operating capacity.

## Steps

1. Identify operations that must succeed or fail together. In this project, a workflow state change, its notification, and its audit record had to commit atomically. One application process and one database transaction provided that guarantee directly.
2. Compare the team size with the work needed to deploy and operate separate services. This project had 1–3 developers. Four services would each need deployment, monitoring, and log aggregation, while every developer would need to understand several services.
3. Compare independent scaling benefits with the cost of distributed coordination. The original scale was about 100 users and about 1,000 proposals per year, with one database. That scale did not justify independent services. Splitting the workflow would require mechanisms such as a saga or an outbox to coordinate state changes, notifications, and audit records.
4. Check whether the team can operate the proposed architecture. A modular monolith deploys as one backend unit and keeps debugging and rollback simple. The team accepted that this design did not provide high availability. A deployment or restart could cause about 30–60 seconds of downtime.
5. Keep the application modular. Use explicit module boundaries, route database access through services, and keep business rules out of presentation code. See [module boundary rules](../conventions/module-boundaries.md). Keep API failures consistent through the [API error contract](../how-to/api-error-contract.md).

## Verify

Measure the system and review the decision when a signal reaches a threshold. These thresholds start a review; they do not automatically require microservices.

| Signal | Threshold | What to do |
| --- | --- | --- |
| User population | More than 10,000 users | Review workload and bottlenecks. Consider a split only if independent scaling or ownership solves a measured problem. |
| Proposal volume | More than 10,000 proposals per month | Measure database and API behavior. Review whether a module needs separate scaling. |
| API response time | p95 latency exceeds 2× the baseline measured after the first rollout | Find the cause and remove the one-worker constraint if it limits performance. Use [query observability](../how-to/postgresql-query-observability.mdx) to inspect database queries. |
| Database connection pool | The pool reaches its limit frequently | Measure connection use and review the worker and pool design. Do not add workers without replacing process-local coordination. |
| Availability requirement | The business requires zero-downtime deployments | Revisit the single-worker and deployment design. The current design accepts downtime during deploys and restarts. |
| Team size and coordination | More than 10 developers, with recurring merge conflicts | Review module ownership and boundaries. Split a service only when a clear boundary reduces coordination cost. |
| Tenant model | Each customer needs a separate instance or database | Reassess data isolation and deployment needs before selecting a service architecture. |
| Module requirements | A module needs a substantially different technology stack or independent scaling | Evaluate a separate service against transaction and operating costs. |

Review operational limits before considering microservices. In this project's design, the notification bus, rate limiter, and scheduled jobs depended on process-local state. Adding workers without changing those components could break coordination. The first step is shared coordination: move notifications to database signaling, use shared rate-limit storage, and run the scheduler separately. Then measure again.

## Notes and gotchas

The team gave up independent module deployment and scaling. It also accepted a single point of failure and no high availability. Module boundaries rely on conventions and code review, so they can weaken when reviewers miss violations. Keep routes from querying the database directly. Let services call other services only when needed, and avoid long call chains. The [module boundary rules](../conventions/module-boundaries.md) describe these controls.

The rejected alternative was microservices, such as separate proposal, evaluation, notification, and authentication services. It offered independent scaling and service ownership, but the team had no measured need for either. It would add network overhead, distributed transaction work, and operating cost. Event streaming was also unnecessary: the audit log already met the replay need, while a broker would add infrastructure and monitoring work. For related database operations, use the [schema checklist](../reference/postgresql-schema-checklist.md) and [backup and restore guidance](../operations/postgresql-backup-restore.mdx).

## Source

Rewritten and translated from `sti` document `docs/adr/0004-modular-monolith.md`. The user and proposal counts describe the project's scale. The source's deployment inventory, host names, and dated status are omitted.
