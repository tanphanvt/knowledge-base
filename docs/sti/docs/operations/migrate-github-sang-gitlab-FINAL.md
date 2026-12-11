# Migrate source PTSC STI: GitHub `develop` → GitLab `dev`
### Báo cáo khảo sát và quy trình thao tác — bản final

**Ngày lập:** 2026-08-17
**Kho nguồn:** `github.com/FEAN9999/evolution-ptsc`, nhánh `develop` @ `ecd0449b`
**Kho đích:** `git@sti-devops-01.ptsc.com.vn:ptsc/sti.git`, nhánh `dev` @ `022af369`
**Trạng thái:** ~~khảo sát xong, chưa thực hiện thay đổi nào trên cả hai kho~~ →
**ĐÃ THỰC HIỆN XONG. Tài liệu này là LỊCH SỬ, không phải việc phải làm.**

> **Cập nhật 2026-09-04 (TL-04).** Dòng trạng thái trên đứng nguyên từ 2026-08-17 trong khi
> việc đã làm xong nửa tháng trước: `origin` nay là `git@sti-devops-01.ptsc.com.vn:ptsc/sti.git`,
> môi trường `develop` đã gỡ 2026-08-19, CI đã chuyển hẳn sang `.gitlab-ci.yml` +
> `.gitlab/ci/`, và mọi dấu vết GitHub–Render trong README/deployment-plan/CLAUDE.md đã
> dọn trong TL-01. Một file 1.434 dòng tự nhận «chưa thực hiện» là loại tài liệu nguy hiểm
> nhất: người đọc sau sẽ đi làm lại một lượt di trú đã xong.
>
> Giữ lại làm hồ sơ đợt di trú (quyết định, ánh xạ nhánh, danh sách rủi ro đã gặp) — **đừng
> chạy lại các bước ở Phần II**. Việc còn sống của hạ tầng nằm ở
> [`on-prem/README.md`](./on-prem/README.md)
> và [`go-live-checklist.md`](./go-live-checklist.md).

**Nguyên tắc ưu tiên đã chốt:**

> **Code → lấy GitHub** (mới hơn hơn một tháng).
> **Cấu hình, CI/CD, hạ tầng → lấy GitLab** (GitHub không biết gì về hạ tầng PTSC).

---

## Mục lục

- **Phần I — Khảo sát và kết luận** (mục 1–7)
- **Phần II — Quy trình thao tác**, 9 giai đoạn (mục 8)
- **Phần III — Vận hành và rủi ro** (mục 9–12)
- **Phụ lục** A–C

---

# PHẦN I — KHẢO SÁT VÀ KẾT LUẬN

## 1. Tóm tắt điều hành

1. Đây **không phải** việc "chuyển kho". Hai bên đã phát triển song song một tháng, nên bản chất là **hợp nhất hai nhánh phát triển**.
2. GitLab `dev` = ảnh chụp `develop` ngày **19/07** + **hai mảng code on-prem riêng** (MinIO, Kong) + **pipeline CI/CD hoàn chỉnh** đang deploy cả stage lẫn production. Không mảng nào trong ba mảng này tồn tại trên GitHub.
3. GitHub `develop` = một tháng nghiệp vụ mới (RBAC v7, Admin IA v2, Nháp, điều chỉnh Nhiệm vụ KHCN) nhưng **hoàn toàn không biết gì về hạ tầng PTSC**.
4. Đẩy đè (`push --force develop:dev`) sẽ **xoá sạch pipeline và hai mảng on-prem**. Tuyệt đối không làm.
5. **Quyết định đã chốt:** lớp storage lấy theo bản GitHub (`S3_*`), ánh xạ lại biến môi trường trên máy chủ, và **đổi tên bucket sang `ptsc-attachments-uat` / `ptsc-attachments-prod`** cho thống nhất với bản GitHub (chủ dự án chốt 2026-08-18) — kèm thủ tục đổi tên đầy đủ ở D.5.

## 2. Hiện trạng hai kho

| | GitHub | GitLab nội bộ |
|---|---|---|
| Địa chỉ | `github.com/FEAN9999/evolution-ptsc` | `git@sti-devops-01.ptsc.com.vn:ptsc/sti.git` |
| Nhánh đích | `develop` @ `ecd0449b` | `dev` @ `022af369` (13/08) |
| Nhánh khác | `master` + 25 nhánh dependabot/codex/cursor | `main`, `stage` |
| Merge Request | — | 19 MR đã xử lý |
| Environments | — | `stage` (deploy lần 6), `production` (deploy lần 7) |
| Kích thước | 13 MB pack, không LFS, không submodule | tương đương |
| Thư mục tại máy | `/Users/phatlee/Documents/Project/evolution-ptsc` — **187 file đang sửa dở** | `/Users/phatlee/Documents/Project/sti` — sạch, khớp `origin/dev` |

Kết nối đã kiểm chứng: DNS `sti-devops-01.ptsc.com.vn` → `192.168.23.221`; HTTPS chứng thư hợp lệ; SSH cổng 22 mở, khoá của máy đã được GitLab chấp nhận (`Welcome to GitLab, @sti-dev-02`).

## 3. Ba lớp trong lịch sử `dev` (35 commit)

| Lớp | Commit | Ngày | Quy mô |
|---|---|---|---|
| **Nền source** | `d62327d` Initial source import | 18/07 | 1.280 file |
| | `152c591` Refresh source from develop snapshot | 19/07 | 444 file |
| **Code ứng dụng riêng của GitLab** | `072f821` feat(storage): migrate on-prem file storage to MinIO | 26/07 | **55 file** |
| | `1cbe966` feat(stage): add Kong web runtime foundation | 27/07 | **15 file** |
| | `5335336` style(backend): apply Ruff formatting | 26/07 | 4 file |
| | `6fe5f4c` test(frontend): wait for permissions hydration | 06/08 | 1 file |
| **CI/CD** | 10 commit: pipeline chất lượng, digest-pinned stage deploy, promotion guard, production deploy, runtime reconciliation | 22/07 → 13/08 | ~20 file |

Nói cách khác: **mốc source của GitLab là 19/07**, và bảy commit sau đó là công sức làm on-prem mà GitHub chưa từng có. Chênh lệch tổng cộng giữa hai cây: **1.528 file, +131k / −103k dòng**.

## 4. Bốn xung đột kiến trúc

| # | Hạng mục | GitLab `dev` (đang chạy UAT) | GitHub `develop` | Hệ quả nếu lấy nguyên `develop` |
|---|---|---|---|---|
| 1 | Biến storage | `MINIO_ENDPOINT` (host:port, không scheme), `MINIO_SECURE`, `MINIO_BUCKET`, `MINIO_UPLOAD_URL_EXPIRY_SECONDS` | `S3_ENDPOINT` + `S3_PUBLIC_ENDPOINT` (bắt buộc có scheme, cấm path), `S3_BUCKET`, `S3_REGION` | Backend đọc biến không tồn tại trên máy chủ → mất chức năng đính kèm |
| 2 | Bucket mặc định | `proposal-attachments-uat` — tên hạ tầng cũ | `ptsc-attachments-uat` | Đã chốt lấy tên GitHub → phải tạo bucket mới **và** ghi đè policy IAM. Stage đã xong 2026-08-18, production xem D.5.4 |
| 3 | Topology compose UAT | `backend` + `frontend` + **`kong`** (Postgres/MinIO nằm ngoài, ở STI-DATA-01) | `postgres` + `minio` + `minio-init` + `backend` + `frontend` | Dựng lại DB và MinIO **bên trong VM ứng dụng** — sai mô hình 4 máy |
| 4 | API base URL | `VITE_API_BASE_URL=/` + hàm `normalizeApiBaseUrl()` (15 dòng, có test) | `import.meta.env.VITE_API_BASE_URL ?? ''`, không chuẩn hoá | **Frontend chết ngay** — xem dưới |

### 4.1 Chi tiết xung đột #4 — cái bẫy im lặng nhất

`.gitlab-ci.yml` build image frontend với `--build-arg VITE_API_BASE_URL=/` **cố định** (một image dùng chung cho stage lẫn production, vì địa chỉ API bị nhúng vào image lúc build).

- Bản GitLab: `normalizeApiBaseUrl('/')` → `''` → request thành `/api/v1/...` ✔
- Bản GitHub: dùng thẳng `'/'` → request thành `//api/v1/...` → trình duyệt hiểu đây là **protocol-relative URL**, gọi sang một host tên `api` ✘

Nghiêm trọng ở chỗ: file `base-url.ts` **và test của nó** cùng bị xoá khi thay cây, nên **không cổng CI nào đỏ**. Lỗi chỉ lộ ra khi mở trang thật trên stage.

### 4.2 Hai khác biệt hành vi của lớp storage

- **Hạn chữ ký upload:** GitLab đọc từ env `MINIO_UPLOAD_URL_EXPIRY_SECONDS=7200` (2 giờ). Bản GitHub ghim **hằng số trong code** `SIGNED_UPLOAD_TTL_SECONDS = 30*60` (30 phút), **không có biến env để chỉnh**.
- **Hai client thay vì một:** bản GitHub tách `_internal_client()` (thao tác server-side) và `_public_client()` (ký URL cho trình duyệt) → cần **hai giá trị endpoint**, trong khi GitLab chỉ có một.
- Điểm chung: **cả hai đều dùng thư viện `minio>=7.2`** — nên hạ tầng (bucket, access key, region) tương thích hoàn toàn, chỉ khác tên biến và cách chia client.

## 5. Đối chiếu cổng CI — tin tốt

| Cổng GitLab (`dev`) | Cổng GitHub (`ci.yml`) | Kết luận |
|---|---|---|
| `uv sync --frozen --all-extras` | `uv sync --frozen` | ✔ `backend/uv.lock` đã tracked |
| `ruff check .` + `ruff format --check .` | y hệt | ✔ trùng khít |
| `pytest --cov-fail-under=70 -x` | `pytest -n auto --cov-fail-under=89` | ✔ GitLab **dễ hơn** |
| `postgres:17`, `python:3.13-slim` | trùng | ✔ |
| `pnpm lint / typecheck / build / test:coverage` | trùng 4 lệnh | ✔ script `test:coverage` có thật |
| `corepack prepare pnpm@9` | pnpm/action-setup v6 với `version: 11` | ✘ **LỆCH** — cây GitHub cần pnpm 11 (overrides khai trong `pnpm-workspace.yaml`). Phải nâng, xem Bước 5.2d |
| `docker build -f frontend/Dockerfile .` | — | ✔ Dockerfile đúng kiểu context root |

**Pipeline GitLab là tập con nghiêm ngặt của cổng GitHub về mặt *nội dung kiểm tra*** → `develop` đang xanh trên GitHub thì qua được cổng GitLab. Nhưng **môi trường chạy thì lệch ở hai chỗ**, đều đã phát hiện khi chạy pipeline thật và đều phải sửa trước khi merge:

| Lệch | Triệu chứng | Sửa ở |
|---|---|---|
| Job backend không cấp biến `S3_*` | `RuntimeError: S3 storage not configured` ở `test_system_issue_attachments.py` | Bước 5.2b |
| Job frontend ghim `pnpm@9`, cây GitHub cần **pnpm 11** | `ERR_PNPM_LOCKFILE_CONFIG_MISMATCH` ở `pnpm install --frozen-lockfile` | Bước 4.3 + 5.2d |

Lưu ý phụ: job backend GitLab **không có `-n auto`** (GitHub có) → test chạy tuần tự, chậm hơn nhiều lần.

## 6. Luật nhánh bắt buộc (đọc từ `promotion_guard`)

```
work-branch → dev → stage → main
```

- MR vào `dev`: cho phép từ nhánh bất kỳ **trừ** `dev\|stage\|main`.
- MR vào `stage`: **chỉ** từ `dev`. MR vào `main`: **chỉ** từ `stage`.
- Job deploy chỉ chạy khi `$CI_COMMIT_BRANCH == "stage"` (hoặc `main`) **và** nhánh đã protected.

