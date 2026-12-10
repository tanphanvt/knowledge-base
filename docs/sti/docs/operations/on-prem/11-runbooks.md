# Runbook vận hành, sự cố, bảo trì định kỳ

> Phần §25–§27 của [Kế hoạch hạ tầng on-prem](./README.md) (bản 1.4.01, 2026-08-10). Bối cảnh, trạng thái và cảnh báo Kong nằm ở [README.md](./README.md) — đọc trước khi thi hành phần này.

## 25. Routine operations runbook

These procedures assume the target repository changes in section 11 have been completed. If the target files do not exist, stop: do not substitute the current Compose or deployment scripts in Production.

### 25.1 Universal preflight before any change

Run this on the intended host before a UAT or Production change. Substitute only values copied from the signed site inventory.

```bash
# READ-ONLY
set -euo pipefail
EXPECTED_HOST='<signed-inventory-hostname>'
EXPECTED_ENV='<uat-or-production>'

test "$(hostname -s)" = "$EXPECTED_HOST" || {
  echo "STOP: expected $EXPECTED_HOST, connected to $(hostname -s)" >&2
  exit 1
}

printf 'host=%s environment=%s operator=%s utc=%s\n' \
  "$(hostname -s)" "$EXPECTED_ENV" "$(id -un)" "$(date -u +%FT%TZ)"
uptime
df -hT
df -ih
free -h
timedatectl status
```

Then confirm the approved change ID, backup state, current release SHA, rollback SHA, exact command list, and second reviewer. Abort if any value differs from the change record.

### 25.2 Daily read-only health check

Most days require no change. Record only failures or deviations, plus the daily monitoring result.

Proxy VM:

```bash
# READ-ONLY
sudo /usr/local/sbin/ptsc-proxy-status
curl --fail --silent --show-error --max-time 10 https://sti-stage.ptsc.com.vn/health
curl --fail --silent --show-error --max-time 10 https://sti.ptsc.com.vn/health
curl --fail --silent --show-error --max-time 10 https://sti-files.ptsc.com.vn/minio/health/ready
curl --fail --silent --show-error --max-time 10 --output /dev/null https://sti-stage.ptsc.com.vn/
curl --fail --silent --show-error --max-time 10 --output /dev/null https://sti.ptsc.com.vn/
curl --fail --silent --show-error --max-time 10 https://sti-gitlab.ptsc.com.vn/-/health
registry_code="$(curl --silent --show-error --max-time 10 --output /dev/null \
  --write-out '%{http_code}' https://sti-registry.ptsc.com.vn/v2/)"
case "$registry_code" in
  200|401) ;;
  *) echo "STOP: Registry route returned HTTP $registry_code" >&2; exit 1 ;;
esac

# READ-ONLY — direct upstream checks are run from the Proxy because it is the allowed source
curl --fail --silent --show-error --max-time 10 \
  http://sti-stage.infra.sti.ptsc.com.vn:18002/health
curl --fail --silent --show-error --max-time 10 \
  http://sti-prod-01.infra.sti.ptsc.com.vn:18003/health
```

While a legacy alias remains active, monitor it separately and require the documented `308` redirect plus the matching certificate SAN; a successful canonical check does not prove the retirement path still works.

DevOps VM:

```bash
# READ-ONLY
sudo /usr/local/sbin/ptsc-devops-status
```

Application VM:

```bash
# READ-ONLY — select exactly the environment assigned to this host
sudo /usr/local/sbin/ptsc-app-status
```

Data VM:

```bash
# READ-ONLY
sudo /usr/local/sbin/ptsc-data-status
```

Do not run `gitlab-rake gitlab:check` ad hoc as part of the daily routine. The root-owned weekly `ptsc-devops-full-check` timer runs it on the final VM; daily checks remain limited to fixed service status, HTTPS, Registry pull health, and the last successful pipeline/backup timestamps.

### 25.3 UAT deployment

CI is the normal deployment path. A novice operator should not SSH to assemble ad hoc commands.

1. Confirm the merge SHA passed every required GitLab CI gate.
2. Confirm the UAT environment variables and frontend build variables match the site inventory.
3. Record current and candidate image digests, not only mutable tag names.
4. Confirm the most recent UAT database backup and available disk space.
5. Trigger the serialized UAT deployment job.
6. Watch migration, backend/frontend start, internal health, and proxy-path smoke output.
7. Execute authentication, upload/download/delete, SSE, and one key proposal workflow.
8. Record evidence and soak for the approved period.

