# ADR-0013: MinIO self-host (S3-compatible) thay Supabase Storage

- **Status:** Accepted
- **Date:** 2026-07-29 · **Đồng bộ code:** 2026-09-02
- **Deciders:** Chủ dự án + tech lead (sau /plan-eng-review + cross-model review)
- **Liên quan:** [ADR-0006 (flow 2 pha, vẫn giữ)](0006-signed-upload-url-storage.md) · [Feature spec: attachment-upload](../features/attachment-upload.md) · [Deployment plan §G](../deployment-plan.md)

## Context

ADR-0006 chọn Signed Upload URL trên **Supabase Storage** khi ràng buộc còn là Render/Supabase free tier. Từ đó bối cảnh đổi hẳn:

- **Import lịch sử >50GB** (~5000 hạng mục hồ sơ giấy scan) — vượt xa hạn mức Supabase free (1GB) và đắt ở gói trả phí; egress mỗi lần đọc lại hồ sơ cũ cũng tính tiền.
- **Chủ quyền dữ liệu:** hồ sơ sáng kiến là tài liệu nội bộ TCT; production đã chốt self-host trên server nội bộ (Docker Compose + Nginx), không dùng free tier.
- **Tốc độ LAN:** người dùng nội bộ upload/download qua mạng công ty nhanh hơn nhiều so với đi ra Internet tới Supabase.
- Bản demo public vẫn phải chạy được — nếu demo đi đường storage khác prod thì phải nuôi **2 code path storage**.

Câu hỏi: đổi ruột storage sang S3-generic, và demo có được dùng đường riêng không.

## Decision

**Bỏ Supabase HOÀN TOÀN**, đổi sang **MinIO self-host (S3-compatible)** cho MỌI môi trường — kể cả demo public. Một code path duy nhất; các env chỉ khác nhau ở endpoint + bucket + credential trong `backend.env`.

Cụ thể:

1. **`backend/app/core/storage.py` đổi ruột sang `minio-py`**, giữ nguyên 5 hàm public cũ (`create_signed_upload_url`, `create_signed_download_url`, `info`, `remove`, `download_range`) + thêm `upload()`, `upload_from_path()` (streaming `fput_object`, cho import lịch sử) và sau đó `list_paths()` (đối soát import) — `__all__` hiện 8 hàm. `StorageError` + mã lỗi giữ nguyên → service layer không đổi.
2. **2 client, 1 bucket:** chữ ký S3 gắn Host, nên `_internal_client()` (`S3_ENDPOINT`, mạng nội bộ) làm ops server-side + presign của `download_range`; `_public_client()` (`S3_PUBLIC_ENDPOINT`) CHỈ ký URL trả browser. Endpoint **không được chứa path** (giới hạn minio-py) — Settings validator chặn ngay lúc boot.
3. **Bỏ khái niệm `token` khỏi hợp đồng pre-sign.** Response còn `{storage_path, signed_url, expires_at, max_size_bytes}`; browser `fetch(signedUrl, {method:'PUT', body:file})` — không SDK. FE gỡ `@supabase/storage-js` và `VITE_SUPABASE_URL`.
4. **TTL chữ ký PUT rút 2h → 30 phút**, và service truyền `expires_in=SIGNED_UPLOAD_TTL_SECONDS` để chữ ký và `expires_at` báo user cùng một nguồn.
5. **Etag pin:** confirm lưu `attachments.storage_etag` / `task_attachments.storage_etag`; mỗi lần ký URL download đối chiếu lại, lệch → `409 ATTACHMENT_MODIFIED`.
   Etag chỉ phủ THÂN tệp, không phủ header: MinIO trả nguyên Content-Type người PUT tự khai. Vì thế (2026-10-22, CSO d9e34a5b) URL download ký kèm `response-content-type` = mime đã xác minh + `response-content-disposition: attachment`, và confirm từ chối Content-Type đã lưu nằm ngoài họ mime của đuôi tệp (trừ kiểu trung tính).
