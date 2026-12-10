<!-- Tiêu đề theo Conventional Commits: feat(scope): … · fix(scope): … · chore(scope): … -->

## Làm gì, vì sao

<!-- 2–3 câu: vấn đề → cách giải. Dẫn issue / ADR / feature spec nếu có. -->

## Đã chạy trước khi mở MR

- [ ] `make lint && make typecheck && make typecheck-be`
- [ ] `make test` (BE + FE)
- [ ] `make audit`
- [ ] Đổi contract BE → `pnpm gen:api` và commit `frontend/src/types/api.gen.ts` cùng MR

## Checklist theo loại thay đổi

Bản đầy đủ: `docs/code-standards.md` §10. Bỏ dòng không liên quan.

- [ ] **Endpoint mới:** `require_permission("resource:action")`, có docstring (thành mô tả
      OpenAPI), test happy path + 1 nhánh lỗi assert `error.code`
- [ ] **Migration mới:** chỉ thêm `002+` (baseline `001` FREEZE), `downgrade()` đủ, index bảng có
      data tạo `CONCURRENTLY`
- [ ] **Chuyển trạng thái:** history + `NotificationService` + `AuditLogger` cùng transaction
- [ ] **FE form/component:** RHF + `zodResolver`, `dialog.confirm()`, token Tailwind (không
      inline style/hex), gate bằng `can(perms, "resource:action")`
- [ ] **Hành vi đổi:** cập nhật feature spec + `## [Unreleased]` trong `CHANGELOG.md`

## Kiểm tra tay / ảnh chụp

<!-- Đổi UI: ảnh trước/sau. Đổi luồng: các bước tái hiện, tài khoản/vai trò dùng để thử. -->
