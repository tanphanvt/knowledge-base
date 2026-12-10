# Pha 0–4: dựng hạ tầng

> Phần §6–§10 của [Kế hoạch hạ tầng on-prem](./README.md) (bản 1.4.01, 2026-08-10). Bối cảnh, trạng thái và cảnh báo Kong nằm ở [README.md](./README.md) — đọc trước khi thi hành phần này.

## 6. Phase 0 — regain control and remove single-person dependency

Complete this phase before changing infrastructure.

### 6.1 Inventory

Create a company-owned inventory containing:

- all VM names, IPs, hypervisor owners, CPU/RAM/disk allocation, serial/asset identifiers, and console access paths;
- each VM and backup target's hypervisor cluster, datastore, power/network failure domain, HA/restart policy, replacement capacity, and accountable owner;
- DNS zones, registrar/enterprise-DNS contacts, TLS certificate owners, internal CA chain, and renewal procedure;
- Git repositories, remotes, default/protected branches, webhooks, deploy keys, package registries, Runner registrations, and CI schedules;
- SSH users, sudo grants, public keys, service accounts, and last-login information;
- PostgreSQL version/image/digest, data volume, databases, roles, extensions, `pg_hba.conf`, TLS, backup jobs, and recovery history;
- MinIO server/client version, image digest, startup method, volume paths, buckets, IAM users/policies, CORS, lifecycle/versioning, encryption, and backup jobs;
- Nginx sites, certificates, firewall/NAT/WAF rules, SMTP relay, NTP, monitoring, and backup destination;
- authorized maintenance contacts, support hours, escalation path, approved STI systems/actions, and the location of joint change/incident records;
- the Data Platform MinIO reference release and relevant S3/operations lessons, without copying its credentials, volumes, bucket contents, or private configuration; and
- every current username/password/token/key, its owner, scope, issue date, rotation date, and recovery method.

Do not put plaintext passwords in this Markdown file, spreadsheets, source control, tickets, email, or chat.

### 6.2 Company-owned secret custody

- Use a company-owned encrypted password manager or vault with individual accounts and audit history.
- Give both developers the access required to operate the platform; do not share one personal account.
- The Product Owner owns approval and continuity evidence, but does not routinely copy secrets into documents.
- Maintain two GitLab administrator accounts, two sudo-capable named host accounts, and a sealed break-glass procedure controlled by the company.
- Store service credentials separately from human credentials. Applications receive only their own DB role and bucket-scoped storage key.
- Give authorized maintainers named, individual, least-privilege STI accounts only for the support duties management approves. Do not give them a shared root password or reuse an account from another platform inside STI.
- Elevate a support account temporarily for a recorded incident/change where practical, then remove the elevation.
- Keep recovery codes, issued leaf private keys, ACME account recovery material, GitLab secrets, and backup encryption keys under two-person custody. Corporate CA signing keys remain solely with the approved CA owner.
- Maintain a separate, tested vault/break-glass recovery runbook that does not depend on the STI application, GitLab, Proxy, or a single IdP session. It names primary and deputy custodians, the encrypted off-platform recovery location, access audit alerts, the periodic retrieval test, and the mandatory credential rotation after use.

### 6.3 Rotate former-operator knowledge

Assume any credential known only to or previously controlled by the former officer must be recovered or replaced. Rotate in a controlled order:

1. hypervisor/cloud console and DNS/CA control;
2. host sudo and SSH access;
3. GitLab administrators, deploy keys/tokens, Runner tokens, Registry credentials, and webhooks;
4. PostgreSQL superuser and application roles;
5. MinIO root account and per-environment service accounts;
6. JWT, SSO/Entra client secret, SMTP, backup, and alert credentials;
7. TLS private keys when prior custody cannot be proven.

Before each rotation, confirm a rollback path and a second administrator session. After rotation, invalidate the previous credential and test the dependent service. Preserve an audit record containing the date and result, not the secret.

### 6.4 Provider-neutral maintenance support agreement

Before granting access, create a short written support matrix that defines:

- named primary and backup contacts on both teams;
- normal support hours and critical-incident escalation;
- which STI hosts/services they may inspect or change;
- whether they are `Responsible`, `Supporting`, `Consulted`, or `Informed` for each recurring task;
- approval required before Production changes;
- log/ticket/runbook evidence required after every action;
- access review and removal procedure; and
- the explicit statement that current support access is **not** a Data Platform data connection.

Recommended initial scope for an authorized maintenance team is PostgreSQL/MinIO configuration review, storage capacity, backup/restore, monitoring, patch-risk review, and joint incident support. GitLab administration, application releases, business data ownership, RBAC, and Product Owner approval remain with STI unless a later agreement says otherwise.

Use access tiers instead of giving every maintainer administrator rights:

| Tier | Intended access | Example allowed work | Not allowed by default |
| --- | --- | --- | --- |
| Observer | Read health, capacity, service status, sanitized logs, backup status | Triage, capacity review, confirm backup/alert | Read business objects, secrets, change configuration |
| Data-service operator | Fixed read-only status/backup evidence and specifically approved UAT maintenance | Inspect storage, verify backup/drill evidence, carry out a named UAT task through its approved dispatcher | Generic Docker/Compose, GitLab/app deployment, IAM/root rotation, Data/GitLab restart, or Production restore |
| Temporary privileged responder | Time-bounded, one-change elevation for an approved change or critical incident | A named data/GitLab restart, Production repair/restore, or credential operation with STI witness | Persistent administrator access or unreviewed changes |

Start new maintainers at Observer. Promote only when a runbook and business need require it, and return temporary privileges after the task.

## 7. Phase 1 — host, DNS, TLS, and network foundation

### 7.1 Base host standard

Use the PTSC-approved supported Linux distribution. If Ubuntu is selected, install Docker Engine from Docker's official repository rather than an untracked convenience script. For each VM:

1. set the permanent hostname;
2. configure internal DNS resolution and at least two approved NTP sources;
3. record the exact OS release, repositories/signing keys, supported-until date, security-patch SLA, emergency patch path, reboot requirement, and rollback method; then install security updates and define a monthly patch window;
4. create named operator accounts with SSH keys and controlled sudo;
5. disable direct root SSH and password SSH after key access is verified;
6. configure host firewall default-deny inbound rules;
7. install log rotation, disk monitoring, and persistent system logs;
8. install Docker Engine/Compose only where required;
9. install the approved pinned `ripgrep`/`rg` package on Stage, Production, and the designated recovery-control location; record its version/source in the site version manifest because the site-pack validator depends on it;
10. configure Docker log size/rotation and verify Docker firewall behavior; and
11. mount application, database, object, Registry, Runner-cache, and backup filesystems by recorded UUID/export identity with documented capacity/alert thresholds, a root-owned sentinel on each persistent mount, and fail-closed systemd ordering before any service may start.

Do not enable unattended major upgrades for GitLab, PostgreSQL, MinIO, Docker, or the OS. Security patching remains deliberate and tested. Alert on time-source loss, unsynchronised state, or clock offset beyond the UAT-proven threshold. Time-sensitive deploy, certificate, and recovery operations stop until the clock is healthy.

For every bind-mounted persistent service, a missing mount is a stop condition, not an invitation to create an empty directory on the root disk. The Data VM's Docker daemon, the DevOps GitLab service, and backup timers must depend on verified mounts before starting. A reboot test with a deliberately unavailable non-Production mount must prove that the affected service does not start and no data is written to the root filesystem.

