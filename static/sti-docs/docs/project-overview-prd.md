# Project Overview / PRD — PTSC STI

> **Sản phẩm là gì, cho ai, làm được gì** — đọc file này đầu tiên để hiểu nghiệp vụ trước khi đọc code.
> Chi tiết kỹ thuật: [system-architecture.md](system-architecture.md) · bản đồ code:
> [codebase-summary.md](codebase-summary.md) · đặc tả từng luồng: [workflow-spec.md](workflow-spec.md),
> [features/](features/README.md).

---

## 1. Sản phẩm

**Hệ thống quản lý khoa học công nghệ - đổi mới sáng tạo** — web app nội bộ quản lý toàn bộ vòng đời
**Sáng kiến – Cải tiến (SKCT) tại PTSC**: từ nộp ý tưởng → đánh giá
khả thi → lập kế hoạch & triển khai → báo cáo kết quả → hội đồng chấm điểm → công nhận / khen thưởng →
vinh danh và báo cáo tổng hợp. Kèm luồng thứ hai cho **Nhiệm vụ Khoa học – Công nghệ (KHCN)**
(đề tài nghiên cứu có ngân sách, hội đồng thẩm định, nghiệm thu, hậu kiểm, xét giải).

**Bài toán thay thế:** quy trình giấy + Excel thủ công (biểu mẫu FM01–FM12), thư ký tổng hợp tay, không có
nơi tra cứu lịch sử sáng kiến, không đo được giá trị làm lợi.

**Quy mô mục tiêu:** ~500 user nội bộ toàn Tổng công ty (Cơ quan TCT + 17 Đơn vị trực thuộc).
Triển khai **theo đợt** — Đợt 1: Cơ quan Tổng công ty; Đợt 2: 17 Đơn vị. Từ 2026-08-28 hai đợt dùng
**chung một luồng và một hội đồng** (xem [features/single-tenant-scopes.md](features/single-tenant-scopes.md)),
đợt chỉ còn là lịch onboard người dùng. **Mọi đợt đều là production thật** với dữ liệu nghiệp vụ
thật — không phải chạy thử.

---

## 2. Mục tiêu ưu tiên (nguyên tắc mọi quyết định)

1. **Vận hành production tin cậy** — đúng nghiệp vụ, không mất dữ liệu, sự cố khôi phục được.
2. **Modular monolith** — không microservices/event-driven/Kubernetes.
3. **Đơn giản, dễ review, deploy được** — self-host Docker Compose + Nginx server nội bộ.
4. Artifact bàn giao được: plan, DB design, API spec, backlog.

---

## 3. Người dùng & vai trò (RBAC v6 — quyền theo GHẾ)

Quyền hiệu lực = **nền ∪ ghế ∪ role tuỳ chỉnh**. Vai trò theo chức trách là **ghế** `(nhóm, loại ghế)`
— 28 ghế hợp lệ, 19 ghế có quyền — chứ không phải mã vai trò; bảng `roles` chỉ còn 2 mã hệ thống
`admin`/`member`.

| Nhóm | Ghế / mã | Việc chính |
|---|---|---|
| Mọi tài khoản | **quyền nền** (26 ô) | Tạo/sửa/nộp ý tưởng của mình; lập + nộp kế hoạch triển khai; nộp báo cáo; đọc thư viện, bình luận, đính kèm |
| Bộ phận (`FUNCTIONAL_DEPT`·`TEAM`·`SUBSIDIARY`) | `HEAD` · `SECRETARY` · `DEPUTY_SECRETARY` (`DEPUTY` chỉ đọc) | Khả thi: ghế Trưởng phê duyệt / ghế Thư ký tham mưu (cả BP chủ trì lẫn Ban phối hợp); đọc trong phạm vi Bộ phận |
| HĐ SKCT cơ sở (`COUNCIL_CS`) | `SECRETARY` · `MEMBER` · `CHAIR` · `DEPUTY_CHAIR` | Thư ký tiếp nhận/mở-kết vòng chấm; Chủ tịch, Phó Chủ tịch, ủy viên chấm điểm |
| HĐ KHCN TCT (`COUNCIL_KHCN`) | như trên | Tương tự ở cấp Tổng công ty; thư ký trao giải |
| Nhiệm vụ KHCN | `FOCAL_POINT/*` · `COUNCIL_TASK/*` | Bộ phận đầu mối tiếp nhận/phân loại/lập hồ sơ; HĐ Nhiệm vụ thẩm định FM07 |
| Khen thưởng (Ban QTNL) | `REWARD_DESK/HEAD` | Nhập khen thưởng cấp Cơ sở (không giới hạn phạm vi hồ sơ) |
| Lãnh đạo (`EXEC_BOARD`) | `TGD` · `PTGD` | Người có thẩm quyền (NCTQ) phê duyệt Nhiệm vụ; **chỉ TGĐ** công nhận giải |
| Thư ký riêng NCTQ | `AUTHORITY_AIDE/SECRETARY` | Ý kiến tham mưu 4 cửa luồng Nhiệm vụ (không chặn NCTQ ký) |
| Quản trị | role `admin` | Toàn quyền (floor un-lockoutable); quản lý user/đơn vị/ghế/permission |

