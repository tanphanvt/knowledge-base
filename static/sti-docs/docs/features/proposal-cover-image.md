# Ảnh minh hoạ (Ý tưởng · Nhiệm vụ)

Tài liệu Reference cho **một ảnh minh hoạ duy nhất gắn vào mỗi hồ sơ**, hiện ở đầu trang chi tiết.
Dùng lại nguyên pattern Signed Upload URL của đính kèm ([ADR-0006](../adr/0006-signed-upload-url-storage.md))
nhưng lưu vào **một cột** (`proposals.cover_image_path` / `tasks.cover_image_path`) thay vì bảng
`attachments`.

Hai luồng **song sinh**: cùng 7 bước xác minh, cùng hằng số, cùng UI. Khác nhau đúng 3 chỗ — tiền tố
đường dẫn, tên mã lỗi, và điểm bơm URL đọc. Mọi mục dưới đây mô tả cả hai trừ khi ghi rõ.

> **Nguồn chân lý — Ý tưởng:**
> [`backend/app/services/proposal_cover_service.py`](../../backend/app/services/proposal_cover_service.py),
> [`backend/app/api/v1/proposal_cover.py`](../../backend/app/api/v1/proposal_cover.py) (router),
> [`backend/app/schemas/proposal_cover.py`](../../backend/app/schemas/proposal_cover.py) (schema + hằng số),
> [`backend/app/api/v1/proposals/crud.py`](../../backend/app/api/v1/proposals/crud.py) (bơm URL vào `GET /proposals/{id}`),
> [`frontend/src/features/proposals/api/uploadCover.ts`](../../frontend/src/features/proposals/api/uploadCover.ts) + [`coverImageApi.ts`](../../frontend/src/features/proposals/api/coverImageApi.ts),
> [`frontend/src/features/proposals/components/CoverImageUploader.tsx`](../../frontend/src/features/proposals/components/CoverImageUploader.tsx) · [`CoverImageStager.tsx`](../../frontend/src/features/proposals/components/CoverImageStager.tsx).
>
> **Nguồn chân lý — Nhiệm vụ:**
> [`backend/app/services/task_cover_service.py`](../../backend/app/services/task_cover_service.py),
> [`backend/app/api/v1/task_cover.py`](../../backend/app/api/v1/task_cover.py) (router),
> [`backend/app/schemas/task_cover.py`](../../backend/app/schemas/task_cover.py) (schema, tái dùng hằng số của Ý tưởng),
> [`backend/app/presenters/task_presenter.py`](../../backend/app/presenters/task_presenter.py) (bơm URL vào `GET /tasks/{id}`),
> [`frontend/src/features/tasks/api/uploadTaskCover.ts`](../../frontend/src/features/tasks/api/uploadTaskCover.ts) + [`taskCoverApi.ts`](../../frontend/src/features/tasks/api/taskCoverApi.ts),
> [`frontend/src/features/tasks/components/TaskCoverBlock.tsx`](../../frontend/src/features/tasks/components/TaskCoverBlock.tsx).
>
> **Dùng chung:** [`frontend/src/components/ui/ImageUploader.tsx`](../../frontend/src/components/ui/ImageUploader.tsx) — dropzone/validate/banner lỗi cho cả hai.

---

## 1. Khác gì đính kèm

| | Ảnh minh hoạ Ý tưởng | Ảnh minh hoạ Nhiệm vụ | Đính kèm ([attachment-upload.md](attachment-upload.md)) |
|---|---|---|---|
| Lưu ở | Cột `proposals.cover_image_path` (`String(1000)`) | Cột `tasks.cover_image_path` (`String(1000)`) | Bảng `attachments` (nhiều row) |
| Số lượng | **Tối đa 1** — upload mới ghi đè cái cũ | **Tối đa 1** | 5 tệp/hồ sơ (DB trigger đếm) |
| Định dạng | JPG · PNG · WebP | JPG · PNG · WebP | PDF/DOCX/XLSX/JPG/PNG/ZIP |
| Kích thước | **5 MB** | **5 MB** | 20 MB |
| Đường dẫn | `proposals/{pid}/cover/{uuid_hex}.{ext}` | `tasks/{tid}/cover/{uuid_hex}.{ext}` | `proposals/{pid}/…` |
| Ai sửa được | **Chỉ chủ hồ sơ**, khi hồ sơ còn `SUBMITTED` | **Chỉ người tạo NV**, khi NV còn `SUBMITTED` | Chủ hồ sơ + `SUBMITTED` |
| Nhập ở đâu | Wizard tạo (staging) **và** trang sửa | **Chỉ** trang chi tiết sau khi tạo (§6) | Wizard + trang chi tiết |

