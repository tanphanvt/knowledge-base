# Mitigation plan — CVE-2026-98432 on PTSC STI infrastructure

| Field | Value |
| --- | --- |
| Advisory | VTI_2026_0709, Viettel Threat Intelligence, TLP:GREEN. Do not publish openly. |
| Component | Linux kernel IPv4 TCP connection handling. Containers share their host kernel. |
| Severity | Ubuntu: Critical, CVSS 3.1 score 9.8. VTI: Medium. The full vector was not reverified. |
| Source check | 2026-11-05 13:35:29 +07:00; 5 public primary-source pages fetched without the cache. |
| Host status | **UNKNOWN.** No PTSC host was inspected during this review. |
| Document status | **Corrected planning document. Not an approved executable runbook.** |
| Execution | IT must complete discovery, package selection, impact review, and recovery preparation before server changes. |
| Supporting notes | [Source status](research-upstream-status.md), [mitigation evidence](research-mitigations.md), [VTI translation](VTI-2026-0709-cve-2026-98432-en.md). |

This revision replaces the earlier plan's unsafe commands and unsupported deployment assumptions.
No server command, mitigation, installation, or reboot ran during this verification.

## 1. Decision summary

**Install a vendor-supported fixed kernel, boot it, and verify the result.**
Temporary controls can reduce risk, but they do not establish that the vulnerability is fixed. [S1], [S2], [S3]
This plan does not rely on an unverified livepatch.

| Step | Action | Owner | Gate |
| --- | --- | --- | --- |
| A | Inventory the actual hosts, kernel packages, ingress paths, and service dependencies. | Authorized IT operator | Required before selecting changes. |
| B | Approve targeted exposure restrictions or temporary controls where needed. | IT security and service owners | Review side effects, namespace coverage, and recovery. |
| C | Select and test the exact fixed package on UAT or a representative test VM. | IT; developer validates the application | Review package origin and the complete installation transaction. |
| D | Update and reboot one approved host at a time. Give the shared data VM a separate coordinated outage. | IT | Console access, backups, recovery, and maintenance approval must be ready. |
| E | Verify the running kernel and all affected service paths. | IT and developer | Failed checks block the next host and public publication. |
| F | Keep remediation open until the required hosts run verified fixed kernels. | Security owner | Temporary controls or risk acceptance do not close remediation. |

Do not infer that production is offline from unchecked repository checklists.
If the service is already public, request an urgent exposure decision from IT.
Do not interrupt a live service without approval.

## 2. Risk and host scope

Ubuntu rates the vulnerability Critical. Canonical says it is not specific to MPTCP. [S1], [S2]
AWS describes crafted IPv4 TCP packets with IP options reaching an affected listener under specific conditions.
AWS also describes demonstrated unauthenticated remote code execution against an MPTCP listener. [S3]

An open TCP port creates potential reachability. It does not prove successful exploitation.
Kernel status, packet handling, listener behaviour, and other attack conditions still matter.
HTTPS and application login do not fix kernel TCP processing.

The following names and addresses come from the [repository inventory](../../operations/on-prem/02-scope-and-architecture.md).
They are planned inventory values, not observations of live servers.

| Candidate host | Planned role | Required confirmation |
| --- | --- | --- |
| `STI-PROXY-01`, address unassigned in the plan | Central ingress proxy | Whether it exists, its OS/kernel, actual TCP termination, and bypass routes. |
| `STI-PROD-01` / `vm-prod`, `192.168.23.223` | Production application | OS/kernel, listeners, published ports, namespaces, and current exposure. |
| `STI-STAGE` / `vm-stage`, `192.168.23.222` | UAT application | OS/kernel, listeners, and service dependencies. |
| `STI-DATA-01` / `vm-data`, `192.168.23.224` | Shared data services | OS/kernel, actual PostgreSQL/MinIO bindings, consumers, and shared-outage impact. |
| `STI-DEVOPS-01`, `192.168.23.221` | GitLab, registry, runner | OS/kernel, reachable listeners, and deployment dependencies. |

