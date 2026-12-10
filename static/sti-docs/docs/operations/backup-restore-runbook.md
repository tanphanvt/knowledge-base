# Runbook: Backup & Restore PostgreSQL

> 1 trang. Bản DESTRUCTIVE rebuild (xoá sạch, KHÔNG dùng khi có data thật) là
> [database-rebuild.md](database-rebuild.md) — đừng cầm nhầm.

> **Viết lại 2026-08-19** cho hạ tầng GitLab: database nằm trên **VM data**
> (`sti-data-01`, 192.168.23.224), tách khỏi VM ứng dụng. Bộ `scripts/deploy/` cũ
> đã gỡ; script mới ở [`scripts/ci/`](../../scripts/ci/).

## 1. Ai chạy backup, chạy ở đâu

Backup chạy bằng **cron trên chính VM data** — không phải từ GitLab CI. Lý do:
`pg_dump` phải cùng major version với server (cluster đang là **PostgreSQL 15.18**),
cách chắc chắn nhất là `docker exec` vào chính container `sti-postgres`; mà runner
GitLab chỉ có khoá SSH vào VM ứng dụng (222/223), không có đường nào tới 224.

| Lớp | Cơ chế | Vị trí |
|---|---|---|
| Hằng ngày 02:15 | cron gọi [`backup-cron.sh`](../../scripts/ci/backup-cron.sh) (cài bằng [`install-backup-cron.sh`](../../scripts/ci/install-backup-cron.sh)) | `/var/backups/ptsc/<env>/<db>_<UTC>_cron.dump` |
| Chạy tay trước việc nguy hiểm | [`backup-db.sh <env> <nhãn>`](../../scripts/ci/backup-db.sh) | cùng thư mục, nhãn do bạn đặt |
| Retention | `backup-cron.sh` xoá dump quá `BACKUP_RETENTION_DAYS` (mặc định 14) | — |
| Chép ra máy thứ hai | `backup-cron.sh` → [`backup-replicate.sh`](../../scripts/ci/backup-replicate.sh) sau mỗi lượt dump | đích khai ở `BACKUP_REMOTE_*` |
| Diễn tập restore | cron 03:30 Chủ nhật gọi [`restore-drill-cron.sh`](../../scripts/ops/restore-drill-cron.sh) | nhật ký `$DRILL_LOG` |

⚠️ **Backup KHÔNG còn tự chạy trước mỗi lần deploy.** Đường deploy cũ có bước đó;
đường GitLab hiện tại giao việc cho agent `activate-release` trên VM ứng dụng, agent
đó không đụng được database. **Trước khi deploy một bản có migration đổi schema, tự
chạy `backup-db.sh` trước.**

⚠️ **Dump nằm cùng máy với database CHO TỚI KHI khai đích sao lưu ngoài.** Từ 2026-09-03
`backup-cron.sh` gọi [`backup-replicate.sh`](../../scripts/ci/backup-replicate.sh) ngay sau
mỗi lượt dump thành công. Chưa khai `BACKUP_REMOTE_*` thì script thoát 3: cron vẫn xanh (dump
tốt), nhưng dòng `db_backup_offsite` ghi `ERROR` và healthcheck **đỏ** dòng «bản sao ngoài VM»
(HT-25, §6.1). **Cron xanh KHÔNG có nghĩa là đã có bản sao.** Xem §5. **Chỉ production** được
chép ra ngoài: uat là dữ liệu thử, dump tại chỗ, không ghi `db_backup_offsite`.

## 2. Cài lần đầu (trên VM data)

```bash
ssh vm-data
```

Chép script và file cấu hình từ repo lên máy, rồi:

```bash
sudo install -d -m 700 /etc/ptsc
sudo install -m 600 scripts/ci/backup.env.example /etc/ptsc/backup.env
sudo vi /etc/ptsc/backup.env    # điền PGPASSWORD của sti_db_admin
```

`PGPASSWORD` là mật khẩu **superuser `sti_db_admin`** (gạch **dưới**) — đừng lẫn với
tài khoản SSH `sti-admin-01`, đó là hai thứ khác nhau.

```bash
sudo bash scripts/ci/install-backup-cron.sh "uat production"
```

Script cài `backup-db.sh` · `backup-cron.sh` · `restore-db.sh` vào `/opt/ptsc/scripts`
rồi thêm một dòng crontab đánh dấu `# ptsc-backup-cron`. Chạy lại là thay block cũ,
không nhân đôi.