Cùng nằm trong object storage S3 (MinIO), cùng cơ chế pre-sign → upload thẳng → confirm; backend **không**
proxy multipart.

---

## 2. Luồng 4 bước

```
1. POST …/cover-image/signed-url    → BE kiểm quyền + MIME + size (theo khai báo) → trả signed URL
2. Browser PUT thẳng lên storage    → BE không thấy byte nào
3. POST …/cover-image               → BE xác minh THẬT (§4) → UPDATE cột + audit
4. DELETE …/cover-image             → xoá đường dẫn trong cột + xoá object (best-effort)

Đọc:  GET /proposals/{id} → nếu có cover_image_path thì bơm cover_image_url (signed, TTL 1h)
      GET /tasks/{id}     → build_task_read ký URL tương tự
```

TTL: URL ký upload **30 phút**, URL tải xuống **1h** — URL đọc là signed nên **không cache lâu
được**, mỗi lần mở trang chi tiết là ký lại.

---

## 3. API

Router prefix `/api/v1/proposals/{proposal_id}/cover-image` (Ý tưởng) và
`/api/v1/tasks/{task_id}/cover-image` (Nhiệm vụ) — **cùng 3 endpoint, cùng shape**. Cả 3 endpoint rate-limit
`30/minute`/user, xác thực bằng `get_current_active_user` (**không** qua `require_permission` —
cổng thật là "chủ hồ sơ + SUBMITTED", xem §4.1).

| Method | Path | Body | Trả về |
|---|---|---|---|
| POST | `/signed-url` | `CoverSignedUploadCreate` | `CoverSignedUploadResponse` |
| POST | `` / `/` | `CoverConfirmCreate` | `CoverImageResponse` (201) |
| DELETE | `` / `/` | — | 204 |

`DELETE` **idempotent**: chưa có ảnh → no-op, vẫn 204.

> **Cửa sổ sửa ảnh bìa = `DRAFT` hoặc `SUBMITTED`** (owner). Từ 2026-08-09, `_assert_can_modify`
> kiểm `status in ('DRAFT', 'SUBMITTED')` — nháp phải giữ được ảnh bìa như mọi trường khác. Nháp
> của **người khác** trả **404** chứ không 403 (403 tự nó đã tiết lộ hồ sơ tồn tại). Tin code
> ([`_assert_can_modify`](../../backend/app/services/proposal_cover_service.py)) — cùng luật áp cho
> `task_cover_service`. Chi tiết: [draft-mode.md §7](draft-mode.md).

Mã lỗi:

| Code | HTTP | Khi nào |
|---|---|---|
| `PROPOSAL_NOT_OWNER` / `TASK_NOT_OWNER` | 403 | Không phải người tạo hồ sơ |
| `PROPOSAL_NOT_SUBMITTED` / `TASK_NOT_SUBMITTED` | 403 | Hồ sơ đã rời `SUBMITTED` (Ý tưởng: đã tiếp nhận · NV: đã trình duyệt) |
| `INVALID_MIME_TYPE` | 400 | Ngoài JPG/PNG/WebP, hoặc magic bytes không khớp đuôi tệp |
| `INVALID_FILE_SIZE` | 400 | ≤ 0 hoặc > 5 MB |
| `STORAGE_PATH_INVALID` | 400 | Đường dẫn không khớp regex, hoặc `pid` trong đường dẫn ≠ hồ sơ đang thao tác |

---

## 4. Kiểm định phía server

### 4.1 Cổng chung — `_assert_can_modify`

Cả 3 endpoint đều mở đầu bằng: hồ sơ tồn tại và `deleted_at IS NULL` → `created_by == user.id` →
`status == "SUBMITTED"`. Sau khi hồ sơ được tiếp nhận thì ảnh **đóng băng** cùng phần còn lại của
hồ sơ.

### 4.2 Lúc pre-sign (rẻ, dựa trên khai báo)