All affected-status decisions remain **UNKNOWN** until IT collects evidence.
Do not assume that MinIO binds to loopback or that a private address prevents internal attacks.
An application compromise is not automatic proof of host compromise.

Confirm the actual TCP endpoint, not only the TLS certificate location.
A terminating proxy creates a separate backend connection; NAT alone does not provide that separation. [S3]
Assess the proxy itself and check for routes that bypass it.

The on-prem target is internal/VPN access, with a dedicated Nginx proxy.
Repository Compose and preflight descriptions also differ about host Nginx and Kong.
None proves the live topology. A new Internet route needs its own approved architecture and network change.

## 3. Vendor fix status at the check time

| Item | Verified result | Deployment implication |
| --- | --- | --- |
| Upstream fix | Commit `e3f33b0a1d89d738e2b913dab519226eaf76e15b` changes `kfree()` to `kfree_rcu()` in 2 IPv4 files. [S4] | A source fix is confirmed. Select an Ubuntu package through vendor evidence, not upstream version arithmetic. |
| Jammy generic `linux` | Canonical identifies `5.15.0-203.213` as a proposed fix. The tracker labels the release work in progress. [S1], [S2] | Proposed candidate, not a confirmed normal-channel package for a PTSC host. |
| Noble generic `linux` | Canonical identifies `6.8.0-149.149` as a proposed fix. The tracker labels the release work in progress. [S1], [S2] | Same qualification. Do not describe that number as a proven vulnerable installed package. |
| Jammy `linux-hwe-6.8` | Tracker target: `6.8.0-149.149~22.04.1`, work in progress. [S1] | Separate source package. Confirm current publication and suitability. |
| Other packages and releases | No complete package-archive or USN search ran. | Status must be established for each installed flavour. |
| VTI stable-release table | Stable backport numbers were not fetched again during this check. | Do not use the table to choose an Ubuntu kernel. |

Canonical permits users with their own kernel acceptance tests to choose the proposed fixes. [S2]
The earlier blanket claim that no installable fix existed was incorrect.
Normal-channel availability, proposed availability, and PTSC production approval are separate decisions.

Prefer the supported fixed package from the normal approved update channel.
An emergency proposed-kernel rollout requires explicit approval, exact package selection, representative testing, and recovery preparation.
Do not enable broad proposed upgrades or use `apt full-upgrade` as a kernel-only procedure.
Recheck vendor status and the approved mirror before every rollout.

## 4. Phase A — read-only discovery

An authorized IT operator must gather the evidence.
The developer does not need unrestricted production credentials to validate the application.
The previous SSH attempt failed authentication; it supplied no production diagnostic evidence.

For each confirmed Ubuntu host, run these checks separately and record each exit status:

```bash
hostname
uname -r
cat /etc/os-release
dpkg -l 'linux-image*'
sysctl net.mptcp.enabled
sysctl net.ipv4.tcp_migrate_req
sudo ss -lntp
```

Use the installed distribution's equivalent tools if the host is not Ubuntu.
Record the source package, package version, flavour, installed kernel meta-package, and repository origin.
Do not truncate the package list or compare only the upstream-looking part of `uname -r`.

IT must also inspect these items with version-appropriate tools:

- MPTCP sockets and relevant network namespaces. Where supported, `ss --mptcp --all --numeric` can help.
- Relevant BPF programs **and attachments**. `BPF_SK_REUSEPORT_SELECT_OR_MIGRATE` is an attach type, not a map type. [S4]
- The complete effective firewall rules, active firewall manager, Docker port publications, and incoming packet paths.
- The bootloader, previous bootable kernel, free boot-disk space, and independently tested VM-console access.
- Actual backup destinations, recoverability evidence, service owners, patch ownership, and maintenance dependencies.

