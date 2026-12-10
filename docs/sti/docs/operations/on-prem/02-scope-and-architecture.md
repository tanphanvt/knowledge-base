# Giả định, kiến trúc đích, mức tương thích của repo

> Phần §3–§5 của [Kế hoạch hạ tầng on-prem](./README.md) (bản 1.4.01, 2026-08-10). Bối cảnh, trạng thái và cảnh báo Kong nằm ở [README.md](./README.md) — đọc trước khi thi hành phần này.

## 3. Assumptions that must be confirmed before installation

The plan uses the agreed topology below. Record any changed value in the infrastructure inventory before running commands.

| Item | Planned value | Required confirmation |
| --- | --- | --- |
| GitLab/Registry VM | `STI-DEVOPS-01` — `192.168.23.221` | CPU, RAM, SSD capacity, backup target, outbound package access |
| UAT application VM | `STI-STAGE` — `192.168.23.222` | OS, SSH path, inbound user networks |
| Production application VM | `STI-PROD-01` — `192.168.23.223` | OS, SSH path, approved change window |
| Data VM | `STI-DATA-01` — `192.168.23.224` | New STI PostgreSQL/MinIO capacity, storage volumes, backup target path |
| UAT database service DNS | `db.uat.svc.sti.ptsc.com.vn` → `192.168.23.224` | Proposed internal service zone, owner, TTL, forward/reverse tests |
| Production database service DNS | `db.prod.svc.sti.ptsc.com.vn` → `192.168.23.224` | Separate logical name even while colocated; enables a future split |
| Dedicated proxy VM | `STI-PROXY-01` — `<assigned-private-ip>` | Allocate IP, CPU/RAM/disk, internal user VLANs, upstream VLAN access |
| GitLab | `sti-gitlab.ptsc.com.vn` | DNS A/AAAA record and TLS certificate owner |
| Registry | `sti-registry.ptsc.com.vn` | DNS, TLS, internal CA distribution |
| UAT | `sti-stage.ptsc.com.vn` | DNS and certificate |
| Production | `sti.ptsc.com.vn` | DNS and certificate |
| Files | `sti-files.ptsc.com.vn` | Internal DNS, certificate, approved PTSC-user reachability |
| OS | Supported Ubuntu LTS or PTSC-approved equivalent | Exact release and patch responsibility |
| Time | Asia/Ho_Chi_Minh display; host clock synchronized by NTP | Approved internal NTP servers |
| Backup destination | Independent NAS/object/backup server | Owner, capacity, encryption, retention, restore access |
| Recovery-copy protection | Versioned, immutable, or snapshot-protected off-host recovery points | Source hosts can create/verify but cannot delete prior recovery points or reduce retention; separate restore/delete custody and alerting |
| VM and backup failure domains | Recorded hypervisor cluster, datastore, power/network domain, and restart policy | Replacement capacity owner, failover/rebuild path, and proof that VM/IP/DNS/firewall cutover fits the approved RTO |
| Private server trust boundary | Dedicated trusted server segment, or internal TLS | CIDR, membership, owner, L2/L3 isolation, host/firewall default-deny evidence, and negative reachability test; otherwise use CA-verified upstream TLS and PostgreSQL `sslmode=verify-full` |
| Outbound dependencies | Explicit default-deny egress policy | DNS, NTP, ACME/certificate issuer, package/image mirrors, backup target, and enabled SMTP/Entra routes, owners, ports, and monitoring |
| MinIO compatibility reference | Known-good internal Data Platform design/version; no connection | Supported S3 behaviors, version lessons, backup/monitoring practices; no credentials or data access needed |
| Authorized maintenance support | Provider-neutral, bounded role for STI | Named people, support hours, approved systems/actions, escalation, account scopes, change-record location |
| PTSC access boundary | Internal users/VPN only; no internet exposure | Exact source VLANs/CIDRs allowed to proxy ports 80/443 |
| Central proxy | Separate `STI-PROXY-01` running distribution-supported Nginx configured from Git | Management accepts one proxy as a single point of failure at this stage; Nginx Proxy Manager is not in the baseline |
| Certificate automation | ACME client and systemd timer on the proxy | Corporate ACME issuer preferred; approved DNS-01 alternative if required |
| DNS transition | Current records are host-derived; target separates node and service records per section 7.2 | Export current zone records/consumers, approve `infra`/`svc` subzones or equivalent grammar, and assign DNS change owner |