`mime_type` phải thuộc whitelist; `0 < file_size ≤ 5 MB`. Đường dẫn do **server sinh**, client
không được chọn: `proposals/{pid}/cover/{uuid4.hex}.{ext}`.

### 4.3 Lúc confirm (đắt, dựa trên tệp thật)

Client có thể nói dối ở bước pre-sign, nên confirm kiểm lại 4 lớp và **xoá object ngay khi trượt
bất kỳ lớp nào**:

1. **Regex đường dẫn** + `pid` trong đường dẫn phải trùng hồ sơ đang thao tác — chặn tấn công
   "ghi đè cover của hồ sơ khác".
2. **Kích thước thật** đọc từ storage (`storage.info`), không tin `file_size` đã khai.
3. **Magic bytes**: tải 512 byte đầu, `filetype.guess()` phải ra MIME nằm trong whitelist — chặn
   đổi đuôi tệp.
4. **Đuôi tệp khớp MIME thật** (`jpeg` được coi là `jpg`).

Qua hết → `UPDATE …cover_image_path` + `AuditLogger.log(PROPOSAL_COVER_UPLOAD` / `TASK_COVER_UPLOAD)`
với `{old_path, new_path}`, cùng một transaction.

### 4.4 Object cũ — đánh đổi đã biết

Sau khi flush, service xoá object cũ **best-effort, trước khi transaction commit**:

```python
if old_path and old_path != data.storage_path:
    await storage_client.remove(old_path)
```

Nếu commit rollback: DB quay về đường dẫn cũ trong khi tệp đã bị xoá → **tham chiếu gãy**.

> **Ghi chú độ chính xác:** comment trong code nói trường hợp này "được daily cleanup job bắt".
> Hiện **chưa có job như vậy** — [`backend/app/jobs/`](../../backend/app/jobs/) có 7 cron, không
> cái nào quét storage. Nghĩa là: tham chiếu gãy (và object mồ côi khi confirm trượt sau lúc upload)
> **tồn tại tới khi có người dọn tay**. Xác suất thấp, nhưng đừng dựa vào một job không tồn tại.

---

## 5. Schema & hằng số

[`schemas/proposal_cover.py`](../../backend/app/schemas/proposal_cover.py) — đây là mục mà docstring
của file schema trỏ tới:

```python
COVER_MIME_WHITELIST: frozenset[str] = frozenset({"image/jpeg", "image/png", "image/webp"})
MAX_COVER_SIZE_BYTES = 5 * 1024 * 1024      # 5 MB — detail render cao 280px, 2–3 MB là dư

class CoverSignedUploadCreate(BaseModel):    # pre-sign request
    filename: str   = Field(..., min_length=1, max_length=200)
    mime_type: Literal["image/jpeg", "image/png", "image/webp"]
    file_size: int  = Field(..., gt=0, le=MAX_COVER_SIZE_BYTES)

class CoverSignedUploadResponse(BaseModel):  # pre-sign response
    storage_path: str; signed_url: str
    expires_at: datetime                     # TTL 30 phút
    max_size_bytes: int = MAX_COVER_SIZE_BYTES

class CoverConfirmCreate(BaseModel):
    storage_path: str = Field(..., min_length=1, max_length=1000)

class CoverImageResponse(BaseModel):         # confirm response + shape đọc
    cover_image_url: str
    expires_at: datetime                     # TTL 1h
```

Hằng số TTL nằm ở `app/core/storage.py`: `SIGNED_UPLOAD_TTL_SECONDS = 30 * 60`,
`SIGNED_DOWNLOAD_TTL_SECONDS = 60 * 60`.

Whitelist MIME **hẹp hơn** đính kèm có chủ đích (chỉ ảnh) và `Literal` ở Pydantic khiến MIME lạ bị
chặn ngay tầng schema, trước khi chạm service.

---

## 6. Frontend

### 6.1 Ý tưởng — hai chế độ theo việc hồ sơ đã có id hay chưa

[`StepContent.tsx`](../../frontend/src/features/proposals/components/create-steps/StepContent.tsx)
chọn component theo `proposalId`:

| Tình huống | Component | Hành vi |
|---|---|---|
| Đã có `proposalId` (sửa hồ sơ, hoặc bước sau khi đã tạo) | [`CoverImageUploader`](../../frontend/src/features/proposals/components/CoverImageUploader.tsx) | Upload ngay theo luồng §2 |
| Chưa có id (đang ở wizard tạo) | [`CoverImageStager`](../../frontend/src/features/proposals/components/CoverImageStager.tsx) | **Chỉ chọn tệp + xem trước local** (`URL.createObjectURL`), KHÔNG upload |

Lý do: đường dẫn storage nhúng `proposal_id`, mà lúc điền wizard thì hồ sơ chưa tồn tại. Stager giữ
`File` trong state; `useCreateProposalForm.flushUploads(id)` gọi `uploadCoverOnce(id, file)` **ngay
sau khi có id**, cùng lượt với đính kèm đang chờ.

Stager tự kiểm MIME + 5 MB ở client để báo lỗi sớm (server vẫn kiểm lại — client chỉ là UX).

[`uploadCoverOnce`](../../frontend/src/features/proposals/api/uploadCover.ts) xử lý một tình huống
thực tế: signed URL hết hạn giữa chừng (`SignedUrlExpiredError`) → **tự pre-sign lại một lần** rồi
upload tiếp, không bắt người dùng chọn lại tệp.

Hook [`useCoverImage.ts`](../../frontend/src/features/proposals/hooks/useCoverImage.ts) đặt
`meta: { skipGlobalError: true }` cho cả upload lẫn delete — `ImageUploader` đã có banner lỗi
inline, để mặc định sẽ hiện lỗi hai lần.

### 6.2 Nhiệm vụ — chỉ upload ở trang chi tiết, KHÔNG có staging

[`TaskCoverBlock`](../../frontend/src/features/tasks/components/TaskCoverBlock.tsx) đứng đầu tab
Tổng quan, rẽ 2 nhánh theo `canEditCover` (= `canModifyDocs` = tác giả + `SUBMITTED`):

| Nhánh | Render |
|---|---|
| Sửa được | `ImageUploader` + hook `useUploadTaskCover`/`useDeleteTaskCover` |
| Chỉ đọc | `ZoomableImage` nếu có ảnh, ngược lại không render gì (không giữ chỗ) |

Nhánh chỉ-đọc **không gọi hook** TanStack Query (uploader tách thành component con) — nhờ vậy trang
render được cả khi không có `QueryClientProvider` trong test.

**Không** có Stager cho Nhiệm vụ: form Tạo NV là trang đơn, không phải wizard nhiều bước, nên không
có điểm dừng tự nhiên để giữ tệp chờ. Người dùng tạo NV xong rồi vào chi tiết upload — giống hệt
cách đính kèm Nhiệm vụ đang làm.

### 6.3 UI dùng chung

[`ImageUploader`](../../frontend/src/components/ui/ImageUploader.tsx) giữ toàn bộ dropzone, validate
MIME/size phía client, banner lỗi inline và dialog xác nhận xoá. Nó **không biết** mình đang gắn vào
thực thể nào: caller truyền sẵn `onUpload`/`onDelete`/`uploading`/`deleting`.
`CoverImageUploader` (Ý tưởng) chỉ còn là lớp nối hook.

[`ZoomableImage`](../../frontend/src/components/ui/ZoomableImage.tsx) là ảnh chỉ-đọc ở tab Tổng quan
của CẢ HAI luồng: khung 280px `object-cover` cắt mất mép, bấm vào mở lightbox (`ModalShell`, portal ra
`document.body`) xem trọn ảnh đúng tỉ lệ.

Class `.cover-placeholder` (nền sọc chéo cho khung "chưa có ảnh") khai ở
[`globals.css`](../../frontend/src/styles/globals.css) — trước đây là `<style>` inline trong
`proposals/detailTabs.tsx`, đã gỡ khi Nhiệm vụ cần dùng lại.

---

## 7. Kiểm thử

**Backend**: `test_proposal_cover_service.py` (cổng owner/SUBMITTED, regex đường dẫn chéo hồ sơ,
magic bytes, size thật, xoá object khi trượt, ghi đè object cũ, delete idempotent) ·
`test_proposal_cover_api.py` (envelope + mã lỗi + rate limit) ·
`test_task_cover_service.py` + `test_task_cover_api.py` (bộ tương ứng cho Nhiệm vụ).

