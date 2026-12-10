# Vòng đời dịch vụ, sổ đo, cổng bàn giao cuối

> Phần §28–§30 của [Kế hoạch hạ tầng on-prem](./README.md) (bản 1.4.01, 2026-08-10). Bối cảnh, trạng thái và cảnh báo Kong nằm ở [README.md](./README.md) — đọc trước khi thi hành phần này.

## 28. Three-year service lifecycle plan

The maintenance horizon for this revision is **2026-08-10 through 2029-08-10**. It is a planning boundary, not a promise that every selected component remains supported until that date. Component lifecycle must be reviewed quarterly and before each upgrade.

### 28.1 First 30 days — establish control

Deliverables:

- confirm every TBD in section 3 and the site inventory;
- create company-owned administrator, vault, DNS/certificate, backup, and monitoring custody;
- implement the section 11 repository changes in reviewable commits;
- build the Proxy, DevOps, Data, UAT, and Production roles from documented steps;
- implement off-host PostgreSQL, MinIO, GitLab, configuration, and key backups;
- capture golden configuration and version manifests without secret values;
- verify network allow-lists and prove service VMs are not client/Internet reachable;
- complete a local/UAT novice walkthrough and close all unknown-owner credentials.

Exit gate: a second person can locate every credential through the approved custody system, rebuild a non-production service from the document, and explain where current code still differs from target design.

### 28.2 Days 31–90 — prove recovery and release

Deliverables:

- two successful GitLab-driven UAT releases with all former GitHub gates at parity;
- one deliberate UAT application rollback;
- one isolated PostgreSQL restore using a copied off-host artifact;
- one isolated MinIO restoration with policy/CORS/service-account recreation;
- one GitLab restore that proves repository, Registry, protected-variable decryption, and Runner operation;
- one combined application recovery within measured RTO/RPO;
- certificate dry run and simulated Proxy rebuild;
- dashboards/alerts tuned from actual baselines;
- both developers complete the section 23 competency checklist.

Exit gate: Production cutover is approved only when all acceptance evidence in sections 18 and 30 is signed. Time pressure is not an exception to backup/restore proof.

### 28.3 Year 1 — stabilize and remove person dependency

Objectives:

- execute all quarterly restores and both semiannual disaster exercises;
- keep routine patches current through tested maintenance windows;
- establish at least three months of database, MinIO, Registry, log, and backup growth history;
- remove undocumented manual configuration by turning it into reviewed scripts or explicit runbooks;
- cross-train so either developer can lead UAT deployment, Production observation, backup verification, and first incident response;
- exercise the authorized-maintainer access path without granting permanent broad access;
- review GitLab Runner isolation and fund a separate Runner VM if contention or risk warrants it;
- test the future data-exchange interface only if a separately approved integration project begins.

Year-1 review questions:

1. Did every restore drill meet the approved RTO/RPO? If not, what capacity/process change is funded?
2. Can a new operator follow the runbook without relying on chat history or one person’s memory?
3. Are alert and incident volumes decreasing because causes are fixed, not because alerts were disabled?
4. Does the archived MinIO exception remain acceptable, and is an exit option technically tested?
5. Is the five-VM capacity still adequate with twelve months of measured growth?

### 28.4 Year 2 — mid-life modernization decision

Year 2 must not be a repetition of Year 1. Complete a formal mid-life review no later than **2028-02-10**:

- recalculate storage/compute capacity through the end of Year 3 plus procurement lead time;
- review Ubuntu/OS, Docker Engine, Nginx, GitLab CE/Runner, PostgreSQL 17, Python/Node/pnpm/uv, browser, and application dependency support dates;
- test supported upgrade paths in a disposable environment;
- decide whether GitLab/Runner should remain colocated;
- review certificate issuer, internal DNS, proxy high-availability expectations, and the accepted single-proxy failure mode;
- review whether 500-user rollout, data volume, or support hours now require more staffing/automation;
- rehearse a complete new-VM rebuild from the handover pack.

Because MinIO Community is archived, Year 2 includes a mandatory signed storage decision:

| Decision | Minimum evidence |
| --- | --- |
| Continue frozen MinIO temporarily | Current security review, compatibility suite, successful backups/restores, isolated network, approved risk expiry |
| Migrate to an alternative S3-compatible product | Application integration tests, metadata/policy migration, performance, backup/restore, rollback, license/support review |
| Adopt a supported commercial MinIO offering | Commercial terms, supported deployment design, migration rehearsal, operational ownership |

