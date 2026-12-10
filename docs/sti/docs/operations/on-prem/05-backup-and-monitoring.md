# Sao lưu, khôi phục, giám sát

> Phần §12–§13 của [Kế hoạch hạ tầng on-prem](./README.md) (bản 1.4.01, 2026-08-10). Bối cảnh, trạng thái và cảnh báo Kong nằm ở [README.md](./README.md) — đọc trước khi thi hành phần này.

## 12. Backup, restore, and disaster recovery

### 12.1 Recovery objectives for approval

The Product Owner and management must approve business recovery objectives. The following are recommended minimums, not claims about current capability:

| Asset | Recommended Production RPO | Recommended RTO | Mechanism needed |
| --- | ---: | ---: | --- |
| PostgreSQL Production | 15 minutes | 4 hours | Base backup + continuous WAL/PITR, plus nightly logical dump |
| MinIO Production attachments | 1 hour | 4 hours | Hourly object-level copy to versioned/immutable off-host target |
| Application images/config | One release/config change | 2 hours | Internal Registry, release metadata, encrypted config backup |
| Dedicated proxy config/cert state | One config/cert change | 2 hours | Versioned config, ACME-state backup, clean rebuild procedure |
| GitLab/Registry | 24 hours | 8 hours | Nightly GitLab/config backup and exact-version restore assets |
| UAT data | 24 hours | Next business day | Daily logical/object backup |

The component RTOs must be dependency-aware. The stated two-hour application RTO cannot depend on rebuilding a Registry whose RTO is eight hours. Before Production, either keep protected off-host copies of the current and previous signed application images plus release metadata, or revise the application RTO to match the Registry recovery objective.

The current repository's daily database dump provides an RPO of up to 24 hours and has no automated MinIO backup. It therefore does not meet the recommended Production objectives.

The business RPO is the slowest required component, not the best database number. With hourly MinIO object copies, the combined STI RPO is **one hour** even if PostgreSQL achieves 15 minutes. Do not claim a 15-minute end-to-end RPO until the object-storage recovery-set procedure meets it too.

An independent backup target is a hard dependency. A second directory or disk on `STI-DATA-01` is staging, not disaster recovery. A backup target on the same hypervisor, datastore, power feed, network segment, or administrator credential boundary is also not an independent recovery copy. If PTSC cannot provide a NAS, backup server, or approved object target in a different failure domain, Production go-live is blocked.

### 12.2 PostgreSQL backup layers

Use complementary layers:

1. **Before every migration:** a custom-format dump of the target database; deployment continues only after checksum, `pg_restore --list`, manifest, and off-host copy succeed.
2. **Nightly logical backup:** `pg_dump -Fc --no-owner --no-acl` per database plus `pg_dumpall --globals-only` for role definitions, stored separately from passwords.
3. **Point-in-time recovery:** scheduled base backups and continuous WAL archiving to the off-host target if the approved RPO is below 24 hours. To claim a 15-minute database RPO, configure and test `archive_timeout` within that interval, monitor `pg_stat_archiver`, archive lag, and `pg_wal` growth, and restore to an arbitrary timestamp during a drill.
4. **Configuration:** PostgreSQL/Compose configuration, version/digest manifest, provisioning scripts, `pg_hba.conf`, and certificate material if TLS is later enabled.

Each backup manifest must include environment, database, start/end UTC time, PostgreSQL version, Alembic revision, application SHA, backup method, byte size, SHA-256, off-host destination ID, verification result, and a shared recovery-set ID with its consistency cutoff.

Suggested retention, subject to the data-retention policy:

- 14 daily;
- 8 weekly; and
- 12 monthly Production recovery points.

Do not let the backup job silently delete the only known-good recovery point. Retention deletion runs only after a new verified off-host backup exists.

### 12.3 PostgreSQL restore procedure

A Production restore is a declared incident/change, not a routine deploy step:

1. identify incident commander and approved recovery point;
2. stop or network-block the backend to prevent new writes;
3. preserve the failed/current state for investigation when storage permits;
4. verify backup checksum, manifest, PostgreSQL version, and required decryption key;
5. restore into a new empty database using `--no-owner --no-acl --exit-on-error`;
6. apply the intended ownership/grants and verify the Alembic revision;
7. compare critical table counts and integrity checks with the manifest;
8. point an isolated backend at the restored database and run smoke tests;
9. switch the environment only after approval; and
10. document actual data-loss window, start/end time, result, and follow-up actions.

