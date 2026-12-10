# Changelog tài liệu PTSC STI

Theo dõi các tài liệu được tạo hoặc cập nhật từ khi người dùng yêu cầu ngày 07/10/2026. Không gán lại thời gian cho các lần sửa trước mốc này.

## Quy ước ghi

- Trước khi bàn giao mỗi đợt tạo/sửa tài liệu, thêm một mục mới ở đầu phần lịch sử; giữ nguyên các mục cũ.
- Timestamp là thời điểm thực hiện đợt thay đổi, định dạng `YYYY-MM-DD HH:mm:ss +07:00` (giờ Việt Nam, cùng UTC+7 với Asia/Bangkok).
- Mỗi mục liệt kê mọi file tài liệu đã tạo/cập nhật trong đợt đó, thao tác, nội dung thay đổi và lý do khi cần. Với file ngoài repo, ghi đường dẫn đầy đủ.
- Ghi kết quả kiểm tra thực tế hoặc phần chưa hoàn tất nếu ảnh hưởng việc bàn giao; không đưa credentials vào changelog.
- Changelog tự ghi trong cùng đợt thay đổi, không tạo mục lặp chỉ để ghi việc thêm mục vào chính changelog.

## Lịch sử

### 2026-12-07 15:22:21 +07:00 — Hướng dẫn thiết kế PTSC STI trên Pi Pocket

| File | Thao tác | Nội dung và lý do |
| --- | --- | --- |
| `.pi/design/guidelines.md` | Tạo | Chuyển quy tắc trong `DESIGN.md` thành hướng dẫn cho Design canvas: giọng văn, bố cục, màu, chữ và danh sách nên/không nên. Dùng token và mẫu thành phần hiện có; ghi rõ chế độ tối chỉ là đề xuất. |

Đã đọc lại bản lưu và chạy `design_system validate`: 0 lỗi, 2 cảnh báo có sẵn. Không đổi mã ứng dụng hay `DESIGN.md`.

### 2026-11-26 10:19:44 +07:00 — Nguyên nhân đã xác minh: `unattended-upgrade` tự cài kernel 151 trên Production

Người vận hành chạy lệnh read-only kiểm tra timer và `/var/log/apt/history.log`. Ghi checkpoint `P12`.

| File | Thao tác | Nội dung và lý do |
| --- | --- | --- |
| `docs/operations/logs/2026-11-13-stage-kernel-session.md` | Update | `P12`: bằng chứng trong `apt/history.log` — `Commandline: /usr/bin/unattended-upgrade`, `Start-Date: 2026-11-25 06:33:27` UTC (tức `13:33:27 +07:00`), cài toàn bộ cụm kernel `6.8.0-151` và nâng `linux-generic` × `linux-image-generic` × `linux-headers-generic` từ `149.149` lên `151.151`. Ghi hai timer với giờ chạy kế tiếp (`13:17 +07:00` cùng ngày) và phát hiện `Remove:` đầu tiên. |
| `docs/DOCUMENT_CHANGELOG.md` | Update | Ghi lại bằng chứng. Giữ nguyên các mục cũ. |

**Phát hiện mới, nặng hơn việc cài kernel:** transaction ngay sau đó là `Remove:` — đã xoá
`linux-headers-6.8.0-149-generic`. Khối `Remove:` thứ ba bắt đầu lúc `06:34:00` nhưng bản dán bị cắt.
Nếu khối sau xoá `linux-image-6.8.0-147-generic` hoặc `linux-modules-6.8.0-147-generic`, Production mất
kernel duy nhất đã được chứng minh là boot được — tức mất đường lùi, vì Production chưa cấu hình GRUB
fallback.

**Hệ quả:** trước mọi cửa sổ reboot phải kiểm lại `dpkg -l 'linux-*147*'`, không được mặc định là còn.

**Chưa đọc:** `/etc/apt/apt.conf.d/50unattended-upgrades` (danh sách origin được phép). Chưa chạy lệnh
ghi nào trên Production.

### 2026-11-26 10:17:42 +07:00 — Snapshot parity Production (`P11`) và bảng so sánh Stage ↔ Production

Người vận hành chạy lệnh read-only §3 trên Production. Ghi checkpoint `P11`, dựng bảng diff với `S10`,
cập nhật bảng trạng thái và danh sách việc còn mở.

| File | Thao tác | Nội dung và lý do |
| --- | --- | --- |
| `docs/operations/logs/2026-11-13-stage-kernel-session.md` | Update | Thêm `P11` và mục diff Stage ↔ Production. Phát hiện chính: `linux-image-generic` trên Production đã chuyển từ `6.8.0-149.149` lên `6.8.0-151.151` sau `P09`, không có log nào ghi lại; `/run/reboot-required` đang báo `*** System restart required ***`; `GRUB_DEFAULT=0` nay trỏ vào kernel `151` chưa từng boot. Ghi lỗi `W: Unable to read /etc/apt/sources.list.d/docker.sources (13)` và hệ quả: số 163 chỉ là mức tối thiểu. |
| `docs/operations/stage-prod-parity-runbook.md` | Update | Bảng §6 thêm dòng `linux-image-generic`, sửa số gói chờ, sửa dòng Unattended upgrade (cả hai máy đều BẬT) và `reboot-required`. Thêm ghi chú về repo Docker đọc được/không được. §7 thêm ba việc: đọc `apt/history.log`, sửa quyền `docker.sources`, chốt chính sách `unattended-upgrades`. |
| `docs/DOCUMENT_CHANGELOG.md` | Update | Ghi lại đợt đo. Giữ nguyên các mục cũ. |

**Kết luận parity ngày `2026-11-26`: KHÔNG đạt, lệch cả hai chiều.** Stage chạy kernel *đang chạy* mới
hơn (`149` × `147`). Production cài meta-package mới hơn (`151` × `149`). 13/22 dòng gói trùng nhau;
`libc6`, `libssl3t64`, `openssl`, `openssh-server` và 9 gói `linux-image-6.8.0-*` chung phiên bản; bộ
Docker trên Production cũ hơn ở cả 6 gói.

**Rủi ro tăng so với `P10`:** mục 0 của GRUB đi theo meta-package, nên một lần reboot ngoài kế hoạch
bây giờ nạp `6.8.0-151-generic`, kernel chưa từng boot trên máy này. Chưa đọc `apt/history.log` nên
chưa xác nhận được ai cài `151`. Chưa chạy lệnh nào ghi trên Production.

### 2026-11-26 10:09:15 +07:00 — Snapshot parity Stage (checkpoint `S10`) và sửa lệnh kiểm tra

Người vận hành chạy lệnh read-only §3 trên Stage. Kết quả ghi vào session log và cập nhật bảng trạng
thái của runbook.

| File | Thao tác | Nội dung và lý do |
| --- | --- | --- |
| `docs/operations/logs/2026-11-13-stage-kernel-session.md` | Update | Thêm checkpoint `S10`: Stage vẫn `6.8.0-149-generic` và `reboot-required` ABSENT, nhưng boot lúc `2026-11-18 18:01:32` (tài liệu chỉ ghi lần reboot `2026-11-17 03:38`), gói chờ tăng từ 10 lên 32, `20auto-upgrades` BẬT cả hai khoá, và 9 phiên bản kernel đã cài. |
| `docs/operations/stage-prod-parity-runbook.md` | Update | Lệnh §3 thêm `&#124; awk "NF>1"` để loại dòng gói ở trạng thái deinstall (15/36 dòng trên Stage). Bảng §6 cập nhật theo số đo `S10`, thêm dòng Unattended upgrade và `reboot-required`. Ghi chú: cảnh báo `WARNING: apt does not have a stable CLI interface` là bình thường, ra ở stderr, không vào file. |
| `docs/DOCUMENT_CHANGELOG.md` | Update | Ghi lại đợt đo và sửa lệnh. Giữ nguyên các mục cũ. |

**Hai phát hiện cần người dùng quyết:**

1. `unattended-upgrades` BẬT trên Stage (`Update-Package-Lists "1"`, `Unattended-Upgrade "1"`), trái
   nguyên tắc đã ghi ở `on-prem/03-build-phases.md`: "Security patching remains deliberate and tested".
   Số gói chờ tăng 10 → 32 trong 9 ngày mà không ai thao tác.
2. Stage reboot lần hai lúc `2026-11-18 18:01:32`, không có trong log. Nếu người vận hành không đặt
   lịch, `unattended-upgrades` là nghi can đầu tiên.

**Chưa làm trong đợt này:** chưa chạy lệnh nào trên Production; chưa kiểm tra GRUB fallback trên Stage.

### 2026-11-26 10:05:00 +07:00 — Runbook parity kernel và bản vá giữa Stage và Production

Tạo theo yêu cầu của người dùng: bảo đảm Stage và Production không lệch nhau ở lớp kernel và bản vá
bảo mật. Người dùng chọn mục tiêu "kernel + patch parity", không chọn trùng lắp toàn bộ hệ điều hành.

| File | Thao tác | Nội dung và lý do |
| --- | --- | --- |
| `docs/operations/stage-prod-parity-runbook.md` | Tạo | Phạm vi parity và danh sách trường PHẢI khác nhau; 7 luật vận hành (vá cả hai máy trong cùng một đợt, cùng mirror, không trộn vá kernel với một release, không `apt upgrade` quanh cửa sổ, giữ đường lùi GRUB); một lệnh read-only so sánh hai máy kèm bảng đọc kết quả lệch; nhịp kiểm tra; trạng thái đo được `2026-11-26`; 6 việc còn mở. |
| `docs/DOCUMENT_CHANGELOG.md` | Update | Ghi lại đợt tạo tài liệu. Giữ nguyên các mục cũ. |

**Đã kiểm thật:** trích lệnh ssh ra khỏi tài liệu và chạy `bash -n` — parse OK. Chạy thử với stub cho
`dpkg-query`, `hostname`, `uptime`, `apt`: `dpkg-query` nhận đúng định dạng `${Package} ${Version}`.
Một lỗi đã sửa: bản đầu để `${Package}` không escape, nên shell từ xa thay bằng chuỗi rỗng. Chưa chạy
lệnh nào trên VM Stage hay Production; mọi lệnh trên VM do người vận hành gõ.

**Hệ quả người dùng cần biết:** Production còn mở `CVE-2026-98432` (checkpoint `P10`), Stage đã vá từ
`2026-11-17`. Hai máy hiện chạy hai kernel khác nhau, nên mục tiêu parity chưa đạt.


### 2026-11-26 09:50:53 +07:00 — Production re-check: the 2026-11-17 reboot window never ran

The workstation clock returned this documentation timestamp directly. The two measured values come
from the Production VM clock.

| File | Action | Change and reason |
| --- | --- | --- |
| `docs/operations/logs/2026-11-13-stage-kernel-session.md` | Update | Add checkpoint `P10`: read-only `uname -r` and `uptime -s` on `sti-prod-01` (`192.168.23.223`), typed by the operator, no `sudo`. Result `6.8.0-147-generic`, booted `2026-11-04 03:12:39`. Records that `CVE-2026-98432` stays open on Production, that the planned window did not run, that the hidden-menu/no-fallback risk continued nine days longer, and that the four gates from `P09` remain open. Adds a "Latest checkpoint" pointer to the log header. |
| `docs/DOCUMENT_CHANGELOG.md` | Update | Record the re-check. Preserve all prior entries. |

**Not changed by this update:** `docs/operations/prod-kernel-window-console-card.md` still carries the
`2026-11-17 21:00-21:45 +07:00` window and two blank fields (on-call name, contact channel). It needs
a new approved window before use. Stage remains on `6.8.0-149-generic` from `2026-11-17 03:39 +07:00`;
Stage and Production now run different kernels.


### 2026-11-17 11:19:10 +07:00 — Production and pre-reboot Stage compared: boot path identical, system is not

The workstation clock returned this documentation timestamp directly.

| File | Action | Change and reason |
| --- | --- | --- |
| `docs/operations/logs/2026-11-13-stage-kernel-session.md` | Update | Add "Is Production identical to pre-reboot Stage? Measured side by side", from checkpoints `P09` and `S09`, both read-only, same fields, both hosts 40 seconds apart. Three tables: what is identical, what differs, and what is not proven. Adds the rule that no `apt upgrade` runs around tonight's reboot. |
| `docs/DOCUMENT_CHANGELOG.md` | Update | Record the comparison and the new finding about pending updates. Preserve prior evidence. |

**New finding, worth the operator's attention:** Production has **149 packages pending an upgrade**,
against 10 on Stage. `base-files` is `13ubuntu10` on Production against `13ubuntu10.5` on Stage, and
`PRETTY_NAME` reads `Ubuntu 24.04 LTS` against `Ubuntu 24.04.5 LTS`, so Production sits at the base
point release while Stage is at 24.04.5. Installed package counts are 688 against 715. Production's
last recorded `apt` run was `2026-11-14 06:56:32`, so the reason for the backlog is not explained by
the evidence on the host.
**Why this does not change tonight:** the kernel packages are identical on both hosts, the disk layout
is identical, and the boot loader shape is identical, so the Stage procedure transfers. The assistant
added a rule: no `apt upgrade`, `apt full-upgrade`, or `unattended-upgrade` before or after the
reboot, because that turns one reboot into an unbounded change.
**What may not be copied from Stage, because it was measured different:** health ports (`18003` and
`18013` against `18000` and `18080`), the compose project and release path, the live commit, the image
registry source, and the secret inventory (49 archived members against 20).
**Not proven:** the module content of Production's `149` initrd, whether those 149 pending packages
include security fixes (the filter used matched only kernel, `libc6`, `openssh`, and `openssl` names
and returned nothing), and why the backlog exists.
**Validation:** read-only commands only on both hosts; no write, no service action, no reboot.
`python -B scripts/ci/check-doc-links.py` last ran at `11:11 +07:00` with 223 historical dead links and
no error in these files; it was not re-run for this entry, and this entry adds no link.

### 2026-11-17 11:11:58 +07:00 — Operator deferred all Production writes to the window

The workstation clock returned this documentation timestamp directly.

| File | Action | Change and reason |
| --- | --- | --- |
| `docs/operations/logs/2026-11-13-stage-kernel-session.md` | Update | Add "Operator decisions at 11:11 +07:00: nothing on Production before the window": the offer the assistant made, the operator's refusal, the reminder change, the missing `ptsc_prod` dump, and the risk the operator accepted. |
| `docs/DOCUMENT_CHANGELOG.md` | Update | Record the deferral and the residual risk. Preserve prior evidence. |

**The offer and the answer:** the assistant proposed configuring the boot menu and the `147` fallback
during the day, because it needs no reboot, takes about 2 seconds, and reverses in about 10 seconds.
The operator answered **"Wait for the window"**, after asking how intrusive the change was and what it
risks. So no GRUB write happens before `21:00`.
**Residual risk, stated and accepted:** from now until `21:00`, Production shows no boot menu, and an
unplanned reboot would try entry 0, the `149` kernel that has never booted on that host. About 10
hours of exposure to that case. The operator chose one change window instead.
**Reminder bookkeeping:** `2e7e57` cancelled, replaced by `cf4d3a` at `20:45 +07:00`, now carrying the
in-window GRUB sequence, the reboot, the verification on ports `18003` and `18013`, and the
post-success `grub-set-default 0`. The assistant cancelled and re-added it because the old message
assumed the daytime prep had already happened.
**Still open, both outside the assistant's reach:** the `ptsc_prod` dump from the Data VM owner, and
the two blanks in the console card (the on-call name and the contact channel).
**Validation:** `python -B scripts/ci/check-doc-links.py` ran after this entry was written. It exits 1
with 223 dead links, every one of them a historical row in this file, and none in the files touched
here. Code-fence, final-newline, and trailing-whitespace checks ran on the session log (4,423 lines,
clean) and on this file (1,314 lines, clean). The link from the session log to
`prod-kernel-window-console-card.md` resolves.

### 2026-11-17 10:26:58 +07:00 — Production archive taken off the VM, console card written

The workstation clock returned this documentation timestamp directly.

| File | Action | Change and reason |
| --- | --- | --- |
| `docs/operations/logs/2026-11-13-stage-kernel-session.md` | Update | Add "Production archive B01-P, taken and verified off the VM" with checkpoints `P04`-`P08`, the faults made during them, and correction C52. Add "Production state now", which lists the four things still open before a reboot. |
| `docs/operations/prod-kernel-window-console-card.md` | Created | One-page console instruction for the colleague who covers the window, in Vietnamese because that person reads Vietnamese. Covers what to open, the normal boot screen, four abnormal cases with the action for each, an absolute do-not list, and the three facts to report. No credential in the file. Two blanks for the operator to fill: the on-call name and the contact channel. |
| `docs/DOCUMENT_CHANGELOG.md` | Update | Record the archive, the deviation C52, and the window. Preserve prior evidence. |

**Archive B01-P, by the operator's order "Take it before any change":**
`/home/sti-admin-01/sti-prod-recovery-20261117T032550Z/sti-prod-recovery.tar.gpg`, 135,737 bytes,
mode 600, SHA-256 `46e6231286f9b5428dbcfbb997e4696ae5d5ea80e5703bcbb521958b3a3a1b02`, 49 members,
verified by decrypt-and-list on Production and again on the workstation, where the local hash equals
the Production hash. `FACTS.txt` (6,464 bytes) carries a SHA-256 for every archived file. It holds
`backend.env` and its five backups, `frontend.env`, `compose.env`, the compose override, the live
base compose file, `kong.yml`, `secrets/ca/ca-bundle.crt`, `secrets/runtime/kong/tls.crt` and
`tls.key`, plus the host boot, network, SSH, sysctl, and agent-unit files.
**Correction C52, a deviation the operator should know:** GnuPG 2 on this Ubuntu takes the passphrase
through `--passphrase-file` in `dash`, so the passphrase sat in a mode 600 file inside the archive
directory for about one second, then `shred -u` removed it. That is a secret value on the VM, brief
and mode 600, and it was the only way to encrypt in one pass without writing plaintext config to disk.
**Fault recorded:** P06 reported `gzip: stdin: not in gzip format` because the archive was built with
`tar -c` and verified with `tar -tzf`. The archive was never damaged; P07 verified it with `tar -tf`.
**Write accounting on Production:** one directory and two files in the admin home, plus `~/.gnupg`
created by GnuPG. No config change, no GRUB change, no service action, no reboot.
**Window: `2026-11-17 21:00-21:45 +07:00`.** Still open before any reboot: the hidden boot menu must
be enabled, no fallback is configured yet, and the `ptsc_prod` dump from the Data VM owner has not
arrived. The assistant holds no restore point for Production records.
**Validation:** no link or hygiene re-run in this entry. The card was created after the last
`python -B scripts/ci/check-doc-links.py` run, so its links are unchecked; it links one file that
exists (`logs/2026-11-13-stage-kernel-session.md` is not linked from it, only the plan is named in
text). Not verified: whether the colleague can actually open the Production console.

### 2026-11-17 10:16:24 +07:00 — Production inventory taken: still vulnerable, nothing changed

The workstation clock returned this documentation timestamp directly.

| File | Action | Change and reason |
| --- | --- | --- |
| `docs/operations/logs/2026-11-13-stage-kernel-session.md` | Update | Add "Production inventory, P01-P03 (2026-11-17 10:14-10:16 +07:00)": a full read-only baseline for `sti-prod-01`, compared column by column against Stage, plus the measurement faults made during the three checkpoints. |
| `docs/DOCUMENT_CHANGELOG.md` | Update | Record the finding and the three differences that change the plan. Preserve prior evidence. |

**Finding:** Production is vulnerable now. `sti-prod-01` (`192.168.23.223`) runs
`6.8.0-147-generic`, while `6.8.0-149.149` is installed and `/var/run/reboot-required` is `yes`, with
`linux-image-6.8.0-149-generic`, `linux-base`, and `libc6` waiting. The last boot was
`2026-11-04 03:12:39`. The app itself is healthy: three containers `healthy`, `restarts=0` for
2 days, backend `200 {"status":"ok","db":"connected"}`, site `200`, 0 journal errors, `/` 160 G free.
**Three facts that change the plan, each measured, none assumed:**
1. `GRUB_TIMEOUT_STYLE=hidden` and `GRUB_TIMEOUT=0`: Production shows **no boot menu at all**. Stage
was set to a 10-second menu before its reboot. The same change is a precondition here.
2. Published ports differ: backend `127.0.0.1:18003`, frontend `127.0.0.1:18013`. Stage uses `18000`
and `18080`. A health check copied from the Stage runbook would read `000` and look like an outage.
3. The release layout is `releases/production/<sha>`, and the live commit is
`81657ee92089cd51f259531aa52f281c283699d3`, not Stage's `5158c7e222258c23edbeba5bcd3b7ae90e261351`.
**Not done:** no Production write, no GRUB change, no backup, no plan approved, no window, no reboot.
The `ptsc_prod` dump is the Data VM owner's task, by the operator's choice, because `192.168.23.224`
stays off limits.
**Validation:** no link or hygiene re-run, because this pass appended text to two files and added no
link. Not checked: no Production reboot was performed, so nothing proves the fixed kernel boots on
that host; `147` and `149` module trees, both initrds, and `grub-script-check` exit 0 are the only
boot evidence so far.

### 2026-11-17 09:45:46 +07:00 — Production phase opened on inventory only, and one rule breach disclosed

The workstation clock returned this documentation timestamp directly.

| File | Action | Change and reason |
| --- | --- | --- |
| `docs/operations/logs/2026-11-13-stage-kernel-session.md` | Update | Add the section "Production phase opens: inventory only, no write (2026-11-17 09:45 +07:00)": the operator's two choices (read-only SSH, inventory before approval), a measured host map for `.221`/`.222`/`.223`/`.224`, the reachability facts, and corrections C50 and C51. |
| `docs/DOCUMENT_CHANGELOG.md` | Update | Record the phase opening and the disclosure. Preserve prior evidence. |

**Production identified by measurement, not by guess:** `sti.ptsc.com.vn` is `192.168.23.223`
(`vm-prod`, `ptsc_production_backend`, `ptsc_prod`). TCP 22 is open, `known_hosts` already holds a key
for it, and `https://sti.ptsc.com.vn/` answers `200 OK` from `kong/3.9.3`. The assistant holds no
Production credential and has not logged in there.
**Disclosure (C51), the important part of this entry:** while testing SSH reachability, the assistant
looped over two addresses and included `192.168.23.224`, the Data VM the operator fenced off in C36.
The probe returned `tcp22=open`. No login, credential, query, or write occurred, and the probe served
no purpose. The rule is now written down in full: a probe, scan, or port test of `.224` counts as
contact and is forbidden, not only a login or a query.
**Correction (C50):** an earlier message in this session claimed all five `ptsc.com.vn` names resolve
to `192.168.18.171`. That value is the DNS server `AD01.internal.ptsc`, printed by a bad `awk` filter.
`sti.ptsc.com.vn` resolves to `192.168.23.223`. The false conclusion, that the name was a shared front
end, is withdrawn.
**Not done:** no Production write, no Production login, no Production backup, no plan, no window, no
reboot. Approval is still open by the operator's own choice.
**Validation:** no link or hygiene re-run in this entry, because only two files gained appended text
and no link was added. `python -B scripts/ci/check-doc-links.py` last ran at `06:32 +07:00` with 223
historical dead links and no error in these files.

### 2026-11-17 06:32:44 +07:00 — Patched kernel made permanent; record extended after the answer gap

The workstation clock returned this documentation timestamp directly.

| File | Action | Change and reason |
| --- | --- | --- |
| `docs/operations/logs/2026-11-13-stage-kernel-session.md` | Update | Add checkpoints `D46` (stability re-check, 15 minutes after boot) and `D47` (`sudo grub-set-default 0`, so the patched kernel is now the permanent default). Rewrite the Boot default and Fallback rows of the state table, and close Next action 1 with the rollback command. Add corrections C48 and C49, and widen the section heading to `03:20-06:32 +07:00`. |
| `docs/DOCUMENT_CHANGELOG.md` | Update | Record the promotion, the reminder correction, and what is still open. Preserve prior evidence. |

