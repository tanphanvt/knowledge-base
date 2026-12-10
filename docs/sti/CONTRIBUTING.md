# Đóng góp vào PTSC STI

Cài đặt và lệnh `make` nằm ở [README.md](./README.md); quy tắc viết code, anti-pattern và checklist
theo loại thay đổi nằm ở [docs/code-standards.md](./docs/code-standards.md) (§10). File này chỉ là
đường đi từ nhánh làm việc tới lúc merge.

## Nhánh

`nhánh làm việc → dev → stage → main` — nhánh = môi trường, chi tiết ở §12 của
[docs/code-standards.md](./docs/code-standards.md). Tách nhánh từ `dev`, mở MR vào `dev`.
`promotion_guard` chặn mọi MR đi tắt.

## Trước khi mở MR

```bash
make lint && make typecheck && make typecheck-be && make test && make audit
```

- `make hooks` (tuỳ chọn, một lần): hook pre-push chạy `make lint` + `make typecheck` (~6s).
  Phần còn lại vẫn là việc của CI.
- Đổi contract BE (schema, endpoint, mã lỗi): chạy `pnpm gen:api` trong `frontend/` khi backend
  đang chạy ở :8000, rồi commit `frontend/src/types/api.gen.ts` cùng MR — job `api_types_fresh`
  đỏ nếu lệch. Thêm/bỏ mã lỗi thì sửa luôn [`docs/error-codes.md`](./docs/error-codes.md) —
  `tests/test_error_codes_catalog.py` đỏ nếu lệch.
- Endpoint mới cần docstring: nó thành mô tả trong Swagger (`http://localhost:8000/docs`, tắt ở
  production), và `backend/tests/test_openapi_contract.py` đỏ khi thiếu.
- E2E: `make e2e-db` (DB riêng `ptsc_e2e`) rồi `pnpm e2e` — xem
  [tests/e2e/README.md](./tests/e2e/README.md).

## Commit

Conventional Commits có scope, viết tiếng Việt và nói VÌ SAO, không chỉ đổi gì:
`feat(admin): …`, `fix(tasks): …`, `test(e2e): …`, `docs(rbac): …`, `chore(seed): …`. Thay đổi
hành vi thì thêm một dòng vào `## [Unreleased]` của [CHANGELOG.md](./CHANGELOG.md).

## Merge request

Template mặc định tự điền mô tả và checklist; tick phần đúng với thay đổi của mình. CI phải xanh
trước khi review. Người review bấm merge.

## Báo lỗi, đề xuất

Mở issue bằng template `Bug` hoặc `Feature`. Lỗi «Lỗi hệ thống» trên màn hình có kèm mã yêu cầu
(`request_id`): dán mã đó vào issue, nó là chìa khoá tra log. Không dán mật khẩu, token hay dữ liệu
cá nhân.
