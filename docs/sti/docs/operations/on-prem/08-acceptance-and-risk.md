# Checklist nghiệm thu và sổ rủi ro

> Phần §18–§19 của [Kế hoạch hạ tầng on-prem](./README.md) (bản 1.4.01, 2026-08-10). Bối cảnh, trạng thái và cảnh báo Kong nằm ở [README.md](./README.md) — đọc trước khi thi hành phần này.

## 18. Acceptance checklist

### 18.1 Network and proxy

- [ ] `STI-PROXY-01` is a separate VM with no GitLab/app/data workload.
- [ ] Every canonical web service and active redirect-only legacy alias resolves internally to the proxy/VIP; node records resolve only to their matching VMs.
- [ ] `db.uat`/`db.prod` and `s3.uat`/`s3.prod` are separate logical service records, with owner/TTL/consumers recorded even where targets are currently shared.
- [ ] A/PTR node inventory and service/legacy DNS register pass the section 7.2 naming/target checks.
- [ ] No service VM has internet-facing inbound routes.
- [ ] Stage/Production app ports accept only the proxy source IP.
- [ ] GitLab/Registry private HTTP ports accept only the proxy source IP.
- [ ] MinIO `9000` accepts only the proxy and approved Data-VM jobs; console is loopback-only.
- [ ] PostgreSQL accepts only Stage, Production, and approved Data-VM jobs.
- [ ] The private server segment, negative reachability tests, and every approved outbound dependency are evidenced; otherwise CA-verified internal TLS and PostgreSQL `sslmode=verify-full` are in use.
- [ ] Nginx config, SSE, Registry push/pull, and large object upload pass.
- [ ] ACME dry-run renewal and failure alert pass.
- [ ] Proxy rebuild/rollback passes within the approved RTO.
- [ ] No Kong service, hostname, secret, port, plugin, route, or backup remains. **This item is not done and cannot be ticked by infrastructure work alone (HT-08):** the UAT compose defines Kong and the production pipeline gates on it in ten places. Remove both in one reviewed change, or record the decision to keep Kong and correct this plan instead.
- [ ] The Proxy uses host-installed, Git-managed Nginx; Nginx Proxy Manager and its port 81/database state are absent.

### 18.2 GitLab/CI

- [ ] Repository branches/tags/SHAs match the source repository.
- [ ] All existing backend/frontend/security/migration/E2E gates have GitLab parity.
- [ ] GitLab CI recreates the reviewed MinIO command, readiness, bucket, and E2E-CORS setup; it does not use a bare uninitialised service alias.
- [ ] Runner is non-privileged, project-locked, resource-limited, and has no Docker socket.
- [ ] Release records use source SHAs, while deployed Registry references use immutable image digests.
- [ ] Deploy servers use read-only Registry deploy tokens.
- [ ] Registry storage backend/path and metadata-database status are recorded; the matching blob/metadata backup and restore test pass.
- [ ] SSH host keys were verified out of band, not learned during the job.
- [ ] UAT has two successful GitLab deployments and a deliberate rollback.
- [ ] GitLab backup and exact-version restore drill pass.

### 18.3 Data and application

- [ ] UAT/Production Compose list only backend/frontend.
- [ ] Data Compose contains only data/provisioning jobs.
- [ ] MinIO data, images, root credentials, buckets, policies, and backups are STI-owned and separate from the Data Platform.
- [ ] No Data Platform endpoint, route, account, shared bucket, replication, database link, or scheduled exchange exists in the current configuration.
- [ ] Future integration requirements are documented as disabled scope and cannot be enabled merely by changing an endpoint.
- [ ] App hosts contain no PostgreSQL superuser or MinIO root secret.
- [ ] Backend runtime has only the DML database role; the one-shot migration job has a separate root-restricted secret channel and no runtime container receives it.
- [ ] UAT/Production DB roles, databases, service accounts, and buckets are separate.
- [ ] Cross-environment DB and object access is denied.
- [ ] `unaccent` and `pg_trgm` exist.
- [ ] One backend worker/container and one scheduler exist per environment.
- [ ] Real MinIO lifecycle, Unicode, range, ETag, CORS, multipart, and proxy tests pass.
- [ ] Internal UAT/Production S3 proxy routes accept the approved 100 MB import size and reject sources outside their environment.
- [ ] MinIO provisioning is idempotent and fail-closed without secret values in process arguments, logs, or diagnostic output.
- [ ] Production has no coupled demo bucket/account unless separately approved.
- [ ] Frontend CSP contains the approved files hostname.
- [ ] Login, reload/refresh, direct deep link, SSE/polling, and attachment flows pass through the proxy.

