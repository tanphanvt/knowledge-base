# Đính kèm tệp (Attachment Upload)

Tài liệu Reference cho cơ chế đính kèm tệp vào Ý tưởng (Proposal). Mô hình: **Signed Upload URL** —
trình duyệt upload **trực tiếp** lên object storage S3 (MinIO — [ADR-0013](../adr/0013-minio-self-host-storage.md)),
backend chỉ pre-sign và xác nhận. Backend
KHÔNG proxy nội dung tệp.

> **Nguồn chân lý:** [`backend/app/services/attachment_service.py`](../../backend/app/services/attachment_service.py),
> [`backend/app/api/v1/attachments.py`](../../backend/app/api/v1/attachments.py),
> [ADR-0006](../adr/0006-signed-upload-url-storage.md), sơ đồ tuần tự
> [sequence-attachment-upload.md](../diagrams/sequence-attachment-upload.md).

---

## 1. Vì sao Signed Upload URL

Proxy multipart qua backend tốn RAM/CPU và chặn event loop async với tệp lớn. Thay vào đó:

1. Browser xin backend một **URL ký sẵn** (ngắn hạn) cho đúng object key.
2. Browser `PUT` trần tệp lên object storage bằng URL đó (không SDK, không token).
3. Browser gọi backend **confirm**; backend tải head bytes về **kiểm magic bytes** rồi ghi metadata.

Lý do đầy đủ + phương án loại bỏ: [ADR-0006](../adr/0006-signed-upload-url-storage.md).

---

## 2. Luồng 3 bước

```
Browser                         Backend                        Object storage (MinIO)
   │   POST .../signed-url          │                                  │
   ├───────────────────────────────►  validate (owner+DRAFT/SUBMITTED, │
   │                                │   MIME, size, quota) ┐            │
   │   { signed_url, key }          │                      │ pre-sign   │
   ◄───────────────────────────────┤◄─────────────────────┘            │
   │                                │                                   │
   │   PUT <signed_url> (file bytes)                                    │
   ├───────────────────────────────────────────────────────────────────►
   │                                │                                   │
   │   POST .../attachments {key}   │                                   │
   ├───────────────────────────────►  fetch head bytes ────────────────►
   │                                │  verify magic bytes               │
   │   { attachment }               │  + zipfile probe (DOCX/XLSX/ZIP)  │
   ◄───────────────────────────────┤  ghi metadata (DB)                │
```

Chi tiết từng nhánh lỗi: [sequence-attachment-upload.md](../diagrams/sequence-attachment-upload.md).

---

## 3. Giới hạn & kiểm tra

| Mục | Giá trị | Cưỡng chế ở đâu |
|---|---|---|
| Kích thước tối đa | **20 MB / tệp** | App, trong `attachment_service.py` |
| Số tệp tối đa | **5 tệp / kind** — `PROPOSAL_EVIDENCE` và `IMPLEMENTATION_PLAN_DOC` đếm riêng nhau | **DB trigger** `enforce_attachment_count` (chỉ `PROPOSAL_EVIDENCE`) + `confirm_upload` (mọi kind trong `_QUOTA_KINDS`, cùng transaction với INSERT và sau `pg_advisory_xact_lock` nên không có kẽ hở đua) |
| Ngoại lệ quota | `storage_path LIKE 'imports/%'` **miễn quota** | Cùng trigger (mirror ở `enforce_task_attachment_count`) — hồ sơ lịch sử nhiều năm có thể >5 tệp, xem [excel-history-import.md](excel-history-import.md) |
| MIME cho phép | PDF, DOCX, XLSX, JPG, PNG, ZIP | App (whitelist) + kiểm magic bytes |
| Tệp nén | DOCX/XLSX/ZIP còn bị **zipfile probe** | App (chống file giả đuôi) |

Kiểm magic bytes + zipfile probe diễn ra ở bước **confirm**, sau khi tệp đã nằm trên Storage — nếu
fail thì metadata không được ghi.

**Hằng số (MA-42):** `MAX_FILE_SIZE_MB` + `MAX_FILES_PER_PROPOSAL` ở `schemas/attachment.py`.
Trần Nhiệm vụ (`MAX_FILES_PER_TASK`) và trần ảnh Phản ánh (`MAX_FILES_PER_ISSUE`) là hai luật
khác, chỉ đang trùng giá trị — đừng gộp. FE chép từng hằng sang `lib/upload/attachmentRules.ts`;
`tests/test_attachment_rules_parity.py` khoá FE ↔ BE ↔ trigger DB, nên đổi trần phải kèm
migration `002+` tạo lại function trigger. Câu báo lỗi và nhãn ô tải tệp lấy số từ hằng. Hàng đợi
tải (3 tệp song song) dùng chung cho cả 4 cửa đính kèm ở `frontend/src/hooks/useUploadQueue.ts`.

---

## 4. Phân quyền

