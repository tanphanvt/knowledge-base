# Runbook: Stage kernel maintenance (CVE-2026-98432)

> **Loại:** Operational Guide — Maintenance runbook
> **Ngày tạo:** 2026-11-13
> **Status:** **DONE on Stage.** Stage runs `6.8.0-149-generic` since `2026-11-17 03:39 +07:00`.
> `CVE-2026-98432` is closed on Stage. Production and the Data VM were not touched.
> **Reconciled:** `2026-11-16 23:09:19 +07:00`, from the workstation UTC clock.
> This revision supersedes the earlier unconditional startup and automatic-recovery claims.
> **Latest preparation update:** `2026-11-17 02:12:31 +07:00`; the operator ordered **backup before planning to reboot**. Archive B01 is ready for operator execution and still pending. The assistant now holds direct read-only non-sudo SSH to Stage. No backup, transfer, boot change, or reboot is confirmed.
> **Execution update:** `2026-11-17 03:50 +07:00`. The reboot ran at `03:38 +07:00`, outside the agreed `21:00` window, on the operator's order, **with the console closed**. A GRUB one-shot plus a saved safe default replaced the console. See the section below and `D35`-`D45` in the session log.
> **Phạm vi:** Chỉ máy Stage. Production và Data VM KHÔNG nằm trong thủ tục này.
> **Không chứa credential:** mật khẩu SSH không được ghi vào file này hay vào changelog.
>
> The [session log](./logs/2026-11-13-stage-kernel-session.md) contains operator input, output, and corrections.
> Its **Evidence supplement and corrections** section takes precedence over incorrect historical notes.
> A command in this plan is not proof that the operator ran it. Missing output remains unverified.

---

## Executed: unattended reboot with automatic fallback (2026-11-17)

Use this procedure when nobody can sit at the console. It replaces the console step in step 2 below.

**Why a plain reboot is unsafe unattended.** With `GRUB_DEFAULT=0`, `grub.cfg` hard-codes
`set default="0"`. If the new kernel hangs, every later boot tries it again, and only a keyboard can
break the loop.