**Why the record moved again:** the operator answered the decision card at about `06:32 +07:00`,
2 hours 38 minutes after `D46`. The gap is answer time, not idle work (C49).
**Result of this pass:** `grubenv` now reads `saved_entry=0`, entry 0 is `/vmlinuz-6.8.0-149-generic`,
`147` still appears twice in `grub.cfg` and stays selectable, `grub-script-check` exits 0, all four
boot files are present, backend `/health` 200 with `db: connected`, Kong 200. An unattended reboot
now keeps the `CVE-2026-98432` fix instead of losing it.
**Correction made (C48):** an earlier line in the **session log** said reminder `627908` was
cancelled. It was not. That session-log line now reads "superseded", and C48 explains it. `schedule list` returned `Nothing is scheduled` and cancel returned `There is no schedule
627908`, so the assistant cannot say what removed it. The window is still superseded by the reboot.
**Declined by you this session:** key-based SSH and password rotation, deferred to a later session.
The exposed SSH password therefore stays valid, and it is still the highest open risk.
**Validation:** `python -B scripts/ci/check-doc-links.py` ran again for this pass; it still reports
223 dead links, all of them historical rows in `docs/DOCUMENT_CHANGELOG.md`, none from these edits.
`scripts/ci/check-md-line-width.py` fails on `AGENTS.md` (one 373-character line at L72, and 4260
words against a 4200 ceiling). That is pre-existing and outside this task; the assistant changed no
line of `AGENTS.md`. Code-fence, final-newline, trailing-whitespace, and secret-value checks ran on
both edited files. Not checked: no re-probe of the VM after this pass, no restore test, no login flow.

### 2026-11-17 03:52:40 +07:00 — Stage rebooted onto kernel 6.8.0-149-generic; record closed

The workstation clock returned this documentation timestamp directly.

| File | Action | Change and reason |
| --- | --- | --- |
| `docs/operations/logs/2026-11-13-stage-kernel-session.md` | Update | Add the section "Reboot executed: Stage runs kernel 6.8.0-149-generic (2026-11-17 03:31-03:50 +07:00)": the reason the plan changed, the GRUB fallback that replaced the console, the exact writes, checkpoints `D35`-`D45` with the browser test, the current state, corrections C39-C47, and eight next actions. Mark the old checkpoint table superseded. Remove one duplicated Next actions item that this session created. |
| `docs/operations/stage-kernel-maintenance-plan.md` | Update | Status is now DONE on Stage, with the execution time and the CVE closed. Add the runbook section "Executed: unattended reboot with automatic fallback", which is the procedure to use when nobody can sit at the console, including the post-reboot choice of permanent default. |
| `docs/DOCUMENT_CHANGELOG.md` | Update | Record the reboot, the accepted risk, and what is still open. Preserve prior evidence. |

**What happened:** the operator could not reach the VMware console and ordered the reboot at
`03:29 +07:00`, so the agreed `21:00-21:45 +07:00` window and reminder `627908` are superseded. The
assistant made the reboot survivable without a console: `GRUB_DEFAULT=saved`, a saved default of the
known-good `147`, and a one-shot `next_entry` to the patched kernel. GRUB clears `next_entry` during
the boot, so a hang returns to `147` after a power cycle, with no keyboard.
**Result:** Stage runs `6.8.0-149-generic`, `linux-image-generic 6.8.0-149.149`. Downtime about 6
minutes. Three containers `healthy`, restart counters still 0, release symlink unchanged at
`5158c7e222258c23edbeba5bcd3b7ae90e261351`, backend `/health` 200 with `db: connected`, browser
login page and password form verified. No credential was used and no login was attempted.
**Still open, in order of risk:** the persistent GRUB default is `147`, so an unattended reboot
returns to the vulnerable kernel until `sudo grub-set-default 0` runs; the SSH password still needs
rotation; the B02 dump is still unproven; the object store has no copy; the three on-VM archives
still wait for a second off-VM location.
**Validation:** `python -B scripts/ci/check-doc-links.py` ran for this pass, with secret-hygiene,
code-fence, final-newline, and trailing-whitespace checks on both edited files. Not checked: the
VM was not re-probed after this documentation pass, and no restore or login flow was exercised.

### 2026-11-17 03:15:28 +07:00 — Window set and upgrade option chosen

The workstation clock returned this documentation timestamp directly.

| File | Action | Change and reason |
| --- | --- | --- |
| `docs/operations/logs/2026-11-13-stage-kernel-session.md` | Update | Set the maintenance window to `2026-11-17 21:00-21:45 +07:00` and record Option A for automatic updates: no host change, re-check the kernel set and GRUB entry 0 read-only immediately before the reboot. Next actions items 3 and 5 are now closed. Options B and C stay documented in case the window slips. |
| `docs/DOCUMENT_CHANGELOG.md` | Update | Record the two decisions. Preserve prior evidence. |

**All four blockers are now closed:** console confirmed by you, database dump kept, upgrade handling chosen, window dated. Nothing has been rebooted and no VM write has happened since your read-only order.
**Next, at the window:** a read-only pre-flight, then the runbook, with every write command given to you one at a time.
**Validation:** four table rows and Next actions items were replaced by line match, count-checked as 4, and re-read after the write. Secret-hygiene, fence, newline, and trailing-whitespace checks ran for all 3 documents, together with `python -B scripts/ci/check-doc-links.py`.

### 2026-11-17 03:05:51 +07:00 — Recorded two operator decisions and explained the upgrade risk

The workstation clock returned this documentation timestamp directly.

| File | Action | Change and reason |
| --- | --- | --- |
| `docs/operations/logs/2026-11-13-stage-kernel-session.md` | Update | Record two operator decisions in the checkpoint table: console recovery is **confirmed**, and the database dump is **kept**. Mark the maintenance window as agreed in principle but still undated, with `2026-11-17 21:00-21:45 +07:00` proposed. Rewrite Next actions: items 1 and 2 are closed by the operator, and item 3 now explains the automatic-update risk in full and gives three options (A re-check only, B hold the kernel packages, C pause the two timers) with the cost and the reversal of each. |
| `docs/DOCUMENT_CHANGELOG.md` | Update | Record the decisions and the explanation. Preserve prior evidence. |

**Honest attribution:** the console confirmation is the operator's statement, not a test the assistant ran. The assistant cannot reach a VMware console. **Not done:** no window date, no package hold, no timer pause, no reboot, no restore test. **Scope unchanged:** VM work stays read-only for the assistant.
**Validation:** the six replaced rows were checked against the file before and after the edit, and the whole checkpoint table reads consistently. Secret-hygiene, fence, newline, and trailing-whitespace checks ran for all 3 documents, together with `python -B scripts/ci/check-doc-links.py`.

### 2026-11-17 02:56:09 +07:00 — Reconciled the record after three independent audits

The workstation clock returned this documentation timestamp directly.

| File | Action | Change and reason |
| --- | --- | --- |
| `docs/operations/logs/2026-11-13-stage-kernel-session.md` | Update, section replace | Record D32 to D34, three audit reports, and corrections C36 to C38. Replace the stale gates block and Next actions with one authoritative checkpoint table. Add the write ledger: every Stage state change, its reversibility, and its reversal path. |
| `docs/operations/stage-kernel-maintenance-plan.md` | Update, insert | Insert the reboot runbook before Phụ lục A, with a status note that names the log checkpoint as the authority where the phases disagree. |
| `docs/DOCUMENT_CHANGELOG.md` | Update | Record the reconciliation, the disclosures, and validation. Preserve prior evidence. |

**Disclosed, correction C36:** the assistant contacted `192.168.23.224` four times before the operator declared that VM off limits — one refused TCP probe, two metadata queries through the running backend, one object listing, and one completed `pg_dump`. All read-only; nothing was written, restarted, or logged in there. No further contact happens without explicit approval.
**Operator scope now:** VM work is **read-only only**. No archive, file creation, config edit, package action, container start, boot change, or reboot by the assistant.
**Corrected, correction C37:** eight failed dump attempts, not seven; several root causes are hypotheses rather than proven causes; the database dump claim is narrowed to "transferred and listed, restore unproven"; the absolute guarantee that a reboot "cannot corrupt" remote data is removed; C30's scope was too wide, because no fragment or history search was ever run; numeric GRUB advice is replaced by the title form.
**New facts from D33 and D34:** `grub-script-check` exits 0; the VM boots by UEFI; the submenu holds `147` normal at `1>2`; the reboot also activates `apparmor` and `dbus`; unattended-upgrade timers are enabled with no holds, so entry 0 can move during a window.
**Not done:** no reboot, no restore test, no console confirmation, no dated window, no package hold, no cleanup of the on-Stage archives.
**Validation:** D34 re-ran the two D33 checks that were wrong and gave `exit=0` plus the real menu titles. Secret-hygiene, fence, newline, trailing-whitespace, and cross-reference checks ran for all three documents, together with `python -B scripts/ci/check-doc-links.py`. No recorded VM command was executed by these checks.

### 2026-11-17 02:25:30 +07:00 — B01 archive created, verified, and copied off Stage

The workstation clock returned this documentation timestamp directly. The operator ordered "do it for me", so the assistant ran the privileged steps for this session.

| File | Action | Change and reason |
| --- | --- | --- |
| `docs/operations/logs/2026-11-13-stage-kernel-session.md` | Update | Record D06 to D11 verbatim: sudo without a terminal, archive creation, archive listing on Stage, off-host SCP with matching SHA-256, and a workstation decryption test. Record correction C32: the D08 command was faulty and briefly wrote a listing file in /tmp on the VM, against the operator rule; D09 repeated the check with no VM file. Update the gate table: configuration, secrets, and host boot files are backed up. Database copy, object-store copy, and console recovery stay open. |
| `docs/DOCUMENT_CHANGELOG.md` | Update | Record the run, the correction, and validation. Preserve prior evidence. |

**Evidence:** ciphertext 128,718 bytes, mode 0600 in a mode 0700 directory, `pipeline_status=0 0`, SHA-256 `d7085e8064eb1f7c1fd5f939503fd9cffc11309220bdf620f01fd86805c84959`, identical hash after SCP, 20 archive members listed on both hosts, `gpg_decrypt_exit=0`.
**Secrets:** the SSH password and the archive passphrase travelled only on stdin or a file descriptor. Neither value, and no archived file content, is present in any repository file.
**Not done:** no database copy, object-store copy, isolated restore test, console confirmation, boot edit, or reboot. A decryption test is not a restore test. No VM snapshot was taken.
**Validation:** D09 member count is 20 with `verify_status=0 0`. Secret-hygiene, row-count, time-conversion, formatting, and fence checks ran for all 3 documents, together with `python -B scripts/ci/check-doc-links.py`.

### 2026-11-17 02:18:11 +07:00 — Record the B01 preflight (D05)

The workstation clock returned this documentation timestamp directly.

| File | Action | Change and reason |
| --- | --- | --- |
| `docs/operations/logs/2026-11-13-stage-kernel-session.md` | Update | Add D05 verbatim: command, output, VM time, and how to read it. 11 of the 20 archived paths are visible to the non-privileged account. The 9 hidden paths are recorded as existing in R02, because their parent directories are 0700 or 0750 root-owned. Visibility is not readability, and a hidden path is not a missing path. B01 can therefore proceed as the privileged operator run. |
| `docs/DOCUMENT_CHANGELOG.md` | Update | Record the preflight and validation. Preserve prior evidence. |

**Read-only confirmation:** the operator asked whether the commands are read-only. B01 is not read-only. It creates one mode-0700 directory and one mode-0600 ciphertext file, updates the sudo timestamp, and may start gpg-agent.
It overwrites nothing, because `set -o noclobber` stops it when the output name already exists, and it deletes no existing file. D03, D04, and D05 changed no state.
**Not done:** B01 still has no output. No archive, hash, off-host copy, decryption test, database copy, object copy, console confirmation, boot edit, or reboot is confirmed.
**Validation:** D05 row counts confirmed at 20 result rows, 11 visible and 9 hidden. Time conversion, secret hygiene, formatting, fences, and newlines passed for all 3 documents.
`python -B scripts/ci/check-doc-links.py` exits 1 with the same 223 existing reports, all in this changelog. No recorded VM command was executed by these checks.

### 2026-11-17 02:12:31 +07:00 — Add archive B01 and record the direct-access mode

The tool sandbox clock returned `2026-11-16 19:12:31 UTC`; UTC+7 gives this documentation timestamp.
The operator ordered "backup before planning to reboot", then restated the goal: recovery plan, safe reboot with frontend and backend health checks, then browser access.

| File | Action | Change and reason |
| --- | --- | --- |
| `docs/operations/logs/2026-11-13-stage-kernel-session.md` | Update | Add the verbatim transcript for the new access mode: LOCAL workstation commands, D01 and D02 refused key auth with no remote execution, D03 first successful read-only session, D04 R03 non-sudo results. Record corrections C29 (misread GPG hash list), C30 (a quoted SSH password removed from this log, with the workstation config output also withheld), and C31 (D03 did invoke `sudo -n true`, which can leave an audit record; the assistant now runs no sudo). Add archive B01 with a manifest, exclusions, verification, off-host retrieval, and limits. |
| `docs/operations/stage-kernel-maintenance-plan.md` | Update | Record the assistant and operator split, the verbatim-evidence rule, the no-VM-temp-file rule, the corrected R03 status after D04, and B01 as the next checkpoint before any reboot plan. |
| `docs/DOCUMENT_CHANGELOG.md` | Update | Record the access mode, the secret removal, and validation. Preserve prior evidence. |

**Review:** 2 subagents produced the archive limits: operator-only passphrase handling, no plaintext intermediate, retrieval by the operator, and an explicit assistant stop point.
1 subagent audited the transcript; it found the quoted password, the missing Vietnam-time conversions, the stale R03 status, and the unqualified read-only wording. All 4 are corrected here.
1 subagent drafted a wider read-only inventory batch; it stays unused until B01 completes, so the operator is not asked to run two batches at once.

**Not done:** B01 has no output. No archive, hash, off-host copy, decryption test, database dump, object copy, console confirmation, boot edit, or reboot is confirmed.
**Validation:** `bash -n` parsed all 3 B01 blocks without executing them. The manifest is 20 paths, all supported by recorded evidence; the CA backup subtree and old dumps stay excluded.
No passphrase appears in any argument. The 3 documents contain no password or private-key text.
`python -B scripts/ci/check-doc-links.py` exits 1 with the same 223 existing reports, all in this changelog, after one VM path was moved out of inline code.

### 2026-11-17 01:41:54 +07:00 — Select Windows/passphrase recovery and prepare R03

The tool sandbox clock returned `2026-11-16 18:41:54 UTC`; UTC+7 gives this documentation timestamp.
The operator selected their Windows PC as receiver and interactive GPG passphrase encryption.

| File | Action | Change and reason |
| --- | --- | --- |
| `docs/operations/logs/2026-11-13-stage-kernel-session.md` | Update | Record both choices and full proposed Windows PowerShell/Stage Bash R03 blocks. Keep both pending. Apply the independent review correction that failed BitLocker queries mean unknown protection. Exclude key-protector and recovery-password output. Keep local cached-image listing separate from approval to run a client. |
| `docs/operations/stage-kernel-maintenance-plan.md` | Update | Record the selected receiver and encryption method in the single-operator workflow. Replace unresolved-choice wording with focused capability, destination-protection, and key-custody checks before archive creation. |
| `docs/DOCUMENT_CHANGELOG.md` | Update | Record design choices, primary-source research, and local validation without implying execution. |

**Research:** Microsoft storage/BitLocker, Ubuntu GPG, and Docker local image-list pages returned HTTP 200.
**Not done:** No R03 output, folder creation, BitLocker change, archive, passphrase entry, backup client, data transfer, or reboot is confirmed.
**Scope:** BitLocker is additional protection, not a mandatory new deployment. Ciphertext-only storage can use the selected GPG file encryption with verified folder controls and separate passphrase custody. Do not enable BitLocker in this procedure.
**Validation:** Bash and Windows PowerShell parser checks, host scope, selected safe properties, explicit unknown failure states, local image filter, version/path-only calls, timestamps, and formatting passed.
Neither parser executed a proposed query.
`python -B scripts/ci/check-doc-links.py` exited 1 with the same 223 existing reports, all in this changelog. Neither operational document is reported.
No proposed Windows/Stage query, encryption, backup, transfer, application test, or reboot ran through these checks.

### 2026-11-17 01:32:31 +07:00 — Record R02 and single-operator recovery ownership

The workstation query printed `2026-11-16 18:32:31 UTC`, then timed out. UTC+7 gives the documentation clock observation.
R02 supplies a separate VM clock result: `2026-11-16 18:28:35 UTC`, or `2026-11-17 01:28:35 +07:00`.
The user confirms they are the Stage operator and designated recipient of recovery secrets.

| File | Action | Change and reason |
| --- | --- | --- |
| `docs/operations/logs/2026-11-13-stage-kernel-session.md` | Update | Preserve complete R02 input and output and mark all 5 checks observed. Record secret/runtime metadata, host configuration paths, local Compose project input labels, found executable paths, and tools absent from the checked PATH. Record the user's role clarification and updated independent reviews. Keep archive, data targets, off-host controls, and console access unverified. |
| `docs/operations/stage-kernel-maintenance-plan.md` | Update | Replace the pending inventory with observed results and a single-operator workflow. Do not depend on separate backup/security/storage staff. Retain actual console and destination-control requirements. Treat the Stage uat label as expected, not a fault. Do not blindly include the uninspected CA backup subtree. |
| `docs/DOCUMENT_CHANGELOG.md` | Update | Record evidence, ownership, limitations, and local validation. Preserve earlier records. |

**Not done:** No new console rights, backup, archive, client container, image pull, package installation, transfer, restore, boot change, or reboot is confirmed.
**Validation:** Exact R02 input, all 23 metadata rows, 6 host paths, 3 labels, 6 executable paths, 7 PATH misses, observed states, ownership limits, VM clock conversion, timestamp, and formatting assertions passed.
`bash -n` parsed the LF-encoded captured input without executing it.
`python -B scripts/ci/check-doc-links.py` exited 1 with the same 223 existing reports, all in this changelog. Neither operational document is reported.
No recorded VM command, secret-file read, archive, data copy, application test, or reboot ran through these checks.

### 2026-11-17 01:22:34 +07:00 — Prepare the restricted Stage recovery procedure

The workstation query returned `2026-11-16 18:22:34 UTC`; UTC+7 gives this documentation timestamp.
The operator instructed recovery preparation. This is not a reboot instruction or permission for unchecked VM writes.

| File | Action | Change and reason |
| --- | --- | --- |
| `docs/operations/logs/2026-11-13-stage-kernel-session.md` | Update | Record 2 independent recovery reviews, the provisional recovery manifest, approval and encryption requirements, coordination drafts, official sources, and full proposed R02 input. Mark all 5 checks pending. Apply explicit local Docker socket selection and numeric ownership fields after review. |
| `docs/operations/stage-kernel-maintenance-plan.md` | Update | Add focused recovery preparation and acceptance requirements for configuration/secrets, fresh Stage database and object copies, encrypted off-host custody, isolated recovery verification, and console intervention. Prevent repeated general inventory and unauthorized tools, restores, or Data VM operations. |
| `docs/DOCUMENT_CHANGELOG.md` | Update | Record preparation, research limitations, and local validation. Preserve prior evidence and operator decisions. |

**Research:** Read the repository backup runbook without executing it. It targets the shared Data VM and is not an instruction for this Stage procedure.
Official Ubuntu, Docker, and PostgreSQL pages returned HTTP 200. GNU-hosted find documentation timed out.
Local ketch discovery printed its path, then timed out; no ketch MCP server is enabled. No tool installation or configuration changed.

**Not done:** No R02 output, fresh backup, encryption, off-host transfer, isolated restore, console verification, boot edit, or reboot is confirmed.
**Validation:** R02 guard, scope, metadata fields, numeric IDs, local Docker socket, label-only output, executable paths, version-only calls, pending states, timestamp, and direct formatting assertions passed.
`bash -n` parsed the LF-encoded block without executing it.
`python -B scripts/ci/check-doc-links.py` exited 1 with the same 223 existing reports, all in this changelog. Neither operational document is reported.
No proposed VM command, archive, dump, transfer, restore, application test, or reboot ran through these checks.

### 2026-11-17 01:08:53 +07:00 — Record Stage recovery decisions

The workstation query returned `2026-11-16 18:08:53 UTC`; UTC+7 gives this documentation timestamp.
The operator selected console standby, approved encrypted off-host storage, and a window after recovery readiness.
The operator also confirmed release `5158c7e222258c23edbeba5bcd3b7ae90e261351` as intended.

| File | Action | Change and reason |
| --- | --- | --- |
| `docs/operations/logs/2026-11-13-stage-kernel-session.md` | Update | Record all 4 answers and their limits. Close the release-intent question only. Keep named console standby, exact destination, storage controls, verified copies, and dated window pending. Do not infer execution or reboot approval from selections. |
| `docs/operations/stage-kernel-maintenance-plan.md` | Update | Reflect the selected recovery path and intended release. Set the next step to arranging standby and the approved storage path before reviewing restricted recovery-copy commands. |
| `docs/DOCUMENT_CHANGELOG.md` | Update | Record decisions and validation without changing historical evidence. |

**Not done:** No new VM output, backup creation, copy, console-access test, deployment, boot change, or reboot is supplied.
**Validation:** All 4 decision records, release identifier, remaining recovery conditions, timestamp, and direct file-formatting assertions passed.
`python -B scripts/ci/check-doc-links.py` exited 1 with the same 223 existing reports, all in this changelog.
Neither operational document has a reported broken local link or code path. No VM command or application test ran.

### 2026-11-17 01:01:34 +07:00 — Record Stage R01 output and prioritize recovery arrangements

The workstation query returned `2026-11-16 18:01:34 UTC`; UTC+7 gives this documentation timestamp.
R01 separately records VM UTC `2026-11-16 17:58:42`, equivalent to `2026-11-17 00:58:42 +07:00`.
Do not assign dates to older time-only prompts from this later observation.

| File | Action | Change and reason |
| --- | --- | --- |
| `docs/operations/logs/2026-11-13-stage-kernel-session.md` | Update | Preserve complete R01 input and output and mark Steps 1.29–1.34 observed. Record active regular swap, mode, ownership, allocation, package versions, snapshotter metadata, capacity, running kernel, and explicit VM date. Preserve the verifier warning without recommending swap repair. Record the updated safety review and pause generic diagnostics in favor of recovery coordination. |
| `docs/operations/stage-kernel-maintenance-plan.md` | Update | Replace the pending batch with observed results. Keep kernel 147 active and additional containerd storage unverified. Set the next checkpoint to console intervention, an approved off-host destination and verified copies, intended-release confirmation, and a new dated window. |
| `docs/DOCUMENT_CHANGELOG.md` | Update | Record this evidence update and validation. Preserve historical records. |

**Not done:** No backup creation, off-host copy, application deployment, swap-state change, mount operation, boot edit, or reboot is confirmed.
The operator ran the read-only batch. The assistant and subagents did not execute VM commands.

**Validation:** Exact R01 field, observed-state, arithmetic, capacity-row, VM time-conversion, timestamp, and direct file-formatting assertions passed.
`bash -n` parsed the captured batch using LF-encoded bytes. It did not execute it.
`python -B scripts/ci/check-doc-links.py` exited 1 with the same 223 existing reports, all in this changelog.
Neither operational document has a reported broken local link or code path. No recorded VM command, backup, application test, or build ran.

### 2026-11-17 00:52:51 +07:00 — Add the reviewed Stage read-only batch

The workstation query returned `2026-11-16 17:52:51 UTC`; UTC+7 gives this documentation timestamp.
The operator requested subagents and then requested more commands per round. No new VM output was supplied.

| File | Action | Change and reason |
| --- | --- | --- |
| `docs/operations/logs/2026-11-13-stage-kernel-session.md` | Update | Record both independent reviews and the operator request for read-only batching. Add the complete proposed R01 block for Steps 1.29–1.34. Include swap display and status, file allocation metadata, package versions, selected Docker details, disk capacity, kernel, and UTC time. Mark every result pending. Record authoritative source links and scope limitations. |
| `docs/operations/stage-kernel-maintenance-plan.md` | Update | Replace the single pending swap query with the reviewed batch checkpoint. Keep writes subject to separate review. Focus remaining work on material dependencies and recovery gates rather than repeated mount or optional service checks. Preserve the unresolved warning and backup/console conditions. |
| `docs/DOCUMENT_CHANGELOG.md` | Update | Record this workflow update and validation. Preserve historical records. |

**Review:** The swap reviewer confirms display-only inspection and recommends disabling errexit only inside the subshell for independent queries.
The safety reviewer keeps console intervention, verified off-host recovery copies, and intended-release confirmation as primary reboot gates.
The upstream swap-warning finding does not establish the installed Ubuntu implementation or a valid active swap file.

**Not done:** R01 has no output yet. No VM command, repair, backup, deployment, boot edit, or reboot ran through the assistant or subagents.