### 7.2 Separate host identity from service identity

The current reality is that DNS records follow VM hostnames. That is acceptable for administration but unsafe as the only application naming model: users and configuration become coupled to a particular VM, replacement/HA requires client changes, and a growing record set becomes difficult to classify.

Adopt two DNS classes. Do not rename working URLs merely for cosmetic consistency; add the missing service layer, migrate deliberately, and retain clearly documented legacy aliases until they are unused.

| DNS class | Purpose | Naming rule | May point to | Must not be used for |
| --- | --- | --- | --- | --- |
| **Host/node record** | SSH, monitoring, asset inventory, Nginx upstream, PTR | `<lowercase-os-hostname>.infra.sti.ptsc.com.vn` in a proposed internal-only delegated zone | Exactly one VM/private IP | Browser bookmarks, application endpoint config, certificates for business services |
| **Service record** | Stable application/API/data capability and, for web services, exactly one canonical client origin | New internal capabilities use `<service>.<environment>.svc.sti.ptsc.com.vn`; an established client URL may be grandfathered as the canonical service record | Proxy, VIP/load balancer, or the native service endpoint | Encoding a VM number/vendor lifecycle unnecessarily, or inventing a second unused canonical origin |
| **Friendly/legacy service alias** | Preserve an established user URL | Existing approved name, explicitly registered as an alias | Stable service target or proxy/VIP | New infrastructure automation assumptions |

`infra.sti.ptsc.com.vn` and `svc.sti.ptsc.com.vn` are proposed internal subzones and require corporate DNS approval. If delegation is unavailable, use the same label grammar in the approved internal PTSC zone. Do not invent an unowned suffix or publish these records externally.

Recommended initial mapping:

| Capability | Host/node record | Canonical service/client record | Confirmed legacy alias | Initial target |
| --- | --- | --- | --- | --- |
| Central proxy | `sti-proxy-01.infra.sti.ptsc.com.vn` | `edge.shared.svc.sti.ptsc.com.vn` | None required | Proxy private IP |
| UAT web app | `sti-stage.infra.sti.ptsc.com.vn` | `sti-stage.ptsc.com.vn` | Inventory before declaring any | Central proxy |
| Production web app | `sti-prod-01.infra.sti.ptsc.com.vn` | `sti.ptsc.com.vn` | Inventory before declaring any | Central proxy |
| Browser file service | `sti-data-01.infra.sti.ptsc.com.vn` | `sti-files.ptsc.com.vn` | Inventory before declaring any | Central proxy; permanent shared browser ingress for the current architecture |
| Server-side UAT S3 route | No new VM | `s3.uat.svc.sti.ptsc.com.vn` | Replace ad hoc `*.internal` name | Central proxy private HTTP vhost |
| Server-side Production S3 route | No new VM | `s3.prod.svc.sti.ptsc.com.vn` | None | Central proxy private HTTP vhost |
| UAT PostgreSQL | `sti-data-01.infra.sti.ptsc.com.vn` | `db.uat.svc.sti.ptsc.com.vn` | Current host-derived DB name during migration | `192.168.23.224`; separate logical name permits a future split |
| Production PostgreSQL | `sti-data-01.infra.sti.ptsc.com.vn` | `db.prod.svc.sti.ptsc.com.vn` | Current host-derived DB name during migration | `192.168.23.224`; separate logical name permits a future split |
| Source control | `sti-devops-01.infra.sti.ptsc.com.vn` | `sti-gitlab.ptsc.com.vn` | Inventory before declaring any | Central proxy |
| Container Registry | `sti-devops-01.infra.sti.ptsc.com.vn` | `sti-registry.ptsc.com.vn` | Inventory before declaring any | Central proxy |

The table is a proposed target, not proof that these records exist. The site inventory must contain the real current host-derived FQDNs, new records, DNS owner, type, target, TTL, exposure, certificate lineage, consumers, creation/change ticket, last verification, and retirement status.

`sti-files.ptsc.com.vn` is deliberately the permanent shared **browser ingress** for the current single-MinIO design; UAT and Production remain separated by bucket, service account, database references, and authorization. A future split into environment-specific browser hosts is an application/security migration affecting `S3_PUBLIC_ENDPOINT`, presigned URLs, CSP, CORS, certificates, monitoring, and rollback—not a casual DNS edit.

Use these routing rules:

- Users and application configuration use the one declared canonical service name, never node names. A legacy HTTPS name redirects to that canonical origin; do not proxy two names as interchangeable application origins.
- SSH, monitoring, PTR, and Nginx upstream definitions use node records so an operator knows which VM is being inspected.
- Existing OS hostnames such as `STI-PROD-01` remain authoritative node identities; create their lowercase FQDNs rather than renaming healthy VMs solely to make DNS look uniform. For future VMs, approve the hostname in the asset register before build and use one documented pattern containing function and ordinal, never a person's name.
- Web service records and temporary legacy aliases resolve to the Proxy or a future Proxy VIP, never directly to Stage/Production/Data/DevOps VMs.
- `db.uat` and `db.prod` are separate service records even while both point to the same Data VM. This makes a future database split a DNS/configuration change rather than a mass rename.
- PTR records resolve an IP to its node record, not to one of many service aliases.
- Use lowercase labels, hyphens only where needed, `uat` and `prod` consistently, no person/team names, and no version numbers unless the version is intentionally part of a temporary migration endpoint.
- Prefer capability names (`scm`, `registry`, `db`, `s3`, `files`) for new service records. Existing approved client origins such as `sti-gitlab.ptsc.com.vn` remain canonical to avoid a disruptive second origin; the inventory, not appearance, determines their class.
- Keep the resolution chain shallow: normally both a canonical service name and any temporary compatibility alias point directly to one proxy/VIP A/AAAA record. Avoid alias-to-alias chains, round-robin A records used as an unmonitored load balancer, and DNS names that alternate between a proxy and a backend node.

Keep a non-secret DNS source of truth in the handover pack, for example:

```yaml
# TEMPLATE — docs/operations/site/dns-records.yaml
records:
  - name: sti-stage.infra.sti.ptsc.com.vn
    class: node
    environment: uat
    type: A
    target: 192.168.23.222
    exposure: ptsc-server-network
    protocol: [ssh, http-upstream, monitoring]
    owner: <role>
    ttl_seconds: 3600
    certificate_lineage: none
    consumers: [proxy-upstream, ssh, monitoring]
    change_id: <ticket>
    status: proposed

  - name: edge.shared.svc.sti.ptsc.com.vn
    class: service
    environment: shared
    type: A
    target: <proxy-private-ip>
    exposure: ptsc-internal
    protocol: [dns-target-not-client-origin]
    owner: <role>
    ttl_seconds: 900
    certificate_lineage: none
    consumers: [web-service-cnames]
    change_id: <ticket>
    status: proposed

  - name: sti-stage.ptsc.com.vn
    class: service
    environment: uat
    type: CNAME
    target: edge.shared.svc.sti.ptsc.com.vn
    exposure: ptsc-internal
    protocol: [https]
    owner: <role>
    ttl_seconds: 900
    certificate_lineage: sti-stage
    consumers: [browser, smoke-monitor]
    change_id: <ticket>
    status: proposed

  - name: <confirmed-legacy-uat-fqdn>
    class: legacy
    environment: uat
    type: CNAME
    target: edge.shared.svc.sti.ptsc.com.vn
    exposure: ptsc-internal
    protocol: [https-redirect-only]
    owner: <role>
    ttl_seconds: 300
    certificate_lineage: sti-legacy-uat-01
    consumers: [legacy-bookmarks]
    retirement_after: <date-after-observed-zero-use>
    change_id: <ticket>
    status: proposed

  - name: 222.23.168.192.in-addr.arpa
    class: ptr
    environment: uat
    type: PTR
    target: sti-stage.infra.sti.ptsc.com.vn
    exposure: ptsc-internal
    owner: <role>
    ttl_seconds: 3600
    certificate_lineage: none
    consumers: [ssh-audit, monitoring]
    change_id: <ticket>
    status: proposed
```