Nhiều ghế cùng lúc (quyền = union); role custom = permission-bag giới hạn (14 action).
"Tác giả" không phải vai trò — là `created_by == user.id`. Chi tiết + ma trận: [rbac.md](rbac.md).

---

## 4. Phạm vi chức năng (đã triển khai)

### Luồng Ý tưởng (Proposal)

- **Lưu nháp** trước khi nộp — nháp chỉ chủ nhân + admin thấy, không sinh mã, không vào thống kê
  ([draft-mode.md](features/draft-mode.md)).
- Nộp ý tưởng (wizard có **cảnh báo trùng** pg_trgm) → **đánh giá khả thi lớp động tuần tự** (5 lớp base:
  HĐSK → R&D → NCPT → thư ký BP → trưởng BP; kết luận "liên bộ phận" thêm 2 lớp mỗi Ban phối hợp;
  auto-skip khi cùng evaluator; form FM02).
- Đạt khả thi → owner **lập kế hoạch triển khai** (giai đoạn/việc/ngân sách/KPI/rủi ro, team) → nộp kế hoạch
  sinh **mã SKCT** `{LĨNH_VỰC}-{YY}-{NNN}` → triển khai → **đồng thuận báo cáo trong team** → nộp báo cáo.
- Thư ký xét báo cáo: mở chấm CS / yêu cầu bổ sung (có deadline, quá hạn auto-reject) / từ chối.
- **Hội đồng chấm 3 tiêu chí** (Tính mới 30 · Hiệu quả 40 · Khả năng áp dụng 30) 2 cấp: cơ sở (CS) → kết luận CT / SK_CS / từ chối; Tổng công ty (TCT)
  → SK_TCT / từ chối. Kèm **kỳ họp hội đồng** (mời, điểm danh, biên bản, 2 loại quorum).
- Sau công nhận: khen thưởng CS (annotation, không đổi status) · **giải thưởng TCT** Loại B/A/Đặc biệt,
  mức tiền **nội suy theo điểm** trong dải của xếp loại (10–20 / 30–50 / 70–100 triệu).

### Luồng Nhiệm vụ KHCN (FM05–FM12)

Tiếp nhận → phân loại A/B/C (copy-on-write nhiều vòng) → NCTQ (TGĐ/PTGĐ) phê duyệt → lập hồ sơ + ma trận
rủi ro → thành lập HĐ Nhiệm vụ (Thư ký BPĐM trình, Chủ tịch BPĐM duyệt) → HĐ Nhiệm vụ thẩm định (vòng đồng thuận ủy viên) → giao việc/triển khai theo kế hoạch (điều chỉnh
có kiểm soát) → nghiệm thu → hậu kiểm → xét giải (5 trạng thái `AWARD_*`, TGĐ công nhận).
Chi tiết: [features/khcn-task-workflow.md](features/khcn-task-workflow.md).

### Nền tảng dùng chung

- **Dashboard theo persona** (block-based) + **Action Center** — hàng đợi "việc chờ tay tôi" hợp nhất 2 luồng
  + KPI trends theo kỳ (sparkline) — [features/persona-dashboard.md](features/persona-dashboard.md).
- **Wall of Fame** — vinh danh company-wide theo năm (top cá nhân/đơn vị, dedupe sự kiện) —
  [features/wall-of-fame.md](features/wall-of-fame.md).
- **Thư viện tri thức** — full-text pg_trgm, xem hồ sơ đã công nhận, đánh dấu "áp dụng lại".
- **Funnel & value analytics** — dwell theo trạng thái, conversion theo đơn vị/quý, giá trị làm lợi tự khai.
- **Import lịch sử** — nhập Excel hồ sơ đã kết thúc từ hệ cũ (CLI; admin UI trong backlog) —
  [features/excel-history-import.md](features/excel-history-import.md).