Controlled fallback invocation, only inside the protected UAT deploy job after the target forced-command interface has been implemented and tested:

```bash
# UAT-CHANGE — CI job; SSH_KNOWN_HOSTS and UAT key are protected file variables
ssh -o BatchMode=yes -o StrictHostKeyChecking=yes \
  -o UserKnownHostsFile="$SSH_KNOWN_HOSTS" \
  -i "$UAT_DEPLOY_KEY" \
  ptsc-ci-deploy@sti-stage.infra.sti.ptsc.com.vn \
  "deploy <full-commit-sha> \
sti-registry.ptsc.com.vn/<group>/<project>/backend@sha256:<backend-digest> \
sti-registry.ptsc.com.vn/<group>/<project>/frontend@sha256:<uat-frontend-digest>"
```

At the time this plan was written, the forced-command helpers do not exist and the current repository deployment script still starts local PostgreSQL/MinIO and checks loopback paths. The command above documents the target CI interface; it is not permission to run the current script against the five-VM design. Do not copy a repository bundle or arbitrary script to the app host through the deploy identity.

### 25.3.1 One-time environment bootstrap

Baseline seeding is **not** part of a normal UAT or Production release. The current UAT deploy path seeds baseline data automatically, and the current seeder can create/grant an initial administrator; the target design replaces that behavior with one root-owned `bootstrap-environment.sh` procedure.

Use it only for a confirmed-empty new environment, after the database/bucket identity, backup baseline, change ticket, operator/reviewer, and Product Owner approval for Production are recorded. It must:

1. validate the root-owned host/environment marker and prove the target database is empty or matches the expected bootstrap fingerprint;
2. run the one migration job first, then run only the approved baseline seed profile exactly once;
3. issue any initial administrator credential through the approved vault/recovery process, require first-use rotation, and record the account identifier—not the secret—in the evidence;
4. never enable `PTSC_ALLOW_BASELINE_SEED_PROD` or `PTSC_CREATE_INITIAL_ADMIN` in ordinary deploy environments; enable any required bootstrap gate only inside the short-lived root-owned bootstrap operation; and
5. disable/remove the bootstrap gate immediately afterward, verify a second invocation stops without mutation, and attach the results to the change record.

Normal UAT and Production releases neither seed nor create administrators. A required reference-data change is a separately approved migration/seed change with idempotence, rollback/recovery impact, and business ownership explicitly recorded.

### 25.4 Production deployment

Production deployment is a reviewed change, not a copy of a developer’s UAT terminal history.

1. Promote the exact backend digest that passed UAT. Because Vite currently bakes environment values into the frontend, build the Production frontend from the same validated source SHA using the approved Production variables, record its new digest, and test that exact Production artifact in a Production-like isolated preview. Do not deploy the UAT frontend or claim that its digest can be promoted unchanged.
2. Confirm approved change ID, Product Owner release decision, operator, reviewer, start/end window, rollback SHA, and communication channel.
3. Confirm off-host PostgreSQL/MinIO backups and their checksums; verify free space on all affected VMs.
4. Confirm no active long-running workflow or maintenance job conflicts with migration.
5. Put a visible maintenance notice in place only if the approved change requires it.
6. Trigger the protected-branch, protected-variable/Runner, manual Production job. GitLab CE still needs the recorded procedural Product Owner gate described in section 8.3. One person operates; the other reads the checklist and records results.
7. Observe migration, container state, internal health, PTSC client-facing proxy path, login/refresh, file operations, SSE, and one read-only business query.
8. Keep the previous release images and metadata. Close the change only after the agreed observation period.

Never restore a database merely because an application image deployment failed. Application rollback and database recovery are separate decisions; a migration compatibility problem requires the migration owner and incident lead to choose the documented recovery boundary.

### 25.5 Application rollback

Rollback restores exact prior application images. It is not a substitute for database restoration.

```bash
# UAT-CHANGE or PROD-CHANGE according to environment
# Requires: approved incident/change record, second reviewer, known prior SHA,
# completion of the section 11 target-script refactor, the matching protected
# environment key, and an independently verified known_hosts file.
ssh -o BatchMode=yes -o StrictHostKeyChecking=yes \
  -o UserKnownHostsFile="$SSH_KNOWN_HOSTS" \
  -i "$ENVIRONMENT_DEPLOY_KEY" \
  ptsc-ci-deploy@<assigned-app-node-fqdn> \
  "rollback <known-good-full-sha>"
```

