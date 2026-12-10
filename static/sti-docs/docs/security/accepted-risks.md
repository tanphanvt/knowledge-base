# Sổ đăng ký rủi ro đã chấp nhận (Accepted Risks)

Nguồn chuẩn để audit/agent KHÔNG re-flag. Mỗi mục có ngày quyết + ngày review lại.
Thêm/huỷ mục = quyết định của chủ dự án, ghi kèm ngày.

| ID | Rủi ro | Phạm vi | Lý do chấp nhận | Quyết | Review lại |
|---|---|---|---|---|---|
| AR-1 | Demo public (PII danh bạ + `password123` + `/docs` mở) | www.ptscskct.com (Vercel/Render, non-prod) — **giữ song song sau go-live**, tách hoàn toàn khỏi production nội bộ | Demo có chủ đích, không data nghiệp vụ thật | 2026-07-06 | 2026-10-06 |
| AR-2 | ~~Seed demo đầy đủ (285+ user thật + `password123`) chạy MỖI deploy develop self-host~~ **HẾT HIỆU LỰC 2026-08-19** — môi trường `develop` đã gỡ hẳn, không còn deploy nào chạy seed demo | — | Rủi ro không còn phạm vi áp dụng | 2026-07-14 | Đóng 2026-08-19 |
| AR-3 | Timing side-channel ở `/auth/forgot-password` (residual sau rate-limit 5/min + uniform 204) | Mọi env | Residual thấp; hệ dùng nội bộ, không mở đăng ký tự do | 2026-07-13 | **Tại go-live** — xem ghi chú dưới |
| AR-4 | Seed `init`/`demo` ở `ENVIRONMENT=uat` không đòi `PTSC_SEED_PASSWORD` → mọi tài khoản seed (danh bạ CBNV thật) dùng `password123` | UAT nội bộ (`ptsc_uat`) — stack internet-test (Cloudflare Tunnel) đã gỡ 2026-11-27 (HT-28) | Môi trường thử: tester đăng nhập thẳng bằng tài khoản seed; production vẫn chặn (guard ở `backend/scripts/seeders/orchestrator.py`) | 2026-10-03 | Cùng AR-1 (2026-10-06) |

> ⚠️ **AR-3 cần chủ dự án xác nhận lại trước khi mở Đợt 1.** Điều kiện review của AR-3 là "nếu mở ra
> internet công khai"; mà [deployment-plan §A.1](../deployment-plan.md) chốt production **public qua
> domain chính thức** để user truy cập từ ngoài internet. Tức là go-live chạm đúng điều kiện review.
> Việc phải làm: chủ dự án hoặc tái chấp nhận (ghi ngày mới) hoặc yêu cầu xử lý — đã đưa thành mục
> tick trong [operations/go-live-checklist.md](../operations/go-live-checklist.md).

Không thuộc sổ này (đã FIX, không phải chấp nhận): F-02 impersonation fallback
(2026-07-14 — thêm toast cảnh báo + dọn state, xem `authStore.ts`).