**Kiểm chứng ngay, đừng đợi tới 02:15:**

```bash
sudo BACKUP_ENV_FILE=/etc/ptsc/backup.env /opt/ptsc/scripts/backup-cron.sh "uat production"
```

Phải in ra hai dòng `Đã tạo backup: …` kèm dung lượng. Dung lượng vài KB cho một
database có data thật = dump hỏng, đừng bỏ qua.

## 3. Backup tay trước thao tác nguy hiểm

```bash
ssh vm-data
set -a; . /etc/ptsc/backup.env; set +a
/opt/ptsc/scripts/backup-db.sh production truoc-migration-abc1234
```

Nhãn đi vào tên file nên đặt cho dễ nhận: `truoc-migration-<sha>`, `truoc-reseed`…
Chỉ nhận chữ, số, `.` `_` `-`, tối đa 64 ký tự.

## 4. Restore

**PHÁ HUỶ** — `pg_restore --clean --if-exists` xoá object hiện có trước khi nạp lại.
Cố ý KHÔNG có job GitLab nào làm việc này: phải có người nhìn vào đúng file dump.

```bash
ssh vm-data
set -a; . /etc/ptsc/backup.env; set +a
ls -lh /var/backups/ptsc/production/          # chọn đúng file, nhìn kỹ ngày giờ

# stage
/opt/ptsc/scripts/restore-db.sh uat /var/backups/ptsc/uat/<file>.dump --confirm

# production — cần thêm biến xác nhận
CONFIRM_PRODUCTION_RESTORE=1 \
  /opt/ptsc/scripts/restore-db.sh production /var/backups/ptsc/production/<file>.dump --confirm
```

**Sau khi restore:**

1. Kiểm chứng bằng nghiệp vụ, không chỉ nhìn log: đăng nhập được + mở một hồ sơ Ý tưởng.
2. Quyền sở hữu **không** cần trả lại. `restore-db.sh` chạy `pg_restore` bằng superuser và
   không `--no-owner`, nên mọi object giữ đúng owner ghi trong dump (`sti_uat_app` /
   `sti_prod_app`). Chỉ khi dump lấy bằng `--no-owner`, hoặc vừa `DROP`/`CREATE SCHEMA`, mới chạy:
   ```bash
   # PGPASSWORD (superuser) nạp từ /etc/ptsc/backup.env; hai mật khẩu app export tay,
   # bằng ĐÚNG mật khẩu đang dùng — script đặt lại mật khẩu role app theo hai biến này.
   docker exec -i -e PGHOST=127.0.0.1 -e PGPASSWORD -e POSTGRES_USER=sti_db_admin \
     -e PTSC_UAT_APP_PASSWORD -e PTSC_PROD_APP_PASSWORD \
     sti-postgres bash -s < /opt/ptsc/db/init-databases.sh
   ```
   Biến phải đi qua `-e`: script chạy TRONG container nên không thấy env của shell trên host.
   `PGHOST=127.0.0.1` ép kết nối TCP — qua unix socket thì `sti_db_admin` rơi vào peer auth và bị từ chối.

Nếu restore để lùi một bản deploy hỏng thì phải lùi cả image — chạy lại job deploy
với SHA cũ, hoặc gọi `activate-release <prev-sha>` trên VM ứng dụng.

## 5. Bản sao ngoài VM + diễn tập (HT-05)

Hai cơ chế này có mã từ 2026-09-03; **cả hai đều cần một bước cấu hình trên máy chủ**
mới thật sự chạy. Chưa làm bước đó thì phần này chỉ là mã nằm im.

### 5.1 Chép dump ra máy thứ hai

**Đích đang chạy (từ 2026-11-28):** rsync sang **vm-stage** — `ptsc-backup@192.168.23.222:/srv/ptsc-backups/production`.
User `ptsc-backup` không đặc quyền, khoá `/root/.ssh/ptsc_backup_ed25519` của VM data chỉ dùng được từ
192.168.23.224 (`restrict,from=`); crontab của chính user đó xoá dump quá 30 ngày. Mất VM data thì
lấy dump ở đây (`sudo ls /srv/ptsc-backups/production` trên vm-stage). vm-stage có thể chung host
vật lý với VM data, nên đây chưa phải bản sao chống sập cả host.