After rollback, run the same proxy-path smoke tests as deployment. The current repository rollback script checks `127.0.0.1`; it must be updated to use target container health plus private-upstream and client-facing proxy checks before this procedure becomes operational. If the old application cannot read the migrated schema, stop and use the migration-specific recovery decision from the approved release plan—do not improvise a downgrade.

### 25.6 Backup verification and restore drill

For each backup job, monitoring must prove:

- the job exited successfully;
- the artifact exists off-host;
- the expected checksum verifies at the off-host location;
- the artifact age is within the RPO;
- the last scheduled isolated restore drill passed.

Until the target code below is implemented and its negative test has passed, `make restore-drill` is prohibited against every shared Data VM, including `STI-DATA-01`. A database-name prefix is not a server safety control.

Required target-code preflight, to be placed inside `scripts/ops/restore-drill.sh` **before** any create/drop/restore operation:

```bash
# TEMPLATE — target restore-drill server guard; all values are non-secret
set -euo pipefail
identity_file=/etc/ptsc-drill/identity  # root-owned 0644: drill|fqdn|private-ip|port|server-marker
live_ips_file=/etc/ptsc-drill/live-data-ips  # root-owned 0644; one current/live IP per line
[[ -r "$identity_file" && -r "$live_ips_file" ]] || {
  echo 'STOP: isolated drill identity/deny-list missing' >&2; exit 1;
}
[[ -z "${PGOPTIONS:-}" ]] || { echo 'STOP: PGOPTIONS is forbidden for a drill' >&2; exit 1; }
IFS='|' read -r expected_env expected_host expected_ip expected_port expected_marker extra < "$identity_file"
[[ "$expected_env" == drill && -z "${extra:-}" && "${PGHOST:?Set isolated PGHOST}" == "$expected_host" && \
   "${PGPORT:-5432}" == "$expected_port" ]] || {
  echo 'STOP: target is not the fixed isolated drill FQDN/port' >&2; exit 1;
}

mapfile -t resolved_ips < <(getent ahostsv4 "$expected_host" | awk '{print $1}' | sort -u)
[[ "${#resolved_ips[@]}" -eq 1 && "${resolved_ips[0]}" == "$expected_ip" ]] || {
  echo 'STOP: drill DNS is absent, ambiguous, or points to an unexpected IP' >&2; exit 1;
}
grep -Fxq "$expected_ip" "$live_ips_file" && {
  echo 'STOP: drill target resolves to a recorded live-data IP' >&2; exit 1;
}

IFS='|' read -r server_ip server_port server_marker < <(psql -X -v ON_ERROR_STOP=1 -At -F '|' -d postgres -c \
  "SELECT coalesce(inet_server_addr()::text, ''), inet_server_port(), ptsc_ops.drill_server_identity()")
[[ "$server_ip" == "$expected_ip" && "$server_port" == "$expected_port" && \
   "$server_marker" == "$expected_marker" ]] || {
  echo 'STOP: connected PostgreSQL server identity does not match the isolated drill record' >&2; exit 1;
}
```

The credential used for this preflight and drill must be issued only to the isolated drill server; it must be denied by firewall and PostgreSQL rules on `STI-DATA-01`. Implement a non-mutating `--preflight` mode and retain a test where `PGHOST=192.168.23.224` is rejected before a database is created. A reviewer verifies that test before enabling the destructive path.

Do **not** use a client-settable custom PostgreSQL setting such as `current_setting('ptsc.environment')` as the server identity. On the isolated drill server only, create a narrowly granted, `SECURITY DEFINER` function owned by the PostgreSQL superuser that reads a root-owned marker file mounted into the container. The drill role cannot alter the function, its schema, the marker file, DNS, or the live-IP deny-list:

```sql
-- TEMPLATE — run only as the isolated drill server's PostgreSQL superuser
CREATE SCHEMA IF NOT EXISTS ptsc_ops AUTHORIZATION postgres;
REVOKE ALL ON SCHEMA ptsc_ops FROM PUBLIC;

CREATE OR REPLACE FUNCTION ptsc_ops.drill_server_identity()
RETURNS text
LANGUAGE sql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$ SELECT btrim(pg_read_file('/etc/postgresql/ptsc/drill-server-id')) $$;

REVOKE ALL ON FUNCTION ptsc_ops.drill_server_identity() FROM PUBLIC;
GRANT USAGE ON SCHEMA ptsc_ops TO ptsc_drill_admin;
GRANT EXECUTE ON FUNCTION ptsc_ops.drill_server_identity() TO ptsc_drill_admin;
```

