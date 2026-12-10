---
sidebar_position: 9
sidebar_label: Contextual authorization
---

# Model contextual authorization

## When to use this

Use this design when people need permissions that depend on both their organizational position and their relationship to a specific record. It suits teams that need reviewers to verify access rules in one place.

## Before you start

Separate the question “What can this account do in the product?” from “Where does this person act?” and “Which record is this person assigned to?” These relationships have different owners and lifecycles. Do not model them as interchangeable roles.

## Steps

1. Define the global role for product-wide access. It determines which product areas an account can enter. Change it when the account’s broad product duties change. It is usually stable and is managed separately from organizational assignments.
2. Define the organization role for a person’s place and authority in an organization. It determines which organizational scope applies and what the person can do there. Change it when the person’s position or term changes. Its lifecycle follows the organization, not an individual record.
3. Define a record-level assignment for work on one record. It determines the person’s relationship and duties for that item. Add or remove it as the work begins or ends. It can change more often than a standing organizational role because each record has its own lifecycle.
4. Combine the three relationships at one authorization decision point. The application must supply the resource and action to that point. The decision point must resolve the applicable organization and record context, then allow access only when the required relationships match.
5. Put the required record context in the permission definition, not in an optional argument at each call site. If a permission requires a context and the system cannot determine one unambiguously, deny access. Do not treat an absent context as permission to proceed.
6. Test each relationship independently. Verify a case allowed by the global role, a case allowed by the organization role in its scope, and a case allowed by a record assignment for the correct record. Then remove or make the context ambiguous and verify that the request is denied.

A neutral example is a project review. A global role lets an account open the review area. An organization role lets its holder act for the assigned department. A record assignment lets a reviewer assess project P-17. A reviewer assigned to P-17 must not gain access to P-18, or to a different review phase for P-17, unless the matching context grants it.

## Verify

Use automated authorization tests that exercise the same decision point used by application requests. Keep one test for each relationship and one for missing or ambiguous context. Confirm that the tests fail if a relationship is absent, belongs to another scope, or targets another record. Review the decision logs for denied requests so operators can identify the failed relationship without weakening the rule.

## Notes and gotchas

One decision point matters because every access path must apply the same combination rules. If callers make separate decisions, one may omit a relationship or interpret missing context as a match. Central evaluation also gives reviewers one place to inspect, test, and trace authorization behavior.

Fail closed when context is missing or ambiguous. Open-by-default behavior turns uncertainty into access. A caller can forget to provide context and receive an incorrect allow, while a context-specific safeguard silently stops protecting the resource. A visible denial is safer and easier to investigate.

The rejected alternative was to keep one combined role model and add record assignments as a small patch. That approach leaves global permissions mixed with organizational identity. It also preserves the complexity of resolving those roles in different places. The separate relationships make ownership and lifecycle explicit, while one decision point combines them consistently.

This design has a trade-off: it introduces more concepts and relationships to understand. Keep each relationship narrow, and test the complete decision rule. Do not move policy into a database mechanism that the team cannot review and test with its normal application tools.

## Source

Rewritten and translated from `sti` document `docs/adr/0014-rbac-v7-hybrid.md`.