Never restore over a running Production database without the explicit destructive confirmation controls already used by the repository's restore tooling.

### 12.3.1 Recovery dispatcher contract

Before Production, implement `ptsc-recovery-control` as the only human-triggered path for database/object recovery. It is not a generic `psql`, `mc`, Docker Compose, or shell gateway. It accepts one reviewed request ID, reads a root-finalized request from a fixed directory, and rejects every extra argument, option, or path.

The restricted site pack must name the **recovery-control execution location**: normally a company-managed maintenance workstation or a clean temporary recovery VM, not the database/object target that may be overwritten. Before Production, choose and record exactly one operating mode: `pre-provisioned` or `on-demand`. `Pre-provisioned` is preferred because it removes build time from an incident. `On-demand` is acceptable only when a clean, pinned and checksummed image/build artifact is held outside the failed STI VMs, its owner and reviewer are named, and a timed rehearsal proves that provisioning, patch verification, controller installation, site-pack materialization, vault access and temporary network authorization all complete within the recovery-control portion of the approved RTO. It needs a separately held, time-bounded recovery role, the approved vault path, and network access only for the particular drill/recovery window. If the team cannot provide that separation, record the risk and require two-person console custody; do not quietly install a generic restore shell on `STI-DATA-01`.

```text
# TEMPLATE — /var/lib/ptsc-recovery/requests/<CHANGE-ID>.conf; root-owned 0600
change_id=<CHANGE-ID>
action=restore-isolated-drill|restore-new-target
source_environment=uat|production
target_role=isolated-drill|new-recovery
recovery_set_id=<verified-id>
database_target=<new-empty-database>
bucket_target=<new-empty-bucket>
target_host_identity=<fixed-host-identity>
write_freeze_evidence=<ticket-or-monitoring-id>
change_ticket=<immutable-change-or-incident-id>
product_owner_approval_ref=<production-approval-ref|S1-S2-incident-exception|uat-not-applicable>
latest_verified_backup_id=<verified-backup-or-recovery-set-id>
switch_rollback_plan=<approved-switch-or-rollback-reference>
checksum_manifest=<fixed-verified-manifest-path>
postgres_version=<required-version>
minio_version_digest=<required-digest>
operator=<individual-account>
reviewer=<named-second-person>
approved_utc=<UTC-timestamp>
expires_utc=<UTC-timestamp>
confirmation_token=<ticket|source-environment|target-role|host|action|database|bucket|recovery-set|latest-backup|change-id>
```

The dispatcher accepts exactly `ptsc-recovery-control <CHANGE-ID>`. It first invokes the site-pack validator against its fixed, root-configured, read-only site-pack path; callers cannot supply that path. It then verifies that the identifier matches the root-finalized record filename; the action is one of the two values above; the source environment and target role are compatible; the recovery-set manifest/checksum/version, target host identity, current write freeze, change ticket, Product Owner/incident authority, latest verified backup, switch/rollback plan, exact empty new database/bucket, confirmation token, and source/destination restrictions all match; and the approval has not expired. It never restores in place by default and never accepts a free-form host, connection URL, database, bucket, image, Compose command, or `mc` argument from a caller. It must parse the record as data, never source it as shell code, and record its target and results before and after the operation.

Use the designated Linux recovery-control workstation or temporary recovery VM recorded in the site pack. Install the controller only there, as `root:root` mode `0750`, with root-owned request/configuration directories. Store a single absolute, root-owned path to the materialized read-only site pack in `/etc/ptsc-recovery/site-pack-root`; it may be a synchronized export of the approved internal document system, but never an operator-selected working copy. Record `RECOVERY_CONTROL_READY_MINUTES` and `RECOVERY_CONTROL_RTO_BUDGET_MINUTES`; the former must be less than or equal to the latter. Measure ready time from authorization to a validated, network-reachable dispatcher that has passed its non-mutating preflight—not merely to VM power-on. Rehearse the selected mode quarterly and after any image, vault, network, controller or site-pack mechanism changes.