The root-owned marker file must contain the exact non-secret marker recorded in `/etc/ptsc-drill/identity`; failure to read the file/function is a safe stop. The final implementation also rejects `PGOPTIONS`, requires the fixed drill FQDN to resolve to exactly one non-live IP, and compares the connected server's own IP/port plus marker—not merely a DNS lookup.

Examples:

```bash
# READ-ONLY — use a copied backup in the isolated drill environment
sha256sum -c SHA256SUMS
pg_restore --list ptsc_uat.dump | sed -n '1,20p'

# DESTRUCTIVE — creates and drops a database; isolated drill server only

# READ-ONLY precheck — target refactor must enforce this same check inside the script
DUMP='/absolute/path/to/ptsc_uat.dump' \
  /opt/evolution-ptsc/scripts/ops/restore-drill.sh --preflight

# DESTRUCTIVE — only after a root-owned approved recovery record exists.
# <CHANGE-ID> is an identifier, not a command, action name, or path.
sudo /usr/local/sbin/ptsc-recovery-control <CHANGE-ID>
```

The existing restore-drill script protects live database names only by requiring a `ptsc_drill` target prefix; that does **not** prevent it from creating/dropping a drill-named database on the live cluster. Do not run it against the shared Data VM until the server-marker guard is implemented and tested. A complete quarterly exercise also restores MinIO objects/configuration, starts an isolated application copy, verifies login and core data, and records elapsed time against the approved RTO.

### 25.7 Patch and version upgrade workflow

For operating system, Docker, Nginx, GitLab, PostgreSQL, MinIO, language/runtime, or application dependency upgrades:

1. Add the current and proposed versions to the version register.
2. Read upstream release, security, compatibility, and upgrade-path notes.
3. Identify downgrade/restore constraints and the exact backup required.
4. Test the exact version transition in an isolated environment, then UAT.
5. Run integration, performance, backup, and restore checks.
6. Soak for the approved period and review logs/capacity.
7. Schedule Production with rollback evidence and a second operator.
8. Update the manifest, diagrams, runbooks, and known-risk register.

Never enable unattended major-version upgrades. GitLab required stops, PostgreSQL data-format changes, and the archived MinIO binary each require component-specific review.

### 25.8 Joiner, mover, and leaver procedure

For every account change, use a ticket/change ID and record requester, approver, implementer, roles before/after, timestamp, and verification.

- **Joiner:** give the least privilege required; start with read-only UAT; require MFA; issue an individual account and SSH key; do not share the two developers’ accounts.
- **Mover:** recertify all GitLab, VM, vault, database, MinIO, monitoring, DNS, and certificate rights; remove obsolete roles before adding elevated ones.
- **Leaver:** disable individual accounts and keys immediately at the agreed departure time; revoke active sessions/tokens; rotate any secret the person could export or knew; verify scheduled jobs and automation still have a company-owned owner.
- **Emergency account:** store through company-controlled break-glass custody, alert on use, review after every use, and rotate immediately afterward.

Use a system checklist for every personnel event: HR/manager trigger, requested deadline, device/VPN/IdP/email/group ownership, GitLab/Runner/host/vault/database/MinIO/monitoring/DNS/CA/backup removal, secret-exposure assessment, automation/calendar/ticket reassignment, independent failed-login verification, and evidence reviewer. A leaver is not complete until the previous identity cannot authenticate and no scheduled task or shared mailbox is orphaned.

Quarterly, compare the access register to actual GitLab members, Runner tokens, `/etc/passwd`/SSH authorized keys, sudoers, vault groups, database roles, MinIO users, monitoring recipients, DNS/certificate admins, and backup-destination permissions.

## 26. Troubleshooting and incident runbook

The goal of first response is to protect data and collect evidence, not to make the alert disappear. Never expose a private port, disable TLS verification, delete data, restart every VM, or restore a database as a diagnostic shortcut.

### 26.1 Severity and response targets

Management must approve the final service targets. Until then, use this operational baseline:

| Severity | Examples | Initial acknowledgement | Update rhythm | Authority |
| --- | --- | ---: | ---: | --- |
| S1 critical | Production unavailable; suspected data loss/corruption; active credential compromise; backups unusable during an incident | 15 minutes | Every 30 minutes | Incident lead; two-person rule for destructive recovery |
| S2 high | Major function unavailable; severe degradation; UAT blocked near release; backup/RPO breach without current outage | 30 minutes | Every 60 minutes | Primary operator plus reviewer |
| S3 normal | Limited defect; non-urgent capacity warning; failed non-critical scheduled job | Same business day | At agreed milestones | Assigned owner |