Review this file through Git even if DNS changes remain manual. A small validation script should reject duplicate names, mixed environment labels (`stage` versus `uat`), service records targeting application/data nodes directly for web traffic, unowned suffixes, missing owners/TTLs, Kong records, and any current Data Platform endpoint. If the corporate DNS service later exposes an approved API, automation may consume this inventory; do not adopt Terraform or another control plane until the team can operate and recover its state.

For five VMs, do not create a separate STI DNS server or deploy a new IPAM/DCIM platform merely to solve naming. Keep corporate DNS authoritative and make the reviewed YAML the STI service catalog/intended state; compare it with a live DNS export after every change and quarterly. A spreadsheet may be a readable export, but not the only source of truth. Move the same records into the company's supported IPAM/DCIM system when one exists, or when multiple sites/proxies, frequent record changes, address conflicts, or manual drift justify operating another platform. The migration requirement is ownership and recoverability, not a particular product.

Migration from host-derived names:

1. Inventory every current A/CNAME/PTR record and search Nginx, GitLab, CI, Compose/env files, CSP/CORS, SSO callbacks, email links, monitoring, bookmarks/runbooks, and certificate SANs for consumers.
2. Create/verify node A/PTR records first. Node records never move merely because a service moves.
3. Add new service records—or prepare the existing host-derived client record for reclassification—at a temporary 300–900 second positive TTL. For a single proxy, use CNAMEs directly to the edge service where corporate DNS permits; otherwise manage equivalent A records from the same inventory.
4. Bootstrap the exact initial certificate lineages with the temporary HTTP-only configuration in section 24.8, then install the canonical Nginx `server_name` before changing client DNS. Give every confirmed legacy HTTPS alias its own temporary certificate lineage and redirect-only vhost to the canonical origin; never proxy both origins unchanged and never make canonical renewal depend on a legacy alias.
5. Change one environment at a time. For S3, update `S3_ENDPOINT`, `S3_PUBLIC_ENDPOINT`, CORS, CSP, and signature tests together. For GitLab, treat `external_url` changes as a planned platform migration, not a casual DNS edit.
6. Run DNS, TLS, login/refresh, SSE, upload/download, Registry, clone/push, backup, monitoring, and proxy-log tests through the new name.
7. Keep the old alias for at least the maximum DNS TTL, maximum presigned-URL lifetime, rollback window, and the approved observation period. Thirty to ninety days is a practical starting range, not an automatic deletion date.
8. Prove no remaining configuration or observed DNS/proxy traffic uses the old name. Lower its TTL and wait the previous TTL before removal; after DNS removal, retain the redirect vhost and alias certificate for at least the last positive TTL plus the approved rollback window. Then remove the vhost through the locked configuration helper, delete only that alias lineage, run a canonical renewal dry run, and update the inventory, diagrams, and runbooks.

Normal stable positive TTLs can be 900–3600 seconds. Lower a record's TTL before a planned migration and wait at least its previous TTL before cutover; raise it again after stability. Also record the zone's SOA negative-cache TTL: create a new name at least one negative-TTL interval before clients first use it, because a recursive resolver may retain an earlier NXDOMAIN response. Record authoritative servers, approved recursive resolver IPs, split-DNS views, and VPN/client resolver paths. DNS changes are not instantly reversible while caches retain old answers.

Do not publish AAAA records for this design until IPv6 routes, Nginx `[::]` listeners, host/virtual firewalls, real-client-IP handling, source restrictions, certificates, and monitoring pass end to end. An accidental AAAA record can make IPv6-capable clients bypass the tested IPv4 path or fail intermittently.

Use the approved internal resolver and record the answers before and after each cutover:

```bash
# READ-ONLY — replace every placeholder from the signed site inventory
internal_resolver='<internal-dns-server-ip>'
proxy_ip='<proxy-private-ip>'

dig @"$internal_resolver" +noall +answer +authority ptsc.com.vn SOA
dig @"$internal_resolver" +noall +answer +authority svc.sti.ptsc.com.vn SOA
dig @"$internal_resolver" +noall +answer \
  sti-stage.infra.sti.ptsc.com.vn A
dig @"$internal_resolver" +noall +answer \
  edge.shared.svc.sti.ptsc.com.vn A
dig @"$internal_resolver" +noall +answer \
  sti-stage.ptsc.com.vn CNAME
dig @"$internal_resolver" +noall +answer -x 192.168.23.222

# Bypass cached DNS only to test the prepared vhost/certificate before cutover.
curl --fail --silent --show-error --max-time 10 \
  --resolve sti-stage.ptsc.com.vn:443:"$proxy_ip" \
  https://sti-stage.ptsc.com.vn/health
```

An empty CNAME answer can be valid when corporate DNS implements an A record instead; compare the A result and inventory rather than changing records by guess. Query both the authoritative server and every approved recursive/view path, then export/diff the live answers against the reviewed YAML before moving the record status from `proposed` to `active`. Expected invariants are: PTR returns the one node identity, web service names end at the Proxy/VIP, node names end at one VM, the certificate covers the exact requested web name, and the application health response comes through the intended virtual host. Query an approved resolver outside the PTSC internal view as well and confirm that internal-only names are not published, if the DNS owner provides that test path.

When a second Proxy is eventually added, service names should move to an internal VIP/load balancer while node names remain unchanged. This is the main payoff of the separation: users and applications follow the service, operators can still identify the exact node.

### 7.3 Central DNS, certificate, and automatic renewal

Point each canonical web service record and any temporary redirect-only legacy alias to the assigned private IP of `STI-PROXY-01` or its future VIP. They are internal DNS records and are not published or forwarded from the internet. Only the proxy stores user-facing TLS private keys. Node records continue to point to their individual VMs.

HTTPS is not required “for every DNS record.” It is required only when a client uses an HTTPS web origin. In this plan, the five canonical client origins terminate TLS on one Nginx process. Node names use SSH/monitoring/private HTTP, `s3.uat`/`s3.prod` use source-restricted HTTP, and `db.uat`/`db.prod` use PostgreSQL's native protocol. Renewing a proxy certificate never requires reloading Nginx, Docker, PostgreSQL, MinIO, GitLab, or the application on the other VMs.

Nginx does re-read the whole proxy configuration when it reloads; that is expected and is not equivalent to restarting every service. A validated reload starts workers with the new certificates/configuration and lets old workers finish existing connections gracefully. Batch all certificate lineages in one renewal run and execute at most one safe Proxy reload afterward. This keeps separate certificate lifecycles without creating one reload per hostname or per VM.

Use one automatically managed certificate lineage per stable service vhost on the same Proxy. The initial certificate register is exact:

| Lineage/path under `/etc/letsencrypt/live/` | Required SAN | Other SANs | Nginx file | Renewal/retirement rule |
| --- | --- | --- | --- | --- |
| `sti-proxy-default` | `sti-proxy-01.infra.sti.ptsc.com.vn` | None | default catch-all | Internal trust only; returns `444`, never an application origin |
| `sti-stage` | `sti-stage.ptsc.com.vn` | None | `sti-stage.conf` | Automated; canonical UAT lineage only |
| `sti-production` | `sti.ptsc.com.vn` | None | `sti-production.conf` | Automated; canonical Production lineage only; Production change control |
| `sti-files` | `sti-files.ptsc.com.vn` | None | `sti-files.conf` | Automated; shared UAT/Production browser endpoint |
| `sti-gitlab` | `sti-gitlab.ptsc.com.vn` | None | `sti-gitlab.conf` | Automated; keep aligned with GitLab `external_url` |
| `sti-registry` | `sti-registry.ptsc.com.vn` | None | `sti-registry.conf` | Automated; keep aligned with Registry external URL |
| `sti-legacy-<service>-NN` | One confirmed legacy alias only | None | one redirect-only alias file | Temporary; independent renewal and retirement evidence required |

Do not request an ever-growing all-platform SAN certificate or a broad `*.ptsc.com.vn` wildcard unless the corporate domain owner explicitly approves that private-key scope. A compatibility alias uses a separate, single-SAN temporary lineage so a stale alias can never block renewal of a canonical service. Record each lineage, exact SAN set, key owner/mode, issuer, Nginx vhost, renewal timer, expiry, and retirement change in the DNS/certificate inventory. The lineage names in that inventory and Nginx paths must match exactly.

Automatic renewal procedure:

1. use PTSC's corporate ACME service where available;
2. use internal HTTP-01 when the corporate issuer supports it, or approved DNS-01 with a narrowly scoped DNS API credential; a public ACME issuer via DNS-01 is a policy-dependent fallback, not the default;
3. install the ACME client and its systemd renewal timer on `STI-PROXY-01`;
4. batch all due lineages in one renewal invocation and use one post-renew hook that first validates `nginx -t`, reloads only the Proxy Nginx on success, and leaves the current configuration active on validation failure;
5. run a staging/dry-run renewal before UAT acceptance and after any issuer/plugin change;
6. monitor the timer result and certificate expiry at 30, 14, and 7 days; and
7. back up the Nginx configuration and ACME account/state securely so another developer can rebuild the proxy.

If the corporate CA does not support ACME and PTSC does not permit an automated DNS challenge, auto-renewal is not actually available. Record that blocker rather than claiming a manual certificate process is automatic.

For suspected certificate/private-key or ACME/DNS credential compromise: declare an incident, restrict or isolate the Proxy as needed, preserve evidence, revoke the affected certificate through the issuer, rotate the challenge credential and affected key, issue a new single-service lineage, validate the new chain/SAN/private-key mode with the safe Proxy reload path, verify monitoring, and record client/business impact. Do not rotate unrelated lineages “just in case”; scope the action to the affected credential unless the investigation proves broader exposure.

Use the approved node/service records from section 7.2 instead of creating unrelated `*.internal` names. The database records use PostgreSQL's native protocol; private web upstreams use HTTP. Nginx resolves static upstream hostnames when configuration is loaded, so an upstream A-record change requires `nginx -t` and a controlled reload unless a separately tested dynamic resolver design is adopted.

Do not enable HSTS `includeSubDomains` for `ptsc.com.vn` without domain-owner approval. Enable ordinary HSTS only after HTTPS and renewal are stable.

#### 7.3.1 Nginx Proxy Manager decision

**Baseline decision: do not deploy Nginx Proxy Manager.** Install the PTSC-approved, distribution-supported Nginx package directly on `STI-PROXY-01`, keep the complete configuration in Git, and manage certificates through the approved Certbot or corporate-CA client.

Nginx Proxy Manager is a GUI and persistence layer around Nginx/OpenResty. It does not remove the central Nginx reload requirement, add Proxy high availability, or replace firewalling, monitoring, application authentication, and change control. For this topology it would add a privileged administration web application, container lifecycle, database/JWT state, persistent `/data` and certificate volumes, another backup/restore procedure, and another security-upgrade stream. Its official security policy supports only the latest stable release. The five planned HTTPS origins are stable enough that these costs outweigh the convenience of a GUI.

Plain Nginx also keeps the service-specific behavior for FastAPI SSE, GitLab, the Container Registry, and MinIO visible in reviewable files. Nginx Proxy Manager's custom snippets would still require Nginx knowledge while moving authoritative routing state into a GUI-managed database. It would not change the certificate answer: all certificates would still terminate on `STI-PROXY-01`, and only that Proxy's Nginx would reload.

Reconsider Nginx Proxy Manager only if routing changes become frequent, several authorized non-Nginx operators require delegated self-service, and all of these gates pass:

1. the corporate certificate issuance and automatic-renewal path passes a lab test;
2. management approves a GUI/audit workflow in place of Git-reviewed configuration changes;
3. the administration interface is restricted to the management network or approved VPN/SSH path and is never exposed to ordinary user networks;
4. an exact supported image digest is pinned and its upgrade/rollback procedure is rehearsed;
5. a timed bare-host restore of its database, `/data`, `/etc/letsencrypt`, and route/custom-snippet inventory passes; and
6. GitLab clone/push, Registry push/pull, MinIO upload/download and presigned URLs, FastAPI SSE, cookies, redirects, and certificate renewal pass regression testing.

A useful reassessment signal is more than 20–30 frequently changing proxy hosts or weekly changes by multiple operators; that is an operational heuristic, not a product limit. Until the gates pass, Nginx Proxy Manager is explicitly outside this plan.

### 7.4 Real client IP

The backend currently trusts forwarded headers from every upstream. Under the dedicated-proxy design its private port must accept traffic only from `<proxy-private-ip>`, and the runtime should be changed to trust forwarded headers only from that proxy IP. Prevent client-supplied spoofing:

- When the proxy directly receives PTSC client traffic, overwrite inbound `X-Forwarded-For` with `$remote_addr`.
- If a PTSC load balancer is later placed in front, configure Nginx `set_real_ip_from` only for its exact CIDRs and use the approved real-IP header.
- Never trust arbitrary client-supplied `X-Forwarded-For` values.

This matters because login throttling is IP-based.

### 7.5 Dedicated proxy sizing and failure model

Start `STI-PROXY-01` at 2 vCPU, 4 GB RAM, and 40 GB system/log disk, then adjust from measured concurrent connections, upload traffic, and log growth. Nginx is lightweight, but long-lived SSE connections and large attachment transfers must be included in file-descriptor and timeout testing.

The single proxy deliberately simplifies this stage, but it is also a single point of failure for every web service. Required compensating controls are:

- no GitLab, Runner, database, storage, or business workload on the proxy;
- Nginx managed by systemd with automatic restart;
- version-controlled configuration and `nginx -t` before reload;
- configuration/ACME state copied off-host after every material change;
- a documented clean-VM rebuild taking no more than the approved RTO;
- independent health checks from at least one other internal VM;
- disk, memory, file-descriptor, connection, certificate, and renewal alerts; and
- a tested rollback to the previous Nginx configuration/certificate.

When availability requirements exceed what one VM can provide, add a second proxy and an internal virtual IP/load balancer. Do not add that complexity during UAT unless the single-proxy outage risk is unacceptable.

