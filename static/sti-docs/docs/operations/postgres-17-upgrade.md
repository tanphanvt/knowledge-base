# Runbook: Nâng major version PostgreSQL (15.18 → 17)

> **HT-16 (2026-09-30).** Máy chủ (`sti-postgres`) đang chạy **15.18**; CI và local ghim cùng bản
> `postgres:15.18-bookworm` để migration `002+` không dùng nhầm tính năng 16/17 rồi nổ trên máy
> chủ. Nâng xong thì đổi CẢ ba chỗ trong cùng MR: `.gitlab-ci.yml`, `.gitlab/ci/quality.yml`,
> `infra/docker/local/docker-compose.yml` (+ AGENTS.md mục Stack). Việc nâng được theo dõi
> ở [go-live checklist](go-live-checklist.md).

> **Cập nhật 2026-08-19.** Bộ `scripts/deploy/` cũ đã gỡ. Backup/restore nay dùng
> [`scripts/ci/backup-db.sh`](../../scripts/ci/backup-db.sh) và
> [`scripts/ci/restore-db.sh`](../../scripts/ci/restore-db.sh), chạy **trên VM data**
> — xem [backup-restore-runbook.md](backup-restore-runbook.md).

> **KHÔNG reuse data directory giữa 2 major version.** Server nội bộ chạy 1 container
> Postgres shared 2 DB (`ptsc_uat`/`ptsc_prod`) — nâng là nâng cả hai cùng lúc.
> Đường đi an toàn duy nhất: dump ở major cũ → restore vào volume MỚI của major mới.

## Trước khi bắt đầu

- Chốt cửa sổ bảo trì (cả 3 env cùng downtime).
- Đọc release notes major đích: mục **Migration / Incompatibilities**.
- Kiểm tra extension đang dùng (`pg_trgm`) có sẵn ở image major mới.

## Các bước

1. **Backup cả 2 DB.** Chạy `backup-db.sh <env> truoc-nang-major` cho từng env
   (hoặc `pg_dump -Fc` tay). Xác minh dump đọc được: `pg_restore --list <file.dump> | head`.
   Chi tiết: [backup-restore-runbook](backup-restore-runbook.md).
2. **Dừng backend mọi env** để không còn ghi mới:
   `docker compose -f infra/docker/<env>/docker-compose.yml stop backend`.
3. **Đổi image Postgres** trong `infra/docker/*/docker-compose.yml` **+ volume MỚI**
   (đừng mount volume cũ vào major mới — server sẽ từ chối khởi động).
4. `docker compose up -d postgres` (major mới) → [`init-databases.sh`](../../infra/postgres/init-databases.sh)
   tạo 2 DB rỗng.
5. **Restore từng DB** bằng `restore-db.sh`:
   `restore-db.sh <env> <file.dump> --confirm` (production cần thêm
   `CONFIRM_PRODUCTION_RESTORE=1`).
6. `alembic upgrade head` từng env (no-op nếu dump đã đủ schema) → start backend →
   `curl /health` + login smoke + thử 1 luồng ghi (nộp ý tưởng nháp).
7. **Giữ volume major cũ ≥ 2 tuần** rồi mới xoá — đó là đường lui duy nhất.

## Rollback

Chưa xoá volume cũ thì rollback = trỏ compose về image/volume cũ rồi `up -d`.
Sau khi đã ghi dữ liệu mới trên major mới, rollback phải dump ngược — coi như một
lần nâng cấp nữa, không phải "bấm lùi".