If the team cannot meet these targets outside business hours, document the actual support window and escalation contract. Do not promise 24×7 support informally.

The `communications.md` site record must name the S1/S2 recipients, incident lead/recorder backup, primary and fallback communication channels, contact method, business spokesperson, security/privacy escalation trigger, and approved message templates. Each template states impact, known facts, next update time, workaround status, and whether data/security impact is being investigated. Test the call tree during every semiannual disaster exercise.

### 26.2 First 15 minutes

1. Open an incident record; note detection time in UTC and local time, reporter, symptoms, affected users, and last known good time.
2. Name one incident lead and one recorder. Pause deployments, rotations, upgrades, and unrelated changes.
3. Decide whether the symptom is external access, proxy, application, database, object storage, GitLab/Registry, or host capacity.
4. Capture the current release SHA/digest, recent changes, host clocks, service status, disk/inode use, and relevant bounded logs.
5. Protect evidence. Do not paste secrets, cookies, Authorization headers, presigned URLs, or raw environment files into chat/tickets.
6. Communicate impact and next update time. State what is known and unknown; do not guess a cause.

Safe evidence bundle commands:

```bash
# READ-ONLY service diagnostic — creates a new private /tmp evidence directory;
# output still requires secret review before transfer
incident_dir="$(mktemp -d /tmp/sti-incident-XXXXXXXX)"
chmod 0700 "$incident_dir"
{
  date -u +%FT%TZ
  hostname -f
  uptime
  free -h
  df -hT
  df -ih
  systemctl --failed --no-pager
} >"$incident_dir/host-summary.txt" 2>&1

journalctl --since '-30 minutes' --no-pager -u nginx \
  >"$incident_dir/nginx-journal.txt" 2>&1
```

Review every collected file before transferring it. Application logs may contain email addresses, object keys, or request metadata even when secrets are correctly redacted.

### 26.3 Bounded diagnostic commands

Proxy VM: begin with `sudo /usr/local/sbin/ptsc-proxy-status`. The commands below are **ROOT-ONLY incident diagnostics** for the designated technical primary or a reviewed temporary privileged responder; they are not ordinary-operator sudoers entries.

```bash
# ROOT-ONLY / READ-ONLY
sudo nginx -t
sudo ss -lntp | grep -E ':(80|443)[[:space:]]'
curl -vk --max-time 10 --resolve sti-stage.ptsc.com.vn:443:<proxy-ip> \
  https://sti-stage.ptsc.com.vn/health
sudo journalctl -u nginx --since '-15 minutes' --no-pager | tail -n 200
```

`curl -k` is allowed only in this diagnostic command to distinguish trust-chain failure from routing failure. It is not an application configuration and must never be added to CI, health monitoring, or normal clients.

Application VM: begin with `sudo /usr/local/sbin/ptsc-app-status`. The commands below are **ROOT-ONLY incident diagnostics** for the designated technical primary or a reviewed root-owned diagnostic dispatcher; they are not entries in ordinary-operator sudoers.

```bash
# ROOT-ONLY / READ-ONLY — choose only the environment assigned to this host
app_env='<uat-or-production>'
app_compose=/opt/evolution-ptsc/scripts/compose-app.sh
sudo "$app_compose" "$app_env" ps
sudo "$app_compose" "$app_env" logs --since 15m --tail 200 backend
backend_id="$(sudo "$app_compose" "$app_env" ps -q backend)"
test -n "$backend_id" || { echo 'STOP: backend container is absent' >&2; exit 1; }
sudo docker inspect --format '{{.Name}} {{.State.Status}} {{.State.Health.Status}}' \
  "$backend_id"
sudo "$app_compose" "$app_env" exec -T backend python -c \
  "import urllib.request; print(urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=5).read().decode())"
```

Data VM: begin with `sudo /usr/local/sbin/ptsc-data-status`. The commands below are **ROOT-ONLY incident diagnostics**; the backup identity and ordinary operators receive neither a Docker group nor generic Compose sudo access.

