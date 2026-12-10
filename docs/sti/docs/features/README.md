# Feature specs

Tài liệu **đặc tả tính năng** — distill từ design docs, cover UX / kiến trúc / API / DB cho từng
tính năng đã triển khai. Đây là nơi đọc để hiểu "tính năng X hoạt động thế nào", khác với:

- `../adr/` — *vì sao* chọn một kỹ thuật (decision records).
- `../diagrams/` — sơ đồ ER + tuần tự.

---

## Danh mục

| Tài liệu | Tóm tắt |
|---|---|
| [khcn-task-workflow.md](./khcn-task-workflow.md) | Nhiệm vụ KHCN — state machine 20 trạng thái (gồm 5 `AWARD_*`), FM05–FM12, phân loại A/B/C, copy-on-write, API |
| [implementation-plan.md](./implementation-plan.md) | Kế hoạch triển khai Ý tưởng — giai đoạn/việc/ngân sách/KPI/rủi ro, nộp kế hoạch, đồng thuận báo cáo |
| [attachment-upload.md](./attachment-upload.md) | Đính kèm tệp — Signed Upload URL, giới hạn, phân quyền, dọn dẹp tự động |
| [admin-ia.md](./admin-ia.md) | Trang quản trị `/admin` một cửa — tab lọc theo quyền, chuẩn control + lớp modal, endpoint admin, role tuỳ chỉnh |
| [knowledge-library.md](./knowledge-library.md) | Thư viện tri thức & Cảnh báo trùng — engine pg_trgm (`strict_word_similarity`), gate wizard tạo, metadata-only |
| [funnel-analytics.md](./funnel-analytics.md) | Funnel analytics — dwell theo trạng thái (`LAG`) + conversion SUBMITTED→công nhận theo đơn vị/quý |
| [value-dashboard.md](./value-dashboard.md) | Giá trị làm lợi (A2) — giá trị tự khai theo đơn vị + chi thưởng đã chi, lọc năm; **bản rút gọn** (verified/tỷ lệ defer tới khi bật A1 value-capture) |
| [mobile-responsive.md](./mobile-responsive.md) | Giao diện responsive — breakpoint `shell` 900px, bottom nav persona-aware, `matchMedia` gate |
| [council-meetings.md](./council-meetings.md) | Kỳ họp Hội đồng — models, vòng đời DRAFT→INVITED→CLOSED, **2 loại quorum** (điểm danh 2/3 vs phiếu chấm 2/3), RBAC |
| [comments.md](./comments.md) | Thảo luận Ý tưởng/Nhiệm vụ — cây 1 cấp, tombstone soft-delete, stakeholder gate, `@mention` |
| [single-tenant-scopes.md](./single-tenant-scopes.md) | Single-tenant scopes & councils — bảng `scopes` còn 1 hàng `HQ` (bất biến chốt ở seed, không ở CHECK), Đơn vị đi chung luồng với Ban, phân biệt 2 nghĩa "scope" |
| [persona-dashboard.md](./persona-dashboard.md) | Dashboard theo persona & Action Center — khung block config-driven 10 persona, `GET /me/action-items` 4 nguồn, KPI trends 7 kỳ |
| [task-dashboard.md](./task-dashboard.md) | Dashboard Nhiệm vụ KHCN — switch `?view=tasks`, 1 endpoint analytics gộp + activity, semantics kinh phí "đã giao" từ `CONTRACT_SIGNING` |
| [wall-of-fame.md](./wall-of-fame.md) | Trang Vinh danh — event-based từ `proposal_status_history`, company-wide, bục top-3 + bảng vàng (đơn vị top-5, cá nhân hạng 4–8), thư viện lọc theo tầng |
| [excel-history-import.md](./excel-history-import.md) | Import lịch sử từ Excel (Ý tưởng + Nhiệm vụ KHCN) — template 4 sheet + gói file scan, dry-run/all-or-nothing toàn gói, backdate + history 2 dòng, placeholder user `@import.invalid` |
| [microsoft-sso.md](./microsoft-sso.md) | SSO Microsoft (Entra ID) — backend confidential client (`msal`), matching `azure_oid`→email-link→account `pending` chờ admin duyệt tại `/admin/users` |
| [notifications.md](./notifications.md) | Hệ thống Thông báo — registry 89 loại, fan-out theo role/phòng ban/scope, SSE bus in-process, hộp thư cursor-paginated, nhánh email outbox, guard CI chống sót nhãn |
| [impersonation.md](./impersonation.md) | Đăng nhập hộ — access-only (không đụng refresh cookie admin), 4 điều kiện chặn target, `stop` xác thực cặp access+cookie đủ 3 mốc, audit `impersonate_start/end` |
| [proposal-cover-image.md](./proposal-cover-image.md) | Ảnh minh hoạ Ý tưởng — Signed Upload URL vào 1 cột `cover_image_path`, kiểm magic bytes khi confirm, staging ở wizard tạo (chưa có id) |
| [report-export-xlsx.md](./report-export-xlsx.md) | Xuất báo cáo `.xlsx` 1-click — 2 sheet, dùng lại `get_value`/`get_funnel` (cùng row-scope), chống formula injection, render trong `to_thread` |
| [reward-proposal-report.md](./reward-proposal-report.md) | Xuất Phụ lục đề xuất khen thưởng SK/CT `.docx` đúng mẫu PTSC — vòng Cơ sở đủ phiếu + đạt mức, tiền theo điểm, lọc ngày nộp + khối, khuôn `docxtpl` |
| [ncpt-pending-report.md](./ncpt-pending-report.md) | Xuất danh sách Ý tưởng đang chờ người Ban NCPT&CĐS `.docx` (chỉ admin) — ghép «Chờ tôi xử lý» của từng người thuộc Ban + các bước hàng đợi chưa phủ (chốt vòng, khen thưởng CS, trao giải TCT), mốc «Chờ từ ngày» theo từng bước |
| [reward-approval-flow.md](./reward-approval-flow.md) | Khen thưởng cấp Cơ sở 2 bước — Trưởng Ban QTNL nhập (vai trò `REWARD_DESK/HEAD`) → Thư ký HĐ SKCT duyệt/trả lại, cờ `completed_at`, phân biệt Khen thưởng ≠ Trao giải TCT |
| [report-problem.md](./report-problem.md) | Kênh phản ánh vướng mắc — một màn `/issues` gộp gửi + tra cứu, row-scope theo `system_issues.process`, `page_url` chụp lúc bấm menu, 5 ảnh/phản ánh qua presign, fan-out theo PERMISSION (không theo role-code) |
| [domains.md](./domains.md) | Lĩnh vực chính & phụ — danh mục 27 mã dùng chung 2 luồng, bảng nối `*_secondary_domains` (relationship `viewonly`), `require_active` theo cửa, lọc khớp cả phụ nhưng thống kê chỉ đếm chính |
| [feasibility-layers.md](./feasibility-layers.md) | Đánh giá khả thi lớp động `5+2N` — 4 hình phiếu (Đánh giá Lớp 1 · Kết luận Lớp 2 · Thư ký · Trưởng), quyền theo LOẠI GHẾ, người phụ trách resolve runtime, auto-skip đã bỏ |
| [fast-track-intake.md](./fast-track-intake.md) | Luồng đi tắt `FAST_TRACK_CS` — server chốt `intake_mode`, owner tự mở bước triển khai, và 3 nhịp **không** bị cắt (đứng đầu: nhịp Thư ký mở vòng cấp Cơ sở) |
| [draft-mode.md](./draft-mode.md) | Lưu nháp `DRAFT` cho **cả 2 luồng** — luật "ai thấy nháp" gom ở `_draft_gate.py` cắm vào 4 chốt, 404-không-403, neo báo cáo `submit_anchor` |
| [authority-secretary.md](./authority-secretary.md) | Thư ký riêng của NCTQ — danh bạ N–N ở nhóm `AUTHORITY_AIDE` (mỗi NCTQ một nhóm), hiệu lực bám `groups.is_active` theo roster Ban TGĐ; cửa ghi ở **node Ban TGĐ**, ý kiến tham mưu 4 cửa **không chặn** NCTQ ký |
| [sla-settings.md](./sla-settings.md) | Định mức SLA theo bước (bảng `sla_thresholds`, tab «Cấu hình»), job nhắc SLA Nhiệm vụ 07:40, theo dõi job nền `job_runs` + `GET /admin/jobs` |
| [council-scoring.md](./council-scoring.md) | Vòng chấm điểm Hội đồng cấp Cơ sở & cấp TCT — roster chụp lúc mở vòng, quorum `(7N+9)//10`, điểm chốt = TB từng tiêu chí làm tròn nửa-lên, kết quả suy từ `auto_outcome`, drift FE đã biết |
| [auth-sessions.md](./auth-sessions.md) | Xác thực & phiên — access 15′ + refresh allow-list `refresh_tokens`, rotation 60s, phát hiện dùng lại, 4 cửa đăng xuất/thu hồi, mật khẩu self-service, rate limit, điểm mù đã biết |
| [my-queue.md](./my-queue.md) | Mục «Chờ tôi xử lý» dưới Ý tưởng — hàng đợi `assigned_to_me` đúng lượt (bảng ghế → nhánh), `my_turn_clause` dùng chung với cửa ghi phiếu khả thi, OR ngoài `read_clause`, `full` khi đến lượt, admin không có mục |
| [proposal-co-authors.md](./proposal-co-authors.md) | Đồng tác giả Ý tưởng — bảng `proposal_co_authors` (≤10, chỉ xem), cửa ghi `sync_proposal_co_authors`, vào `read_clause` và `author_side_ids` (xung đột lợi ích), «của tôi», Vinh danh, đội ngũ điền sẵn |
| [guest-role.md](./guest-role.md) | Vai trò Guest (đồng tác giả ngoài PTSC) — 3 lớp chặn: trần `GUEST_CELLS` trong `authorize`, hàng rào route fail-closed `@guest_allowed`, phạm vi đọc chỉ hồ sơ mình tham gia (ngoài luồng 404); chỉ xếp được vào 2 ô; vận hành email `EMAIL_ALLOWLIST` |

