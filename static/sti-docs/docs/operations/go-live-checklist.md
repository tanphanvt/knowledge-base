# Checklist Go-Live (setup-deploy production thật)

> **Trạng thái go-live (nơi DUY NHẤT ghi điều này):** production `sti.ptsc.com.vn` ĐANG phục vụ
> người dùng thật — chủ dự án xác nhận 2026-11-27; DB lúc đó có 457 tài khoản active và 212 Ý
> tưởng đã nộp. Ngày mở chính xác: **chưa ghi** (sau 2026-10-27, ngày `BASELINE_FREEZE` còn ghi
> «prod chưa go-live») — chủ dự án điền. Nghĩa là hệ thống đã mở khi Phần A còn ô trống: mỗi ô
> còn trống dưới đây hoặc làm ngay, hoặc ghi quyết định hoãn kèm ngày xem lại (HT-20).

Nguồn: audit 2026-07-14 (I-4/I-8) + review 2026-07-08 §Nhóm-2 + rà quy mô 2026-08-04 +
sổ nợ kỹ thuật 2026-09-02 ([tech-debt.md](../tech-debt.md), Pha 1).

**Quy mô đích:** ~500 user toàn Tổng công ty, triển khai **theo đợt** — **Đợt 1:** Cơ quan Tổng công ty ·
**Đợt 2:** 17 Đơn vị trực thuộc. Từ 2026-08-28 hai đợt dùng **chung một phạm vi và một hội đồng** — «đợt» chỉ là lịch onboard người dùng, không phải cấu hình mới. Mọi đợt đều là production thật.
Các mục dưới đây gắn nhãn `[Đ1]` / `[Đ2]` khi chỉ áp cho một đợt.

## Cách tick (đọc một lần, rồi làm đúng thế)

> Một ô tick không kèm bằng chứng thì bằng một ô chưa tick — người sau không phân biệt được
> «đã làm» với «tưởng là đã làm». Vì thế mỗi ô xong ghi theo mẫu:
>
> `- [x] **2026-09-15** — <bằng chứng>. <ai làm>`
>
> Bằng chứng là thứ mở lại được: đường dẫn job pipeline, output lệnh, số đo, ID cấu hình.
> «Đã kiểm tra» không phải bằng chứng.

**Phần A chặn go-live** — còn một ô trống thì chưa mở cho user thật.
**Phần B làm sau khi mở** — có deadline riêng ghi ngay trong ô.

Rà lần cuối 2026-11-27 (HT-20): Phần A **12/32**, Phần B **0/7**. Bảy ô tick hôm đó có bằng
chứng từ lệnh chỉ đọc trên máy chủ; ô còn trống mà đã soát được một phần thì ghi «Soát
2026-11-27» ngay dưới, KHÔNG tick — phần còn lại cần người có quyền GitLab, sudo VM data hoặc
một lần thử bằng tay. GitLab (A1) chưa soát.

---

# A. CHẶN GO-LIVE

## A1. GitLab / CI-CD

- [ ] Protected branches `main` + `stage` và Protected environment `production` có Approvers — cấu hình trong GitLab, không nằm trong repo ([deployment-plan §M.1](../deployment-plan.md))
- [ ] File variables deploy (Settings → CI/CD → Variables, kiểu **File**, protected): `STAGE_SSH_PRIVATE_KEY`, `STAGE_SSH_KNOWN_HOSTS`, `PROD_SSH_PRIVATE_KEY`, `PROD_SSH_KNOWN_HOSTS` — fingerprint khoá phải khớp hằng số trong `.gitlab/ci/deploy-production.yml` / `scripts/ci/deploy-production.sh`; host/user stage nằm sẵn trong `.gitlab/ci/deploy-stage.yml`, prod mặc định trong `scripts/ci/deploy-production.sh`
- [ ] Image FE build MỘT lần với `VITE_API_BASE_URL=/` (same-origin) — `VITE_*` trong `frontend.env` trên VM KHÔNG vào bundle; biến nào cần khác nhau theo env thì thêm build-arg (cờ SSE đã đọc lúc chạy qua `GET /config`, KT-17) vào job `build_frontend` trước ([deployment-plan §H.1](../deployment-plan.md))
- [ ] Chạy thử pipeline `stage` (uat) TRƯỚC khi merge `main`
- [ ] **Quyết Kong (HT-08)** — mâu thuẫn đang mở, sẽ chặn ĐÚNG lần deploy production đầu tiên: pipeline đòi `KONG_STATUS=running/healthy` từ VM production, mà `infra/docker/production/docker-compose.yml` không định nghĩa service `kong` nào. Xác định thực tế trước:
  ```bash
  ssh sti-admin-01@192.168.23.223 probe   # có dòng KONG_IMAGE không?
  ssh sti-admin-01@192.168.23.223 'docker ps; ss -lntp | grep -E ":(80|443)"'
  ```
  Rồi chọn (a) gỡ Kong khỏi pipeline, hoặc (b) thêm `kong` vào compose production và dời host Nginx khỏi 80/443. Lý do đầy đủ ở header `infra/docker/production/docker-compose.yml`.
  — *Soát 2026-11-27:* máy chủ thật đã theo (b): `ptsc_production_kong` publish 80/443, Nginx host
  `inactive`. Còn mở vì compose production trong repo vẫn chưa khai `kong`.