## 8. Phase 2 — GitLab CE, Registry, and Runner

### 8.1 Installation model

Install GitLab CE using the official Linux package on `STI-DEVOPS-01`. The Linux package bundles GitLab's own PostgreSQL, Redis, Gitaly, and Nginx; those services remain local to GitLab and must not use the PTSC STI application database on `STI-DATA-01`.

The Nginx on `STI-PROXY-01`—not GitLab's bundled Nginx—owns the user-facing ports 80/443 and certificates. Configure GitLab's bundled Nginx and Registry Nginx as private-address HTTP upstreams on fixed non-user-facing ports. Keep GitLab's `external_url` and Registry external URL as their client-facing `https://` names so generated URLs and Docker authentication are correct. The dedicated proxy must set `Host`, `X-Forwarded-Proto https`, real-client IP, and the documented Registry headers/timeouts.

Validate the exact `gitlab.rb` listen settings against the installed GitLab version before applying them. A typical intent is GitLab on `192.168.23.221:8180` and Registry on `192.168.23.221:5050`, with the host firewall allowing only `<proxy-private-ip>`. Those ports are internal implementation choices, not new client endpoints.

Sizing must be validated against the official GitLab requirements and actual CI load. A practical starting allocation for this small project is 8 vCPU, 16 GB RAM, SSD storage, and separate monitored capacity for GitLab data, Registry data, Runner cache, and backup staging. Increase storage from measured repository, artifact, Registry, and retention demand; do not treat the starting number as a capacity guarantee.

### 8.2 Initial GitLab controls

- Create two named administrators and enable 2FA.
- Import all branches and tags, then compare HEAD SHA values with the current GitHub remote.
- Protect `develop`, `uat`, and `master`; prevent force pushes and direct pushes except through the explicitly approved emergency procedure.
- Require CI success before normal merge.
- Keep Gitleaks, dependency audits, and application tests; GitLab CE is not a replacement for those jobs.
- Configure SMTP, backup timers, log rotation, and an administrator notification address.
- Record the exact GitLab CE and Runner versions. Upgrade only through the documented GitLab upgrade path.

### 8.3 GitLab CE governance limitation

GitLab CE cannot provide every hard approval control assumed by paid GitLab tiers. In particular, required merge approvals and protected environments are not equivalent to a hard Product Owner production gate on Free/CE.

Use all available technical controls—protected branches, protected variables, a protected/locked Runner, and a manual Production job—but record Product Owner approval in a release/change ticket before a Maintainer runs the job. If management requires a technically enforced independent Product Owner gate, purchase the appropriate tier or place Production deployment in a separately controlled project/process.

### 8.4 Registry

- Serve the Registry only through `STI-PROXY-01` at `https://sti-registry.ptsc.com.vn`; keep its HTTP backend bound to the DevOps VM's private address and source-restricted to the proxy.
- Store Registry data separately from Runner cache and from application MinIO.
- Build images with commit-SHA tags for traceability, protect release tags where the installed GitLab/Registry supports it, and deploy by resolved `repo@sha256:<digest>`. A SHA-shaped tag is still mutable. Keep `latest` only as a convenience pointer and never deploy it.
- Use project deploy tokens limited to `read_registry` on Stage/Production. Do not use a developer PAT or a temporary CI job password as a persistent server credential.
- Configure cleanup so it never removes images referenced by current/previous release directories or formal release tags.
- Mirror the exact PostgreSQL, MinIO server, MinIO client, BuildKit, test-service, and base images required for offline/on-prem rebuilds.

For the initial small-team deployment, make the signed Registry storage choice **local filesystem on a separately monitored DevOps-VM mount**, not the STI application MinIO. Record the exact effective Registry storage configuration/path, mount, owner/mode, capacity threshold, and whether the Registry metadata database is enabled. Do not rely on an assumed package default.

GitLab's instance backup includes Registry data stored on the local filesystem, but the team must prove inclusion by inspecting the backup result and completing a push/pull restore test. If Registry blobs are later moved to object storage, GitLab's normal backup does not copy those blobs: add a separate versioned off-host backup, consistency procedure, retention rule, and paired restore test. If the Registry metadata database is enabled, verify the installed GitLab version's backup/restore behavior and include its configuration/credentials in restricted custody.

### 8.5 Runner placement and hardening

A separate sixth Runner VM is the preferred future security remediation. Under the current five-VM constraint, a Runner may be co-located on `STI-DEVOPS-01` only with the following controls:

- Docker executor only; no Shell executor.
- `privileged = false`.
- no `/var/run/docker.sock` mount;
- rootless BuildKit for image builds;
- GitLab service containers for PostgreSQL and MinIO tests, rather than host-published test ports;
- project-locked registrations, `run_untagged = false`, and protected tags for build/deploy jobs;
- `concurrent = 2`, with no per-runner `limit`, so the global value is the only cap. This was raised
  from 1 on 2026-10-27, because one job at a time serialised every test job and a merge took about
  an hour to reach UAT. The host has 8 vCPU and 31 GB RAM, with about 18 GB free. Deploy jobs still
  never overlap, because of `resource_group`. Drop back to 1 if GitLab itself slows down while two
  jobs run;
- job cleanup enabled and strict writable-volume, CPU, memory, and disk limits;
- Runner Docker data on a monitored filesystem separate from `/var/opt/gitlab`; and
- trusted internal CA installed in the host, Runner, Docker, and relevant CI images.

Ordinary build/test jobs must never mount or read GitLab's data directories, application secrets, PostgreSQL data, MinIO data, or host SSH private keys. A protected deploy job may hold only its environment-specific remote-deploy key and independently verified `known_hosts` file; it invokes the target host procedure but must never retrieve, print, or artifact the target host's runtime env files.

The deployment SSH exception is intentionally narrow. Provision `ptsc-ci-deploy` separately on Stage and Production and require a different key for each environment. Store each private key only as its matching protected file variable available to protected deploy jobs on the locked deploy Runner; verify target host keys out of band. Each authorized-key line must use `from="192.168.23.221",restrict,command="/usr/local/sbin/ptsc-deploy-dispatch"`. The account has no interactive shell command, SCP/SFTP path, Docker/runtime group, vault access, or general sudo; sudo permits only the root-owned validating dispatcher in section 24.11. Rotate keys at least every 180 days and whenever the Runner, account owner, host, or trust boundary changes.

### 8.6 CI migration without losing gates

Create a single `.gitlab-ci.yml` with this graph:

```text
validate
  -> backend quality/security/tests
  -> frontend lint/typecheck/build/tests
  -> secret scan, documentation links, migration-baseline guard
integration
  -> generated API type freshness
  -> critical E2E
build
  -> backend image
  -> environment-specific frontend image
deploy
  -> develop / UAT / manual Production
```

Port, do not drop, the current GitHub checks:

- Ruff and format checks, Pyright, Alembic upgrade/downgrade/upgrade, ORM/DDL drift, pytest coverage, and Python dependency audit;
- frontend lint, TypeScript 7 typecheck, Vite build, Vitest coverage, and dependency audit;
- full-history Gitleaks scan;
- migration baseline freeze guard;
- generated API contract freshness;
- Playwright critical/non-critical suites and artifacts;
- scheduled performance and restore-drill jobs.

