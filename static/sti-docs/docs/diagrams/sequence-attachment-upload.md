# Sequence — Attachment Upload (Signed URL Pattern)

> Liên quan: [Feature spec](../features/attachment-upload.md), [ADR-0006](../adr/0006-signed-upload-url-storage.md)
> Implementation: [`backend/app/services/attachment_service.py`](../../backend/app/services/attachment_service.py), [`backend/app/api/v1/attachments.py`](../../backend/app/api/v1/attachments.py), [`frontend/src/features/proposals/hooks/useAttachments.ts`](../../frontend/src/features/proposals/hooks/useAttachments.ts).

## Tại sao Signed URL thay vì BE proxy?

Xem [ADR-0006](../adr/0006-signed-upload-url-storage.md) (pattern) + [ADR-0013](../adr/0013-minio-self-host-storage.md) (storage provider hiện tại: MinIO self-host). Tóm tắt: proxy multipart qua BE load full file vào RAM và tốn bandwidth. Browser `PUT` trần thẳng lên object storage qua presigned URL → BE chỉ xử lý metadata.

## Tại sao 2-phase validation (pre-sign + confirm)?

Defense-in-depth. Pre-sign authorize trước upload; confirm re-verify sau khi file thực sự upload (status có thể đổi giữa pre-sign và confirm). Magic bytes + zipfile probe chỉ làm được ở confirm vì file chưa tồn tại lúc pre-sign.

## Flow chính — Happy path

```mermaid
sequenceDiagram
    autonumber
    actor User as User (nhan_vien)
    participant Browser as Browser<br/>(React + fetch PUT)
    participant API as BE Router<br/>POST /signed-url<br/>POST /attachments
    participant Service as attachment_service
    participant Storage as Object storage MinIO<br/>(bucket: ptsc-attachments)
    participant DB as PostgreSQL

    User->>Browser: Pick file (PDF 5MB)
    Browser->>API: POST /proposals/{id}/attachments/signed-url<br/>{ filename, mime_type, file_size }

    API->>Service: create_signed_upload(...)
    Service->>Service: _assert_can_modify_attachments<br/>(owner + DRAFT/SUBMITTED)
    Service->>Service: validate mime ∈ whitelist
    Service->>Service: validate size ≤ 20MB
    Service->>DB: count attachments WHERE proposal_id<br/>AND deleted_at IS NULL
    DB-->>Service: 2 (< 5)
    Service->>Service: generate storage_path<br/>"proposals/{id}/{uuid_hex}-{name}"
    Service->>Storage: create_signed_upload_url(storage_path,<br/>expires_in=1800)<br/>(via asyncio.run_in_executor)
    Storage-->>Service: { signed_url, path }
    Service-->>API: SignedUploadResponse
    API-->>Browser: 200 { storage_path, signed_url, expires_at, max_size_bytes }

    Note over Browser,Storage: Browser PUT trần thẳng lên storage<br/>(bypass BE bandwidth + RAM)

    Browser->>Storage: PUT signed_url<br/>Content-Type: {mime}, body: file
    Storage-->>Browser: 200 OK

    Browser->>API: POST /proposals/{id}/attachments<br/>{ storage_path, filename, file_size, mime_type }

    API->>Service: confirm_upload(...)
    Service->>Service: _assert_can_modify_attachments<br/>(re-verify owner + DRAFT/SUBMITTED)
    Service->>Service: regex match storage_path<br/>r"^proposals/{id}/[0-9a-f]{32}-.+$"

    Service->>Storage: info(storage_path)<br/>(stat_object qua internal client)
    Storage-->>Service: { size, contentType, ... }
    Service->>Service: verify actual_size == claimed AND ≤ 20MB

    Service->>Storage: GET signed_url, Range: bytes=0-511
    Storage-->>Service: 512 bytes
    Service->>Service: filetype.guess() → mime
    alt mime == application/zip
        Service->>Service: zipfile probe:<br/>word/document.xml → DOCX<br/>xl/workbook.xml → XLSX<br/>else → ZIP
        Service->>Service: verify match claimed ext
    end
    Service->>Service: contentType đã lưu ∈ họ mime của đuôi<br/>hoặc trung tính (octet-stream / rỗng)<br/>— lệch → remove + 400 INVALID_MIME_TYPE

    Service->>DB: SELECT * FROM attachments<br/>WHERE storage_path = ?<br/>(idempotency check)
    alt existing row found
        DB-->>Service: existing Attachment
        Service-->>API: existing AttachmentRead
        API-->>Browser: 200 (idempotent retry)
    else no existing row
        Service->>DB: BEGIN TRANSACTION<br/>INSERT INTO attachments (...)
        Note over DB: BEFORE INSERT trigger:<br/>count < 5 → OK
        DB-->>Service: Attachment row
        Service->>DB: INSERT audit_log<br/>action="attachment_upload"
        Service->>DB: COMMIT
        Service-->>API: AttachmentRead
        API-->>Browser: 201 Created
    end

    Browser->>Browser: TanStack invalidate<br/>['proposals', id, 'attachments']<br/>+ ['proposals', id]
    Browser-->>User: UI shows uploaded file
```

## Failure modes

### MIME spoofing (e.g., evil.php renamed to .pdf)

