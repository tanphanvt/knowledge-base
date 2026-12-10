# CVE-2026-98432 — verified source status

**Checked:** 2026-11-05 13:35:29 +07:00.
**Method:** fetched 5 public primary-source pages with `ketch scrape --no-cache`.
**Scope:** source verification only. No PTSC host, package repository, or network route was inspected.

This revision replaces conflicting package-status statements in the first research note.
Use the [corrected mitigation plan](VTI-2026-0709-mitigation-plan.md) for the operational sequence.

## 1. Findings supported by the fetched sources

| Finding | Verified result | Source |
| --- | --- | --- |
| Severity | Ubuntu assigns Critical priority and CVSS 3.1 score 9.8. The fetched extract does not show the full vector. | [Ubuntu CVE page][S1] |
| Root cause | A retransmitted SYN can race with the release of IPv4 options owned by a TCP child socket. A separate request-migration path has a related lifetime error. | [Upstream commit][S4] |
| Upstream correction | Commit `e3f33b0a1d89d738e2b913dab519226eaf76e15b` changes `net/ipv4/af_inet.c` and `net/ipv4/tcp_ipv4.c`. It replaces `kfree()` with `kfree_rcu()` for the affected option pointers. | [Upstream commit][S4] |
| Attacker requirements | Under specific conditions, an unauthenticated remote attacker can send crafted IPv4 TCP packets with IP options to an affected listener. | [AWS bulletin][S3] |
| Possible impact | AWS lists a kernel crash, kernel-memory disclosure, or memory corruption. It also describes demonstrated remote code execution with an MPTCP listener. | [AWS bulletin][S3] |
| MPTCP distinction | The vulnerability is not specific to MPTCP. The exploit described by Canonical uses MPTCP. Disabling MPTCP does not establish that the kernel is fixed. | [Canonical guidance][S2], [upstream commit][S4] |
| Request migration | The upstream commit names `net.ipv4.tcp_migrate_req=1` and `BPF_SK_REUSEPORT_SELECT_OR_MIGRATE` as migration paths. This is separate from the ordinary retransmitted-SYN path. | [Upstream commit][S4] |
| MPTCP setting | `net.mptcp.enabled` controls whether new MPTCP sockets can be created. It is per network namespace. The current upstream default is 1. | [Kernel MPTCP documentation][S5] |
| IPv6 scope | The commit excludes IPv6 from the first issue, but describes a separate CALIPSO migration issue for another patch. This review does not approve IPv6-only access as a workaround. | [Upstream commit][S4] |
| Filter limitation | Ubuntu describes an IPv4-options filter as risk reduction, not complete prevention. Separate container networking needs separate consideration. | [Ubuntu CVE page][S1] |
| Patch activation | Canonical instructs users to reboot after installing the kernel update. This review did not establish an applicable livepatch for PTSC. | [Canonical guidance][S2] |

Network reachability is not proof of successful exploitation.
The installed kernel, listener behaviour, packet path, and other attack conditions still matter. [S2], [S3]

## 2. Ubuntu package status at the check time

The CVE tracker and the Canonical blog describe different stages of the same release process.
A work-in-progress target version is not proof of a released security update.
A proposed package can be available for acceptance testing before it reaches the normal update channel. [S1], [S2]

| Ubuntu release and source package | Fetched status | Correct interpretation | Source |
| --- | --- | --- | --- |
| 22.04 Jammy, `linux` | Tracker: vulnerable, work in progress in `5.15.0-203.213`. Blog: fix available in `-proposed` at that version. | Proposed fix candidate. This review did not confirm a normal-channel production candidate for a PTSC host. | [S1], [S2] |
| 24.04 Noble, `linux` | Tracker: vulnerable, work in progress in `6.8.0-149.149`. Blog: fix available in `-proposed` at that version. | Proposed fix candidate. Do not describe this number as a confirmed vulnerable installed package. | [S1], [S2] |
| 22.04 Jammy, `linux-hwe-6.8` | Tracker: vulnerable, work in progress in `6.8.0-149.149~22.04.1`. | A separate HWE source package and target version. Archive availability and suitability need confirmation. | [S1] |

Canonical permits users with their own kernel acceptance tests to choose the proposed fixes. [S2]
Therefore, the earlier statement that no installable fix existed was too broad.
Normal-channel release, proposed availability, and approval for a specific host are different facts.

The default operational preference is a supported fix from the normal approved update channel.
An emergency proposed-kernel rollout needs separate approval, exact package selection, testing, and a recovery path.
Do not enable a whole proposed upgrade transaction without reviewing its package changes.

Release names alone are insufficient.
For example, the tracker marks Trusty's `linux` package as not affected, but marks `linux-lts-xenial` on Trusty as vulnerable. [S1]
Check the installed source package and kernel flavour, including GA, HWE, virtual, cloud, or OEM variants.

The fetched blog marks Ubuntu 26.10 `linux` as fixed in `7.3.0-10.10`.
The fetched tracker labels that target as work in progress. [S1], [S2]
This disagreement remains open. It must not be used to select a PTSC package.

## 3. PTSC host status

**UNKNOWN:** the running OS, kernel package, kernel flavour, fix activation, and exposure of each PTSC host.
The repository inventory records planned roles. It is not evidence of the live configuration.

Assess the actual TCP ingress proxy as well as production, UAT, data, and DevOps hosts.
Do not assume that the production application VM receives the original Internet TCP connection.
AWS distinguishes directly reachable listeners from services behind TCP-terminating proxies. [S3]
That distinction needs a real PTSC packet-path review.

## 4. Evidence limits and corrections

- The Ubuntu tracker extract stopped at 16,000 characters. It includes the rows quoted above, but not every package row or linked notice.
- The AWS extract also stopped at 16,000 characters. Its final interim-guidance section was not read in this verification.
- No exhaustive USN or package-archive search ran. Do not convert an unconfirmed release into a claim that no fixed package exists anywhere.
- Stable backport numbers from the VTI report were not fetched again. They are not approved Ubuntu installation targets.
- The full CVSS vector from the first research note was not reverified and is no longer asserted here.
- AWS reports no evidence of exploitation as of its bulletin update. This does not establish that PTSC has no compromise. [S3]
- These sources do not establish a validated PTSC detection rule. Quiet logs or filter counters cannot prove the absence of exploitation.
- The MPTCP documentation gives the current upstream default. It does not establish the build or default of a particular Ubuntu package. [S5]
- The MPTCP setting controls socket creation. Do not assume that changing it closes existing sockets or changes every container namespace. [S5]

## Sources

- [S1] Ubuntu CVE page. Published 2026-10-15; page reports an update on 2026-11-04.
- [S2] Canonical blog. Dated 2026-11-02.
- [S3] AWS bulletin. Reports an update on 2026-11-04.
- [S4] Linux upstream commit. Contains the commit message and the 2-file diff.
- [S5] Linux kernel MPTCP sysctl documentation.

[S1]: https://ubuntu.com/security/CVE-2026-98432
[S2]: https://ubuntu.com/blog/fixes-available-in-proposed-pocket-for-cve-2026-98432
[S3]: https://aws.amazon.com/security/security-bulletins/2026-160-aws/
[S4]: https://git.kernel.org/pub/scm/linux/kernel/git/torvalds/linux.git/commit/?id=e3f33b0a1d89d738e2b913dab519226eaf76e15b
[S5]: https://docs.kernel.org/networking/mptcp-sysctl.html