At the first creation of an environment that holds real or retained user data, create the protected GitLab CI variable `MIGRATION_BASELINE_FROZEN=true` for that environment and retain it permanently. The parity pipeline must run the baseline guard with this value, and a controlled test that changes migration `001` must fail. A baseline freeze described only in prose is not enough; removal or bypass of the protected variable is a Production-blocking security/release event.

Replace GitHub-only behavior:

- `github.*` values with `CI_*` variables;
- GitHub artifacts/caches with GitLab artifacts/caches;
- `reporter=github` with console plus JUnit/JSON/HTML artifacts;
- GHCR with `$CI_REGISTRY_IMAGE`;
- the Docker-based `.github/actions/start-minio` action with GitLab service aliases `postgres` and `minio`;
- runtime `ssh-keyscan` with an independently verified protected `SSH_KNOWN_HOSTS` file.

Use branch mapping:

| Branch | Environment | Deployment behavior |
| --- | --- | --- |
| `develop` | `develop` | Automatic after all required checks, if this shared environment remains in use |
| `uat` | `uat` | Automatic or manual after checks; choose one policy and document it |
| `master` | `production` | Manual only, after Product Owner approval and preflight evidence |

Serialize deployments with a GitLab `resource_group` per environment. Normal deployment uses `$CI_COMMIT_SHA`; do not accept an arbitrary unvalidated SHA from a user input.

### 8.7 GitLab backup and restore

Every night:

1. run the GitLab application backup;
2. back up `/etc/gitlab`, including `gitlab.rb` and `gitlab-secrets.json`;
3. back up GitLab/Registry private-listener configuration, TLS/CA trust, host SSH keys, Runner configuration, Docker/Registry CA configuration, timers, and an exact version manifest;
4. verify the signed Registry storage backend: local Registry content is present in the GitLab backup, or object-backed blobs have completed their separate backup;
5. copy the results to the independent backup target; and
6. alert if the newest verified off-host copy is more than 26 hours old.

`gitlab-secrets.json` needs stronger access control because it is required to decrypt protected CI variables and other encrypted database fields. Restore GitLab only to the exact same version and CE edition, then follow the supported upgrade path.

Quarterly, perform an isolated restore and verify login/2FA, clone/push, Registry push/pull, CI variable decryption, Runner execution, SMTP, and `gitlab-rake gitlab:check SANITIZE=true`.

## 9. Phase 3 — Data VM: PostgreSQL and archived MinIO Community

### 9.1 Filesystem and ownership layout

Use explicit bind-mounted paths so an operator can identify and recover the data without depending on opaque Docker volume names. One suggested layout is:

```text
/opt/ptsc-data/compose/               data-only Compose and pinned manifests
/opt/ptsc-data/scripts/               reviewed data provisioning/backup/restore scripts
/etc/ptsc-data/postgres/              PostgreSQL config and restricted secrets
/etc/ptsc-data/minio/                 MinIO config and restricted secrets
/etc/ptsc-data/backup/                backup client config and encryption material
/srv/ptsc-postgres/data/              PostgreSQL data filesystem
/srv/ptsc-minio/data/                 new STI-owned MinIO data filesystem
/srv/ptsc-backup-staging/             temporary local staging, not the DR copy
```

Separate block devices are preferable. Separate directories on one disk do not protect against disk, VM, hypervisor, ransomware, or operator failure. Set ownership and mode explicitly; the backup service can read what it needs without making application accounts data administrators.

Make `/srv/ptsc-postgres`, `/srv/ptsc-minio`, and `/srv/ptsc-backup-staging` explicit mount roots; the `data` subdirectories live below those mounts. Do not use a plain directory on `/` as a substitute when a mount fails. Record each mount's UUID or network-export identity, expected filesystem type/source, root-owned sentinel filename, capacity, and dependent systemd unit in the site inventory.

Before data is accepted, record the approved at-rest encryption decision and key-recovery procedure for VM datastores, snapshots, `/srv/ptsc-postgres`, `/srv/ptsc-minio`, GitLab storage, and off-host backups. The encryption-key custodian and recovery test must be independent of a single developer account. If encryption is not available, record the accepted risk, physical/storage access controls, and review expiry.

### 9.2 PostgreSQL 17 design

The least disruptive model is one pinned PostgreSQL 17 instance on `STI-DATA-01` with separate UAT and Production databases and roles. This preserves the repository's current shared-cluster assumption while reducing operational load for two developers.

Use the repository baseline `postgres:17.10-bookworm`, mirrored to the internal Registry and pinned by digest after validation. Minor-version changes must pass backup/restore and UAT tests before Production. Do not use `latest`.

For a brand-new PostgreSQL data directory, set `POSTGRES_INITDB_ARGS=--data-checksums` in the restricted initialization environment before its first start, then record `SHOW data_checksums;` in the build evidence. A populated directory needs a separate approved offline checksum-enablement or migration plan; never run an untested checksum operation on Production. Monitor checksum status, autovacuum, long transactions, and transaction-ID age throughout the three-year horizon.

Create only the databases needed on this server:

| Environment | Database | Runtime role | Bucket |
| --- | --- | --- | --- |
| UAT | `ptsc_uat` | `ptsc_uat_app` | `ptsc-attachments-uat` |
| Production | `ptsc_prod` | `ptsc_prod_app` | `ptsc-attachments-production` |

Do not create `ptsc_dev` on the shared on-prem Data VM unless a deliberate shared-develop environment is approved. Local development remains local.

For stronger separation before Production, use four role classes per environment:

- `ptsc_<env>_owner`: `NOLOGIN`, owns schema objects;
- `ptsc_<env>_migrator`: used only by the Alembic deployment job;
- `ptsc_<env>_app`: runtime DML and sequence privileges only; and
- `ptsc_<env>_backup`: read/backup privileges needed by the selected backup method.

This requires adding a deployment-only `MIGRATION_DATABASE_URL` or equivalent because Alembic currently reuses `DATABASE_URL`. Until that refactor is complete, the current per-environment owner role can be used in UAT, but Production should not give routine runtime code unnecessary schema-administration privileges.

### 9.3 PostgreSQL access and TLS

- Publish the container's `5432` only on the Data VM's private address and loopback. The container may listen on its isolated Docker interfaces so those two host bindings work; firewall and `pg_hba.conf` still enforce source/database/role restrictions.
- Permit `5432` only from the Stage VM, Production VM, and specifically approved Data-VM administration/backup jobs.
- PostgreSQL is not HTTP and does not pass through Nginx. Under this simplified internal-only design, use its native protocol directly over the protected server network.
- Use `scram-sha-256` authentication and explicit source/database/user rules in `pg_hba.conf`; reject everything else.
- Internal PostgreSQL TLS is optional for this stage only if the section 4.2 server-segment CIDR, membership, isolation, ownership, and negative reachability evidence accepts it as trusted. If PTSC policy requires encryption in transit or that evidence is incomplete, enable PostgreSQL TLS with a certificate-valid private service DNS name and client `sslmode=verify-full` before Production.
- Create the `unaccent` and `pg_trgm` extensions required by the baseline migration.
- Size `max_connections` from two application pools (currently up to ten each), migrations, backup, monitoring, and emergency headroom.
- Log connections, disconnections, checkpoints, and slow queries at an agreed threshold without logging passwords or sensitive statement parameters.

Example policy intent—not a blind copy/paste `pg_hba.conf`—is:

```text
host  ptsc_uat   ptsc_uat_app   192.168.23.222/32  scram-sha-256
host  ptsc_prod  ptsc_prod_app  192.168.23.223/32  scram-sha-256
host  all        all            0.0.0.0/0           reject
```

Add explicit migrator and backup entries from their real source. Keep the final reject rule and test both intended access and cross-environment denial.

### 9.4 PostgreSQL provisioning and credential rotation

The current `infra/postgres/init-databases.sh` is mounted into `/docker-entrypoint-initdb.d`, which runs only when a data directory is initialized. Editing an env file later does not rotate existing role passwords.

Create a rerunnable Data-VM provisioner that:

1. accepts an explicit environment allow-list (`uat`, `production`);
2. creates roles/databases/extensions idempotently;
3. applies database and schema ownership/privileges deliberately;
4. revokes public and cross-environment access;
5. verifies the runtime role can migrate only when intended and can perform required application operations;
6. verifies UAT cannot connect to Production and Production cannot connect to UAT; and
7. supports an explicit two-secret overlap procedure for password rotation where possible.

Run provisioning only from `STI-DATA-01` under an audited operator account. App deploys must never recreate roles or databases.

### 9.5 MinIO Community compatibility exception

The Data Platform's MinIO implementation is a **design and compatibility reference only**. It is not the STI runtime, administrator, backup source, or current integration endpoint. The repository currently references these candidate versions for the new STI instance:

- server: `pgsty/minio:RELEASE.2026-08-04T00-00-00Z` (fork cộng đồng — image chính thức `minio/minio` đã bị gỡ khỏi Docker Hub/Quay, xem ADR-0013);
- client: `pgsty/mc:RELEASE.2026-08-04T00-00-00Z`; and
- Python client lock: `minio 7.2.20`.

If the internal reference implementation uses a different release, compare its S3 behavior and operational lessons with the repository candidate. Do not copy its image blindly and do not access its data/configuration to complete STI deployment. Select one STI baseline through vulnerability, license, compatibility, backup, and restore review, then own that baseline independently.

Before relying on the service:

1. obtain only the reference release/features needed for comparison through an approved documentation or review channel;
2. pull/build and inspect the selected STI server/client image IDs and digests;
3. run the repository's real MinIO compatibility suite against an isolated STI test instance;
4. mirror the exact accepted server and `mc` images into the STI internal Registry;
5. record destination digests and pin Compose as `tag@sha256:<digest>`;
6. create encrypted off-host `docker save` archives with SHA-256 checksums for rebuild when upstream artifacts disappear;
7. record the source license and complete the company's AGPL/compliance review;
8. scan the frozen images and record accepted/unresolved findings;
9. prohibit unattended pull, rebuild, or upgrade; and
10. retest the full application storage lifecycle after any image, SDK, Nginx, certificate, or policy change.

Because the repository is archived and no longer maintained, a successful vulnerability scan today is not a guarantee of future safety. Isolation, backup, and an exit path are mandatory compensating controls.

### 9.6 MinIO network and Nginx

- Run one new STI-owned single-node instance on `STI-DATA-01`; this is not high availability.
- Bind API `9000` to `192.168.23.224` and allow only the dedicated proxy plus local Data-VM jobs. Bind console `9001` to loopback.
- `STI-PROXY-01` exposes the S3 API to PTSC clients as `https://sti-files.ptsc.com.vn` and exposes separate private HTTP service names `http://s3.uat.svc.sti.ptsc.com.vn` and `http://s3.prod.svc.sti.ptsc.com.vn` only to their matching app hosts.
- Preserve the original `Host` header; S3 presigned signatures depend on it.
- Set `client_max_body_size 120m` because the existing files template provides headroom for 100 MB imports.
- Use long read/send timeouts and disable request buffering where required for large streaming uploads.
- Keep the console loopback-only and reach it through a short-lived SSH tunnel when needed.
- Set each environment's `S3_ENDPOINT` to its matching `http://s3.<env>.svc.sti.ptsc.com.vn` record and `S3_PUBLIC_ENDPOINT=https://sti-files.ptsc.com.vn`. All names resolve to the dedicated proxy; Nginx forwards to MinIO over private HTTP.
- Restrict the internal HTTP virtual host to the Stage and Production source IPs. It must not be resolvable/reachable from ordinary user networks.

### 9.7 Buckets, service accounts, and CORS

Use the current code's bucket names as the default source of truth:

- `ptsc-attachments-uat`;
- `ptsc-attachments-production`.

These are STI application buckets only. Do not reuse a Data Platform bucket name, account, policy, or object prefix. If the current STI UAT deployment already contains attachments under a different STI bucket, inventory and migrate those objects explicitly; no Data Platform object migration is part of this plan.

Create one service account per environment. Each account may list its bucket and perform only the object/multipart operations the application requires. It must not access the other environment, manage users, change server configuration, or read the root account.

Replace the current blanket `s3:*` policy with a tested least-privilege policy. Provisioning must fail closed; remove `\|\| true` from user/policy creation and verify the final bucket, user, policy, CORS, and cross-bucket denial.

CORS must list exact approved origins, including `https://sti-stage.ptsc.com.vn` and `https://sti.ptsc.com.vn`. Do not use `*` with credentialed browser behavior. Remove the current Production-coupled demo bucket/account unless management formally approves and isolates it.

### 9.8 Mandatory MinIO compatibility tests

Run `backend/tests/integration/test_storage_minio_real.py` against the accepted endpoint/account and add operational cases for:

- DNS/TLS verification and internal/browser-facing URL behavior;
- browser presigned PUT and GET through Nginx;
- Unicode object keys;
- HEAD/info, range reads, overwrite/ETag, and delete;
- multipart upload at the largest approved size;
- exact CORS behavior from UAT and Production origins;
- expired/modified presigned URL rejection;
- UAT-to-Production and Production-to-UAT access denial; and
- backup-to-empty-instance restore.

Store no production file content in CI artifacts.

### 9.9 MinIO exit triggers

Start migration evaluation immediately if any of these occurs:

- an unpatched critical/high vulnerability affects the deployed path;
- a restore drill fails or cannot meet the approved RTO;
- a new OS, Docker, TLS, SDK, or browser requirement becomes incompatible;
- internal audit rejects archived/unsupported software or AGPL treatment;
- the service needs HA, vendor SLA, supported encryption, replication, or compliance features;
- upstream artifacts disappear and the mirrored rebuild is not viable; or
- the application storage compatibility test fails after a required dependency update.

The application's generic S3 endpoint configuration and real integration test are the migration seam. Candidate replacements must be tested against the same suite; this plan does not preselect AIStor or another vendor.

### 9.10 Future Data Platform exchange readiness — disabled now

No Data Platform integration is implemented or required for UAT/initial Production. The current-state firewall, DNS, Nginx, IAM, Compose, and application configuration must contain no Data Platform endpoint, credential, replication rule, shared bucket, or scheduled exchange job.

Using S3-compatible technology on both sides reduces future protocol risk, but matching MinIO products or versions does **not** by itself create a safe data-sharing solution. The future work still needs an explicit data contract and application/integration implementation.

When a real use case is approved, evaluate these patterns in order:

1. an authenticated application/API exchange with an explicit schema and ownership contract;
2. a dedicated exchange bucket/prefix with a separate least-privilege integration account; or
3. an asynchronous export/replication job with retry, audit, reconciliation, and deletion rules.

Do not implement future sharing by mounting the same MinIO volume, sharing either root account, giving one system access to the other's application buckets, or connecting directly to the other system's PostgreSQL database.