The decision must preserve S3 behavior used by the application and future exchange readiness, but it must not create an unapproved live connection to another platform.

### 28.5 Year 3 — renewal or replacement

Start end-of-horizon planning no later than **2028-11-10**, nine months before this plan expires.

Required work:

1. Forecast user, database, object, log, Registry, backup, and compute needs for the next three years.
2. Decide which VMs, operating systems, storage volumes, certificates, products, and support arrangements must be renewed, upgraded, or replaced.
3. Build and test the successor design in parallel; never make Production the first upgrade test.
4. Re-run security review, threat boundaries, data classification, RPO/RTO, access model, and licensing/support review.
5. Rehearse migration and rollback with representative data and measured duration.
6. Update contracts/ownership, training, diagrams, inventories, code, runbooks, and decommission plans.
7. Obtain management and technical acceptance at least 60 days before the current horizon ends.

By **2029-08-10**, one of these must be signed:

- a new approved three-year implementation/maintenance plan;
- a completed migration to the successor platform;
- a time-bounded extension with named risk owner, compensating controls, funding, and a fixed exit date.

Silent continuation is not an acceptable outcome, particularly for archived MinIO Community or unsupported operating-system/application components.

## 29. Registers, measurements, and service reporting

Store these records in a company-controlled location with version history and access control. Keep secret **references** and fingerprints, never plaintext values.

### 29.1 Version and configuration manifest

Update after every change and verify monthly:

| Host/service | Component | Installed version/digest | Config revision/checksum | Installed date | Support/lifecycle source | Next review | Owner |
| --- | --- | --- | --- | --- | --- | --- | --- |
| STI-PROXY-01 | OS / Nginx / ACME client | TBD | TBD | TBD | Vendor links | TBD | TBD |
| STI-DEVOPS-01 | GitLab CE / Runner / Docker | TBD | TBD | TBD | Vendor links | TBD | TBD |
| STI-STAGE | Docker / backend / frontend | TBD | Git SHA + image digest | TBD | Repository/release | TBD | TBD |
| STI-PROD-01 | Docker / backend / frontend | TBD | Git SHA + image digest | TBD | Repository/release | TBD | TBD |
| STI-DATA-01 | PostgreSQL / MinIO / `mc` / Docker | TBD | Image digest + config checksum | TBD | Vendor/archive record | TBD | TBD |

Capture image digests during a reviewed version-inventory task. Routine operators use the no-argument status dispatchers; the detailed wrapper/Docker commands below are **root-only read-only diagnostics** and are not granted through operator sudoers:

```bash
# ROOT-ONLY / READ-ONLY
docker image inspect --format '{{index .RepoDigests 0}}' '<image-reference>'
# On an application host:
sudo /opt/evolution-ptsc/scripts/compose-app.sh <uat-or-production> images
# On the Data VM:
sudo /opt/ptsc-data/scripts/compose-data.sh images
nginx -v 2>&1
docker version --format '{{.Server.Version}}'
```

Do not checksum secret files into a broadly readable report. If a change-detection fingerprint is required, store it in the restricted evidence system and understand that low-entropy values can still be guessed from hashes.

### 29.2 Capacity trend record

Record at least monthly:

```text
Measurement timestamp (UTC):
Host/mount:
Disk used / total / inode used:
CPU steal / RAM / swap / OOM events:
Disk latency / IOPS / network throughput:
Four-week growth:
Projected 70%, 80%, 90% dates:
PostgreSQL total and per-database size:
PostgreSQL connection peak:
PostgreSQL pool/lock/query-latency, autovacuum, archiver, and transaction-ID indicators:
MinIO object count and logical bytes:
Nginx file descriptors / SSE connections / p95 and p99 response time:
GitLab repository/artifact/Registry bytes:
Backup daily/weekly/monthly bytes and transfer duration:
Log volume and retention:
Runner queue and p95 job duration:
Procurement lead time:
Action / owner / due date:
```

Use a spreadsheet or monitoring time series for calculations, but retain the decision and owner in the service record.

### 29.3 Backup and restore ledger