```bash
# TEMPLATE / PROD-CHANGE — designated recovery-control execution location
sudo install -d -o root -g root -m 0750 /etc/ptsc-recovery
sudo install -d -o root -g root -m 0750 /etc/ptsc-recovery/targets
sudo install -d -o root -g root -m 0700 /var/lib/ptsc-recovery/requests
sudo install -d -o root -g root -m 0750 /usr/local/libexec/ptsc-recovery
sudo install -o root -g root -m 0750 ptsc-recovery-control \
  /usr/local/sbin/ptsc-recovery-control
sudo install -o root -g root -m 0750 validate-site-pack.sh \
  /usr/local/sbin/ptsc-validate-site-pack
sudo install -d -o root -g root -m 0755 /usr/local/libexec
sudo install -o root -g root -m 0600 ptsc-control-validation.sh \
  /usr/local/libexec/ptsc-control-validation.sh
sudo install -o root -g root -m 0750 restore-db.sh \
  /usr/local/libexec/ptsc-recovery/restore-db.sh
sudo install -o root -g root -m 0750 restore-minio.sh \
  /usr/local/libexec/ptsc-recovery/restore-minio.sh
sudo install -o root -g root -m 0644 /secure-staging/site-pack-root \
  /etc/ptsc-recovery/site-pack-root
# Each approved target mapping is root-owned 0600. Create a new-target mapping
# only through the recovery change record; never let the operator supply it.
sudo install -o root -g root -m 0600 \
  /secure-staging/recovery-targets/isolated-drill.env \
  /etc/ptsc-recovery/targets/isolated-drill.env
```

The controller invokes these two component helpers; operators cannot invoke them directly. It uses the fixed, root-owned shared validation helper for record parsing, expiry, identity, caller/reviewer and confirmation-token checks and verifies that helper against the approved version manifest before proceeding. Each component helper reads only the controller's root-owned validated request material and a fixed, root-owned target mapping under `/etc/ptsc-recovery/targets/`. The controller maps `isolated-drill` only to `isolated-drill.env` and `new-recovery` only to `new-recovery.env`; a missing mapping is a safe stop. Each mapping supplies the allowed target identity, non-secret connection setting references, and vault-rendered credential-file path; it never accepts a caller-provided host, URL, database, bucket, shell fragment, or credential. Keep the helpers on the recovery-control location rather than installing a generic restore command on `STI-DATA-01`.

```dotenv
# TEMPLATE — /etc/ptsc-recovery/targets/isolated-drill.env; root-owned 0600
TARGET_ROLE=isolated-drill
TARGET_HOST_ID=<matches-approved-site-pack-identity>
POSTGRES_CONNECTION_REF=<root-owned-rendered-connection-file-path>
MINIO_CONNECTION_REF=<root-owned-rendered-connection-file-path>
VAULT_CREDENTIAL_REF=<vault-reference-without-secret-value>
```

The controller parses the mapping as data and requires `TARGET_ROLE` and `TARGET_HOST_ID` to match the validated request and site pack. `new-recovery.env` has the same keys and must be created as part of its specific recovery change before the controller is authorized.

There is no standing group permission to invoke the recovery controller. For one approved recovery, create one temporary root-owned `0440` sudoers record for the exact individual account and exact change ID, validate it with `visudo`, then remove it after completion or expiry. The controller requires `SUDO_USER` to equal the record's `operator` and requires a different recorded reviewer.

For a non-emergency Production recovery, `product_owner_approval_ref` is mandatory and resolves to the approved change record. For an S1/S2 incident where the Product Owner cannot be reached, it must instead name the incident-exception authority, reason, and time; a Product Owner review is then due in the incident close-out. `uat-not-applicable` is permitted only for a UAT source/environment. `switch_rollback_plan` describes the separately approved cutover or reversal decision; it may be `not-applicable` only for an isolated drill/new target that cannot affect a live service.

```sudoers
# TEMPLATE — /etc/sudoers.d/ptsc-recovery-<CHANGE-ID>
<individual-account> ALL=(root) NOPASSWD: /usr/local/sbin/ptsc-recovery-control <CHANGE-ID>
```