```bash
# ROOT-ONLY / READ-ONLY
data_compose=/opt/ptsc-data/scripts/compose-data.sh
sudo "$data_compose" ps
sudo "$data_compose" logs --since 15m --tail 200 postgres
sudo "$data_compose" logs --since 15m --tail 200 minio
sudo "$data_compose" exec -T postgres pg_isready -U postgres
sudo "$data_compose" exec -T -u postgres postgres psql -U postgres -d postgres -X -v ON_ERROR_STOP=1 \
  -c "SELECT now(), pg_is_in_recovery(), count(*) AS connections FROM pg_stat_activity;"
sudo "$data_compose" exec -T minio mc ready local
```

DevOps VM: begin with `sudo /usr/local/sbin/ptsc-devops-status`. The commands below are **ROOT-ONLY incident diagnostics**; routine GitLab/Runner observation goes through the fixed status dispatcher.

```bash
# ROOT-ONLY / READ-ONLY
sudo gitlab-ctl status
sudo gitlab-rake gitlab:check SANITIZE=true
sudo gitlab-runner verify
sudo journalctl -u gitlab-runner --since '-15 minutes' --no-pager | tail -n 200
```

Do not use `docker compose down`, `gitlab-ctl restart`, host reboot, `VACUUM FULL`, `REINDEX`, MinIO healing/admin repair, or filesystem repair until a component-specific diagnosis and approved recovery step require it.

### 26.4 Symptom-to-check decision table

| Symptom | First checks | Common boundary | Safe next action | Never do as a shortcut |
| --- | --- | --- | --- | --- |
| Browser cannot resolve STI name | Client DNS lookup; proxy IP in site inventory; DNS change log | Corporate DNS | Escalate DNS evidence to DNS owner | Add public DNS or edit many client hosts files |
| TLS warning/expired certificate | `openssl s_client`; timer status; issuer logs; system time | Proxy/certificate process | Restore valid cert chain and validate Nginx before reload | Disable verification or serve HTTP to users |
| HTTP 502/504 | Nginx error log; upstream IP/port; app health; firewall | Proxy-to-app path or app | Fix the failed boundary; rerun proxy smoke | Publish app port to clients |
| Frontend opens but API fails | backend `/health`; `/api/` route; browser network; frontend build-time URL | Proxy route or baked frontend config | Compare deployed image digest/build manifest to environment | Edit built JS in a running container |
| Users log out after refresh | proxy cookie headers; backend refresh logs; server time; JWT settings | Auth/proxy/config | Compare secret/version/config checksums without printing values | Rotate JWT secret during incident without impact review |
| SSE does not update | `/api/` buffering rules; SSE ticket request; browser/network timeout | Proxy buffering/timeouts | Verify `proxy_buffering off` only on the intended SSE path | Disable buffering globally without testing |
| Upload works but download URL fails | browser-facing `S3_PUBLIC_ENDPOINT`; files vhost route; object existence; signature clock | Proxy/MinIO/signing config | Test signed URL through the proxy and confirm time sync | Expose MinIO API directly or make bucket public |
| `SignatureDoesNotMatch` | endpoint/host/scheme, proxy headers, clocks, key mapping | S3 signing boundary | Correct the configured external endpoint; retest real integration suite | Log presigned URLs or secret keys |
| API health reports DB unavailable | `pg_isready`; source firewall; `pg_hba.conf`; TLS; connection count | App-to-DB path or DB capacity | Correct access/capacity with reviewed change | Restore DB, weaken `pg_hba`, or grant superuser |
| PostgreSQL disk warning | filesystem and inode trend; WAL/archive backlog; largest DB/table | Capacity/backup/PITR | Freeze non-essential changes at threshold and expand/clean approved targets | Delete `pg_wal` or data-directory files |
| MinIO disk warning | filesystem/inodes; object growth; backup status; incomplete multipart uploads | Capacity/object lifecycle | Add approved capacity or apply reviewed lifecycle policy | Delete the live data directory or use unreviewed `mc rm` |
| Registry pull fails | proxy TLS; Registry health; deploy-token expiry/scope; CA trust; image digest | GitLab/Registry/auth | Renew least-privilege deploy token or trust chain | Use a developer PAT or insecure Registry |
| Runner offline/job stuck | runner verify; tags; protected status; disk; concurrent job | Runner configuration/capacity | Drain and repair Runner; retry a safe validation job | Enable privileged mode or mount Docker socket |
| Deployment health fails | candidate logs; migration output; exact image digest; previous release metadata | Release/application | Use application rollback if schema remains compatible | Automatically restore DB or delete release metadata |
| Backup missed RPO | timer/job logs; destination; credential; space; checksum | Backup path | Treat as S2, restore protection immediately, test newest valid copy | Mark successful based only on local file existence |