`STI-DATA-01` must run an STI-owned MinIO data directory and identity boundary. Do not mount a Data Platform volume, copy its root configuration, reuse its root/service credentials, or point STI at a Data Platform endpoint during this implementation.

### 3.1 Reading map by role

| Reader | Primary sections |
| --- | --- |
| STI developers | Entire plan; especially sections 5, 8–15, and 21–30 |
| Product Owner/management | Sections 1–3, 12, 15–19, and 27–30 |
| Authorized maintenance personnel | Sections 6, 7, 9, 12, 13, 16, and 21–29, limited to assigned duties |
| New/novice operator | Sections 1–7 first, then the guided path in sections 21–30 before Production access |
| Future security/infrastructure reviewer | Sections 4–9, 12, 18, 19, 27, 29, and 30 |

## 4. Target architecture

```text
PTSC users/testers/developers on internal network or PTSC VPN
    |
    | HTTPS 443 — all user-facing certificates terminate here
    v
STI-PROXY-01 dedicated Nginx + automatic ACME renewal
    |
    |-- sti-stage.ptsc.com.vn/      --HTTP--> 192.168.23.222:18012
    |-- sti-stage.ptsc.com.vn/api/  --HTTP--> 192.168.23.222:18002
    |-- sti.ptsc.com.vn/            --HTTP--> 192.168.23.223:18013
    |-- sti.ptsc.com.vn/api/        --HTTP--> 192.168.23.223:18003
    |-- sti-files.ptsc.com.vn/      --HTTP--> 192.168.23.224:9000
    |-- sti-gitlab.ptsc.com.vn/     --HTTP--> 192.168.23.221:<gitlab-internal-port>
    `-- sti-registry.ptsc.com.vn/   --HTTP--> 192.168.23.221:<registry-internal-port>

STI-DEVOPS-01 runs GitLab CE/Registry and a constrained Runner; it does not terminate user TLS.

UAT backend  ----- PostgreSQL native protocol -----> STI-DATA-01:5432
Prod backend ---- PostgreSQL native protocol -----> STI-DATA-01:5432
UAT/Prod backend --private HTTP--> STI-PROXY-01 internal files route --HTTP--> STI-DATA-01:9000

Data Platform --X-- no current network/data connection --X-- STI MinIO
                    future integration requires a separate approved change