Before enabling any route, approve and test:

- business purpose, data owner, legal/classification requirements, and allowed fields;
- source of truth, direction, frequency, latency, schema/versioning, and conflict handling;
- dedicated identities, least-privilege read/write scope, credential rotation, and revocation;
- proxy/firewall/DNS routes and whether encryption is required across the integration boundary;
- audit events, monitoring, quotas, lifecycle, retention/deletion, backup, and incident ownership;
- idempotency, retry/dead-letter behavior, reconciliation, RPO/RTO, and rollback;
- non-Production contract/security/performance tests; and
- signed Product Owner, security, STI technical, and counterpart-system approval.

Keep the future exchange configuration separate from `ptsc-attachments-uat` and `ptsc-attachments-production`. A dedicated integration adapter/configuration may be required because the current application storage settings describe one application bucket, not a complete cross-platform data-sharing workflow.

## 10. Phase 4 — application hosts and Nginx

### 10.1 Application-only Compose

Refactor `infra/docker/uat/docker-compose.yml` and `infra/docker/production/docker-compose.yml` so their service list contains only:

```text
backend
frontend
```

Remove local `postgres`, `minio`, `minio-init`, their named volumes, the local database-init mount, and data-service root environment files. Parameterize the published address, bind backend/frontend ports only to each VM's private address, and allow them only from `<proxy-private-ip>`. Keep container-internal health checks, restart policies, memory limits, and immutable image inputs.

Create a separate `infra/docker/data/docker-compose.yml` for the Data VM. It should define STI-owned PostgreSQL and MinIO services and explicit one-shot provisioning jobs, but app deployment must never run those jobs implicitly.

### 10.2 Application environment values

UAT example:

```dotenv
DATABASE_URL=postgresql+asyncpg://ptsc_uat_app:<secret>@db.uat.svc.sti.ptsc.com.vn:5432/ptsc_uat
S3_ENDPOINT=http://s3.uat.svc.sti.ptsc.com.vn
S3_PUBLIC_ENDPOINT=https://sti-files.ptsc.com.vn
S3_BUCKET=ptsc-attachments-uat
S3_ACCESS_KEY=<uat-bucket-service-account>
S3_SECRET_KEY=<secret>
CORS_ORIGINS=https://sti-stage.ptsc.com.vn
FRONTEND_BASE_URL=https://sti-stage.ptsc.com.vn
COOKIE_SECURE=true
COOKIE_SAMESITE=lax
ENVIRONMENT=uat
```

Production example:

```dotenv
DATABASE_URL=postgresql+asyncpg://ptsc_prod_app:<secret>@db.prod.svc.sti.ptsc.com.vn:5432/ptsc_prod
S3_ENDPOINT=http://s3.prod.svc.sti.ptsc.com.vn
S3_PUBLIC_ENDPOINT=https://sti-files.ptsc.com.vn
S3_BUCKET=ptsc-attachments-production
S3_ACCESS_KEY=<production-bucket-service-account>
S3_SECRET_KEY=<secret>
CORS_ORIGINS=https://sti.ptsc.com.vn
FRONTEND_BASE_URL=https://sti.ptsc.com.vn
COOKIE_SECURE=true
COOKIE_SAMESITE=lax
ENVIRONMENT=production
IMPERSONATION_ENABLED=false
```

Replace placeholders with approved values in restricted server files. If internal PostgreSQL TLS becomes required, use a certificate-valid private hostname and restore the tested `ssl` settings. If a separate `MIGRATION_DATABASE_URL` is introduced, the runtime `DATABASE_URL` must use the restricted application role.

The frontend build must use the matching same-origin API URL and files CSP origin. Reconcile the existing build-variable discrepancy for `VITE_SSO_MICROSOFT` before enabling Microsoft SSO. Remove `VITE_SUPABASE_URL` from the frontend Docker build, CI variables, and environment examples unless a reviewed source change reintroduces an actual consumer; unused build inputs create false configuration state. Validate the CSP in UAT using reports, then replace `Content-Security-Policy-Report-Only` with an enforced `Content-Security-Policy` header before Production. Any temporary report-only exception has a named report destination, owner, expiry, and explicit Product Owner/security acceptance.

### 10.3 Dedicated proxy Nginx requirements

Maintain one version-controlled proxy configuration set on `STI-PROXY-01`. It can use separate files for maintainability, but they are loaded by one Nginx service. The set must include:

- HTTP-to-HTTPS redirect if port 80 is approved;
- exact `server_name`, shared/approved certificate, and full-chain paths;
- UAT `/` and `/api/` routes to the Stage VM's private HTTP ports;
- Production `/` and `/api/` routes to the Production VM's private HTTP ports;
- files HTTPS and internal-HTTP routes to MinIO, preserving `Host`;
- GitLab and Registry routes with their required headers, upload limits, buffering, and timeouts;
- `Host`, sanitized real-client IP, `X-Forwarded-Proto https`, and `X-Request-Id`;
- `proxy_http_version 1.1`;
- no buffering and a long read timeout for SSE routes (or, for simplicity at this scale, all `/api/` responses);
- upload size consistent with application limits;
- security headers, without premature domain-wide HSTS;
- per-virtual-host access/error logs with rotation; and
- a configuration test before every reload.

The backend already sends `X-Accel-Buffering: no` for notifications, proposal comments, and task comments, but the dedicated proxy must still permit long-lived streams. Test an SSE connection for longer than the shortest proxy timeout. When SSE is deliberately disabled, verify the frontend's polling fallback.

### 10.4 Deployment script separation

Refactor `scripts/deploy/deploy.sh` to this sequence:

1. validate application-only environment and image references;
2. validate the root-owned host/environment marker and take the host-side deployment lock;
3. verify private PostgreSQL authentication and MinIO access through the proxy's internal HTTP route without admin credentials;
4. request/trigger a Data-VM pre-migration database backup and receive its immutable backup ID/checksum;
5. fail the deployment if backup verification or off-host copy fails;
6. pull exact backend/frontend images;
7. run Alembic using the migrator role;
8. run UAT seed only when explicitly intended; never seed Production;
9. start backend/frontend;
10. run container/private-address readiness and smoke tests;
11. run client-facing HTTPS smoke tests through `STI-PROXY-01` from another PTSC VM;
12. checksum/root-finalize release metadata and atomically promote `current` only after every health decision passes; and
13. record SHA, image digests, migration revision, backup ID, deployer, approval/change ID, and result.

Do not automatically restore a database merely because a new application image is unhealthy. Image rollback and database rollback are different operations. A migration may be forward-only and new writes may already exist. Database restore requires incident authority, an explicit recovery point, and acknowledgement of data loss/reconciliation.

### 10.5 Proxy-path smoke test

Extend `scripts/deploy/smoke.sh` or add `smoke-proxy.sh` to test through approved internal DNS/TLS:

1. certificate chain and hostname;
2. frontend `/` and a direct SPA deep link;
3. backend `/health` through `/api` or the approved health route;
4. login using a dedicated non-privileged smoke account;
5. refresh-cookie behavior after reload;
6. one authenticated read;
7. SSE connection/event or documented polling fallback;
8. presigned attachment upload, confirm, range/download, and cleanup in a dedicated smoke scope; and
9. request ID propagation into Nginx/backend logs.

Never use a real employee account or leave reusable plaintext smoke credentials in an example env file.