### 26.5 Controlled restart

A restart is a change and must name one service, one reason, and one validation. Prefer the narrowest possible unit. An ordinary operator does **not** call Docker Compose directly: the reviewer first finalizes the one-action record described in section 24.12, then the approved dispatcher performs that exact action and its fixed validation.

```bash
# UAT-CHANGE or PROD-CHANGE — only after the root-owned approved record exists.
# <CHANGE-ID> must be the strict identifier recorded in that file, not a path.
sudo /usr/local/sbin/ptsc-ops-change-control <CHANGE-ID>

# READ-ONLY — the action result must include the fixed service health and Proxy
# smoke result. Independently confirm the ordinary status view after the change.
sudo /usr/local/sbin/ptsc-app-status
```

The dispatcher records the target service, previous state, request ID, start/end time, health result, and Proxy result in the change evidence; it never accepts a substitute service name or command. The backend must remain a single worker unless the code’s APScheduler ownership model is changed and verified. Do not “fix” load by increasing the worker replica count.

### 26.6 Recovery escalation boundary

Stop and invoke the section 12 recovery plan when any of these is true:

- confirmed or suspected data corruption/loss;
- production database cannot start after ordinary diagnosis;
- required application rollback is schema-incompatible;
- MinIO objects or metadata are missing from both live storage and normal access;
- GitLab requires restore of encrypted data, repositories, or Registry state;
- filesystem, host, or VM failure requires rebuild;
- compromise may have exposed privileged credentials.

Before destructive recovery, preserve the failed state when feasible, identify the recovery point, verify backup checksums, build a clean isolated target, and record who authorized the action. A novice must never perform the first Production restore alone.

### 26.7 Incident closure and learning

An incident is closed only after service validation, data-integrity checks, user impact statement, temporary-change removal, monitoring recovery, and assigned corrective actions. The post-incident record must include:

```text
Incident ID:
Severity:
Start / detection / acknowledgement / recovery / closure times:
Impact and affected environments:
Last known good state:
Timeline of commands and decisions:
Technical cause and contributing conditions:
Data-integrity result:
Backup/restore involvement:
What detected the incident; what should have detected it:
Corrective actions, owners, deadlines, verification:
Runbook/document changes:
Approvers:
```

Run a no-blame review for S1/S2 incidents within five business days. Convert every useful discovery into a monitored signal, test, runbook correction, or access/control improvement.

## 27. Recurring maintenance calendar

The calendar is part of the service, not optional administrative work. Put each task into a company-owned tracker with a named primary and backup owner. A missed backup, restore drill, certificate test, access review, or lifecycle decision is itself an operational exception.

### 27.1 Cadence table

| Cadence | Required work | Evidence | Failure response |
| --- | --- | --- | --- |
| Continuous/5 min | External proxy health, certificate validity, VM/service health, disk/inodes, DB/MinIO readiness, backup age | Monitoring event history | Page/notify according to S1–S3 severity |
| Daily | Review alerts, failed systemd units, backup completion/off-host verification, GitLab/Runner state, disk trend | Daily dashboard/check record | Open incident for missed RPO or service failure |
| Weekly | Review capacity growth, failed logins/security events, Runner queue, Registry cleanup preview, stale alerts, time synchronization | Weekly operations record | Assign remediation owner/date |
| Monthly | Patch review; explicit version inventory; dependency/security results; sample PostgreSQL and MinIO recovery; inactive accounts/tokens; documentation drift | Approved maintenance record | Defer only with risk owner and expiry date |
| Quarterly | Full isolated application/PostgreSQL/MinIO restore; isolated exact-version GitLab/Registry restore; temporary Proxy rebuild; certificate renewal dry run; access recertification; secret inventory; firewall/DNS/proxy review; novice failover exercise; plan review | Separate signed evidence for each restore/rebuild and review | Production readiness becomes conditional until remediated |
| Semiannual | Disaster exercise including loss of one VM **and**, on alternate cycles, a multi-VM/power-or-hypervisor-domain cold start; verify dependency order for storage, DNS, NTP, backup, Proxy, GitLab, and application recovery; recovery-time measurement; capacity forecast; authorized-maintainer access review | Exercise report and management decisions | Fund/plan capacity or support gap |
| Annual | OS/application/PostgreSQL/object-storage lifecycle review; architecture and risk register; RPO/RTO approval; asset/support renewal; emergency-contact exercise | Annual service review | Explicit accept/replace/upgrade decision |
| On every release | Immutable artifact provenance, migration review, backup, smoke, business validation, rollback evidence | Release record | Do not close failed/partial release |
| On personnel change | Disable/reassign access, rotate exposed secrets, transfer schedules and documentation | Joiner/mover/leaver record | Treat unexplained access as security incident |