```text
Backup ID / component / environment:
Recovery-set ID / consistency cutoff:
Start/end UTC and tool/version:
Source version and release SHA:
Artifact path/reference and checksum:
Off-host destination verification:
Encryption key reference (not value):
Retention class and expiry:
Automated validation result:
Restore drill ID/date/target/operator:
Integrity/business checks:
Drill-copy retention/disposal verification:
Measured RPO/RTO:
Exceptions and corrective action:
```

An automated green backup without a recent successful restore remains an unproven backup.

### 29.4 Change and release record

```text
Change ID / environment / purpose:
Requester / approver / operator / reviewer:
Source Git SHA and immutable image digests:
Migration revisions before/after:
Configuration changes (secret-free):
Pre-change backup IDs:
Preflight results:
Commands or CI pipeline URL:
Start/end UTC:
Health, smoke, business, and data-integrity results:
Rollback trigger, SHA, and outcome:
Monitoring/soak result:
Documentation/register updates:
Open risks / owners / deadlines:
```

### 29.5 Access and secret metadata register

```text
System / environment:
Human or service identity:
Owner and backup owner:
Purpose and exact role/scope:
MFA / key type:
Created / last reviewed / expires:
Secret custody reference:
Last / next rotation:
Approver:
Removal verification:
```

Never put passwords, private keys, recovery codes, database URLs with embedded credentials, MinIO secrets, JWT values, or backup keys in this register.

### 29.6 Initial service-quality targets

These are operating targets for approval, not contractual SLAs:

| Measure | Initial target | Review |
| --- | --- | --- |
| Scheduled backup job success | 100%; any miss investigated | Daily/monthly trend |
| Verified off-host backup age | Within approved RPO | Continuous/daily |
| Combined restore drill | Pass quarterly within approved RTO/RPO | Quarterly |
| Certificate remaining lifetime | Above 30 days under normal operation | Daily |
| Critical filesystem/inode use | Below 90%; action starts at 70% | Continuous/weekly trend |
| Production release provenance | 100% immutable digest + passed pipeline + release record | Every release |
| Privileged access review | 100% reviewed with owner | Quarterly |
| Critical security remediation | Assessed immediately; fixed within approved risk window | Monthly/incident |
| Documentation review | No overdue quarterly review | Quarterly |
| DNS ownership/drift | 100% of active node/service/legacy records match the reviewed inventory; no ownerless alias | Quarterly and every DNS change |
| Single-person-only procedure | Zero | Quarterly exercise |

Management must set realistic availability/support-hour targets based on the small team, single Proxy, single Data VM, and single DevOps VM. If higher availability is required, fund redundant components and on-call coverage rather than changing the wording of the target.

### 29.7 DNS change and retirement record

```text
Change ID / requester / approver / implementer:
Record class: node / service / friendly-legacy alias:
FQDN / type / old target / new target:
Environment / purpose / consumers / owner:
Old TTL / temporary TTL / stable TTL and change times:
Certificate lineage and Nginx server_name change:
Application/config/CSP/CORS/SSO/monitoring references:
Forward and PTR validation:
Pre-change query/config inventory:
Cutover checks and observation window:
Rollback target and latest safe rollback time:
Legacy alias keep/remove decision and evidence:
Inventory/diagram/runbook update:
```

Never delete a DNS record merely because its VM has been replaced or its name looks old. First classify it: a service alias may intentionally survive many generations of VMs, while a retired node record should disappear after monitoring, backups, SSH inventories, and PTR are updated.

### 29.8 Decision, dependency, and lifecycle register

Do not leave a critical operating choice scattered across chat, a ticket, or one person's memory. Before Production, record the approved choice for OS release/repository, Proxy IP and certificate issuer, DNS method, private-traffic trust boundary, PostgreSQL TLS decision, backup destination/immutability, RPO/RTO, retention, UAT deployment mode, support hours/SLO, Registry image recovery, and archived-MinIO exit milestone.

```text
Decision/dependency ID:
Choice and alternatives considered:
Accountable owner / approver / deputy:
Evidence and change record:
Effective date / next review / expiry or decision deadline:
Failure and RTO dependency:
Support/EOL/EOS source, contact, security-notice subscription, latest safe version:
Trigger that forces reassessment:
Open risk, compensating control, funding/procurement lead time:
```