Required negative tests: a wrong host, `STI-DATA-01` when an isolated target is required, a non-empty target, a missing write freeze, a mismatched recovery set/checksum/version, a wrong confirmation token, a missing or checksum-mismatched shared validation helper, an unproven/over-budget recovery-control build, and a direct non-dispatcher attempt all fail before mutation. A Production switch from a validated new target is a separately approved change, never an automatic side effect of restoration.

### 12.4 MinIO object backup

Database dumps do not contain attachments. Back up each bucket at the S3/object layer to an independent, versioned, immutable, or snapshot-protected destination.

Requirements:

- use the frozen, mirrored `mc` client image whose compatibility was accepted;
- perform a non-destructive mirror/copy with retries and overwrite of changed objects, but without a source-to-destination delete flag;
- make the destination preserve older/deleted versions or immutable recovery points;
- record bucket, object count, total bytes, sampled object hashes/ETags, start/end time, source/client versions, and destination ID;
- export or declaratively record bucket configuration, service-account definitions, policies, CORS, lifecycle, versioning, and exact image digests;
- alert on job failure, count/size anomaly, or stale last-success timestamp; and
- retain the matching PostgreSQL and object backup manifests together by recovery window.

Production recovery copies must resist source-host compromise: a source host may create and verify new recovery points but must not delete prior recovery points or shorten retention. Keep restore/delete authority under separate two-person custody, alert on permission/retention/immutability changes, and test recovery after a simulated loss of source-host backup credentials. Record one recovery-set ID and consistency cutoff across PostgreSQL and object copies; during each drill verify that every restored database attachment reference exists in the restored bucket. Orphan objects may remain retained, but referenced objects must not be missing.

Do not use a tar archive of the **live** MinIO data directory as the primary portable backup. Its internal layout is implementation-specific and a live copy can be inconsistent. A stopped, storage-consistent snapshot can be an additional recovery layer, but it does not replace the S3-level restore test.

Because old `mc` administrative commands vary by version, validate every export/import command using the frozen image's own `mc <command> --help` and store the tested commands in `scripts/data/`. Do not copy commands from current AIStor documentation and assume they work with the archived server.

### 12.5 Combined restore drill

Before Production and quarterly thereafter:

1. allocate an isolated restore network/database and a temporary MinIO instance;
2. restore PostgreSQL to a new database;
3. start MinIO from the exact mirrored digest and restore bucket configuration/objects;
4. compare critical DB counts, object count/bytes, and sampled hashes;
5. start the application against the restored services;
6. run login, refresh, proposal read, SSE/polling, and attachment upload/download tests through a temporary proxy name;
7. confirm UAT/Production cross-access remains denied;
8. record actual RPO/RTO and every manual step; and
9. alternate the drill operator so both developers can recover the system.

Classify drill copies, logs, and evidence under the same data-handling rules as the source. Use temporary drill-only credentials, restrict access, record the agreed retention period, and verify destruction of temporary databases, objects, workspace files, and credentials at drill completion.

A drill against a freshly seeded CI database proves the script still runs; it does not replace a drill using a real protected backup.

### 12.6 Dedicated proxy backup and rebuild

After every approved proxy change and at least nightly, copy off-host:

- Nginx main config, virtual hosts, shared snippets, and enabled-site manifest;
- package and OS version manifest;
- ACME client configuration/account state and approved DNS credential reference;
- certificates/private keys encrypted under restricted custody;
- firewall rules, internal DNS record inventory, systemd units/timers, logrotate config, and monitoring scripts; and
- the last-known-good config bundle and checksum.

Quarterly, rebuild a temporary proxy VM from the documented baseline, restore configuration, use a temporary DNS name, and run all route tests. The goal is to prove the proxy is simple and replaceable rather than merely hoping it is.

### 12.7 Multi-VM cold-start exercise

At least every second semiannual disaster exercise, simulate a shared failure domain or planned black start. Do not begin by starting all VMs at once. Follow this dependency order and stop on any failed prerequisite:

