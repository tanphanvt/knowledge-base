# Runbook: Stage ↔ Production kernel and patch parity

> **Loại:** Operational Guide — maintenance runbook
> **Ngày tạo:** 2026-11-26
> **Phạm vi:** `sti-stage` (`192.168.23.222`) và `sti-prod-01` (`192.168.23.223`). Data VM và DevOps VM
> KHÔNG nằm trong phạm vi này.
> **Mục tiêu:** hai máy chạy CÙNG kernel và CÙNG bản vá bảo mật. KHÔNG nhằm trùng lắp toàn bộ hệ điều hành.
> **Không chứa credential.**
> **Liên quan:** [Stage kernel runbook](./stage-kernel-maintenance-plan.md) ·
> [console card](./prod-kernel-window-console-card.md) ·
> [session log](./logs/2026-11-13-stage-kernel-session.md) ·
> [policy: deliberate patching](./on-prem/03-build-phases.md)

## 1. Phạm vi "parity"

**Phải trùng nhau:**

| Lớp | Trường so sánh |
| --- | --- |
| Kernel | `uname -r` và gói `linux-image-*` đã cài |
| Bản vá bảo mật | Số gói còn chờ nâng cấp, danh sách `reboot-required.pkgs` |
| Thư viện nền | `libc6`, `openssl`/`libssl3*`, `openssh-server`, `linux-base` |
| Runtime | `docker*`, `containerd*` |
| Nguồn gói | Cùng mirror nội bộ được duyệt |
| Build ứng dụng | Cùng image digest (đã bảo đảm bởi pipeline, xem §5) |

**Phải KHÁC nhau — đừng "sửa cho đều":** dữ liệu (`ptsc_uat` × `ptsc_prod`), cổng ứng dụng
(`18000`/`18080` × `127.0.0.1:18003`/`18013`), tên Compose project (`uat` × `production`), đường dẫn
release (`releases/<sha>` × `releases/production/<sha>`), bí mật và chứng thư, tên miền, và dữ liệu
dùng thật. Một lệnh kiểm tra sức khoẻ viết cho Stage trả `000` trên Production — xem checkpoint `P02`.

## 2. Luật vận hành

1. **Vá cả hai máy trong cùng một đợt.** Stage trước, xác minh, rồi Production sau. KHÔNG vá một máy
   rồi để máy kia lại — đó chính là lệch hiện tại (`149` × `147`).
2. **Cùng một mirror được duyệt** cho cả hai lệnh nâng cấp. Không máy nào lấy gói từ nguồn khác.
3. **Không trộn vá kernel với một release.** Một lần reboot chỉ mang một loại thay đổi.
4. **Không chạy `apt upgrade`, `apt full-upgrade`, hay `unattended-upgrade`** quanh cửa sổ kernel.
   Lý do ghi ở checkpoint `P09`: 149 gói chờ trên Production biến một lần reboot thành thay đổi không
   biên giới.
5. **Không bật nâng cấp tự động cho bản lớn.** Đã ghi ở
   [`on-prem/03-build-phases.md`](./on-prem/03-build-phases.md): "Security patching remains deliberate
   and tested."
6. **Production luôn có đường lùi trước khi reboot:** menu GRUB hiện, `GRUB_DEFAULT=saved`, saved
   default trỏ kernel đã boot tốt, one-shot `grub-reboot` cho kernel mới. Thủ tục đầy đủ ở
   [Stage kernel runbook](./stage-kernel-maintenance-plan.md), mục "Executed: unattended reboot with
   automatic fallback".
7. Mọi lệnh trên VM do **người vận hành gõ**. Trợ lý chỉ đọc tài liệu, nêu trước lệnh và hai đầu
   vào/ra, rồi ghi lại.

## 3. Kiểm tra parity (read-only)

Chạy **cùng một lệnh** trên từng máy, từ workstation. Không `sudo`, không ghi gì.

Stage:

```bash
ssh sti-admin-01@192.168.23.222 'echo "host=$(hostname -s)  kernel=$(uname -r)  boot=$(uptime -s)"; . /etc/os-release; echo "os=$PRETTY_NAME"; for f in /run/reboot-required /run/reboot-required.pkgs /etc/apt/apt.conf.d/20auto-upgrades; do printf "%s: " "$f"; if test -r "$f"; then tr "\n" " " < "$f"; echo; else echo ABSENT; fi; done; echo "upgradable_count=$(apt list --upgradable | grep -c upgradable)"; dpkg-query -W -f="\${Package} \${Version}\n" "linux-image*" "linux-base" "libc6" "openssl" "libssl3*" "openssh-server" "docker*" "containerd*" | awk "NF>1"' > parity-stage.txt
```

Production: cùng lệnh, đổi địa chỉ sang `192.168.23.223`, lưu vào `parity-prod.txt`.

So sánh:

```bash
diff parity-stage.txt parity-prod.txt
```

**Đọc kết quả:**

| Dòng lệch | Nghĩa | Việc làm |
| --- | --- | --- |
| `kernel` | Một máy chưa nạp kernel đã cài | Lên lịch reboot máy đó |
| `linux-image-*` version | Máy kia chưa cài gói vá | Cài cùng gói từ cùng mirror, rồi reboot |
| `upgradable_count` | Một máy tụt hậu bản vá | Đưa vào kế hoạch vá chung, không vá lẻ |
| `reboot_pkgs` | Có thay đổi chờ reboot | Ưu tiên hơn mọi release ứng dụng |
| `os` point release | Hai máy ở hai bản phát hành khác nhau | Chỉ sửa bằng upgrade có kế hoạch, KHÔNG phải việc khẩn |
| `20auto-upgrades` | Cơ chế tự động khác nhau | Quyết định một chính sách cho cả hai máy |

