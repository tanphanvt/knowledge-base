# Gói bàn giao và nền tảng vận hành

> Phần §20–§23 của [Kế hoạch hạ tầng on-prem](README.md) (bản 1.4.01, 2026-08-10). Bối cảnh, trạng thái và cảnh báo Kong nằm ở [README.md](README.md) — đọc trước khi thi hành phần này.

## 20. Handover package and anti-lock-in evidence

Keep these artifacts in company-owned locations with appropriate secret separation:

- approved architecture/network diagram and IP/DNS/firewall inventory;
- exact OS, package, container tag/digest, SDK, and license manifest;
- reviewed Compose, Nginx, CI, provisioning, backup, restore, monitor, and deploy code;
- secrets **index** showing owner/scope/rotation/recovery location, without plaintext values;
- GitLab/Registry/Runner configuration and upgrade/restore history;
- PostgreSQL roles/databases/extensions and MinIO buckets/accounts/policies/config inventory;
- provider-neutral maintenance support matrix, named account scopes, escalation path, and access-review history;
- future Data Platform exchange design marked disabled, with proof that current DNS/firewall/IAM/config contains no connection;
- certificate issuer, renewal timer, challenge credential owner, and rebuild instructions;
- backup manifests, restore-drill evidence, measured RPO/RTO, and unresolved findings;
- release/change/incident records; and
- a quarterly sign-off that either developer can operate and recover every service without private information from a former employee.

Maintain an encrypted, access-audited emergency copy in a different failure domain from GitLab, the Proxy, and the primary vault. It contains only the minimum recovery material permitted by policy: role-based contacts/call tree, host fingerprints and inventory, bootstrap artifacts/locations, approved certificate/vault recovery instructions, and the procedure to obtain secrets—not plaintext credentials in a repository. Retrieve it during every disaster exercise and record the result.

## 21. Required site-specific handover pack

This repository must contain non-secret templates and evidence indexes. Live secrets remain in the approved vault and restricted server files.

Recommended handover layout:

```text
docs/operations/site/
├── README.md                         how to find records; no secrets
├── site-inventory.md                 final VM/IP/DNS/storage/owner values
├── dns-records.yaml                  node/service/legacy records, TTLs, consumers, certificate lineage
├── certificate-register.md           lineage, exact SANs, vhost, issuer, renewal and retirement
├── host-identity-register.md          root-owned marker value/checksum per app/data host
├── firewall-matrix.md                source, destination, port, owner, ticket
├── version-manifest.md               OS/package/image/application versions
├── recovery-objectives.md            approved RPO/RTO and business owner
├── recovery-control.md               approved recovery-control location, temporary network path, custody, and rehearsal evidence
├── control-records.env               non-secret, machine-validated owner/deputy/recovery-control expiry records
├── maintenance-contacts.md           role-based contacts and escalation
├── access-register.md                account owner/scope/review/expiry; no secret
├── changes/                           approved change result records
├── incidents/                         incident timelines and lessons
├── drills/                            restore/rebuild exercise evidence
└── rebuild/                           day-zero rebuild procedure per VM role
```

If policy forbids committing site details, keep the same structure in the approved internal document system and commit only a pointer plus owner. For every dispatcher and sign-off, materialize a versioned, checksummed, read-only non-secret export of that exact structure at the root-configured site-pack path; record its source revision and checksum in the change evidence. Never use an operator's working copy or create a private, personal copy as the only record.

Add `decision-register.md` (decision, options, accountable owner, evidence, effective date, expiry/review trigger), `dependency-register.md` (owner, support window/SLA, failure and RTO dependencies, escalation), `communications.md` (severity call tree, primary/backup channel, message templates), and a `rebuild/` directory containing one day-zero runbook per VM plus the approved offline artifact/version manifest. These records are mandatory before a novice team inherits Production responsibility.

### 21.1 Site-pack validation gate