1. confirm hypervisor, datastore, network/VLAN, mount identities, backup target, DNS resolvers, and two NTP sources are healthy;
2. start and verify the Data VM mounts/boot guards, PostgreSQL, MinIO, and the latest protected recovery evidence;
3. start/verify DevOps only after its GitLab/Registry mounts and data are present; prove Registry pull before relying on it for an app rebuild;
4. start/verify the Proxy after DNS/time/certificate state is available, then test private upstream reachability;
5. start Stage/Production application hosts only after their data services, image availability, and approved release metadata are present; and
6. perform canonical HTTPS, authentication, attachment, backup, monitoring, and log-forwarding checks before reopening service.

Record every dependency failure, manual workaround, and elapsed time. A cold-start drill never permits an emergency direct exposure of an internal service port.

## 13. Monitoring and alerting for a two-developer team

Start with low-maintenance checks and clear alerts. Do not deploy a large observability platform until the team can operate it.

### 13.1 Monitoring locations

- Use an existing company-controlled monitor **outside all five STI VMs** as the canonical dead-man check for every canonical HTTPS origin, Proxy reachability, VM heartbeat, backup/certificate heartbeat, and available hypervisor/datastore/backup-target health. Alert when two expected intervals are missed.
- `STI-DEVOPS-01` checks every canonical HTTPS service through `STI-PROXY-01` and every still-active legacy alias for its expected redirect.
- `STI-PROXY-01` checks each private HTTP upstream but does not serve as the only monitor of itself.
- `STI-DATA-01` runs local PostgreSQL, MinIO, disk, and backup probes.
- Stage and Production retain container-local health checks.

### 13.2 Required checks

| Layer | Checks | Alert threshold/example |
| --- | --- | --- |
| Proxy | Nginx process, config validity, 5xx rate, upstream failures, open files/connections, log disk | Immediate on unavailable/invalid config; disk at 70/85/95% |
| DNS/TLS | all active node/service/legacy records, expected targets, certificate hostname/chain/expiry per lineage, renewal timer and last success | Drift/ownerless record investigated; expiry 30/14/7 days; renewal failure immediate |
| Application | HTTPS `/`, direct SPA route, backend health, response time, container health/restarts | Two consecutive failures; recovery notification |
| SSE | long-lived test or synthetic event; polling fallback when disabled | Alert after repeated disconnect/failure outside deploy window |
| PostgreSQL | connection, query, locks, connection utilization, disk/inodes, backup/WAL age, archiver status/lag, autovacuum, long transactions, transaction-ID risk, and data-checksum status | Connections >70/85%; stale backup beyond RPO; archive/autovacuum/XID anomaly investigated immediately |
| MinIO | readiness, authenticated list/put/get/delete in smoke bucket, disk/inodes, object backup age | Immediate auth/readiness failure; stale copy beyond RPO |
| GitLab | health, disk, background migrations, backup age, Registry pull, Runner online/queue | Runner offline or backup >26h; disk thresholds |
| Backup | job result, checksum verification, off-host copy, restore-drill due date | Any failure or stale success |

Alerts must include environment, host/service, UTC and local time, failing check, last successful time, request/correlation ID where available, severity, and runbook link. Never include passwords, tokens, presigned URLs, or sensitive payloads.

Use at least two delivery paths for critical Production alerts—for example PTSC email plus an approved team channel/phone escalation. A broken SMTP relay must not make the platform appear healthy. The application sends no telemetry to third-party services: browser JavaScript errors are posted back to the backend and land in ELK with the other logs (ADR-0019).

### 13.3 Logs and retention

- Central proxy: separate access/error logs per virtual host, request ID, status, upstream status/time, and rotation.
- Backend: structured application/audit logs without credentials or full sensitive payloads.
- PostgreSQL/MinIO/GitLab: service and audit logs appropriate to incident investigation.
- Host: authentication, sudo, firewall, systemd, Docker, backup, and renewal logs.

Forward the minimum authentication/sudo/firewall, proxy, deployment, backup/restore, certificate, GitLab-admin, application-audit, PostgreSQL, and MinIO-admin events to protected off-host log storage. Alert when forwarding stops. Define retention, encryption, access, and secure-disposal rules for application data, backups, logs, incident evidence, and drill copies; restrict log access and test disk alerts. Logs consuming the data or proxy filesystem is an avoidable outage.