| Hành động | Ai được phép |
|---|---|
| Pre-sign + confirm (upload) | **Chủ sở hữu Ý tưởng**, và chỉ khi proposal ở **`DRAFT`/`SUBMITTED`** |
| Upload/xoá `IMPLEMENTATION_PLAN_DOC` | Chủ sở hữu + status ∈ `implementation_plan_service.EDITABLE_STATUSES` (admin là sàn — giữ lối thoát sửa tệp nạp từ Excel) |
| Xoá đính kèm | Chủ sở hữu + `DRAFT`/`SUBMITTED` (xoá mềm) |
| Liệt kê / tải xuống | Theo **RBAC read-scope** của proposal (read_own/department/all) |

Đính kèm **khoá chặt theo `proposal_id`**: path, trigger, route và authz đều gắn proposal_id — đây là
ràng buộc có chủ ý, thực thể khác (vd Nhiệm vụ) có bảng đính kèm riêng (`task_attachments`).

**4 kind import-only** (`FEASIBILITY_DOC`, `IMPLEMENTATION_REPORT_DOC`, `COUNCIL_MINUTES_CS`,
`COUNCIL_MINUTES_TCT`): chỉ sinh ra từ CLI import lịch sử — CHECK DB nhận, nhưng schema
pre-sign/confirm không nhận (Literal không có) nên **không upload qua API được**; xoá cũng rơi nhánh
mặc định *chủ + `SUBMITTED`* mà hồ sơ import luôn terminal → thực tế bất biến. Bất biến này được ghim
2 chiều ở `tests/test_attachment_import_kinds.py`: `_IMPORT_ONLY_KINDS` phải ĐÚNG BẰNG
`PROPOSAL_STAGE_KINDS − Literal kind`, nên thêm kind vào Literal là **phải** gỡ khỏi bộ import-only.

`IMPLEMENTATION_PLAN_DOC` rời bộ ấy **2026-08-25**: mục «06 · Tài liệu đính kèm» của màn Kế hoạch
triển khai nay upload thật (trước đó là một `<button>` trần, nhãn còn ghi sai "MPP, DWG · 50MB").
Nó đi cửa authz RIÊNG — cửa sổ *sửa kế hoạch* chứ không phải cửa `SUBMITTED` của tệp minh chứng — và
hạn mức 5 tệp đếm riêng, nên hồ sơ đủ 5 minh chứng vẫn đính kèm được tài liệu kế hoạch.

Luồng **Nhiệm vụ KHCN** có mục 06 tương đương, mượn kind `OTHER` của `task_attachments` (kind này đã
có trong CHECK constraint lẫn pattern schema nhưng chưa nhánh authz nào cho ghi → nối vào không cần
migration). Cửa: status ∈ `{IMPLEMENTATION_PLANNING, IMPLEMENTING}`, người ghi = Trưởng/Thư ký Bộ
phận chủ trì ∪ người Thực hiện được phân công lập kế hoạch (admin là sàn).

---

## 5. API endpoints

Prefix: `/api/v1/proposals/{proposal_id}/attachments`. Mutation rate-limit `30/minute`/user.

| Method | Path | Mục đích |
|---|---|---|
| POST | `/signed-url` | Xin URL ký sẵn để upload (validate trước khi cấp) |
| POST | `` (rỗng) | Confirm sau upload — verify magic bytes + ghi metadata |
| GET | `` (rỗng) | Liệt kê đính kèm (read-scope) |
| GET | `/{attachment_id}/download[?inline=true]` | Lấy URL ký sẵn: mặc định tải về; `inline=true` = mở xem (xem dưới) |
| DELETE | `/{attachment_id}` | Xoá mềm (chủ + SUBMITTED; kind `IMPLEMENTATION_PLAN_DOC` theo cửa sổ sửa kế hoạch) |

**Bấm tên tệp = mở xem** (cả Nhiệm vụ `/tasks/{id}/attachments/…` lẫn kỳ họp
`/meetings/{id}/attachments/…`): FE xin `?inline=true` rồi mở tab mới. BE chỉ ký
`Content-Disposition: inline` khi mime ĐÃ XÁC MINH thuộc `INLINE_VIEWABLE_TYPES`
(`core/storage.py`: PDF, JPG, PNG); Word/Excel/ZIP vẫn `attachment` (FE cũng tải về luôn,
không mở tab). Kho đi chung domain app qua Kong nên tuyệt đối không thêm HTML/SVG vào danh
sách. Tab mở NGAY trong click handler rồi mới gắn link (`viewOrDownload` ở
`lib/utils/download-signed-url.ts`) — mở sau `await` thì Firefox/Safari chặn popup.

Admin theo dõi dung lượng đã dùng qua `GET /api/v1/admin/storage/usage` (xem [admin-ia.md](admin-ia.md)).

---

## Liên quan

- [ADR-0006](../adr/0006-signed-upload-url-storage.md) — quyết định kiến trúc.
- [sequence-attachment-upload.md](../diagrams/sequence-attachment-upload.md) — sơ đồ tuần tự + nhánh lỗi.
- [khcn-task-workflow.md](khcn-task-workflow.md) — đính kèm cho Nhiệm vụ (`task_attachments`, nhiều `kind`).