**Validation:** Batch arguments, command scope, immediate swap-command status, all 6 pending steps, timestamp, and direct file-formatting assertions passed.
An initial Windows text-mode stdin check introduced carriage returns. Passing UTF-8 bytes with LF newlines corrected the test without changing the batch.
`bash -n` parsed the complete block. It did not execute the block or query Stage.
`python -B scripts/ci/check-doc-links.py` exited 1 with the same 223 existing reports, all in this changelog.
Neither operational document has a reported broken local link or code path. No VM query, operational change, or application test ran.

### 2026-11-17 00:45:06 +07:00 — Record the Stage fstab verifier warning

The workstation query returned `2026-11-16 17:45:06 UTC`; UTC+7 gives this documentation timestamp.
The supplied VM prompts contain no calendar date. The operator supplied no password characters or command exit status.

| File | Action | Change and reason |
| --- | --- | --- |
| `docs/operations/logs/2026-11-13-stage-kernel-session.md` | Update | Preserve complete Step 1.28 input and output: 0 parse errors, 0 errors, and 1 warning for the swap source. Do not classify the result as clean or select a repair. Add Step 1.29 as a display-only active-swap query, with its official source. Keep the warning and recovery gates open. |
| `docs/operations/stage-kernel-maintenance-plan.md` | Update | Record the warning and distinguish supported file-backed swap from proven validity or activation. Set the next checkpoint to active-swap display. Prohibit activation, recreation, and configuration changes during this read-only investigation. |
| `docs/DOCUMENT_CHANGELOG.md` | Update | Record this evidence update and validation. Preserve historical records. |

**Not done:** Step 1.29 has no output yet. No cause or repair is confirmed. No swap-state change, mount operation, configuration edit, service restart, or reboot is shown.

**Validation:** Exact warning, summary, prompt-time, pending-state, timestamp, and direct file-formatting assertions passed.
The next command contains only display-mode arguments. `bash -n` parsed it without executing it.
`python -B scripts/ci/check-doc-links.py` exited 1 with the same 223 existing reports, all in this changelog.
Neither operational document has a reported broken local link or code path. No recorded VM command, application test, or build ran.

### 2026-11-17 00:38:34 +07:00 — Record loaded Stage mount-unit dependencies

The workstation query returned `2026-11-16 17:38:34 UTC`; UTC+7 gives this documentation timestamp.
The VM prompt times contain no calendar date and do not establish command duration.

| File | Action | Change and reason |
| --- | --- | --- |
| `docs/operations/logs/2026-11-13-stage-kernel-session.md` | Update | Preserve complete Step 1.27 input and output, including long dependency lists and escaped unit names. Record active root and boot mounts generated from fstab, local-fs.target requirements, and no loaded drop-ins. Distinguish configured filesystem-check dependencies from completed checks. Add Step 1.28 for non-verbose fstab verification with its official source. Update gates and next actions. |
| `docs/operations/stage-kernel-maintenance-plan.md` | Update | Mark selected mount-unit inspection complete. Keep other mount activation paths and recovery gaps open. Set the next checkpoint to fstab parsability and usability, without claiming filesystem integrity or successful boot. |
| `docs/DOCUMENT_CHANGELOG.md` | Update | Record this evidence update and validation. Preserve historical records. |

**Not done:** Step 1.28 has no result yet. No mount operation, systemd reload, filesystem repair, service restart, boot edit, or reboot is shown.

**Validation:** Assertions passed for all 3 raw unit blocks, mount states, generated fragments, sources, empty drop-ins, and selected dependencies.
The initial test parser consumed multiple blocks as an identifier. A line-based parser corrected the test without changing evidence.
Escaped unit-name, prompt-time, pending-state, timestamp, and direct file-formatting checks passed.
`bash -n` parsed the proposed fstab verifier without executing it.
`python -B scripts/ci/check-doc-links.py` exited 1 with the same 223 existing reports, all in this changelog.
Neither operational document has a reported broken local link or code path. No recorded VM command, application test, or build ran.

### 2026-11-17 00:14:01 +07:00 — Record the Stage device-alias agreement

The workstation query returned `2026-11-16 17:14:01 UTC`; UTC+7 gives this documentation timestamp.
The supplied VM prompt times do not establish a calendar date or execution duration.

| File | Action | Change and reason |
| --- | --- | --- |
| `docs/operations/logs/2026-11-13-stage-kernel-session.md` | Update | Preserve complete Step 1.26 input and output. Record matching root paths at /dev/dm-0 and boot paths at /dev/sda2, without claiming boot readiness. Add Step 1.27 for loaded mount-unit and local-filesystem-target properties, with its official source. Update gates and next actions. |
| `docs/operations/stage-kernel-maintenance-plan.md` | Update | Mark the device-alias comparison complete. Keep boot options, other mount activation paths, storage, and recovery checks open. Set the next checkpoint to selected systemd mount-unit properties without exposing mount options. |
| `docs/DOCUMENT_CHANGELOG.md` | Update | Record this evidence update and validation. Preserve historical records. |

**Not done:** Step 1.27 has no result yet. No device-link change, mount operation, fstab edit, swap activation, service restart, or reboot is shown.

**Validation:** Exact resolved-path, prompt-time, pending-state, timestamp, and direct file-formatting assertions passed.
The next-command check passed for all 3 unit arguments, the protective double dash, and 11 selected properties.
`bash -n` parsed the proposed systemctl query without executing it.
`python -B scripts/ci/check-doc-links.py` exited 1 with the same 223 existing reports, all in this changelog.
Neither operational document has a reported broken local link or code path. No recorded VM command, application test, or build ran.

### 2026-11-17 00:03:41 +07:00 — Record the Stage configured filesystem entries

The workstation query returned `2026-11-16 17:03:41 UTC`; UTC+7 gives the next calendar date shown above.
This does not establish a date or clock change for the VM prompt times.

| File | Action | Change and reason |
| --- | --- | --- |
| `docs/operations/logs/2026-11-13-stage-kernel-session.md` | Update | Preserve complete Step 1.25 input and output, including the wrapped heading and explicit source paths. Record root ext4, boot ext4, and swap entries without claiming successful source resolution or swap activation. Add Step 1.26 for read-only alias comparison, with its official source. Update gates and next actions. |
| `docs/operations/stage-kernel-maintenance-plan.md` | Update | Mark the fstab inventory complete. Keep boot options and independent mount units unverified. Add comparison of configured aliases with current root and boot source paths before boot preparation. |
| `docs/DOCUMENT_CHANGELOG.md` | Update | Record this evidence update and validation. Preserve historical records. |

**Not done:** Step 1.26 has no output yet. No fstab edit, symlink change, mount operation, swap activation, service restart, or reboot is shown.

**Validation:** Exact fstab rows, prompt times, 4 proposed inputs, pending-state, UTC+7 rollover, timestamp, and direct file-formatting checks passed.
Two initial argument assertions mishandled continuation newlines. Corrected normalization passed without changing the recorded command.
`bash -n` parsed the proposed device-link query without executing it.
`python -B scripts/ci/check-doc-links.py` exited 1 with the same 223 existing reports, all in this changelog.
Neither operational document has a reported broken local link or code path. No recorded VM command, application test, or build ran.

### 2026-11-16 23:59:21 +07:00 — Record the Stage current mount inventory

The workstation query returned `2026-11-16 16:59:21 UTC`; UTC+7 gives this documentation timestamp.
The VM prompt times contain no calendar date. They do not establish command duration.

| File | Action | Change and reason |
| --- | --- | --- |
| `docs/operations/logs/2026-11-13-stage-kernel-session.md` | Update | Preserve complete Step 1.24 input and all 28 mount rows. Record root and boot ext4 mounts, 3 Docker overlays, and host-namespace limitations. Record no separate mounts under inspected application paths or at the conventional containerd directory. Keep actual containerd data paths unverified. Add Step 1.25 for configured fstab entries without option fields. |
| `docs/operations/stage-kernel-maintenance-plan.md` | Update | Mark the current mount inventory complete. Distinguish host mounts, container mounts, storage directories, and boot configuration. Set the next checkpoint to fstab entries, without implying full validation. |
| `docs/DOCUMENT_CHANGELOG.md` | Update | Record this evidence update and validation. Preserve historical records. |

**Not done:** Step 1.25 has no output yet. Boot options, independent mount units, and additional containerd storage remain unchecked.
No mount change, repair, storage migration, service restart, boot edit, or reboot is shown.

**Validation:** Assertions passed for all 28 mount rows, root and boot devices, 3 overlays, 3 network namespaces, and both binfmt_misc rows.
Prompt-time, pending-state, timestamp, and direct file-formatting checks passed.
`bash -n` parsed the proposed fstab query without executing it.
`python -B scripts/ci/check-doc-links.py` exited 1 with the same 223 existing reports, all in this changelog.
Neither operational document has a reported broken local link or code path. No recorded VM command, application test, or build ran.

### 2026-11-16 23:50:33 +07:00 — Record the Stage Docker-root backing filesystem

The workstation query returned `2026-11-16 16:50:33 UTC`; UTC+7 gives this documentation timestamp.
The VM prompt times lack a calendar date and do not establish command duration.

| File | Action | Change and reason |
| --- | --- | --- |
| `docs/operations/logs/2026-11-13-stage-kernel-session.md` | Update | Preserve complete Step 1.23 input and output, including the wrapped heading. Record the root ext4 mount and source device. Keep boot configuration, application submounts, and additional containerd storage unverified. Add Step 1.24 for the full current mount inventory, with its official source. |
| `docs/operations/stage-kernel-maintenance-plan.md` | Update | Mark the Docker-root filesystem query complete. Do not require a dedicated Docker mount or imply filesystem integrity. Set the next checkpoint to the current mount list, without options or file contents. |
| `docs/DOCUMENT_CHANGELOG.md` | Update | Record this evidence update and validation. Preserve historical records. |

**Not done:** Step 1.24 has no output yet. Boot configuration remains unchecked. No mount change, storage migration, service restart, or reboot is shown.

**Validation:** Exact raw output, wrapped heading, prompt-time, pending-state, timestamp, and direct file-formatting assertions passed.
`bash -n` parsed the proposed mount-list query without executing it.
`python -B scripts/ci/check-doc-links.py` exited 1 with the same 223 existing reports, all in this changelog.
Neither operational document has a reported broken local link or code path. No recorded VM command, application test, or build ran.

### 2026-11-16 23:42:29 +07:00 — Record the Stage Docker storage report

The workstation date query printed `2026-11-16 16:42:29 UTC`, then its tool invocation reported a timeout.
UTC+7 gives the documentation timestamp above. The VM prompts supply times only, not a calendar date.

| File | Action | Change and reason |
| --- | --- | --- |
| `docs/operations/logs/2026-11-13-stage-kernel-session.md` | Update | Preserve the complete Step 1.22 command and output. Record DockerRootDir=/var/lib/docker and StorageDriver=overlayfs exactly. Keep the full storage-layout and boot-availability checks open. Add Step 1.23 as a kernel mount-table query with its official source. Update current gates and next actions. |
| `docs/operations/stage-kernel-maintenance-plan.md` | Update | Mark Step 1.22 complete and set the next checkpoint to the current Docker-root backing filesystem. Distinguish current mounts from boot configuration. Do not require a dedicated Docker mount or assume all containerd data resides under the Docker root. |
| `docs/DOCUMENT_CHANGELOG.md` | Update | Record this evidence update and validation. Preserve historical records. |

**Not done:** No backing-filesystem result is available yet. No Stage storage change, service restart, boot edit, or reboot is shown.

**Validation:** Exact-record assertions passed for the Docker root, driver, and prompt times.
Pending-state, timestamp, whitespace, newline, NUL-byte, and code-fence checks passed for all 3 files.
`bash -n` parsed the proposed findmnt query without executing it.
`python -B scripts/ci/check-doc-links.py` exited 1 with the same 223 existing reports, all in this changelog.
Neither operational document has a reported broken local link or code path. No recorded VM command, application test, or build ran.

### 2026-11-16 23:37:28 +07:00 — Record the refreshed Stage container baseline

The workstation UTC query returned `2026-11-16 16:37:28 UTC`; UTC+7 gives this documentation timestamp.
The supplied VM prompts show times only. Docker metadata explicitly reports creation and start dates on 2026-11-14.

| File | Action | Change and reason |
| --- | --- | --- |
| `docs/operations/logs/2026-11-13-stage-kernel-session.md` | Update | Preserve complete Step 1.21 input and output, image references and IDs, UTC creation and start values, health, policies, and mount destinations. Record changed backend and frontend images and unchanged Kong image. Keep intended-release and loaded-configuration checks open. Add the proposed Step 1.22 storage-location query and its official source. |
| `docs/operations/stage-kernel-maintenance-plan.md` | Update | Refresh the current container table and image baseline. Replace the pending container query with its observed result. Set the next checkpoint to Docker storage location, without assuming the default directory or complete containerd storage layout. |
| `docs/DOCUMENT_CHANGELOG.md` | Update | Record this evidence update and validation. Preserve historical records. |

**Not established:** Creation dates do not prove a VM reboot or deployment actor. The intended release and exact loaded Kong configuration remain unverified.
No Stage write, service restart, or reboot is shown. Step 1.22 has no output yet.

**Validation:** Exact-record assertions passed for the 3 container states, full image references and IDs, UTC times, and 4 mounts.
Pending-state, timestamp, whitespace, newline, NUL-byte, and code-fence checks passed for all 3 files.
`bash -n` parsed the proposed command without executing it. No Docker daemon was queried by these local checks.
`python -B scripts/ci/check-doc-links.py` exited 1 with the same 223 existing reports, all in this changelog.
Neither operational document has a reported broken local link or code path. No recorded VM command, application test, or build ran.

### 2026-11-16 23:32:59 +07:00 — Record source-path metadata and the changed Stage release target

The workstation UTC query returned `2026-11-16 16:32:59 UTC`; UTC+7 gives this documentation timestamp.
The supplied VM prompts show `16:23:19` and `16:31:33` without a calendar date.

| File | Action | Change and reason |
| --- | --- | --- |
| `docs/operations/logs/2026-11-13-stage-kernel-session.md` | Update | Preserve complete Step 1.20 input and output, including ownership, modes, and symlink traversal. Record that current now resolves to release 5158c7e2 instead of earlier 9bb84998. Mark earlier container health and image evidence as requiring refresh. Add Step 1.21 as a selected, read-only Docker query with its official source. Update current gates and next actions. |
| `docs/operations/stage-kernel-maintenance-plan.md` | Update | Mark the path check complete. Record the release-target difference and permission metadata without claiming container access or boot availability. Add the container-baseline refresh before boot preparation. Keep recovery and storage checks open. |
| `docs/DOCUMENT_CHANGELOG.md` | Update | Record the evidence update and validation. Preserve earlier history. |

**Not established:** The release-change actor, cause, time, and running container release remain unverified.
Do not attribute the path change to the read-only commands. Do not repoint current or restart healthy services.
No VM write or reboot is shown. Step 1.21 has no result yet.

**Validation:** Raw-record assertions passed for all 4 paths, the full release target, modes, owners, and prompt times.
Pending-state, timestamp, whitespace, newline, NUL-byte, and code-fence checks passed for all 3 files.
`bash -n` parsed the next command without executing it. The Go template was not tested against a Docker daemon.
`python -B scripts/ci/check-doc-links.py` exited 1 with the same 223 existing reports, all in this changelog.
Neither operational document has a reported broken local link or code path. No recorded VM command, build, or application test ran.

### 2026-11-16 23:24:40 +07:00 — Record Stage Docker dependency output and propose the path check

The timestamp comes from the workstation clock converted to UTC+7. The supplied VM prompts contain no calendar date.

| File | Action | Change and reason |
| --- | --- | --- |
| `docs/operations/logs/2026-11-13-stage-kernel-session.md` | Update | Record the complete Step 1.19 input and output. Replace its pending state with observed unit properties. Record no loaded drop-ins and the remaining storage limitations. Add Step 1.20 as a proposed metadata-only query, with its official source. Update the current gates and next actions. |
| `docs/operations/stage-kernel-maintenance-plan.md` | Update | Replace the pending dependency checkpoint with its observed result. Set the next checkpoint to path metadata. Keep the backing-storage, host-startup, backup, and console checks open. |
| `docs/DOCUMENT_CHANGELOG.md` | Update | Record this update. Preserve earlier history and its original timestamps. |

**Not done:** The operator ran a read-only unit query. No supplied output confirms any service change, boot edit, or reboot.
The path query has no output yet. No VM command ran through the assistant's tools.

**Validation:** Raw unit-property, prompt-time, timestamp, whitespace, newline, and code-fence assertions passed.
An initial assertion also counted explanatory prose; narrowing it to the raw output corrected the test.
`bash -n` parsed the next command without executing it.
`python -B scripts/ci/check-doc-links.py` exited 1 with the same 223 existing reports, all in this changelog.
Neither operational document has a reported broken local link or code path. No recorded VM command ran through these checks.

### 2026-11-16 23:09:19 +07:00 — Complete the Stage evidence record and correct the reboot plan

The timestamp comes from a workstation UTC query converted to UTC+7 at the start of this update.
It is not a reconstructed VM event time. Recent VM prompts provide time only, not a full date.
Earlier entries and their original timestamps remain unchanged.

| File | Action | Change and reason |
| --- | --- | --- |
| `docs/operations/logs/2026-11-13-stage-kernel-session.md` | Update | Preserve full available input and output for Steps 1.10–1.13, 1.15, 1.16, and the latest container inspection, Step 1.18. Record the pending Docker dependency query as Step 1.19. Add the operator decisions, web-verification sources, withdrawn backup suggestions, conditional manual recovery commands, and the current proposed reboot sequence. Add explicit corrections without deleting historical observations. Replace stale gate states with evidence-based states. |
| `docs/operations/stage-kernel-maintenance-plan.md` | Update | Record installed kernel 149, current container health, and all 4 bind-mount source paths. Replace the obsolete installation phase with the proposed installed-kernel test. Document the limits of one-time selection and panic recovery. Add conditional starts for existing containers and the pending startup checks. Mark console and backup recovery gaps explicitly. |
| `docs/DOCUMENT_CHANGELOG.md` | Update | Record this documentation update and its validation results. |

**Corrections:** The service table has 28 rows: 21 enabled, 6 static, and 1 disabled.
Enabled status is not proof of successful boot. Static and disabled units need activation-path checks.
Stored next_entry does not prove that boot-time GRUB can clear it. A failed clear can repeat the test kernel.
A userspace panic sysctl alone does not protect earlier panics. The test plan must review the kernel command-line parameter.
Repository scripts do not prove backup execution or host startup configuration. Prompt times do not prove a clock fault.
The supplement also corrects the directory-count, deployment-actor, rollback, archive-permission, and deletion claims.

**Validation:** Before and after editing, `python -B scripts/ci/check-doc-links.py` exited 1 with 223 existing dead-link reports.
All reports refer to older entries in this changelog. Neither operational document has reported broken local links or code paths.
The full checker remains failed. It does not validate external websites.
Local assertions passed for the 28 service rows, 4 mount sources, raw prompt times, pending result, correction IDs, and document timestamps.
The assertions also passed the NUL-byte and code-fence checks. `bash -n` parsed 26 Bash blocks without executing their commands.
`git diff --check` exited 0, but all 3 documents are untracked, so that command does not validate their contents.
Separate direct file checks passed: no trailing whitespace, and each file ends with a newline.
No application tests, build, live service test, or reboot ran. No document was staged or committed.

**Not done:** No VM command ran during this documentation update. No supplied result confirms a backup copy, boot change, service start, or reboot.
No application code, Production service, or Data VM configuration changed. No commit, push, or deployment ran.

### 2026-11-13 17:03:00 +07:00 — Nhật ký phiên bảo trì kernel Stage: hoàn tất hiện trạng pha 1, đóng cổng boot

Timestamp lấy theo đồng hồ máy Stage (UTC) rồi đổi sang +07:00: nhắc lệnh cuối đọc được là `09:59:52` UTC = `16:59:52 +07:00`. Đồng hồ máy trạm lệch máy chủ nên không dùng đồng hồ máy trạm.

| File | Thao tác | Nội dung/lý do |
| --- | --- | --- |
| `docs/operations/logs/2026-11-13-stage-kernel-session.md` | Tạo + cập nhật | Nhật ký từng bước của phiên trên máy Stage: lệnh đã gõ, thời gian theo đồng hồ máy chủ, kết quả rút gọn, phát hiện, và hai lỗi do chính tôi sửa (một `head -n 30` cắt danh sách dịch vụ, một mẫu `awk` bỏ sót các `menuentry` thụt đầu dòng). Bổ sung Step 1.6→1.12: chế độ boot, gói chờ reboot, hành vi `unattended-upgrades` + needrestart, danh sách 20 dịch vụ bị tự khởi động lại lúc 06:35 UTC, hiện trạng 3 container (digest, `restart=unless-stopped`, giờ khởi động 08:02 UTC), `docker`/`containerd` đều `enabled`, cổng mạng đang listen, layout `/opt/evolution-ptsc` (49 release, `current` → `9bb84998`, 49 `deploy-backups`), và 3 bản `db-backups` mới nhất 09/11. Bảng cổng pha 2 cập nhật trạng thái từng dòng. Lý do ghi chi tiết: máy không có tài liệu bàn giao, nên nhật ký này là hiện trạng gốc để đối chiếu sau reboot. Không ghi mật khẩu, token hay giá trị `.env`. |
| `docs/DOCUMENT_CHANGELOG.md` | Cập nhật | Mục này, theo quy ước tự ghi. |

**Kiểm tra:** Mọi tuyên bố về hành vi hệ thống đều kèm nguồn đã đọc trực tiếp trong phiên này — Ubuntu 24.04 `README.Ubuntu` của gói `needrestart` trên máy, bài Ubuntu Foundations về needrestart 24.04, `man systemctl`/`readlink` bản noble, trang `docker inspect` và trang restart policy của Docker, sổ tay GNU GRUB mục *Simple configuration* (`GRUB_TIMEOUT=0` → “boot immediately without displaying the menu”; `STYLE=hidden` → chỉ hiện menu nếu nhấn ESC/F4 hoặc giữ SHIFT trong khoảng timeout). Thứ tự boot đã **chứng minh bằng file**: `grub.cfg` dòng 156 (`Ubuntu`) có dòng kernel 170 là `/vmlinuz-6.8.0-149-generic`; kernel dự phòng `147` ở dòng 211, kèm recovery mode dòng 230. **Chưa** chạy lệnh ghi nào trên máy chủ; **chưa** reboot.

**Còn mở:** quyền vào console VM; backup DB nằm ngoài máy app (bản mới nhất trên máy là 4 ngày tuổi, đặt ngay trên máy app); backup đối tượng MinIO; thông báo người dùng; và hai quyết định dạng ghi trước reboot (làm menu boot hiện ra, `apt-mark hold` kernel `147`). Một dòng `UEFI Firmware Settings` trong `grub.cfg` (dòng 272) chưa khớp kết luận boot BIOS ở Step 1.6 — để nguyên, đo ở Step 1.13, không suy đoán nguyên nhân.

**Không đổi:** không cài đặt, không cấu hình lại, không khởi động lại dịch vụ, không đụng máy Production/Data.

### 2026-11-13 14:30:08 +07:00 — Pull `main` 4f12c89a → 97fa6232; bổ sung layout deploy vào runbook kernel

| File | Thao tác | Nội dung/lý do |
| --- | --- | --- |
| cả repo | Pull | `git fetch` + `git merge --ff-only origin/main`: `main` từ `4f12c89a` (02/11) lên `97fa6232` — **152 commit** (thư thường xanh, phụ lục khen thưởng, đồng tác giả, phân quyền, 4 migration mới `005`→`008`). Trước khi pull đã `git stash` 3 file đang sửa dở (`.gitignore`, `AGENTS.md`, `docs/README.md`) rồi `git stash pop` — áp lại sạch, **không mất nội dung**; bản phòng ngữ được lưu ở `~/sti-local-doc-edits-20261113-142351.patch` (ngoài repo). |
| `docs/operations/stage-kernel-maintenance-plan.md` | Cập nhật | Thêm mục **Phase 2 → Deployment layout on the app VM**: từ bản pull này, repo đã chứa agent deploy thật của máy Stage (`infra/vm-agents/stage/sti-stage-deploy`, cài tại `/usr/local/sbin/`). Runbook bổ sung lệnh đọc layout `/opt/evolution-ptsc` (`current`, `releases`, `runtime/uat/runtime.env`, `docker-compose.override.yml`, `deploy-backups`), lệnh `docker compose` **đúng cách agent gọi** (project `uat`, `--env-file`, hai `-f`) thay cho lối tắt dễ sinh project trùng, cùng hai sự thật phải ghi vào nhật ký: hostname kỳ vọng `sti-stage` và registry nội bộ `sti-registry.ptsc.com.vn:5050`. Cập nhật Phụ lục B cho phù hợp. |
| `docs/DOCUMENT_CHANGELOG.md` | Cập nhật | Mục này, theo quy ước tự ghi. |