**Hệ quả quan trọng:** merge vào `dev` **không deploy gì cả** — chỉ chạy `policy → test → build`. Mọi rủi ro vận hành (reset DB, đổi env) chỉ phát sinh ở bước promote `dev → stage`.

## 7. Bảng phân loại file theo luật ưu tiên

| Nhóm | Xử lý | Gồm |
|---|---|---|
| **Code nghiệp vụ** | Lấy GitHub, không đụng | toàn bộ `backend/app/`, `frontend/src/` (trừ 5 file ở nhóm cuối), `docs/`, `backend/tests/` |
| **Khoá phụ thuộc** | Lấy GitHub | `pnpm-lock.yaml`, `backend/uv.lock`, `backend/pyproject.toml`, `frontend/package.json` |
| **Công cụ dự án** | Lấy GitHub | `Makefile`, `.gitignore`, `frontend/vitest.config.ts`, `scripts/ci/check-doc-links.py`, `.github/workflows/` |
| **Môi trường dev cục bộ** | Lấy GitHub | `infra/docker/{local,develop,internet-test}/`, `infra/environments/{local,develop}/` |
| **CI/CD GitLab** | Lấy GitLab — 19 file, Bước 4.1 | `.gitlab-ci.yml`, `.gitlab/ci/`, `scripts/ci/*.sh`, `scripts/healthcheck.sh`, `scripts/deploy/release-prune.sh`, `infra/kong/`, `infra/litellm/` |
| **Hợp đồng triển khai** | Lấy GitLab rồi đổi tên biến — 6 file, Bước 4.2 + 5.2 | `infra/docker/{uat,production}/docker-compose.yml`, `infra/environments/{uat,production}/{backend,frontend}.env.example` |
| **Cấu hình build** | Sửa tay 1 dòng — 3 file, Bước 4.3 | `backend/Dockerfile`, `frontend/Dockerfile`, `frontend/nginx.conf` |
| **Code hạ tầng phải port** | Lấy GitLab + sửa 3 điểm gọi — Bước 5.1 | `frontend/src/lib/api/base-url.ts` + test, `client.ts`, `useCommentStream.ts`, `useNotificationStream.ts` |

Sáu file "hợp đồng triển khai" không phải em tự chọn: đó đúng là danh sách mà `scripts/ci/build-stage-release.sh` và `build-production-release.sh` đóng gói vào bản phát hành gửi lên máy chủ.

---

# PHẦN II — QUY TRÌNH THAO TÁC