### 27.2 Capacity thresholds

Use trends, not only point-in-time percentages. Apply these initial thresholds to disk space **and inodes** on every relevant mount; revise them after three months of measurements:

| Utilization | State | Required action |
| ---: | --- | --- |
| `<70%` | Normal | Track weekly growth and projected exhaustion date |
| `70–79%` | Warning | Open capacity task; validate cleanup/retention; forecast procurement lead time |
| `80–89%` | High | Schedule expansion; postpone large imports/upgrades; review daily |
| `90–94%` | Critical | S2; freeze non-essential writes/releases; execute approved expansion or cleanup |
| `≥95%` | Emergency | S1 risk of outage/corruption; incident lead controls all actions |

Also alert when:

- PostgreSQL connections exceed 70% of the approved limit (warning) or 85% (high);
- latest verified off-host backup is older than the approved RPO;
- certificate lifetime is below 30/14/7 days;
- GitLab/Runner job queue or duration exceeds the measured baseline for three successive checks;
- forecasted storage exhaustion is within twice the procurement lead time;
- log volume, Registry layers, database/WAL, or MinIO objects grow materially faster than the prior four-week baseline.

Example read-only capacity snapshot:

```bash
# READ-ONLY
date -u +%FT%TZ
df -P -h
df -P -i
sudo docker system df

# Data VM PostgreSQL; explicit loopback TCP + restricted inspection credential
export PGPASSFILE=/etc/ptsc-data/postgres/inspection.pgpass
psql -X -v ON_ERROR_STOP=1 -h 127.0.0.1 -p 5432 \
  -U '<approved-inspection-role>' -d postgres <<'SQL'
SELECT datname, pg_size_pretty(pg_database_size(datname)) AS size
FROM pg_database
WHERE datallowconn
ORDER BY pg_database_size(datname) DESC;
SELECT state, count(*) FROM pg_stat_activity GROUP BY state ORDER BY state;
SQL
```

`docker system prune`, Registry cleanup, database maintenance, and MinIO deletion are changes, not monitoring commands. Preview the exact deletion set and protect release/backup dependencies first.

### 27.3 Secret and credential lifecycle

Keep a secret register that stores metadata—not secret values—with owner, system, environment, purpose, custody location, issue date, last rotation, next rotation, and dependent services.

Initial maximum rotation intervals, subject to company policy:

| Credential | Routine interval | Also rotate when |
| --- | ---: | --- |
| Human SSH/GitLab/vault access | Review quarterly; keys at least annually | Leaver, lost device, suspected copy, role change |
| GitLab deploy/Runner tokens | 180 days or shorter supported expiry | Scope/owner change, Runner rebuild, exposure |
| PostgreSQL runtime/backup/provisioner roles | Annually | Exposure, personnel with plaintext knowledge leaves, environment clone |
| MinIO application/backup/root credentials | Annually; root kept break-glass only | Exposure, operator departure, policy/account rebuild |
| JWT/session signing secret | Annually with planned user-session impact | Exposure, unauthorized access, weak/unknown origin |
| Backup encryption credential | Annually with old-key retention for retained backups | Exposure or custody change |
| TLS certificate | Automated before expiry | Key compromise, hostname/issuer change |

Rotation procedure: inventory consumers, create new credential, update one environment at a time, validate, revoke old credential, search for unexpected failures, update metadata, and record evidence. Never rotate all environments and backup jobs simultaneously.

### 27.4 Patch-window checklist

```text
[ ] Component/current/target version and release notes recorded
[ ] Compatibility and required intermediate versions reviewed
[ ] Security urgency and deferral risk classified
[ ] Backup and component-specific restore tested
[ ] Exact UAT procedure passed and soak completed
[ ] Production window, owner, reviewer, users, and rollback agreed
[ ] Monitoring suppression is narrow and time-bounded
[ ] Post-change service, security, backup, and capacity checks passed
[ ] Version register, diagrams, and known issues updated
```

For GitLab, verify the required upgrade path and background migrations. For PostgreSQL, use supported upgrade/restore methods and never reuse a data directory with an incompatible major version. For the archived MinIO Community build, treat every continued use decision as an explicit risk acceptance and rerun the compatibility/security/backup tests.