A missing tool, unsupported option, permission error, or absent sysctl key means **unknown**, not safe.
Do not suppress stderr or replace a failed command with a message that a feature is absent.
`lsmod` does not exclude built-in features. `ss -lnt` alone does not exclude MPTCP.
An outbound `ip route get` result does not establish an incoming firewall hook.
Do not paste secrets, real environment files, or full container-inspection output into the evidence record.

**Stop here** until the host and packet-path inventory is sufficient to select changes.

## 5. Phase B — separately approved temporary controls

These controls do not replace a kernel fix. Review each control with its service owner. [S1], [S2]
Run approved commands individually, check the exit status, and stop on failure.
Do not let a later successful command hide an earlier failure.

### B1. Restrict reachable listeners

Prefer the existing approved internal/VPN boundary while IT prepares the kernel change.
Any temporary source restrictions must preserve approved administration and service dependencies.
Do not expose database, storage-console, application-upstream, registry-upstream, or Docker-administration endpoints directly to the Internet.
Do not assume that a host firewall covers Docker-published ports.

### B2. Review MPTCP and migration controls

`net.mptcp.enabled=0` prevents new MPTCP socket creation in that namespace. [S5]
It does not establish that existing sockets are closed or that container namespaces have changed.
The current upstream default is enabled; the PTSC build and runtime values remain unknown.

`net.ipv4.tcp_migrate_req=0` addresses one migration path, not the ordinary TCP race.
Relevant reuseport BPF migration is a separate path. [S4]
Do not remove a BPF program without identifying its owner and dependencies.

If approved, apply only the selected sysctl keys in the relevant namespaces and read them back.
Have the configuration owner manage persistence and verify it after reboot or container recreation.
Do not use `sysctl --system` as a narrow application step: it reloads unrelated settings too.
Do not assume that these changes have zero service impact.

### B3. Optional IPv4-options filter

Ubuntu publishes a filter that drops incoming IPv4 TCP packets containing IPv4 options.
Ubuntu explicitly says that it reduces risk but does not fully prevent exploitation. [S1]
It assumes that legitimate IPv4 options are unnecessary.

The following is **candidate nftables file content**, not a shell command. This file is the single
canonical copy of the rule; [mitigation evidence](research-mitigations.md) links here instead of
repeating it:

```nft
table inet cve_2026_98432 {
    chain input {
        type filter hook input priority -310; policy accept;
        ip protocol tcp ip hdrlength > 5 counter drop
    }
}
```

After IT stages and approves the exact file, a Linux operator can check its syntax:

```bash
sudo nft --check --file /etc/cve-2026-98432.nft
```

Stop if this check fails. It does not apply the rule.
A successful syntax check does not prove correct coverage or complete protection.
Application and persistence require a separately reviewed command and a recovery path.
Do not retry blindly if the table already exists; repeated loading can add duplicate rules.

- This candidate uses `input`. Docker-forwarded traffic and separate namespaces need their own verified coverage. [S1]
- Do not change it to another hook without reviewing the actual packet path.
- A zero counter can mean no matching traffic arrived. Normal website traffic does not validate this drop rule.
- A positive counter proves a match and a drop, not an exploit attempt or complete prevention.
- Validate benign matching traffic and normal traffic in an authorized test environment. Do not run an exploit against production.
- The filter does not target TCP options such as timestamps and window scaling. [S1]
- Ubuntu's persistence recipe assumes nftables owns `/etc/nftables.conf`, without UFW or firewalld. [S1]
- Do not append includes, enable another firewall service, or flush the ruleset without the active configuration owner's approval.

See the [mitigation evidence](research-mitigations.md) for the corrected command rationale and coverage limits.

## 6. Phase C — prepare, patch, and reboot

### C1. Prepare recovery and data protection

Before a reboot, IT must confirm console access and a usable previous kernel, including its modules and initramfs.
Record the recovery owner and the steps for boot failure, network loss, or failed service checks.
Do not assume that remote SSH access is sufficient for boot recovery.

Follow the [backup and restore runbook](../../operations/backup-restore-runbook.md).
Its backup scripts run on the **data VM**, not the application VM.
An authorized operator must load the approved backup configuration without disclosing its secrets.
The installed paths and configuration must first be confirmed.