```mermaid
sequenceDiagram
    autonumber
    participant Browser
    participant Service
    participant Storage

    Browser->>Service: POST /signed-url<br/>{ filename: "evil.pdf", mime: "application/pdf" }
    Note right of Service: Pre-sign trust client-claimed MIME<br/>(verify thật ở confirm)
    Service-->>Browser: 200 { signed_url, ... }

    Browser->>Storage: PUT file (actual PHP content)
    Storage-->>Browser: 200

    Browser->>Service: POST /attachments (confirm)
    Service->>Storage: range-download 0-511
    Storage-->>Service: 512 bytes
    Service->>Service: filetype.guess() → text/x-php
    Service->>Service: NOT in whitelist!
    Service->>Storage: remove([storage_path])<br/>(defensive cleanup)
    Service-->>Browser: 400 INVALID_MIME_TYPE
```

### Chữ ký hết hạn (user delay 30ph+ giữa pick file và upload)

```mermaid
sequenceDiagram
    autonumber
    participant Browser
    participant Service
    participant Storage

    Browser->>Service: POST /signed-url (10:00 AM)
    Service-->>Browser: signed_url (expires 10:30 AM)

    Note over Browser: User leave laptop, return 10:45 AM

    Browser->>Storage: PUT signed_url, body: file
    Storage-->>Browser: 403 AccessDenied (Request has expired)

    Note over Browser: signedUpload map 403 → SignedUrlExpiredError<br/>uploadViaSignedUrl auto re-call pre-sign (max 1 retry)

    Browser->>Service: POST /signed-url (10:45 AM)
    Service-->>Browser: signed_url mới (expires 11:15 AM)

    Browser->>Storage: PUT signed_url mới, body: file
    Storage-->>Browser: 200 OK

    Browser->>Service: POST /attachments (confirm)
    Service-->>Browser: 201 AttachmentRead

    Note right of Browser: Transparent to user
```

### Idempotent confirm retry (network blip mid-confirm)

```mermaid
sequenceDiagram
    autonumber
    participant Browser
    participant Service
    participant DB

    Browser->>Service: POST /attachments (confirm)<br/>{ storage_path: "proposals/1/abc...-doc.pdf" }
    Service->>DB: validate + INSERT attachment<br/>row id=42
    DB-->>Service: row 42
    Service-->>Browser: 201 (... network drop ...)

    Note over Browser: Browser doesn't receive response<br/>retries confirm

    Browser->>Service: POST /attachments (RETRY)<br/>same storage_path
    Service->>DB: SELECT WHERE storage_path = ?<br/>(idempotency check from D1)
    DB-->>Service: existing row id=42
    Service-->>Browser: 200 OK (idempotent — return existing)

    Note right of Browser: No duplicate row created
```

### Concurrent uploads race (count limit 5)

```mermaid
sequenceDiagram
    autonumber
    participant Browser
    participant API_1 as BE worker 1<br/>POST /attachments
    participant API_2 as BE worker 2<br/>POST /attachments
    participant API_3 as BE worker 3<br/>POST /attachments
    participant DB

    Note over Browser: User has 4 attachments<br/>picks 3 files at once

    par 3 confirm endpoints song song
        Browser->>API_1: POST /attachments (file A)
        and
        Browser->>API_2: POST /attachments (file B)
        and
        Browser->>API_3: POST /attachments (file C)
    end

    par BE workers race INSERT
        API_1->>DB: INSERT attachment A
        Note right of DB: Trigger count=4 → 4<5 → OK<br/>commit
        DB-->>API_1: row 50 (count after: 5)
        and
        API_2->>DB: INSERT attachment B
        Note right of DB: Trigger count=5 → 5≥5 → RAISE
        DB-->>API_2: ERROR TOO_MANY_ATTACHMENTS
        and
        API_3->>DB: INSERT attachment C
        Note right of DB: Trigger count=5 → 5≥5 → RAISE
        DB-->>API_3: ERROR TOO_MANY_ATTACHMENTS
    end

    par Response
        API_1-->>Browser: 201 (file A OK)
        and
        API_2-->>Browser: 400 TOO_MANY_ATTACHMENTS
        Note over API_2: Service catch error → DELETE file B from Storage
        and
        API_3-->>Browser: 400 TOO_MANY_ATTACHMENTS
        Note over API_3: Service catch error → DELETE file C from Storage
    end

    Note right of Browser: UI shows file A success,<br/>files B + C retry buttons
```

## Notes

- Tất cả call `minio-py` wrap qua `asyncio.run_in_executor` trên executor riêng của storage (KT-46) trong [`backend/app/core/storage.py`](../../backend/app/core/storage.py) để tránh block FastAPI event loop (SDK là sync).
- Browser PUT call là `fetch(signedUrl, { method: 'PUT', body: file })` trần — không SDK, không token (ADR-0013). 403 = chữ ký hết hạn → hook re-presign 1 lần.
- `storage_path` regex enforcement ở confirm prevent cross-proposal attack: user A KHÔNG thể pass `storage_path` của proposal user B.
- Audit log + Attachment INSERT trong cùng SQLAlchemy transaction → atomic.
- Soft delete attachment chỉ set `deleted_at`; file thực giữ trong Storage tới khi cron cleanup chạy (Phase 8 in scope).