**Frontend**: `coverImageApi.test.ts` · `useCoverImage.test.tsx` · `CoverImageUploader.test.tsx` ·
`CoverImageStager.test.tsx` (xem trước local, giới hạn MIME/size, revoke object URL) ·
`detailTabs.cover.test.tsx` (khung placeholder / `<img>` / bấm mở ảnh đầy đủ / không lộ uploader khi
thiếu quyền) · `ZoomableImage.test.tsx`.

---

## 8. Vì sao thiết kế như vậy (design rationale)

- **Một cột thay vì một bảng.** Ảnh minh hoạ là quan hệ 1-1 với hồ sơ. Dựng bảng riêng sẽ kéo theo
  soft-delete, phân trang, trigger đếm — toàn thứ vô nghĩa với đúng một hàng.
- **Đường dẫn do server sinh, và kiểm lại regex khi confirm.** Nếu client tự khai `storage_path`,
  nó khai được đường dẫn của hồ sơ khác và ghi đè ảnh của người ta. Regex + so `pid` là chốt chặn.
- **Kiểm magic bytes sau khi upload, không tin `mime_type` khai trước.** Pre-sign chỉ thấy lời khai;
  chỉ sau khi tệp nằm trên storage mới soi được byte thật. Giá phải trả: một round-trip tải 512 byte.
- **Whitelist ảnh hẹp hơn đính kèm.** Ảnh này render trực tiếp trong `<img>` ở trang chi tiết —
  bề mặt hoàn toàn khác với tệp mà người dùng chủ động bấm tải về.
- **URL đọc là signed TTL 1h, không public.** Nội dung hồ sơ đã sau RBAC; ảnh cũng không được rò ra
  bằng một URL đoán được. Đánh đổi: mỗi lần mở chi tiết phải ký lại, không CDN-cache được.
- **Staging ở wizard tạo, cho tới lần lưu nháp đầu tiên.** Trước khi có id thì không có chỗ để
  upload — ảnh giữ trong bộ nhớ trình duyệt. Sau khi người dùng bấm **"Lưu nháp"**, hồ sơ nháp có
  id thật và `flushUploads()` đẩy ảnh lên; từ đó mọi thay đổi ảnh đi thẳng vào hồ sơ nháp.
  *(Cập nhật 2026-08-09 — trước đó luồng Ý tưởng không có `DRAFT` nên staging chạy tới tận lúc nộp.
  Lý do gốc vẫn đúng: đẻ hồ sơ tự động chỉ để có id sẽ bơm rác vào bảng; ở đây id chỉ sinh khi người
  dùng chủ động lưu.)*
- **Xoá object best-effort, không hai-pha.** Two-phase commit giữa Postgres và object storage là cái
  giá quá đắt cho một ảnh minh hoạ. Chấp nhận tham chiếu gãy hiếm gặp — nhưng xem cảnh báo §4.4:
  hiện chưa có job dọn, nên đừng để "hiếm" biến thành "không bao giờ được dọn".

- **Nhiệm vụ nhân bản service thay vì generic hoá.** `task_cover_service` sao gần như từng dòng của
  `proposal_cover_service`. Gộp lại thành một service generic sẽ phải tham số hoá model, cột, regex,
  audit action và exception class — nhiều hơn số dòng tiết kiệm được, và bẫy hai luồng phải đổi cùng
  nhau mãi mãi. Phần đáng chia sẻ thật (UI) thì đã chia: một `ImageUploader` duy nhất.

**Ngoài phạm vi:** không resize/nén phía server (5 MB gốc lưu nguyên); không sinh thumbnail; không
chọn ảnh ngay trong form Tạo Nhiệm vụ (§6.2); không đổi được ảnh sau khi hồ sơ rời `SUBMITTED`.

---

## Liên quan

- [attachment-upload.md](attachment-upload.md) — pattern gốc, giới hạn, quota, phân quyền đọc.
- [../adr/0006-signed-upload-url-storage.md](../adr/0006-signed-upload-url-storage.md) — vì sao BE không proxy multipart.
- [../system-architecture.md §10](../system-architecture.md) — attachments trong bức tranh kiến trúc.
- [../workflow-spec.md](../workflow-spec.md) — vì sao `DRAFT`/`SUBMITTED` là cửa sổ sửa được.
- [draft-mode.md](draft-mode.md) — nháp giữ đính kèm/ảnh bìa, và vì sao 4 cửa tệp trả 404 chứ không 403.