Example labels for approved manual backups on that VM. Run them only inside an approved change,
and confirm the script path, the arguments, and the environment file on that host first:

```bash
/opt/ptsc/scripts/backup-db.sh production pre-kernel-cve-2026-98432
/opt/ptsc/scripts/backup-db.sh uat pre-kernel-cve-2026-98432
```

Check each backup result separately. Stop if a required backup fails.
Verify a readable off-host copy and recent restore evidence for the affected data.
A successful cron exit does not prove off-host replication; the runbook permits a warning when no destination is configured.
Database dumps do not include MinIO attachments. Verify attachment backups and their recovery process too.
Do not run a restore test against a live production database.

### C2. Select and test the exact package transaction

Identify the installed kernel source, flavour, meta-package, supported release, and approved repository.
Confirm that the selected package contains this CVE fix.
Use the package manager's simulation and review the entire transaction before approval.
Check unexpected removals, unrelated upgrades, boot-space needs, signed packages, and mirror availability.

The installation command remains intentionally unspecified until these facts are known.
Do not copy a generic `apt full-upgrade` command or install a mainline kernel merely to match the VTI table.
Keep application images, database versions, migrations, and seed operations outside this kernel change.

Test a representative kernel and workload in UAT or an isolated representative VM first.
IT must set an acceptance period based on risk and test coverage; no fixed soak time guarantees safety.
UAT does not prove the recovery of the shared production data VM.
Do not postpone urgent exposure restrictions while waiting for acceptance testing.

### C3. Separate the outage scopes

| Host group | Required handling |
| --- | --- |
| UAT application VM | Approved test outage. Reboot and verify it before promoting the tested change. |
| Production application VM | Separate production window after acceptance. Confirm dependencies and container startup behaviour. |
| Shared data VM | A coordinated outage for **both UAT and production**. Quiesce affected users and jobs, verify backups, then reboot and recover data services before resuming clients. |
| Actual ingress proxy | Separate outage planning for all routes it serves. Confirm management access and a safe network recovery path. |
| DevOps VM | Coordinate with active CI, registry, and deployment activity. Do not run a dependent deployment during its reboot. |

Update one approved host at a time. Stop the rollout if any installation, reboot, or verification fails.
Do not assume restart policies will recover every service automatically.
Measure the reboot and recovery time during testing; a backend-restart estimate is not a host-outage estimate.

### C4. Recovery if a check fails

Use the approved console and boot-recovery procedure. A previous kernel must actually be bootable.
Reverting to an older vulnerable kernel reopens the risk. Restore approved exposure restrictions and notify the security owner.
Do not restore a production database merely because a kernel fails to boot.
A data restore needs a separate decision, a verified recovery point, and explicit approval for potential data loss.
Remove only temporary rules or settings owned by this change when reverting them.

## 7. Verification and closure

For each host, retain timestamped evidence that these checks passed:

- The host booted the intended fixed kernel, and the running kernel maps to the approved vendor package.
- Required services, storage mounts, network routes, firewall controls, and namespace settings recovered.
- Public and private access paths match the approved network design, including negative reachability tests.
- Login, refresh, deep links, SSE, and attachment access work through the real proxy and files routes.
- Database and object-storage checks pass. A frontend health response alone does not establish data-service health.
- UAT passes the agreed workflow tests. Production uses only separately authorized test records and actions.
- Both environments recover after a shared-data reboot. Confirm job scheduling and the approved backend worker count.
- Kernel and service logs show no new faults that block acceptance. Quiet logs are not proof of no exploitation.

Do not use `curl -k` or a guessed loopback port as proof that the user-facing TLS path works.
Run state-changing production tests only with approval. Do not advance a real business record as a smoke test.

Attach operational evidence to the approved change record and relevant [go-live items](../../operations/go-live-checklist.md).
Do not tick a checklist from source review alone.
A failed check blocks the next host, closure, and new Internet publication.