> Quy trình **Ý tưởng** (Proposal) được đặc tả ở [../workflow-spec.md](../workflow-spec.md)
> (state machine) + [../rbac.md](../rbac.md) (quyền); các file ở đây **không** chép lại ma trận
> chuyển trạng thái mà đi sâu vào một nhánh và link ngược về đó. Năm nhánh có file riêng:
> [reward-approval-flow.md](./reward-approval-flow.md) (chạy **ngoài** state machine — annotation,
> không đổi status) · [feasibility-layers.md](./feasibility-layers.md) (mô hình lớp + phân quyền
> theo ghế, quá dày cho một mục của workflow-spec) · [fast-track-intake.md](./fast-track-intake.md)
> (chốt `intake_mode` + ranh giới "cắt gì / không cắt gì") · [domains.md](./domains.md) (dùng chung
> cả 2 luồng nên không thuộc về workflow-spec) · [council-scoring.md](./council-scoring.md) (cơ chế
> MỘT vòng chấm; bảng ngưỡng + mô hình dữ liệu vẫn ở workflow-spec §B).

---

## Khi thêm tính năng mới

1. Thiết kế + chốt quyết định trong phiên làm việc (design-time spec KHÔNG lưu trong repo nữa —
   bản gốc ở git history; WHY + phương án đã loại đọng vào mục "Vì sao thiết kế như vậy" của feature spec).
2. Sau khi triển khai xong, distill thành một feature spec ở thư mục này (cover UX/API/DB, link tới
   code làm nguồn chân lý).
3. Thêm một dòng vào bảng danh mục trên + cập nhật [hub tài liệu](../README.md).