6. **Hạ tầng:** MinIO chạy trên VM data riêng (`192.168.23.224:9000`, đội hạ tầng quản, NGOÀI compose của app); uat và production **dùng chung một MinIO**, cách ly bằng bucket `ptsc-attachments-<env>` + tài khoản IAM riêng có policy chỉ trên bucket của mình (TUYỆT ĐỐI không gán policy dựng sẵn `readwrite`). Chỉ compose `local` tự dựng `minio` + `minio-init` (`mc mb` bucket; root creds làm luôn app creds). Root credentials không nằm trong repo (`minio.env.example` đã gỡ 2026-08-19). **Cửa cho browser = CHÍNH domain app** (sửa 2026-11-07): `S3_PUBLIC_ENDPOINT` = origin app (`https://sti.ptsc.com.vn` · `https://sti-stage.ptsc.com.vn`), Kong route `/<bucket>/` sang MinIO với `preserve_host` + `strip_path: false` (service `sti-storage` ở `infra/kong/kong.yml`, khoá bởi `test_deploy_config.py`). Lý do: host máy data (`sti-data-01.ptsc.com.vn`) và `sti-files.ptsc.com.vn` không có trên DNS công khai → người dùng ngoài mạng nội bộ mở được trang mà không xem/tải/upload được tệp. Cùng origin thì không cần DNS, cert, CORS hay mục CSP riêng, và máy data vẫn chỉ nằm trong LAN ([deployment-plan §G](../deployment-plan.md)).

Flow 2 pha của ADR-0006 (pre-sign → upload trực tiếp → confirm verify magic-bytes) **giữ nguyên**; ADR này chỉ thay nhà cung cấp storage và bỏ token.

## Alternatives considered

### Giữ Supabase cho demo, MinIO cho self-host

- ✅ Demo không phụ thuộc DNS/TLS của host storage công khai.
- ❌ **2 code path storage** phải nuôi song song (2 adapter, 2 bộ test, 2 kiểu lỗi) — chính là thứ tốn kém nhất về lâu dài.
- ❌ Demo lệch prod thì demo hết giá trị làm bản nháp thật.
- → Bác bỏ (quyết định của chủ dự án 2026-07-29).

### Garage / SeaweedFS thay MinIO

- ✅ Nhẹ hơn, license thoáng hơn.
- ❌ Độ phủ S3-compat kém phổ biến hơn, cộng đồng nhỏ, không có tooling tương đương `mc` (provision bucket/user/policy trong `minio-init` chỉ vài dòng).
- ❌ Rủi ro vận hành cao hơn cho đội IT nội bộ nhận bàn giao.

### Bỏ presign, quay lại BE proxy multipart

- ✅ Đơn giản, không cần expose storage ra internet.
- ❌ Đã bị bác ở ADR-0006 (RAM/bandwidth) và càng sai với import >50GB.

## Consequences

### Positive

- Không còn hạn mức dung lượng/egress của bên thứ ba; import >50GB khả thi.
- Dữ liệu nằm trong hạ tầng TCT; LAN nhanh.
- `upload_from_path()` (fput_object, multipart) cho import file lớn mà RAM phẳng.
- Etag pin bịt lỗ tráo-file-sau-verify mà hệ Supabase cũ chặn nhờ token single-use + `upsert:false`.
- FE nhẹ đi 1 dependency và 1 biến env.

### Negative

