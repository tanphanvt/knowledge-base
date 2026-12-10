# CVE-2026-98432 — mitigation evidence and limits

**Source check:** 2026-11-05 13:35:29 +07:00.
**Status:** source-supported planning notes, not approval to change a server.
No production command, package installation, firewall change, or reboot ran during this review.

See the [verified source status](research-upstream-status.md) for package details and source limits.
Use the [corrected mitigation plan](VTI-2026-0709-mitigation-plan.md) for change preparation.

## 1. Permanent correction

Install a vendor-supported kernel package that contains the fix, then boot that kernel.
Verify the running kernel and its exact vendor package after the reboot. [S2], [S3]
Restarting an application or a container does not replace the host kernel.
This review did not establish an applicable livepatch for PTSC.

Canonical identifies these generic-kernel fixes in `-proposed`: [S2]

| Release | Source package | Proposed version |
| --- | --- | --- |
| Ubuntu 22.04 Jammy | `linux` | `5.15.0-203.213` |
| Ubuntu 24.04 Noble | `linux` | `6.8.0-149.149` |

These are not universal minimum versions for every Ubuntu kernel flavour.
The tracker still labels the release process as work in progress. [S1]
Check the exact source package, archive channel, and current vendor status before selecting a package.

Canonical allows operators with their own kernel acceptance tests to choose proposed fixes. [S2]
This is not equivalent to a normal-channel release or automatic PTSC approval.
Do not describe the proposed packages as unavailable, or enable broad proposed upgrades without a reviewed change.

## 2. Temporary controls

Temporary controls can reduce exposure. They do not establish that the flaw is fixed.
Canonical states that the vulnerability is not specific to MPTCP and recommends security updates. [S2]

| Control | Supported scope | Limit or prerequisite |
| --- | --- | --- |
| Restrict reachable TCP services | Reduces the sources that can send packets to affected listeners. AWS describes conditional packet reachability. [S3] | Private access is not immunity. Preserve approved administration and service dependencies. |
| Use an approved TCP-terminating ingress proxy | A terminating proxy creates a separate connection to the backend. AWS distinguishes this from direct untrusted TCP exposure. [S3] | The proxy also needs assessment. DNS, NAT, and TLS certificates do not prove TCP termination or exclude bypass routes. |
| Set `net.mptcp.enabled=0` where supported | Prevents new MPTCP socket creation in that network namespace. The described exploit uses MPTCP. [S2], [S5] | This does not fix ordinary TCP. Do not assume that it closes existing sockets or covers other namespaces. |
| Set `net.ipv4.tcp_migrate_req=0` where supported | Removes one configured request-migration path described in the fix. [S4] | The ordinary TCP race remains. A relevant BPF migration program is a separate path. Confirm service dependencies first. |
| Review reuseport BPF attachments | The commit identifies `BPF_SK_REUSEPORT_SELECT_OR_MIGRATE` as another migration path. [S4] | This identifier is an attach type, not a map type. A failed `bpftool` query means unknown, not absent. |
| Drop incoming IPv4 TCP packets with IPv4 options | Ubuntu publishes an nftables example and describes it as risk reduction. [S1] | Ubuntu explicitly says it does not fully prevent exploitation. Firewall ownership, legitimate IP-option use, and container paths need review. |

The current upstream MPTCP default is enabled. [S5]
This does not establish Ubuntu build defaults or the value on any PTSC host.
The earlier assumption that Ubuntu generally keeps MPTCP off was unsupported.

`lsmod` does not exclude built-in kernel features.
`ss -lnt` alone does not establish the absence of MPTCP sockets.
Use version-appropriate MPTCP diagnostics, and treat unsupported commands or permission failures as unknown results.

## 3. IPv4-options filter: corrected example

Ubuntu's example assumes that IPv4 options are unnecessary.
For boot persistence, it assumes `/etc/nftables.conf` owns the firewall without UFW or firewalld. [S1]
Do not apply that persistence procedure to another firewall manager without its owner's review.