```

### 4.1 Service placement

| VM | Services | Must not run here |
| --- | --- | --- |
| `STI-PROXY-01` | Dedicated host-installed Nginx, internal DNS-facing virtual hosts, TLS termination, automatic certificate renewal, proxy access/error logs, synthetic web monitoring | Nginx Proxy Manager, GitLab, Runner, application, PostgreSQL, MinIO data, business jobs, Kong |
| `STI-DEVOPS-01` | GitLab CE and Registry on private HTTP listeners, constrained Runner, source/CI platform | User-facing TLS/Nginx, PTSC STI application database, application MinIO data, Production app containers |
| `STI-STAGE` | UAT backend, UAT frontend, app deployment scripts | User-facing Nginx/TLS, PostgreSQL superuser tooling, MinIO root account, Production services |
| `STI-PROD-01` | Production backend, Production frontend, app deployment scripts | User-facing Nginx/TLS, PostgreSQL superuser tooling, MinIO root account, UAT services |
| `STI-DATA-01` | PostgreSQL 17, a separate STI-owned MinIO Community instance, data-only provisioning/backup jobs | Data Platform volumes/accounts, user-facing Nginx/TLS, GitLab Runner, application frontend/backend, Kong |

### 4.2 Network policy

Default-deny inbound rules should be implemented at both the virtualization/firewall layer and the host firewall. Docker-published ports must be checked because Docker can add rules that bypass a simplistic host-firewall policy. No VM in this plan requires a public-internet inbound rule.

| Destination | Port | Allowed sources | Purpose |
| --- | ---: | --- | --- |
| All five VMs | `22/tcp` | Named management subnet, VPN, or bastion only | Human SSH administration |
| Stage and Production VMs | `22/tcp` | `192.168.23.221/32` only, in addition to the management path | Dedicated non-human GitLab deploy identity; no general Runner shell access |
| Proxy VM | `443/tcp` | Approved PTSC user/developer/VPN CIDRs plus DevOps/Stage/Production service IPs | User-facing HTTPS, GitLab/Registry/API service access |
| Proxy VM | `80/tcp` | Approved PTSC clients, Stage/Production, and certificate challenge source | HTTPS redirect, internal MinIO HTTP virtual host, ACME HTTP-01 when used |
| Stage VM | `18012/tcp`, `18002/tcp` | `<proxy-private-ip>/32` only | UAT frontend/backend private HTTP upstreams |
| Production VM | `18013/tcp`, `18003/tcp` | `<proxy-private-ip>/32` only | Production frontend/backend private HTTP upstreams |
| Data VM | `9000/tcp` | `<proxy-private-ip>` and approved Data-VM jobs only | Private MinIO S3 API |
| Data VM | `5432/tcp` | `192.168.23.222`, `192.168.23.223`, Data VM backup/drill jobs | PostgreSQL |
| Data VM | `9001/tcp` | Loopback only; use an SSH tunnel when necessary | MinIO console |
| DevOps VM | GitLab/Registry internal ports | `<proxy-private-ip>/32` only | Proxy to GitLab/Registry private HTTP upstreams |

Never expose ports `5432`, `8000`, `9000`, `9001`, the private app ports, the GitLab/Registry upstream ports, or `/var/run/docker.sock` to PTSC user VLANs or the internet. Private HTTP is acceptable here only because the proxy-to-VM network is controlled and source-restricted. If that server network is shared or untrusted, segment it or restore internal TLS before Production.

#### Production trust-boundary and outbound-egress gate

Before Production, record the server CIDR, member systems, network owner, L2/L3 segmentation, and both virtual and host firewall rules. Run and retain a negative reachability test from a non-member network for every private listener. The rule is simple: either the segment is evidenced as a dedicated trusted server network with default-deny controls, **or** every private HTTP upstream uses a certificate from an approved internal CA and PostgreSQL uses `sslmode=verify-full`. An IP allow-list alone is not proof against interception on an untrusted shared segment.

No VM receives unrestricted outbound Internet access. Add the actual source, destination, port, protocol, owner, and failure alert to the site inventory for each approved dependency:

| Source | Permitted destination | Purpose | Required control |
| --- | --- | --- | --- |
| All five VMs | Approved DNS and at least two approved NTP sources | Name resolution and time | Alert on DNS failure or unsynchronised time; do not deploy, renew certificates, or recover while time is unsynchronised |
| Proxy | Approved ACME/certificate issuer and approved DNS API when DNS-01 is used | Certificate issuance/renewal | Narrow egress, scoped credential, expiry alert, and renewal audit trail |
| DevOps/Data/app hosts | Approved internal Registry and approved OS/package/image mirror or documented egress gateway | Pinned image/package retrieval | Digest/signature verification; no ad-hoc downloads during incidents |
| Data VM | Approved off-host backup target | Backup/restore | Separate backup-write and recovery-delete privileges; alert on transfer or retention failure |
| App/Proxy hosts | SMTP relay, Entra endpoints only when each feature is enabled | Optional application functions | Disabled route/credential when feature is disabled; monitor failure without logging secrets |

### 4.3 Nginx-only route map

| PTSC/internal URL | Nginx host | Upstream |
| --- | --- | --- |
| `https://sti-stage.ptsc.com.vn/` | `STI-PROXY-01` | `http://sti-stage.infra.sti.ptsc.com.vn:18012` (`192.168.23.222`) |
| `https://sti-stage.ptsc.com.vn/health` | `STI-PROXY-01` | `http://sti-stage.infra.sti.ptsc.com.vn:18002/health` |
| `https://sti-stage.ptsc.com.vn/api/` | `STI-PROXY-01` | `http://sti-stage.infra.sti.ptsc.com.vn:18002` |
| `https://sti.ptsc.com.vn/` | `STI-PROXY-01` | `http://sti-prod-01.infra.sti.ptsc.com.vn:18013` (`192.168.23.223`) |
| `https://sti.ptsc.com.vn/health` | `STI-PROXY-01` | `http://sti-prod-01.infra.sti.ptsc.com.vn:18003/health` |
| `https://sti.ptsc.com.vn/api/` | `STI-PROXY-01` | `http://sti-prod-01.infra.sti.ptsc.com.vn:18003` |
| `https://sti-files.ptsc.com.vn/` | `STI-PROXY-01` | `http://sti-data-01.infra.sti.ptsc.com.vn:9000` (`192.168.23.224`) |
| `http://s3.uat.svc.sti.ptsc.com.vn/` | `STI-PROXY-01`; Stage source only | `http://sti-data-01.infra.sti.ptsc.com.vn:9000` |
| `http://s3.prod.svc.sti.ptsc.com.vn/` | `STI-PROXY-01`; Production source only | `http://sti-data-01.infra.sti.ptsc.com.vn:9000` |
| `https://sti-gitlab.ptsc.com.vn/` | `STI-PROXY-01` | `http://sti-devops-01.infra.sti.ptsc.com.vn:<gitlab-internal-port>` (`192.168.23.221`) |
| `https://sti-registry.ptsc.com.vn/` | `STI-PROXY-01` | `http://sti-devops-01.infra.sti.ptsc.com.vn:<registry-internal-port>` |

