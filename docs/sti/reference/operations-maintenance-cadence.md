---
sidebar_position: 2
sidebar_label: Maintenance cadence
---

# Maintenance cadence

These thresholds are starting points, not standards. Re-measure them against your environment and approved service targets before use.

Use this calendar to turn routine operations into assigned work. Record each check in a company-owned tracker with evidence, a named primary owner, and a backup owner. A check without evidence and an owner will not happen. These rows describe recommendations, not controls verified in a live environment. For incident handling, see [first response to an incident](../operations/incident-first-response.mdx); for restore planning, see [PostgreSQL backup and restore](../operations/postgresql-backup-restore.mdx).

| Check | Cadence | Threshold | Owner | Action on failure |
| --- | --- | --- | --- | --- |
| Review service, proxy, database, object-storage, certificate, and backup monitoring | Daily | Any failed health check, service, or backup job; backup age must remain within approved RPO | Operations owner | Open an incident for service failure or a missed RPO; restore backup protection. |
| Review alerts, failed system units, backup completion and off-host verification, and source-control runner state | Daily | Backup artifact exists off-host and verifies; no unresolved critical alert | Operations owner | Assign an incident or remediation task and record evidence. |
| Review disk-space and inode use on relevant mounts | Weekly; review daily at high use | Starting bands: below 70% normal; 70–79% warning; 80–89% high; 90–94% critical; 95% or more emergency | Capacity owner | Forecast exhaustion; at 80% schedule expansion; at 90% freeze non-essential writes and releases; at 95% use incident control. |
| Review capacity growth, security events, runner queues, cleanup previews, stale alerts, and time synchronization | Weekly | Queue or duration above baseline for 3 checks; storage exhaustion forecast within 2 times procurement lead time | Operations and security owners | Assign an owner and due date; investigate the trend before it becomes an outage. |
| Review patches, versions, dependencies, inactive accounts, and documentation drift; sample database and object-storage recovery | Monthly | Record current and target versions; review security results; oldest acceptable verified off-host backup is the approved RPO | Maintenance owner | Defer only with a risk owner and expiry date; repair or test the newest valid backup. |
| Restore the application, database, and object storage in isolation; test source-control restore, proxy rebuild, certificate renewal, access, and failover | Quarterly | Each restore and rebuild must pass; backup age must meet approved RPO | Recovery and access owners | Treat production readiness as conditional until the failure is remediated. |
| Review operating-system, application, database, and object-storage lifecycle; architecture, risks, RPO/RTO, assets, and emergency contacts | Once a year | Record an explicit accept, replace, or upgrade decision; management approves RPO/RTO | Service owner | Assign a funded plan or document an approved risk decision. |

The capacity bands apply to both disk space and inode utilization. They are initial thresholds, not fixed limits. Re-measure them after 3 months of trend data and adjust them to reflect growth, recovery needs, and procurement lead time. The source does not give a universal backup-age number. The team must set the RPO, then treat that approved RPO as the maximum age for the latest verified off-host backup.

Thresholds for other signals also need local baselines. Alert when database connections pass 70% of the approved limit, then escalate at 85%. Alert when a certificate has fewer than 30, 14, or 7 days remaining. Investigate runner queue or duration increases that persist for 3 checks. Alert when storage may run out within twice the procurement lead time. These are starting points from the design, not validated service objectives.

Monthly and quarterly recovery checks must use isolated targets. Do not treat a local backup file as proof of recoverability. Record the result, evidence location, owner, and next action for every check. A failed check needs a remediation owner and date; an exception needs a risk owner and expiry date.

## Source

Rewritten from the maintenance section of `sti` document `docs/operations/on-prem/11-runbooks.md`, section 27. The source is a target-state design, so this page presents its items as recommendations, not verified controls.
