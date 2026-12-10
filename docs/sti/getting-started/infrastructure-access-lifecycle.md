---
sidebar_position: 3
sidebar_label: Infrastructure access lifecycle
---

# Infrastructure access lifecycle

This page states recommendations, not verified controls.

## When to use this

Use this guidance when an organization plans infrastructure access for employees or approved support teams. It helps teams define custody, grants, reviews, and credential changes across a person's access lifecycle.

## Before you start

Treat infrastructure access as a company responsibility. Before granting access, identify the business owner, the approved support scope, and the people who approve and review grants. Keep secrets out of documents, tickets, email, and chat. Use an organization-controlled encrypted vault with individual accounts and audit history. A personal vault is not a suitable custody model: the organization cannot reliably preserve access, continuity, or audit evidence when its owner leaves or loses access.

This is a conditional target-state plan. Adopt each recommendation only after the organization approves its roles, recovery process, and support agreement. Do not treat this page as evidence that any control already exists.

## Steps

1. **Assign company custody.** Recommend that the company own the vault and its recovery process. Name primary and deputy custodians. Require two-person custody for recovery material where the risk warrants it. Keep service credentials separate from human credentials, and scope each service identity to its own function. Record ownership and review evidence, never secret values.

2. **Use named identities.** Recommend one individual account for each person. Do not use shared human accounts or shared administrator passwords. A named identity lets an audit connect an action to the person who performed it. Keep a company-controlled break-glass process separate from routine access, and record each use for review.

3. **Grant the minimum role.** Define access by support role and task. Start external maintainers with read-only observation. Grant only the systems and actions approved for that role. If a request asks for read-only access, grant read-only access; do not add write or administrator rights for convenience. Make elevated access temporary, approved, and recorded, then remove it when the task ends.

4. **Review lifecycle changes.** Recommend a joiner, mover, and leaver review. Each review should answer one question:
   - **Joiner:** What access does this person need for the approved duties?
   - **Mover:** Which old grants must change or end because the person's duties changed?
   - **Leaver:** Which identities, sessions, keys, and secrets must be revoked or rotated now?

   Record the decision, approver, scope, and completion evidence. Recheck access after role changes and at a defined interval.

5. **Rotate credentials after departure.** When a person leaves, recommend prompt removal of named access and rotation of credentials that the person knew, controlled, or could recover. Also rotate credentials when custody cannot be proven. Plan the order, confirm a rollback path and a second administrator session, invalidate old credentials, and test dependent services. Record the date and result, not the secret.

## Verify

Before accepting the process, check that each grant has a named owner, approved scope, and review evidence. Confirm that a read-only request produces no write grant. Confirm that a departure review records revoked access and completed credential rotation, where applicable. Test that custodians can recover the vault through the independent recovery procedure.

## Notes and gotchas

Access can outlive the person when teams fail to remove accounts, sessions, keys, or credentials after a departure or role change. Shared accounts make this harder to detect because audit records do not identify the person. Personal vault custody creates a continuity risk if the individual becomes unavailable. A broad administrator grant can exceed the approved task and expose unrelated systems. Keep routine access narrow, make elevation temporary, and review the evidence after each lifecycle change.

## Source

Rewritten as recommendations from sections 6.2–6.4 of `sti` document `docs/operations/on-prem/03-build-phases.md`. The requested section 25.8 was not present in the readable source file, so this page does not attribute additional requirements to it.