No Production cutover has an unresolved critical decision. For the archived MinIO exception, the register must name the exit owner, budget/funding path, review date, and a fixed migration-or-renewal decision deadline—not only “review later.”

### 29.9 Document control, recurring work, and competency

Maintain a document-control record with version, effective date, author, reviewer, approver, superseded version, change summary, and next review. Create every recurrence in the company tracker with its primary/deputy, runbook ID, evidence location, due date, and overdue escalation. Recertify each operator annually and after a major architecture change, long absence, or failed drill; the assessment requires a supervised UAT deploy, rollback, backup validation, and isolated restore using the current as-built records.

## 30. Final novice-handover acceptance gate

This document remains **Conditional** until every mandatory item below is evidenced and signed. Editing the header to “Accepted” without completing the gate does not make the service ready.

### 30.1 Documentation completeness

- [ ] All section 3 assumptions and every `TBD`, `TO_BE_SET`, `REPLACE_ME`, or `__PTSC_REQUIRED_<FIELD>__` token needed for operation are resolved in the restricted site pack.
- [ ] The site-pack validator passes from the fixed dispatcher/CI path and deliberately fails for a missing record/directory, explicit unresolved placeholder, malformed control field, invalid or over-budget recovery-control timing, expired owner/deputy/recovery-control approval, missing scanner, and scan/read error. Legitimate HTML/Markdown angle-bracket content is not falsely rejected.
- [ ] Final IPs/DNS/routes/firewall rules, VM sizes, mounts, owners, and escalation contacts are recorded.
- [ ] DNS inventory distinguishes node, service, and legacy aliases; every record has target, TTL, owner, consumers, certificate lineage, and retirement status.
- [ ] As-built diagram matches deployed routes and explicitly contains no Kong.
- [ ] Exact installation, configuration, backup, restore, deployment, rollback, incident, rotation, joiner/leaver, and decommission procedures exist.
- [ ] The concise incident, backup/restore, and go-live runbooks identify this plan version and source sections, contain only current approved commands and stop conditions, and were exercised without searching the full implementation plan.
- [ ] Persistent mount UUID/export identity, sentinel, dependent unit, and negative reboot test are recorded for PostgreSQL, MinIO, GitLab/Registry, and backup staging.
- [ ] Every command is classified READ-ONLY, UAT-CHANGE, PROD-CHANGE, DESTRUCTIVE, or TEMPLATE.
- [ ] Secret references exist without plaintext secrets in the document/repository.
- [ ] Current-state versus target-state differences are explicit; no template is represented as already implemented.
- [ ] Component version/support sources and archived-MinIO exception/exit trigger are current.
- [ ] Decision/dependency/lifecycle, document-control, communications, and recurring-task registers have named owners/deputies, evidence, and review/expiry dates.
- [ ] A qualified alternate emergency reviewer/incident responder and Product Owner business-approval deputy are named, time-bounded, access-tested, and rehearsed; a generic maintenance account is not substituted for either role.
- [ ] Per-VM day-zero rebuild runbooks, offline artifact locations/checksums, and the encrypted off-platform emergency pack have passed a retrieval/rebuild exercise.

### 30.2 Implementation and security controls

- [ ] Only the dedicated Proxy accepts user HTTPS; app, GitLab/Registry, and MinIO web backends are private HTTP from the Proxy allow-list.
- [ ] The Proxy uses host-installed, Git-managed Nginx; Nginx Proxy Manager, its administration port, and its database state are absent.
- [ ] PostgreSQL and SSH remain restricted native protocols; no data/service VM is Internet-exposed.
- [ ] The private server trust boundary, virtual/host firewall default-deny controls, negative reachability tests, and approved egress matrix are evidenced; otherwise internal TLS and PostgreSQL verification are enabled.
- [ ] All six initial TLS lineages were explicitly bootstrapped and verified before enabling 443; temporary aliases use separate lineages.
- [ ] Configuration changes and certificate renewal use the same Proxy reload lock; no operational path calls a bare Nginx reload.
- [ ] The certificate register and `/etc/ptsc-proxy/certificate-scheduler` identify exactly one approved timer; that timer is enabled/active, the alternative timer is inactive, and `ptsc-proxy-status` passes for either permitted selection.
- [ ] TLS renewal, expiry alerting, forwarded-client-IP trust, size/timeouts, SSE, and file routes pass tests.
- [ ] GitLab administrators, project ownership, protected branches/variables/runners, Registry cleanup protection, and CE governance limitations are documented.
- [ ] Runner is non-privileged, project-locked/tagged, and has no Docker socket; a separate-VM risk decision is recorded.
- [ ] UAT and Production use separate DB roles, buckets, MinIO service accounts, env files, and permissions.
- [ ] Data VM root/provisioner credentials are absent from application hosts.
- [ ] Data/GitLab/backup services fail closed when a required persistent mount is unavailable; no reboot path can initialize or write data on the root filesystem.
- [ ] All former shared/unknown credentials are rotated and company custody is verified.
- [ ] Every person with UAT write or Production access has a current administrative-device attestation, individual protected SSH/vault access, and a tested lost-device revocation path; no personal/unmanaged device or plaintext local secret store is accepted.
- [ ] Monitoring reaches at least two current people and the authorized escalation path.
- [ ] An existing monitor outside all five STI VMs reports service/VM/backup/certificate heartbeats, and protected off-host log forwarding alerts when it stops.