Hai dòng sau trên màn hình là **bình thường**, không phải lỗi, và **không** nằm trong file (chung đi ra
stderr, còn dữ liệu đi ra stdout):

- `WARNING: apt does not have a stable CLI interface. Use with caution in scripts.` — `apt list` in ra
  mỗi lần chạy. Đã thấy trên Stage ngày `2026-11-26`.
- Dòng `N:` của `apt`.

Không chuyển hướng stderr của `apt list` sang `/dev/null`: làm vậy che luôn lỗi thật. Giữ nguyên, và
ghi chú ở đây.

Lỗi `dpkg-query: no packages found` nghĩa là **chưa biết**, không nghĩa là an toàn: ghi lại đúng
nguyên văn.

**Dòng chỉ có tên, không có version** (VD `containerd`, `docker.io`, `libssl3`, `linux-image`,
`linux-image-unsigned-*`) là gói ở trạng thái *deinstall* — tên khớp wildcard nhưng chưa cài. Lệnh có
`\| awk "NF>1"` để loại chúng, vì hai máy rất dễ lệch nhau ở danh sách gói sót lại, và lệch đó không
phải lệch bản vá. Đã thấy trên Stage ngày `2026-11-26`: 15 dòng như vậy trên tổng số 36.

## 4. Nhịp kiểm tra

- Trước **mỗi** release Production.
- Mỗi tháng một lần, kể cả khi không có release.
- Ngay khi có advisory kernel (VD `CVE-2026-98432`).
- Sau mọi reboot không kế hoạch trên một trong hai máy.

## 5. Lớp ứng dụng đã parity sẵn

Không cần kiểm tra thủ công: `deployment-plan.md` quy định Production deploy **đúng image digest đang
chạy trên UAT**, không build lại; frontend là MỘT image cho mọi môi trường. Vì vậy lệch ở đây là lỗi
pipeline, không phải lỗi vận hành.

## 6. Trạng thái hiện tại (`P10` Production và `S10` Stage, đo `2026-11-26`)

| Trường | Stage | Production | Lệch? |
| --- | --- | --- | --- |
| Kernel đang chạy | `6.8.0-149-generic` | `6.8.0-147-generic` | **Có** |
| `linux-image-generic` đã cài | `6.8.0-149.149` | `6.8.0-151.151` | **Có, ngược chiều** |
| `CVE-2026-98432` | Đã đóng | **Còn mở** | **Có** |
| Boot gần nhất | `2026-11-18 18:01:32` | `2026-11-04 03:12:39` | — |
| Bản phát hành | `24.04.5` | `24.04` GA | Có, không khẩn |
| Gói chờ nâng cấp | 32 | 163 (thiếu repo Docker — xem ghi chú) | **Có** |
| Unattended upgrade | **BẬT** (`Update-Package-Lists 1`, `Unattended-Upgrade 1`) | **BẬT**, giống hệt Stage | Trùng |
| `/run/reboot-required` | ABSENT | **`*** System restart required ***`** | **Có** |
| GRUB fallback | Đã thiết lập | Chưa thiết lập | **Có** |

Cột Stage đo tại checkpoint `S10` (`2026-11-26`). Cột Production: kernel và boot time đo tại `P10`
(`2026-11-26`); `linux-base` và bộ Docker lấy từ `P09`.

**Lưu ý đo:** trên Production, `apt list` báo `W: Unable to read
/etc/apt/sources.list.d/docker.sources - open (13: Permission denied)`. Con số 163 vì thế là
**mức tối thiểu**, không phải số thật. Stage không báo lỗi này — đó cũng là một lệch về cấu hình apt.

## 7. Việc còn mở

| # | Việc | Chủ trì |
| --- | --- | --- |
| 1 | Chạy lại lệnh §3 trên cả hai máy, lưu kết quả, xác định lệch hiện tại | Người vận hành |
| 2 | Reboot Production theo thủ tục fallback, trong một cửa sổ được duyệt | Người vận hành + trực console |
| 3 | Làm rõ vì sao Production bật automatic updates mà vẫn còn 149 gói chờ | Người vận hành |
| 4 | Chọn MỘT chính sách cập nhật cho cả hai máy, hợp lệ với "deliberate patching" | Chủ quản hệ thống |
| 5 | Kế hoạch đưa Production từ `24.04` GA lên `24.04.5` (không khẩn) | Chủ quản hệ thống |
| 6 | Bản `ptsc_prod` dump làm điểm khôi phục trước khi reboot | Chủ máy Data |
| 7 | Đọc `/var/log/apt/history.log` trên Production: ai cài `6.8.0-151-generic`, lúc nào | Người vận hành |
| 8 | Sửa quyền đọc `/etc/apt/sources.list.d/docker.sources` trên Production để `apt` đếm đủ repo | Người vận hành |
| 9 | Chốt chính sách `unattended-upgrades` cho cả hai máy; hiện BẬT cả hai và đang phá parity giữa các cửa sổ | Chủ quản hệ thống |