**Kiểm tra:** `git status` sau pop chỉ còn đúng 3 file sửa dở + 3 mục untracked của tài liệu (`docs/DOCUMENT_CHANGELOG.md`, `docs/operations/stage-kernel-maintenance-plan.md`, `docs/security/vtti/`); `git log -1` = `97fa6232`, `main` = `origin/main`. 11 đường dẫn trong Phụ lục B của runbook đều tồn tại sau pull. **Chưa** chạy test/build/typecheck của đợt code mới; **chưa** đối chiếu `alembic current` của DB Stage với head `008`; **chưa** chạy lệnh nào trên máy chủ.

**Không đổi:** không commit, không push, không deploy; không đụng máy chủ nào. `git stash@{0}` ("pre-pull: …", do tool auto-sync tạo trước đó) giữ nguyên, không xóa.

### 2026-11-13 14:16:34 +07:00 — Runbook bảo trì kernel máy Stage (CVE-2026-98432)

| File | Thao tác | Nội dung/lý do |
| --- | --- | --- |
| `docs/operations/stage-kernel-maintenance-plan.md` | Created | Runbook 5 pha cho việc cập nhật kernel trên máy Stage (`192.168.23.222`, tài khoản SSH `sti-admin-01`): thu thập hiện trạng bằng lệnh chỉ đọc → cổng phục hồi → chỉ cài kernel → reboot và hồi phục dịch vụ → kiểm chứng sẵn sàng. Lý do: đội DevOps cũ rời đi, không để lại tài liệu bàn giao về những gì đang chạy trên máy và cách khởi động lại an toàn, trong khi kernel Stage `6.8.0-147-generic` còn lỗ hổng CVE-2026-98432 (bản vá GA 24.04: `6.8.0-149.149`). File ghi rõ ranh giới: chỉ Stage, không đụng Production/Data VM; không `compose down`/`up` tuỳ tiện; không gộp bảo trì kernel với deploy/migrate/seed; `/health` công khai ở Stage là phản hồi tĩnh của frontend nên không chứng minh được DB. Phụ lục A là bảng nhật ký điền tay (hiện trạng trước, mốc lúc thay đổi, người ký) để audit sau; Phụ lục B-C liệt kê căn cứ trong repo và nguồn Ubuntu/Launchpad. Không ghi mật khẩu hay credential nào vào file. |
| `docs/DOCUMENT_CHANGELOG.md` | Cập nhật | Mục này, theo quy ước tự ghi. |

**Kiểm tra:** `python scripts/ci/check-doc-links.py` → file mới **không** có link hay đường dẫn code hỏng; script vẫn thoát 1 vì **223 link chết có sẵn trong chính `docs/DOCUMENT_CHANGELOG.md`** (các mục cũ dẫn file video/artifact và `.llm-wiki/` đã không còn) — chưa sửa vì nằm ngoài phạm vi yêu cầu. `python scripts/ci/check-md-line-width.py` đỏ sẵn ở `AGENTS.md` (1 dòng 373 ký tự, 4244 từ > trần 4200) từ trước, không do đợt này.

**Chưa hoàn tất:** chưa chạy lệnh nào trên máy Stage; chưa xác minh quyền vào console, vị trí/độ tươi bản sao backup DB và tệp đính kèm; chưa cài hay reboot gì. Mọi khẳng định về trạng thái máy trong runbook đều đánh dấu CHƯA XÁC MINH.

**Không đổi:** không sửa code ứng dụng, không đổi cấu hình hạ tầng, không đụng máy chủ; chưa commit, chưa push.

### 2026-11-06 13:41:48 +07:00 — Xuất bản Word tiếng Việt theo bố cục PDF VTI

| File | Thao tác | Nội dung/lý do |
| --- | --- | --- |
| `docs/security/vtti/VTI-2026-0709-cve-2026-98432-vi.docx` | Created | Bản Word tiếng Việt theo bố cục tệp PDF VTI_2026_0709: dải tiêu đề, bảng thông tin bản tin, 8 mục giữ theo khuyến cáo gốc (mô tả, lịch sử cảnh báo, căn cứ đánh giá, thông tin chi tiết 8 bước, so sánh bản vá, kịch bản tấn công, điều kiện khai thác, khuyến nghị, dấu hiệu nhận biết), 3 hình ảnh gốc, footer `TLP:GREEN` kèm số trang. Tiêu đề trang 1 ghi rõ đây là bản tái bản phục vụ nội bộ PTSC, không phải văn bản gốc do VTI phát hành. Ngoài ra, mục 9 của file Word là ghi chú xác minh của PTSC, tách riêng khỏi khuyến cáo VTI: Ubuntu Critical 9.8, lỗ hổng không đặc thù MPTCP, gói `-proposed` của Jammy/Noble, `linux-hwe-6.8` đang trong diện xử lý, tên trong commit gốc là `BPF_SK_REUSEPORT_SELECT_OR_MIGRATE` (khác cách viết `..._OF_MIGRATE` trong khuyến cáo), vấn đề CALIPSO riêng trên IPv6, trạng thái máy chủ PTSC CHƯA XÁC ĐỊNH, kèm 4 việc cần làm. |
| `docs/DOCUMENT_CHANGELOG.md` | Cập nhật | Mục này, theo quy ước tự ghi. |

**Đính chính số liệu của mục 2026-11-05 11:56:30:** chạy lại `pdftotext -enc UTF-8` trên `VTI_2026_0709.pdf` cho kết quả 10 072 **byte**, 8 148 **ký tự**, 5 ký tự sang trang; văn bản trích xuất mang số trang 1–5. Vì vậy con số «6 pages, 10,072 characters» ở mục cũ chưa đúng: 10 072 là số byte, số ký tự là 8 148, và PDF có 5 trang. Mục cũ giữ nguyên để bảo toàn lịch sử; dòng này là mục đính chính.

**Cách dựng file:** chạy `uv run --no-project --with python-docx <script>` với script đặt ngoài repo (`%TEMP%\build_vti_docx.py`). `uv` tải `python-docx` và `lxml` vào cache của uv; không thêm dependency, không đổi `pyproject.toml` hay `uv.lock` của repo.

**Kiểm tra file Word:** zip hợp lệ, 21 phần tử, 3 ảnh nhúng (`word/media/image1..3.png`); đọc lại bằng python-docx cho 80 đoạn, 6 bảng (số dòng 8/2/9/9/4/8), 9 016 ký tự; các nội dung then chốt đều có mặt (mã khuyến cáo, CVE, commit, mức Trung bình của VTI, Critical 9.8, `5.15.0-203.213`, `6.8.0-149.149`, `6.8.0-149.149~22.04.1`, Chụa XÁC ĐịNH, cách viết BPF của cả hai bên); không còn ký tự CJK, không có đoạn báo thiếu hình.

**Không đổi:** chưa chạy lệnh nào trên máy chủ; chưa gửi tài liệu cho VTI hay bên ngoài; không sửa code ứng dụng, không đổi cấu hình; chưa commit, chưa push.

### 2026-11-05 15:54:12 +07:00 — Liên kết chéo giữa kế hoạch và văn bản đề nghị VTI

| File | Thao tác | Nội dung/lý do |
| --- | --- | --- |
| `docs/security/vtti/VTI-2026-0709-mitigation-plan.md` | Cập nhật | Thêm hạng mục mở «gửi văn bản đề nghị cho Viettel Threat Intelligence sau khi người có thẩm quyền phê duyệt» ở mục 10; mục 11 ghi rõ văn bản gửi ngoài nằm ở `VTI-2026-0709-assistance-request.md`, đoạn ngắn chỉ dùng để trình nội bộ. |
| `docs/security/vtti/VTI-2026-0709-assistance-request.md` | Cập nhật | Bổ sung dòng «Revised after verification 2026-11-05 15:48:45 +07:00» để tiêu đề phản ánh đủ hai lượt rà soát. |
| `docs/DOCUMENT_CHANGELOG.md` | Cập nhật | Mục này, theo quy ước tự ghi. |

**Kiểm tra:** 15 liên kết tài liệu tương đối trong 5 file ở `docs/security/vtti/` đều phân giải; không có CR/NUL, không có ký tự CJK; 4/5 file giữ nguyên cờ «chưa xác định / chưa xác minh» cho trạng thái máy chủ (`research-mitigations.md` không cần cờ này).

**Còn một nghi vấn chưa sửa:** mục 11:56:30 ghi «6 pages, 10,072 characters» cho file PDF gốc, trong khi lần trích xuất trước ghi 10 072 **byte** và 5 ký tự sang trang. Cần chạy `pdfinfo` hoặc `pdftotext` trên `VTI_2026_0709.pdf` để xác nhận số trang và độ dài văn bản trước khi ghi số liệu mới; chưa chạy lệnh đó nên chưa sửa.

**Không đổi:** chưa chạy lệnh nào trên máy chủ; chưa gửi tài liệu cho VTI hay bên ngoài; không sửa code ứng dụng, không đổi cấu hình; chưa commit, chưa push.

### 2026-11-05 15:48:45 +07:00 — Rà soát xác minh lần hai với các sửa đổi

| File | Thao tác | Nội dung/lý do |
| --- | --- | --- |
| `docs/security/vtti/VTI-2026-0709-assistance-request.md` | Cập nhật | Đổi «hệ thống không có phương án tính sẵn sàng cao» thành «hệ thống không bảo đảm tính sẵn sàng cao (high availability)» cho đúng ngữ pháp tiếng Việt. |
| `docs/DOCUMENT_CHANGELOG.md` | Cập nhật | Ghi lại hai chỗ thiếu chính xác của mục 15:45:30: số dòng chứa mã lệnh bị cấm là 5 (4 ở kế hoạch, 1 ở `research-mitigations.md`), không phải 4, và cả năm dòng đều là câu cấm nằm ngoài khối `bash`; thuật ngữ `tính sẵn sàng cao` đã có từ trước ở dạng phủ định. Mục 15:45:30 giữ nguyên để bảo toàn lịch sử; mục này là mục sửa lỗi. |

**Kết quả rà soát xác minh:** 12/14 mục xác nhận đã sửa. Một mục là dương tính giả: thuật ngữ `tính sẵn sàng cao` đã có sẵn ở dạng phủ định, nên chỉ chỉnh lại câu; `mirror`, `production`, `kernel` vẫn còn trong các câu trích dẫn hoặc tên lệnh và được giữ nguyên. Một mục bị loại: dòng tự ghi `docs/DOCUMENT_CHANGELOG.md` nằm trong chính mục thay đổi, đúng quy ước ở dòng 11 của changelog (cấm tạo mục riêng chỉ để ghi việc thêm mục); dòng này cũng đã xuất hiện ở các mục cũ nên giữ lại.

**Không đổi:** không sửa code ứng dụng, không đổi cấu hình; chưa chạy lệnh nào trên máy chủ; chưa gửi tài liệu cho VTI hay bên ngoài; chưa commit, chưa push. Kiểm tra lại sau sửa đổi: 14 liên kết tài liệu tương đối vẫn phân giải, không còn ký tự CJK, không có CR/NUL, luật nftables vẫn chỉ có một bản.

### 2026-11-05 15:45:30 +07:00 — Sửa văn bản đề nghị VTI sau ba lượt rà soát

| File | Thao tác | Nội dung/lý do |
| --- | --- | --- |
| `docs/security/vtti/VTI-2026-0709-assistance-request.md` | Cập nhật | Sửa lỗi phân loại gói vá: tách `linux-hwe-6.8` `6.8.0-149.149~22.04.1` khỏi nhóm `-proposed` vì Ubuntu chỉ ghi nhận `Vulnerable work in progress`; bổ sung ba trạng thái (kho `-proposed` / kênh cập nhật chuẩn / được phép cài cho production). Đổi mô hình kiến trúc sang «theo tài liệu thiết kế, chưa kiểm chứng»; bỏ các khẳng định trạng thái thật (dùng chung máy chủ dữ liệu, không có tính sẵn sàng cao, tạm hoãn công bố Internet). Đổi mục 3.2 sang hỏi VTI về trạng thái phát hành và cách cập nhật được hỗ trợ; PTSC tự xác minh máy chủ phản chiếu nội bộ. Bổ sung máy chủ proxy vào và máy chủ DevOps vào phạm vi; bổ sung bảng «Thông tin cần xác minh» cho bản tiếng Anh và các dữ liệu Critical/CVSS 9.8, «không đặc thù MPTCP», «tắt MPTCP không phải bản vá» cho bản tiếng Việt. Sửa kiểu văn bản: bỏ dòng «Công văn / Thư đề nghị», thêm đơn vị ban hành, «Nơi nhận», địa danh và ngày tháng; đổi «PTSC STI trân trọng» thành «PTSC trân trọng». Sửa thuật ngữ: `máy chủ phản chiếu`, `không gian tên mạng`, `chỉ báo xâm nhập (IOC)`, `quy tắc phát hiện`, `hệ thống có tính sẵn sàng cao`, `môi trường vận hành chính thức`; đổi «Chưa ghi nhận» thành «Chưa xác minh; chưa thu thập dữ liệu»; đổi «Thông tin nhân tố ảnh hưởng» thành «Thông tin cần xác minh» và «phương án xử lý rút gọn nhất» thành «phương án xử lý nhanh nhất được hỗ trợ». Thêm quy tắc kiểm tra và che thông tin hạ tầng trong tài liệu đính kèm. |
| `docs/security/vtti/VTI-2026-0709-mitigation-plan.md` | Cập nhật | Nhãn lại ví dụ lệnh sao lưu ở mục 6 C1: chỉ chạy trong thay đổi đã được phê duyệt, sau khi xác nhận đường dẫn script, tham số và tệp môi trường trên máy đó. Đánh dấu mục 5 B3 là bản duy nhất của luật nftables. |
| `docs/security/vtti/research-mitigations.md` | Cập nhật | Bỏ khối luật nftables trùng lặp, thay bằng liên kết tới mục 5 B3 của kế hoạch để hai tài liệu không lệch nhau; giữ nguyên giải thích an toàn shell và lệnh `nft --check`. |
| `docs/DOCUMENT_CHANGELOG.md` | Cập nhật | Mục này, theo quy ước tự ghi. |

**Ba lượt rà soát (subagent chỉ đọc, không đổi file):** rà soát độ chính xác nội dung, rà soát kiểu văn bản tiếng Việt, rà soát tính nhất quán và lệnh nguy hiểm. Cả ba đều xác nhận không còn lệnh nguy hiểm có thể chạy trực tiếp và không còn khẳng định máy chủ đã bị ảnh hưởng. Đã áp dụng toàn bộ 13 phản hồi; 2 phản hồi được chấp nhận một phần: giữ «tạm hoãn công bố Internet» nhưng đổi thành đề xuất cần phê duyệt, và không thêm quốc hiệu vì thuộc biểu mẫu thư của đơn vị.

**Kiểm chứng:** 14 liên kết tài liệu tương đối trong 5 file đều phân giải; luật nftables chỉ còn 1 bản (kế hoạch mục 5 B3); không còn `full-upgrade`, `sysctl --system`, `curl -k`, `2>/dev/null` hay `|| echo` bên trong khối `bash` (4 dòng chứa các mã này đều là câu cấm, không phải lệnh); không còn «Chưa ghi nhận», «PTSC STI trân trọng», «no high availability», «share one data VM» hay ký tự CJK; không có CR/NUL. Văn bản vẫn còn 22 trường `<...>` phải điền.

**Không đổi:** trạng thái nhân tố ảnh hưởng vẫn là Chưa xác định; chưa chạy lệnh nào trên máy chủ; chưa gửi tài liệu cho VTI hay bên ngoài; không sửa code ứng dụng, không đổi cấu hình, không chạy test/lint; chưa commit, chưa push.

### 2026-11-05 15:17:19 +07:00 — Soạn văn bản đề nghị VTI phối hợp xử lý VTI_2026_0709 / CVE-2026-98432

| File | Thao tác | Nội dung/lý do |
| --- | --- | --- |
| `docs/security/vtti/VTI-2026-0709-assistance-request.md` | Created | Văn bản đề nghị Viettel Threat Intelligence phối hợp, gồm 4 nội dung: xác định gói Ubuntu vá đúng (kèm `5.15.0-203.213`, `6.8.0-149.149`, `6.8.0-149.149~22.04.1` ở `-proposed`), phương án phân phối qua mirror nội bộ, hướng dẫn phát hiện/xác minh, rà soát luật chặn gói tin và network namespace. Phần 1 tiếng Anh để lưu hồ sơ; phần 2 tiếng Việt theo phong cách văn bản khuyến cáo (Căn cứ phối hợp, Hiện trạng, Nội dung đề nghị, Ràng buộc vận hành, Tài liệu đính kèm, Đầu mối liên hệ). Kèm quy tắc tài liệu đính kèm (không gửi `.env`, mật khẩu, khoá) và lưu ý hoàn thành 14 trường `<...>` trước khi gửi. |
| `docs/DOCUMENT_CHANGELOG.md` | Cập nhật | Mục này, theo quy ước tự ghi. |

**Trạng thái văn bản:** bản nháp chờ người có thẩm quyền của PTSC phê duyệt. Chưa gửi cho VTI hay bất kỳ bên nào. Không có thay đổi nào trên máy chủ production; chưa chạy lệnh nào trên máy chủ. Nhân tố ảnh hưởng của từng máy chủ vẫn ghi `Chưa xác định` vì chưa khảo sát; văn bản không khẳng định máy chủ PTSC đã bị ảnh hưởng hay chưa bị ảnh hưởng.

**Kiểm chứng:** 6 liên kết tài liệu tương đối trong file đều phân giải; không còn mẫu lệnh nguy hiểm (`apt full-upgrade`, `sysctl --system`, `nft add rule`, `2>/dev/null`); đã gỡ 2 tuyên bố chưa có bằng chứng về trạng thái thực tế («Đã thu thập một phần», «Hiện chưa mở dịch vụ ra Internet công khai») và thay bằng «Chưa xác minh; cần Bộ phận mạng xác nhận»; không còn ký tự lạ và không còn CR/NUL; file 10 801 byte, UTF-8, 196 dòng. Hai phần Anh–Việt giữ nội dung tương đương.

**Chưa làm:** chưa điền đầu mối VTI chính xác, số văn bản, người ký và thông tin liên hệ (để dạng `<...>`); chưa chạy khám nghiệm Phase A nên phụ lục hiện trạng nhân còn trống. Không sửa code ứng dụng, không đổi cấu hình, không chạy test/lint; chưa commit, chưa push.

### 2026-11-05 13:47:11 +07:00 — Corrected CVE-2026-98432 plan after source and safety verification

| File | Operation | Content and reason |
| --- | --- | --- |
| `docs/security/vtti/VTI-2026-0709-mitigation-plan.md` | Updated | Replaced unsafe commands and unsupported certainty. Kept host status UNKNOWN, expanded candidate discovery to the actual proxy and DevOps roles, corrected proposed-package handling, and separated shared-data outages, backups, recovery, and publication gates. The plan is not approved for execution. |
| `docs/security/vtti/research-upstream-status.md` | Updated | Recorded fresh primary-source evidence, exact Jammy/Noble proposed versions and Jammy HWE status, the unverified CVSS vector and archive limits, and the distinction between the general flaw and demonstrated MPTCP RCE. |
| `docs/security/vtti/research-mitigations.md` | Updated | Corrected nftables shell parsing, counter interpretation, error handling, MPTCP namespace and existing-socket limits, BPF attachment checks, sysctl reload scope, and firewall persistence assumptions. |
| `docs/security/vtti/VTI-2026-0709-cve-2026-98432-en.md` | Updated, sections 8–9 only | Preserved translated source sections 1–7, figures, and source footer. Corrected local host assumptions, the MPTCP key, version-selection advice, scope, and outage estimates. Marked the advisory's BPF identifier spelling as different from the verified upstream attach type. |

**Correction of the earlier 2026-11-05 12:36:56 entry:** its package, exposure, and deployment-state conclusions were too broad. Canonical identifies Jammy and Noble proposed fixes and permits operator acceptance testing. This does not prove normal-channel release or approval for a PTSC host. No exhaustive USN search established the absence of notices. An open TCP port does not prove successful exploitation. Repository checkboxes do not establish that production is offline. No inspected host evidence supports an affected-host declaration. This correction supersedes those conclusions; the earlier history remains unchanged.

**Source verification:** fetched 5 official pages with `ketch scrape --no-cache --no-llms-txt --max-chars 16000 --trim --json`: Ubuntu CVE status, Canonical proposed-fix guidance, AWS bulletin, upstream kernel commit, and kernel MPTCP documentation. Check time: 2026-11-05 13:35:29 +07:00. Ubuntu and AWS extracts were truncated; the notes disclose the limits. The upstream commit and Critical score 9.8 were confirmed. Stable backport numbers were not rechecked and are not approved Ubuntu deployment targets.

**Document checks:** 4 corrected security documents; 5 shell examples checked for the removed unsafe patterns; 2 matching nftables file examples; 11 relative document targets resolved. Original translated sections 1–7 and the source footer remained unchanged. No undefined source references, obsolete MPTCP key, or NUL characters remained. A second read-only safety review found no remaining high-impact defect.

**Not verified:** actual hosts, installed packages, archive candidates, packet paths, nftables syntax on Linux, namespace settings, backups, boot recovery, and service restoration. No production access, mitigation, installation, reboot, application change, commit, or push occurred in this correction batch. Linux runtime validation and IT change approval remain required.

### 2026-11-05 12:36:56 +07:00 — Nghiên cứu CVE-2026-98432 và lập kế hoạch giám sát lỗi cho máy chủ

| File | Thao tác | Nội dung/lý do |
| --- | --- | --- |
| `docs/security/vtti/research-upstream-status.md` | Created | Đối chiếu CVE-2026-98432 với nguồn gốc: commit `e3f33b0a1d89d738e2b913dab519226eaf76e15b` (`kfree` → `kfree_rcu` cho `inet_opt`/`ireq_opt` trong `net/ipv4/af_inet.c` + `net/ipv4/tcp_ipv4.c`), backport 5.10.272 đã xác nhận; CVSS 3.1 9.8 Critical (Ubuntu); trạng thái Ubuntu theo từng bản phát; mọi số chưa xác minh ghim là `UNVERIFIED`. |
| `docs/security/vtti/research-mitigations.md` | Created | Kiểm hiệu quả từng biện pháp tạm: tắt MPTCP, `net.ipv4.tcp_migrate_req=0`, rà BPF `BPF_SK_REUSEPORT_SELECT_OR_MIGRATE`, luật nftables chặn TCP IPv4 có IP options, SYN cookies; kèm mục «biện pháp KHÔNG hiệu quả» và các khoảng trống bằng chứng. |
| `docs/security/vtti/VTI-2026-0709-mitigation-plan.md` | Created | Kế hoạch hành động cho 3 máy chủ (`vm-stage` .222, `vm-prod` .223, `vm-data` .224): Phase A khám nghiệm (lệnh read-only), Phase B biện pháp tạm không reboot, Phase C vá kernel + reboot (UAT trước, backup bằng `backup-db.sh`, giữ kernel cũ trong GRUB), Phase D chặn publish internet chưa vá hoặc chưa chấp nhận rủi ro bằng văn bản; kèm mục giám sát, 9 hạng mục mở và bản nháp gửi Giám đốc CNTT. |
| `docs/DOCUMENT_CHANGELOG.md` | Cập nhật | Mục này, theo quy ước tự ghi. |

**Phát hiện làm thay đổi mức rủi ro so với bản dịch VTI:** bản dịch VTI ghi mức Trung bình và nói RCE cần MPTCP listener; Ubuntu xếp **Critical, CVSS 9.8** và tuyên bố lỗi **không đặc thù MPTCP**, cập nhật kernel là biện pháp thích hợp duy nhất; AWS mô tả tấn công **từ xa, không cần xác thực**, chỉ cần tới được một TCP listener công khai. Kế hoạch vì thế lấy mức Critical và gắn quyết định publish 443 với quyết định vá.

**Trạng thái bản vá tại 2026-11-05:** Ubuntu chưa có USN; bản vá nằm ở pocket `-proposed` (Jammy `5.15.0-203.213`, Noble `6.8.0-149.149`) và còn trong diện khảo nghiệm → **chưa có phiên bản cài được cho production, đánh dấu UNVERIFIED**. Lưu ý khoảng trống: bảng phiên bản trong khuyến cáo VTI không có nhánh **6.8** mà Ubuntu 24.04 đang dùng.