**How the fallback works.** GRUB clears `next_entry` during the boot, before the kernel runs
(`grub.cfg` lines 23-26 on this host). So a one-shot entry, plus a saved default that points at the
known-good kernel, rolls back by itself. `grub-set-default` and `grub-reboot` both need
`GRUB_DEFAULT=saved`; the tools on the host say so, and the manual page agrees
(https://linuxcommandlibrary.com/man/grub-reboot).

Run these in one sitting, in this order. Between step 1 and step 3 the machine prefers the old
kernel, so do not leave a gap:

```bash
sudo cp -a /etc/default/grub "/etc/default/grub.bak2-$(date -u +%Y%m%dT%H%M%SZ)"
sudo sed -i 's/^GRUB_DEFAULT=.*/GRUB_DEFAULT=saved/' /etc/default/grub
sudo update-grub
# Persistent default = the kernel you know works. Quote the title, and use > for the submenu.
sudo grub-set-default 'Advanced options for Ubuntu>Ubuntu, with Linux 6.8.0-147-generic'
# One boot only = the new kernel. Entry 0 was the new kernel on 2026-11-17.
sudo grub-reboot 0
# Prove it before you reboot:
sudo grub-editenv /boot/grub/grubenv list          # saved_entry = old kernel, next_entry = 0
sudo grub-script-check /boot/grub/grub.cfg         # exit 0
sudo shutdown -r +2 "reason"                        # abort with: sudo shutdown -c
```

After the reboot, check `uname -r`, then read `grubenv` again: `next_entry` must be empty, which
proves GRUB consumed it.

**Then decide the permanent default.** Leaving `saved_entry` on the old kernel means an unattended
reboot returns to the vulnerable kernel. To keep the new kernel as the default:
`sudo grub-set-default 0`. The old kernel stays installed and stays in the menu.

**What this does not cover.** A hang before GRUB still needs console or hypervisor action. A kernel
panic does not reboot by itself while `kernel.panic=0`; the operator declined `kernel.panic = 60` on
2026-11-17. A power cycle from the hypervisor UI is enough to reach the safe default.

---

## Stage kernel-maintenance plan

I have filled in the server address and account. **Enter the supplied password at the SSH or `sudo` prompt.** Keep it out of commands, scripts, Git, and the handover document.

| Item | Value |
|---|---|
| Target | **Stage only** |
| Server IP | `192.168.23.222` |
| SSH account | `sti-admin-01` |
| Last reported kernel | `6.8.0-147-generic`; package `6.8.0-149.149` is already installed |
| Recovery access | The operator selected Arrange standby. No named VMware console operator or availability is confirmed yet. |
| Backup state | The operator selected approved encrypted off-host storage. Exact destination and storage verification remain pending. Fresh DB and object copies remain unverified. |
| Intended release | Operator confirms 5158c7e222258c23edbeba5bcd3b7ae90e261351. Image-source correspondence and loaded Kong configuration remain unverified. |
| Window | The operator selected After recovery ready. No new calendar date is selected. The earlier undated 22:00–23:00 proposal is not authorization. |

**Do not update or reboot Production or the shared Data VM during this procedure.**

---

## Current evidence and next checkpoint

Step 1.21 refreshes these container results at VM prompt times `16:31:33` to `16:36:09`.
The prompts contain no full VM date. Do not infer their date from this runbook or the log filename.
Docker creation and start values explicitly report 2026-11-14 around 12:00 UTC. They do not establish a VM reboot time.

| Container | Observed state | Startup policy | Host mount sources |
| --- | --- | --- | --- |
| `ptsc_uat_backend` | running, healthy | unless-stopped | CA bundle under secrets/ca |
| `ptsc_uat_frontend` | running, healthy | unless-stopped | No mounts reported |
| `ptsc_uat_kong` | running, healthy | unless-stopped | Kong configuration through current, TLS certificate, TLS key |

The complete source paths are:

```text
/opt/evolution-ptsc/secrets/ca/ca-bundle.crt
/opt/evolution-ptsc/current/infra/kong/kong.yml
/opt/evolution-ptsc/secrets/runtime/kong/tls.crt
/opt/evolution-ptsc/secrets/runtime/kong/tls.key
```

Earlier host output shows Docker and containerd enabled and active. These existing containers should start automatically.
This is startup configuration evidence, not proof of successful boot or complete application readiness.
The running-service table contains 28 services: 21 enabled, 6 static, and 1 disabled (`upower.service`).
A static or disabled state alone does not establish the activation path or need for manual startup.
No verified STI dependency on upower has been identified.

**Step 1.19 completed:** The operator supplied the Docker dependency query result at prompt times `16:05:28` to `16:23:19`.
Recorded at workstation time `2026-11-16 23:24:40 +07:00`; the VM paste does not supply a calendar date.
Docker, containerd, and docker.socket are loaded, enabled, and active. No loaded drop-in paths are reported.
Docker wants containerd and network-online.target, and orders itself after both. This does not prove application connectivity.
RequiresMountsFor is empty for Docker and containerd. The socket reports `/run/docker.sock` and a root-mount dependency.
These properties do not establish Docker's storage location or boot-time availability of every source path.

**Step 1.20 completed:** All 4 source paths resolve to regular files in the supplied root metadata query.
The CA bundle and Kong configuration report mode 0644, owner root:root.
The TLS certificate reports mode 0644, owner root:1001. The TLS key reports mode 0640, owner root:1001.
Their kong directory reports mode 0750, owner root:1001. No permission change is indicated by these metadata alone.

**New baseline difference:** current now points to `/opt/evolution-ptsc/releases/5158c7e222258c23edbeba5bcd3b7ae90e261351`.
Earlier output showed release 9bb8499811fc2ff6d7ec3b1ff421639bad58dcfc. The cause, actor, and change time are unverified.
This path query does not establish which release the running containers use.
Reconcile the intended release and Kong configuration mount before boot preparation. Do not repoint current or deploy an application.

**Step 1.21 completed:** All 3 containers report running, healthy, and restart=unless-stopped. Mount paths match the earlier inventory.
Backend and frontend image references differ from Step 1.10. Kong retains its earlier image reference.
Use these refreshed references for the eventual pre-reboot and post-reboot comparison:

```text
backend: sha256:28a416af5c4c7c484377686c5847beb73cc29a7ccbca96d18a35378bd36fa5b3
frontend: sha256:0ab3130f3f3ad99872083768a2f1eca5ce000fd6943fd092fc43898d802f479f
kong: sha256:9cb202032ceec57f7f170e9bcc4e60f9231ea815492451ea60008e684c3d01b1
```

The session log preserves complete image references, image IDs, creation times, start times, and mount destinations.
These metadata do not establish the deployment actor, a source commit, or the exact configuration Kong loaded.
The operator now confirms release 5158c7e2 is intended. Coordinate any further deployments and retain the refreshed baseline.
This confirmation does not prove image-source correspondence or the exact Kong configuration loaded. Do not deploy during these checks.

**Step 1.22 completed:** Docker reports DockerRootDir=/var/lib/docker and StorageDriver=overlayfs.
Keep the reported driver name exact. This does not establish the complete image or containerd storage layout.
Step 1.22 alone does not prove the backing device, filesystem integrity, capacity, or availability at boot.

**Step 1.23 completed:** The current mount table places /var/lib/docker on target /, source /dev/mapper/ubuntu--vg-ubuntu--lv, type ext4.
No dedicated Docker mount is shown or required by this result. Do not create one or change Docker storage settings.
This current mapping does not prove filesystem integrity, boot configuration, or additional containerd storage locations.

**Step 1.24 completed:** The host inventory shows 28 current mount rows, including root and /boot on ext4.
No separate mount under /opt/evolution-ptsc or at /var/lib/containerd is shown in this host namespace.
With the Step 1.20 path traversal, the inspected application sources reside on root in this namespace.
Three Docker rootfs overlay mounts and 3 Docker network-namespace mounts are present.
These mount names do not identify every image-store directory or assign each rootfs mount to a specific container.
Host output does not include every container-namespace mount. Do not treat missing host bind rows as missing container mounts.
No current network filesystem is shown. This does not establish where network-connected database or object-storage services run.

**Step 1.25 completed:** The selected fstab inventory reports root ext4, /boot ext4, and /swap.img as swap.
Root uses an LVM by-id device path. /boot uses a by-uuid path. Step 1.26 compares their canonical targets with current sources.
This query does not prove swap is active, validate boot options, or list independent systemd mount units.
No extra filesystem entry appears in this selected inventory. Other activation mechanisms still need separate checks.

**Step 1.26 completed:** Both root aliases resolve to /dev/dm-0. Both boot aliases resolve to /dev/sda2. No resolution error is shown.
This establishes current source-path agreement, not future device discovery, filesystem health, or successful boot.

**Step 1.27 completed:** Root and boot mount units are loaded, active, and mounted. Both have generated fragments and SourcePath=/etc/fstab.
local-fs.target requires root and boot mounts. boot.mount requires its device and the listed filesystem-check service.
No loaded drop-in path is reported for any of the 3 queried units. This does not prove filesystem health or complete absence of customization.
The currently loaded dependency graph includes runtime Docker mounts. Do not create those mounts manually from their unit names.
This query is not a complete inventory of independent mount or automount unit files.

**Step 1.28 completed with a warning:** The verifier reports 0 parse errors, 0 errors, and 1 warning.
The warning says the configured swap source /swap.img is a directory or regular file. Do not call the result clean.
The output does not distinguish the path type or prove whether swap is valid or active. No exit status was supplied.
File-backed swap is supported, but that fact alone does not classify this warning or establish future activation.
Do not edit fstab, recreate the swap file, or make any swap-state change from this warning alone.

**R01 completed:** The session log now contains the full operator input and output for Steps 1.29–1.34.
The dated VM observation is `2026-11-16 17:58:42 UTC`, or `2026-11-17 00:58:42 +07:00`.
It does not supply dates for older time-only prompts.

| Step | Observed result |
| --- | --- |
| 1.29 | /swap.img active as file-backed swap; display command exit 0; 44.5 MiB used |
| 1.30 | Regular file, 0600 root:root, logical size 4 GiB; allocation metadata recorded |
| 1.31 | util-linux and mount both 2.39.3-9ubuntu6.6 |
| 1.32 | Docker driver-type is io.containerd.snapshotter.v1 |
| 1.33 | Root 156G available, 16% used; boot 1.6G available, 11% used |
| 1.34 | sti-stage, 6.8.0-147-generic, 2026-11-16 17:58:42 UTC |

The operator requested batching to reduce round trips. Only independent read-only queries can be batched under this change.
Writes still require separate review before Enter. The assistant and subagents must not execute VM commands.
The batch uses a subshell with set +e so independent queries continue after an error without changing the parent shell setting.
The swap command uses --show only. Do not add activation options or run repair, install, restart, mount, or reboot commands.
Sudo can create authentication or audit records. No query changes swap, containers, packages, boot configuration, or mounts.

The swap reviewer found that upstream v2.39.3 can warn about a supported regular swap file.
R01 now establishes that /swap.img is regular and active. No swap repair is indicated. Keep the original warning as historical evidence.
This does not prove future swap activation, complete file integrity, or the installed Ubuntu verifier patch behavior.
Kernel 147 remains active. Adequate reported capacity does not activate the fixed kernel or establish filesystem health.
Docker uses the containerd snapshotter. Confirm any additional configured data path before checking its backing filesystem; do not assume a default path.

**Next checkpoint: recovery coordination.** Do not issue more generic diagnostic batches merely to postpone these decisions.
The operator selected console standby and approved encrypted off-host storage, and confirmed release 5158c7e2. (Superseded in part: the operator later chose a Windows receiver with an interactive GPG passphrase.)
A named console operator, availability, exact storage path, storage controls, and verified copies remain pending.
Set a new dated window only after recovery readiness, as selected by the operator. This is not reboot authorization.
The safety reviewer recommends no repeat of completed mount checks. Broader cron, upower, and service inventories are optional unless materially required.
Live external dependencies and relevant additional storage still need evidence before boot preparation. Repository topology alone does not establish them.
Review secure backup commands separately. No archive, dump, off-host copy, boot edit, or reboot is confirmed.
Do not reboot merely because R01 succeeded.

## Phase 1 — Connect and collect inventory

### 1. Connect from your workstation

```bash
ssh sti-admin-01@192.168.23.222
```

Enter the supplied password when prompted. SSH normally shows no characters while you type.

If SSH displays a new or changed host fingerprint, verify it through a trusted source before proceeding. Do not disable host-key verification.

### 2. Run these read-only checks on Stage

#### Host, storage, and startup services

```bash
hostnamectl
uname -r

df -hT
df -i
lsblk -f
findmnt -rn -o TARGET,SOURCE,FSTYPE

systemctl --failed --no-pager
systemctl is-enabled docker containerd ssh cron nginx
systemctl is-active docker containerd ssh cron nginx

systemctl list-units --type=service --state=running --no-pager
systemctl list-unit-files --type=service --state=enabled --no-pager
systemctl list-timers --all --no-pager
```

A missing-service error is useful information. Do not install or enable that service yet.

#### Containers and listening ports

```bash
sudo ss -lntp

sudo docker ps -a --format \
  'table {{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}'

sudo docker compose ls -a

sudo docker ps -aq | xargs -r sudo docker inspect --format \
  '{{.Name}} state={{.State.Status}} restart={{.HostConfig.RestartPolicy.Name}} image={{.Config.Image}} image_id={{.Image}} compose={{index .Config.Labels "com.docker.compose.project.config_files"}}{{range .Mounts}} mount={{.Source}}:{{.Destination}}{{end}}'
```

These selected inspection fields do not print container environment variables.

#### Deployment layout on the app VM

Stage deploys by **release directory + `current` symlink**, not by one fixed Compose folder. The agent
that does this is now in the repo: `infra/vm-agents/stage/sti-stage-deploy`, installed on the VM as
`/usr/local/sbin/sti-stage-deploy`. Read the layout before you restart anything:

```bash
hostnamectl
sudo ls -l /opt/evolution-ptsc
readlink -f /opt/evolution-ptsc/current
sudo ls -l /opt/evolution-ptsc/runtime/uat
sudo grep -E '^[A-Z_]+=' /opt/evolution-ptsc/runtime/uat/runtime.env | cut -d= -f1
sudo docker images --digests | grep -i 'ptsc' | head
```

For stopped existing containers, use the conditional `docker start` sequence in Phase 4.
Do not recreate containers as a routine recovery step.
If a reviewed investigation needs Compose, use project `uat`, the runtime env file, and both deployed files.
A Compose invocation from an unrelated folder can select a different project.
The following command queries status only; it does not start or recreate containers.

```bash
RELEASE=$(readlink -f /opt/evolution-ptsc/current)
RUNTIME=/opt/evolution-ptsc/runtime/uat

sudo docker compose -p uat \
  --env-file "$RUNTIME/runtime.env" \
  -f "$RELEASE/infra/docker/uat/docker-compose.yml" \
  -f "$RUNTIME/docker-compose.override.yml" \
  ps
```

Record two facts in the log: the expected Stage hostname is `sti-stage` (the agent refuses to run on
any other host), and images come from the internal registry `sti-registry.ptsc.com.vn:5050`. After a
reboot the containers use the images **already on disk**; that is why Phase 3 forbids image removal.

#### Kernel packages

```bash
dpkg-query -W \
  -f='${binary:Package}\t${Version}\t${Status}\n' \
  'linux-generic*' 'linux-virtual*' \
  'linux-image-generic*' 'linux-image-virtual*'

apt-cache policy linux-generic linux-virtual \
  linux-image-generic linux-image-virtual

apt-mark showhold
dpkg --audit
```

**Stop here and share the output.** Do not share passwords, `.env` files, private keys, health tokens, or full `docker inspect` output.

---

## Phase 2 — Establish recovery before changing anything

Before installation or reboot, confirm:

- [ ] You—or an available infrastructure operator—can open the **VM console** if SSH fails.
- [ ] The previous working kernel remains installed.
- [ ] Required filesystems mount correctly at boot.
- [ ] Docker starts automatically after its required storage is available.
- [ ] Current containers, images, health states, and intentionally stopped services are recorded.
- [ ] Database and attachment backup locations and recent successful results are known.
- [ ] No deployment, import, upload, or important operation is in progress.
- [ ] Users know the maintenance window and expected interruption.

A Stage VM snapshot does **not** protect database or attachment data stored on another VM.
Repository backup scripts do not prove that a scheduled backup ran or that an off-host copy exists.
A dump archive list checks readability, not successful restoration.

The operator chose a proposed one-time kernel test, a secrets copy, and a fresh Stage DB dump.
Those choices record intent. No supplied output confirms completion or authorizes an unchecked write.

**With SSH-only recovery and these open checks, do not proceed to reboot yet.**
A one-time boot reduces some risk. It does not replace console recovery or guarantee SSH will return.

---

### Focused recovery preparation — R02 recorded

The operator instructed recovery preparation. The session log contains the full proposed R02 block and both independent reviews.
This instruction does not authorize the assistant to execute VM commands or authorize an unchecked maintenance write.

R02 checks the Stage hostname before the remaining queries. It collects bounded secret/runtime metadata, selected host configuration metadata,
local Docker environment-file path labels, available executable paths, and PostgreSQL client versions.
It uses numeric ownership fields and an explicit local Docker socket. It does not display secret-file contents or container environments.
Missing paths, empty labels, and absent tools are evidence, not instructions to repair or install anything.
R02 output is recorded at VM UTC 2026-11-16 18:28:35, or 2026-11-17 01:28:35 Vietnam time.
All 3 local containers label the Compose project environment file as runtime/uat/runtime.env, mode 0640, UID 0, GID 988.
This input label does not identify every service environment file or prove that file contents match loaded values.
All 6 selected host configuration paths exist as regular files. GPG, tar, checksum, SSH, SCP, and rsync executable paths are found.
PostgreSQL clients, mc, mcli, rclone, and age are not found in the operator PATH. This does not prove they are uninstalled everywhere.
Do not repeat this metadata inventory. It is not a complete manifest, backup, or recovery test.
The discovered administrator/import credential files need a recovery-purpose decision. The historical CA backup subtree remains uninspected.
Do not blindly archive that subtree or display any credential contents.
Stage deliberately uses the uat project/environment label; the name alone is not an identity fault.
The actual Stage database and object targets still need secret-safe verification.

**Single-operator ownership:** The user operates Stage and receives recovery secrets. Do not assume separate storage, backup, or security staff.
The user owns destination approval and key custody, and selected their Windows PC plus interactive GPG passphrase encryption.
Keep the passphrase in the terminal and a separate approved password-manager recovery copy, never in command arguments, chat, or Git.
Confirm the actual Windows capability, destination path, access controls, and encryption protection before archive creation.
This role clarification does not grant VMware-console access or authorize archive creation. No new console access is confirmed.

| Recovery item | Preparation and acceptance requirement |
| --- | --- |
| Configuration and secrets | Approve the real deployed release, symlink metadata, both Compose files, Kong configuration, all referenced environment files and runtime secrets, plus relevant host/boot configuration. Record paths and metadata, not values. |
| Restricted encrypted archive | Review exact commands first. Use umask 077, a 0700 directory, and 0600 output before writing. Use the selected interactive GPG passphrase method with integrity protection. Keep the passphrase out of arguments and logs. Do not reuse the withdrawn plaintext archive command. |
| Stage database | Verify the live Stage-only target and a suitable existing client. Create and copy a fresh consistent dump only after command review. Archive listing alone does not prove a successful restore. |
| Stage objects | Verify the exact Stage-only bucket/prefix, required versions, and consistency requirements. Do not copy Production or a shared bucket indiscriminately. |
| Off-host destination | Windows PC selected. Verify its tools, exact approved folder, capacity, access restrictions, drive protection, transfer method, and passphrase recovery custody. No actual storage protection is proved by selecting Windows. |
| Recovery verification | Compare off-host integrity evidence and test controlled decryption/restoration in an approved isolated target. Do not restore to live Stage, Production, or the shared Data VM. |
| Console intervention | Verify actual console access or arrange named console standby if personal access remains unavailable. No separate DevSecOps team is required, but console recovery remains unverified. |

This is not a complete VM/OS backup. Preserve kernel 147, its modules, initramfs, boot files, and existing application images on Stage.
Do not stop healthy services, copy live Docker storage as a proven recovery image, install backup tools, pull images, or execute Data VM scripts.
Keep the actual additional containerd data path and live external endpoints unverified until controlled checks establish them.
Sudo can generate audit records and directory reads can update access times. Do not describe metadata inspection as zero writes or strictly zero network.

### Working mode and evidence rule after the operator override

The operator overrode the earlier rule that only the operator may touch the VM. Current split, chosen by the same operator:

| Actor | May do | Must not do |
| --- | --- | --- |
| Assistant | Open Stage SSH sessions and run non-sudo, read-only checks. Run workstation checks here | Run any sudo or privileged command, create any file on Stage, install anything, or reboot |
| Operator | Every sudo command, the encrypted archive, the passphrase, the off-host copy, and every boot or reboot write | Put the passphrase in a command, file, chat, or log |

The SSH password reaches the client through a local askpass file on Windows only. Never record it in a repository file. It appeared in the conversation, so rotate it later.
The operator also required: record every VM interaction verbatim, exact command plus exact output, like a manual paste. The assistant numbers these D01, D02, and so on.
The operator required: no temporary file inside the VM. Any helper file stays on Windows. The single ciphertext backup file is the deliverable, not a temp file.

### R03 status after D04

D04 completed the R03 **non-sudo** Stage checks: GnuPG 2.4.4 with libgcrypt 1.10.3, pinentry and gpg-agent present, home and deployment permissions,
and the `current` symlink target. The Docker image query needs sudo, so the operator keeps it. The Windows receiver block never ran; its run was aborted,
so PowerShell version, tool paths, drive capacity, and BitLocker status on the receiving PC remain unverified.
The earlier wording that no R03 query had run is superseded by D04.

### B01 next checkpoint — the encrypted configuration and secret archive

The session log section **Recovery archive B01** holds the exact procedure, the manifest with reasons, the exclusions, the verification, and the retrieval steps.
The operator runs it. It streams `sudo tar` into `gpg --symmetric` so no plaintext archive exists, and writes one mode-0600 file in a mode-0700 directory.
`pipeline_status` must print two zeroes. The operator then verifies, copies the ciphertext to Windows, compares SHA-256 hashes, and tests decryption there.
Only after those four results does a database dump step (B02) make sense. Until B01 and the data copies exist, no reboot plan should be issued.

### R03 checkpoint text, kept for history

Original R03 checkpoint wording:

The session log contains both reviewed R03 blocks. Run the Windows block in a separate elevated PowerShell tab, not inside Stage SSH.
Keep the Stage session open. Run the Stage block there. Both blocks remain pending.
The Windows block queries PowerShell version, executable paths, selected local capacity, and selected BitLocker status fields only.
It excludes recovery-password and key-protector properties. Missing or failed BitLocker queries mean unverified protection, not disabled encryption.
Check both VolumeStatus and ProtectionStatus when using BitLocker as protection evidence. The block does not enable BitLocker or create a folder.
BitLocker is additional protection, not a new mandatory deployment. Approved ciphertext-only storage can rely on verified GPG file encryption, folder controls, and separate passphrase custody.
Do not enable BitLocker for this kernel procedure. Review protection for any later plaintext decryption target separately.
The Stage block reads GPG version, pinentry paths, and local images matching postgres:* through an explicit Unix socket.
It does not pull images, start containers, connect to a database, create an archive, or transfer data.
The image filter is intentionally limited. Cached image metadata alone does not approve a temporary backup client.
No separate team is required. The user runs both blocks and supplies only non-secret results.

## Phase 3 — Prepare the installed kernel test

**No kernel installation is currently required.** Earlier package output shows `6.8.0-149.149` installed.
Earlier GRUB output shows entry 0 loading kernel 149 and submenu entries for fallback kernel 147.
Refresh the relevant state before making a boot decision.
Do not run APT installation commands merely because the original draft included them.

The remaining sequence is proposed, not executed:

1. R02 is recorded and the user selected Windows plus an interactive GPG passphrase. Obtain R03 capability results, destination controls, and Stage-only data targets. Do not repeat the broad inventory.
2. Review the complete configuration and secrets recovery set. Create access-restricted copies and copy them off-host.
3. Verify matching hashes. Do not print secrets or put them in Git, command arguments, or the session log.
4. Create a fresh Stage-only DB dump using a reviewed client and connection. Copy it off-host and check archive readability.
5. Record object-backup evidence or explicitly retain the unresolved risk. Do not change Production or Data VM services.
6. Back up boot configuration. Review a temporary permanent default to kernel 147 and a one-time selection of 149.
7. Use verified kernel entry identifiers. Do not copy the old numeric `1>2` selection without rechecking the generated menu.
8. Review `panic=30` on the test kernel command line. Inspect regenerated configuration before selecting the one-time entry.
9. Preserve the working fallback image, required modules, initramfs, and boot configuration. Review package retention.
10. Confirm the dated Vietnam-time window, colleague awareness, recovery contact, and absence of active package or deployment work.
11. Review the final output before reboot. Every VM write requires the operator's command review before Enter.

### Limits of the proposed automatic fallback

- `grub-reboot` selects an entry for the next boot only. It is not required for a normal reboot into the installed default.
- GRUB consumes the one-time selection before Linux reports successful startup. It does not test application health.
- `grub-editenv list` can prove that Linux stored `next_entry`. It cannot prove that boot-time GRUB can clear it.
- If GRUB cannot clear the environment value, the test entry can repeat. Do not describe this as a safe return to 147.
- `/boot` is a plain ext4 partition on `/dev/sda2`. This avoids the stated LVM limitation, not every write failure.
- A userspace `kernel.panic=30` drop-in alone does not protect a panic before userspace applies it.
- `panic=30` requests a reboot after a kernel panic. A silent hang, emergency shell, or network failure might not trigger it.
- Console access remains the reliable intervention path. The operator has no such access.

Do not execute the earlier tar, shred, sysctl-only, or boot-edit snippets unchanged.
The old archive command applied permissions after creation and did not establish a complete secrets recovery set.
Deleting or shredding a file cannot guarantee physical erasure on virtual disks or snapshots.
A package hold on the image alone does not prove the complete fallback remains usable.

**Do not combine this maintenance with application deployment, Docker upgrades, migrations, seeds, or database upgrades.**

---

## Phase 4 — Reboot and recover services

Once the recovery gates pass:

1. Reboot Stage normally.
2. Reconnect using:

   ```bash
   ssh sti-admin-01@192.168.23.222
   ```

3. Verify the running kernel.
4. Compare services and containers against the pre-maintenance inventory.
5. Investigate any failed service before restarting it.

Step 1.21 reports **backend, frontend, and Kong**, all healthy with `restart=unless-stopped`.
Use the refreshed image baseline, not the older Step 1.10 image references.
Docker should start these existing containers when its daemon starts, unless someone intentionally stopped them.
Do not manually stop every container before reboot. Do not automatically start every stopped container afterward.

### Conditional manual recovery — record each result before continuing

These commands are reference actions, not an instruction to execute the whole list.
No supplied output confirms that the operator has run any of these recovery commands.

1. Query host and container state:

   ```bash
   systemctl is-active docker containerd; docker ps -a --format 'table {{.Names}}\t{{.Status}}'
   ```

2. If Docker or containerd is inactive, inspect its failure before a reviewed start:

   ```bash
   sudo systemctl start containerd.service docker.service
   ```

   This starts host services. Docker can also start other containers through their policies.
   Do not restart an already active Docker daemon as a shortcut.

3. Start the backend only if its existing container is stopped:

   ```bash
   docker start ptsc_uat_backend
   ```

4. Start the frontend only if its existing container is stopped:

   ```bash
   docker start ptsc_uat_frontend
   ```

5. Query health and wait for both containers to report healthy:

   ```bash
   docker inspect --format '{{.Name}} state={{.State.Status}} health={{if .State.Health}}{{.State.Health.Status}}{{else}}not-configured{{end}}' ptsc_uat_backend ptsc_uat_frontend
   ```

6. Start Kong only if its existing container is stopped and its dependencies are healthy:

   ```bash
   docker start ptsc_uat_kong
   ```

7. Query the result and compare it with the baseline:

   ```bash
   docker ps -a --format 'table {{.Names}}\t{{.Status}}'; systemctl --failed --no-pager; uname -r
   ```

Stop if a container is missing, repeatedly exits, or stays unhealthy. Investigate storage and external dependencies first.
Do not recreate containers or run unreviewed Compose commands.
Do not start PostgreSQL, MinIO, or security agents as part of this list.

**Do not enable host Nginx blindly:** live evidence shows Docker publishing ports 80/443 for Kong.

---

## Phase 5 — Verify service readiness

Before declaring maintenance complete:

- [ ] The fixed kernel is running.
- [ ] Expected mounts and network connections are available.
- [ ] No new failed systemd units appear.
- [ ] Expected containers are healthy and use the same application images.
- [ ] Stage HTTPS works with valid TLS.
- [ ] The **local backend** `/health` confirms database connectivity.
- [ ] Deep-health results show acceptable DB, pool, disk, and job status.
- [ ] Login and session refresh after a browser reload work.
- [ ] Existing records and attachments load.
- [ ] An approved disposable upload/write test succeeds.
- [ ] Background jobs and monitoring recover.

**Important:** In the checked-in Stage routing, public `/health` is a static frontend check. It does not prove database or MinIO health.

### Avoid during this maintenance

Do not run `docker compose down`, `down -v`, unreviewed `compose up`, prune commands, kernel `autoremove`, database restores, migrations, or seeds.

**Status:** The operator has run inventory commands. No supplied output confirms maintenance writes or a reboot.
The next action is B01: the operator creates the encrypted configuration and secret archive, verifies it, and copies it off Stage.
After that comes the Stage-only database copy, then object-store evidence or a recorded gap, then the reboot plan with a dated window.
No backup-creation, package installation, image pull, temporary client, or transfer command is approved by R02.
Release intent is confirmed. A dated window follows verified recovery readiness, not the earlier undated proposal.
Collect only remaining material storage and external-dependency evidence before reviewing boot preparation.
After a successful 149 boot, review making 149 the permanent default and inspect the generated configuration.
If kernel 147 returns, record that the patch is not active. Do not attempt another reboot without review.
A healthy-container result does not replace HTTPS, login, record, and attachment tests.

---

> **Status note, `2026-11-17 02:56 +07:00`.** Phases 1 to 3 below describe the plan written before the work ran.
> Where they disagree with `docs/operations/logs/2026-11-13-stage-kernel-session.md`, the log's checkpoint table
> "Current gates before VM writes and reboot" wins. B01 and the boot-file archive are done, the GRUB menu is enabled,
> and the assistant no longer performs VM writes. Read the runbook below before any reboot.

## Runbook — reboot `sti-stage` into kernel `6.8.0-149-generic`

Added `2026-11-17 02:52:00 +07:00`. Every command below runs on **Stage only** (`sti-stage`, `192.168.23.222`).

### Hard rules

1. **Never touch `192.168.23.224`.** That VM answers for `sti-db.ptsc.com.vn`, `sti-files.ptsc.com.vn`, and `sti-data-01.ptsc.com.vn`. It is sensitive and high-risk. No SSH, no port probe, no scan, no client container pointed at it, and no credential of yours used against it. Database and file-backup work on it belongs to its owner. See correction C36 in the session log.
2. No deploy, no migration, no seed, no image pull, no container recreation, and no Compose up during the window.
3. Record every command, its output, and the VM clock, in UTC and `+07:00`, in `docs/operations/logs/2026-11-13-stage-kernel-session.md`.
4. Stop and report instead of improvising, whenever a check fails in a way this runbook does not cover.

### Preconditions — all must hold in the minutes before the reboot

| # | Check | Command or evidence | Pass |
| --- | --- | --- | --- |
| 1 | Console works | Operator opens the VMware console for `sti-stage` and sees the screen | **Blocking. Operator only** |
| 2 | Backups off Stage | Three files with SHA-256 `d7085e80…c84959`, `bbce7710…2f307` (only if the dump is kept), `5b02fe86…8592` | Match D24 and D30 |
| 3 | Window agreed | A dated `+07:00` window, users told | Operator sets it |
| 4 | Service baseline | `docker ps` shows 3 containers healthy, `RestartCount` 0 | Matches D31 |
| 5 | Boot target | `uname -r` = `6.8.0-147-generic`; entry 0 boots `vmlinuz-6.8.0-149-generic` | Matches D29 |
| 6 | Menu reachable | `GRUB_TIMEOUT_STYLE=menu`, `GRUB_TIMEOUT=10` in `/etc/default/grub` | Matches D27 |
| 7 | Space | `df -h / /boot` | `/boot` ≥ 1 GB free, `/` ≥ 20 GB free |
| 8 | No package work running | `systemctl is-active unattended-upgrades apt-daily.timer` | `inactive` for the unit, or wait |
| 9 | Snapshot, optional | A vCenter snapshot of `sti-stage` | Nice to have, not required |

### Reboot

```bash
date -u                                  # record the start
sudo shutdown -r +2 "PTSC STI Stage: kernel 6.8.0-149 for CVE-2026-98432"
```

Abort any time before it happens:

```bash
sudo shutdown -c
```

Watch the console. GRUB shows a menu for 10 seconds, entry 0 = `Ubuntu`, which boots `6.8.0-149-generic`. Do nothing to accept that. Select `Ubuntu, with Linux 6.8.0-147-generic` only when `149` is already known bad.

### Monitor after the reboot — Stage only

```bash
uname -r                                     # expect 6.8.0-149-generic
uptime
systemctl is-system-running                  # running, or degraded with a reason
journalctl -b -p err --no-pager | tail -30
swapon --show                                # must list /swap.img
df -h / /boot
systemctl is-enabled docker containerd       # both enabled
docker ps --format "{{.Names}} {{.Status}}"  # 3 containers Up, healthy
docker inspect -f '{{.Name}} {{.RestartCount}}' ptsc_uat_backend ptsc_uat_frontend ptsc_uat_kong
```

App checks, compared with the D31 baseline:

```bash
curl -sS -o /dev/null -w 'backend=%{http_code}\n'  http://127.0.0.1:18000/health
curl -sS http://127.0.0.1:18000/health            # {"status":"ok","db":"connected"}
curl -sS -o /dev/null -w 'frontend=%{http_code}\n' http://127.0.0.1:18080/
curl -sSk -o /dev/null -w 'kong_ip=%{http_code}\n'  https://127.0.0.1/
curl -sS  -o /dev/null -w 'kong_name=%{http_code}\n' https://sti-stage.ptsc.com.vn/
```

Expected: `200` for all five. A `404` from `/api/v1/health` through Kong is normal at baseline.

If the health check reports a database problem: **do not go near `192.168.23.224`.** On Stage only, read `docker logs --tail 100 ptsc_uat_backend` and `docker exec ptsc_uat_backend cat /etc/hosts`, then escalate to the Data VM owner. A container that restarts on a loop is also an escalation, not a fix-it-now.

### Browser access test

1. Open `https://sti-stage.ptsc.com.vn/`. The login page renders and the certificate is trusted, with no warning.
2. Sign in with a test account. The dashboard loads, and the browser network panel shows no failed request.
3. Confirm one authenticated API call through Kong returns `200`.
4. Sign out. If the session uses notifications, confirm the event stream reconnects with a ticket and does not loop on `401`.

### If `6.8.0-149` must be avoided

1. At the console: reboot, then inside the 10-second menu choose `Ubuntu, with Linux 6.8.0-147-generic`.
2. One boot only:

```bash
sudo grub-reboot "Advanced options for Ubuntu>Ubuntu, with Linux 6.8.0-147-generic"
```

3. Permanent default, when the new kernel must stay aside:

```bash
# in /etc/default/grub
GRUB_DEFAULT="Advanced options for Ubuntu>Ubuntu, with Linux 6.8.0-147-generic"
sudo update-grub
sudo grep -n 'set default=' /boot/grub/grub.cfg
```

Use the title form, not a numeric submenu index. A numeric index shifts whenever a kernel is added. Read the exact titles first with `grep -n "menuentry " /boot/grub/grub.cfg`.

4. Record which kernel finally runs, and why.

### After a successful reboot

1. Keep the 10-second menu, or revert it: set `GRUB_TIMEOUT_STYLE=hidden` and `GRUB_TIMEOUT=0`, then `sudo update-grub`. The original file is `/etc/default/grub.bak-20261116T194549Z`, also inside the D28 archive.
2. Remove that `.bak` file when the config is settled.
3. When a second off-VM location exists, remove the on-Stage copies: `~/sti-recovery-20261116T192052Z/`, `~/sti-boot-20261116T194549Z/`, and `~/sti-backup-20261116T193921Z/` if the dump is kept.
4. Rotate the `sti-admin-01` password, and move to key-based SSH. The old password stays in the chat transcript.
5. Close the window with a summary and the final `uname -r` in the session log.
## Phụ lục A — Nhật ký thực hiện (điền khi chạy)

Một mục trống = chưa làm. Điền số liệu thật, không điền «đã kiểm tra».

### A.1 Trước khi thay đổi

| Mục | Giá trị thật | Nguồn bằng chứng |
| --- | --- | --- |
| Hostname + IP xác nhận | | `hostnamectl` |
| Kernel đang chạy | | `uname -r` |
| Bản Ubuntu | | `lsb_release -a` (chạy thêm trên máy) |
| Gói kernel đang theo dõi | | `dpkg-query` ở Phase 1 |
| Candidate sau `apt update` | | `apt-cache policy` |
| Dung lượng `/boot`, `/`, EFI | | `df -hT` |
| Disk/inode của máy chứa dữ liệu (nếu liên quan) | | chạy trên đúng máy đó |
| Container đang chạy + image ID + restart policy | | output Phase 1 |
| Container đang cố tình dừng | | `docker ps -a` |
| Dịch vụ ngoại vi trên cùng máy | | `systemctl list-units --state=running` |
| Backup DB gần nhất + nơi lưu | | `ls -l` + `job_runs.db_backup` |
| Backup tệp đính kèm gần nhất | | hồ sơ backup MinIO |
| Người vận hành / người review | | |
| Cửa sổ bảo trì đã thông báo | | |

### A.2 Lúc thay đổi

| Mốc | Thời điểm (`YYYY-MM-DD HH:mm:ss +07:00`) | Kết quả / bằng chứng |
| --- | --- | --- |
| Bắt đầu cửa sổ | | |
| `apt update` xong | | |
| Kịch bản cài đặt đã review (dependency, removal, /boot) | | |
| Cài kernel xong | | dòng `Setting up linux-image-...`, không lỗi initramfs/grub |
| Reboot | | |
| Đăng nhập lại thành công | | |
| Kernel mới đang chạy | | `uname -r` |
| Container + dịch vụ hồi phục | | so sánh với A.1 |
| Health tại máy + health sâu | | `curl` local backend `/health`; payload `/api/v1/health/deep` |
| Đăng nhập + F5 + tải tệp cũ | | |
| Upload test (đã phê duyệt) | | |
| Job nền + giám sát | | |
| Kết thúc cửa sổ | | |

### A.3 Người ký

| Vai trò | Họ tên | Ngày | Quyết định |
| --- | --- | --- | --- |
| Người vận hành | | | |
| Người review | | | |
| Chủ dự án (chấp nhận rủi ro nếu vẫn thiếu console/backup) | | | |

---

## Phụ lục B — Căn cứ trong repo

Tài liệu và mã nguồn đã đọc khi soạn thủ tục này. Repo mô tả **ý định**, không chứng minh trạng thái máy chủ.

| Nội dung | Đường dẫn |
| --- | --- |
| Compose Stage: backend + frontend + Kong, `restart: unless-stopped`, healthcheck | `infra/docker/uat/docker-compose.yml` |
| Compose Production không có Kong (mâu thuẫn pipeline còn mở) | `infra/docker/production/docker-compose.yml` |
| Route Kong: `/api/v1` → backend, `/` → frontend | `infra/kong/kong.yml` |
| `/health` của frontend là phản hồi tĩnh | `frontend/nginx.conf` |
| `/health` của backend chạy `SELECT 1` | `backend/app/main.py` |
| `/api/v1/health/deep`: DB + pool + đĩa + job, không đo MinIO | `backend/app/api/v1/health.py` |
| Backend khởi động Uvicorn, không migrate/seed | `backend/Dockerfile` |
| Healthcheck định kỳ bỏ qua lớp sâu khi thiếu token | `scripts/ci/healthcheck.py` |
| Topology máy chủ, Postgres/MinIO ở VM dữ liệu, migration làm tay, layout `/opt/evolution-ptsc`, cách cài agent (§H.5, §M.2) | `docs/deployment-plan.md` |
| Runbook sự cố (5 phút đầu, cây quyết định) | `docs/operations/incident-runbook.md` |
| Agent deploy thật sự trên VM Stage: release + symlink `current`, project `uat`, `runtime.env`, file override | `infra/vm-agents/stage/sti-stage-deploy` |
| Runbook backup/restore | `docs/operations/backup-restore-runbook.md` |
| Cổng go-live còn mở (bản sao backup ra ngoài, quota bucket, liên hệ SEV-1) | `docs/operations/go-live-checklist.md` |
| Kế hoạch hạ tầng + gói bàn giao (mới là mục tiêu, chưa phải bằng chứng) | `docs/operations/on-prem/README.md` |
| Runbook vận hành + quy trình restart có kiểm soát | `docs/operations/on-prem/11-runbooks.md` |

## Phụ lục C — Căn cứ ngoài repo (CVE và bản vá)

| Nội dung | Nguồn |
| --- | --- |
| Trạng thái CVE và bản vá theo bản phát hành | [https://ubuntu.com/security/CVE-2026-98432](https://ubuntu.com/security/CVE-2026-98432) |
| USN cho Ubuntu 24.04 | [https://ubuntu.com/security/notices/USN-9022-1](https://ubuntu.com/security/notices/USN-9022-1) |
| Lịch phát hành gói `linux-generic` | [https://launchpad.net/ubuntu/noble/amd64/linux-generic](https://launchpad.net/ubuntu/noble/amd64/linux-generic) |


Một mục trống = chưa làm. Điền số liệu thật, không điền «đã kiểm tra».

### A.1 Trước khi thay đổi

| Mục | Giá trị thật | Nguồn bằng chứng |
| --- | --- | --- |
| Hostname + IP xác nhận | | `hostnamectl` |
| Kernel đang chạy | | `uname -r` |
| Bản Ubuntu | | `lsb_release -a` (chạy thêm trên máy) |
| Gói kernel đang theo dõi | | `dpkg-query` ở Phase 1 |
| Candidate sau `apt update` | | `apt-cache policy` |
| Dung lượng `/boot`, `/`, EFI | | `df -hT` |
| Disk/inode của máy chứa dữ liệu (nếu liên quan) | | chạy trên đúng máy đó |
| Container đang chạy + image ID + restart policy | | output Phase 1 |
| Container đang cố tình dừng | | `docker ps -a` |
| Dịch vụ ngoại vi trên cùng máy | | `systemctl list-units --state=running` |
| Backup DB gần nhất + nơi lưu | | `ls -l` + `job_runs.db_backup` |
| Backup tệp đính kèm gần nhất | | hồ sơ backup MinIO |
| Người vận hành / người review | | |
| Cửa sổ bảo trì đã thông báo | | |

### A.2 Lúc thay đổi

| Mốc | Thời điểm (`YYYY-MM-DD HH:mm:ss +07:00`) | Kết quả / bằng chứng |
| --- | --- | --- |
| Bắt đầu cửa sổ | | |
| `apt update` xong | | |
| Kịch bản cài đặt đã review (dependency, removal, /boot) | | |
| Cài kernel xong | | dòng `Setting up linux-image-...`, không lỗi initramfs/grub |
| Reboot | | |
| Đăng nhập lại thành công | | |
| Kernel mới đang chạy | | `uname -r` |
| Container + dịch vụ hồi phục | | so sánh với A.1 |
| Health tại máy + health sâu | | `curl` local backend `/health`; payload `/api/v1/health/deep` |
| Đăng nhập + F5 + tải tệp cũ | | |
| Upload test (đã phê duyệt) | | |
| Job nền + giám sát | | |
| Kết thúc cửa sổ | | |

### A.3 Người ký

| Vai trò | Họ tên | Ngày | Quyết định |
| --- | --- | --- | --- |
| Người vận hành | | | |
| Người review | | | |
| Chủ dự án (chấp nhận rủi ro nếu vẫn thiếu console/backup) | | | |

---

## Phụ lục B — Căn cứ trong repo

Tài liệu và mã nguồn đã đọc khi soạn thủ tục này. Repo mô tả **ý định**, không chứng minh trạng thái máy chủ.

| Nội dung | Đường dẫn |
| --- | --- |
| Compose Stage: backend + frontend + Kong, `restart: unless-stopped`, healthcheck | `infra/docker/uat/docker-compose.yml` |
| Compose Production không có Kong (mâu thuẫn pipeline còn mở) | `infra/docker/production/docker-compose.yml` |
| Route Kong: `/api/v1` → backend, `/` → frontend | `infra/kong/kong.yml` |
| `/health` của frontend là phản hồi tĩnh | `frontend/nginx.conf` |
| `/health` của backend chạy `SELECT 1` | `backend/app/main.py` |
| `/api/v1/health/deep`: DB + pool + đĩa + job, không đo MinIO | `backend/app/api/v1/health.py` |
| Backend khởi động Uvicorn, không migrate/seed | `backend/Dockerfile` |
| Healthcheck định kỳ bỏ qua lớp sâu khi thiếu token | `scripts/ci/healthcheck.py` |
| Topology máy chủ, Postgres/MinIO ở VM dữ liệu, migration làm tay, layout `/opt/evolution-ptsc`, cách cài agent (§H.5, §M.2) | `docs/deployment-plan.md` |
| Runbook sự cố (5 phút đầu, cây quyết định) | `docs/operations/incident-runbook.md` |
| Agent deploy thật sự trên VM Stage: release + symlink `current`, project `uat`, `runtime.env`, file override | `infra/vm-agents/stage/sti-stage-deploy` |
| Runbook backup/restore | `docs/operations/backup-restore-runbook.md` |
| Cổng go-live còn mở (bản sao backup ra ngoài, quota bucket, liên hệ SEV-1) | `docs/operations/go-live-checklist.md` |
| Kế hoạch hạ tầng + gói bàn giao (mới là mục tiêu, chưa phải bằng chứng) | `docs/operations/on-prem/README.md` |
| Runbook vận hành + quy trình restart có kiểm soát | `docs/operations/on-prem/11-runbooks.md` |

## Phụ lục C — Căn cứ ngoài repo (CVE và bản vá)

| Nội dung | Nguồn |
| --- | --- |
| Trạng thái CVE và bản vá theo bản phát hành | [https://ubuntu.com/security/CVE-2026-98432](https://ubuntu.com/security/CVE-2026-98432) |
| USN cho Ubuntu 24.04 | [https://ubuntu.com/security/notices/USN-9022-1](https://ubuntu.com/security/notices/USN-9022-1) |
| Lịch phát hành gói `linux-generic` | [https://launchpad.net/ubuntu/noble/amd64/linux-generic](https://launchpad.net/ubuntu/noble/amd64/linux-generic) |