Every site-specific runbook must be rendered from this inventory or use a root-owned inventory wrapper so a novice does not manually replace values while under pressure. Site-pack templates use the unambiguous token `__PTSC_REQUIRED_<FIELD>__`; generic angle brackets are documentation notation and are not treated as placeholders because legitimate Markdown autolinks or HTML may contain them. Run the target validator before every Production change and before handover sign-off. It validates required files/directories, explicit placeholder tokens and structured control fields. Record-specific validators must additionally validate the schema of DNS, host, certificate, firewall and recovery records before they become approved inputs. The validator processes only non-secret metadata and prints paths/field names—not the content of secret references.

```bash
#!/usr/bin/env bash
# TEMPLATE — scripts/ops/validate-site-pack.sh
set -euo pipefail

[[ "$#" -eq 1 ]] || { echo "Usage: $0 <site-pack-root>" >&2; exit 2; }
command -v rg >/dev/null 2>&1 || {
  echo 'STOP: approved ripgrep scanner is unavailable' >&2; exit 1;
}
site_root="$(realpath -e -- "$1")"
[[ -d "$site_root" ]] || { echo 'STOP: site pack is not a directory' >&2; exit 1; }

required=(
  README.md site-inventory.md dns-records.yaml certificate-register.md
  host-identity-register.md firewall-matrix.md version-manifest.md
  recovery-objectives.md recovery-control.md control-records.env
  maintenance-contacts.md access-register.md decision-register.md
  dependency-register.md communications.md
)
for relative_path in "${required[@]}"; do
  [[ -f "$site_root/$relative_path" ]] || {
    echo "STOP: missing required site-pack record: $relative_path" >&2
    exit 1
  }
done

# Evidence directories are part of the handover contract even when initially empty.
required_directories=(changes incidents drills rebuild)
for relative_path in "${required_directories[@]}"; do
  [[ -d "$site_root/$relative_path" ]] || {
    echo "STOP: missing required site-pack directory: $relative_path" >&2
    exit 1
  }
done

# The final site pack is data, not a template. Match only explicit operational
# tokens; do not reject legitimate HTML/autolinks merely because they use <...>.
# List filenames only on failure.
placeholder_re='__PTSC_REQUIRED_[A-Z0-9_]+__|(^|[^[:alnum:]_])(TBD|TO_BE_SET|REPLACE_ME)([^[:alnum:]_]|$)'
if placeholder_matches="$(rg -l --pcre2 "$placeholder_re" "$site_root")"; then
  printf '%s\n' "$placeholder_matches" >&2
  echo 'STOP: site pack contains unresolved operational placeholders' >&2
  exit 1
else
  scan_status=$?
  [[ "$scan_status" -eq 1 ]] || {
    echo 'STOP: site-pack placeholder scan failed' >&2; exit 1;
  }
fi

declare -A control=()
allowed_keys=(
  SITE_PACK_SCHEMA RECOVERY_CONTROL_LOCATION RECOVERY_CONTROL_MODE
  RECOVERY_CONTROL_BUILD_REF RECOVERY_CONTROL_READY_MINUTES
  RECOVERY_CONTROL_RTO_BUDGET_MINUTES RECOVERY_CONTROL_ROLE_REF
  RECOVERY_CONTROL_EXPIRES_UTC ALTERNATE_REVIEWER_ID
  ALTERNATE_REVIEWER_EXPIRES_UTC PRODUCT_OWNER_DEPUTY_ID
  PRODUCT_OWNER_DEPUTY_EXPIRES_UTC
)
while IFS='=' read -r key value; do
  [[ -z "$key" || "$key" == \#* ]] && continue
  [[ "$key" =~ ^[A-Z0-9_]+$ && -n "$value" && -z "${control[$key]+x}" ]] || {
    echo 'STOP: malformed or duplicate control-record field' >&2; exit 1;
  }
  case " ${allowed_keys[*]} " in *" $key "*) ;; *)
    echo "STOP: unexpected control-record field: $key" >&2; exit 1 ;;
  esac
  control[$key]="$value"
done <"$site_root/control-records.env"

for key in "${allowed_keys[@]}"; do
  [[ -n "${control[$key]:-}" ]] || {
    echo "STOP: missing control-record field: $key" >&2; exit 1;
  }
done
[[ "${control[SITE_PACK_SCHEMA]}" == 1 ]] || {
  echo 'STOP: unsupported site-pack schema' >&2; exit 1;
}
[[ "${control[RECOVERY_CONTROL_MODE]}" =~ ^(pre-provisioned|on-demand)$ ]] || {
  echo 'STOP: invalid RECOVERY_CONTROL_MODE' >&2; exit 1;
}
[[ "${control[RECOVERY_CONTROL_READY_MINUTES]}" =~ ^[1-9][0-9]*$ &&
   "${control[RECOVERY_CONTROL_RTO_BUDGET_MINUTES]}" =~ ^[1-9][0-9]*$ ]] || {
  echo 'STOP: recovery-control time budgets must be positive integer minutes' >&2
  exit 1
}
(( 10#${control[RECOVERY_CONTROL_READY_MINUTES]} <=
   10#${control[RECOVERY_CONTROL_RTO_BUDGET_MINUTES]} )) || {
  echo 'STOP: recovery-control ready time exceeds its RTO budget' >&2
  exit 1
}
now_epoch="$(date -u +%s)"
for key in RECOVERY_CONTROL_EXPIRES_UTC ALTERNATE_REVIEWER_EXPIRES_UTC PRODUCT_OWNER_DEPUTY_EXPIRES_UTC; do
  expiry_epoch="$(date -u -d "${control[$key]}" +%s 2>/dev/null)" || {
    echo "STOP: invalid UTC expiry field: $key" >&2; exit 1;
  }
  (( expiry_epoch > now_epoch )) || {
    echo "STOP: expired control-record field: $key" >&2; exit 1;
  }
done

echo 'OK: required site-pack records and control expiries are present'
```

