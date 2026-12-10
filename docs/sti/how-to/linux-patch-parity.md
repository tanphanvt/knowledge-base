---
sidebar_position: 11
sidebar_label: Compare Linux patch state
---

# Compare Linux patch state across Linux hosts

## When to use this

Use this procedure when an operator must compare package and kernel state on `stage-host` and `prod-host`. Run it before a production release, once each month, after an unexpected reboot, or when a kernel advisory requires a check.

## Before you start

This procedure only reads host state. It is safe to run on production. It does not install packages, change configuration, or reboot a host. Use an account that can read the package database and the listed system files. Do not use `sudo` for these checks.

Use the same approved package source configuration on both hosts. Run the same command on each host from a workstation with SSH access. Replace the project’s real hostnames and addresses with the public-safe aliases `stage-host` and `prod-host`. Save each result separately, then compare the files.

## Steps

1. On the workstation, collect the stage host state. This command writes only the local report file:

   ```bash
   ssh stage-host 'echo "host=$(hostname -s) kernel=$(uname -r)"; . /etc/os-release; echo "os=$PRETTY_NAME"; for f in /run/reboot-required /run/reboot-required.pkgs /etc/apt/apt.conf.d/20auto-upgrades; do printf "%s: " "$f"; if test -r "$f"; then tr "\\n" " " < "$f"; echo; else echo ABSENT; fi; done; echo "upgradable_count=$(apt list --upgradable | grep -c upgradable)"; dpkg-query -W -f="\${Package} \${Version}\\n" "linux-image*" "linux-base" "libc6" "openssl" "libssl3*" "openssh-server" "docker*" "containerd*" | awk "NF>1"' > parity-stage.txt
   ```

2. Repeat the same command with `prod-host` and save the output as `parity-prod.txt`.

3. Compare the saved reports:

   ```bash
   diff parity-stage.txt parity-prod.txt
   ```

4. Read every difference in context. Compare the running kernel with the installed `linux-image-*` versions. Check the pending-upgrade count, reboot indicators, operating-system release, automatic-update settings, and versions of the listed base and runtime packages. A clean diff means these captured fields match. It does not prove that every package or service on both hosts is identical.

5. Record the comparison date, the two host aliases, the exact command or report format, and the result. List each required mismatch, each accepted intentional difference, and any warning or collection error. Keep the reports with that record if policy permits. Repeat the same checks next time so the results remain comparable.

## Verify

The comparison is useful when both reports contain the expected fields and `diff` shows either no differences or only explained differences. Confirm that the command produced no collection errors. Treat missing data as unknown, not as a match. Do not infer parity from a zero exit status if the report is incomplete.

## Notes and gotchas

A pending-package count is a signal, not a package inventory. Different counts mean the hosts may have different updates available. The count can be incomplete when a package source cannot be read. Keep `apt` warnings and errors visible. Do not redirect `apt list` standard error to `/dev/null`; that can hide a real source or permission problem. A matching count also does not prove that the same packages are pending.

A package can be absent from one host. `dpkg-query` can then print `no packages found`. This means the comparison does not know that package’s version on that host. It does not mean the host is safe or that the package matches. Record the message and decide whether that package is required on both hosts. Do not treat missing data as a version difference or silently discard it.

Wildcard queries can also return names without versions for packages in the deinstalled state. For example, a leftover package name can match `docker*` even though its package is not installed. The `awk "NF>1"` filter removes those name-only rows from the installed-version list. Check warnings and errors separately, because this filter does not make failed queries reliable.

Parity means matching the fields required for the hosts’ shared purpose, not making every setting identical. The runbook calls for matching kernel and security-patch state, base libraries, runtime packages, and approved package sources. A host can intentionally use a different kernel or package set when its role requires it. Record the reason and owner for that exception. Do not “fix” an intentional difference merely to make `diff` empty. Review each exception at the next comparison.

## Source

Rewritten and translated from `sti` document `docs/operations/stage-prod-parity-runbook.md`. Host identifiers and sensitive operational state were replaced or omitted for this public page.