Khai ÍT NHẤT một đích trong `/etc/ptsc/backup.env` (mẫu đầy đủ ở
[`backup.env.example`](../../scripts/ci/backup.env.example)):

```bash
# rsync qua SSH
BACKUP_REMOTE_SSH=ops@nas.ptsc.local
BACKUP_REMOTE_PATH=/srv/ptsc-backups
# hoặc/và mirror sang MinIO khác
BACKUP_REMOTE_MC_ALIAS=offsite
BACKUP_REMOTE_BUCKET=ptsc-db-backups
```

Chạy tay một lượt để chắc khoá SSH và `known_hosts` đã sẵn sàng:

```bash
sudo BACKUP_ENV_FILE=/etc/ptsc/backup.env /opt/ptsc/scripts/backup-replicate.sh production
```

Ba tính chất cố ý, đừng "sửa cho gọn":

- **Không `--delete` / `--remove`.** Retention ở máy đích do máy đích quản. Xoá theo bản
  gốc nghĩa là một lần `rm -rf` nhầm trên VM data nhân bản sang cả bản sao — đúng thứ
  bản sao sinh ra để chống.
- **Chưa khai đích ⇒ cảnh báo, không đỏ.** Làm cron backup đỏ vì chưa dựng máy thứ hai
  là dạy người trực bỏ qua cảnh báo backup.
- **Đã khai mà chép hỏng ⇒ ĐỎ.** Khi ấy có người đang tin là mình có bản sao.

### 5.2 Diễn tập restore định kỳ

`install-backup-cron.sh` cài sẵn cron **03:30 Chủ nhật** gọi
[`restore-drill-cron.sh`](../../scripts/ops/restore-drill-cron.sh): lấy dump mới nhất của
mỗi môi trường, restore vào một database `ptsc_drill_*` dùng-một-lần, hỏi 4 câu sanity
(có `alembic_version`, `users`/`departments`/`role_permissions` không rỗng, còn user có
mật khẩu hash), rồi xoá. **Không bao giờ chạm database thật** — tên đích bắt buộc mang
tiền tố `ptsc_drill`.

Chạy tay lượt đầu, đừng đợi Chủ nhật:

```bash
sudo BACKUP_ENV_FILE=/etc/ptsc/backup.env POSTGRES_CONTAINER=sti-postgres \
     /opt/ptsc/scripts/restore-drill-cron.sh "uat production"
```

**Bảng diễn tập = `$DRILL_LOG`** (mặc định `/var/log/ptsc-restore-drill.log`), mỗi lượt một
dòng `thời-điểm-UTC · OK|FAIL · tên-dump · ghi-chú`. Đó là bằng chứng cho ô "Diễn tập
restore" trong go-live checklist — đừng chép tay vào tài liệu, tài liệu sẽ lệch.

> Vì sao KHÔNG phải scheduled pipeline GitLab như kế hoạch ban đầu của HT-05: runner chỉ
> có khoá SSH vào VM ứng dụng (222/223), không có đường nào tới VM data (224) nơi dump và
> container Postgres sống. Job pipeline chạy được thì cũng không có dump nào để restore.

## 6. Giám sát uptime

Không còn cron healthcheck trên máy chủ. Thay bằng **scheduled pipeline** của GitLab
gọi [`scripts/ci/healthcheck.py`](../../scripts/ci/healthcheck.py) — cách bật ghi
trong [`.gitlab/ci/healthcheck.yml`](../../.gitlab/ci/healthcheck.yml).

Từ 2026-09-03 job có **hai lớp** (HT-06):

- Luôn chạy: `/health` của frontend + `/api/v1/config` của backend — chỉ chứng minh tiến
  trình còn phục vụ.
- Chạy khi khai `HEALTHCHECK_DEEP_TOKEN_<ENV>`: `/api/v1/health/deep` — `SELECT 1` thật,
  mức chiếm dụng pool, mức đầy đĩa; vượt ngưỡng (pool 80%, đĩa 85%) là job đỏ.

⚠️ **Chưa khai token thì job vẫn KHÔNG chạm database** và Postgres chết vẫn xanh; job tự
in cảnh báo nói rõ môi trường nào đang mù. Đừng dùng một job xanh không có dòng `deep`
làm bằng chứng dữ liệu còn sống.

