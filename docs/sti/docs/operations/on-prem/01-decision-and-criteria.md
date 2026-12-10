# Quyết định và tiêu chí nghiệm thu

> Phần §1–§2 của [Kế hoạch hạ tầng on-prem](./README.md) (bản 1.4.01, 2026-08-10). Bối cảnh, trạng thái và cảnh báo Kong nằm ở [README.md](./README.md) — đọc trước khi thi hành phần này.

## 1. Executive decision

The target architecture is feasible for the current PTSC STI modular monolith, but the repository **cannot be deployed unchanged** to the revised five-VM topology.

The application itself already supports:

- an external PostgreSQL URL;
- separate internal and browser-facing S3-compatible endpoints;
- environment-specific frontend images;
- Nginx in front of application containers;
- immutable image references, migrations, smoke checks, release metadata, and application-image rollback; and
- one backend worker, which is currently required by the in-process scheduler, rate limiter, and SSE notification bus.

The current deployment tooling still assumes that PostgreSQL and MinIO run beside the application on every UAT/Production host. Before Production, the team must split application-host and data-host responsibilities, migrate GitHub Actions/GHCR to GitLab CI/Registry, implement object-storage backup, and add monitoring from outside each monitored host.

The accepted storage decision is:

1. Deploy a **separate, STI-owned MinIO Community instance** on `STI-DATA-01` for STI attachments.
2. Do not connect it to the Data Platform now. There is no current shared bucket, account, network route, replication job, object flow, database link, or operational dependency between the two systems.
3. Use the known-good MinIO design and operational lessons from the internal Data Platform only as a compatibility reference. Select and test an STI baseline through the normal maintenance review process, but keep STI images, volumes, root credentials, policies, backups, and service accounts separate.
4. Treat the archived software as an explicitly accepted risk. The upstream repository was archived on 2026-04-25 and states that it is no longer maintained.
5. Record and mirror STI's exact server and client images by digest; never use `latest` and never upgrade them directly in Production.
6. Keep the STI storage boundary S3-compatible so a future approved exchange can be added without sharing a filesystem or administrator credential.
7. Maintain an exit plan to another S3-compatible service when a security, compliance, support, or compatibility trigger is reached.

The routing decision is equally explicit: **a separate `STI-PROXY-01` VM is the only PTSC user-facing reverse proxy and TLS termination point.** It uses the distribution-supported Nginx package and Git-reviewed configuration, automatically renews centrally managed certificate lineages, and forwards to the other internal VMs over the protected server network using HTTP. Stage, Production, Data, GitLab, and Registry do not each maintain a user-facing certificate or route. Nginx Proxy Manager and Kong are not installed, configured, backed up, monitored, or included in any firewall rule on `STI-PROXY-01`. *(Correction 2026-09-03, HT-08: the sentence that previously stood here — "A search of the tracked source and authoritative deployment files found no active Kong dependency" — was wrong. Kong is a service in the UAT compose and a hard requirement of the production deploy pipeline; see the correction note at the top of this document.)*

The DNS decision separates lifecycle from location. Existing OS hostnames remain node identities for SSH, monitoring, PTR, and asset records. Stable service records identify capabilities such as UAT app, Production app, database, object storage, source control, and Registry; web service records target the central Proxy or a future VIP. Existing user URLs remain compatibility aliases until measured use reaches zero and a reviewed retirement completes. A service can therefore move to another VM without renaming the VM or changing every client.

DNS itself does not use HTTP or HTTPS; DNS resolves names. In this plan, “internal DNS uses HTTP” means that private upstream names resolve to private addresses and Nginx-to-service traffic uses HTTP. Only PTSC user-facing hostnames on the proxy use HTTPS. None of these VMs needs to be exposed to the public internet.

“Everything goes through the proxy” applies to web/API/object/GitLab/Registry HTTP(S) traffic. PostgreSQL and administrative SSH are not HTTP protocols and should not be tunneled through Nginx; they remain private, source-restricted native connections. PTSC users never connect to those ports.

An authorized maintenance team may be assigned bounded STI infrastructure duties, especially PostgreSQL, MinIO, backup, monitoring, and incident assistance. The team identity may change; the access and responsibility model must not. STI remains the service owner and keeps company-owned credentials, runbooks, deployment authority, and the ability to recover without undocumented knowledge held by a particular support provider.

### 1.1 Handover-readiness assessment