The application uses same-origin `/api` routing. Do not create separate API domains unless the cookie and CORS design is deliberately changed and retested. One Nginx service may have multiple `server` blocks; “one proxy” does not mean all hostnames share one route.

## 5. Current repository compatibility assessment

### 5.1 What can be retained

| Existing capability | Evidence | Decision |
| --- | --- | --- |
| Registry-independent image inputs | `infra/docker/{uat,production}/docker-compose.yml` consume `BACKEND_IMAGE` and `FRONTEND_IMAGE` | Retain; replace GHCR references with GitLab Registry references |
| App ports currently bind to loopback | UAT/Production Compose bind backend/frontend to `127.0.0.1` | Parameterize the bind address; UAT/Production bind only to their private VM IP so the central proxy can reach them |
| External DB endpoint is configurable | `backend/app/core/config.py` reads `DATABASE_URL` | Change environment values only; no application redesign |
| Separate storage endpoints | `S3_ENDPOINT` and `S3_PUBLIC_ENDPOINT` in `backend/app/core/config.py` and two clients in `backend/app/core/storage.py` | Set internal endpoint to proxy private HTTP route and browser endpoint to proxy HTTPS files route |
| Real MinIO lifecycle test | `backend/tests/integration/test_storage_minio_real.py` uploads, presigns, ranges, overwrites, and deletes | Run against the accepted on-prem MinIO before every storage change |
| Release traceability metadata | `scripts/deploy/deploy.sh` records exact image references per SHA | Retain the evidence, then add checksum/root-finalization and delayed `current` promotion |
| Application smoke and image rollback | `scripts/deploy/smoke.sh`, `rollback.sh`, and `deploy.sh` | Retain after separating data operations; extend with proxy-path smoke |
| Single-worker runtime | `backend/Dockerfile` intentionally omits `--workers` | Preserve exactly one backend process/container per environment |
| PostgreSQL role separation | `infra/postgres/init-databases.sh` creates per-environment roles and restricts cross-database connect | Adapt to a Data-VM-only, rerunnable provisioner |

### 5.2 Blocking mismatches