- **Thảo luận** (cây 1 cấp, `@mention`, tombstone) · **đính kèm** (Signed Upload URL, 20MB×5) ·
  **thông báo** in-app realtime (SSE) + **email** (outbox, allowlist) · **SLA reminders** (cron 07:30).
- **Admin**: user/đơn vị (cây, leader) /role/permission matrix runtime · impersonation · multi-tenant scopes
  (HQ/SUBSIDIARY + council roster theo scope).
- **Auth**: JWT backend-managed, đổi/quên mật khẩu tự phục vụ; **mobile responsive** (breakpoint 900px,
  bottom nav) · thiết kế theo [DESIGN.md](../DESIGN.md) v5.0.

---

## 5. Quy ước nghiệp vụ then chốt

- **Mã SKCT**: `{LĨNH_VỰC}-{YY}-{NNN}` (vd `OPR-26-001`), sinh khi hồ sơ vào `IMPLEMENTING` — nộp kế hoạch
  triển khai hoặc đi tắt — kèm cửa dự phòng khi chốt vòng CS; cả ba cửa idempotent, không sinh lúc nộp
  ý tưởng; sequence theo `(lĩnh vực, năm)`, tối đa 999/năm.
- **Khen thưởng CS không đổi trạng thái** (annotation ghi đè được); chỉ giải TCT (`AWARDED_TCT`) là
  terminal thật.
- **Tiền tệ luôn VND integer**; mức giải TCT do server nội suy theo điểm trong dải của xếp loại
  (`SK_AWARD_BANDS`: B 10–20tr · A 30–50tr · Đặc biệt 70–100tr) — [ADR-0016](adr/0016-tien-thuong-noi-suy-theo-diem.md).
- Vòng chấm lấy evaluator từ **roster hội đồng active** (`member_role='MEMBER'`) — không phải từ role toàn cục;
  thiếu system role tương ứng thì hard-block mở vòng.
- `REJECTED_AT_IMPLEMENTATION` và `STOPPED` (Thư ký HĐ SKCT dừng ở bước chốt CS) là terminal KHÔNG cho
  resubmit; `NOT_FEASIBLE`/`REJECTED_AT_CS`/`REJECTED_AT_TCT` cho nộp lại.

---

## 6. Non-goals / hoãn có chủ đích

- KHÔNG microservices, event-bus, Kubernetes; KHÔNG multi-region.
- KHÔNG dùng Supabase Auth (auth là JWT backend-managed); file storage là MinIO self-host, S3-compatible (ADR-0013).
- Nháp KHÔNG autosave, KHÔNG giới hạn số nháp/người, KHÔNG tự dọn nháp bỏ quên
  ([draft-mode.md §11](features/draft-mode.md)).
- Giá trị làm lợi mới ở mức **tự khai** (A2); vòng xác minh A1 defer.
- Admin UI cho import lịch sử, E2E env live, và các quyết định hoãn khác: xem sổ
  git history — đọc trước khi đề xuất tính năng mới để tránh trùng.

---

## 7. Trạng thái dự án

- **Chức năng: end-to-end hoàn chỉnh** cả 2 luồng + nền tảng dùng chung (mục 4).
- **Đang chuẩn bị go-live** cho ~500 user toàn Tổng công ty theo đợt (mục 1). Điều kiện pre-rollout
  (email SMTP thật, self-service mật khẩu…) đã xong; việc còn lại tick trong
  [operations/go-live-checklist.md](operations/go-live-checklist.md) + backlog GitLab Issues.
- **Hai môi trường tồn tại song song — đừng lẫn:**

  | | Production nội bộ | Demo public |
  |---|---|---|
  | Nơi chạy | Server/VPS nội bộ — Docker Compose + Nginx | Vercel (FE) + Render (API) |
  | Dữ liệu | Nghiệp vụ thật | Seed mẫu, `password123` |
  | Người dùng | ~500 user thật | Stakeholder xem thử |
  | `/docs`, `/redoc` | Tắt (`ENVIRONMENT=production`) | Mở |
  | Rủi ro | — | Lộ PII danh bạ + mật khẩu mẫu — **chấp nhận có chủ đích** (AR-1, [security/accepted-risks.md](security/accepted-risks.md)) |

  Demo **vẫn giữ song song sau go-live**. Hệ quả: đừng suy hành vi/cấu hình production từ demo, và
  đừng nới lỏng production để "cho giống demo".
- Lịch sử thay đổi: [CHANGELOG.md](../CHANGELOG.md) + git history.

_Last updated: 2026-08-04 — gỡ định vị MVP/pilot, chốt quy mô ~500 user toàn TCT + triển khai theo đợt;
tách bạch production vs demo public._