**Kiểm chứng:** hai file nghiên cứu do hai subagent đọc qua `ketch search`/`ketch scrape` (mỗi lần scrape chặn `--max-chars 6000 --trim`), mọi dòng đều kèm URL, số không xác minh ghim `UNVERIFIED`; tôi tự scrape lại trang CVE Ubuntu để xác nhận mức Critical/CVSS 9.8 và mô tả bản vá. Liên kết tương đối trong 3 file (`research-*.md`, `../../deployment-plan.md`, `../../operations/*`, `../../operations/on-prem/`) đã kiểm tra tồn tại. Số ô go-live đếm lại bằng script: Part A **5/32** đã tick, Part B **0/7**.

**Chưa làm / còn chặn:** chưa chạy bất kỳ lệnh nào trên máy chủ — máy dev không có SSH key cho `sti-admin-01` (`Permission denied (publickey,password)`); chưa xác định OS release của 3 VM và chưa xác định 443 terminate ở Nginx host hay Kong (Kong vẫn bắt buộc ở `production_preflight`); chưa xác minh các stable release còn lại (`5.15.223`, `6.1.190`, `6.6.159`, `6.12.113`, `6.18.56`, `7.2.10`, `7.3+`). Không sửa code ứng dụng, không đổi cấu hình, không chạy test/lint. `main` vẫn ở `4f12c89a`.

### 2026-11-05 11:56:30 +07:00 — English translation of VTI advisory VTI_2026_0709 (CVE-2026-98432)

| File | Operation | Content and reason |
| --- | --- | --- |
| `docs/security/vtti/VTI-2026-0709-cve-2026-98432-en.md` | Created | English ASD-STE100 translation of the Vietnamese advisory `VTI_2026_0709.pdf` from Viettel Threat Intelligence: use-after-free in the Linux kernel TCP/IPv4 stack, CVE-2026-98432, TLP:GREEN, VTI risk Medium. Keeps every fact, version number, and recommendation of the original. Section 8 records the translation limits; section 9 is local analysis of the two Ubuntu production hosts (`192.168.23.223`, `192.168.23.224`) with read-only kernel checks, and is clearly marked as not part of the VTI report. |
| `docs/security/vtti/assets/fig1-tcp-handshake-afteracademy.png` | Created | Figure 1 of the PDF, page 2 (TCP three-way handshake, credit afteracademy). |
| `docs/security/vtti/assets/fig2-kasan-report-sginnora.png` | Created | Figure 2, page 3 (KASAN `slab-use-after-free in tcp_v4_syn_recv_sock` report, credit sgInnora). The original caption gives no figure title; the file name states what the image shows. |
| `docs/security/vtti/assets/fig3-patch-diff-linux.png` | Created | Figure 3, page 3 (patch diff `kfree` → `kfree_rcu` in `net/ipv4/af_inet.c` and `net/ipv4/tcp_ipv4.c`, credit Linux). |
| `docs/DOCUMENT_CHANGELOG.md` | Updated | This entry, per the changelog self-entry convention. |

**Validation:** text extracted with `pdftotext -enc UTF-8` (6 pages, 10,072 characters); the survey pass found **5 unique images** in the PDF — 3 content figures, kept, and 2 letterhead/footer banners that repeat on all pages, not kept. Each kept image was opened and read back to confirm its content before the file name was fixed. PyMuPDF ran as `uv run --no-project --with pymupdf`: it downloads into the uv cache only and changes no dependency file of the repo. The three Markdown links (`../../operations/backup-restore-runbook.md`, `../../deployment-plan.md`, `../accepted-risks.md`) and the three image paths resolve. **Not done:** the CVE was not checked against kernel.org or any distribution security tracker, so the version list is reproduced as VTI published it, not verified. `scripts/ci/check-doc-links.py` was not run: its baseline on a clean tree already reports 219 dead links, so a new run does not isolate this file. No application code, migration, or configuration file changed; no test or lint suite ran. Repository state is otherwise unchanged: `main` at `4f12c89a`, still 4 local changes from before this session.

### 2026-10-26 08:59:15 +07:00 — Dọn working tree, khôi phục changelog, cập nhật dependency sau pull main

| File | Thao tác | Nội dung/lý do |
| --- | --- | --- |
| `.gitignore` | Updated | Thêm `.pi/` (kèm chú thích) để Git không theo dõi cấu hình pi cá nhân (`sandbox.json`, `settings.json`); xác nhận bằng `git check-ignore -v`. |
| `docs/DOCUMENT_CHANGELOG.md` | Restored | Trả sổ thay đổi tài liệu về repo từ `D:/workspace/sti_untracked_archive/docs/DOCUMENT_CHANGELOG.md` vì `AGENTS.md` bắt buộc ghi sổ này trong repo trước mỗi lần bàn giao. File đang ở trạng thái untracked (chưa từng có trên `main`). |
| `D:/workspace/sti_untracked_archive/` (ngoài repo) | Created | Chuyển 804 file untracked (540 MB: `artifacts/`, `docs/security/greybox-pentest/`, `docs/specifications/`, các `Kich_ban_*.md`, `demo-full-flow-*.md`, ảnh `.jpg` ở gốc) ra ngoài thư mục STI, giữ nguyên cấu trúc tương đối; kèm `MANIFEST.txt` và `local-tracked-changes.patch` để hoàn nguyên. |

**Kết quả kiểm tra:** `git fetch` + `git pull --rebase --autostash origin main` fast-forward `e733a846` → `858cb2b8` (16 commit: giao diện điện thoại + phát hành 1.0.0, vá zod/undici, `docs/agents/{domain,issue-tracker,triage-labels}.md`, chuyển tóm tắt Ý tưởng xuống tab Tổng quan). `AGENTS.md` (sửa local dòng 69 và mục `## Agent skills` mới ở dòng 411) được autostash gộp sạch, giữ cả hai. `make install` thành công: frontend `zod 4.6.7`, `vite 8.3.4`, `vitest 5.0.5`; backend `app 1.0.0`, `uv.lock` không đổi. Chưa chạy test/lint/typecheck. `docs/security/accepted-risks.md` chỉ khác line-ending (LF→CRLF) nên trở về khớp HEAD, không mất nội dung.

### 2026-10-22 17:00:30 +07:00 — Wiki review remediation completed

- Independent review covered all 103 assigned domain pages and 208 recorded claims: 199 supported, 2 stale, 5 unsupported, 2 uncertain at review time. These are historical pre-remediation verdicts, not a fresh post-remediation claim tally.
- Applied evidence-backed corrections to 27 editable wiki pages. Dispositions are recorded in `.llm-wiki/outputs/verification/remediation-{architecture-auth,authorization-access,business-workflows,operations-completeness}.json`; combined results are in `final-summary.json`.
- Corrections clarify attachment quotas, refresh-session expiry and reuse handling, transaction exceptions, task soft deletion, pending baseline freeze, worker-count assumptions, storage examples, editable member-role grants, scope mirroring, submission ownership, CS terminology, seeding limits, reset safety, logging hygiene, retry boundaries, and stale design references.
- Post-correction checks: 27 changed pages retain required provenance sections and cross-links; zero shape-check failures. Internal Markdown link audit reports zero unresolved links and zero canonical pages without inbound links.
- Unresolved repository/operational matters remain explicitly documented: pending freeze decision, multi-worker enforcement, member SYSTEM-grant policy, unexpected extra HQ rows, INFO event-code coverage, stale comments, historical form ambiguity, and live deployment readiness. No application code, baseline marker, secrets, live environment, or immutable source packets changed. No application tests or live deployment checks were run.
- Final metadata rebuild, lint, and lexical-only indexing are performed through extension tools; no vector-model download is required.


### 2026-10-22 16:46:20 +07:00 — Independent wiki review completed; evidence-backed corrections started

- Completed independent verification across architecture/authentication, authorization/access, business workflows, and operations/completeness. Reports: `.llm-wiki/outputs/verification/{architecture-auth,authorization-access,business-workflows,operations-completeness}.{json,md}`.
- Review identifies 21 findings, including informational/stale-source observations, overbroad claims, missing security/data-loss caveats, and unverified operational configuration. Findings are not application fixes and are not evidence of live deployment state.
- Repaired trailing non-JSON output in `authorization-access.json`, preserving discarded trailing bytes separately for traceability.
- Created `.llm-wiki/outputs/remediation-workflow.js` and started run `wiki-review-remediation-mvjcw8jf-78zi6z`, restricted to editable wiki pages named in review findings. Application code, immutable packets, baseline-freeze decision marker, and runtime configuration remain unchanged.
- Final remediation review, lint, and lexical reindex remain pending.


### 2026-10-22 16:42:18 +07:00 — Independent verification of business-workflow wiki pages

| File | Operation | Content and reason |
| --- | --- | --- |
| `.llm-wiki/outputs/verification/business-workflows.json` | Created | Records 72 claim verdicts, evidence and code locators, 35 page reviews, findings, and gaps for idea-flow, awards, and task-flow. |
| `.llm-wiki/outputs/verification/business-workflows.md` | Created | Summarizes verification counts, findings, link checks, and remaining source gaps. |
| `docs/DOCUMENT_CHANGELOG.md` | Updated | Records this documentation batch under the changelog self-entry convention. |

Validation: all 35 assigned pages and 72 claims reviewed; 71 supported, 1 unsupported, none stale or uncertain; 3 additional findings; all 222 outgoing absolute wiki links resolve. No wiki pages, raw packets, metadata, or application source were changed.

### 2026-10-22 15:24:25 +07:00 — English wiki promotion and independent verification launched

- Promoted all 103 assigned domain pages into `.llm-wiki/wiki/concepts/`, `entities/`, and `syntheses/`; replaced all 16 captured source skeletons with English analytical summaries at `wiki/sources/SRC-2026-10-22-001..016.md`.
- Added `.llm-wiki/wiki/syntheses/repository-knowledge-guide.md` as an authored navigation page. Preserved explicit evidence gaps for human review; no raw source packets were modified.
- Structural check: 103/103 staged pages pass; 206 claim-index entries. Promoted link check: zero unresolved internal Markdown links and zero canonical pages without inbound links.
- Rebuilt metadata and refreshed model-free lexical indexing: 124 documents, ready, no vector-model download. Extension status reports 105 canonical pages and 19 evidence pages.
- Created `.llm-wiki/outputs/verify-workflow.js` and launched independent verification run `wiki-independent-verification-mvj9ycvl-jyikoo`: four reviewers, concurrency two, covering source grounding, code consistency, and completeness. Review findings and remediation remain pending; structural checks are not a factual-correctness certification.


### 2026-10-22 15:21:59 +07:00 — Draft org-ops wiki pages

| File | Operation | Content and reason |
| --- | --- | --- |
| `.llm-wiki/outputs/staging/single-scope-invariant.md` | Created | Documents the seeded single-HQ-scope rule, its distinction from RBAC read scope, and the retained multi-scope database shape. |
| `.llm-wiki/outputs/staging/one-root-org-tree.md` | Created | Explains the TCT root and level-two CQTCT/subsidiary hierarchy. |
| `.llm-wiki/outputs/staging/satellite-primary-key-identity.md` | Created | Records the canonical `groups` identity and shared satellite primary-key/foreign-key relationship. |
| `.llm-wiki/outputs/staging/seeder-append-only-retirement.md` | Created | Describes additive seed behavior and guarded soft retirement of legacy organization rows. |
| `.llm-wiki/outputs/staging/scheduled-jobs-and-retention.md` | Created | Summarizes single-leader scheduled jobs and the distinct retention rules confirmed in job code. |
| `.llm-wiki/outputs/staging/email-outbox-pattern.md` | Created | Documents transactional enqueueing, asynchronous dispatch, modes, retries, and stale-message handling. |
| `.llm-wiki/outputs/staging/ecs-logging-contract.md` | Created | Explains the flat ECS JSON contract, redaction, structured access records, and environment format selection. |
| `.llm-wiki/outputs/staging/log-event-code-registry.md` | Created | Describes stable `event.code` identifiers and registry/call-site checks. |
| `.llm-wiki/outputs/staging/design-system-token-discipline.md` | Created | Establishes the CSS token source of truth and the distinction between theme tokens and dynamic CSS variables. |
| `.llm-wiki/outputs/staging/role-based-ui-personas.md` | Created | Separates persona-driven presentation from permission-based action gating. |
| `.llm-wiki/outputs/staging/ptsc-organization.md` | Created | Defines PTSC's organization tree as an entity in the shared-scope operating model. |
| `.llm-wiki/outputs/staging/elk-logging-stack.md` | Created | Describes the container stdout-to-Filebeat/Elastic Agent-to-Elasticsearch/Kibana path. |
| `.llm-wiki/outputs/staging/claims/org-ops.json` | Created | Adds 22 source-located, checkable claims covering the 12 assigned pages. |
| `docs/DOCUMENT_CHANGELOG.md` | Updated | Records this batch under the changelog self-entry convention. |

Validation: all 12 page bodies are 150–400 words, each has at least two outgoing wiki links and a Sources section, and all named code paths exist. No pages contain GAP markers. The claim index contains 22 entries. No application code changed and no application tests were run.

### 2026-10-22 15:18:47 +07:00 — Draft source wiki pages (SRC-2026-10-22-009..012)

| File | Operation | Content and reason |
| --- | --- | --- |
| `.llm-wiki/outputs/staging/sources/SRC-2026-10-22-009.md` | Created | Analytical digest of `docs/deployment-plan.md`, covering network topology, database and storage operations, migration gates, GitLab release flow, rollback, and unresolved infrastructure choices. |
| `.llm-wiki/outputs/staging/sources/SRC-2026-10-22-010.md` | Created | Analytical digest of `docs/README.md`, mapping onboarding and role-based routes, Diataxis sections, operational guides, references, and explanation sources. |
| `.llm-wiki/outputs/staging/sources/SRC-2026-10-22-011.md` | Created | Analytical digest of `docs/features/khcn-task-workflow.md`, recording task states, role gates, forms, API routes, award thresholds, closure rules, and the unlisted category-specific budget thresholds. |
| `.llm-wiki/outputs/staging/sources/SRC-2026-10-22-012.md` | Created | Analytical digest of `docs/features/feasibility-layers.md`, recording dynamic layer generation, ballot rules, authorization, coordination limits, API fields, and concurrency behavior. |
| `docs/DOCUMENT_CHANGELOG.md` | Updated | Recorded this documentation batch under the changelog self-entry convention. |

Validation: all four source bodies have exactly the four required headings, no frontmatter, and 900–2,200 words; the staging directory listing confirms all four files. The deployment guide's O1–O6 infrastructure choices and the task guide's category-specific monetary thresholds are recorded as gaps rather than inferred. No application code changed and no application tests were run.

### 2026-10-22 15:18:35 +07:00 — Draft awards wiki pages

| File | Operation | Content and reason |
| --- | --- | --- |
| `.llm-wiki/outputs/staging/cs-evaluation-round.md` | Created | Documents scoped CS scoring rounds, quorum, score aggregation, and the CS novelty floor. |
| `.llm-wiki/outputs/staging/tct-evaluation-round.md` | Created | Documents eligibility, roster, readiness, and outcome rules for corporation-level evaluation. |
| `.llm-wiki/outputs/staging/cs-reward-two-step.md` | Created | Explains separate reward entry and scoped council approval/return actions. |
| `.llm-wiki/outputs/staging/award-amount-interpolation.md` | Created | Records CT/SK bands and server-side score interpolation behavior. |
| `.llm-wiki/outputs/staging/reward-status-annotation.md` | Created | Explains same-status reward history events and completion-marker conditions. |
| `.llm-wiki/outputs/staging/council-agenda-eligibility.md` | Created | Describes current-round readiness and CS-only scope/reward exclusions for agendas. |
| `.llm-wiki/outputs/staging/recognition-type-model.md` | Created | Maps recognition values to conclusion statuses and TCT eligibility. |
| `.llm-wiki/outputs/staging/council-skct.md` | Created | Describes the scope-bound CS council, its roster, and workflow responsibilities. |
| `.llm-wiki/outputs/staging/council-khcn.md` | Created | Describes the apex TCT council and its proposal-review role. |
| `.llm-wiki/outputs/staging/award-band-constants.md` | Created | Records centralized rank, score, and VND bands used by proposal and task award paths. |
| `.llm-wiki/outputs/staging/claims/awards.json` | Created | Adds 21 source-located, checkable claims covering all ten assigned pages. |
| `docs/DOCUMENT_CHANGELOG.md` | Updated | Records this batch under the changelog self-entry convention. |

Validation: all 10 page bodies contain 150–400 words, the required type-specific headings and `## Sources`, and at least two outgoing wiki links. All code paths cited in `Where enforced` or `Key facts` were confirmed to exist. The claims JSON parses and contains 21 claims for the assigned slugs. No application code changed and no application tests were run.

### 2026-10-22 15:16:42 +07:00 — Draft source wiki pages (SRC-2026-10-22-013..016)

| File | Operation | Content and reason |
| --- | --- | --- |
| `.llm-wiki/outputs/staging/sources/SRC-2026-10-22-013.md` | Created | Analytical digest of `docs/features/single-tenant-scopes.md`, covering the seeded single-scope invariant, council model, department eligibility, readiness, and legacy cleanup. |
| `.llm-wiki/outputs/staging/sources/SRC-2026-10-22-014.md` | Created | Analytical digest of `docs/adr/0014-rbac-v7-hybrid.md`, recording the three-pillar decision, rejected alternatives, authorization constraints, and migration boundary. |
| `.llm-wiki/outputs/staging/sources/SRC-2026-10-22-015.md` | Created | Analytical digest of `docs/operations/elk-logging.md`, covering collection, ingest setup, event codes, mappings, access logs, and incident queries. |
| `.llm-wiki/outputs/staging/sources/SRC-2026-10-22-016.md` | Created | Analytical digest of `docs/tutorials/proposal-lifecycle.md`, capturing the local happy-path tutorial, guards, sample scoring, award handling, and setup limits. |
| `docs/DOCUMENT_CHANGELOG.md` | Updated | Recorded this documentation batch under the changelog self-entry convention. |

Validation: all four bodies contain the required four headings and 900–2,200 words; the staging directory listing confirms all four files. No application code changed and no application tests were run.

### 2026-10-22 15:10:11 +07:00 — Draft source wiki pages (SRC-2026-10-22-005..008)

| File | Operation | Content and reason |
| --- | --- | --- |
| `.llm-wiki/outputs/staging/sources/SRC-2026-10-22-005.md` | Created | Analytical digest of `docs/code-standards.md`, covering module boundaries, backend/frontend rules, migrations, testing, release, and logging. |
| `.llm-wiki/outputs/staging/sources/SRC-2026-10-22-006.md` | Created | Analytical digest of `docs/codebase-summary.md`, mapping repository layers, service groups, key entry points, and snapshot counts. |
| `.llm-wiki/outputs/staging/sources/SRC-2026-10-22-007.md` | Created | Analytical digest of `AGENTS.md`, recording operating principles, source-of-truth pointers, stack, commands, authentication, RBAC, and workflow constraints. |
| `.llm-wiki/outputs/staging/sources/SRC-2026-10-22-008.md` | Created | Analytical digest of `DESIGN.md`, recording visual tokens, responsive and accessibility constraints, role presentation, and a gap in the enumerated lifecycle states. |
| `docs/DOCUMENT_CHANGELOG.md` | Updated | Recorded this documentation batch under the changelog self-entry convention. |

Validation: all four bodies contain the required four headings and 900–2,200 words; the staging directory listing confirms all four files. No application code changed and no application tests were run.

### 2026-10-22 15:09:56 +07:00 — Draft source wiki pages (SRC-2026-10-22-001..004)

| File | Operation | Content and reason |
| --- | --- | --- |
| `.llm-wiki/outputs/staging/sources/SRC-2026-10-22-001.md` | Created | Analytical digest of `docs/system-architecture.md`, including architecture boundaries, contracts, operational schedules, and the one-worker constraint. |
| `.llm-wiki/outputs/staging/sources/SRC-2026-10-22-002.md` | Created | Analytical digest of `docs/project-overview-prd.md`, covering product scope, workflows, operating rules, non-goals, and the recorded production/demo distinction. |
| `.llm-wiki/outputs/staging/sources/SRC-2026-10-22-003.md` | Created | Analytical digest of `docs/rbac.md`, recording grant sources, scopes, anchors, matrix counts, assignment boundaries, and enforcement checks. |
| `.llm-wiki/outputs/staging/sources/SRC-2026-10-22-004.md` | Created | Analytical digest of `docs/workflow-spec.md`, recording proposal entry paths, transitions, feasibility and scoring rules, award handling, and code generation. |
| `docs/DOCUMENT_CHANGELOG.md` | Updated | Recorded this documentation batch under the changelog self-entry convention. |

Validation: all four bodies contain the required four headings, no YAML frontmatter, and 900–2200 words; the staging directory listing confirms the four requested files. No application code changed and no application tests were run.

### 2026-10-22 15:06:54 +07:00 — Draft architecture wiki pages

| File | Operation | Content and reason |
| --- | --- | --- |
| `.llm-wiki/outputs/staging/modular-monolith.md` | Created | Explains the modular-monolith boundary and rationale from the architecture and codebase packets. |
| `.llm-wiki/outputs/staging/request-unit-of-work.md` | Created | Documents the request-scoped async session, commit/rollback boundary, and response consequence. |
| `.llm-wiki/outputs/staging/api-response-envelope.md` | Created | Records the shared success/error JSON response contract and enforcement points. |
| `.llm-wiki/outputs/staging/single-worker-constraint.md` | Created | Explains process-local realtime and rate-limit state and the single-worker constraint. |
| `.llm-wiki/outputs/staging/self-hosted-deployment-topology.md` | Created | Describes private application/data services and records the unresolved Nginx/Kong topology contradiction. |
| `.llm-wiki/outputs/staging/environment-isolation.md` | Created | Distinguishes local services from hosted UAT/production databases, buckets, and credentials. |
| `.llm-wiki/outputs/staging/nginx-edge-responsibilities.md` | Created | Describes documented edge duties and records one gap for the official hosted app-edge configuration. |
| `.llm-wiki/outputs/staging/signed-upload-url-flow.md` | Created | Documents direct browser-to-object-store upload and backend verification. |
| `.llm-wiki/outputs/staging/frontend-layering.md` | Created | Describes application shell, route, feature, transport, and state boundaries. |
| `.llm-wiki/outputs/staging/backend-application.md` | Created and refined | Defines the FastAPI backend entity, runtime responsibilities, and integrations; uses verified source-file paths in its key facts. |
| `.llm-wiki/outputs/staging/postgresql-cluster.md` | Created | Describes PostgreSQL 15.18 usage and hosted/local database separation. |
| `.llm-wiki/outputs/staging/minio-object-storage.md` | Created | Defines MinIO’s storage role, endpoint split, environment boundaries, and upload verification. |
| `.llm-wiki/outputs/staging/gitlab-ci-pipeline.md` | Created | Summarizes GitLab quality, image build, and staged release gates, including manual database migration responsibility. |
| `.llm-wiki/outputs/staging/claims/architecture.json` | Created | Adds 26 source-located, checkable claims for the 13 assigned pages. |
| `docs/DOCUMENT_CHANGELOG.md` | Updated | Records this documentation batch according to the changelog self-entry convention. |

Validation: all 13 assigned pages were checked for 150–400 words, at least two outgoing wiki links, required headings, and source sections. Named code paths were confirmed to exist. The Nginx page retains one explicit gap; the hosted Nginx/Kong inconsistency is recorded rather than resolved by inference. No application tests were run because this batch changes documentation and claims only.

### 2026-10-22 15:04:21 +07:00 — Draft authz wiki pages

| File | Operation | Content and reason |
| --- | --- | --- |
| `.llm-wiki/outputs/staging/rbac-three-pillar-model.md` | Created | Drafted the RBAC v7 hybrid model and its four effective grant sources. |
| `.llm-wiki/outputs/staging/baseline-grants.md` | Created | Documented the 26 baseline cells, their owner-only workflow boundary, and enforcement points. |
| `.llm-wiki/outputs/staging/authz-decision-facade.md` | Created | Described decision order, router/object modes, and structured denials. |
| `.llm-wiki/outputs/staging/authz-anchoring-model.md` | Created | Explained group-type jurisdiction and record-context checks. |
| `.llm-wiki/outputs/staging/action-class-taxonomy.md` | Created | Recorded the read, utility, and workflow classes and their counts. |
| `.llm-wiki/outputs/staging/permission-catalog-contract.md` | Created | Described the closed permission catalog and its metadata dimensions. |
| `.llm-wiki/outputs/staging/custom-assignable-grants.md` | Created | Documented the custom-role allow-list and its boundary from built-in role grants. |
| `.llm-wiki/outputs/staging/group-role-seat-assignment.md` | Created | Explained per-group-type assignment gates, eligibility, and token revocation. |
| `.llm-wiki/outputs/staging/separation-of-duties-conflicts.md` | Created | Recorded the declared reward-entry/reward-approval role conflict. |
| `.llm-wiki/outputs/staging/role-holder-resolution-sources.md` | Created | Distinguished standing memberships, record assignments, and system-role lookup. |
| `.llm-wiki/outputs/staging/functional-head-deputy-semantics.md` | Created | Explained head/deputy grant differences and the lead-head approval guard. |
| `.llm-wiki/outputs/staging/task-team-grants.md` | Created | Documented the structural executor/checker grants and DOSSIER context. |
| `.llm-wiki/outputs/staging/core-authz-package.md` | Created | Mapped package responsibilities; recorded the source-versus-current-file-list discrepancy. |
| `.llm-wiki/outputs/staging/group-role-catalog.md` | Created | Catalogued valid group-role pairs, structural task-team entries, and anchors. |
| `.llm-wiki/outputs/staging/claims/authz.json` | Created | Added 38 checkable claims grounded in the specified source packets. |

