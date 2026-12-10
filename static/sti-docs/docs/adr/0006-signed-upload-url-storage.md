# ADR-0006: Signed Upload URL pattern cho file storage

- **Status:** Accepted — nhà cung cấp storage đổi sang MinIO theo [ADR-0013](0013-minio-self-host-storage.md); flow 2 pha giữ nguyên
- **Date:** 2026-05-17 · **Đồng bộ code:** 2026-09-02
- **Deciders:** Tech lead (sau /office-hours + /plan-eng-review)
- **Liên quan:** [Feature spec: attachment-upload](../features/attachment-upload.md) · [Sequence diagram](../diagrams/sequence-attachment-upload.md) · [ADR-0013 MinIO](0013-minio-self-host-storage.md)

## Context

Tệp đính kèm (minh chứng Ý tưởng, hồ sơ Nhiệm vụ, ảnh bìa, đính kèm cuộc họp, ảnh phản ánh sự cố) đi qua 3 bên: browser, BE, object storage (nay là MinIO S3-compatible; lúc quyết định là Supabase Storage). Hai pattern phổ biến:

**Pattern M1 — BE proxy multipart:** browser gửi multipart tới BE → BE đẩy sang storage → BE ghi row Attachment.

**Pattern M2 — Signed Upload URL:** browser xin URL đã ký từ BE → PUT thẳng lên storage → gọi BE xác nhận để ghi row.

Ràng buộc còn hiệu lực:

- **Một worker uvicorn** ([ADR-0004](0004-modular-monolith.md)): mọi byte đi qua BE đều chiếm event loop và RAM của tiến trình duy nhất.
- **Import lịch sử >50 GB** và ~500 người dùng ([ADR-0013](0013-minio-self-host-storage.md)) — băng thông file không được đi qua BE.
- **Auth backend-managed** ([ADR-0001](0001-backend-managed-jwt.md)): browser không cầm credential storage nào.
- **File size:** 20 MB/file × 5 tệp minh chứng/ý tưởng (đã giảm từ 50 MB × 10 sau plan-eng-review).
- Ràng buộc lúc quyết định (Render 512 MB RAM, Supabase free 1 GB) đã hết hiệu lực nhưng dẫn tới cùng kết luận.

## Decision

Dùng **Pattern M2 — Signed Upload URL**, hai pha:

```text
1. Browser → POST /proposals/{id}/attachments/signed-url → BE
2. BE     → create_signed_upload_url() (minio-py presign PUT, TTL 30′)
3. BE     → { storage_path, signed_url, expires_at, max_size_bytes } → Browser
4. Browser → fetch(signed_url, { method: 'PUT', body: file }) → MinIO (không SDK, không token)
5. Browser → POST /proposals/{id}/attachments (confirm) → BE
6. BE     → info() + range-download 512 byte đầu (magic bytes, zip-probe)
7. BE     → INSERT Attachment (pin storage_etag) + audit log (1 transaction)
8. BE     → 201 AttachmentRead → Browser
```

Credential storage chỉ có ở BE (`S3_ACCESS_KEY` / `S3_SECRET_KEY`). BE bọc `minio-py` (sync) qua `loop.run_in_executor` để không chặn event loop ([ADR-0007](0007-async-cpu-bound-threadpool.md)).

## Alternatives considered

### M1 — BE proxy multipart

- ✅ Đơn giản, mọi authorization + validation tập trung ở BE.
- ❌ File đi qua RAM và băng thông của một worker duy nhất: 20 MB × vài upload đồng thời là loop nghẽn; import >50 GB càng không.
- ❌ Timeout request BE với file lớn + mạng chậm.

### M2 — Signed Upload URL (chosen)