`rg`/ripgrep is a mandatory, pinned operating dependency for this controller path; record its package/version/source in `version-manifest.md`. A missing scanner, unsupported PCRE2 mode, unreadable site-pack file, or scan error is a safe stop. `control-records.env` contains no password, token, private key, presigned URL, or plaintext secret. It is parsed as data—not sourced as shell code—and uses this exact non-secret shape:

```dotenv
SITE_PACK_SCHEMA=1
RECOVERY_CONTROL_LOCATION=__PTSC_REQUIRED_RECOVERY_CONTROL_LOCATION__
RECOVERY_CONTROL_MODE=__PTSC_REQUIRED_PRE_PROVISIONED_OR_ON_DEMAND__
RECOVERY_CONTROL_BUILD_REF=__PTSC_REQUIRED_PINNED_IMAGE_OR_BUILD_CHECKSUM__
RECOVERY_CONTROL_READY_MINUTES=__PTSC_REQUIRED_MEASURED_READY_MINUTES__
RECOVERY_CONTROL_RTO_BUDGET_MINUTES=__PTSC_REQUIRED_RTO_BUDGET_MINUTES__
RECOVERY_CONTROL_ROLE_REF=__PTSC_REQUIRED_VAULT_REFERENCE_WITHOUT_SECRET__
RECOVERY_CONTROL_EXPIRES_UTC=__PTSC_REQUIRED_UTC_RFC3339_TIMESTAMP__
ALTERNATE_REVIEWER_ID=__PTSC_REQUIRED_INDIVIDUAL_ACCOUNT_ID__
ALTERNATE_REVIEWER_EXPIRES_UTC=__PTSC_REQUIRED_UTC_RFC3339_TIMESTAMP__
PRODUCT_OWNER_DEPUTY_ID=__PTSC_REQUIRED_INDIVIDUAL_ACCOUNT_ID__
PRODUCT_OWNER_DEPUTY_EXPIRES_UTC=__PTSC_REQUIRED_UTC_RFC3339_TIMESTAMP__
```

The validator is an implementation gate, not proof that fields are truthful. The reviewer still verifies the records against the vault, access system, change authority, and rehearsal evidence before approving a Production change.

Each `rebuild/<vm>.md` runbook must state the exact OS release and ISO/image source, repository/signing-key fingerprints, partitions/mounts, service identities, firewall rules, base packages/versions, offline container/package/config artifact locations and checksums, bootstrap command, expected output, verification commands, rollback/rebuild decision, and evidence record. Rehearse one clean rebuild for every VM type before it becomes a handover claim; a checklist without a tested artifact source is not a rebuild procedure.