The default launch gate requires verified fixes on the assessed path and accepted service tests.
Any exception needs the authorized risk owner's approval, scope, residual risk, compensating controls, expiry, and a patch deadline.
A signed exception does not make the kernel safe or close remediation.

## 8. Monitoring and incident limits

Monitor unexpected reboots, kernel faults, service failures, backup freshness, and temporary-control changes.
Investigate anomalies through the existing incident process.
Each signal can have causes unrelated to this CVE.

Filter counters measure matching traffic. They are not a validated exploitation detector.
HTTP logs do not capture every rejected or incomplete TCP handshake.
This review did not establish a reliable PTSC-specific detection method.
Neither quiet logs nor AWS's reported observation establishes that PTSC is uncompromised. [S3]

Do not install a debug kernel or a new monitoring agent on production as part of this plan without separate approval.

## 9. Inventory and ownership records

Confirm the existing records before declaring a governance process absent.
The repository does not establish whether IT already maintains an external inventory or patch process.
Record or link the actual OS/kernel inventory, service owner, patch SLA, emergency path, maintenance window, and tested recovery method.
Use the [build phases](../../operations/on-prem/03-build-phases.md) and [handover pack](../../operations/on-prem/09-handover-pack.md).

## 10. Open items before execution

| Item | Owner | Status |
| --- | --- | --- |
| Confirm actual hosts, OS releases, kernels, source packages, and flavours. | IT | Open |
| Confirm current public exposure, TCP termination, firewall ownership, Docker paths, and namespaces. | IT and network owner | Open |
| Select current fixed packages and approve any proposed-channel exception. | IT security and Linux owner | Open |
| Confirm off-host DB/object backups, restore evidence, console access, and previous-kernel recovery. | IT and data owner | Open |
| Agree UAT acceptance, per-host order, shared-data outage, and stop conditions. | IT and service owners | Open |
| Validate the application through authorized access or supervised testing. | Developer and IT | Open; unrestricted developer SSH is not a prerequisite. |
| Approve any new Internet exposure or documented launch exception. | Authorized risk and network owners | Open |
| Send the external assistance request to Viettel Threat Intelligence, after owner approval. | IT and security owner | Open; draft at [assistance request](VTI-2026-0709-assistance-request.md) |

## 11. Corrected message for the IT director

The full external request lives in [VTI-2026-0709-assistance-request.md](VTI-2026-0709-assistance-request.md).
The short message below is for internal escalation only.

> Ubuntu rates CVE-2026-98432 Critical, with CVSS 3.1 score 9.8. It affects Linux IPv4 TCP processing and is not specific to MPTCP.
>
> We have not inspected the PTSC hosts, so their affected status and actual exposure remain unknown.
> Canonical identifies proposed fixes for Jammy and Noble. We must confirm the exact kernel flavours and current package channels before selecting an update.
>
> Please authorize IT discovery and an urgent patch plan with tested console recovery, verified backups, and separate maintenance scopes.
> The shared data VM can interrupt both UAT and production. Temporary controls reduce risk but do not replace the kernel fix.
>
> Please defer new Internet publication until the assessed path is patched and verified, unless the authorized owner records a time-limited risk exception.

## Sources and limits

The [source-status note](research-upstream-status.md) records the fetched pages and their limitations.
The Ubuntu tracker and AWS extracts were truncated at 16,000 characters.
This check did not establish every flavour, USN, archive publication, or live PTSC configuration.
Recheck current vendor status before execution.

[S1]: https://ubuntu.com/security/CVE-2026-98432
[S2]: https://ubuntu.com/blog/fixes-available-in-proposed-pocket-for-cve-2026-98432
[S3]: https://aws.amazon.com/security/security-bulletins/2026-160-aws/
[S4]: https://git.kernel.org/pub/scm/linux/kernel/git/torvalds/linux.git/commit/?id=e3f33b0a1d89d738e2b913dab519226eaf76e15b
[S5]: https://docs.kernel.org/networking/mptcp-sysctl.html