**Verdict: not yet ready to hand to a novice team as the sole operational document.** It is ready to guide implementation and rehearsal. It becomes a final handover only after the target repository files exist, site-specific placeholders are resolved, and the acceptance/drill evidence is attached.

Current handover blockers are:

- `STI-PROXY-01` does not yet have a recorded IP, installed configuration bundle, or tested rebuild artifact;
- the repository still lacks the target Data-VM Compose, app-only UAT/Production Compose, GitLab CI file, split validators, proxy-path smoke script, and Data-VM backup/restore scripts listed in section 11;
- existing deploy/rollback/smoke scripts still assume local data services and loopback application ports;
- no approved site inventory records final hostnames, firewall owners, mount sizes, certificate issuer, backup destination, or recovery contacts;
- PostgreSQL/MinIO/GitLab/proxy restores have not all passed from protected off-host copies under the target architecture; and
- a novice operator has not yet demonstrated UAT deploy, rollback, certificate check, backup validation, and restore drill without help from the original authors.

Do not remove the **Conditional** status until section 30 is signed. Architecture approval alone is not handover acceptance.

### 1.2 How a novice team should use this document

1. Read sections 1–7 to understand ownership, topology, safety boundaries, and why the design exists.
2. Complete the onboarding path in section 23 before receiving Production write access.
3. Use the templates in section 24 to implement the missing repository/server assets. They are examples with placeholders, not proof that the files already exist.
4. Use section 25 for normal operations and section 26 for incident triage.
5. Follow the three-year schedule in sections 27–29 and attach evidence after each recurring task.
6. Treat code and live configuration as the source of truth for current behavior. If they conflict with this file, stop, record the conflict, and update either the implementation or this document through review.

This file is the implementation and control specification, not the document an operator should search from beginning to end during an outage. Before Production, derive and maintain concise operational views in `incident-runbook.md`, `backup-restore-runbook.md`, and the go-live checklist. Each derived runbook must identify its source section and plan version, contain only approved executable steps and stop conditions, and be updated in the same reviewed change whenever this plan changes an operational command. The full plan remains authoritative for design and control rationale; the concise runbooks are the incident-time entry points.

### 1.3 Command-safety labels and placeholder rules

New command examples use these labels:

| Label | Meaning | Who may run it |
| --- | --- | --- |
| `READ-ONLY` | Inspects status and should not change service/data state | Trained operator with read access |
| `UAT-CHANGE` | Changes UAT or a temporary drill environment | Named operator after recording the task |
| `PROD-CHANGE` | Changes Production, proxy, shared Data VM, GitLab, or credentials | Approved operator with second-person review/change record |
| `DESTRUCTIVE` | Can overwrite/delete/restore data or revoke access | Incident/change authority plus explicit target/recovery confirmation |
| `TEMPLATE` | Must be adapted, reviewed, and tested before installation | Implementer; never paste directly into Production |

Rules:

- Values inside `<ANGLE_BRACKETS>` are unresolved and must never be used literally.
- `${VARIABLE:?message}` means the shell must stop if the value is absent.
- A code block marked `TEMPLATE` is not an approved live configuration until its final path, owner, mode, checksum, reviewer, and test result are recorded.
- Never place passwords/tokens in shell history, process arguments, screenshots, tickets, or this document. Load them from the approved vault/restricted env file.
- Before any `PROD-CHANGE` or `DESTRUCTIVE` command, record `hostname`, operator, target environment, ticket, latest verified backup ID, and rollback decision.
- Existing repository commands may reflect the old topology. Sections 5 and 11 identify which scripts must be refactored before they are safe for the target architecture.

### 1.4 Mandatory stop-and-escalate conditions

Stop without “trying one more command” when any of these is true:

- the hostname, environment, database, bucket, image SHA/digest, or command target is unclear;
- a placeholder remains in the command/configuration;
- the last verified off-host backup is missing, stale beyond the approved RPO, has a checksum mismatch, or has never passed a restore drill;
- free disk/inodes are below the emergency threshold or the operation could exceed available space;
- GitLab, PostgreSQL, MinIO, Docker, OS, or migration versions differ from the approved manifest;
- a migration proposes changing frozen baseline `001`, downgrading a real-data environment, or running Production seed data;
- an unexpected administrator/account/firewall rule/route/Data Platform endpoint is discovered;
- a certificate/private key, SSH host key, Registry digest, backup manifest, or restore source cannot be independently verified;
- more than one backend worker/container or scheduler is running for an environment;
- a command requires weakening firewall/TLS/authorization controls “temporarily”; or
- business impact, data-loss window, or rollback ownership is not understood.