### 30.3 Repository and release controls

- [ ] Application-only Compose and data-only Compose exist and pass `docker compose config --quiet`.
- [ ] Deploy/check-env/backup/restore/rollback/smoke scripts support remote data services and proxy-path checks without starting local data services.
- [ ] Current single-worker requirement is preserved and documented.
- [ ] One-shot migrations use the migrator-only secret channel; normal backend containers cannot read `MIGRATION_DATABASE_URL`.
- [ ] `MIGRATION_BASELINE_FROZEN=true` is a protected GitLab variable for every real-data environment, and evidence shows the baseline guard rejects a changed `001` migration.
- [ ] Normal releases cannot seed baseline data or create an initial administrator; the one-time empty-environment bootstrap is approved, idempotence-checked, and disables/rotates its bootstrap path after use.
- [ ] MinIO provisioner is idempotent, least-privilege, fail-closed, passes the real integration suite, and has evidence that secrets do not appear in process arguments, logs, or diagnostic output.
- [ ] Frontend build-time API/SSE/S3/SSO values match each environment; unused Supabase input is removed; CSP is enforced or has a time-bounded approved UAT-only Report-Only exception.
- [ ] GitLab CI matches every GitHub gate, includes backend integration/frontend E2E/backend+frontend builds, recreates MinIO readiness/bucket/CORS setup, and has no deliberate skeleton `exit 1`.
- [ ] GitLab records built images by immutable digest, application hosts pull with scoped deploy credentials, and trusted SSH host keys are provisioned out of band.
- [ ] UAT/Production deploy keys are different; the deploy account has no Docker/runtime group or general sudo; interactive SSH, SCP, SFTP, wrong command, wrong host, and wrong environment are deliberately rejected and logged.
- [ ] Root-owned app/data/Proxy/DevOps identity markers and wrappers fail closed on hostname, assigned IP, role, environment, Registry prefix, metadata checksum, or ownership mismatch.
- [ ] The app-change and recovery controllers use the same pinned/checksummed root-owned validation helper; missing, writable, checksum-mismatched, duplicate-field, unknown-field, expiry, operator/reviewer, identity, and confirmation-token negative tests stop before component commands execute.
- [ ] Generic Compose wrappers are root-only and absent from human sudoers. The app, data, Proxy, and DevOps no-argument status dispatchers are the only routine operator interface; the DevOps full check runs only through its monitored weekly root timer.
- [ ] `ptsc-ops-change-control` is installed only on the matching app host, accepts one exact change ID under temporary individual sudo authorization, validates site-pack/ticket/Product Owner-or-incident authority/latest backup/rollback/operator/reviewer/expiry fields, and passes all wrong-input negative tests before Docker is touched.
- [ ] Negative authorization tests reject arbitrary Compose/Docker/profile/run/exec/down/rm access and malformed/extra status-dispatcher/controller arguments.
- [ ] Candidate deployment and rollback share a host-side lock, use exact digest references, leave `current` unchanged on failure, and atomically promote only a healthy release.
- [ ] At least two GitLab-built UAT releases and one deliberate rollback pass before Production cutover.

### 30.4 Backup and recovery proof

