# Architecture Decision Records (ADR)

> Format: MADR-lite (Markdown Architecture Decision Records). Mỗi ADR ghi nhận **quyết định kiến trúc** + **context** + **alternative đã loại** + **consequence**.
> Quy ước đánh số: `NNNN-kebab-case-title.md` (4 chữ số, có thể tăng dần).

## Tại sao có ADR?

Codebase này có nhiều quyết định "trông kỳ lạ nếu chưa biết lịch sử". Mục đích của ADR:

- Ngăn AI/developer mới phá rule mà không hiểu lý do.
- Cho phép re-evaluate quyết định khi context thay đổi.
- Giải thích **WHY** mà code/docs hiện tại không nói rõ.

## Khi nào viết ADR mới?

- Chọn giữa 2+ alternative có trade-off rõ rệt (vd: thư viện, pattern, infra).
- Đặt rule "cấm dùng X" hoặc "luôn dùng Y" toàn project.
- Quyết định ảnh hưởng > 3 file hoặc cross-cutting.

**Không cần ADR cho:** bug fix, refactor nhỏ, đổi tên biến, thêm field.

## Index

> **Đồng bộ code lần cuối: 2026-09-02.** Mọi ADR mô tả **hiện trạng** của code (dòng `Đồng bộ code` ở đầu file); quyết định con đã bị đảo/thay được ghi ngay trong ADR gốc kèm tham chiếu ADR đảo nó, không sửa lịch sử «Alternatives».

| ID | Tiêu đề | Status |
|---|---|---|
| [0001](./0001-backend-managed-jwt.md) | Backend-managed JWT thay vì Supabase Auth | Accepted |
| [0002](./0002-advisory-lock-skct.md) | `pg_advisory_xact_lock` (blocking) cho sinh mã SKCT / NV | Accepted |
| [0003](./0003-tanstack-zustand-separation.md) | TanStack Query (server state) + Zustand (client state) — không overlap | Accepted |
| [0004](./0004-modular-monolith.md) | Modular monolith thay vì microservices | Accepted |
| [0005](./0005-api-response-envelope.md) | Unified API response envelope `{success, data, error}` | Accepted |
| [0006](./0006-signed-upload-url-storage.md) | Signed Upload URL pattern cho file storage (storage provider đổi ở [0013](./0013-minio-self-host-storage.md)) | Accepted |
| [0007](./0007-async-cpu-bound-threadpool.md) | Wrap sync CPU-bound calls (bcrypt) trong `asyncio.to_thread` | Accepted |
| [0008](./0008-module-boundary-enforcement.md) | Module boundary enforcement (Routers → Services → Models) | Accepted |
| [0009](./0009-error-contract-appexception.md) | Error contract via `AppException` flow (no decorator wrapper) | Accepted |
| [0010](./0010-fe-forms-rhf-zod.md) | Frontend forms via React Hook Form + zod (no manual `useState`) | Accepted |
| [0011](./0011-db-schema-rules.md) | Database schema rules (FK indexes, CHECK constraints, naming, types) | Accepted |
| [0012](./0012-microsoft-sso-backend-confidential-client.md) | Microsoft SSO qua backend confidential client (`msal`, single-tenant) | Accepted |
| [0013](./0013-minio-self-host-storage.md) | MinIO self-host (S3-compatible) thay Supabase Storage — mọi env | Accepted |
| [0014](./0014-rbac-v7-hybrid.md) | RBAC v7 Hybrid — 3 trụ cột (System + Contextual + ReBAC) thay mô hình ghế v6 (ô `TASK_TEAM` còn 2 sau [0015](./0015-nhiem-vu-khcn-rut-gon-vong-giai-thuong.md); số đếm vai trò theo [0017](./0017-go-multi-tenant-chi-nhanh.md)) | Accepted |
| [0015](./0015-nhiem-vu-khcn-rut-gon-vong-giai-thuong.md) | Rút gọn vòng Giải thưởng Nhiệm vụ KHCN + cố định người duyệt hồ sơ | Accepted |
| [0016](./0016-tien-thuong-noi-suy-theo-diem.md) | Tiền thưởng nội suy theo điểm, ba cấp dùng chung một bảng dải | Accepted |
| [0017](./0017-go-multi-tenant-chi-nhanh.md) | Gỡ multi-tenant — Chi nhánh về dưới CQTCT, một phạm vi duy nhất (cây tổ chức ở §1 thay bởi [0018](./0018-goc-cay-tong-cong-ty.md)) | Accepted |
| [0018](./0018-goc-cay-tong-cong-ty.md) | Gốc cây tổ chức là Tổng công ty — thêm loại `CORPORATION` | Accepted |
| [0019](./0019-go-sentry-loi-fe-ve-elk.md) | Gỡ Sentry — lỗi JavaScript của FE gửi về BE, ghi log ECS lên ELK | Accepted |
| [0020](./0020-luot-xu-ly-mot-module-moi-luong.md) | «Lượt xử lý» — mỗi luồng một module trả lời ai làm được Bước nào (code chưa đồng bộ) | Accepted |
| [0021](./0021-thu-ky-cham-ho-lanh-dao.md) | Thư ký riêng chấm hộ lãnh đạo ở Hội đồng — đảo «soát xét không phải ký thay» chỉ ở việc chấm điểm | Accepted |
| [0022](./0022-lanh-dao-bpct-duyet-bao-cao.md) | Lãnh đạo Bộ phận chủ trì duyệt báo cáo triển khai trước Thư ký HĐ SKCT · Lớp 1 khả thi tránh mặt tác giả | Accepted |
| [0023](./0023-vai-tro-guest-tran-quyen.md) | Vai trò Guest cho đồng tác giả ngoài PTSC — trần quyền, ngoại lệ trừ đầu tiên của RBAC v7 | Accepted |
| [0024](./0024-hieu-ung-chuyen-dong-motion.md) | Hiệu ứng chuyển động bằng Motion — chỉ thêm, không đổi UI | Accepted |

## Status lifecycle

- **Proposed** → đang đề xuất, chưa thống nhất.
- **Accepted** → đã chọn, mọi code phải tuân theo.
- **Superseded by NNNN** → đã bị thay thế bởi ADR khác.
- **Deprecated** → không còn áp dụng, code phải migrate đi.