Capture read-only evidence, preserve logs, notify the STI technical primary and Product Owner, and use the incident/change process. Never bypass a blocker by exposing a private service port to users.

### 1.5 Glossary

| Term | Meaning in this guide |
| --- | --- |
| App host | `STI-STAGE` or `STI-PROD-01`, running only backend/frontend containers |
| Data VM | `STI-DATA-01`, running STI PostgreSQL and STI MinIO |
| Proxy | Dedicated `STI-PROXY-01`, the only PTSC user-facing HTTPS termination point |
| DevOps VM | `STI-DEVOPS-01`, running GitLab CE, Registry, and constrained Runner |
| Node DNS record | One infrastructure name bound to one OS hostname/private VM for SSH, PTR, monitoring, and proxy upstreams |
| Service DNS record | Stable capability name whose target may move between a Proxy/VIP/native service without renaming the VM or clients |
| Canonical client origin | The one HTTPS scheme/host combination an application treats as authoritative for links, cookies, callbacks, and monitoring |
| Legacy alias | Temporary old name that resolves to the Proxy and redirects to the canonical origin until measured use reaches zero |
| UAT | Tester environment; safer place to rehearse a change, but still may contain sensitive test data |
| Production | Live business environment; every change needs approval, backup, evidence, and rollback decision |
| RPO | Maximum acceptable data-loss interval |
| RTO | Maximum acceptable service-restoration interval |
| SHA/digest | A Git commit SHA identifies source; a container digest immutably identifies image content. A tag containing a SHA is traceable but remains mutable unless separately protected |
| Alembic revision | Database schema version applied by the backend migration tool |
| Presigned URL | Time-limited S3 URL created by the backend for browser upload/download |
| `S3_PUBLIC_ENDPOINT` | Existing application variable meaning browser-facing endpoint; in this design it is still private to PTSC/VPN and is not Internet-public |
| Off-host backup | Recovery copy stored outside the VM/service failure domain |
| Restore drill | Isolated proof that a backup can produce a working system |
| Runbook evidence | Ticket/log/manifest/checksum/screenshot-free text result proving a task was performed |
| Break glass | Time-bounded emergency privilege used only under incident authority and rotated afterward |

## 2. Success criteria and production gates

This plan is complete only when all of the following are true:

- GitLab CE, Registry, and Runner can be rebuilt from documented configuration and off-host backups by either developer.
- UAT and Production Compose files start only `backend` and `frontend`.
- A dedicated Data-VM stack owns PostgreSQL and MinIO operations.
- Application hosts do not contain the PostgreSQL superuser password or MinIO root credentials.
- UAT and Production use separate PostgreSQL roles/databases and MinIO service accounts/buckets.
- The STI MinIO instance has no active Data Platform credential, route, bucket replication, or data-sharing job.
- The future Data Platform interface is documented but disabled; enabling it requires a separate security, data-governance, implementation, and UAT decision.
- All PTSC user traffic terminates at the dedicated Nginx proxy over TLS; PostgreSQL, backend, frontend upstreams, MinIO API, MinIO console, GitLab/Registry upstreams, Docker daemon, and Runner internals are reachable only on approved internal paths.
- GitLab CI reproduces all material checks currently present in GitHub Actions.
- Production release records contain the source commit SHA, and deployments use immutable container digest references from the internal Registry.
- A failed pre-migration backup blocks deployment.
- Database, object storage, GitLab, secrets/configuration, and TLS material have monitored off-host backups.
- Production recovery points are protected from deletion or retention reduction by a compromised source host, and the current/previous application images are recoverable independently of the Registry's slower recovery objective.
- A combined PostgreSQL and object-storage restore drill has passed using off-host backups.
- The private server segment, external dependencies, physical failure domains, and capacity headroom have been evidenced rather than assumed.
- Proxy-path smoke tests pass for login, refresh after browser reload, a deep link, SSE or its polling fallback, and attachment upload/download.
- Both developers have independently completed one UAT deploy and one rollback using only this plan and the referenced runbooks.
- Named authorized maintainers can execute only their approved STI support procedures using individual, least-privilege accounts, while both STI developers retain independent recovery capability.
- The Product Owner has approved recovery objectives, the Production change process, and the residual MinIO Community risk.

Until these gates pass, the system may continue as UAT but must not be represented as production-ready.
