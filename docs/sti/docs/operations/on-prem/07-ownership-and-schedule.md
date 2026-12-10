# Quyền sở hữu và lịch triển khai

> Phần §16–§17 của [Kế hoạch hạ tầng on-prem](./README.md) (bản 1.4.01, 2026-08-10). Bối cảnh, trạng thái và cảnh báo Kong nằm ở [README.md](./README.md) — đọc trước khi thi hành phần này.

## 16. STI ownership and provider-neutral maintenance model

### 16.1 Ownership

| Responsibility | STI primary | STI reviewer | Product Owner | Authorized maintenance role |
| --- | --- | --- | --- | --- |
| Proxy/Nginx/certificates | Dev A for first month, then rotate | Dev B | Approves outage/risk policy | Consulted or executes a specifically approved runbook if in scope |
| GitLab/Registry/Runner | Dev B for first month, then rotate | Dev A | Owns change/approval evidence | Informed; no administration by default |
| PostgreSQL/MinIO/backup | Dev A | Dev B | Approves RPO/RTO and storage risk | Reviews/executes approved maintenance, health, backup, restore, or incident procedures |
| App deploy/migration | Releasing developer | Other developer | Approves Production release | Consulted only when data-service impact exists |
| Incident command | On-call STI developer | Other STI developer | Business communication/priority | Technical assistance within assigned services |
| Secrets/access review | Both STI developers, two-person | Company custodian | Confirms ownership/offboarding | Manages only individual assigned account; no platform-wide custody |

The labels Dev A/Dev B are roles, not permanent knowledge silos. Rotate primary duties monthly and after each quarterly restore drill. The maintenance provider may change; its replacement must be possible by disabling named accounts and handing the same company-owned runbooks to another authorized team.

The restricted site pack must also name an accountable owner and deputy for DNS/CA, network/firewall, hypervisor/VM console, storage/backup target, identity/HR offboarding, security escalation, and business communication. These are roles, not promises that one outside team is permanently available. If fewer than two qualified STI developers are available, Production changes freeze except an S1/S2 recovery. An emergency reviewer may be delegated only through a pre-approved written authority; the Product Owner records the exception, expiry, and post-change independent review.

### 16.2 Two-person rules

Require the second developer's review for:

- Production deploys and migrations;
- proxy/DNS/firewall/certificate changes;
- PostgreSQL/MinIO administrator changes and restores;
- backup retention/deletion changes;
- GitLab upgrades and security settings;
- break-glass use; and
- root/admin credential rotation.

GitLab CE may not technically enforce the Product Owner gate. The release/change record is therefore mandatory evidence until a stronger platform/process is adopted.

An authorized maintainer does not replace the required STI reviewer or Product Owner approval. Emergency work must still be recorded, reviewed afterward, and leave STI with the final configuration and recovery evidence.

The only exception is a pre-named alternate emergency reviewer/incident responder who has completed the same relevant competency, holds time-bounded individual access, is listed in the site pack with authority scope/expiry, and has rehearsed the path with the STI developers. A generic maintenance account never qualifies automatically. The Product Owner likewise needs a named business-approval deputy for absence; the deputy's authority and expiry are recorded. Rehearse this alternate path before relying on it, then complete an independent STI review as soon as two qualified developers are available.

### 16.3 Operating cadence

| Frequency | Tasks |
| --- | --- |
| Daily/automated | service health, certificate/renewal, backup age/result, disk, container restart, GitLab/Runner status |
| Weekly | review alerts/errors/capacity, verify off-host backup inventory, patch advisory triage, stale accounts/tokens, and review the monitored `ptsc-devops-full-check` result |
| Monthly | OS/Docker/GitLab/PostgreSQL patch window, image vulnerability review, rotate primary operator, capacity forecast, joint maintenance review where contracted |
| Quarterly | combined application-data restore, GitLab restore, proxy rebuild, access review, incident tabletop, RPO/RTO review; an authorized maintainer may participate without becoming the sole operator |
| On personnel change | immediate access/key/token review and rotation; verify two remaining operators can recover all services |

Every recurring task must have a runbook, expected duration, success criteria, failure escalation, primary, deputy, task/calendar ID, due date, blackout/holiday rule, and evidence location. Create the actual recurring tasks in the company-owned tracker before handover; a table in this document is not a running calendar.

## 17. Suggested implementation schedule

This is a realistic sequence for two developers; calendar duration depends on VM/DNS/certificate/backup procurement.

| Period | Outcome | Exit evidence |
| --- | --- | --- |
| Week 0 | Control regained | Complete inventory, two-admin access, and former credentials rotated or invalidated. Any exception has a named risk owner, compensating control, expiry, and recorded approval. |
| Week 1 | Proxy foundation | `STI-PROXY-01`, internal DNS, HTTPS, auto-renew dry run, route/firewall tests |
| Week 2 | GitLab platform | CE/Registry/Runner installed, backup tested, GitHub import/CI parity in progress |
| Week 3 | STI data services | PostgreSQL/Data Compose, new STI MinIO pinned by digest, roles/buckets, off-host backup jobs |
| Week 4 | Repository refactor | App-only Compose, split validators, GitLab CI, proxy configs, proxy-path smoke reviewed |
| Week 5 | UAT migration | STI data moved or confirmed empty, proxy routes live, real storage and business smoke pass |
| Week 6 | Soak/recovery | two releases, rollback, credential rotation, proxy failure test, combined restore drill, authorized-maintainer procedure test |
| Week 7+ | Production decision/cutover | signed readiness, maintenance window, monitored cutover |

Critical-path external dependencies are the proxy VM/IP, internal DNS ownership, automated certificate issuer, independent backup target, Data-VM storage, selected STI MinIO baseline, and maintenance-support agreement. Data Platform connectivity is not a dependency. Escalate real blockers immediately; code cannot compensate for missing infrastructure custody.
