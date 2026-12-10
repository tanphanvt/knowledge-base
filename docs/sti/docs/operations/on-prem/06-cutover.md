# Chuyển đổi UAT và Production

> Phần §14–§15 của [Kế hoạch hạ tầng on-prem](./README.md) (bản 1.4.01, 2026-08-10). Bối cảnh, trạng thái và cảnh báo Kong nằm ở [README.md](./README.md) — đọc trước khi thi hành phần này.

## 14. UAT implementation and migration sequence

UAT is the proving ground. Do not learn the recovery procedure for the first time in Production.

### 14.1 Build the foundation

1. Complete Phase 0 inventory and credential recovery/rotation.
2. Allocate `STI-PROXY-01`, its private IP, internal DNS records, firewall paths, backup destination, and certificate automation.
3. Build the proxy from version-controlled templates and test all routes with temporary upstream pages.
4. Install GitLab CE/Registry/Runner and run CI in parallel with GitHub Actions.
5. Review the internal MinIO reference design, select/test the STI Community baseline, and mirror its exact images/digests without connecting to the Data Platform.
6. Build a new STI-owned MinIO instance plus PostgreSQL and data backup jobs on `STI-DATA-01`.
7. Approve the provider-neutral maintenance support matrix and create only the named STI support accounts it requires.
8. Implement and review the repository changes in section 11.

### 14.2 Inventory current UAT data

Record before migration:

- database size, PostgreSQL version, Alembic revision, critical table counts, role/extension list, and a checksum/manifest;
- any current **STI UAT** MinIO server/client versions and digests, bucket name, object count/bytes, CORS, policies, service accounts, versioning/lifecycle, and sampled hashes;
- current UAT image SHAs, environment values without secrets, DNS, and smoke-test result.

Do not inventory or copy Data Platform buckets/objects for this migration. If current STI UAT has no attachment data worth retaining, record zero objects/bytes and skip the copy steps rather than manufacturing a migration dependency.

### 14.3 Migrate UAT

1. Create the UAT database/roles and bucket/service account on the Data VM.
2. If the current STI UAT bucket contains retained objects, perform an initial STI-to-STI object copy while UAT is online.
3. Announce a UAT maintenance window and stop the old UAT backend to freeze writes.
4. Take the final verified database dump and, when applicable, final STI UAT object copy.
5. Restore/verify on `STI-DATA-01`; run Alembic with the migrator role.
6. Deploy application-only Compose on `STI-STAGE` with private binds and new endpoints.
7. Route `sti-stage.ptsc.com.vn` through the dedicated proxy.
8. Run DB-count, cross-environment denial, real MinIO compatibility, proxy-path, authentication, SSE/polling, and attachment tests.
9. Resume testers and monitor closely.
10. Keep the old UAT data stopped and read-only for at least 14 days, subject to security/storage policy.

Rollback to the old UAT data is simple only before users write to the new data services. After new writes, rollback requires a planned reverse data migration or acceptance of data loss.

### 14.4 UAT soak and evidence

Run at least five business days of representative UAT after the last infrastructure-affecting change. During the soak:

- complete two successful GitLab-driven UAT deployments;
- have the second developer execute a rollback;
- rotate one non-Production DB and MinIO service credential;
- simulate proxy and backend process failure and verify alert/recovery messages;
- complete a combined off-host restore drill;
- test ACME renewal in staging/dry-run mode;
- run the real MinIO lifecycle and largest-file tests;
- have an authorized maintenance operator execute or shadow one approved health/backup procedure using the shared runbook, without receiving unnecessary administrator credentials;
- run a representative workload before each rollout wave and record CPU steal, RAM/swap/OOM, disk latency/IOPS, network throughput, database pool/locks/query latency, Nginx file descriptors/SSE connections, p95/p99 response time, resource peaks, failures, corrections, and remaining risks; and
- agree headroom and scale triggers before opening the next user cohort. Do not run restore/load tests on the shared live Data VM, and cap or schedule UAT workloads so Production reserve is preserved.

## 15. Production preparation and cutover

### 15.1 Production readiness review

The Product Owner and both developers sign the go/no-go record only when:

- UAT evidence and all hard gates in section 2 pass;
- exact Production domains, proxy routes, firewall sources, and certificate are tested;
- the private server segment and every approved outbound route have passed the section 4.2 trust-boundary/negative-reachability tests, or approved internal TLS is enabled end to end;
- VM, datastore, power/network, backup, and administrative failure domains are recorded; a replacement VM plus IP/DNS/firewall cutover has been rehearsed within the approved RTO;
- Production database/bucket/roles/accounts are separate and empty or deliberately migrated;
- a Production-sized backup/restore rehearsal meets approved RPO/RTO;
- recovery copies are immutable/versioned/snapshot-protected and the current/previous application images can be recovered independently of the Registry;
- an external monitor and protected off-host log destination report the expected signals and alert when monitoring or forwarding stops;
- GitLab, Registry, Runner, deploy token, pinned SSH host key, and manual approval process work;
- the current/previous image digests and database migration compatibility are recorded;
- MinIO Community risk acceptance is signed by a named business/security owner;
- the maintenance support matrix, named accounts, escalation path, and access review are complete;
- no current Data Platform endpoint, credential, bucket, replication rule, or data route exists in STI configuration;
- incident commander, rollback decision-maker, maintenance window, and user communication are named; and
- no former-operator credential remains active without documented ownership.

### 15.2 Cutover runbook

1. Freeze unrelated infrastructure changes.
2. Verify proxy, DNS, TLS, backup destination, free space, alerts, GitLab, Registry, Runner, PostgreSQL, and MinIO.
3. Announce maintenance and stop writes on the old Production system if migrating existing data.
4. Create and verify final DB/object/config backups; copy them off-host and record IDs.
5. Restore/migrate data when required and verify manifests.
6. Build images from the approved `master` SHA and record Registry digests.
7. Run Alembic using the Production migrator role.
8. Start the single Production backend and frontend on private addresses.
9. enable/confirm `sti.ptsc.com.vn` and `sti-files.ptsc.com.vn` routes on the proxy;
10. run proxy-path smoke, login/refresh, workflow read, SSE/polling, and attachment tests;
11. have the Product Owner perform business acceptance;
12. reopen access, monitor the first hour continuously, and send completion notice; and
13. record the release SHA/digests, migration, backups, approval, operators, tests, and result.

### 15.3 Rollback boundaries

- **Nginx config failure:** restore the last-known-good proxy config, run `nginx -t`, then reload.
- **Frontend/backend image failure with compatible schema:** use the existing release metadata/rollback script and rerun proxy-path smoke.
- **Migration failure before application start:** stop, preserve logs, and follow the migration's documented recovery path.
- **Schema incompatibility after new writes:** prefer a reviewed forward fix. Do not automatically restore an older database.
- **Initial STI Data-VM cutover before new writes:** switch endpoints/routes back to the frozen old STI data services.
- **STI Data-VM rollback after new writes:** requires reverse migration/reconciliation or explicit acceptance of lost writes.
- **Proxy VM failure:** rebuild/restore `STI-PROXY-01` from the verified bundle; do not expose internal VM ports directly as an emergency shortcut.