- [ ] **Diễn tập rollback MỘT LẦN trên uat** — job `rollback_production` sinh sẵn trong pipeline con và mang sẵn SHA runtime trước đó; bấm thử ở uat để biết nó chạy và mất bao lâu, đừng để lần đầu bấm là lúc production đang sập ([HT-04](../tech-debt.md))
- [ ] **Biết migration chạy tự động** — nút `deploy_production` tự pg_dump rồi `alembic upgrade head` giữa install và activate; câu xác nhận của nút báo release có migration. Người trực deploy phải biết file dump nằm ở đâu (`DATABASE_BACKUP_FILE` trong log job) TRƯỚC, không phải lúc job đỏ ([deployment-plan §F.2](../deployment-plan.md))

## A2. Nginx host (I-8)

- [x] TLS + redirect 80→443 cho domain ứng dụng (cert nội bộ / Let's Encrypt)
  — **2026-11-27:** `http://sti.ptsc.com.vn/` → 308 `https://sti.ptsc.com.vn/`; cert DigiCert Global
  G2, hết hạn 2027-01-15, `ssl_verify_result=0` (soát bằng lệnh CHỈ ĐỌC từ `sti-prod-01`). Gia hạn trước 2027-01-15.
- [ ] **Tệp đi chung domain app** (HT-10 — cửa presigned URL, ADR-0013): `S3_PUBLIC_ENDPOINT` trong `backend.env` trên máy chủ = domain app của env (KHÔNG phải `sti-data-01`/`sti-files`), Kong có route `sti-storage`. Bằng chứng: từ máy **ngoài mạng nội bộ** (4G) mở hồ sơ có ảnh bìa + đính kèm — ảnh hiện, tải được, upload được, URL tệp trong DevTools bắt đầu bằng domain app. Ghi ngày + máy thử vào ô này.
  — *Soát 2026-11-27:* `S3_PUBLIC_ENDPOINT=https://sti.ptsc.com.vn` trong env container backend
  production. Còn bước thử từ máy ngoài mạng nội bộ.
- [ ] `proxy_set_header X-Forwarded-For $remote_addr;` (GHI ĐÈ — KHÔNG `$proxy_add_x_forwarded_for`: nối thêm là client tự đặt IP, né rate-limit `/login` 5/phút) + `X-Request-Id` passthrough — mẫu ở [deployment-plan §C.2](../deployment-plan.md)
  — *Soát 2026-11-27:* production KHÔNG có Nginx host — Kong đứng biên, nên mục này phải kiểm theo
  Kong (cách Kong dựng `X-Forwarded-For` + `FORWARDED_ALLOW_IPS` của uvicorn), không theo mẫu Nginx.
- [ ] `FORWARDED_ALLOW_IPS` trong `backend.env` trên máy chủ = subnet Docker `ptsc_shared` (backend TỪ CHỐI boot nếu thiếu — xem `backend.env.example`). Kiểm chứng sau deploy: đăng nhập rồi xem IP trên card «Phiên đang mở» ở `/admin/users/<id>` là IP máy mình, KHÔNG phải gateway Docker (172.x)
  — *Soát 2026-11-27:* `FORWARDED_ALLOW_IPS=172.18.0.0/16`, khớp subnet `ptsc_shared`. Còn bước
  xem IP trên card.
- [x] Client body size ≥ 25 MB (upload 20 MB + overhead)
  — **2026-11-27:** biên là Kong, `nginx-kong.conf` của `ptsc_production_kong` đặt
  `client_max_body_size 0` (không giới hạn) (soát bằng lệnh CHỈ ĐỌC từ `sti-prod-01`).

## A3. Dữ liệu — không mất, khôi phục được

- [x] Cron backup daily đã cài **trên VM data**: `sudo bash scripts/ci/install-backup-cron.sh "uat production"` → `crontab -l | grep ptsc-backup-cron`. Chạy thử một lượt ngay, đừng đợi 02:15 ([backup-restore-runbook §2](backup-restore-runbook.md)) — **2026-10-01:** đã cài, lượt đầu ra `ptsc_uat_20261001T082837Z_cron.dump` (436K) + `ptsc_prod_…` (440K); kết quả mỗi lượt ghi vào `job_runs.db_backup` (HT-14)
- [x] **Bản sao ra NGOÀI VM data** (HT-05): khai `BACKUP_REMOTE_SSH`+`BACKUP_REMOTE_PATH` hoặc `BACKUP_REMOTE_MC_ALIAS`+`BACKUP_REMOTE_BUCKET` trong `/etc/ptsc/backup.env`, rồi chạy tay một lượt:
  ```bash
  sudo BACKUP_ENV_FILE=/etc/ptsc/backup.env /opt/ptsc/scripts/backup-replicate.sh production
  ```
  Chưa khai gì thì script chỉ in cảnh báo và cron vẫn xanh — **cron xanh KHÔNG có nghĩa là đã có bản sao.**
  — **2026-11-28:** cài lại script HT-25, đích rsync sang vm-stage ([runbook §5.1](backup-restore-runbook.md));
  lượt tay ra `ptsc_prod_20261128T035917Z_cron.dump` (2.4M) và `backup-replicate OK: production → 1 đích`.
  Chỉ production chép ra ngoài (uat dump tại chỗ). Tệp đính kèm MinIO CHƯA có bản sao
  (`BACKUP_FILES_MC_SOURCE` trống).
- [x] **Diễn tập restore** (HT-05) — cron 03:30 Chủ nhật do `install-backup-cron.sh` cài; chạy tay một lượt trước:
  ```bash
  sudo BACKUP_ENV_FILE=/etc/ptsc/backup.env POSTGRES_CONTAINER=sti-postgres \
       /opt/ptsc/scripts/restore-drill-cron.sh "uat production"
  ```
  Bằng chứng = dòng `OK` trong `/var/log/ptsc-restore-drill.log`, chép vào ô này
  — **2026-10-01:** `restore-drill-cron OK: uat production 2026-10-01T08:28:41Z` (alembic `001`, users 316/317, permissions 78)
- [ ] **Quota bucket MinIO** (HT-11) — 3 lệnh `mc quota set` ở [deployment-plan §G.2 bước 7](../deployment-plan.md). Làm TRƯỚC khi mở đường tệp qua domain app ra Internet
  — *Soát 2026-11-27:* chưa xác minh — cần quyền admin MinIO (`sti-aistor` trên VM data).
- [x] Baseline migration: chốt FREEZE 001 đúng ngày production nhận data thật — điền `frozen_at` + `sha256` vào `backend/alembic/BASELINE_FREEZE` (hướng dẫn trong file; `tests/test_baseline_freeze.py` đỏ nếu quá `decide_by` mà chưa quyết, và đỏ nếu ai sửa 001 sau mốc)
  — **2026-10-15:** `frozen_at=2026-10-15`, sha256 `12118cea…be86f2` (trùng bản UAT/prod dựng lại 2026-10-08)
  — **2026-10-27:** ghim lại CÓ CHỦ Ý sang `81dfd313…941322` (fold `proposals.project_board_name`,
  lần fold cuối — lý do ở dòng `reason=` của `BASELINE_FREEZE`); từ đó chỉ còn migration `002+`.

## A4. Giám sát — thấy sự cố trước khi user gọi điện

- [x] Scheduled pipeline healthcheck đã bật trên nhánh `dev` với `HEALTHCHECK_SCHEDULE=1` ([.gitlab/ci/healthcheck.yml](../../.gitlab/ci/healthcheck.yml))
- [x] **`HEALTH_DEEP_TOKEN` + `HEALTHCHECK_DEEP_TOKEN_<ENV>`** (HT-06) — thiếu cặp này thì job healthcheck chỉ chứng minh tiến trình còn sống: Postgres chết, pool cạn hay đĩa đầy đều vẫn xanh. Sinh `openssl rand -hex 32` cho MỖI môi trường, đặt vào `backend.env` và biến CI (masked). Kiểm chứng:
  ```bash
  curl -s -H "X-Health-Token: <token>" https://<env>/api/v1/health/deep | head -c 300
  ```
  Phải thấy `"db":{"ok":true`, số `pool` và `disk`. Trả 404 = token sai hoặc chưa khai — **2026-10-01:** khai cả UAT + production; có token → 200, không token → 404
- [ ] Lỗi FE lên ELK: ném 1 lỗi thử trên trình duyệt (Console: `setTimeout(() => { throw new Error('thu-loi-fe') })`) → Kibana thấy `event.code: "http.frontend_error"` đúng `container.name` của env
- [ ] **Liên hệ SEV-1 đã điền** trong [incident-runbook §Liên hệ](incident-runbook.md) — tên thật + kênh liên lạc + số điện thoại ngoài giờ. Ở quy mô 500 người, một sự cố mất dữ liệu không có chủ là sự cố kéo dài tới sáng hôm sau

## A5. Cấu hình ứng dụng

- [x] JWT_SECRET_KEY sinh mới `openssl rand -hex 32` (không dùng lại của env khác)
  — **2026-11-27:** 64 ký tự, không chứa `change-me`; sha256 của giá trị production khác của
  `ptsc_uat_backend` (so 12 ký tự đầu, không in giá trị) (soát bằng lệnh CHỈ ĐỌC từ `sti-prod-01` và `vm-stage`).
- [x] `ENVIRONMENT=production` (bật cookie secure, tắt /docs, chặn impersonation) — verify `curl /docs` → 404
  — **2026-11-27:** env container `ENVIRONMENT=production`, `IMPERSONATION_ENABLED=false`; gọi thẳng
  backend `/docs`, `/openapi.json`, `/redoc` → 404 (soát bằng lệnh CHỈ ĐỌC từ `sti-prod-01`). Qua domain, `/docs` trả trang SPA
  (không có Swagger) — đó là FE, không phải backend.
- [ ] Seed: production chỉ chạy `scripts/seed.py --profile init` MỘT lần lúc khởi tạo, không chạy lại ở mỗi deploy
- [ ] `EMAIL_MODE`: chốt `off`/`log`/`send` + `EMAIL_ALLOWLIST` cho production
  — *Soát 2026-11-27:* `EMAIL_MODE=send` nhưng `EMAIL_ALLOWLIST` chỉ có **1 địa chỉ** (không có `*`):
  allowlist fail-closed nên mail thông báo, nhắc SLA và quên mật khẩu của mọi người khác đang bị
  outbox đánh `SKIPPED` âm thầm. Chủ dự án quyết: mở rộng allowlist hay đó là cố ý.

## A6. Quy mô ~500 user

- [x] Sizing VPS/server đạt **≥ 4 vCPU / 8 GB RAM / 80 GB SSD** ([deployment-plan §A.4](../deployment-plan.md))
  — **2026-11-27:** `sti-prod-01` 8 vCPU · 15 GB RAM · đĩa gốc 195 GB (dùng 15%) (soát bằng lệnh CHỈ ĐỌC từ `sti-prod-01`).
- [x] Verify backend chạy **đúng 1 worker**: `grep -n "workers" backend/Dockerfile` → **không có** `--workers`. Nếu ai đó đã thêm → **chặn deploy**, vì SSE + rate limit + cron cùng vỡ ([system-architecture §13.1](../system-architecture.md))
  — **2026-11-27:** lệnh chạy của container `uvicorn app.main:app --host 0.0.0.0 --port 8000
  --proxy-headers --no-server-header`, không `--workers`, không `WEB_CONCURRENCY` (soát bằng lệnh CHỈ ĐỌC từ `sti-prod-01`).
- [x] Xác nhận trần kết nối DB = **30** (`DB_POOL_SIZE=20` + `DB_MAX_OVERFLOW=10`, nâng từ 10 ngày 2026-09-03 theo HT-06). Hai môi trường dùng chung cluster ⇒ 60/100 `max_connections` — kiểm `SHOW max_connections;` trên cluster thật trước khi mở
  — **2026-11-27:** settings đang chạy `db_pool_size=20`, `db_max_overflow=10`; cluster
  `max_connections=100`, Postgres 15.18 (đọc trong transaction read-only, soát bằng lệnh CHỈ ĐỌC từ `sti-prod-01`).
- [ ] Nạp tài khoản thật (~500) qua SSO/import — KHÔNG dùng seed demo; verify không còn user nào mật khẩu `password123` trên production
  — *Soát 2026-11-27:* 457 tài khoản active, SSO Microsoft bật. Chưa kiểm phần `password123`.
- [ ] Thống nhất **cửa sổ deploy ngoài giờ** + thông báo trước cho user: mỗi lần deploy/restart = downtime ~30-60s (không có HA)

## A7. Rủi ro cần chủ dự án xác nhận lại

- [ ] **AR-3** (timing side-channel `/auth/forgot-password`): điều kiện review là "nếu mở ra internet công khai", mà production go-live **public qua domain chính thức** → chủ dự án tái chấp nhận (ghi ngày mới) hoặc yêu cầu xử lý ([security/accepted-risks.md](../security/accepted-risks.md))
- [ ] **AR-1** (demo public giữ song song): xác nhận demo `www.ptscskct.com` tách hoàn toàn — khác DB, khác bucket MinIO, không dùng chung secret nào với production

---

# B. SAU GO-LIVE (mỗi ô có deadline riêng)

- [ ] **Trong 1 tuần** — CSP: đã enforce từ trước go-live (pentest BUG-63671). Theo dõi vi phạm ở Kibana `event.code: "http.csp_violation"` (endpoint `/api/v1/csp-report`, nginx gửi qua `report-uri` + `report-to`). Vi phạm thật (không phải extension trình duyệt) → sửa chỉ thị trong `frontend/nginx.conf`, KHÔNG quay lại Report-Only
- [ ] **Trong 1 tuần** — bật lịch `deps_update` (PT-01): tạo `DEPS_BOT_TOKEN` (project access token, `write_repository`, **masked, KHÔNG protected**) + schedule `0 6 * * 1` trên `dev` với `DEPS_UPDATE_SCHEDULE=1` ([.gitlab/ci/dependencies.yml](../../.gitlab/ci/dependencies.yml))
- [ ] **Trước khi mở cho các Đơn vị** — nâng Postgres máy chủ 15.18 → 17 theo [runbook](postgres-17-upgrade.md) trong cửa sổ bảo trì (HT-16). Tới lúc đó CI + local ghim `postgres:15.18-bookworm` cho khớp; nâng xong đổi cả ba chỗ về 17 cùng một MR
- [ ] **Trong 2 tuần** — Tách Postgres production ra instance riêng (A-3) hoặc ghi quyết định giữ chung có ngày review
- [ ] `[Đ1]` **Sau 2 tuần chạy thật** — đo baseline: p95 latency API, RAM/CPU đỉnh, số connection Postgres đỉnh (trần hiện tại = 30). **Ghi số vào đây** — Đợt 2 so với baseline này để quyết có phải bỏ ràng buộc 1 worker không
- [ ] `[Đ2]` **Trước khi mở cho các Đơn vị** — kiểm lại 3 chỉ số trên; nếu p95 > 2× baseline hoặc pool chạm trần thường xuyên → làm việc bỏ ràng buộc 1 worker TRƯỚC (bus → `LISTEN/NOTIFY` · rate limiter → storage chung · scheduler tách tiến trình)
- [ ] `[Đ2]` **Trước khi mở cho các Đơn vị** — mở `EMAIL_ALLOWLIST` cho toàn Tổng công ty; trước đó quên-mật-khẩu của user ngoài allowlist bị outbox đánh `SKIPPED` âm thầm ([rbac.md §11](../rbac.md))