- **Thêm 1 service phải vận hành** (MinIO trên VM data — volume phải vào lịch backup; local dùng volume `minio_data`).
- **Kong là cửa duy nhất tới tệp từ browser**: tên bucket thành tiền tố path của domain app (`/ptsc-attachments-<env>/…`) — đổi tên bucket là phải đổi route Kong cùng lúc (test khoá). `kong.yml` dùng chung uat + production nên khai cả hai bucket; bucket của env kia vô hại vì không ký được URL hợp lệ cho domain này.
- **Demo public phụ thuộc host storage công khai online**, và cho phép người lạ upload vào bucket demo — **rủi ro đã cân nhắc và chấp nhận 2026-07-29** ([accepted-risks AR-1](../security/accepted-risks.md)) để giữ 1 code path. Hardening còn nợ: quota bucket + lifecycle policy.
- **Endpoint S3 không được chứa path** — ràng buộc của minio-py, dễ vấp khi ai đó dán URL kiểu `https://host/storage/v1/s3`; đã chặn bằng validator lúc boot.
- **Residual risk etag:** chỉ còn **ảnh bìa** (proposal/task cover) không pin etag → có thể bị re-PUT trong 30 phút TTL; đính kèm cuộc họp (`council_meeting_attachments.storage_etag`) và ảnh phản ánh sự cố (`system_issue_attachments`) đã pin. Chấp nhận: ảnh bìa không phải chứng cứ xét duyệt tiền.
- **Vòng đời MinIO community**: nhà cung cấp đang đẩy bản thương mại (AIStor), image được pin là bản trước khi strip console. Accepted risk **có theo dõi** — nếu upstream ngừng phát hành, đường thoát là Garage/SeaweedFS hoặc S3 thật (code đã S3-generic, chỉ đổi endpoint + creds).
  - **2026-11-07 — rủi ro đã xảy ra:** `minio/minio` + `minio/mc` biến mất khỏi Docker Hub và Quay (repo community archived 2026-04-25). Local compose + CI chuyển sang fork cộng đồng `pgsty/minio:RELEASE.2026-08-04T00-00-00Z` / `pgsty/mc:RELEASE.2026-08-04T00-00-00Z` (cùng entrypoint, CLI, `mc ready`). Production KHÔNG đổi theo — vẫn ghim `MINIO_IMAGE` digest ở registry nội bộ ([on-prem §9.5](../operations/on-prem/03-build-phases.md)); chọn baseline production vẫn phải qua review CVE/license/restore.

### Neutral

- Không có bước migrate file: chưa môi trường nào giữ data thật tại thời điểm đổi.
- Test mock đổi tầng: mock `minio` client thay vì `supabase`. Integration test chạm MinIO thật (`backend/tests/integration/test_storage_minio_real.py`, cần `MINIO_TEST_ENDPOINT`) chạy ở CI từ 2026-09-02 — `backend_quality` dựng MinIO làm service (HT-03), nên mock-drift bị bắt mỗi MR.

## Implementation notes

- Compose: chỉ `infra/docker/local/docker-compose.yml` có `minio` + `minio-init` (backend `depends_on: minio-init: service_completed_successfully` để tránh race `NoSuchBucket` ở PUT đầu tiên sau boot sạch); `uat`/`production` chỉ có backend/frontend(/kong) và trỏ `S3_*` sang MinIO trên VM data; `internet-test` từng dùng MinIO local qua edge proxy (stack gỡ 2026-11-27, HT-28).
- CORS: `MINIO_API_CORS_ALLOW_ORIGIN` pin danh sách origin tường minh (không dựa default `*`).
- Nginx: `proxy_set_header Host $host` là BẮT BUỘC — chữ ký S3 ký theo Host.
- CI: `backend_quality` và `e2e_critical` dựng MinIO bằng `services:` (GitLab truyền được `command: ["server", "/data"]`, khác GitHub Actions phải `docker run`); bucket + chờ healthy ở `scripts/ci/minio-ready.py` (đọc đúng bộ `S3_*` của app, chạy bằng `uv run` vì dùng SDK `minio`). e2e pin `MINIO_API_CORS_ALLOW_ORIGIN=http://localhost:5173` cho browser PUT chéo origin.
- Timeout httpx nâng 10s → 60s (zip-probe tải trọn object tới 20MB, demo đi qua Internet công cộng).

## References

- [ADR-0006](0006-signed-upload-url-storage.md) — flow 2 pha gốc, vẫn hiệu lực.
- [MinIO Python SDK](https://min.io/docs/minio/linux/developers/python/API.html)
- [Deployment plan §G](../deployment-plan.md) — runbook cài đặt + expose có kiểm soát.