> **Làm Phụ lục E trước.** Mọi lệnh từ đây trở đi gọi máy chủ bằng bí danh `vm-devops` · `vm-stage` · `vm-prod` · `vm-data`, khai trong `~/.ssh/config` theo [Phụ lục E](#phụ-lục-e--vào-bốn-máy-chủ-mà-không-phải-gõ-mật-khẩu) — phụ lục đó cũng bỏ luôn việc gõ mật khẩu ở mỗi lệnh. Chưa dựng bí danh thì thay thủ công: `vm-stage` → `sti-admin-01@192.168.23.222`, `vm-prod` → `…223`, `vm-data` → `…224`, `vm-devops` → `…221`.

## 8. Chín giai đoạn

### Quy ước hai thư mục

| Ký hiệu | Đường dẫn | Vai trò |
|---|---|---|
| **A** | `/Users/phatlee/Documents/Project/evolution-ptsc` | Kho GitHub, nhánh `develop` — **CHỈ ĐỌC** suốt quy trình |
| **B** | `/Users/phatlee/Documents/Project/sti` | Kho GitLab, nhánh `dev` — **nơi làm việc**, mọi lệnh chạy ở đây |

Toàn bộ quy trình chỉ ghi vào **B**. A được dùng như một remote nội bộ để B kéo lịch sử về, nên 187 file đang sửa dở ở A hoàn toàn an toàn.

### Bản đồ hai môi trường máy chủ

Mọi thao tác vận hành trong tài liệu này đều có bản sao cho production. Tra bảng dưới đây rồi thay giá trị vào lệnh — cấu trúc lệnh giống hệt nhau, chỉ khác các ô này.

| Hạng mục | Stage / UAT | Production |
|---|---|---|
| Bí danh ssh · IP | `vm-stage` · `192.168.23.222` | `vm-prod` · `192.168.23.223` |
| Nhánh git kích hoạt deploy | `stage` | `main` |
| `PTSC_ENV` | `uat` | `production` |
| Thư mục `backend.env` | `/opt/evolution-ptsc/infra/environments/uat/` | `/opt/evolution-ptsc/infra/environments/production/` |
| File compose | `infra/docker/uat/docker-compose.yml` | `infra/docker/production/docker-compose.yml` |
| Container backend · frontend | `ptsc_uat_backend` · `ptsc_uat_frontend` | `ptsc_production_backend` · `ptsc_production_frontend` |
| Database · owner | `ptsc_uat` · `sti_uat_app` | `ptsc_prod` · `sti_prod_app` — **chưa tạo** |
| Bucket | `ptsc-attachments-uat` | `ptsc-attachments-prod` — **chưa tạo** |
| Policy IAM · access key | `sti-uat-object-rw` · `stiuatac9e0a68fbb6eb` | `sti-prod-object-rw` · `stiprd373bc893c854e9` |
| Domain | `https://sti-stage.ptsc.com.vn` | `https://sti-prod-01.ptsc.com.vn` |
| Biến CI | `STAGE_SSH_HOST`, `STAGE_SSH_USER`, `STAGE_SSH_PRIVATE_KEY`, `STAGE_SSH_KNOWN_HOSTS` | `PROD_SSH_HOST`, `PROD_SSH_USER`, `PROD_SSH_PRIVATE_KEY`, `PROD_SSH_KNOWN_HOSTS` |
| `resource_group` | `sti-stage` | `sti-production` |
| Job deploy | `stage_*` trong `.gitlab/ci/deploy-stage.yml` | `production_provenance` → `production_preflight` → `production_release` (child pipeline, **`when: manual`** kèm câu xác nhận) |

Hai điểm khác biệt về bản chất, không phải khác giá trị:

1. **Production deploy có chốt tay.** Job cuối là `when: manual` với `manual_confirmation`, nên merge vào `main` **không** tự đẩy lên production — phải bấm nút. Stage thì merge xong là chạy thẳng.
2. **Production còn phải dựng lần đầu.** Database, bucket và policy của nó chưa tồn tại; stage thì đã chạy sẵn từ lâu. Vì thế mấy bước "sao lưu trước khi đổi" ở stage sẽ thành "khởi tạo" ở production, ghi rõ trong từng bước bên dưới.

---

## GIAI ĐOẠN 0 — Chuẩn bị và an toàn

**Bước 0.1 — Xác nhận commit nguồn ở A**

```bash
git log --oneline -1 develop && git status --porcelain | wc -l
```

Ghi lại SHA in ra (hiện là `ecd0449b`). Con số cuối là số file đang sửa dở — **những file này KHÔNG đi theo lần migrate này** vì chưa được commit. Muốn chúng đi cùng thì phải commit ở A trước rồi quay lại bước này.

**Bước 0.2 — Xác nhận B sạch và đúng nhánh**

```bash
cd /Users/phatlee/Documents/Project/sti && git fetch origin && git status -sb && git log --oneline -1
```

Yêu cầu: không có dòng nào sau `## dev...origin/dev`, HEAD trùng `origin/dev`.

**Bước 0.3 — Sao lưu toàn bộ kho GitLab (bắt buộc)**

```bash
git clone --mirror git@sti-devops-01.ptsc.com.vn:ptsc/sti.git ~/backup-sti-gitlab-20260817.git
```

Bản mirror chứa mọi nhánh, tag và MR ref — nguồn khôi phục duy nhất nếu cần quay đầu hoàn toàn.

**Bước 0.4 — Ghi lại điểm quay đầu**

```bash
cd /Users/phatlee/Documents/Project/sti && git rev-parse origin/dev | tee ~/sti-dev-truoc-migrate.txt
```

**Bước 0.5 — Chụp lại cấu hình đang chạy trên máy chủ**

Làm **trước** khi đổi bất cứ thứ gì, để lát nữa còn đối chiếu khi đổi tên biến. Chạy trên **cả hai máy**:

| | Stage | Production |
|---|---|---|
| Máy | `vm-stage` | `vm-prod` |
| Thư mục env | `.../environments/uat/` | `.../environments/production/` |
| Mục đích | đối chiếu trước khi **sửa** | biết hiện trạng trước khi **khởi tạo** |

Bố cục của production **chưa được khảo sát**, đừng giả định nó giống stage — chạy đúng bộ lệnh này trên `vm-prod` rồi ghi lại kết quả thật.

Thử trước bằng quyền thường — nếu tài khoản `sti-admin-01` đã đọc được thì không cần `sudo`:

```bash
ssh vm-stage 'ls -la /opt/evolution-ptsc && find /opt/evolution-ptsc -maxdepth 4 \( -name "*.env" -o -name ".env" \) 2>/dev/null'
```

Nếu báo `Permission denied` thì mới dùng `sudo`, và **bắt buộc thêm cờ `-t`**:

```bash
ssh -t vm-stage 'sudo find /opt/evolution-ptsc -maxdepth 4 \( -name "*.env" -o -name ".env" \)'
```

> **Vì sao phải có `-t`:** `ssh host 'lệnh'` chạy non-interactive nên không cấp TTY. `sudo` trên máy này được cấu hình `(ALL : ALL) ALL` — có hỏi mật khẩu (chỉ `/usr/local/sbin/sti-stage-deploy` mới `NOPASSWD` cho CI). Không có TTY thì sudo không mở được ô nhập mật khẩu và báo `a terminal is required to read the password`. Cờ `-t` ép ssh cấp TTY.

**Bố cục thật trên STI-STAGE** (đã khảo sát 18/08, đọc được bằng quyền thường). Cùng bộ lệnh, đổi `vm-stage` → `vm-prod` và `uat` → `production` để khảo sát máy production:

| Đường dẫn | Là gì |
|---|---|
| `/opt/evolution-ptsc/current` | symlink tới release đang chạy — hiện trỏ `releases/d5d14d43…` = **HEAD nhánh `stage`** |
| `/opt/evolution-ptsc/infra/environments/uat/backend.env` | **file cấu hình thật của backend** — đối ứng với `backend.env.example` trong repo. Đây chính là file phải sửa ở Bước 8.1 |
| `/opt/evolution-ptsc/infra/environments/uat/frontend.env` | cấu hình thật của frontend |
| `/opt/evolution-ptsc/runtime/uat/runtime.env` | cấu hình tầng runtime (cổng, đường dẫn chứng thư Kong) |
| `/opt/evolution-ptsc/releases/<sha>/runtime-images.env` | digest image của từng lần deploy — đang lưu 5 bản |
| `/opt/evolution-ptsc/_incoming` | thư mục nhận bundle lúc deploy (`drwx------ root`, không đọc được) |

**Bước 0.5a — Xác nhận tên biến storage đang dùng** (chỉ in tên, không lộ giá trị):

```bash
ssh vm-stage 'grep -oE "^[A-Z0-9_]+" /opt/evolution-ptsc/infra/environments/uat/backend.env'
```

```bash
ssh vm-prod 'grep -oE "^[A-Z0-9_]+" /opt/evolution-ptsc/infra/environments/production/backend.env'
```

Ở stage, kết quả phải thấy nhóm `MINIO_*` — đó là bằng chứng trực tiếp cho bảng ánh xạ ở Bước 5.2. Ở production có ba khả năng, mỗi khả năng kéo theo một việc khác nhau:

| Kết quả trên production | Nghĩa là | Việc phải làm |
|---|---|---|
| Thấy `MINIO_*` | môi trường đã dựng theo bản GitLab cũ | đổi tên biến y như stage, Bước 8.1 |
| Thấy `S3_*` | đã có người dựng theo bản mới | chỉ kiểm giá trị, không đổi tên |
| Không có file | production chưa dựng | tạo mới từ `infra/environments/production/backend.env.example` |

**Bước 0.5b — Lưu các file cấu hình ra máy**

```bash
for f in backend frontend; do ssh vm-stage "cat /opt/evolution-ptsc/infra/environments/uat/$f.env" > ~/stage-uat-$f.env.bak; done
```

```bash
ssh vm-stage 'cat /opt/evolution-ptsc/runtime/uat/runtime.env' > ~/stage-uat-runtime.env.bak
```

Bản production, chạy sau khi Bước 0.5a xác nhận file có tồn tại:

```bash
for f in backend frontend; do ssh vm-prod "cat /opt/evolution-ptsc/infra/environments/production/$f.env" > ~/prod-backend-$f.env.bak; done
```

```bash
ssh vm-prod 'cat /opt/evolution-ptsc/runtime/production/runtime.env' > ~/prod-runtime.env.bak
```

Nếu báo `Permission denied` thì file bị giới hạn quyền — dùng bản có sudo, và **bắt buộc lọc `\r`** vì `-t` cấp TTY sẽ chèn ký tự điều khiển vào luồng ra:

```bash
ssh -t vm-stage 'sudo cat /opt/evolution-ptsc/infra/environments/uat/backend.env' | tr -d '\r' > ~/stage-uat-backend.env.bak
```

**Bước 0.5c — Ghi lại release đang chạy**

```bash
ssh vm-stage 'readlink /opt/evolution-ptsc/current && cat /opt/evolution-ptsc/current/runtime-images.env'
```

```bash
ssh vm-prod 'readlink /opt/evolution-ptsc/current && cat /opt/evolution-ptsc/current/runtime-images.env'
```

Kết quả của `vm-prod` chính là điểm quay đầu nếu lần đẩy lên production hỏng — ghi lại digest image ở đó.

Kiểm lại các file đã lưu (không được lẫn dòng `[sudo] password for ...`):

```bash
head -5 ~/stage-uat-backend.env.bak && wc -l ~/stage-uat-*.bak ~/prod-*.bak
```

> Các file `.bak` chứa mật khẩu và khoá thật của **cả hai môi trường**. Để ngoài kho git, không gửi qua chat hay email.

> File này chứa mật khẩu và khoá thật. Để ngoài kho git, không gửi qua chat hay email.

---

## GIAI ĐOẠN 1 — Nối hai kho

**Bước 1.1 — Khai A làm remote của B**

```bash
cd /Users/phatlee/Documents/Project/sti && git remote add gh /Users/phatlee/Documents/Project/evolution-ptsc
```

> Nếu báo `remote gh already exists` thì đúng — remote này đã được thêm trong lúc khảo sát. Kiểm bằng `git remote -v`.

**Bước 1.2 — Kéo nhánh `develop` từ A về B**

```bash
cd /Users/phatlee/Documents/Project/sti && git fetch gh develop:refs/remotes/gh/develop && git log --oneline -1 gh/develop
```

Phải in đúng SHA đã ghi ở Bước 0.1.

---

## GIAI ĐOẠN 2 — Gửi lịch sử GitHub lên GitLab để lưu

Đẩy **toàn bộ lịch sử** `develop` lên GitLab dưới một nhánh lưu trữ tách rời `dev`. Kể cả quy trình sau đó có trục trặc, lịch sử GitHub đã nằm an toàn trên máy chủ công ty.

```bash
cd /Users/phatlee/Documents/Project/sti && git push origin gh/develop:refs/heads/github/develop-archive
```

Kiểm chứng: `https://sti-devops-01.ptsc.com.vn/ptsc/sti/-/branches` phải thấy nhánh `github/develop-archive`.

---

## GIAI ĐOẠN 3 — Commit 1: đưa toàn bộ code GitHub sang

Mục tiêu: cây thư mục giống hệt `develop`, nhưng nằm trên dòng lịch sử của `dev` và **mang cả lịch sử GitHub làm cha thứ hai**.

**Bước 3.1 — Tạo nhánh làm việc**

```bash
cd /Users/phatlee/Documents/Project/sti && git checkout -B import/github-develop origin/dev
```

**Bước 3.2 — Ghép hai lịch sử (chưa đổi file nào)**

```bash
git merge --allow-unrelated-histories --no-commit -s ours gh/develop
```

`-s ours` nghĩa là "ghi nhận `develop` là cha thứ hai nhưng giữ nguyên nội dung hiện tại". `--allow-unrelated-histories` cần vì hai kho không chung gốc. `--no-commit` để còn sửa cây trước khi chốt.

**Bước 3.3 — Đặt nội dung cây = `develop`**

```bash
git read-tree -u --reset gh/develop
```

Lệnh này thay **toàn bộ** index và thư mục làm việc bằng cây của `develop` — thêm file mới, xoá file thừa, cập nhật file cũ, trong một lượt.

**Bước 3.4 — Kiểm chứng trước khi commit**

```bash
git diff --stat gh/develop
```

**Phải in ra rỗng.** Có dòng nào nghĩa là cây chưa khớp `develop` — dừng lại xử lý.

**Bước 3.5 — Chốt Commit 1**

```bash
git add -A && git commit -m "chore(sync): lấy trọn source từ GitHub develop (ecd0449b)"
```

**Bước 3.6 — Xem lại**

```bash
git log --graph --oneline -5
```

Phải thấy commit mới có **hai cha**: một nhánh về `022af36` (GitLab), một nhánh về `ecd0449b` (GitHub).

---

## GIAI ĐOẠN 4 — Commit 2: trả lại lớp cấu hình của GitLab

Sau Commit 1, toàn bộ cấu hình GitLab đã **biến mất** vì cây giờ là của GitHub. Giai đoạn này lấy lại đúng những gì thuộc về cấu hình.

**Bước 4.1 — Lấy lại 19 file chỉ tồn tại trên GitLab**

> **CẢNH BÁO:** không được viết `git checkout origin/dev -- scripts/ci/` theo kiểu cả thư mục. File `scripts/ci/check-doc-links.py` tồn tại ở **cả hai** kho và bản GitLab **cũ hơn** — checkout cả thư mục sẽ âm thầm kéo lùi file đó. Phải liệt kê tường minh.

```bash
git checkout origin/dev -- \
  .gitlab-ci.yml \
  .gitlab/ci/deploy-stage.yml \
  .gitlab/ci/deploy-production.yml \
  scripts/ci/build-stage-release.sh \
  scripts/ci/build-production-release.sh \
  scripts/ci/plan-stage-deploy.sh \
  scripts/ci/plan-production-deploy.sh \
  scripts/ci/deploy-stage.sh \
  scripts/ci/deploy-production.sh \
  scripts/ci/reconcile-stage.sh \
  scripts/ci/reconcile-production.sh \
  scripts/ci/run-production-release.sh \
  scripts/deploy/release-prune.sh \
  scripts/healthcheck.sh \
  infra/kong/kong.yml \
  infra/litellm/README.md \
  infra/docker/uat/.env.example \
  infra/environments/uat/litellm.env.example \
  infra/environments/production/litellm.env.example
```

**Bước 4.2 — Lấy lại 6 file hợp đồng triển khai**

Đây đúng là các file mà hai script `build-*-release.sh` đóng gói vào bản phát hành. Chúng có ở cả hai kho nhưng **bản GitLab mới khớp hạ tầng thật**:

```bash
git checkout origin/dev -- \
  infra/docker/uat/docker-compose.yml \
  infra/docker/production/docker-compose.yml \
  infra/environments/uat/backend.env.example \
  infra/environments/uat/frontend.env.example \
  infra/environments/production/backend.env.example \
  infra/environments/production/frontend.env.example
```

> Sáu file này còn phải **đổi tên biến storage** ở Bước 5.2 — lấy về trước, sửa sau.

**Bước 4.3 — Ba chỉnh sửa một dòng**

| File | Sửa gì | Từ (GitHub) | Thành (GitLab) |
|---|---|---|---|
| `backend/Dockerfile` | ghim base image | `FROM python:3.13-slim AS runtime` | `FROM python:3.13-slim-bookworm AS runtime` |
| `frontend/Dockerfile` | ghim phiên bản pnpm | `RUN corepack enable` | `RUN corepack enable && corepack prepare pnpm@11 --activate` |
| `frontend/nginx.conf` | tên miền trong CSP | `files.skct.ptsc.vn` (2 chỗ trong cùng dòng) | `sti-files.ptsc.com.vn` |

> **Chú ý phiên bản pnpm — đây là chỗ dễ sai nhất của cả bước này.** Bản GitLab ghim `pnpm@9`, nhưng cây GitHub **bắt buộc pnpm 11**: `pnpm-workspace.yaml` khai `overrides` và `allowBuilds` theo cú pháp pnpm 11, mà pnpm 9 **không đọc `overrides` từ file đó** — nó thấy rỗng trong khi `pnpm-lock.yaml` ghi 9 dòng override, và `pnpm install --frozen-lockfile` chết với `ERR_PNPM_LOCKFILE_CONFIG_MISMATCH`. Vì vậy giữ *ý* của GitLab (ghim phiên bản cho build tái lập được) nhưng **đổi số thành 11**. GitHub CI cũng dùng `pnpm/action-setup` với `version: 11` ở cả ba job.

Xem lại bản GitLab khi cần:

```bash
git show origin/dev:frontend/nginx.conf | grep -n 'Content-Security-Policy'
```

**Bước 4.4 — Kiểm chứng**

Hai lệnh này **phải in ra rỗng**:

```bash
git diff --stat origin/dev -- .gitlab-ci.yml .gitlab/ infra/kong/ infra/litellm/ scripts/healthcheck.sh scripts/deploy/release-prune.sh
```

```bash
git diff --stat origin/dev -- \
  infra/docker/uat/docker-compose.yml \
  infra/docker/production/docker-compose.yml \
  infra/environments/uat/backend.env.example \
  infra/environments/uat/frontend.env.example \
  infra/environments/production/backend.env.example \
  infra/environments/production/frontend.env.example
```

> **Phải liệt kê đúng 6 file, đừng kiểm cả thư mục.** Cây GitHub có thêm 5 file trong hai thư mục đó mà GitLab không có, nên kiểm cả thư mục sẽ luôn ra khác biệt dù mọi thứ vẫn đúng:
>
> | File thừa so với GitLab | Vì sao có | Xử lý |
> |---|---|---|
> | `infra/environments/{uat,production}/postgres.env.example` | bản GitHub thêm 10 dòng mật khẩu role app (`PTSC_*_APP_PASSWORD`) | **giữ bản GitHub** — `scripts/setup-env.sh` đọc file này khi chạy `make env` |
> | `infra/environments/{uat,production}/minio.env.example` | mẫu cho container MinIO của mô hình all-in-one | giữ, không ai gọi tới |
> | `infra/docker/production/nginx-files.conf.example` | mẫu Nginx phát hành file ra ngoài | giữ, chỉ là tài liệu tham khảo |
>
> Năm file này **hoàn toàn vô hại với deploy**: `build-stage-release.sh` và `build-production-release.sh` chỉ đóng gói đúng danh sách file được liệt kê tường minh trong script, không quét cả thư mục.

Lệnh này **phải in ra có nội dung** — xác nhận `check-doc-links.py` vẫn là bản mới của GitHub:

```bash
git diff --stat origin/dev -- scripts/ci/check-doc-links.py
```

**Bước 4.5 — Chốt Commit 2**

```bash
git add -A && git commit -m "chore(config): khôi phục lớp CI/CD và cấu hình triển khai của GitLab"
```

---

## GIAI ĐOẠN 5 — Commit 3: hoà giải hai kiến trúc

**Bước 5.1 — Port lại hàm chuẩn hoá API base URL (rủi ro cao nhất)**

Lấy lại 2 file:

```bash
git checkout origin/dev -- frontend/src/lib/api/base-url.ts frontend/src/lib/api/base-url.test.ts
```

Xem bản mẫu cách gọi của GitLab:

```bash
git show origin/dev:frontend/src/lib/api/client.ts | grep -n -B2 -A2 normalizeApiBaseUrl
```

Rồi sửa tay **3 điểm gọi** trong cây GitHub, mỗi file một dòng — thay chỗ đọc thẳng `import.meta.env.VITE_API_BASE_URL` bằng `normalizeApiBaseUrl(...)`:

- `frontend/src/lib/api/client.ts`
- `frontend/src/features/comments/hooks/useCommentStream.ts`
- `frontend/src/features/notifications/hooks/useNotificationStream.ts`

**Bước 5.2 — Đổi tên biến storage trong 4 file cấu hình**

| Biến cũ (GitLab) | Biến mới (GitHub) | Ghi chú |
|---|---|---|
| `MINIO_ENDPOINT` | `S3_ENDPOINT` | **phải thêm scheme** `http://`/`https://`, **không được có path** |
| *(chưa có)* | `S3_PUBLIC_ENDPOINT` | endpoint trình duyệt thấy. Tạm đặt bằng `S3_ENDPOINT` tới khi có `sti-files.ptsc.com.vn` |
| `MINIO_ACCESS_KEY` | `S3_ACCESS_KEY` | giữ nguyên giá trị |
| `MINIO_SECRET_KEY` | `S3_SECRET_KEY` | giữ nguyên giá trị |
| `MINIO_BUCKET` | `S3_BUCKET` | **`ptsc-attachments-uat`** — đổi tên theo quyết định 2026-08-18. Chỉ đổi biến là **chưa đủ**: phải tạo bucket + sửa policy trước, nếu không presigned PUT trả 403. Xem D.5 |
| `MINIO_SECURE` | *(bỏ)* | scheme của `S3_ENDPOINT` đã nói lên điều này |
| `MINIO_UPLOAD_URL_EXPIRY_SECONDS` | *(bỏ)* | bản mới ghim cứng 30 phút trong code |
| *(chưa có)* | `S3_REGION` | `us-east-1` |

### Hiểu đúng: biến env nằm ở hai nơi khác nhau

**Trên VM không có kho git nào.** Deploy hoạt động theo cơ chế bundle: CI đóng gói vài file rồi gửi qua SSH vào `/opt/evolution-ptsc/releases/<sha>/`. Còn giá trị env thật thì `docker-compose.yml` trỏ tới **đường dẫn tuyệt đối trên máy chủ**:

```yaml
env_file:
  - ${SERVER_ROOT:-/opt/evolution-ptsc}/infra/environments/${PTSC_ENV}/backend.env
```

Từ đó suy ra hai loại file hoàn toàn tách biệt:

| | Nằm ở đâu | Có trong git? | Ảnh hưởng runtime? | Sửa ở bước nào |
|---|---|---|---|---|
| `backend.env.example` | trong repo | **có** | **không** — chỉ là mẫu | Bước 5.2 (ngay đây) |
| `backend.env` (stage) | `/opt/evolution-ptsc/infra/environments/uat/` trên `vm-stage` | **không** (bị gitignore) | **có** — file container thật sự đọc | Bước 8.1 |
| `backend.env` (production) | `/opt/evolution-ptsc/infra/environments/production/` trên `vm-prod` | **không** (bị gitignore) | **có** — file container thật sự đọc | Bước 8.1 |

**Hai file phải sửa ở bước này** (chỉ là file mẫu, nhưng phải khớp để người sau không cấu hình nhầm):

- `infra/environments/uat/backend.env.example`
- `infra/environments/production/backend.env.example`

**Không cần sửa hai file compose.** Đã kiểm: khối `environment:` của service `backend` trong `infra/docker/{uat,production}/docker-compose.yml` chỉ có đúng một biến `SSL_CERT_FILE`, không chứa biến storage nào. Toàn bộ biến storage đến từ `env_file` trên máy chủ.

**Bước 5.2b — Cấp biến storage cho job `backend_quality` trong `.gitlab-ci.yml`**

Bước bắt buộc, nếu không pipeline sẽ đỏ ở `test_system_issue_attachments.py`.

*Vì sao:* `Settings.__init__` gọi `_resolve_settings_env_file()` — khi `PTSC_ENV` không được set thì nó đọc `infra/environments/local/backend.env`. File đó **bị gitignore**. Ở máy lập trình viên nó tồn tại (do `make env` sinh ra) và có đủ `S3_*` nên test xanh; trên CI thì không có, `Settings` rơi về mặc định `S3_ACCESS_KEY=""`, và `_make_client` ném `RuntimeError: S3 storage not configured`.

Thêm vào khối `variables:` của job `backend_quality`:

```yaml
    # Mã mới (ADR-0013) đọc S3_*. Không có thì _make_client raise
    # "S3 storage not configured" — xem backend/app/core/storage.py:63.
    # Giá trị khớp backend/.env.example và job e2e của GitHub.
    S3_ENDPOINT: http://minio:9000
    S3_PUBLIC_ENDPOINT: http://minio:9000
    S3_BUCKET: ptsc-attachments
    S3_ACCESS_KEY: ptsc-local
    S3_SECRET_KEY: ptsc-local-secret
```

Chỉ cần bấy nhiêu là đủ cho phần lớn test: `presigned_get_object` của minio-py **ký cục bộ, không gọi mạng**, nên chỉ cần có khoá chứ không cần MinIO sống. Còn `tests/integration/test_storage_minio_real.py` tự `skipif` khi thiếu `MINIO_TEST_ENDPOINT` nên sẽ bỏ qua.

Nếu sau đó vẫn còn test đỏ vì cần MinIO thật, thêm service (GitLab truyền được `command`, khác GitHub Actions):

```yaml
  services:
    - name: postgres:17
      alias: postgres
    - name: minio/minio:RELEASE.2025-04-22T22-12-26Z
      alias: minio
      command: ["server", "/data"]
      variables:
        MINIO_ROOT_USER: ptsc-local
        MINIO_ROOT_PASSWORD: ptsc-local-secret
```

**Bước 5.2c — Đổi `-x` thành `--maxfail=5` khi chạy song song**

Job hiện dùng `-n auto` kèm `-x`. Dưới xdist, `-x` dừng ở lỗi **đầu tiên của một worker bất kỳ**, nên nhánh vỡ nhiều chỗ phải chạy CI nhiều vòng mới thấy hết. GitHub cố ý dùng `--maxfail=5` đúng vì lý do này:

```
- DATABASE_URL="$TEST_DATABASE_URL" uv run pytest -n auto --cov=app --cov-report=xml --cov-report=term --cov-fail-under=70 --maxfail=5 --tb=short
```

**Bước 5.2d — Nâng pnpm lên 11 trong job `frontend_quality`**

Cùng nguyên nhân với chú ý ở Bước 4.3. Trong `.gitlab-ci.yml`, job `frontend_quality`:

```
- corepack prepare pnpm@11 --activate
```

*Vì sao:* `pnpm-workspace.yaml` của cây GitHub khai `overrides` (9 dòng vá lỗ hổng pnpm-audit) và `allowBuilds` theo cú pháp **pnpm 11**. pnpm 9 không đọc `overrides` ở file này — nó thấy cấu hình rỗng còn lockfile ghi đủ 9 dòng, nên `--frozen-lockfile` dừng với `ERR_PNPM_LOCKFILE_CONFIG_MISMATCH`.

**Đừng sửa bằng cách bỏ `--frozen-lockfile` hay chạy `pnpm install --no-frozen-lockfile`** như thông báo lỗi gợi ý: làm vậy sẽ ghi đè `pnpm-lock.yaml` ngay trong job CI, vô hiệu hoá toàn bộ 9 dòng override vá bảo mật, và biến build thành không tái lập được.

**Bước 5.3 — Cập nhật số phiên bản**

Sau Commit 1, `VERSION` bị kéo lùi từ `0.2.0` về `0.1.0`. Đặt lại và ghi `CHANGELOG.md`:

```bash
echo "0.3.0" > VERSION
```

**Bước 5.4 — Chốt Commit 3**

```bash
git add -A && git commit -m "fix(runtime): hoà giải base URL, biến storage S3_* và phiên bản sau hợp nhất"
```

---

## GIAI ĐOẠN 6 — Chạy đủ cổng chất lượng tại máy

Chạy trước khi push để không phải chờ pipeline mới biết đỏ. Đây đúng là các lệnh `.gitlab-ci.yml` sẽ chạy.

**Bước 6.1 — Backend**

```bash
cd /Users/phatlee/Documents/Project/sti/backend && uv sync --frozen --all-extras
```

```bash
cd /Users/phatlee/Documents/Project/sti/backend && uv run ruff check . && uv run ruff format --check .
```

```bash
cd /Users/phatlee/Documents/Project/sti/backend && uv run pytest -n auto --tb=short
```

**Bước 6.2 — Frontend**

```bash
cd /Users/phatlee/Documents/Project/sti && pnpm install --frozen-lockfile
```

```bash
cd /Users/phatlee/Documents/Project/sti && pnpm --filter frontend lint && pnpm --filter frontend typecheck
```

```bash
cd /Users/phatlee/Documents/Project/sti && pnpm --filter frontend test:coverage
```

```bash
cd /Users/phatlee/Documents/Project/sti && pnpm --filter frontend build
```

**Bước 6.3 — Kiểm riêng phần vừa port**

Bài test này là lưới an toàn duy nhất cho rủi ro ở Bước 5.1:

```bash
cd /Users/phatlee/Documents/Project/sti && pnpm --filter frontend test -- base-url
```

---

## GIAI ĐOẠN 7 — Đẩy lên và mở Merge Request

**Bước 7.1 — Đẩy nhánh làm việc**

```bash
cd /Users/phatlee/Documents/Project/sti && git push -u origin import/github-develop
```

**Bước 7.2 — Mở MR**

Vào `https://sti-devops-01.ptsc.com.vn/ptsc/sti/-/merge_requests/new`:

- Source branch: `import/github-develop`
- Target branch: **`dev`**

Luật `promotion_guard` cho phép MR vào `dev` từ nhánh bất kỳ trừ `dev`, `stage`, `main` — đường này hợp lệ, còn push thẳng vào `dev` thì không.

**Bước 7.3 — Chờ pipeline**

Pipeline chạy `policy → test → build`. **Không có chặng deploy** vì job deploy chỉ kích hoạt trên nhánh `stage`/`main` đã protected. Merge vào `dev` **không đụng gì tới máy chủ UAT**.

Nếu job treo ở trạng thái chờ runner: kiểm runner có đủ 4 tag `ci-build`, `docker`, `devops`, `sti`.

**Bước 7.4 — Merge** sau khi pipeline xanh và review xong.

---

## GIAI ĐOẠN 8 — Trước khi đưa lên stage (việc vận hành)

**Chưa làm giai đoạn này thì UAT vẫn chạy bản cũ, hoàn toàn bình thường.**

**Bước 8.1 — Đổi biến môi trường trên máy chủ**

Bảng tra cho cả hai môi trường — cấu trúc lệnh giống hệt, chỉ khác ba ô:

| | Stage | Production |
|---|---|---|
| Máy | `vm-stage` | `vm-prod` |
| File phải sửa | `/opt/evolution-ptsc/infra/environments/uat/backend.env` | `/opt/evolution-ptsc/infra/environments/production/backend.env` |
| Container kiểm chứng | `ptsc_uat_backend` | `ptsc_production_backend` |
| `S3_BUCKET` | `ptsc-attachments-uat` | `ptsc-attachments-prod` |
| `S3_ACCESS_KEY` | `stiuatac9e0a68fbb6eb` | `stiprd373bc893c854e9` |
| Làm lúc nào | trước khi merge `dev → stage` | trước khi bấm nút deploy ở `main` |

> **Đây là bước dễ quên nhất và hậu quả im lặng nhất.** File `.env` thật nằm ngoài git nên deploy **không** tự đổi nó. Nếu quên: backend vẫn khởi động bình thường (mặc định `S3_ENDPOINT=http://localhost:9000`, bucket `ptsc-attachments` — đều là giá trị hợp lệ nên qua được validator), `/health` chỉ kiểm database nên vẫn trả `ok`, deploy báo **thành công** — và chức năng đính kèm hỏng hoàn toàn mà không ai biết.

> **Cả cây `/opt/evolution-ptsc` thuộc root, quyền `755`.** Tài khoản `sti-admin-01` chỉ có `r-x` — đọc được nhưng **không ghi được**. Nên mọi thao tác sao lưu hay sửa file trong đó đều cần `sudo`, và `sudo` trên máy này có hỏi mật khẩu nên `ssh` phải kèm cờ `-t`. (Pipeline ghi được vào đây là nhờ đi qua `sudo /usr/local/sbin/sti-stage-deploy` — lệnh duy nhất được cấp `NOPASSWD`.)

**Sao lưu.** Bản kéo về máy ở Bước 0.5b đã đủ để khôi phục. Muốn thêm một bản trên máy chủ thì ghi vào thư mục home — không cần sudo:

```bash
ssh vm-stage 'cp -a /opt/evolution-ptsc/infra/environments/uat/backend.env ~/backend.env.bak-$(date +%Y%m%d)'
```

```bash
ssh vm-prod 'cp -a /opt/evolution-ptsc/infra/environments/production/backend.env ~/backend.env.bak-$(date +%Y%m%d)'
```

Hoặc giữ cạnh file gốc — cần sudo:

```bash
ssh -t vm-stage 'sudo cp -a /opt/evolution-ptsc/infra/environments/uat/backend.env /opt/evolution-ptsc/infra/environments/uat/backend.env.bak-$(date +%Y%m%d)'
```

**Sửa file.** Cũng cần `sudo`, và phải **sửa tại chỗ** chứ đừng tạo file mới rồi chép đè — làm vậy dễ đổi chủ sở hữu hoặc quyền của file, khiến container không đọc được:

```bash
ssh -t vm-stage 'sudo nano /opt/evolution-ptsc/infra/environments/uat/backend.env'
```

```bash
ssh -t vm-prod 'sudo nano /opt/evolution-ptsc/infra/environments/production/backend.env'
```

Sửa theo bảng ánh xạ ở Bước 5.2, lấy giá trị bucket và access key theo bảng đầu Bước 8.1. Ở production, nếu Bước 0.5a cho thấy **chưa có file**, tạo mới từ `infra/environments/production/backend.env.example` rồi điền — không chép file của stage sang, vì làm vậy production sẽ trỏ vào bucket và database của UAT.

Xong thì đối chiếu chủ sở hữu và quyền so với file `frontend.env` bên cạnh — phải giống hệt nhau:

```bash
ssh vm-stage 'ls -l /opt/evolution-ptsc/infra/environments/uat/'
```

```bash
ssh vm-prod 'ls -l /opt/evolution-ptsc/infra/environments/production/'
```

Kiểm lại tên biến sau khi sửa — phải thấy đủ nhóm `S3_*` và **không còn** `MINIO_*`:

```bash
ssh vm-stage 'grep -oE "^[A-Z0-9_]+" /opt/evolution-ptsc/infra/environments/uat/backend.env | sort'
```

```bash
ssh vm-prod 'grep -oE "^[A-Z0-9_]+" /opt/evolution-ptsc/infra/environments/production/backend.env | sort'
```

Sau khi deploy xong, xác nhận container thật sự nhận đúng giá trị (in ra tên biến, không in giá trị):

```bash
ssh vm-stage 'docker exec ptsc_uat_backend env | grep -oE "^S3_[A-Z_]+"'
```

```bash
ssh vm-prod 'docker exec ptsc_production_backend env | grep -oE "^S3_[A-Z_]+"'
```

Riêng `S3_BUCKET` nên in cả giá trị — tên bucket không phải bí mật, mà sai tên bucket lại là lỗi hay gặp nhất (xem D.5.5):

```bash
ssh vm-prod 'docker exec ptsc_production_backend env | grep S3_BUCKET'
```

**Bước 8.2 — Quyết định về cơ sở dữ liệu**

Bản GitHub là RBAC v7, có sửa trực tiếp vào migration nền `001`. Đưa lên stage đòi `make reset-db`, tức **xoá sạch dữ liệu UAT hiện có**. Hai lựa chọn:

- UAT chỉ là dữ liệu thử → reset thẳng rồi seed lại.
- UAT đã có dữ liệu nhập thật → dump ra trước, hoặc viết migration `002+` thay vì reset.

**Sao lưu database trước khi làm gì.** Cả hai môi trường dùng chung một container PostgreSQL trên `vm-data`, chỉ khác tên database:

| | Stage | Production |
|---|---|---|
| Database | `ptsc_uat` | `ptsc_prod` |
| Trạng thái | đang có dữ liệu → **bắt buộc dump** | chưa tạo → **không có gì để dump**, xem D.3 |
| Sau khi chuyển | reset + seed lại (D.2) | khởi tạo lần đầu (D.3) |

PostgreSQL chạy trong container nên `pg_dump` cũng nằm trong đó — host không có. Ba chặng: dump vào trong container, chép ra host, rồi kéo về máy.

```bash
ssh -t vm-data 'docker exec -it sti-postgres pg_dump -U sti_db_admin -h 127.0.0.1 -d ptsc_uat -Fc -f /tmp/ptsc_uat.dump'
```

```bash
ssh vm-data 'docker cp sti-postgres:/tmp/ptsc_uat.dump ~/ptsc_uat.dump'
```

```bash
scp vm-data:~/ptsc_uat.dump ~/ptsc_uat_truoc_migrate.dump
```

Production hiện chưa có database nên bước này bỏ qua. **Nhưng từ lần deploy production thứ hai trở đi thì bắt buộc**, bằng đúng ba lệnh trên với `ptsc_prod` thay cho `ptsc_uat` — lúc đó dữ liệu là thật và không có bản seed nào dựng lại được:

```bash
ssh -t vm-data 'docker exec -it sti-postgres pg_dump -U sti_db_admin -h 127.0.0.1 -d ptsc_prod -Fc -f /tmp/ptsc_prod.dump'
```

> **Đừng** viết `ssh -t ... 'pg_dump -Fc' > file.dump`. Định dạng `-Fc` là **nhị phân**, mà TTY do `-t` cấp sẽ chèn thêm ký tự `\r` vào luồng ra — file dump nhận được sẽ hỏng và chỉ phát hiện ra lúc restore. Luôn ghi ra file phía máy chủ rồi `scp`.

Kiểm bản dump đọc được trước khi tin nó:

```bash
pg_restore --list ~/ptsc_uat_truoc_migrate.dump | head -20
```

Xoá bản tạm trên máy chủ sau khi đã kéo về:

```bash
ssh vm-data 'rm -f ~/ptsc_uat.dump && docker exec sti-postgres rm -f /tmp/ptsc_uat.dump'
```

**Bước 8.3 — Đưa lên stage**

Mở MR `dev` → `stage` (luật chỉ cho phép đúng chiều này). Merge xong pipeline **tự deploy**, không có chốt tay.

**Bước 8.4 — Kiểm chứng sau deploy**

Bốn thứ phải thử tay vì cổng CI không kiểm được. Cùng một danh sách cho cả hai môi trường, chỉ khác địa chỉ:

| # | Việc thử | Kiểm cái gì | Stage | Production |
|---|---|---|---|---|
| 1 | Đăng nhập | `normalizeApiBaseUrl` — nếu request có dạng `//api/v1/...` thì Bước 5.1 làm chưa đúng | `https://sti-stage.ptsc.com.vn` | `https://sti-prod-01.ptsc.com.vn` |
| 2 | Tải lên một file đính kèm | lớp `S3_*` + policy IAM. 403 ở đây thì đọc D.5.5 trước khi đổi khoá | bucket `ptsc-attachments-uat` | bucket `ptsc-attachments-prod` |
| 3 | Tải lại chính file vừa lên | quyền `s3:GetObject` và `S3_PUBLIC_ENDPOINT` | | |
| 4 | Mở trang thông báo | luồng SSE qua Kong | | |

> Ở stage **đừng kiểm bằng hồ sơ cũ có đính kèm**: bucket đã đổi tên và dữ liệu cũ cố ý không chép sang, nên file cũ hỏng là **đúng như thiết kế**, không phải lỗi deploy. Chỉ thử với file vừa tải lên.

**Bước 8.5 — Đưa lên production**

Chỉ làm sau khi stage đã chạy ổn và bốn phép thử ở Bước 8.4 đều xanh. Trình tự bắt buộc, làm đúng thứ tự này:

| Thứ tự | Việc | Ở đâu | Tham chiếu |
|---|---|---|---|
| 1 | Tạo role + database `ptsc_prod` | `vm-data` | D.3 |
| 2 | Tạo bucket `ptsc-attachments-prod`, bật versioning, ghi đè policy `sti-prod-object-rw` | `vm-data` | D.5.4 |
| 3 | Dựng `backend.env` + `frontend.env` cho production | `vm-prod` | Bước 8.1 |
| 4 | Merge MR `stage` → `main` | GitLab | luật thăng cấp |
| 5 | **Bấm nút** ở job `deploy_production` | GitLab | job là `when: manual`, có câu xác nhận |
| 6 | Chạy migration + baseline seed | container backend production | D.3 |
| 7 | Bốn phép thử ở Bước 8.4 | trình duyệt | bảng trên |

Bước 4 **không** tự đẩy lên production: pipeline chạy `production_provenance` → `production_preflight` rồi dừng ở một child pipeline `when: manual`, hỏi *"Triển khai release đã kiểm chứng từ Stage lên Production?"*. Nghĩa là merge vào `main` là an toàn, nút bấm mới là điểm không quay đầu được.

Preflight còn đối chiếu cây mã của `main` với cây mã đã kiểm chứng ở stage — nếu hai bên lệch, job **fail chứ không deploy**. Vì thế đừng commit thẳng lên `main`; mọi thứ phải đi qua `stage` trước.

---

## GIAI ĐOẠN 9 — Đưa GitLab thành nguồn chính

**Bước 9.1 — Đổi vai trò remote ở thư mục A**

```bash
cd /Users/phatlee/Documents/Project/evolution-ptsc && git remote rename origin github
```

Từ đây thư mục làm việc chính là **B**. A chỉ giữ để lấy nốt 187 file đang sửa dở.

**Bước 9.2 — Đóng băng kho GitHub**

Trên github.com: Settings → Archive repository, và tắt Dependabot (đang tự sinh 25 nhánh).

---

# PHẦN III — VẬN HÀNH VÀ RỦI RO

## 9. Bảng rủi ro

| # | Rủi ro | Mức | Ghi chú |
|---|---|---|---|
| 1 | **Database**: RBAC v7 sửa trực tiếp migration nền `001` → deploy đòi `make reset-db`, **xoá sạch dữ liệu**. Stage: mất dữ liệu UAT hiện có. Production: chưa có database nên lần đầu vô hại, **nhưng từ lần deploy thứ hai trở đi là mất dữ liệu thật** | Cao | Stage nổ ở bước promote `dev → stage`; production nổ ở mọi lần promote `stage → main` về sau. Xem Bước 8.2 và D.3 |
| 2 | Mất `normalizeApiBaseUrl` → frontend hỏng, **CI không bắt được** | Cao | Đã xử lý ở Bước 5.1, kiểm ở Bước 6.3 |
| 3 | **Bảo mật**: file `PTSC-STI_Thong-tin-ha-tang.xlsx` chứa mật khẩu SSH 4 máy chủ, mật khẩu superuser PostgreSQL, secret key S3 và token đăng ký Runner ở dạng chữ thường | Cao | Khuyến nghị xoay vòng ít nhất token Runner và secret key S3. Repo có `.gitleaks.toml` — tuyệt đối không commit file này |
| 4 | Storage production chưa được dựng: bucket `ptsc-attachments-prod` chưa tạo, policy `sti-prod-object-rw` còn trỏ bucket cũ | Trung bình | Backend **không tự tạo bucket** → đính kèm lỗi ngay từ file đầu tiên. Stage và prod chung một AIStor nên policy là ranh giới duy nhất giữa hai môi trường. Quy trình đủ 8 bước ở D.5.4 |
| 5 | Domain public `sti-files.ptsc.com.vn` chưa có DNS/TLS | Trung bình | Presigned URL chưa đi ra ngoài được. `S3_PUBLIC_ENDPOINT` tạm trỏ nội bộ |
| 6 | Hạn chữ ký upload tụt 2 giờ → 30 phút, không có env chỉnh | Trung bình | Nếu vướng, phải sửa hằng số `SIGNED_UPLOAD_TTL_SECONDS` trong code |
| 7 | 187 file đang sửa dở trên GitHub chưa commit | Thấp | **Không** nằm trong lần chuyển này |
| 8 | `.github/workflows/` theo cây sang GitLab thành file chết | Thấp | Dọn trong một commit riêng sau khi merge |
| 9 | SMTP và Entra ID chưa có thông tin | Thấp | `EMAIL_MODE=off`, SSO tắt — password self-service chưa dùng được |
| 10 | **Quên đổi `.env` thật trên VM** → backend chạy với mặc định `http://localhost:9000` + bucket `ptsc-attachments`, `/health` chỉ kiểm database nên vẫn xanh, deploy báo thành công, đính kèm hỏng âm thầm | Cao | File `.env` nằm ngoài git, deploy không tự đổi. Xem Bước 8.1 và phép thử tay ở Bước 8.4 |
| 11 | **Khoá root AIStor (`sti-root-*`) đã lộ qua ảnh chụp màn hình 2026-08-18** — mở toàn bộ storage của cả stage lẫn production | Cao | Xoay vòng: sửa file nguồn mount vào `/run/secrets/aistor_root_password` rồi tạo lại container `sti-aistor` (cần cửa sổ dừng storage ngắn) |

## 10. Cách quay đầu ở từng giai đoạn

| Đang ở đâu | Lệnh quay đầu |
|---|---|
| Giai đoạn 3–6, chưa push | `git checkout dev && git branch -D import/github-develop` |
| Đã push nhánh, chưa merge | `git push origin --delete import/github-develop` |
| Đã merge vào `dev` | Revert commit merge trên giao diện GitLab (nút Revert trong MR) |
| Đã deploy lên **stage** | Revert MR `dev → stage` rồi để pipeline deploy lại; env trên máy chủ khôi phục từ `~/stage-uat-*.bak` (Bước 0.5b) |
| Đã merge `stage → main` nhưng **chưa bấm nút** | Revert MR trên `main`. Chưa có gì chạm tới production |
| Đã bấm nút deploy **production** | Deploy lại release cũ theo digest ghi ở Bước 0.5c; database khôi phục từ bản dump ở Bước 8.2; env khôi phục từ `~/prod-*.bak` |
| Hỏng nặng | Khôi phục từ bản mirror ở Bước 0.3 |

Nhánh `github/develop-archive` ở Giai đoạn 2 **không bao giờ xoá** — đó là bản lưu lịch sử GitHub trên máy chủ công ty.

## 11. Biến môi trường trên GitLab nằm ở đâu

| # | Tầng | Xem ở đâu | Ví dụ trong dự án này |
|---|---|---|---|
| 1 | Khai thẳng trong YAML | đọc bằng git, công khai | `STAGE_SSH_HOST`, `POSTGRES_USER` |
| 2 | **CI/CD Variables cấp Project** | `/ptsc/sti/-/settings/ci_cd` | `STAGE_SSH_PRIVATE_KEY`, `STAGE_SSH_KNOWN_HOSTS`, `PROD_SSH_PRIVATE_KEY`, `PROD_SSH_KNOWN_HOSTS` |
| 3 | Cấp Group | `/groups/ptsc/-/settings/ci_cd` | kế thừa xuống mọi project |
| 4 | Cấp Instance | `/admin/application_settings/ci_cd` (cần root) | |
| 5 | **dotenv artifact giữa job** | **không cấu hình ở đâu cả** — job trước sinh ra qua `reports: dotenv` | `STAGE_BACKEND_IMAGE`, `STAGE_DEPLOY_ACTION`, `PROMOTION_MODE` |
| 6 | Predefined của GitLab | tự có | `CI_REGISTRY`, `CI_REGISTRY_USER/PASSWORD`, `CI_COMMIT_SHA` |

Hai chỗ **không** nằm trong GitLab:

- **Biến của Runner:** `/etc/gitlab-runner/config.toml` trên STI-DEVOPS-01 (192.168.23.221).
- **Biến runtime của ứng dụng** (`DATABASE_URL` thật, khoá storage, `JWT_SECRET_KEY` production): trên máy chủ ứng dụng, dưới `/opt/evolution-ptsc/`.

Liệt kê tầng 2 bằng dòng lệnh (cần Personal Access Token scope `api` — dự án hiện chưa dùng PAT nào):

```bash
curl -s --header "PRIVATE-TOKEN: <PAT>" "https://sti-devops-01.ptsc.com.vn/api/v4/projects/ptsc%2Fsti/variables"
```

## 12. Ba lỗi dễ mắc nhất

1. **Checkout cả thư mục `scripts/ci/`** → kéo lùi `check-doc-links.py` về bản 19/07. Luôn liệt kê tường minh từng file (Bước 4.1).
2. **Quên port `base-url.ts`** → frontend hỏng trên stage, mọi cổng CI vẫn xanh vì file test bị xoá cùng (Bước 5.1).
3. **Đổi `S3_BUCKET` mà quên tạo bucket + sửa policy** → presigned PUT trả **403 AccessDenied** (không phải 404), rất dễ chẩn đoán nhầm thành sai khoá. Thủ tục đủ 5 bước ở D.5.

---

# PHỤ LỤC A — Bảy mươi file thuộc hai commit riêng của GitLab

**Nhóm A — commit MinIO `072f821` (55 file):** `backend/app/core/{config,storage,sentry}.py`, `backend/app/api/v1/{admin,attachments}.py`, `backend/app/models/{attachment,council_meeting,task_attachment}.py`, `backend/app/services/{attachment,meeting_attachment,proposal_cover,task_attachment}_service.py`, `backend/tests/{test_storage,test_storage_remove,test_deploy_config}.py`, `frontend/src/features/*/api/upload*.ts`, `frontend/src/lib/env.ts`, `frontend/{nginx.conf,Dockerfile}`, toàn bộ `infra/environments/*/{backend,frontend}.env.example`, `infra/docker/{uat,production,internet-test}/docker-compose.yml`, `scripts/deploy/*.sh`.

**Nhóm B — commit Kong `1cbe966` (15 file):** `frontend/src/lib/api/{base-url.ts,base-url.test.ts,client.ts}`, `frontend/src/features/comments/hooks/useCommentStream.ts`, `frontend/src/features/notifications/hooks/useNotificationStream.ts`, `infra/kong/kong.yml`, `infra/litellm/README.md`, `infra/docker/uat/{docker-compose.yml,.env.example}`, `infra/environments/{uat,production}/{frontend,litellm}.env.example`.

Phần hạ tầng của cả hai nhóm giữ theo GitLab; phần `frontend/src/lib/api/` phải **port sang cây GitHub** — đây chính là rủi ro #2.

# PHỤ LỤC B — Lệnh tự kiểm chứng lại kết luận

Xem toàn bộ nhánh trên GitLab mà không cần clone:

```bash
git ls-remote git@sti-devops-01.ptsc.com.vn:ptsc/sti.git
```

Xem lịch sử `dev` theo ngày:

```bash
cd /Users/phatlee/Documents/Project/sti && git log --format='%h %ad %s' --date=short origin/dev
```

Liệt kê file chỉ có trên GitLab (chưa có ở GitHub):

```bash
cd /Users/phatlee/Documents/Project/sti && git diff --name-status origin/dev gh/develop | awk '$1=="D"{print $2}'
```

Xem đúng danh sách file được đóng gói vào bản phát hành stage:

```bash
cd /Users/phatlee/Documents/Project/sti && git show origin/dev:scripts/ci/build-stage-release.sh | grep -n 'infra/'
```

# PHỤ LỤC C — Bốn máy chủ liên quan

| Hostname | Vai trò | IP | Service chính |
|---|---|---|---|
| STI-DEVOPS-01 | DevOps | 192.168.23.221 | GitLab CE, GitLab Runner, Container Registry |
| STI-STAGE | UAT | 192.168.23.222 | Docker, Kong, Nginx, FastAPI |
| STI-PROD-01 | Production | 192.168.23.223 | Docker, Kong, Nginx, FastAPI |
| STI-DATA-01 | Dữ liệu | 192.168.23.224 | PostgreSQL 15.18, MinIO/AIStor, Nginx |

Thư mục triển khai trên hai máy ứng dụng: `/opt/evolution-ptsc`.

# PHỤ LỤC D — Reset và seed database cho stage / production

> ⚠️ **LỖI THỜI (2026-09-29) — nhật ký đợt chuyển 08/2026, đừng làm theo.** D.3 seed production bằng `--profile baseline`,
> mà baseline KHÔNG dựng được DB rỗng (trigger ghế Trưởng nổ `23514`). Production đã dựng bằng `--profile init` và giữ data
> thật từ 2026-09-24. Quy trình hiện hành, cho cả dựng lại lẫn khôi phục: [database-rebuild.md](./database-rebuild.md).

Hai môi trường đi hai đường khác nhau vì xuất phát điểm khác nhau — **đừng dùng lệnh của bên này cho bên kia**:

| | Stage (`ptsc_uat`) | Production (`ptsc_prod`) |
|---|---|---|
| Xuất phát điểm | database đã tồn tại, có dữ liệu | chưa tạo role, chưa tạo database |
| Việc phải làm | **reset**: dump → DROP SCHEMA → migrate → seed | **khởi tạo**: tạo role + db → migrate → seed |
| Profile seed | `init` (có tài khoản mẫu dùng chung mật khẩu) | `baseline` (**bắt buộc** — profile khác bị chặn cứng) | 
| Biến cần thêm | không | `PTSC_ALLOW_BASELINE_SEED_PROD=1` |
| Container chạy lệnh | `ptsc_uat_backend` trên `vm-stage` | `ptsc_production_backend` trên `vm-prod` |
| Mục | D.2 | D.3 |
| Làm lại về sau | vô hại, cứ reset | **mất dữ liệu thật** — phải dump trước, xem Bước 8.2 |

## D.1 Ba sự thật phải biết trước

**1. Migration KHÔNG tự chạy ở bất kỳ đâu.** Đã kiểm cả ba nơi: `CMD` của image backend chỉ có `uvicorn`; `lifespan` trong `main.py` chỉ khởi động APScheduler; `scripts/ci/deploy-stage.sh` không có một dòng `alembic` nào. Nghĩa là **deploy xong schema vẫn y nguyên** — phải chạy tay.

**2. Image backend đã chứa đủ đồ nghề.** Dockerfile copy vào image: `app/`, `alembic/`, `scripts/`, `alembic.ini`, và `PATH` có sẵn `/app/.venv/bin`. Biến môi trường (kể cả `DATABASE_URL`) đã nạp trong container qua `env_file`. Nên chỉ cần `docker exec` vào container đang chạy, không cần cài gì trên máy chủ, không cần repo.

**3. Ba profile seed, và production bị chặn cứng.**

| Profile | Nội dung | Dùng cho |
|---|---|---|
| `init` (mặc định) | reference data + tài khoản + RBAC, không có hồ sơ nghiệp vụ | dev, UAT |
| `demo` | `init` + hồ sơ Ý tưởng/Nhiệm vụ dummy | QA, e2e |
| `baseline` | **chỉ** từ vựng quyền RBAC v7 + departments + domains + admin lấy từ env | **UAT sạch, production** |

Guard trong `scripts/seeders/orchestrator.py`: khi `ENVIRONMENT=production`,

- `init` và `demo` bị **từ chối thẳng** — chúng tạo hàng loạt tài khoản dùng chung một hash bcrypt (`password123`), tuyệt đối không được vào database thật;
- `baseline` cũng bị chặn, **trừ khi** đặt `PTSC_ALLOW_BASELINE_SEED_PROD=1` — escape hatch cố ý, chỉ mở cho đúng một lần chạy bootstrap.

Stage hiện đặt `ENVIRONMENT="uat"` nên không dính guard này.

## D.2 Reset stage (`ptsc_uat` — đang có dữ liệu)

**Bước D.2.1 — Dump backup trước.** Theo đúng Bước 8.2.

**Bước D.2.2 — Xoá schema.**

> ⚠️ **Đừng dùng `alembic downgrade base`.** Bản GitHub sửa trực tiếp migration nền `001`, trong khi database hiện tại được dựng bởi `001` phiên bản **cũ**. Hàm `downgrade` của bản mới không biết các đối tượng do bản cũ tạo ra → chết giữa chừng và để lại schema nửa vời, khó gỡ hơn lúc đầu. Cách chắc chắn là xoá thẳng schema rồi dựng lại.

> **PostgreSQL trên STI-DATA-01 chạy trong Docker container** (`postgres:15.18-bookworm` là tag image, không phải gói apt). Host **không có** client `psql` — chạy thẳng sẽ báo `psql: command not found`. Mọi lệnh psql/pg_dump phải đi qua `docker exec`.

**Đã khảo sát 18/08** — hai container trên STI-DATA-01, và tài khoản `sti-admin-01` **thuộc nhóm `docker`** nên không cần `sudo` cho lệnh docker:

> ⚠️ **Tài khoản superuser database là `sti_db_admin`** (dấu gạch **dưới**). File `PTSC-STI_Thong-tin-ha-tang.xlsx` mục 2 ghi nhầm thành `sti-db-admin` (gạch ngang) — nên sửa lại trong file gốc. Đừng lẫn với tài khoản SSH `sti-admin-01`, đó là hai thứ khác nhau.

| Container | Image | Vai trò |
|---|---|---|
| `sti-postgres` | `postgres:15.18-bookworm` | PostgreSQL |
| `sti-aistor` | `sti-registry.ptsc.com.vn:5050/ptsc/sti/aistor` | Object storage (S3) |

Xoá schema:

```bash
ssh -t vm-data 'docker exec -it sti-postgres psql -U sti_db_admin -h 127.0.0.1 -d ptsc_uat -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public; GRANT ALL ON SCHEMA public TO sti_uat_app;"'
```

Giữ `-h 127.0.0.1` để ép kết nối TCP — bỏ đi thì psql dùng unix socket và rơi vào peer auth, đăng nhập bằng `sti_db_admin` sẽ trượt.

**Bước D.2.3 — Dựng lại schema và seed** (chạy trên STI-STAGE, qua container backend):

```bash
ssh vm-stage 'docker exec ptsc_uat_backend alembic upgrade head'
```

```bash
ssh vm-stage 'docker exec ptsc_uat_backend python scripts/seed.py --profile init'
```

Đổi `init` thành `demo` nếu muốn có hồ sơ dummy cho QA, hoặc `baseline` nếu muốn UAT sạch giống production.

**Bước D.2.4 — Khởi động lại backend** để scheduler và cache chạy trên schema mới:

```bash
ssh vm-stage 'docker restart ptsc_uat_backend && sleep 5 && docker exec ptsc_uat_backend python -c "print(1)" && curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:18000/health'
```

`/health` phải trả `200`. Trả `503` nghĩa là backend không kết nối được database.

## D.3 Khởi tạo production (`ptsc_prod`)

Theo file hạ tầng thì database `ptsc_prod` và role `sti_prod_app` **chưa được tạo** — nên đây là việc khởi tạo lần đầu, không phải reset. Kiểm lại trước khi làm:

```bash
ssh -t vm-data 'docker exec -it sti-postgres psql -U sti_db_admin -h 127.0.0.1 -l | grep ptsc'
```

**Bước D.3.1 — Tạo role và database** (dùng superuser, mật khẩu lấy từ file hạ tầng mục 2):

```sql
CREATE ROLE sti_prod_app LOGIN PASSWORD '<mật khẩu application user prod>';
CREATE DATABASE ptsc_prod OWNER sti_prod_app;
```

**Bước D.3.2 — Bật extension.** PostgreSQL 15 coi `pg_trgm` và `unaccent` là *trusted*, nên chủ sở hữu database tự bật được, không cần superuser. Baseline `001` sẽ tự chạy `CREATE EXTENSION`; nếu vì lý do nào đó thất bại thì bật tay:

```sql
\c ptsc_prod
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;
```

**Bước D.3.3 — Xác nhận tên container backend production.** Compose sinh tên theo `ptsc_${PTSC_ENV}_backend`, mà `PTSC_ENV=production` ở môi trường này, nên tên là **`ptsc_production_backend`**. Vẫn nên đối chiếu một lần cho chắc:

```bash
ssh vm-prod 'docker ps --format "{{.Names}}\t{{.Status}}"'
```

**Bước D.3.4 — Dựng schema và seed baseline:**

```bash
ssh vm-prod 'docker exec ptsc_production_backend alembic upgrade head'
```

```bash
ssh vm-prod 'docker exec -e PTSC_ALLOW_BASELINE_SEED_PROD=1 ptsc_production_backend python scripts/seed.py --profile baseline'
```

Đối chiếu với stage ở D.2: bên đó dùng `--profile init` và **không** cần biến `PTSC_ALLOW_BASELINE_SEED_PROD`. Seeder từ chối `init`/`demo` khi `ENVIRONMENT=production` vì hai profile ấy tạo hàng loạt tài khoản dùng chung một mật khẩu.

**Bước D.3.5 — Tài khoản quản trị đầu tiên.** Baseline seed tạo admin từ ba biến trong `backend.env` production: `PTSC_CREATE_INITIAL_ADMIN=1`, `INITIAL_ADMIN_EMAIL`, `INITIAL_ADMIN_PASSWORD`. Đăng nhập lần đầu xong **đổi mật khẩu ngay**, rồi đặt lại `PTSC_CREATE_INITIAL_ADMIN=0`.

## D.4 Ba việc production còn thiếu ngoài database

Theo file hạ tầng, ba hạng mục sau **chưa có** và đều chặn production chạy đủ chức năng:

| Hạng mục | Trạng thái | Ảnh hưởng |
|---|---|---|
| Bucket `ptsc-attachments-prod` + policy `sti-prod-object-rw` | chưa tạo / chưa sửa | Backend **không tự tạo bucket**. Quy trình đầy đủ ở D.5.4 |
| Role + database `ptsc_prod` | chưa tạo | Xem D.3 |
| Domain public + TLS cho storage | chưa cấu hình | Presigned URL không ra được Internet |

Toàn bộ thao tác storage cho production nằm ở **D.5.4**. Nếu cần làm bằng giao diện thay vì dòng lệnh, console AIStor chỉ nghe loopback nên phải mở tunnel từ máy anh:

```bash
ssh -L 9001:127.0.0.1:9001 vm-data
```

Giữ phiên ssh đó mở rồi vào `http://127.0.0.1:9001` bằng trình duyệt. Object storage chạy trong container **`sti-aistor`**, nên nếu image có sẵn `mc` thì cũng thao tác được bằng dòng lệnh qua `docker exec -it sti-aistor mc ...`.

## D.5 Object storage — một AIStor, hai bucket, hai policy

Toàn bộ mục này đã được kiểm chứng trực tiếp trên hệ thống ngày **2026-08-18**, không còn suy đoán.

### D.5.1 Bản đồ đã xác minh

| Hạng mục | Sự thật |
|---|---|
| Instance | **Một** AIStor duy nhất trên STI-DATA-01 (192.168.23.224), container `sti-aistor`, phục vụ **cả stage lẫn production** |
| Khoá root | Không nằm trong biến môi trường mà trong file: `MINIO_ROOT_USER_FILE` → `/run/secrets/aistor_root_user`, `MINIO_ROOT_PASSWORD_FILE` → `/run/secrets/aistor_root_password` |
| Danh tính ứng dụng | `stiuatac9e0a68fbb6eb` · `stiprd373bc893c854e9` — là **user thường trong IAM**, KHÔNG phải service account |
| Policy | `sti-uat-object-rw` · `sti-prod-object-rw` — **riêng biệt** cho từng môi trường |
| Bucket đang dùng | `ptsc-attachments-uat` (tạo 2026-08-18) · `ptsc-attachments-prod` (**chưa tạo**) |
| Bucket cũ | `proposal-attachments-uat` · `proposal-attachments-prod` — giữ nguyên, chưa xoá. Chốt **không chép dữ liệu sang** vì database stage đã reset nên các object đó đã mồ côi |

Vì chỉ có một instance, **policy của user IAM là ranh giới an toàn duy nhất** giữa stage và production. Không tường lửa, không máy riêng, không gì khác đứng giữa.

### D.5.2 Bốn điều phải nhớ

1. **Không bao giờ gắn policy dựng sẵn `readwrite`.** Nó cho `s3:*` trên **mọi bucket**: lỗi 403 biến mất và ranh giới giữa hai môi trường biến mất cùng lúc, không có dấu hiệu gì báo.
2. **Policy phải có đủ hai dòng `Resource`** — một cho thao tác trên bucket, một cho thao tác trên object (`/*`). Thiếu dòng thứ hai thì liệt kê bucket được nhưng PUT file vẫn 403.
3. **Khoá root không được nằm trong env của ứng dụng.** Nó mở cả hai môi trường. Chỉ dùng thủ công, và xoá alias ngay sau khi xong việc.
4. **CORS là cấu hình toàn cục của instance**, không tách theo bucket. Khi production lên, allow-origin phải chứa cả origin stage lẫn origin prod — nghĩa là chặn thật nằm ở chữ ký presigned và policy, không nằm ở CORS.

### D.5.3 Quy trình cho STAGE (đã chạy xong 2026-08-18)

**Bước 1 — lấy khoá root và gắn alias.** Khoá nằm trong file, đọc bằng hai lệnh sau; **đừng chụp màn hình giá trị**:

```bash
ssh vm-data 'docker exec sti-aistor cat /run/secrets/aistor_root_user'
```

```bash
ssh vm-data 'docker exec sti-aistor cat /run/secrets/aistor_root_password'
```

```bash
ssh -t vm-data 'docker exec -it sti-aistor mc alias set stiroot http://localhost:9000'
```

Alias ghi vào `/tmp/.mc/config.json` **bên trong container** nên mất sau mỗi lần container restart — phải tạo lại mỗi phiên làm việc.

**Bước 2 — tạo bucket:**

```bash
ssh -t vm-data 'docker exec -it sti-aistor mc mb stiroot/ptsc-attachments-uat'
```

**Bước 3 — soạn policy.** Ghi file trên máy chủ rồi nạp vào container; heredoc chạy thẳng qua `docker exec` rất dễ hỏng vì dấu ngoặc kép:

```bash
ssh vm-data 'cat > /tmp/uat-rw.json' <<'EOF'
{
  "Version": "2012-10-17",
  "Statement": [
    { "Effect": "Allow", "Action": ["s3:ListBucket", "s3:GetBucketLocation"],
      "Resource": ["arn:aws:s3:::ptsc-attachments-uat"] },
    { "Effect": "Allow", "Action": ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"],
      "Resource": ["arn:aws:s3:::ptsc-attachments-uat/*"] }
  ]
}
EOF
```

```bash
ssh vm-data 'docker cp /tmp/uat-rw.json sti-aistor:/tmp/uat-rw.json'
```

**Bước 4 — lưu lại policy cũ rồi ghi đè.** `mc admin policy create` với tên đã tồn tại sẽ **thay thế** nội dung, và vì giữ nguyên tên nên liên kết user ↔ policy không phải gắn lại:

```bash
ssh -t vm-data 'docker exec -it sti-aistor mc admin policy info stiroot sti-uat-object-rw'
```

```bash
ssh -t vm-data 'docker exec -it sti-aistor mc admin policy create stiroot sti-uat-object-rw /tmp/uat-rw.json'
```

**Bước 5 — đối chiếu**, phải thấy `ptsc-attachments-uat` ở cả hai dòng `Resource`:

```bash
ssh -t vm-data 'docker exec -it sti-aistor mc admin policy info stiroot sti-uat-object-rw'
```

**Bước 6 — đổi biến và khởi động lại backend.** File `.env` thuộc `root`, phải sửa tại chỗ để giữ nguyên quyền sở hữu:

```bash
ssh -t vm-stage 'sudo nano /opt/evolution-ptsc/infra/environments/uat/backend.env'
```

Đặt `S3_BUCKET=ptsc-attachments-uat`, lưu bằng `Ctrl+O` → `Enter` → `Ctrl+X`, rồi:

```bash
ssh vm-stage 'docker restart ptsc_uat_backend'
```

**Bước 7 — thử tay và dọn dẹp.** Đính kèm một file qua giao diện, phải lên được và tải về được. Xong thì xoá alias mang khoá root khỏi container:

```bash
ssh -t vm-data 'docker exec -it sti-aistor mc alias remove stiroot'
```

### D.5.4 Quy trình cho PRODUCTION (chưa chạy)

Giống hệt stage, khác đúng bốn chỗ: tên bucket, tên policy, tên user, và máy chủ ứng dụng là **192.168.23.223**. Thêm một bước versioning vì đây là dữ liệu thật.

**Bước 1 — alias root:** y như D.5.3 bước 1.

**Bước 2 — tạo bucket và bật versioning ngay.** File đính kèm không tái tạo lại được, mà backup thì hiện chưa có:

```bash
ssh -t vm-data 'docker exec -it sti-aistor mc mb stiroot/ptsc-attachments-prod'
```

```bash
ssh -t vm-data 'docker exec -it sti-aistor mc version enable stiroot/ptsc-attachments-prod'
```

**Bước 3 — soạn policy prod:**

```bash
ssh vm-data 'cat > /tmp/prod-rw.json' <<'EOF'
{
  "Version": "2012-10-17",
  "Statement": [
    { "Effect": "Allow", "Action": ["s3:ListBucket", "s3:GetBucketLocation"],
      "Resource": ["arn:aws:s3:::ptsc-attachments-prod"] },
    { "Effect": "Allow", "Action": ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"],
      "Resource": ["arn:aws:s3:::ptsc-attachments-prod/*"] }
  ]
}
EOF
```

```bash
ssh vm-data 'docker cp /tmp/prod-rw.json sti-aistor:/tmp/prod-rw.json'
```

**Bước 4 — ghi đè policy prod:**

```bash
ssh -t vm-data 'docker exec -it sti-aistor mc admin policy info stiroot sti-prod-object-rw'
```

```bash
ssh -t vm-data 'docker exec -it sti-aistor mc admin policy create stiroot sti-prod-object-rw /tmp/prod-rw.json'
```

**Bước 5 — đối chiếu:**

```bash
ssh -t vm-data 'docker exec -it sti-aistor mc admin policy info stiroot sti-prod-object-rw'
```

Nhân thể xác nhận cô lập: policy prod **chỉ** được nhắc `ptsc-attachments-prod`, policy UAT **chỉ** được nhắc `ptsc-attachments-uat`. Nếu thấy tên bucket của môi trường kia lọt vào, sửa ngay.

**Bước 6 — đổi biến và khởi động lại backend production.** Tên container theo mẫu `ptsc_${PTSC_ENV}_backend`, xác định chính xác bằng:

```bash
ssh vm-prod 'docker ps --format "{{.Names}}"'
```

```bash
ssh -t vm-prod 'sudo nano /opt/evolution-ptsc/infra/environments/production/backend.env'
```

Ngoài `S3_BUCKET=ptsc-attachments-prod`, kiểm luôn bốn biến còn lại của lớp storage — `S3_ENDPOINT`, `S3_PUBLIC_ENDPOINT`, `S3_ACCESS_KEY` (`stiprd373bc893c854e9`), `S3_SECRET_KEY` — vì đây là lần đầu môi trường này chạy. `S3_ENDPOINT` và `S3_PUBLIC_ENDPOINT` **bắt buộc có scheme** `http://`/`https://` và **không được có path**, nếu không validator từ chối lúc khởi động.

Lưu rồi restart bằng tên container vừa tra được.

**Bước 7 — thêm origin production vào CORS.** Vì CORS là cấu hình toàn cục của instance, allow-origin phải liệt kê cả hai origin (stage và prod) thì trình duyệt mới gọi được presigned URL.

**Bước 8 — thử tay rồi xoá alias root** như D.5.3 bước 7.

### D.5.5 Chẩn đoán — hai cái bẫy đã gặp thật

**Sai tên bucket cho lỗi 403, không phải 404.** Nếu `S3_BUCKET` trỏ vào bucket không tồn tại, S3 trả **403 AccessDenied** chứ không phải `NoSuchBucket` — vì tầng phân quyền chạy **trước** phép kiểm tồn tại, mà policy chỉ mở cho đúng bucket của nó. Rất dễ chẩn đoán nhầm thành sai khoá. Đối chiếu bằng hai lệnh, kết quả phải khớp từng ký tự:

```bash
ssh -t vm-data 'docker exec -it sti-aistor mc ls stiroot'
```

```bash
ssh vm-stage 'docker exec ptsc_uat_backend env | grep S3_BUCKET'
```

**"Access Denied" của `svcacct`/`accesskey` không phải chuyện quyền.** Hai user ứng dụng là **user IAM thường**, không phải service account, nên `mc admin user svcacct info\|edit` và `mc admin accesskey edit` đều trả `Access Denied. (Authentication failed…)` — kể cả khi chạy bằng khoá root. Câu chữ đó đánh lạc hướng hoàn toàn. Cửa đúng là `mc admin policy` như D.5.3 bước 4. Cách phân biệt nhanh:

```bash
ssh -t vm-data 'docker exec -it sti-aistor mc admin accesskey ls stiroot'
```

Danh tính hiện ở dòng `User:` mà **không có access key con nào bên dưới** thì đó là user thường. Còn `mc admin user info stiroot <tên>` sẽ cho biết `PolicyName` đang gắn.

Cũng lưu ý: `mc ls` ở cấp gốc luôn hiện `0B` cho mọi bucket vì phép liệt kê không duyệt object. Muốn biết bucket có dữ liệu chưa thì dùng `mc du stiroot/<bucket>`.

### D.5.6 Việc còn treo — xoay vòng khoá root

Khoá root AIStor đã lộ qua ảnh chụp màn hình ngày 2026-08-18. Nó mở toàn bộ storage của cả hai môi trường, nên cần xoay vòng: sửa nội dung file nguồn được mount vào `/run/secrets/aistor_root_user` và `/run/secrets/aistor_root_password` (tìm file nguồn qua `docker inspect sti-aistor`), rồi tạo lại container `sti-aistor`. Cần một cửa sổ dừng storage ngắn — đính kèm sẽ lỗi trong lúc container khởi động lại, các chức năng khác không ảnh hưởng.

## PHỤ LỤC E — Vào bốn máy chủ mà không phải gõ mật khẩu

Mọi lệnh trong tài liệu này đều viết dạng đầy đủ `ssh sti-admin-01@192.168.23.xxx …` và mặc định sẽ hỏi mật khẩu **mỗi lần**. Một quy trình như D.5.4 có gần hai chục lệnh, tức gõ mật khẩu gần hai chục lượt. Phụ lục này dựng cấu hình để gõ đúng một lần.

Giải pháp đi hai tầng, tầng đầu có hiệu lực ngay mà không cần đụng gì tới máy chủ.

## E.1 Cấu hình phía máy trạm

Thêm vào `~/.ssh/config` (sao lưu file cũ trước), rồi tạo thư mục chứa socket:

```bash
mkdir -p ~/.ssh/cm && chmod 700 ~/.ssh/cm
```

```
Host vm-devops
    HostName 192.168.23.221
Host vm-stage
    HostName 192.168.23.222
Host vm-prod
    HostName 192.168.23.223
Host vm-data
    HostName 192.168.23.224

Host vm-*
    User sti-admin-01
    IdentityFile ~/.ssh/ptsc_vm_ed25519
    IdentitiesOnly yes
    AddKeysToAgent yes
    UseKeychain yes
    ControlMaster auto
    ControlPath ~/.ssh/cm/%C
    ControlPersist 30m
    ServerAliveInterval 60
```

Bốn khối `HostName` đặt **trước** khối `vm-*` — ssh lấy giá trị đầu tiên tìm thấy cho mỗi từ khoá nên thứ tự này là bắt buộc.

⚠️ **Đừng đặt tên nhóm là `sti-*`.** Mẫu đó khớp luôn cả entry `sti-devops-01.ptsc.com.vn` đang dùng cho git-over-ssh tới GitLab (user `git`, key `ptsc_sti_ed25519`), gây lẫn cấu hình. Tiền tố `vm-` không đụng gì.

`ControlMaster` cho hiệu quả **ngay lập tức kể cả khi vẫn dùng mật khẩu**: phiên đầu tiên tới một máy mở một kênh dùng chung, mọi lệnh sau tái sử dụng kênh đó và không xác thực lại, trong 30 phút kể từ lệnh cuối cùng.

## E.2 Bỏ hẳn mật khẩu bằng khoá

Tạo khoá riêng cho việc quản trị máy chủ — tách khỏi khoá GitLab để khi phải thu hồi thì chỉ thu hồi một thứ:

```bash
ssh-keygen -t ed25519 -f ~/.ssh/ptsc_vm_ed25519 -C "vm-admin"
```

**Nên đặt passphrase.** Vì config đã bật `UseKeychain yes`, macOS lưu passphrase vào Keychain nên chỉ phải gõ đúng một lần duy nhất.

Đẩy khoá công khai lên cả bốn máy — mỗi lệnh hỏi mật khẩu một lần, và đó là lần cuối:

```bash
for h in vm-devops vm-stage vm-prod vm-data; do ssh-copy-id -i ~/.ssh/ptsc_vm_ed25519.pub $h; done
```

Kiểm chứng, phải vào thẳng không hỏi gì:

```bash
ssh vm-data 'hostname'
```

## E.3 Dùng hằng ngày

| Bí danh | Máy | IP |
|---|---|---|
| `vm-devops` | STI-DEVOPS-01 — GitLab, Runner, Registry | 192.168.23.221 |
| `vm-stage` | STI-STAGE — backend/frontend UAT | 192.168.23.222 |
| `vm-prod` | STI-PROD-01 — backend/frontend production | 192.168.23.223 |
| `vm-data` | STI-DATA-01 — PostgreSQL, AIStor | 192.168.23.224 |

Mọi lệnh trong tài liệu rút gọn được theo mẫu này:

```bash
ssh vm-data 'docker exec sti-aistor mc ls stiroot'
```

```bash
ssh -t vm-stage 'sudo nano /opt/evolution-ptsc/infra/environments/uat/backend.env'
```

Cờ `-t` vẫn cần cho lệnh tương tác (`sudo`, `nano`, `docker exec -it`, `mc alias set`) — đó là chuyện cấp TTY, không liên quan đến xác thực.

**Ba điều cần biết:**

1. **`sudo` trên máy chủ vẫn hỏi mật khẩu.** Đó là mật khẩu tài khoản trên máy đó, khoá ssh không bỏ được. Cấu hình `NOPASSWD` trong sudoers thì bỏ được nhưng là đánh đổi bảo mật thật trên máy production — không khuyến nghị.
2. **Kênh dùng chung treo** khi mạng rớt giữa chừng thì đóng rồi kết nối lại: `ssh -O exit vm-data`.
3. **Truyền dữ liệu nhị phân đừng dùng `-t`.** TTY sẽ chèn ký tự điều khiển làm hỏng nội dung — đây là lý do các lệnh `pg_dump` ở D.2 ghi ra file phía máy chủ rồi mới `scp` về, thay vì đổ thẳng qua đường ống.

Sau khi khoá chạy ổn vài ngày, có thể tính tới việc tắt hẳn đăng nhập bằng mật khẩu trên `sshd` của bốn máy. Để sau, không làm cùng lúc với lần chuyển repo này.