Validation: all 14 pages contain 150–400 words, at least two wiki-page links, and a Sources section; code paths cited under enforcement/key facts were checked against the repository. No application code or runtime behavior changed.

### 2026-10-22 15:02:56 +07:00 — Repository wiki authoring in progress

- Created source snapshots from 16 repository documents under `.llm-wiki/raw/sources/SRC-2026-10-22-001..016/` through the capture tool; raw packets remain immutable.
- Created the authoring contract `.llm-wiki/outputs/CONTRACT.md`, page assignments `assignments.json`, drafting/source workflows, structural auditor `audit.py`, and path qualification helper `qualify_paths.py`.
- Drafted 56 assigned English domain pages under `.llm-wiki/outputs/staging/`; 56/56 currently pass structural checks. This is a partial count, not completion of the 103-page assignment.
- Promoted the eight access-domain pages under `.llm-wiki/wiki/concepts/` and `.llm-wiki/wiki/entities/`. Repaired quoted YAML descriptions so metadata rebuild accepts them; repaired the product page's source ID and frontmatter.
- Set `.pi/settings.json` synthesis language to English. Remaining drafting and source-summary workflows are running; full grounding verification, link repair, and final indexing are not yet complete. No application code or runtime behavior changed.


### 2026-10-19 15:54:35 +07:00 — Đính chính báo cáo sau kiểm tra workflow

Mục này đính chính các kết luận trong báo cáo và mục lịch sử **2026-10-19 14:37:43 +07:00**. Giữ nguyên các mục cũ để truy vết; các kết luận bị đính chính dưới đây không còn là kết luận hiện hành.

| File | Thao tác | Nội dung và lý do |
| --- | --- | --- |
| `docs/operations/blocker-and-decision-log.md` | Đính chính có mục tiêu | Tách hai lỗi doc-link: một ca quét repo từng bị thư mục backup làm nhiễu, một ca dùng repo tạm độc lập và có dấu hiệu lệch dấu phân cách Windows trong assertion. Rút kết luận đã xác định nguyên nhân của đủ 55 lỗi; phân biệt tổng/ID lỗi trong log với chẩn đoán từ nguồn và output cũ. Xác nhận chính sách FREEZE đã được ghi ngày 06/10, dự kiến chốt ngày 15/10; câu hỏi còn lại là việc thực hiện và ghi nhận. Thu hẹp đính chính Sentry: `docs/adr.md` là đường dẫn do fixture tạo, nhưng ADR 0019 có nhắc lịch sử về module đã gỡ. Thay dẫn chiếu số dòng changelog bằng mục có ngày giờ; bỏ diễn giải nguyên nhân tổ chức chưa có bằng chứng, mốc hạn chưa thống nhất và kết luận quyền truy cập chưa kiểm tra. |
| `docs/DOCUMENT_CHANGELOG.md` | Bổ sung mục đính chính | Ghi rõ phần nào trong mục 14:37:43 đã được sửa; không thay nội dung lịch sử và không thêm mục riêng chỉ để ghi thao tác cập nhật changelog. |

Đối chiếu: `backend/alembic/BASELINE_FREEZE:17-20`; `backend/tests/test_doc_link_checker.py:78-97`; `scripts/ci/check-doc-links.py:175`; `docs/adr/0019-go-sentry-loi-fe-ve-elk.md:37`; mục **2026-10-18 23:40:55 +07:00 — Bỏ nội dung nhắc lại biểu mẫu và bổ sung dữ liệu kỹ thuật cụ thể** trong changelog. Log `C:\Users\tanpt\AppData\Local\Temp\be_utf8.txt` xác nhận 55 failed / 4166 passed / 1 skipped nhưng không chứa traceback/stderr chi tiết; output chẩn đoán trước đó trong hội thoại là nguồn riêng, không phải nội dung log này. Các nhóm ID lỗi trong bảng cộng đủ 55; đó không phải xác nhận đủ 55 nguyên nhân. Kiểm tra tĩnh nguồn chỉ gợi ý cơ chế lệch đường dẫn của fixture, không thay thế chạy lại.

Giới hạn workflow: bản ghi lưu cho biết 116 claim được trích xuất, chỉ 36 được gửi kiểm chứng bằng chứng (27 confirmed, 8 partly-true, 1 unknown). Workflow đã tạm dừng trước bước tổng hợp; không có kết luận hoàn tất và không coi 80 claim còn lại là đã kiểm chứng. Lần đính chính này chỉ dùng đọc nguồn và kiểm tra nhất quán văn bản; không chạy lại workflow hoặc test ứng dụng, không gọi mạng/UAT/production, không truy cập CSDL, không sửa Git index hay commit/push.

### 2026-10-19 14:37:43 +07:00 — Kiểm chứng và viết lại sổ theo dõi blocker

| File | Thao tác | Nội dung và lý do |
| --- | --- | --- |
| `docs/operations/blocker-and-decision-log.md` | Viết lại toàn bộ | Người dùng yêu cầu đọc lại báo cáo trước đó, kiểm chứng từng kết luận rồi viết lại; phần §1 của file ghi rõ những gì đã rút. Bảy kết luận bị rút hoặc hạ mức: (1) sổ tech-debt có ghi chú đóng kèm tên test hồi quy cụ thể nên không còn bị coi là kết luận thiếu bằng chứng; (2) điểm ưu tiên là công thức (Tác động + Rủi ro) × (6 − Công sức), tối đa 50, không phải khối lượng công việc đã làm; (3) docs/README.md đã có lộ trình theo vai trò và tutorial vòng đời nên nhận định “không có đường onboard” là sai; (4) docs/adr.md không tồn tại trong repo — chuỗi `core/sentry.py` chỉ nằm trong fixture `tmp_path` tại `backend/tests/test_doc_link_checker.py:85`, tức là đã đọc output của test thành trạng thái tài liệu; (5) `04-quy-tac-bao-cao-va-nghiem-thu.md` được bỏ và `coverage-validation.json` được chuyển vào `_build/` có chủ đích theo `docs/DOCUMENT_CHANGELOG.md:86` và `:90`, nên kiến nghị khôi phục hai file về vị trí cũ bị rút; (6) trạng thái schema production chưa từng được kiểm tra nên ghi là `UNKNOWN`, không còn là “drift đã xác nhận”; (7) script phát hành đã dùng commit SHA, image digest và checksum nên nhận định “không có danh tính phát hành bất biến” là sai. Kiến nghị đặt `.gitattributes` và renormalize toàn repo bị đưa ra khỏi bước đầu; mọi mốc ngày chưa được thống nhất và mọi gợi ý reset CSDL bị gỡ. |
| `docs/DOCUMENT_CHANGELOG.md` | Cập nhật | Mục này, theo quy ước tự ghi của changelog. |