| Current state | Why it is unsafe/incompatible | Required change |
| --- | --- | --- |
| UAT/Production Compose start `postgres`, `minio`, and `minio-init` locally | Contradicts the dedicated Data VM and risks duplicate data planes | Make app Compose files backend/frontend-only; create Data Compose |
| `deploy.sh` runs `up -d postgres minio minio-init` | Every app deploy mutates data-service lifecycle | Replace with remote connectivity/readiness checks |
| `check-env.sh` requires `postgres.env`, PostgreSQL superuser passwords, and `minio.env` on app hosts | Exposes high-privilege secrets to systems and people that do not need them | Split `check-app-env.sh` and `check-data-env.sh` |
| DB backup/restore use `docker exec` against local `ptsc_postgres` | Cannot operate against external Data VM safely | Move DB backup/restore ownership to Data VM; return a verified backup ID to deploy |
| MinIO backup is an unimplemented TODO | Database backups do not contain attachments | Add monitored object-level, off-host backups and restore drills |
| GitHub Actions and GHCR are the only CI/CD implementation | Cannot run fully on-prem in GitLab | Add `.gitlab-ci.yml`, internal Registry, Runner, and deploy variables |
| Runtime `ssh-keyscan` accepts the key presented during a CI job | Does not authenticate the target independently | Store an out-of-band verified `known_hosts` file as a protected variable |
| `frontend/nginx.conf` hardcodes `https://files.skct.ptsc.vn` in CSP | Approved files host is `sti-files.ptsc.com.vn` | Parameterize or replace the storage origin before enforcing CSP |
| Production `minio-init` provisions a public demo account/bucket | Couples unrelated demo access to the Production data plane | Remove or provision the demo separately after a formal decision |
| `minio-init` swallows IAM errors with `\|\| true` | Credential/policy failure can appear successful | Fail closed and verify bucket, user, and policy |
| Local health monitor checks only backend/frontend loopback | Does not detect internal DNS, certificate, dedicated proxy, client route, MinIO, or backup failure | Add a monitor from another VM and data/backup probes |
| `/health` checks the DB, not object storage | A green API can still have broken attachments | Add a separate operational storage probe |
| `deploy.sh` points `current` at the candidate before health/smoke; manual `rollback.sh` never updates it | Operator wrappers and release evidence can name an unhealthy or no-longer-running release | Switch the symlink atomically only after successful deploy/rollback validation, and test failed-candidate behavior |

### 5.3 Runtime constraints infrastructure must preserve

1. Run exactly one backend worker and one backend container per environment. The in-memory SSE bus and rate limiter are process-local, and APScheduler starts in the application lifespan.
2. Do not introduce Nginx load balancing or horizontal backend replicas until those three components are externalized or otherwise redesigned.
3. The current default database ceiling is ten connections per environment: pool size five plus overflow five.
4. The scheduler must run exactly once per environment. `DISABLE_SCHEDULER=1` is for CI or an intentionally non-scheduling instance.
5. Frontend images are environment-specific because Vite bakes `VITE_*` variables at build time. A backend image can be promoted by digest; the current frontend image normally must be rebuilt for each environment.
6. The accepted deployment model includes a short restart window. Do not promise zero downtime with the current single-worker architecture.

### 5.4 Repository command interfaces confirmed on 2026-08-10

| Current interface | Confirmed behavior | Target-plan consequence |
| --- | --- | --- |
| `scripts/deploy/deploy.sh <env> <sha> <backend-image> <frontend-image>` | Defaults `SERVER_ROOT=/opt/evolution-ptsc`; installs Compose at `$SERVER_ROOT/docker/<env>`; currently starts local data services, backs up local DB, migrates, seeds non-Production, starts app, then checks loopback | Keep the four-argument interface if practical, but replace local data lifecycle and loopback assumptions before using section 25 |
| `scripts/deploy/rollback.sh <env> <sha>` | Reads stored backend/frontend image references, checks `127.0.0.1`, and does not update `current` itself | Preserve exact-image rollback; parameterize private bind, add proxy validation, and atomically select the healthy restored release |
| `scripts/deploy/smoke.sh <backend-port> <frontend-port>` | Verifies DB-aware `/health`, protected-route `401` and envelope, frontend root, and optional UAT authentication through loopback | Preserve these checks and add bind address plus client-facing TLS/proxy/storage/SSE coverage |
| `scripts/ops/restore-drill.sh` / `make restore-drill DUMP=...` | Creates and later drops a `ptsc_drill*` database on whichever PostgreSQL server `PGHOST` selects, then checks schema/reference data/password hashes | Classify it as destructive; retain the name guard and add a server-side isolated-drill marker check before any shared-VM use |
| Root `Makefile` | Provides local env/install/dev/db-init/test/lint/typecheck/restore-drill interfaces | Use these for onboarding; do not teach direct package-manager commands where a maintained Make target exists |

If any interface changes during the refactor, update sections 5, 11, 23–26, the CI job, and the installed server runbook in the same review. A command copied from this version must not outlive the code it describes.
