# Tài liệu PTSC STI

Trang điều hướng cho toàn bộ tài liệu dự án — web app quản lý vòng đời sáng kiến cải tiến tại PTSC.
Lịch sử tạo và cập nhật tài liệu từ 07/10/2026: [Document changelog](./DOCUMENT_CHANGELOG.md).
Tổ chức theo **Diataxis** (Tutorial / How-to / Reference / Explanation; phần dựng stack do
[Quick Start trong README gốc](../README.md#quick-start) đảm nhiệm).

> Mới vào dự án? Bắt đầu: **[project-overview-prd](./project-overview-prd.md)** (hiểu sản phẩm) →
> [Quick Start](../README.md#quick-start) (dựng stack chạy được) →
> [tutorial vòng đời Ý tưởng](./tutorials/proposal-lifecycle.md) (đi hết một luồng bằng API) →
> **[codebase-summary](./codebase-summary.md)** (bản đồ code).

---

## Lộ trình theo vai trò

- **Dev/AI mới onboard** → [project-overview-prd](./project-overview-prd.md) → [system-architecture](./system-architecture.md) → [codebase-summary](./codebase-summary.md) → [code-standards](./code-standards.md).
- **Thêm tính năng BE/FE** → [code-standards](./code-standards.md) (quy tắc + checklists §10) → adr/ · [DESIGN.md](../DESIGN.md) (UI).
- **Hiểu nghiệp vụ** → [workflow-spec](./workflow-spec.md) (Ý tưởng) · [features/khcn-task-workflow](./features/khcn-task-workflow.md) (Nhiệm vụ) · [rbac](./rbac.md).
- **Triển khai/vận hành** → [deployment-plan](./deployment-plan.md) · operations/.

## 🎓 Tutorial (học bằng cách làm)

| Tài liệu | Nội dung |
|---|---|
| [tutorials/proposal-lifecycle.md](./tutorials/proposal-lifecycle.md) | Đưa một Ý tưởng từ lúc nộp tới `AWARDED_TCT` trên stack local — 12 bước, mỗi bước một vai, lệnh `curl` + output thật + đường đi trên giao diện |

## 🔧 How-to / Vận hành (làm một việc cụ thể)

| Tài liệu | Nội dung |
|---|---|
| [code-standards.md §12](./code-standards.md#12-git-nhánh-release) | Quy ước Git — nhánh = môi trường, Conventional Commits, pipeline CI→deploy, cắt mốc release |
| [features/mobile-responsive.md §7](./features/mobile-responsive.md#7-how-to--làm-một-surface-responsive) | Làm một surface responsive (`shell:`/`max-shell:` + `matchMedia`) |
| [features/domains.md §9](./features/domains.md#9-thao-tác-thường-gặp-how-to) | Thêm/sửa/tắt một mã Lĩnh vực · đổi Lĩnh vực chính của hồ sơ đã nộp |
| [features/feasibility-layers.md §13](./features/feasibility-layers.md#13-thao-tác-thường-gặp-how-to) | Thêm một loại lớp khả thi · gỡ hồ sơ kẹt ở một lớp |
| [features/fast-track-intake.md §10](./features/fast-track-intake.md#10-thao-tác-thường-gặp-how-to) | Gỡ hồ sơ kẹt ở `REPORT_LEAD_REVIEWING` (BPCT không có Lãnh đạo ngoài phía tác giả) / `REPORT_SECRETARY_REVIEWING` (thiếu HĐ SKCT theo scope) |
| [features/authority-secretary.md §10](./features/authority-secretary.md#10-thao-tác-thường-gặp-how-to) | Gán Thư ký riêng cho NCTQ · chữa trạng thái role lệch |
| [features/council-scoring.md §10](./features/council-scoring.md#10-thao-tác-thường-gặp-how-to) | Vì sao Thư ký chưa chốt được vòng chấm · Ủy viên nghỉ giữa vòng · xem điểm vòng cũ · đổi ngưỡng/mức tiền |
| [features/auth-sessions.md §14](./features/auth-sessions.md#14-thao-tác-thường-gặp-how-to) | Đá một người ra ngay · chẩn đoán «cứ bị văng ra» · thử quên mật khẩu trên dev · bật lại «Đổi mật khẩu» |
| [operations/database-rebuild.md](./operations/database-rebuild.md) | Quy trình DUY NHẤT dựng DB trên máy chủ: dựng lại DB rỗng · khôi phục từ dump (+ reset Docker local) |
| [operations/backup-restore-runbook.md](./operations/backup-restore-runbook.md) | Runbook backup/restore PostgreSQL + drill |
| [operations/incident-runbook.md](./operations/incident-runbook.md) | Runbook xử lý sự cố (SEV, cây quyết định, rollback) |
| [operations/go-live-checklist.md](./operations/go-live-checklist.md) | Checklist go-live production |
| [operations/postgres-17-upgrade.md](./operations/postgres-17-upgrade.md) | Nâng major Postgres (15.18 → 17) |
| [operations/postgres-role-separation.md](./operations/postgres-role-separation.md) | Tách role Postgres theo môi trường (khoá `CONNECT` chéo uat/production) |
| [operations/elk-logging.md](./operations/elk-logging.md) | Ingest pipeline Kibana cho log JSON (ECS) + cách tra sự cố bằng `trace.id`/`user.id` |
| [operations/postgres-query-observability.md](./operations/postgres-query-observability.md) | Bật `pg_stat_statements` + slow log trên `sti-postgres` (cần cửa sổ restart), đo `pool_pre_ping` |
| [deployment-plan.md](./deployment-plan.md) | Triển khai Docker Compose + Nginx, đa môi trường |

> Quy trình thêm endpoint / feature FE / migration: checklists trong
> [code-standards.md §10](./code-standards.md) (các file how-to riêng đã gộp về đó, 2026-07-20).

## 📖 Reference (tra cứu chính xác)

| Tài liệu | Nội dung |
|---|---|
| [system-architecture.md](./system-architecture.md) | **Kiến trúc hệ thống** — tầng, ranh giới, hợp đồng chung, auth/RBAC, data, jobs, deploy |
| [codebase-summary.md](./codebase-summary.md) | **Bản đồ code** — thư mục, module, service, điểm vào |
| [code-standards.md](./code-standards.md) | **Quy tắc code** — anti-patterns kèm ví dụ + checklists + boy-scout |
| [workflow-spec.md](./workflow-spec.md) | State machine Ý tưởng (Proposal) — trạng thái, guard, trigger |
| [features/khcn-task-workflow.md](./features/khcn-task-workflow.md) | State machine + API Nhiệm vụ KHCN — 20 trạng thái, FM05–FM12 |
| [features/](./features/README.md) | Feature specs đang bảo trì (implementation-plan · attachment-upload · admin-ia · knowledge-library · funnel-analytics · value-dashboard · mobile-responsive · council-meetings · comments · single-tenant-scopes · persona-dashboard · wall-of-fame · excel-history-import · microsoft-sso · notifications · impersonation · proposal-cover-image · report-export-xlsx · reward-approval-flow · report-problem · domains · feasibility-layers · fast-track-intake · authority-secretary · draft-mode · sla-settings · council-scoring · auth-sessions · my-queue · guest-role) |
| [features/notifications.md](./features/notifications.md) | **Hệ thống Thông báo** — registry loại, fan-out, SSE, hộp thư, email outbox, retention |
| [features/impersonation.md](./features/impersonation.md) | **Đăng nhập hộ** — mô hình access-only, cổng vào, API, audit, điểm mù đã biết |
| [features/domains.md](./features/domains.md) | **Lĩnh vực chính & phụ** — danh mục 27 mã dùng chung 2 luồng, bảng nối, quy tắc lọc vs thống kê |
| [features/feasibility-layers.md](./features/feasibility-layers.md) | **Đánh giá khả thi lớp động** — cấu trúc vòng `5+2N`, 4 hình phiếu (từ 2026-09-04), quyền theo loại ghế |
| [features/authority-secretary.md](./features/authority-secretary.md) | **Thư ký riêng của NCTQ** — quan hệ N–N, vòng đời role tự cấp/tự thu, 4 cửa ghi ý kiến |
| [features/draft-mode.md](./features/draft-mode.md) | **Lưu nháp `DRAFT`** (cả 2 luồng) — 4 chốt gate, 404-không-403, cái gì chốt lúc nộp, neo báo cáo `submit_anchor` |
| [features/council-scoring.md](./features/council-scoring.md) | **Vòng chấm điểm Hội đồng CS/TCT** — roster chụp lúc mở vòng, quorum ⌈2/3⌉, điểm chốt = TB từng tiêu chí, kết quả suy từ `auto_outcome` |
| [features/auth-sessions.md](./features/auth-sessions.md) | **Xác thực & phiên** — access 15′ + refresh allow-list, rotation 60s, phát hiện dùng lại, đăng xuất/thu hồi, mật khẩu, rate limit |
| [features/my-queue.md](./features/my-queue.md) | **Mục «Chờ tôi xử lý»** — hàng đợi `assigned_to_me` đúng lượt, bảng ghế → nhánh, `my_turn_clause` chung với cửa ghi phiếu khả thi |
| [rbac.md](./rbac.md) | RBAC v7 Hybrid — 3 trụ cột, quyền nền, từ vựng nhóm/vai trò, neo, ma trận quyền, row-scope |
| [error-codes.md](./error-codes.md) | **Danh mục mã lỗi API** — mọi `error.code` kèm HTTP + nghĩa, cách xử lý theo họ lỗi; test khoá hai chiều với code |
| diagrams/ | ER (phạm vi core) + sequence diagrams (Mermaid) |
| [../DESIGN.md](../DESIGN.md) | Design system v5.0 (tokens, typography, màu) |
| security/accepted-risks.md | Rủi ro bảo mật đã chấp nhận có chủ đích (demo public) |
| [tech-debt.md](./tech-debt.md) | **Sổ nợ kỹ thuật** — bắt đầu lại từ 2026-12-08: trạng thái mọi món (§0) + lượt 1 (§1, 29 món), mỗi món có điểm ưu tiên; cột TT cập nhật mỗi lần trả nợ. Sổ trước đọc bằng git, lệnh ghi ở đầu file |

## 💡 Explanation (hiểu vì sao)

| Tài liệu | Nội dung |
|---|---|
| [project-overview-prd.md](./project-overview-prd.md) | Sản phẩm là gì, cho ai, phạm vi, quy ước nghiệp vụ, non-goals |
| adr/ | Architecture Decision Records (monolith, JWT, RBAC, async…) |
| [features/khcn-task-workflow.md §8](./features/khcn-task-workflow.md#8-vì-sao-thiết-kế-như-vậy-design-rationale) | Vì sao Nhiệm vụ thiết kế như vậy |
| [features/knowledge-library.md §8](./features/knowledge-library.md#8-vì-sao-thiết-kế-như-vậy-design-rationale) | Vì sao `strict_word_similarity`/pg_trgm, metadata-only |
| [features/funnel-analytics.md §7](./features/funnel-analytics.md#7-vì-sao-thiết-kế-như-vậy-design-rationale) | Vì sao `LAG` dwell, lọc annotation |
| [features/mobile-responsive.md §8](./features/mobile-responsive.md#8-vì-sao-thiết-kế-như-vậy-design-rationale) | Vì sao breakpoint hợp nhất, bottom nav |
| [features/notifications.md §12](./features/notifications.md#12-vì-sao-thiết-kế-như-vậy-design-rationale) | Vì sao publish sau commit gốc (`publish_on_commit`), bus in-process, lọc email theo type |
| [features/impersonation.md §7](./features/impersonation.md#7-vì-sao-thiết-kế-như-vậy-design-rationale) | Vì sao mượn danh chỉ đổi access token, không đụng refresh cookie |
| [features/domains.md §10](./features/domains.md#10-vì-sao-thiết-kế-như-vậy-design-rationale) | Vì sao tách cột chính khỏi bảng nối phụ, vì sao lọc khớp phụ mà thống kê không |
| [features/feasibility-layers.md §14](./features/feasibility-layers.md#14-vì-sao-thiết-kế-như-vậy-design-rationale) | Vì sao verdict dồn về Lớp 2, vì sao chỉ Trưởng BP chủ trì phủ quyết được |
| [features/fast-track-intake.md §11](./features/fast-track-intake.md#11-vì-sao-thiết-kế-như-vậy-design-rationale) | Vì sao đi tắt không cần người duyệt, vì sao gỡ `accept()` của lối tắt cũ |
| [features/authority-secretary.md §11](./features/authority-secretary.md#11-vì-sao-thiết-kế-như-vậy-design-rationale) | Vì sao tham mưu không chặn NCTQ ký, vì sao role phái sinh từ quan hệ |
| [features/draft-mode.md §11](./features/draft-mode.md#11-vì-sao-thiết-kế-như-vậy) | Vì sao nháp là bản ghi thật, vì sao không autosave, vì sao endpoint nháp tách riêng |
| [features/council-scoring.md §11](./features/council-scoring.md#11-vì-sao-thiết-kế-như-vậy-design-rationale) | Vì sao quorum 2/3, vì sao TB từng tiêu chí rồi mới cộng, vì sao Thư ký không chọn kết quả, vì sao roster chụp lúc mở vòng |
| [features/auth-sessions.md §15](./features/auth-sessions.md#15-vì-sao-thiết-kế-như-vậy-design-rationale) | Vì sao refresh cần allow-list, vì sao rotation + cửa sổ 60s, vì sao ticket SSE riêng, vì sao lỗi refresh không nói lý do |

---

## Bốn quadrant Diataxis là gì

- **Tutorial** — học, đi theo bước. *"Dạy tôi."* (dựng stack: [Quick Start](../README.md#quick-start); đi hết một luồng: [tutorials/](./tutorials/proposal-lifecycle.md))
- **How-to** — giải quyết một vấn đề cụ thể. *"Giúp tôi làm X."*
- **Reference** — sự thật kỹ thuật, tra cứu. *"Cho tôi biết chính xác."*
- **Explanation** — bối cảnh & lý do. *"Giải thích cho tôi."*

Khi viết tài liệu mới, đặt nó đúng quadrant và thêm vào bảng tương ứng ở trên.
Quy ước feature spec: [features/README.md](./features/README.md).

_Last updated: 2026-09-30 — `superpowers/` gỡ lần ba (TL-08): 8 file spec/plan 2026-09-03…09-14 (import lịch sử · SLA · người nhận SLA · log ECS), nội dung còn hiệu lực nằm ở [features/sla-settings.md](./features/sla-settings.md) và [operations/elk-logging.md](./operations/elk-logging.md) — bản gốc ở git history (commit `b1715b99`). Thư mục này KHÔNG giữ trong repo: spec xong việc thì gộp vào `features/`/ADR rồi xoá. Trước đó 2026-09-27 — dựng lại `tutorials/` với một bài chạy thật (vòng đời Ý tưởng qua API, không dựng stack — việc đó vẫn là của Quick Start) + 2 feature spec `council-scoring` · `auth-sessions`. Trước đó 2026-09-03 — `superpowers/` quay lại rồi lại gỡ: 4 file kế hoạch/spec ngày 2026-08-28 (gỡ multi-tenant · điều chỉnh nghiệp vụ 6 mục) đã xoá sau khi nội dung vào [ADR-0017](./adr/0017-go-multi-tenant-chi-nhanh.md) và [features/single-tenant-scopes.md](./features/single-tenant-scopes.md) — bản gốc ở git history. Trước đó 2026-07-20, tinh gọn mức B: gỡ toàn bộ `superpowers/` (specs lịch sử), `how-to/` (gộp vào code-standards §10) và `tutorials/` (Quick Start README gốc thay thế) — bản gốc ở git history. Trước đó cùng ngày: thêm 4 doc lõi + 3 feature doc; gỡ `architecture/` + `anti-patterns.md` (đã gộp) + `superpowers/{plans,audits,reports}`._