Kiểm tra: mọi mục dẫn chứng trong file mới đều được đọc lại trực tiếp từ nguồn ngày 2026-10-19 — `backend/alembic/BASELINE_FREEZE` (`frozen_at=` và `sha256=` trống, `decide_by=2026-10-15`), `backend/tests/test_baseline_freeze.py:65`, `docs/tech-debt.md:261`/`:1143`/`:1208`/`:1858`, `docs/README.md:8-26`/`:102`, `backend/tests/test_doc_link_checker.py:85`, `docs/security/greybox-pentest/_build/coverage-validation.json` (`case_execution: NOT EXECUTED`), và các tham số SHA/digest trong `scripts/ci/build-production-release.sh`, `scripts/ci/plan-production-deploy.sh`, `.gitlab/ci/deploy-production.yml`. Tổng kiểm thử backend lấy từ log đã lưu `C:\Users\tanpt\AppData\Local\Temp\be_utf8.txt` (4 worker, buộc UTF-8): 55 failed / 4166 passed / 1 skipped. Đã xác định cơ chế của cả 55 lỗi: 48 lỗi truyền đường dẫn Windows cho `bash` (rc=127), 2 lỗi so sánh tham số phân cách `/` với `\`, 2 lỗi do thư mục sao lưu `frontend/node_modules.bak` mà trợ lý tạo ra (đã di dời ra khỏi repo), 1 lỗi `signal.SIGALRM` không có trên Windows, 1 assertion phụ thuộc giới hạn đệ quy C của CPython, và 1 lỗi thật là hạn chốt baseline đã qua ngày. Kết luận “chỉ ba lỗi là thật, repo gần như xanh” bị rút vì chưa quan sát pipeline Linux và chưa có baseline frontend. Không chạy bộ kiểm thử ứng dụng, không gọi UAT hay production, không đọc CSDL, không push, không sửa code ứng dụng, CI hay template Viettel. Hai file này hiện vẫn chưa được git theo dõi; việc commit chờ quyền đẩy ở mục B-6 của sổ.


### 2026-10-19 09:46:30 +07:00 — Bỏ riêng các đoạn ngoài phạm vi pentest

| File | Thao tác | Nội dung và lý do |
| --- | --- | --- |
| `D:\workspace\sti\artifacts\pentest-consistency-20261019\PTSC-STI_Pentest_UAT\01-yeu-cau-va-pham-vi.md` | Cập nhật | Xóa đúng một đoạn Ngoài phạm vi của pentest; giữ nguyên Phạm vi ứng dụng và thông tin kỹ thuật theo yêu cầu. |
| `D:\workspace\sti\artifacts\pentest-consistency-20261019\PTSC-STI_Pentest_UAT\PTSC-STI_Ho-so-Pentest-Greybox.docx` | Cập nhật | Xóa đúng một đoạn Ngoài phạm vi của pentest; giữ nguyên Phạm vi ứng dụng và thông tin kỹ thuật theo yêu cầu. |
| `D:\workspace\sti\artifacts\pentest-consistency-20261019\PTSC-STI_Pentest_UAT_updated_20261019.zip` | Cập nhật | Đóng gói lại đủ 14 file; SRS và 11 file còn lại giữ nguyên byte. |

Kiểm tra: chỉ 2 file nội dung thay đổi, đúng 2 đoạn được gỡ; mọi phần XML khác của Word giữ nguyên byte. Các mô tả phạm vi phân quyền/dữ liệu trong API được giữ nguyên. Không sửa SRS, hướng dẫn sử dụng, code hoặc template Viettel. Chưa render trực quan Word do môi trường thiếu LibreOffice và COM Word bị từ chối quyền; việc cài LibreOffice tiếp tục được hoãn theo yêu cầu trước đó. Bản cập nhật nằm trong workspace vì thư mục Desktop không có quyền ghi.


### 2026-10-19 09:23:43 +07:00 — Đồng bộ bộ bàn giao pentest ngoài workspace theo code e733a846

| File | Thao tác | Nội dung và lý do |
| --- | --- | --- |
| `D:\workspace\sti\artifacts\pentest-consistency-20261019\PTSC-STI_Pentest_UAT\02-thong-tin-ky-thuat-va-phan-quyen.md` | Cập nhật bản làm việc | Làm rõ quota 5 tệp riêng theo loại và ngoại lệ redirect SSO. |
| `D:\workspace\sti\artifacts\pentest-consistency-20261019\PTSC-STI_Pentest_UAT\05-danh-sach-api.md` | Cập nhật bản làm việc | Bổ sung GET /proposals/feasibility-rules, giữ ID cũ và cập nhật tổng 281 API. |
| `D:\workspace\sti\artifacts\pentest-consistency-20261019\PTSC-STI_Pentest_UAT\06-danh-sach-man-hinh.md` | Cập nhật bản làm việc | Sửa mô tả FM05/FM06, trạng thái menu Nhiệm vụ và snapshot UI theo code hiện tại. |
| `D:\workspace\sti\artifacts\pentest-consistency-20261019\PTSC-STI_Pentest_UAT\appendices\api-endpoints.csv` | Cập nhật bản làm việc | Đồng bộ 281 API; sửa query source/level/category và tên wire filter của thông báo. |
| `D:\workspace\sti\artifacts\pentest-consistency-20261019\PTSC-STI_Pentest_UAT\appendices\api-inventory.json` | Cập nhật bản làm việc | Đồng bộ 281 API, tham số và kiểm tra đối chiếu OpenAPI sinh từ code. |
| `D:\workspace\sti\artifacts\pentest-consistency-20261019\PTSC-STI_Pentest_UAT\appendices\ui-inventory.json` | Cập nhật bản làm việc | Thay tham chiếu candidate/wildcard bằng 370 method/path cụ thể cho 51 mục UI. |
| `D:\workspace\sti\artifacts\pentest-consistency-20261019\PTSC-STI_Pentest_UAT\PTSC-STI_Ho-so-Pentest-Greybox.docx` | Cập nhật bản làm việc | Xuất lại hồ sơ kỹ thuật với 281 API và quota tệp đúng theo code. |
| `D:\workspace\sti\artifacts\pentest-consistency-20261019\PTSC-STI_Pentest_UAT\PTSC_STI_Userguide_final.docx` | Cập nhật bản làm việc | Cập nhật bản 2.1: Public Internet, đăng nhập, sinh mã khi triển khai, Lớp 2 khả thi, trình lại rồi sửa, quota và thao tác chấm/bình luận; giữ nguyên 47 ảnh. |
| `D:\workspace\sti\artifacts\pentest-consistency-20261019\PTSC-STI_Pentest_UAT\README.md` | Cập nhật bản làm việc | Bổ sung liên kết SRS r3 và hướng dẫn sử dụng 2.1. |
| `D:\workspace\sti\artifacts\pentest-consistency-20261019\PTSC-STI_Pentest_UAT\SRS-PTSC-STI-v1.1.0_20261019.docx` | Cập nhật bản làm việc | Cập nhật r3: cursor pagination, phạm vi Thư viện, bỏ yêu cầu áp dụng lại không có UI/API; quota riêng theo loại; 431 yêu cầu active và 3 mã đã gỡ. |
| `D:\workspace\sti\artifacts\pentest-consistency-20261019\PTSC-STI_Pentest_UAT_updated_20261019.zip` | Tạo | Gói bàn giao đủ 14 file, không chứa script hoặc bản sao gốc. |

Kiểm tra: 281 endpoint khớp Word/Markdown/CSV/JSON; 279 thao tác OpenAPI cộng hai endpoint báo cáo ẩn schema; không còn lỗi tên/vị trí tham số đã phát hiện; 370 tham chiếu UI hợp lệ; 47 ảnh gốc giữ nguyên byte. Không sửa code ứng dụng hoặc template Viettel. Chưa kiểm tra trực quan bố cục Word: không có LibreOffice và COM Word bị từ chối quyền. Đã bật cập nhật field khi mở Word. Không ghi đè được thư mục `C:\Users\tanpt\Desktop\PTSC-STI_Pentest_UAT` do giới hạn quyền ghi; bàn giao bản cập nhật và ZIP tại đường dẫn nêu trên.


### 2026-10-19 00:14:20 +07:00 — Chốt truy cập Public và chỉ giữ thông tin đã có trong hồ sơ pentest

| File | Thao tác | Nội dung và lý do |
| --- | --- | --- |
| `docs/security/greybox-pentest/01-yeu-cau-va-pham-vi.md` | Cập nhật | Chốt Public Internet theo mẫu final; bỏ mục báo thiếu/chờ xác nhận và nhắc bàn giao; giữ thông tin kỹ thuật, schema, quyền và nguồn dữ liệu cụ thể. |
| `docs/security/greybox-pentest/02-thong-tin-ky-thuat-va-phan-quyen.md` | Cập nhật | Chốt Public Internet theo mẫu final; bỏ mục báo thiếu/chờ xác nhận và nhắc bàn giao; giữ thông tin kỹ thuật, schema, quyền và nguồn dữ liệu cụ thể. |
| `docs/security/greybox-pentest/03-tai-khoan-va-du-lieu-kiem-thu.md` | Cập nhật | Chốt Public Internet theo mẫu final; bỏ mục báo thiếu/chờ xác nhận và nhắc bàn giao; giữ thông tin kỹ thuật, schema, quyền và nguồn dữ liệu cụ thể. |
| `docs/security/greybox-pentest/05-danh-sach-api.md` | Cập nhật | Chốt Public Internet theo mẫu final; bỏ mục báo thiếu/chờ xác nhận và nhắc bàn giao; giữ thông tin kỹ thuật, schema, quyền và nguồn dữ liệu cụ thể. |
| `docs/security/greybox-pentest/06-danh-sach-man-hinh.md` | Cập nhật | Chốt Public Internet theo mẫu final; bỏ mục báo thiếu/chờ xác nhận và nhắc bàn giao; giữ thông tin kỹ thuật, schema, quyền và nguồn dữ liệu cụ thể. |
| `docs/security/greybox-pentest/README.md` | Cập nhật | Chốt Public Internet theo mẫu final; bỏ mục báo thiếu/chờ xác nhận và nhắc bàn giao; giữ thông tin kỹ thuật, schema, quyền và nguồn dữ liệu cụ thể. |
| `docs/security/greybox-pentest/PTSC-STI_Ho-so-Pentest-Greybox.docx` | Cập nhật | Xuất lại Word từ nội dung đã tinh gọn; giữ kỹ thuật, xác thực, phân quyền và danh sách API. |
| `docs/security/greybox-pentest/appendices/api-endpoints.csv` | Cập nhật | Chốt Public Internet theo mẫu final; bỏ mục báo thiếu/chờ xác nhận và nhắc bàn giao; giữ thông tin kỹ thuật, schema, quyền và nguồn dữ liệu cụ thể. |
| `docs/security/greybox-pentest/appendices/api-inventory.json` | Cập nhật | Chốt Public Internet theo mẫu final; bỏ mục báo thiếu/chờ xác nhận và nhắc bàn giao; giữ thông tin kỹ thuật, schema, quyền và nguồn dữ liệu cụ thể. |
| `docs/security/greybox-pentest/appendices/api-schema-catalog.json` | Cập nhật | Chốt Public Internet theo mẫu final; bỏ mục báo thiếu/chờ xác nhận và nhắc bàn giao; giữ thông tin kỹ thuật, schema, quyền và nguồn dữ liệu cụ thể. |
| `docs/security/greybox-pentest/appendices/role-permissions.csv` | Cập nhật | Chốt Public Internet theo mẫu final; bỏ mục báo thiếu/chờ xác nhận và nhắc bàn giao; giữ thông tin kỹ thuật, schema, quyền và nguồn dữ liệu cụ thể. |
| `docs/security/greybox-pentest/appendices/ui-inventory.json` | Cập nhật | Chốt Public Internet theo mẫu final; bỏ mục báo thiếu/chờ xác nhận và nhắc bàn giao; giữ thông tin kỹ thuật, schema, quyền và nguồn dữ liệu cụ thể. |
| `docs/security/greybox-pentest/PTSC-STI_Pentest_UAT.zip` | Cập nhật | Đóng gói lại 12 tài liệu và phụ lục hiện hành. |
| `docs/security/greybox-pentest/_build/build_technical.py` | Cập nhật | Điều chỉnh xuất phụ lục và kiểm tra Public; loại placeholder khỏi đầu ra; đóng gói không sửa các mục changelog cũ. |
| `docs/security/greybox-pentest/_build/validate_package.py` | Cập nhật | Điều chỉnh xuất phụ lục và kiểm tra Public; loại placeholder khỏi đầu ra; đóng gói không sửa các mục changelog cũ. |
| `docs/security/greybox-pentest/_build/finalize_package.py` | Cập nhật | Điều chỉnh xuất phụ lục và kiểm tra Public; loại placeholder khỏi đầu ra; đóng gói không sửa các mục changelog cũ. |

Kiểm tra: 280 API khớp Word/Markdown/CSV/JSON; giữ 321 schema và 51 route UI; Public Internet thống nhất trong thông tin bàn giao và metadata. Đã kiểm tra hình toàn bộ 13 trang Word và toàn vẹn ZIP. Biểu mẫu final Viettel chỉ đọc, SHA-256 trước/sau `a028c91d80e9a833313e09c4eaeb7a396b25d13e190c614108ee62a1d7a6ee73`; biểu mẫu cũ cũng giữ nguyên. Không sửa mã ứng dụng.


### 2026-10-18 23:40:55 +07:00 — Bỏ nội dung nhắc lại biểu mẫu và bổ sung dữ liệu kỹ thuật cụ thể

| File | Thao tác | Nội dung và lý do |
| --- | --- | --- |
| `docs/security/greybox-pentest/01-yeu-cau-va-pham-vi.md` | Cập nhật / tạo | Giữ giá trị bàn giao có căn cứ; thay câu yêu cầu, persona giả định và nhãn quyền chung bằng thông tin cụ thể. |
| `docs/security/greybox-pentest/02-thong-tin-ky-thuat-va-phan-quyen.md` | Cập nhật / tạo | Giữ giá trị bàn giao có căn cứ; thay câu yêu cầu, persona giả định và nhãn quyền chung bằng thông tin cụ thể. |
| `docs/security/greybox-pentest/03-tai-khoan-va-du-lieu-kiem-thu.md` | Cập nhật / tạo | Giữ giá trị bàn giao có căn cứ; thay câu yêu cầu, persona giả định và nhãn quyền chung bằng thông tin cụ thể. |
| `docs/security/greybox-pentest/05-danh-sach-api.md` | Cập nhật / tạo | Giữ giá trị bàn giao có căn cứ; thay câu yêu cầu, persona giả định và nhãn quyền chung bằng thông tin cụ thể. |
| `docs/security/greybox-pentest/06-danh-sach-man-hinh.md` | Cập nhật / tạo | Giữ giá trị bàn giao có căn cứ; thay câu yêu cầu, persona giả định và nhãn quyền chung bằng thông tin cụ thể. |
| `docs/security/greybox-pentest/README.md` | Cập nhật / tạo | Giữ giá trị bàn giao có căn cứ; thay câu yêu cầu, persona giả định và nhãn quyền chung bằng thông tin cụ thể. |
| `docs/security/greybox-pentest/PTSC-STI_Ho-so-Pentest-Greybox.docx` | Cập nhật / tạo | Giữ giá trị bàn giao có căn cứ; thay câu yêu cầu, persona giả định và nhãn quyền chung bằng thông tin cụ thể. |
| `docs/security/greybox-pentest/appendices/api-endpoints.csv` | Cập nhật / tạo | Giữ giá trị bàn giao có căn cứ; thay câu yêu cầu, persona giả định và nhãn quyền chung bằng thông tin cụ thể. |
| `docs/security/greybox-pentest/appendices/api-inventory.json` | Cập nhật / tạo | Giữ giá trị bàn giao có căn cứ; thay câu yêu cầu, persona giả định và nhãn quyền chung bằng thông tin cụ thể. |
| `docs/security/greybox-pentest/appendices/api-schema-catalog.json` | Cập nhật / tạo | Giữ giá trị bàn giao có căn cứ; thay câu yêu cầu, persona giả định và nhãn quyền chung bằng thông tin cụ thể. |
| `docs/security/greybox-pentest/appendices/role-permissions.csv` | Cập nhật / tạo | Giữ giá trị bàn giao có căn cứ; thay câu yêu cầu, persona giả định và nhãn quyền chung bằng thông tin cụ thể. |
| `docs/security/greybox-pentest/appendices/ui-inventory.json` | Cập nhật / tạo | Giữ giá trị bàn giao có căn cứ; thay câu yêu cầu, persona giả định và nhãn quyền chung bằng thông tin cụ thể. |
| `docs/security/greybox-pentest/PTSC-STI_Pentest_UAT.zip` | Cập nhật / tạo | Giữ giá trị bàn giao có căn cứ; thay câu yêu cầu, persona giả định và nhãn quyền chung bằng thông tin cụ thể. |
| `docs/security/greybox-pentest/04-quy-tac-bao-cao-va-nghiem-thu.md` | Bỏ khỏi bộ hiện hành | Bỏ yêu cầu/quy tắc báo cáo chung không cung cấp dữ liệu kỹ thuật; nội dung cũ giữ trong general-v2.zip. |
| `docs/security/greybox-pentest/_archive/general-v2.zip` | Lưu phiên bản | Giữ trọn bộ bàn giao trước lần biên tập này. |
| `docs/security/greybox-pentest/_archive/README.md` | Cập nhật | Ghi vị trí bản bàn giao trước lần bỏ nội dung trùng lặp. |
| `docs/security/greybox-pentest/_build/pentest-test-cases.csv` | Di chuyển | Giữ dữ liệu kiểm tra nội bộ ngoài bộ phụ lục bàn giao. |
| `docs/security/greybox-pentest/_build/coverage-validation.json` | Di chuyển | Giữ dữ liệu kiểm tra nội bộ ngoài bộ phụ lục bàn giao. |
| `docs/security/greybox-pentest/_build/build_docx.py` | Cập nhật / tạo script hỗ trợ | Trích AST, xuất Word, kiểm tra liên kết/schema/endpoint và đóng gói tài liệu hiện hành. |
| `docs/security/greybox-pentest/_build/build_technical.py` | Cập nhật / tạo script hỗ trợ | Trích AST, xuất Word, kiểm tra liên kết/schema/endpoint và đóng gói tài liệu hiện hành. |
| `docs/security/greybox-pentest/_build/finalize_package.py` | Cập nhật / tạo script hỗ trợ | Trích AST, xuất Word, kiểm tra liên kết/schema/endpoint và đóng gói tài liệu hiện hành. |
| `docs/security/greybox-pentest/_build/validate_package.py` | Cập nhật / tạo script hỗ trợ | Trích AST, xuất Word, kiểm tra liên kết/schema/endpoint và đóng gói tài liệu hiện hành. |

Kiểm tra: 280 mục API khớp ID giữa Word/Markdown/CSV/JSON; dependency/mã quyền lấy từ router và các cơ chế cookie/SSE/SSO đã đối chiếu handler. Ma trận vai trò có 29 cặp group role, 22 cặp có grant và 26 quyền nền. Kiểm tra body LoginRequest/ResetPasswordRequest, refresh cookie, liên kết và ZIP. Word xuất bằng Microsoft Word, kiểm tra hình 13 trang. Không lặp checklist cấp tài khoản, lịch, điều khoản báo cáo hoặc nhãn TEST giả định trong tài liệu bàn giao. Thông tin tài khoản, ID fixture và cấu hình triển khai chưa có được ghi là chưa có. Biểu mẫu Viettel giữ nguyên SHA-256 `2d5520626e2844895e08572a7c89dfcd5e6e13d2c8705dc60a99ed5644c02689`. Không chạy pentest, không đọc credential hoặc sửa mã ứng dụng.


### 2026-10-18 22:59:58 +07:00 — Tinh gọn bộ pentest UAT và ưu tiên tài liệu kỹ thuật API

| File | Thao tác | Nội dung và lý do |
| --- | --- | --- |
| `docs/security/greybox-pentest/01-yeu-cau-va-pham-vi.md` | Cập nhật / tạo bản hiện hành | UAT sti-stage, VPN Viettel hiện có; ưu tiên kỹ thuật/API, tài khoản theo role; bỏ lịch và ràng buộc một user/ba vòng. |
| `docs/security/greybox-pentest/02-thong-tin-ky-thuat-va-phan-quyen.md` | Cập nhật / tạo bản hiện hành | UAT sti-stage, VPN Viettel hiện có; ưu tiên kỹ thuật/API, tài khoản theo role; bỏ lịch và ràng buộc một user/ba vòng. |
| `docs/security/greybox-pentest/03-tai-khoan-va-du-lieu-kiem-thu.md` | Cập nhật / tạo bản hiện hành | UAT sti-stage, VPN Viettel hiện có; ưu tiên kỹ thuật/API, tài khoản theo role; bỏ lịch và ràng buộc một user/ba vòng. |
| `docs/security/greybox-pentest/04-quy-tac-bao-cao-va-nghiem-thu.md` | Cập nhật / tạo bản hiện hành | UAT sti-stage, VPN Viettel hiện có; ưu tiên kỹ thuật/API, tài khoản theo role; bỏ lịch và ràng buộc một user/ba vòng. |
| `docs/security/greybox-pentest/05-danh-sach-api.md` | Cập nhật / tạo bản hiện hành | UAT sti-stage, VPN Viettel hiện có; ưu tiên kỹ thuật/API, tài khoản theo role; bỏ lịch và ràng buộc một user/ba vòng. |
| `docs/security/greybox-pentest/06-danh-sach-man-hinh.md` | Cập nhật / tạo bản hiện hành | UAT sti-stage, VPN Viettel hiện có; ưu tiên kỹ thuật/API, tài khoản theo role; bỏ lịch và ràng buộc một user/ba vòng. |
| `docs/security/greybox-pentest/README.md` | Cập nhật / tạo bản hiện hành | UAT sti-stage, VPN Viettel hiện có; ưu tiên kỹ thuật/API, tài khoản theo role; bỏ lịch và ràng buộc một user/ba vòng. |
| `docs/security/greybox-pentest/PTSC-STI_Ho-so-Pentest-Greybox.docx` | Cập nhật / tạo bản hiện hành | UAT sti-stage, VPN Viettel hiện có; ưu tiên kỹ thuật/API, tài khoản theo role; bỏ lịch và ràng buộc một user/ba vòng. |
| `docs/security/greybox-pentest/appendices/api-endpoints.csv` | Cập nhật / tạo bản hiện hành | UAT sti-stage, VPN Viettel hiện có; ưu tiên kỹ thuật/API, tài khoản theo role; bỏ lịch và ràng buộc một user/ba vòng. |
| `docs/security/greybox-pentest/appendices/api-inventory.json` | Cập nhật / tạo bản hiện hành | UAT sti-stage, VPN Viettel hiện có; ưu tiên kỹ thuật/API, tài khoản theo role; bỏ lịch và ràng buộc một user/ba vòng. |
| `docs/security/greybox-pentest/appendices/api-schema-catalog.json` | Cập nhật / tạo bản hiện hành | UAT sti-stage, VPN Viettel hiện có; ưu tiên kỹ thuật/API, tài khoản theo role; bỏ lịch và ràng buộc một user/ba vòng. |
| `docs/security/greybox-pentest/appendices/coverage-validation.json` | Cập nhật / tạo bản hiện hành | UAT sti-stage, VPN Viettel hiện có; ưu tiên kỹ thuật/API, tài khoản theo role; bỏ lịch và ràng buộc một user/ba vòng. |
| `docs/security/greybox-pentest/appendices/pentest-test-cases.csv` | Cập nhật / tạo bản hiện hành | UAT sti-stage, VPN Viettel hiện có; ưu tiên kỹ thuật/API, tài khoản theo role; bỏ lịch và ràng buộc một user/ba vòng. |
| `docs/security/greybox-pentest/appendices/ui-inventory.json` | Cập nhật / tạo bản hiện hành | UAT sti-stage, VPN Viettel hiện có; ưu tiên kỹ thuật/API, tài khoản theo role; bỏ lịch và ràng buộc một user/ba vòng. |
| `docs/security/greybox-pentest/PTSC-STI_Pentest_UAT.zip` | Cập nhật / tạo bản hiện hành | UAT sti-stage, VPN Viettel hiện có; ưu tiên kỹ thuật/API, tài khoản theo role; bỏ lịch và ràng buộc một user/ba vòng. |
| `docs/security/greybox-pentest/_archive/general-v1/01-yeu-cau-va-pham-vi.md` | Lưu bản cũ / di chuyển | Tách bản cũ khỏi bộ bàn giao; không áp dụng phạm vi production/một user và lịch trước đây. |
| `docs/security/greybox-pentest/_archive/general-v1/02-thong-tin-ky-thuat-va-phan-quyen.md` | Lưu bản cũ / di chuyển | Tách bản cũ khỏi bộ bàn giao; không áp dụng phạm vi production/một user và lịch trước đây. |
| `docs/security/greybox-pentest/_archive/general-v1/03-tai-khoan-va-du-lieu-kiem-thu.md` | Lưu bản cũ / di chuyển | Tách bản cũ khỏi bộ bàn giao; không áp dụng phạm vi production/một user và lịch trước đây. |
| `docs/security/greybox-pentest/_archive/general-v1/04-quy-tac-bao-cao-va-nghiem-thu.md` | Lưu bản cũ / di chuyển | Tách bản cũ khỏi bộ bàn giao; không áp dụng phạm vi production/một user và lịch trước đây. |
| `docs/security/greybox-pentest/_archive/general-v1/_build/build_docx.py` | Lưu bản cũ / di chuyển | Tách bản cũ khỏi bộ bàn giao; không áp dụng phạm vi production/một user và lịch trước đây. |
| `docs/security/greybox-pentest/_archive/general-v1/PTSC-STI_Ho-so-Pentest-Greybox.docx` | Lưu bản cũ / di chuyển | Tách bản cũ khỏi bộ bàn giao; không áp dụng phạm vi production/một user và lịch trước đây. |
| `docs/security/greybox-pentest/_archive/general-v1/README.md` | Lưu bản cũ / di chuyển | Tách bản cũ khỏi bộ bàn giao; không áp dụng phạm vi production/một user và lịch trước đây. |
| `docs/security/greybox-pentest/_archive/README.md` | Tạo hướng dẫn lịch sử | Tách bản cũ khỏi bộ bàn giao; không áp dụng phạm vi production/một user và lịch trước đây. |
| `docs/security/greybox-pentest/_archive/standard-user/01-scope-and-handover.md` | Lưu bản cũ / di chuyển | Tách bản cũ khỏi bộ bàn giao; không áp dụng phạm vi production/một user và lịch trước đây. |
| `docs/security/greybox-pentest/_archive/standard-user/02-technical-and-authorization.md` | Lưu bản cũ / di chuyển | Tách bản cũ khỏi bộ bàn giao; không áp dụng phạm vi production/một user và lịch trước đây. |
| `docs/security/greybox-pentest/_archive/standard-user/03-account-and-test-data.md` | Lưu bản cũ / di chuyển | Tách bản cũ khỏi bộ bàn giao; không áp dụng phạm vi production/một user và lịch trước đây. |
| `docs/security/greybox-pentest/_archive/standard-user/04-rules-reporting-and-acceptance.md` | Lưu bản cũ / di chuyển | Tách bản cũ khỏi bộ bàn giao; không áp dụng phạm vi production/một user và lịch trước đây. |
| `docs/security/greybox-pentest/_archive/standard-user/05-api-reference.md` | Lưu bản cũ / di chuyển | Tách bản cũ khỏi bộ bàn giao; không áp dụng phạm vi production/một user và lịch trước đây. |
| `docs/security/greybox-pentest/_archive/standard-user/06-ui-guide.md` | Lưu bản cũ / di chuyển | Tách bản cũ khỏi bộ bàn giao; không áp dụng phạm vi production/một user và lịch trước đây. |
| `docs/security/greybox-pentest/_archive/standard-user/07-test-case-catalogue.md` | Lưu bản cũ / di chuyển | Tách bản cũ khỏi bộ bàn giao; không áp dụng phạm vi production/một user và lịch trước đây. |
| `docs/security/greybox-pentest/_archive/standard-user/_build/build_docx.py` | Lưu bản cũ / di chuyển | Tách bản cũ khỏi bộ bàn giao; không áp dụng phạm vi production/một user và lịch trước đây. |
| `docs/security/greybox-pentest/_archive/standard-user/_build/build_test_catalogue.py` | Lưu bản cũ / di chuyển | Tách bản cũ khỏi bộ bàn giao; không áp dụng phạm vi production/một user và lịch trước đây. |
| `docs/security/greybox-pentest/_archive/standard-user/_build/extract_api.py` | Lưu bản cũ / di chuyển | Tách bản cũ khỏi bộ bàn giao; không áp dụng phạm vi production/một user và lịch trước đây. |
| `docs/security/greybox-pentest/_archive/standard-user/_build/finalize_package.py` | Lưu bản cũ / di chuyển | Tách bản cũ khỏi bộ bàn giao; không áp dụng phạm vi production/một user và lịch trước đây. |
| `docs/security/greybox-pentest/_archive/standard-user/appendices/api-inventory.json` | Lưu bản cũ / di chuyển | Tách bản cũ khỏi bộ bàn giao; không áp dụng phạm vi production/một user và lịch trước đây. |
| `docs/security/greybox-pentest/_archive/standard-user/appendices/api-schema-catalog.json` | Lưu bản cũ / di chuyển | Tách bản cũ khỏi bộ bàn giao; không áp dụng phạm vi production/một user và lịch trước đây. |
| `docs/security/greybox-pentest/_archive/standard-user/appendices/coverage-validation.json` | Lưu bản cũ / di chuyển | Tách bản cũ khỏi bộ bàn giao; không áp dụng phạm vi production/một user và lịch trước đây. |
| `docs/security/greybox-pentest/_archive/standard-user/appendices/pentest-test-cases.csv` | Lưu bản cũ / di chuyển | Tách bản cũ khỏi bộ bàn giao; không áp dụng phạm vi production/một user và lịch trước đây. |
| `docs/security/greybox-pentest/_archive/standard-user/appendices/repository-tests-inventory.csv` | Lưu bản cũ / di chuyển | Tách bản cũ khỏi bộ bàn giao; không áp dụng phạm vi production/một user và lịch trước đây. |
| `docs/security/greybox-pentest/_archive/standard-user/appendices/ui-inventory.json` | Lưu bản cũ / di chuyển | Tách bản cũ khỏi bộ bàn giao; không áp dụng phạm vi production/một user và lịch trước đây. |
| `docs/security/greybox-pentest/_archive/standard-user/PTSC-STI_Greybox_Standard-User_Package.docx` | Lưu bản cũ / di chuyển | Tách bản cũ khỏi bộ bàn giao; không áp dụng phạm vi production/một user và lịch trước đây. |
| `docs/security/greybox-pentest/_archive/standard-user/PTSC-STI_Greybox_Standard-User_Package_VI.docx` | Lưu bản cũ / di chuyển | Tách bản cũ khỏi bộ bàn giao; không áp dụng phạm vi production/một user và lịch trước đây. |
| `docs/security/greybox-pentest/_archive/standard-user/README.md` | Lưu bản cũ / di chuyển | Tách bản cũ khỏi bộ bàn giao; không áp dụng phạm vi production/một user và lịch trước đây. |
| `docs/security/greybox-pentest/_archive/standard-user/vi/01-pham-vi-va-ban-giao.md` | Lưu bản cũ / di chuyển | Tách bản cũ khỏi bộ bàn giao; không áp dụng phạm vi production/một user và lịch trước đây. |
| `docs/security/greybox-pentest/_archive/standard-user/vi/02-ky-thuat-va-phan-quyen.md` | Lưu bản cũ / di chuyển | Tách bản cũ khỏi bộ bàn giao; không áp dụng phạm vi production/một user và lịch trước đây. |
| `docs/security/greybox-pentest/_archive/standard-user/vi/03-tai-khoan-va-du-lieu-kiem-thu.md` | Lưu bản cũ / di chuyển | Tách bản cũ khỏi bộ bàn giao; không áp dụng phạm vi production/một user và lịch trước đây. |
| `docs/security/greybox-pentest/_archive/standard-user/vi/04-quy-tac-bao-cao-va-nghiem-thu.md` | Lưu bản cũ / di chuyển | Tách bản cũ khỏi bộ bàn giao; không áp dụng phạm vi production/một user và lịch trước đây. |
| `docs/security/greybox-pentest/_archive/standard-user/vi/05-tai-lieu-api.md` | Lưu bản cũ / di chuyển | Tách bản cũ khỏi bộ bàn giao; không áp dụng phạm vi production/một user và lịch trước đây. |
| `docs/security/greybox-pentest/_archive/standard-user/vi/06-huong-dan-ui.md` | Lưu bản cũ / di chuyển | Tách bản cũ khỏi bộ bàn giao; không áp dụng phạm vi production/một user và lịch trước đây. |
| `docs/security/greybox-pentest/_archive/standard-user/vi/07-danh-muc-test-cases.md` | Lưu bản cũ / di chuyển | Tách bản cũ khỏi bộ bàn giao; không áp dụng phạm vi production/một user và lịch trước đây. |
| `docs/security/greybox-pentest/_archive/standard-user/vi/08-ke-hoach-thuc-hien-pentest.md` | Lưu bản cũ / di chuyển | Tách bản cũ khỏi bộ bàn giao; không áp dụng phạm vi production/một user và lịch trước đây. |
| `docs/security/greybox-pentest/_archive/standard-user/vi/_build/build_docx.py` | Lưu bản cũ / di chuyển | Tách bản cũ khỏi bộ bàn giao; không áp dụng phạm vi production/một user và lịch trước đây. |
| `docs/security/greybox-pentest/_archive/standard-user/vi/_build/build_vi_package.py` | Lưu bản cũ / di chuyển | Tách bản cũ khỏi bộ bàn giao; không áp dụng phạm vi production/một user và lịch trước đây. |
| `docs/security/greybox-pentest/_archive/standard-user/vi/appendices/translation-validation.json` | Lưu bản cũ / di chuyển | Tách bản cũ khỏi bộ bàn giao; không áp dụng phạm vi production/một user và lịch trước đây. |
| `docs/security/greybox-pentest/_archive/standard-user/vi/phu-luc-danh-muc-kiem-thu-repository-vi.csv` | Lưu bản cũ / di chuyển | Tách bản cũ khỏi bộ bàn giao; không áp dụng phạm vi production/một user và lịch trước đây. |
| `docs/security/greybox-pentest/_archive/standard-user/vi/phu-luc-danh-muc-test-cases-vi.csv` | Lưu bản cũ / di chuyển | Tách bản cũ khỏi bộ bàn giao; không áp dụng phạm vi production/một user và lịch trước đây. |
| `docs/security/greybox-pentest/_archive/standard-user/vi/README.md` | Lưu bản cũ / di chuyển | Tách bản cũ khỏi bộ bàn giao; không áp dụng phạm vi production/một user và lịch trước đây. |
| `docs/security/greybox-pentest/_build/build_docx.py` | Cập nhật / tạo script hỗ trợ | Trích AST, xuất Word, kiểm tra liên kết/schema/endpoint và đóng gói tài liệu hiện hành. |
| `docs/security/greybox-pentest/_build/build_technical.py` | Cập nhật / tạo script hỗ trợ | Trích AST, xuất Word, kiểm tra liên kết/schema/endpoint và đóng gói tài liệu hiện hành. |
| `docs/security/greybox-pentest/_build/finalize_package.py` | Cập nhật / tạo script hỗ trợ | Trích AST, xuất Word, kiểm tra liên kết/schema/endpoint và đóng gói tài liệu hiện hành. |
| `docs/security/greybox-pentest/_build/validate_package.py` | Cập nhật / tạo script hỗ trợ | Trích AST, xuất Word, kiểm tra liên kết/schema/endpoint và đóng gói tài liệu hiện hành. |
| `artifacts/pentest-timeline-20261012/delivery.md` | Cập nhật | Đánh dấu lịch cũ không còn áp dụng; trỏ tới bộ kỹ thuật UAT. |

Kiểm tra: 280 mục API trong Markdown/CSV/JSON/Word khớp ID; 321 schema tham chiếu AST; 18 ca trọng tâm và 280 ca API đều NOT EXECUTED. Kiểm tra LoginRequest/ResetPasswordRequest, refresh cookie, liên kết và ZIP. Word xuất PDF bằng Microsoft Word, kiểm tra hình 13 trang. Biểu mẫu Viettel không thay đổi (SHA-256 bản nhận: `2d5520626e2844895e08572a7c89dfcd5e6e13d2c8705dc60a99ed5644c02689`). Không chạy pentest, không tạo tài khoản/fixture, không sửa code ứng dụng. Danh mục UI giữ snapshot tham chiếu cũ và được ghi rõ cần đối chiếu UAT.


### 2026-10-14 11:50:24 +07:00 — Pull `main` lên e733a846 và gỡ conflict ở docs/README.md

- Cập nhật `docs/README.md`: resolve conflict khi `git stash pop` sau pull — giữ câu Diataxis bản repo (`Tutorial / How-to / Reference / Explanation; phần dựng stack do`) và dòng liên kết sang changelog này.
- Giữ nguyên 2 dòng bổ sung quy ước ghi changelog ở `AGENTS.md` (mục Project-Specific Guidelines) — bản stash áp sạch, không conflict.
- Phạm vi pull: 117 commit `77285728 → e733a846` (main ← stage ← dev), 1.158 file. Không sửa code ứng dụng; chỉ hai file tài liệu trên.

### 2026-10-11 18:22:08 +07:00 — Xác nhận video v5

- Cập nhật `docs/Kich_ban_video_full_luong_hai_goc_nhin_v5.md`: bổ sung kết quả kiểm tra bản xuất; timeline giữ nguyên, chuyển cảnh 2 giây, giải mã toàn bộ thành công, thời lượng 368,9/271 giây.
- Tạo `artifacts/video-multi-role-v5/qa.json`: bằng chứng thông số và kiểm tra media.


### 2026-10-11 18:13:51 +07:00 — Điều chỉnh chuyển cảnh video v5

- Tạo `docs/Kich_ban_video_full_luong_hai_goc_nhin_v5.md`: ghi phạm vi chỉ đổi hiệu ứng chuyển bước thành 2 giây, giữ nguyên nội dung và timeline; dẫn tới bản v5 và nguồn v4.
- Tạo `artifacts/video-multi-role-v5/timeline.json` khi xuất video: lưu timeline gốc và thông số chuyển cảnh 2 giây.
- Giữ nguyên các tài liệu/bản video trước; kiểm tra media được lưu tại `artifacts/video-multi-role-v5/qa.json` sau xuất.


### 2026-10-11 16:16:26 +07:00 — Rút thời gian chờ tĩnh, ưu tiên nhịp thao tác trong video v3

- Cập nhật `docs/Kich_ban_video_tao_va_nop_y_tuong.md`: timeline theo thao tác, thời lượng mới 67,9/97,9 giây, nguồn hiệu ứng nhập và QA thực tế; không giữ mốc thời gian kịch bản cũ.
- Cập nhật `artifacts/video-create-submit/render_video.py` và `timeline.json`: bỏ các khoảng đọc dài, nhập văn bản dài bằng hiện dần pixel từ ảnh UI thật; chấm trỏ đứng yên, hoàn tất nhập giữ khoảng 0,45 giây; chuyển cảnh khoảng 1 giây. Nhạc và thời lượng bản ghép tính theo timeline mới.
- Tạo `action-review-v3.jpg`, cập nhật ảnh preview/contact-sheet, xuất `PTSC_STI_02_Tao_va_nop_y_tuong_v3.mp4` (2.037 khung, 67,9 giây) và `PTSC_STI_01_02_Dang_nhap_Tao_va_nop_y_tuong_v3.mp4` (2.937 khung, 97,9 giây). Giữ style, phụ đề và các bản cũ. FFprobe xác nhận Full HD 30 fps, H.264/AAC; giải mã toàn bộ hai video không lỗi. Không thao tác/nộp thêm trên stage.

### 2026-10-11 15:49:21 +07:00 — Điều chỉnh chấm trỏ và chuyển cảnh video

- Cập nhật `docs/Kich_ban_video_tao_va_nop_y_tuong.md` và `docs/Kich_ban_clip_dang_nhap_30s.md`: dẫn bản v2/v4, ghi chấm trỏ đứng yên ở vùng trống khi nhập liệu, thời gian chuyển cảnh phần 02 là 1 giây, mốc Tiếp tục và Hiện trạng mới.
- Cập nhật hai `artifacts/video-*/render_video.py`, timeline và ảnh kiểm tra: bỏ chuyển động chấm trỏ khi nhập, chuyển cảnh phần 02 thống nhất 30 khung, giảm các khoảng trường trống về 1 giây và giữ thời gian đọc nội dung. Tạo `typing-review-v2.jpg` để kiểm tra vị trí chấm trỏ ở 9 nhóm trường.
- Xuất mới `PTSC_STI_Dang_nhap_gioi_thieu_30s_v4.mp4`, `PTSC_STI_02_Tao_va_nop_y_tuong_135s_v2.mp4` và `PTSC_STI_01_02_Dang_nhap_Tao_va_nop_y_tuong_v2.mp4`; giữ các video cũ. Full HD 30 fps, thời lượng 30/135/165 giây.

### 2026-10-11 15:29:36 +07:00 — Dựng phần Tạo và nộp ý tưởng theo style video đã duyệt

| File | Thao tác | Nội dung thay đổi |
| --- | --- | --- |
| [Kich_ban_video_tao_va_nop_y_tuong.md](Kich_ban_video_tao_va_nop_y_tuong.md) | Tạo | Kịch bản 23 nhóm thao tác/5 bước trong 135 giây; phụ đề riêng theo thao tác, nguồn UI, hồ sơ #37, phân biệt gom tệp và upload, cách tái tạo và kết quả QA thực tế. |
| [Ke_hoach_video_huong_dan_SKCT_nguoi_dung.md](Ke_hoach_video_huong_dan_SKCT_nguoi_dung.md) | Cập nhật | Ghi yêu cầu video hiện hành theo style v3 và dẫn sang hai kịch bản mới; giữ bộ GIF riêng, bỏ mô tả clip đăng nhập là đã thay thế; chốt hồ sơ #37 cho các phần video tiếp theo. |
| [render_video.py](../artifacts/video-create-submit/render_video.py) · [timeline.json](../artifacts/video-create-submit/timeline.json) | Tạo | Tái dùng nền, màu, chữ, chấm xanh và vòng lan tỏa của v3; cắt/phóng vùng UI thật, dựng nhịp từ 41 shot, phụ đề dưới khung, nhạc nền cùng phong cách; xuất phần 02 và bản ghép 01+02. |
| [make_evidence.py](../artifacts/video-create-submit/make_evidence.py) · [Minh_chung_checklist_DEMO.png](../artifacts/video-create-submit/Minh_chung_checklist_DEMO.png) | Tạo | Minh chứng đào tạo gốc cho ví dụ số hóa checklist, không chứa dữ liệu nội bộ hay credentials; kiểm tra trực quan rồi đính kèm/nộp lên stage. |
| `artifacts/video-create-submit/raw/*.png` · [layout-review.jpg](../artifacts/video-create-submit/layout-review.jpg) · [contact-sheet.jpg](../artifacts/video-create-submit/contact-sheet.jpg) · [join-check.png](../artifacts/video-create-submit/join-check.png) | Tạo | Ảnh trạng thái UI nhập/chọn/nộp và kiểm chứng tệp, ảnh rà bố cục và cảnh nối; các ảnh preview tương ứng được lưu cùng thư mục video. |
| [PTSC_STI_02_Tao_va_nop_y_tuong_135s.mp4](../artifacts/video-create-submit/PTSC_STI_02_Tao_va_nop_y_tuong_135s.mp4) · [PTSC_STI_01_02_Dang_nhap_Tao_va_nop_y_tuong.mp4](../artifacts/video-create-submit/PTSC_STI_01_02_Dang_nhap_Tao_va_nop_y_tuong.mp4) | Tạo | Phần Tạo và nộp ý tưởng dài 2:15; bản ghép với clip đăng nhập v3 dài 2:45. Giữ style đã được người dùng chấp thuận; phụ đề đổi theo từng thao tác, chưa lồng tiếng. |

Kiểm tra thực tế: tạo và nộp một hồ sơ demo dưới quyền member Huỳnh Minh Nhẫn trên `sti-stage.ptsc.com.vn`, nhận `/proposals/37` với trạng thái Đã nộp, 1/11 và 1 tệp. Đã mở tab Tệp đính kèm và giai đoạn Tiếp nhận để xác nhận PNG 93,0 KB tồn tại. Cảnh bổ sung nút Lưu nháp/Tiếp tục lấy từ một biểu mẫu chưa nộp rồi bỏ, không tạo thêm hồ sơ. Video dựng từ ảnh UI thực tế và con trỏ/nhịp dựng; không mô tả là bản ghi màn hình liên tục. ffprobe xác nhận hai MP4 H.264 1920 × 1080, 30 fps, 4.050/4.950 khung, 135.000000/165.000000 giây, audio AAC 48 kHz cùng thời lượng. FFmpeg giải mã toàn bộ không lỗi; đã kiểm bố cục, các cảnh đại diện, màn hình nộp thành công và ranh giới nối 30 giây. Không sửa mã ứng dụng, không thực hiện bước phê duyệt, không thay đổi video đăng nhập v3.

### 2026-10-11 11:29:31 +07:00 — Đổi con trỏ video thành chấm tròn với hiệu ứng lan tỏa

| File | Thao tác | Nội dung thay đổi |
| --- | --- | --- |
| [render_video.py](../artifacts/video-login-preview/render_video.py) | Cập nhật | Thay con trỏ mũi tên bằng một chấm xanh viền trắng; vẽ khử răng cưa và hai vòng lan tỏa nở rộng, mờ dần khi nhấn. Xuất bản v3, giữ video v2. |
| [Kich_ban_clip_dang_nhap_30s.md](Kich_ban_clip_dang_nhap_30s.md) | Cập nhật | Ghi hình thức con trỏ mới và đổi liên kết bàn giao sang video v3. |
| [PTSC_STI_Dang_nhap_gioi_thieu_30s_v3.mp4](../artifacts/video-login-preview/PTSC_STI_Dang_nhap_gioi_thieu_30s_v3.mp4) · [contact-sheet.jpg](../artifacts/video-login-preview/contact-sheet.jpg) · [dot-click-exported.png](../artifacts/video-login-preview/dot-click-exported.png) | Tạo video; cập nhật/tạo ảnh kiểm tra | Tái xuất clip với chấm và vòng lan tỏa; giữ kịch bản, phụ đề, nhạc nền và thời lượng 30 giây. Timeline được tái xuất với nội dung không đổi. |

Kiểm tra thực tế: ffprobe xác nhận video H.264 1920 × 1080, 30 fps, 900 khung; video và AAC cùng dài 30.000000 giây. FFmpeg giải mã toàn bộ không lỗi. Đã xem ảnh trích từ MP4 tại thời điểm nhấn Đăng nhập và cảnh chấm trỏ trên Tổng quan; không còn mũi tên trong con trỏ dựng.

### 2026-10-11 11:25:21 +07:00 — Dựng lại clip thử đăng nhập và giới thiệu PTSC STI 30 giây

| File | Thao tác | Nội dung thay đổi |
| --- | --- | --- |
| [Kich_ban_clip_dang_nhap_30s.md](Kich_ban_clip_dang_nhap_30s.md) | Cập nhật | Áp dụng yêu cầu mới dựng video theo style bản MP4 tham chiếu; 9 cảnh với phụ đề dưới giao diện thay đổi theo từng bước; ghi nguồn stage, URL sử dụng chính thức, dữ liệu đăng nhập minh họa và cách tái tạo. |
| [render_video.py](../artifacts/video-login-preview/render_video.py) | Tạo artifact hỗ trợ | Dựng nền navy, lưới, logo, khung UI thật, hiệu ứng nhập tài khoản minh họa, con trỏ và từ khóa phụ đề vàng; tổng hợp nhạc nền riêng, xuất Full HD 30 fps. |
| [timeline.json](../artifacts/video-login-preview/timeline.json) | Tạo | Ghi mốc thời gian 9 cảnh và phụ đề để tiếp tục chỉnh dựng. |
| [PTSC_STI_Dang_nhap_gioi_thieu_30s_v2.mp4](../artifacts/video-login-preview/PTSC_STI_Dang_nhap_gioi_thieu_30s_v2.mp4) · [contact-sheet.jpg](../artifacts/video-login-preview/contact-sheet.jpg) | Tạo video và ảnh kiểm tra | Bản thử 30 giây: đăng nhập → Tổng quan → Ý tưởng của tôi/Việc cần tôi làm → mở biểu mẫu tạo ý tưởng; phụ đề nằm dưới khung giao diện, nhạc nền nhẹ, chưa lồng tiếng. |

Kiểm tra thực tế: ffprobe xác nhận H.264 1920 × 1080, 30 fps, 900 khung, thời lượng video và AAC đều 30.000000 giây; FFmpeg giải mã toàn video không lỗi. Đã xem 9 cảnh đại diện và chuyển cảnh; sửa khung nhấn cuối để bao quanh bước Thông tin chung. Ảnh UI mới lấy từ stage dưới quyền member không giữ chức danh; thao tác nhập email/mật khẩu và con trỏ được dựng minh họa, không phải đăng nhập thành công bằng tài khoản minh họa. Không đưa mật khẩu thật vào video hoặc mã dựng; không tạo/nộp hồ sơ trong lần lấy cảnh. File tham chiếu và bộ GIF trước giữ nguyên.

### 2026-10-09 08:40:40 +07:00 — Hoàn tất kế hoạch timeline pentest standard-user và khôi phục bàn giao workflow

| File | Thao tác | Nội dung thay đổi |
| --- | --- | --- |
| `C:\Users\tanpt\Desktop\New folder (2)\Plan Pentest STI.xlsx` | Tạo và hoàn thiện bản bàn giao | Workbook tiếng Anh theo template `Plan chấm thầu STI.xlsx`, giữ nguyên nguồn; 5 sheet, 13 WBS tổng hợp, 30 work package chi tiết, Gantt từ 12/10 đến 20/11/2026, 3 đợt full-cycle và retest riêng ở đợt 2/3, checklist điều kiện bắt đầu và sổ retrospective/khắc phục trống. |
| [schedule.json](../artifacts/pentest-timeline-20261012/schedule.json) | Tạo trong workflow; cập nhật khi khôi phục | Kế hoạch ưu tiên 80/20 với checkpoint 14/10, báo cáo tiến độ mặc định 16/10, retrospective dự kiến 19/10; làm rõ mốc hoàn tất đợt 1 phụ thuộc nhân lực/coverage, thiếu năng lực sau preflight cần dự báo 19–21/10 hoặc muộn hơn và rebaseline các đợt tiếp theo. |
| [inspect_template.py](../artifacts/pentest-timeline-20261012/inspect_template.py) · [template_inspection.json](../artifacts/pentest-timeline-20261012/template_inspection.json) | Tạo trong workflow; giữ nguyên khi khôi phục | Kiểm kê cấu trúc/style/công thức và SHA-256 template để làm căn cứ tạo bản sao, không sửa file mẫu. |
| [build_workbook.py](../artifacts/pentest-timeline-20261012/build_workbook.py) | Tạo trong workflow; sửa khi khôi phục | Giữ URL ứng dụng trong hồ sơ là mục tiêu đề xuất, không tự chuyển sang non-production; ghi chưa có cấp phép runtime/chưa thực hiện pentest, bỏ ngày tài liệu bị suy đoán và làm rõ capacity/preflight. |
| [finish_workbook.py](../artifacts/pentest-timeline-20261012/finish_workbook.py) | Tạo | Hoàn thiện workbook từ các helper có sẵn, thêm sheet Execution Breakdown; chỉ thay thế output do task tạo, kiểm SHA-256 nguồn và tham chiếu công thức. |
| [validate_workbook.py](../artifacts/pentest-timeline-20261012/validate_workbook.py) · [workbook_validation.json](../artifacts/pentest-timeline-20261012/workbook_validation.json) | Tạo và hoàn thiện kiểm tra | Kiểm ZIP, load workbook, 5 sheet, ngày/duration/dependency, 30 work package nằm trong cửa sổ parent, 873 công thức/tham chiếu, style header từ template, vùng in/freeze, sổ finding trống và cảnh báo capacity; sửa so sánh print titles/style proxy theo API openpyxl và xuất JSON an toàn với console Windows. |
| [delivery.md](../artifacts/pentest-timeline-20261012/delivery.md) | Tạo | Hướng dẫn bàn giao tiếng Anh: timeline, assumptions/gates, nguyên tắc 80/20 không cắt full-cycle, hạn chế lịch/capacity, kết quả kiểm tra và cách tái tạo artifact. |

Kiểm tra thực tế: `python artifacts/pentest-timeline-20261012/validate_workbook.py` exit 0; ZIP hợp lệ, openpyxl load không cảnh báo, nguồn giữ nguyên byte-for-byte (`e2d84226b272e3f99af4ad8b7f04c567932fefc759bfde40830f208346f00e2d`). Output SHA-256 `4d0ffeb316bfad6cb56fa184356135b633f5b4d149926ad8e304c7b27f0d1610`. Các mốc là dự kiến, không phải cam kết ngày hoàn tất hay giấy phép kiểm thử. Không truy cập hệ thống thật/credentials, không chạy pentest hoặc sửa mã ứng dụng. Chưa render trực quan/Print Preview hay tính lại cache công thức bằng Excel; đã bật full recalculation khi mở. Các thay đổi không liên quan được giữ nguyên. Mục này ghi đợt hoàn tất/bàn giao hiện tại, không suy đoán timestamp cho các bước workflow trước đó.

### 2026-10-07 13:42:41 +07:00 — Chuẩn hóa pacing giữa các thao tác GIF

| File | Thao tác | Nội dung thay đổi |
| --- | --- | --- |
| [Kich_ban_GIF_userguide_SKCT.md](Kich_ban_GIF_userguide_SKCT.md) | Cập nhật | Quy định chung thời gian dừng trước thao tác, tốc độ gõ, thời gian giữ kết quả; cập nhật thời lượng mới của bốn GIF. |
| [export_gifs.py](../artifacts/userguide-gifs/export_gifs.py) | Cập nhật artifact hỗ trợ | Chuẩn hóa thời gian dừng và tốc độ nhập văn bản, ghi thông số pacing vào manifest. |
| [manifest.json](../artifacts/userguide-gifs/manifest.json) | Tái xuất metadata | Ghi pacing chung và thời lượng của từng GIF. |

GIF/MP4 và ZIP bàn giao được xuất lại. Kiểm tra: nội dung/trạng thái UI giữ nguyên, bốn GIF có cùng thời gian chờ giữa hành động; khoảng thời gian gõ chuẩn hóa 10 ký tự/giây. Thời lượng đọc từ file sau xuất.

### 2026-10-07 13:31:42 +07:00 — Đổi con trỏ GIF thành chấm tròn và thêm phản hồi click

| File | Thao tác | Nội dung thay đổi |
| --- | --- | --- |
| [Kich_ban_GIF_userguide_SKCT.md](Kich_ban_GIF_userguide_SKCT.md) | Cập nhật | Quy định dấu tròn khử răng cưa, màu/kích thước, vòng lan click 0,5 giây và danh sách điểm bấm, để agent/người phụ trách tái tạo cùng hiệu ứng. |
| [export_gifs.py](../artifacts/userguide-gifs/export_gifs.py) | Cập nhật artifact hỗ trợ | Thay mũi tên bằng dấu tròn; tạo vòng lan mờ dần tại click và ghi thuộc tính click vào manifest. Giữ nội dung UI, vùng cắt, fps và thời lượng. |
| [manifest.json](../artifacts/userguide-gifs/manifest.json) | Tái xuất metadata | Ghi kiểu con trỏ và điểm click cho bốn đoạn mẫu. |

Artifact đi kèm được xuất lại: bốn GIF, MP4 và poster trong `artifacts/userguide-gifs/`, cùng ZIP bàn giao. Kiểm tra: GIF/MP4 mở và giải mã được; giữ nguyên kích thước, fps, thời lượng 7,9 / 11,1 / 6,4 / 5,6 giây; ảnh click có dấu tròn và vòng lan mờ, không còn mũi tên. Với chọn menu/chuyển bước, vòng lan giữ trên UI được bấm trước khi hiện kết quả mới.

### 2026-10-07 10:18:53 +07:00 — Bắt đầu theo dõi thay đổi tài liệu

| File | Thao tác | Nội dung thay đổi |
| --- | --- | --- |
| [DOCUMENT_CHANGELOG.md](DOCUMENT_CHANGELOG.md) | Tạo | Thiết lập sổ lịch sử và quy ước timestamp theo yêu cầu người dùng. |
| [AGENTS.md](../AGENTS.md) | Cập nhật | Thêm yêu cầu ghi changelog mỗi lần tạo/sửa tài liệu, để các agent tiếp theo thực hiện nhất quán. |
| [README.md](README.md) | Cập nhật | Thêm liên kết đến changelog ở trang điều hướng tài liệu. |

Kiểm tra: quy tắc trong AGENTS.md, liên kết điều hướng và mục khởi tạo cùng trỏ tới một sổ; không hồi tố timestamp của các tài liệu đã sửa trước đó.


### 2026-10-11 17:15:40 +07:00 — Hoàn thiện video full luồng người dùng thường v3

| File | Thao tác | Nội dung/lý do |
| --- | --- | --- |
| Ke_hoach_video_huong_dan_SKCT_nguoi_dung.md | Cập nhật | Thay kế hoạch thời lượng cũ bằng bộ video v3, phạm vi happy path và quy luật dựng đã duyệt. |
| Kich_ban_video_full_luong_nguoi_dung_v3.md | Tạo | Timeline, phụ đề, nguồn #37 và giới hạn minh họa cho toàn bộ phần tiếp. |
| demo-full-flow-20261011.md | Tạo | Ghi các bước DEMO hậu trường và chứng cứ hoàn thành 11/11. |
| Kich_ban_video_tao_va_nop_y_tuong.md; Kich_ban_clip_dang_nhap_30s.md | Cập nhật | Liên kết bản đầy đủ và kịch bản tiếp nối, giữ các đoạn đã duyệt. |
| artifacts/video-full-flow/render_video.py; timeline.json | Tạo artifact hỗ trợ | Dựng phần tiếp bằng UI thật, cùng style v3, chuyển cảnh 1 giây, không quay admin. |

Thời lượng phần tiếp 77 giây, bản đầy đủ 174,9 giây; kiểm tra media được ghi ở qa.json sau khi render hoàn tất.

### 2026-10-11 17:18:55 +07:00 — Hiệu chỉnh cảnh lịch sử và bổ sung kiểm tra media

- Cập nhật `artifacts/video-full-flow/render_video.py`, `timeline.json` và `docs/Kich_ban_video_full_luong_nguoi_dung_v3.md`: thay khung lịch sử trống bằng hàng mới nhất thật; ghi rõ giới hạn bố cục bảng lịch sử stage.
- Tạo `artifacts/video-full-flow/verify_video.py`, `qa.json` và `completion-proof.jpg`: kiểm tra định dạng/số khung/giải mã và lưu chứng cứ hoàn thành.

### 2026-10-11 17:53:25 +07:00 — Video v4 có người đề xuất và người phê duyệt

| File | Thao tác | Nội dung/lý do |
| --- | --- | --- |
| Kich_ban_video_full_luong_hai_goc_nhin_v4.md | Tạo | Timeline hai góc nhìn, nhãn vai trò, nhịp đọc dài hơn, nguồn DEMO #37/#38 và phạm vi happy path. |
| Ke_hoach_video_huong_dan_SKCT_nguoi_dung.md | Cập nhật | Đặt v4 hai góc nhìn làm bản hiện hành, giữ lịch sử v3. |
| Kich_ban_video_full_luong_nguoi_dung_v3.md; Kich_ban_video_tao_va_nop_y_tuong.md; Kich_ban_clip_dang_nhap_30s.md | Cập nhật | Liên kết phạm vi mới v4, giữ các đoạn đã duyệt. |
| artifacts/video-multi-role-v4/render_video.py; timeline.json; raw/votes.json; raw/final-state.txt | Tạo artifact hỗ trợ | Ảnh quyền phê duyệt thật từ DEMO #38, dựng v4 và chứng cứ hoàn thành; không thay đổi code ứng dụng. |

Thời lượng phần tiếp 271 giây, đầy đủ 368,9 giây. Kiểm tra media và hình được thực hiện trước bàn giao; kết quả lưu qa.json.

### 2026-10-11 18:00:53 +07:00 — Hiệu chỉnh và kiểm tra bản dựng hai góc nhìn

- Cập nhật `artifacts/video-multi-role-v4/render_video.py`, `composition-corrections.json`, `pointer-corrections.json`, `timeline.json`: căn chấm vào nút thật, mở đầy đủ vùng kết luận và quyết định, thêm nhãn nguồn DEMO #37/#38 theo cảnh.
- Tạo `repair_composition.py`, `finish_video.py`, `verify_video.py`, `timeline-qa.json`, `qa.json`, `completion-proof.jpg`: sửa các cảnh cần thiết, kiểm tra đủ 11 nhãn vai trò, timeline liên tục, giữ chữ sau nhập 2 giây, kiểm tra media và bằng chứng cuối luồng.

### 2026-10-11 18:05:22 +07:00 — Xác nhận bàn giao video v4

Cập nhật `Kich_ban_video_full_luong_hai_goc_nhin_v4.md`: ghi kết quả kiểm tra thực tế và liên kết `export-review.jpg`. Hai video đã giải mã toàn bộ không lỗi, Full HD 30 fps H.264/AAC 48 kHz; thời lượng 271/368,9 giây, số khung 8.130/11.067. Timeline có đủ 11 nhãn vai trò, 61 cảnh, nguồn DEMO được phân biệt; hồ sơ #38 hoàn thành 11/11.


### 2026-10-19 07:14:53 +07:00 - Đối chiếu và cập nhật SRS theo mã nguồn STI

| File | Thao tác | Nội dung/lý do |
| --- | --- | --- |
| [SRS-PTSC-STI-v1.1.0_20261019.docx](specifications/SRS-PTSC-STI-v1.1.0_20261019.docx) | Tạo bản cập nhật từ SRS bên ngoài workspace | Nâng SRS-PTSC-STI-v1.0.1_20260827_145458_r1.docx thành 1.1.0 r2 theo commit e733a8464fb2ef3a20019298b0e842399d700499: sửa 63 yêu cầu, bổ sung 22, giữ 2 mã đã gỡ để truy vết; còn 432 yêu cầu áp dụng. Đồng bộ tổ chức một tenant/HQ, hai luồng độc lập, khả thi bốn hình phiếu, quorum CS/TCT, đọc overview/full, phân quyền, phiên, SLA, API, CSDL và vận hành. Cập nhật mục lục, phụ lục, ma trận truy vết và bố cục bảng. |
| [SRS-PTSC-STI-doi-chieu-code-20261019.md](specifications/SRS-PTSC-STI-doi-chieu-code-20261019.md) | Tạo | Ghi kết quả đối chiếu, thống kê hiện thực và 85 thay đổi yêu cầu kèm đường dẫn nguồn; nêu phạm vi xác minh và giới hạn của các tiêu chí nghiệm thu. |

Kiểm tra: giữ đầy đủ 412 mã gốc, 434 mã duy nhất gồm 432 đang áp dụng và 2 đã gỡ; router 281 thao tác/243 đường dẫn, OpenAPI 279/241; 78 ô quyền; baseline 88 bảng gồm 87 bảng ORM và rbac_cache_version. Tệp Word hợp lệ, mục lục có liên kết, kiểm tra trực quan đủ 61 trang. Không thay đổi mã ứng dụng, không kết nối CSDL/UAT/production, không chạy bộ kiểm thử ứng dụng; chỉ tiêu hiệu năng, tiếp cận và khôi phục được giữ là tiêu chí cần nghiệm thu.

### 2026-10-22 15:02:43 +07:00 — Authn wiki staging draft

| File | Action | Content/reason |
| --- | --- | --- |
| `.llm-wiki/outputs/staging/jwt-access-refresh-model.md` | Created | Drafted the assigned page on access and refresh credential separation, lifetimes, and enforcement. |
| `.llm-wiki/outputs/staging/refresh-token-allow-list-rotation.md` | Created | Drafted the assigned page on jti allow-list validation, rotation grace, and reuse response. |
| `.llm-wiki/outputs/staging/sse-ticket-authentication.md` | Created | Drafted the assigned page on short-lived, SSE-specific ticket authentication. |
| `.llm-wiki/outputs/staging/password-self-service-flow.md` | Created | Drafted the assigned page on email reset, authenticated password change, and session revocation. |
| `.llm-wiki/outputs/staging/entra-id-sso-provisioning.md` | Created | Drafted the assigned page on Entra identity matching and pending-account provisioning. |
| `.llm-wiki/outputs/staging/pending-account-approval.md` | Created | Drafted the assigned page on administrator approval and its local-role prerequisites. |
| `.llm-wiki/outputs/staging/entra-id.md` | Created | Drafted the assigned Entra ID entity page and its boundary with local authorization. |
| `.llm-wiki/outputs/staging/auth-api-surface.md` | Created | Drafted the assigned authentication API entity page and route map. |
| `.llm-wiki/outputs/staging/claims/authn.json` | Created | Indexed checkable claims and source locators for the authn page batch. |

### 2026-10-22 15:04:11 +07:00 — Clarify password recovery mail dependency

| File | Action | Content/reason |
| --- | --- | --- |
| `.llm-wiki/outputs/staging/password-self-service-flow.md` | Updated | Clarified that `EMAIL_MODE=off` disables email recovery only; authenticated password change does not require email delivery. |