The canonical rule text lives in the [mitigation plan, section 5 B3](VTI-2026-0709-mitigation-plan.md).
This note does not repeat it, so the two documents cannot drift apart.

The `>` character is valid inside an nftables file.
It must not appear unquoted in a shell command that is intended to pass it to `nft`.
The earlier shell example treated it as output redirection and was unsafe.

After IT approves the file, a Linux operator can check the exact staged file:

```bash
sudo nft --check --file /etc/cve-2026-98432.nft
```

A failed check blocks application.
A successful check proves syntax acceptance, not correct placement, persistence, or complete protection.
Applying the file requires a separate approved change and a recovery path.
Do not retry an application blindly: loading an existing table can add duplicate rules.

### Coverage and validation

- This candidate uses the host `input` hook. Do not assume that it covers Docker-forwarded traffic or separate network namespaces. [S1]
- Map each listener, port publication, TCP terminator, firewall manager, and relevant namespace before selecting the hook.
- An outbound `ip route get` result does not prove which hook receives incoming traffic.
- A zero drop counter can mean that no matching packet arrived. It does not prove wrong placement or safety.
- A positive counter proves matching packets were dropped. It does not prove an exploit attempt or complete prevention.
- In an authorized test environment, verify ordinary traffic and benign IPv4-options traffic on the actual path.
- Do not use an exploit against production to validate the rule.
- This header-length filter does not target TCP options such as timestamps or window scaling. [S1]
- Remove only rules and persistence entries owned by the approved change when reverting it. Never flush the live ruleset as a shortcut.

## 4. Runtime settings and persistence

Run each approved command separately and record its exit status.
Stop on failure. Do not hide stderr or turn a failed check into a reassuring message.
A missing tool, absent sysctl key, or permission error needs an explicit unknown result.

If IT approves a sysctl change, set only the selected key in each relevant namespace.
Read the value back and check the affected services.
Do not use `sysctl --system` as a narrow application step: it reloads unrelated configuration too.

Have the configuration owner add the approved persistent setting through the existing management process.
Verify it after reboot and after container recreation where relevant.
A host-level persistence file does not establish the settings of every container namespace.

## 5. Controls that do not prove remediation

| Observation or control | Why it is insufficient |
| --- | --- |
| HTTPS, application authentication, JWT, or WAF rules | The described flaw is in kernel TCP processing, before normal application authorization. A separately patched TCP terminator changes exposure, but an HTTP policy alone is not a kernel fix. [S2], [S3] |
| `tcp_syncookies`, `tcp_abort_on_overflow`, or unrelated TCP tuning | The fetched sources do not establish these settings as a complete fix. Do not add them as a certified mitigation. |
| MPTCP disabled or no MPTCP listener found | The flaw is not specific to MPTCP. The result also needs correct namespace and diagnostic coverage. [S2], [S5] |
| A private IP address or closed public database port | Internal reachable listeners can still be in scope. Inventory the permitted sources and paths. [S3] |
| A clean application log, kernel log, or filter counter | None proves that exploitation did not occur. This review did not validate a PTSC detection rule. |
| A container or application restart | The host continues to run the same kernel. |
| A written risk exception | It records a governance decision. It does not remove the vulnerability. |

## Sources and review limits

The 5 sources below were fetched without the cache.
The Ubuntu tracker and AWS extracts stopped at 16,000 characters.
The AWS interim-guidance section was not read in this check.
No PTSC configuration, package archive, or network path was tested.
The filter and setting examples remain untested on the target hosts.

[S1]: https://ubuntu.com/security/CVE-2026-98432
[S2]: https://ubuntu.com/blog/fixes-available-in-proposed-pocket-for-cve-2026-98432
[S3]: https://aws.amazon.com/security/security-bulletins/2026-160-aws/
[S4]: https://git.kernel.org/pub/scm/linux/kernel/git/torvalds/linux.git/commit/?id=e3f33b0a1d89d738e2b913dab519226eaf76e15b
[S5]: https://docs.kernel.org/networking/mptcp-sysctl.html