### 6.1 Cảnh báo backup, diễn tập và job nền (HT-14)

VM data không gửi được mail và runner GitLab không với tới VM data, nên kết quả đi đường
vòng qua chính database: sau mỗi lượt, `backup-cron.sh` và `restore-drill-cron.sh` gọi
[`record-job-run.sh`](../../scripts/ci/record-job-run.sh) ghi các dòng `db_backup` ·
`db_backup_offsite` · `restore_drill` vào bảng `job_runs` của DB môi trường đó.
`/api/v1/health/deep` trả tuổi ba dòng này cùng MÃ job nền đang lỗi (`data.jobs`), và job
healthcheck **đỏ** khi:

| Dòng | Đỏ khi |
|---|---|
| `jobs backup DB` | lần cuối không phải `OK`, chưa từng chạy, hoặc cũ hơn `HEALTHCHECK_BACKUP_MAX_AGE_HOURS` (26 giờ) |
| `jobs bản sao ngoài VM` | **chỉ production** (uat không chép đi nên không có dòng này). Như trên, cùng ngưỡng. `ERROR` = chưa khai đích (`backup-replicate.sh` thoát 3) hoặc chép hỏng — đọc `last_error` của dòng `db_backup_offsite`. Sửa: khai đích theo §5 rồi chạy tay một lượt (HT-25) |
| `jobs diễn tập restore` | như trên, ngưỡng `HEALTHCHECK_DRILL_MAX_AGE_HOURS` (192 giờ = 8 ngày) |
| `jobs job nền` | có job trong `JOB_REGISTRY` đang `ERROR` hoặc `RUNNING` treo quá 1 giờ |

Cron chết hẳn thì không ai ghi `ERROR`, nhưng dòng cứ già đi nên vẫn đỏ sau 26 giờ. Ghi dấu
hỏng (DB vừa ngã) KHÔNG làm backup thất bại — chỉ in cảnh báo vào log cron.

Đỏ ở đây: xem `/var/log/ptsc-backup-cron.log` hoặc `/var/log/ptsc-restore-drill-cron.log`
trên VM data; job nền thì xem bảng «Job nền» ở `/admin/settings`.

### 6.2 Khi chính healthcheck ngừng chạy (HT-27)

Lịch GitLab là kênh cảnh báo duy nhất ở §6 và §6.1: runner chết, lịch bị tắt hay token lệch thì
KHÔNG lượt kiểm nào chạy, và im lặng trông y như xanh. Lớp canh nằm ngoài GitLab, trong chính
backend:

- Mỗi lượt gọi `/api/v1/health/deep` ĐÚNG token (và DB còn sống) ghi mốc `healthcheck_probe`
  vào `job_runs`.
- Job nền `healthcheck_watchdog` (15 phút một lượt) thấy mốc cũ hơn
  `HEALTHCHECK_SILENCE_ALERT_MINUTES` (mặc định 90, tối thiểu 30) — hoặc chưa từng có mốc —
  thì gửi mail «Healthcheck theo lịch đã ngừng gọi» tới `ALERT_EMAIL`, mỗi đợt im lặng một
  lần, còn im thì nhắc lại sau 24 giờ. Log ELK mang `event.code: job.healthcheck_silent`.

Bật: điền `ALERT_EMAIL` trong `backend.env` của từng môi trường (người nhận ghi ở
[incident-runbook §Liên hệ](incident-runbook.md#liên-hệ)), thêm các địa chỉ đó vào
`EMAIL_ALLOWLIST`, `EMAIL_MODE=send`. Rỗng = tắt. Ngưỡng 90 phút ứng với lịch mẫu 20 phút một
lượt — đổi chu kỳ lịch thì đổi ngưỡng theo, giữ ít nhất ba lượt hụt.

Nhận mail này: kiểm theo thứ tự runner GitLab → Build → Pipeline schedules còn bật → biến
`HEALTHCHECK_DEEP_TOKEN_<ENV>` còn khớp `HEALTH_DEEP_TOKEN` → mạng từ runner tới máy chủ. Lượt
chạy cuối của job canh xem ở bảng «Job nền» (`/admin/settings`). Backend chết thì lớp này cũng
chết theo — lúc đó chính healthcheck GitLab đỏ; hai lớp chỉ cùng im khi cả GitLab lẫn backend
cùng ngã.