### 18.4 Recovery and operations

- [ ] Legacy `ptsc-ops-cron`/per-user cron entries are inventoried, disabled, and retained only as archived evidence; their local backup, loopback health, pruning, and mail-success behavior is not used as target monitoring/backup evidence.
- [ ] Reviewed Data-VM systemd backup timers and the external monitor are enabled, monitored, and proven to alert on a deliberately failed job.
- [ ] Independent off-host backup target is operational.
- [ ] The backup target and current/previous images are in a different failure domain from their source; recovery copies are versioned, immutable, or snapshot-protected against source-host deletion.
- [ ] Failed backup blocks Production migration/deploy.
- [ ] PostgreSQL, MinIO, GitLab, proxy, configuration, and secrets have monitored backups.
- [ ] Combined restore drill using protected backups meets approved RPO/RTO.
- [ ] Every combined drill records a recovery-set ID/cutoff and confirms that restored database attachment references exist in restored object storage.
- [ ] An independent external monitor and protected off-host log store alert on service, backup, certificate, and log-forwarding failure.
- [ ] Both developers independently operate deploy, rollback, credential rotation, and restore.
- [ ] Authorized maintenance accounts are named, least-privilege, time/review bounded, and removable without changing STI service ownership.
- [ ] An authorized maintainer can follow the approved support runbook, but no maintenance provider is the sole holder of a credential or recovery step.
- [ ] Product Owner approved recovery objectives, Production change process, and archived MinIO risk.
- [ ] Alerts are delivered through two paths and include runbook links.
- [ ] Former-operator access and undocumented shared accounts are removed.

## 19. Risk register

| Risk | Impact | Required treatment | Owner |
| --- | --- | --- | --- |
| One dedicated proxy | All web services unavailable if proxy fails | Simple isolated VM, config backup, monitoring, rebuild drill; add second proxy when availability requires | Developers + management |
| Archived MinIO Community | No reliable patch/support stream | Frozen digests, isolation, scan, backups, restore tests, signed exception, exit triggers | Product Owner/security owner |
| Single Data VM / MinIO node | DB and attachments share a host/failure domain; no HA | Independent off-host recovery, capacity/disk alerts, tested RTO; add HA when justified | Product Owner + developers |
| Internal HTTP | Traffic is unencrypted behind proxy | Dedicated/source-restricted server network; change to internal TLS if policy/network trust changes | Infrastructure owner |
| Runner co-located with GitLab | Malicious/heavy job can affect source platform | Non-privileged executor, no socket, resource limits, trusted project; future separate Runner VM | Developers |
| GitLab CE approval limits | PO gate is procedural rather than hard technical control | Protected branches/variables/Runner, manual job, signed release record; upgrade/separate project if required | Product Owner |
| Small STI team with limited support capacity | Fatigue, knowledge loss, slow incident response | Rotation, two-person access, authorized maintenance coverage, automated checks, drills, company-owned runbooks/secrets | Management |
| Maintenance-provider dependency | A provider change or absence blocks operation | Provider-neutral support matrix, named removable accounts, STI-owned credentials/runbooks, STI recovery drills | Management + STI developers |
| Premature Data Platform connection | Data leakage, unclear ownership, operational coupling | No current route/account/job; separate data contract, security review, UAT, and approval before integration | Product Owner + security |
| Former knowledge lock-in | Hidden accounts/config can interrupt service | Inventory, rotate, audit, rebuild tests, eliminate personal ownership | Management + developers |
| Host-coupled or untracked DNS | VM replacement/new services require client edits; stale aliases/certificates become invisible dependencies | Separate node/service names, reviewed DNS inventory, alias migration/retirement evidence, Proxy/VIP service targets | Developers + DNS owner |
| Backup destination unavailable | No recoverable disaster copy | Treat as Production blocker; assign capacity/owner and monitor it | Management |