- [ ] Legacy per-user cron backup/health jobs are disabled and archived; reviewed Data-VM timers plus the external monitor are the only accepted backup/health evidence.
- [ ] PostgreSQL backups are valid, encrypted as approved, copied off-host, retained, and monitored.
- [ ] Recovery copies are immutable/versioned/snapshot-protected against source-host deletion, and application image recovery does not depend on an unrecovered Registry.
- [ ] If PITR is required, WAL archiving, `archive_timeout`, archiver-lag monitoring, and point-in-time recovery are tested, not merely enabled.
- [ ] MinIO object/configuration/identity backup restores into a clean target and passes application lifecycle tests.
- [ ] GitLab backup plus `/etc/gitlab`, secrets, TLS/SSH keys, Runner config, and version manifest restore on the exact required version.
- [ ] Proxy configuration/certificate custody can rebuild the Proxy VM.
- [ ] A combined isolated restore meets approved RPO/RTO and confirms business data/integrity.
- [ ] Each combined restore records a recovery-set ID/cutoff and verifies restored database attachment references in restored object storage; drill copies are securely disposed afterward.
- [ ] Backup monitoring detects a deliberately failed/missed job.
- [ ] Recovery commands have destructive warnings, peer review, and a clean-target safeguard. The restore-drill script itself rejects the shared Data VM by host/IP/marker/credential guard, with a retained negative test.
- [ ] `ptsc-recovery-control` runs from the designated recovery-control location under exact temporary individual sudo authorization, validates the fixed site pack, source environment/target role, ticket/authority/latest backup/switch plan/operator/reviewer/expiry, target identity, write freeze, empty new target, artifact/version/checksum, confirmation token, and wrong-target negative tests before any restore mutation.
- [ ] The recovery-control execution location, `pre-provisioned` or `on-demand` operating mode, pinned build/image reference, measured ready time, RTO allocation, separate recovery authority, temporary network rule, and two-person custody process are recorded. The selected mode passes a timed isolated recovery rehearsal within its allocated RTO.

### 30.5 Novice operator demonstration

Each of two operators independently demonstrates, with a reviewer:

- [ ] locate the correct inventory/runbook without help from private chat history;
- [ ] identify host/environment and run read-only health/capacity checks;
- [ ] distinguish a node record from a service/legacy alias and trace the active DNS → Proxy/VIP → upstream path;
- [ ] explain the Proxy → app/MinIO/GitLab route and why internal backends use HTTP;
- [ ] deploy UAT through CI and identify image SHA/digest/config;
- [ ] diagnose a simulated 502 without opening a firewall shortcut;
- [ ] verify PostgreSQL/MinIO/GitLab backup evidence;
- [ ] restore to an isolated target and validate application data;
- [ ] retrieve the encrypted emergency pack and lead one clean VM rebuild; rotate assignments until every VM type has been covered across the team;
- [ ] participate in a cold-start exercise that loses multiple dependent VMs or a shared power/hypervisor domain, checks DNS/NTP/storage/backup availability in dependency order, and follows documented stop conditions;
- [ ] execute the documented alternate-reviewer/Product Owner-deputy path in a non-Production drill, including expiry/access checks and subsequent independent STI review;
- [ ] perform a deliberate application rollback and explain why DB restore is separate;
- [ ] rotate one UAT service credential without displaying it;
- [ ] respond to a simulated certificate expiry or failed backup alert;
- [ ] state every stop-and-escalate condition from section 1.4;
- [ ] hand the same exercise to the other operator using only the maintained document.

Any failed demonstration produces a training/documentation action and a repeat exercise. Production privilege is not granted merely because the person is a developer or administrator.

### 30.6 Final acceptance record

```text
Handover scope/version/date:
Deployed architecture revision:
Open exceptions and expiry dates:
Evidence repository/location:
Operator 1 name / result / date:
Operator 2 name / result / date:
Technical owner acceptance:
Product Owner/business acceptance:
Security/infrastructure acceptance where required:
Authorized maintenance contact acknowledgement:
Next quarterly review:
Three-year horizon end: 2029-08-10
Decision: ACCEPTED / CONDITIONAL / REJECTED
```

**Readiness decision:** Until sections 30.1–30.5 are complete, this file is a detailed implementation-and-training guide, not a finished handover. After completion, store the signed acceptance record with the site pack, update the status at the top of this document, and schedule the next quarterly review.