- ✅ Bước upload thật bỏ qua BE hoàn toàn; BE chỉ xử lý metadata.
- ✅ Chuẩn chung của S3 / MinIO / R2 — đổi nhà cung cấp (đã xảy ra ở ADR-0013) không đổi pattern.
- ✅ Chữ ký hết hạn (30′) tự vô hiệu khi người dùng bỏ dở.
- ❌ 3 round trip (signed-url → upload → confirm) thay vì 1.
- ❌ Phải re-verify ở confirm (trạng thái / quyền có thể đổi giữa pre-sign và confirm).
- ❌ Object mồ côi khi confirm không được gọi.
- ❌ SDK sync → bắt buộc bọc executor.

### M3 — Browser dùng SDK storage trực tiếp (lúc đó: supabase-js + RLS)

- ✅ Đơn giản nhất.
- ❌ Browser phải cầm credential / JWT của storage — trái ADR-0001.
- ❌ Lock-in nhà cung cấp ngay trong code browser; RBAC của app không ánh xạ được sang policy storage.

## Consequences

### Positive

- BE không giữ file trong RAM; tải upload/download không tăng theo số user.
- Đường scale rõ: tăng storage, không đổi kiến trúc.

### Negative

- 3 round trip/upload; confirm mất ~100-500 ms (stat + range-download).
- **Object mồ côi:** URL ký được dùng mà không confirm → object không có row. Chưa có job dọn (`backend/app/jobs/` chưa có cleanup storage).
- **Defense-in-depth:** cửa sổ sửa đính kèm kiểm lại ở CẢ presign lẫn confirm theo `kind` (`_assert_can_modify_attachments`), không chỉ theo trạng thái nháp.
- Quên bọc executor = chặn event loop, khó debug.

### Neutral

- Browser không thêm dependency (PUT bằng `fetch`).
- Test: BE mock 2 client minio (`backend/tests/test_storage_s3.py`), FE mock `fetch` (`frontend/src/lib/upload/signedUpload.test.ts`); integration test chạm MinIO thật (`backend/tests/integration/test_storage_minio_real.py`) chỉ chạy khi có `MINIO_TEST_ENDPOINT` — CI `backend_quality` dựng MinIO làm service + set biến này từ 2026-09-02 (HT-03), local thì `make up` + export tay.

## Implementation notes

- BE storage wrapper: [`backend/app/core/storage.py`](../../backend/app/core/storage.py) — hàm sync của minio-py chạy qua `_run()` → `loop.run_in_executor(None, …)`; `httpx.Timeout(60.0, connect=5.0)`.
- BE service: [`backend/app/services/attachment_service.py`](../../backend/app/services/attachment_service.py) (+ `_attachment_pipeline.py` verify) với 2 pha validation; Nhiệm vụ dùng `task_attachment_service.py` cùng pipeline.
- Idempotency: UNIQUE `uq_attachments_storage_path` + kiểm row có sẵn trước INSERT.
- Quota 5 tệp minh chứng: trigger `enforce_attachment_count` (chỉ đếm `PROPOSAL_EVIDENCE`, miễn `imports/%`, tự `pg_advisory_xact_lock`) + service khoá cùng key cho `_QUOTA_KINDS`.
- Chữ ký hết hạn: lõi dùng chung [`frontend/src/lib/upload/signedUpload.ts`](../../frontend/src/lib/upload/signedUpload.ts) tự xin chữ ký mới khi PUT trả 403, tối đa 1 lần (`useUploadAttachment` chỉ gọi lõi này).
- Tráo file sau verify: pin `storage_etag` khi confirm, đối chiếu mỗi lần ký URL download → `409 ATTACHMENT_MODIFIED` (ADR-0013).

Chi tiết: [feature spec](../features/attachment-upload.md).

## References

- [ADR-0013](0013-minio-self-host-storage.md) — đổi nhà cung cấp sang MinIO, bỏ token khỏi hợp đồng pre-sign.
- [MinIO Python SDK](https://min.io/docs/minio/linux/developers/python/API.html)
- Cross-model spec review (3 round) + plan-eng-review (15 decisions) thực hiện 2026-05-17 trước khi land ADR này.