### 21.2 Site inventory template

```markdown
<!-- TEMPLATE — no passwords, tokens, private keys, or presigned URLs -->
| Asset | Final value | Owner | Backup/HA | Last verified | Evidence/ticket |
|---|---|---|---|---|---|
| Proxy VM/IP | STI-PROXY-01 / <IP> | <role> | <rebuild/second proxy> | <date> | <id> |
| DevOps VM/IP | STI-DEVOPS-01 / 192.168.23.221 | <role> | <backup> | <date> | <id> |
| Stage VM/IP | STI-STAGE / 192.168.23.222 | <role> | rebuildable | <date> | <id> |
| Production VM/IP | STI-PROD-01 / 192.168.23.223 | <role> | <backup> | <date> | <id> |
| Data VM/IP | STI-DATA-01 / 192.168.23.224 | <role> | off-host recovery | <date> | <id> |
| Backup target | <system/path-id> | <role> | separate failure domain | <date> | <id> |
| Certificate issuer | <corporate ACME> | <role> | account recovery | <date> | <id> |
| DNS authority/views/resolvers | <authoritative servers; internal/VPN views; recursive IPs; SOA negative TTL> | <role> | exported zone/intended-state copy | <date> | <id> |
```

For DNS, add one row per record rather than listing only one hostname per VM:

```markdown
| FQDN | Class | Environment/view | Type/target | Purpose/consumers | Positive TTL | TLS lineage | Owner | Status/retire-after | Ticket |
|---|---|---|---|---|---:|---|---|---|---|
| <name> | node/service/legacy/ptr | uat/prod/shared + <view> | A/CNAME/PTR + <target> | <purpose> | <seconds> | <lineage/none> | <role> | proposed/active/retiring | <id> |
```

### 21.3 Evidence record template

Every deploy, patch, rotation, restore, and proxy/data change should produce a short record:

```markdown
# <CHANGE-ID> — <short title>

- Environment/hosts:
- Operator and reviewer:
- Product Owner approval (Production only):
- Start/end time (UTC and Asia/Ho_Chi_Minh):
- Source SHA and image digests:
- Before-state versions/health/free space:
- Backup IDs/checksums and off-host verification:
- Commands/runbook version used:
- Validation results:
- Rollback decision/result:
- Alerts/incidents/unexpected differences:
- Follow-up owner and due date:
```

Do not paste full environment files, tokens, user data, object URLs, or sensitive logs into the record.

## 22. Operator workstation and access baseline

### 22.1 Required tools

An operator workstation needs:

- Git and SSH;
- a supported browser with MFA;
- Bash/Linux tooling for project scripts;
- Docker Engine with Compose v2 for local/UAT rehearsal where authorized;
- `curl`, `openssl`, `dig` (or the approved DNS diagnostic equivalent), `jq`, `sha256sum`, PostgreSQL client tools, and the approved frozen `mc` client when operating data services;
- project runtimes installed through `make install` (`uv`/Python and `pnpm`/Node requirements are locked by the repository); and
- access to the company vault, GitLab, ticket/evidence system, and approved internal DNS/VPN.

Do not install an unreviewed version of a CLI on Production merely because a command is missing. Record tool versions in the version manifest.

### 22.1.1 Administrative-device security gate

Before UAT write access—and again before Production access—record an attestation that the workstation is company-managed or explicitly approved, runs a supported fully patched OS, has endpoint protection/EDR, full-disk encryption, automatic screen lock, and current backup/recovery controls. Administrative work is not performed from a personal unmanaged device.

Use individual SSH keys protected by a passphrase or approved hardware-backed key, an agent with a bounded lifetime, and an approved `known_hosts` source. Do not store plaintext server, database, MinIO, vault, or CI credentials in local files, browser storage, shell history, screenshots, or chat. A lost/stolen device, suspected clipboard/secret exposure, or expired device posture immediately triggers VPN/IdP/session/key revocation, secret-exposure assessment, and the joiner/mover/leaver process.

### 22.2 Access sequence

Grant access progressively:

1. documentation and GitLab read access;
2. local development and CI log access;
3. UAT read-only access;
4. UAT change access after supervised practice;
5. Production read-only access;
6. Production change access only after the competency checklist in section 23.4; and
7. temporary break-glass privilege only under the incident process.

Verify SSH host fingerprints through an independent company channel before adding them to `known_hosts`. Never use `StrictHostKeyChecking=no` or runtime `ssh-keyscan` as identity verification.

### 22.3 First read-only host snapshot

Run on each assigned VM and store only the non-sensitive summary in the site inventory.

```bash
# READ-ONLY — run separately on each VM
set -u
hostname -f
whoami
date -Is
uname -a
df -hT
df -ih
free -h
ip -brief address
systemctl --failed --no-pager
```

Then run only the service-specific checks for that host:

```bash
# READ-ONLY — Proxy VM
sudo /usr/local/sbin/ptsc-proxy-status

# READ-ONLY — DevOps VM
sudo /usr/local/sbin/ptsc-devops-status

# READ-ONLY — Stage/Production app host; select the host's one approved environment
sudo /usr/local/sbin/ptsc-app-status

# READ-ONLY — Data VM
sudo /usr/local/sbin/ptsc-data-status
```

Do not attach raw `docker compose config`, environment output, or full logs to a ticket; they may reveal secrets.

## 23. Novice onboarding and competency path

### 23.1 Day 1 — understand before changing

- Read [project overview](../../project-overview-prd.md), [system architecture](../../system-architecture.md), [code standards](../../code-standards.md), this guide, [incident runbook](../incident-runbook.md), and [backup/restore runbook](../backup-restore-runbook.md).
- Confirm the five-VM diagram, service owners, current environment status, and whether this document is still `Conditional`.
- Receive named accounts and MFA; verify there is no shared personal credential.
- Locate the vault entry names, backup evidence, version manifest, and current/previous Production release IDs without opening secrets unnecessarily.
- Perform section 22 read-only checks with a supervisor.
- Make no Production change.

### 23.2 Week 1 — local build and test

Use a clean workstation clone. These commands affect only the local development environment when run from the repository root with `ENV=local`.

```bash
# UAT-CHANGE classification does not apply: LOCAL workstation only
git status --short
make env ENV=local
make install
make up
make db-init-docker
make test
make lint
make typecheck
make down
```

Expected result: tests/lint/typecheck pass, and the operator can explain which containers were started. If the worktree contains changes they did not create, stop and ask before cleaning/resetting anything.

`make reset-db` is destructive. A novice may use it only against a disposable local database after confirming `ENV=local`; never use it as an UAT/Production repair command.

### 23.3 Weeks 2–4 — supervised UAT practice

The novice must:

1. inspect an UAT release SHA/digests and compare them with GitLab artifacts;
2. distinguish a node record, canonical service record, and compatibility alias, then trace one DNS → Proxy → upstream path;
3. run the read-only proxy/app/data health checklist;
4. execute one supervised UAT deployment using the approved CI job;
5. identify the previous release and execute one supervised application rollback;
6. validate the newest DB/object backups and their off-host evidence;
7. run an isolated restore drill—not a Production restore;
8. inspect an expired-certificate simulation or ACME dry run;
9. trace one request ID through proxy and backend logs; and
10. write the evidence record without secrets or personal data.

### 23.4 Production-access competency checklist

Production change access is granted only when the operator can demonstrate and explain:

- [ ] which VM owns each service and which ports users may reach;
- [ ] why node names, service names, and compatibility aliases have different lifecycles, and where their source-of-truth records live;
- [ ] why exactly one backend worker/scheduler is required;
- [ ] why application rollback does not automatically reverse a DB migration;
- [ ] how to verify SHA/digest, SSH host key, certificate, backup checksum, and target hostname;
- [ ] how UAT/Production DB and MinIO access are separated;
- [ ] how to stop a change when backup, disk, migration, or version evidence is unsafe;
- [ ] how to use GitLab CI for deploy rather than an undocumented shell command;
- [ ] how to restore into an isolated target and verify it;
- [ ] how to escalate an incident and preserve evidence; and
- [ ] how to remove their own access without affecting a service account.

The assessor records pass/fail and remediation. Attendance alone is not competency.
