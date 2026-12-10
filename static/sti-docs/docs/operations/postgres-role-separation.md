# Runbook — Tách role Postgres theo môi trường

> Áp cho cluster Postgres dùng chung của `uat` / `production` trên VM data.
> Máy local KHÔNG dính (container riêng, chỉ có `ptsc_dev`) — không cần làm gì.
>
> **Máy chủ thật (đối chiếu 2026-09-29):** container `sti-postgres` trên `vm-data`, superuser `sti_db_admin`
> (luôn kèm `-h 127.0.0.1`, qua socket là peer auth trượt), role app `sti_uat_app` / `sti_prod_app`. Bản vá §1
> ĐÃ có sẵn ở đó từ lúc đội hạ tầng dựng cluster (mỗi DB một role app riêng). Script KHÔNG còn được mount vào
> `docker-entrypoint-initdb.d` ở đâu cả — chỉ chạy tay, và chỉ cần sau `DROP`/`CREATE SCHEMA` hoặc restore
> bằng `--no-owner` ([database-rebuild.md](database-rebuild.md)). Các «bẫy volume trống» ở §2 là của layout cũ.

## 1. Vá cái gì

Audit bảo mật 2026-07-28 (F2): `init-databases.sh` tạo các database với cùng
`OWNER ptsc`, và mọi `backend.env` dùng chung một user + một mật khẩu, chỉ khác
tên DB. Các container lại nằm chung network `ptsc_shared` và chung một container
Postgres.

Hệ quả: **đổi mỗi tên DB trong chuỗi kết nối của stage là có quyền owner trên
`ptsc_prod`** — đọc được `users` (email + `hashed_password` + PII nhân sự),
`audit_logs`, toàn bộ hồ sơ; owner nên DROP/ALTER/TRUNCATE được, không chỉ đọc.
Ứng dụng cũng chạy bằng chính role owner nên một lỗ SQL injection tương lai sẽ có
quyền DDL thay vì chỉ DML.

Sau khi vá:

| | Trước | Sau |
|---|---|---|
| Owner `ptsc_uat` / `ptsc_prod` | `ptsc` (cả hai) | `sti_uat_app` / `sti_prod_app` |
| `CONNECT` | mọi role (`PUBLIC`) | chỉ role của chính DB đó |
| User trong `DATABASE_URL` | `ptsc` (superuser) | role app của môi trường |
| Superuser (`ptsc` cũ · `sti_db_admin` trên máy chủ) | superuser **và** user của ứng dụng | chỉ superuser cho container (healthcheck, backup, chính script này) |

## 2. Áp lên cluster đang chạy

[`infra/postgres/init-databases.sh`](../../infra/postgres/init-databases.sh)
idempotent: chạy tự động khi volume trống, và chạy lại được trên cluster đã có
data. Chạy lại nhiều lần vô hại.

> **Bẫy khi dựng cluster MỚI (volume trống):** thiếu một trong hai biến
> `PTSC_*_APP_PASSWORD` thì script `exit 1` — nhưng lúc đó `PGDATA` đã init xong,
> nên entrypoint dừng giữa chừng và **lần khởi động sau Postgres coi volume là "đã
> init" và KHÔNG chạy lại `docker-entrypoint-initdb.d`**: các database không bao giờ
> được tạo, backend báo lỗi kết nối, và không có cách nào khác ngoài `docker compose
> down -v` (xoá sạch volume) rồi dựng lại.
> Cách tránh: kiểm hai biến mật khẩu đã có giá trị thật TRƯỚC khi `up -d postgres` lần đầu.
> Nếu đã lỡ dính: điền đủ hai mật khẩu rồi chạy tay bước 4
> (`docker exec -i ... bash -s < ...`) là dựng lại được, không cần xoá volume.

**Bước 0 — backup trước.** Xem [backup-restore-runbook.md](backup-restore-runbook.md).
Bước 4 có đổi quyền sở hữu object, cần đường lùi.

**Bước 1 — điền mật khẩu role app.** Đặt hai biến `PTSC_UAT_APP_PASSWORD` và
`PTSC_PROD_APP_PASSWORD` trong **env file của container Postgres trên VM data** (cùng
chỗ với `POSTGRES_USER`/`POSTGRES_PASSWORD` mà container đang đọc). Một container phục vụ
cả hai môi trường máy chủ nên hai giá trị này là **một bộ duy nhất**, không phải hai bản
sao phải giữ trùng nhau.

> ⚠️ **Đổi đường 2026-08-19.** Repo không còn `infra/environments/<env>/postgres.env.example`
> và `scripts/setup-env.sh` không sinh `postgres.env` nữa — Postgres đã tách sang VM data,
> dựng ngoài repo. Runbook cũ trỏ vào đường trong repo là đường CHẾT; hỏi đội hạ tầng đường
> env file thật trên VM data trước khi làm bước này.

```bash
openssl rand -hex 24
```

**Bước 2 — sửa `DATABASE_URL`.** Trong `infra/environments/<env>/backend.env`, đổi
user sang role app của chính môi trường đó và dùng đúng mật khẩu vừa đặt ở bước 1:

```
postgresql+asyncpg://sti_uat_app:<PTSC_UAT_APP_PASSWORD>@192.168.23.224:5432/ptsc_uat
```

⚠️ Từ 2026-08-19 repo không còn `check-env.sh` để chặn tự động — **phải tự soi**
`DATABASE_URL` không dùng superuser và không còn mật khẩu placeholder.

**Bước 3 — nạp env mới vào container Postgres.** Volume giữ nguyên; script trong
`docker-entrypoint-initdb.d` KHÔNG tự chạy lại trên volume đã có data, nên bước
này chỉ để container thấy hai biến mật khẩu mới.

```bash
docker compose -f infra/docker/uat/docker-compose.yml up -d postgres
```

**Bước 4 — chạy hardening.**

```bash
# trên vm-data; PGPASSWORD = mật khẩu sti_db_admin, hai mật khẩu app = ĐÚNG giá trị đang dùng
docker exec -i -e PGHOST=127.0.0.1 -e PGPASSWORD -e POSTGRES_USER=sti_db_admin \
  -e PTSC_UAT_APP_PASSWORD -e PTSC_PROD_APP_PASSWORD \
  sti-postgres bash -s < /opt/ptsc/db/init-databases.sh
```

Script chạy hai lượt: lượt 1 tạo role, chuyển owner database, khoá `CONNECT` chéo;
lượt 2 chuyển sở hữu bảng/sequence/view/type/function cũ sang role app để alembic
chạy bằng role app vẫn `ALTER` được.

**Bước 5 — restart backend từng môi trường** để nhận `DATABASE_URL` mới.

## 3. Kiểm chứng

Owner của từng database:

```bash
docker exec -e PGPASSWORD sti-postgres psql -U sti_db_admin -h 127.0.0.1 -d postgres -tAc "SELECT datname, pg_get_userbyid(datdba) FROM pg_database WHERE datname LIKE 'ptsc%' ORDER BY 1"
```

Kỳ vọng `ptsc_uat → sti_uat_app`, `ptsc_prod → sti_prod_app`.

Phép thử phủ định — đây mới là thứ chứng minh lỗ đã đóng:

```bash
docker exec -e PGPASSWORD="$PTSC_UAT_APP_PASSWORD" sti-postgres psql -U sti_uat_app -h 127.0.0.1 -d ptsc_prod -c 'SELECT 1'
```

Kỳ vọng: `FATAL: permission denied for database "ptsc_prod"`. Nếu lệnh này chạy
được thì bản vá **chưa** ăn.

Còn object nào sót lại thuộc superuser không:

```bash
docker exec -e PGPASSWORD sti-postgres psql -U sti_db_admin -h 127.0.0.1 -d ptsc_prod -tAc "SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind IN ('r','p','S','v','m') AND pg_get_userbyid(c.relowner) = 'sti_db_admin'"
```

Kỳ vọng `0`.

## 4. Lùi lại

Nếu backend không kết nối được sau bước 5, trả `DATABASE_URL` về superuser (`sti_db_admin`) và
mở lại `CONNECT` — superuser vẫn vào được mọi DB nên không cần đụng ownership:

```sql
GRANT CONNECT ON DATABASE ptsc_prod TO PUBLIC;
ALTER DATABASE ptsc_prod OWNER TO sti_db_admin;
```

Lưu ý đây là trạng thái TẠM: `DATABASE_URL` chạy bằng superuser xoá mất ranh giới
cách ly giữa hai môi trường, trả lại role app ngay khi hết sự cố.

## 5. Còn nợ

Bản vá này dừng ở mức tách role. Chưa làm, ghi lại để trả sau:

- **Role app vẫn là owner của schema** → SQL injection vẫn có quyền DDL. Muốn
  chặn thì tách role owner (chạy migration) khỏi role app (chỉ DML), thêm một
  `MIGRATION_DATABASE_URL` riêng.
- **Ba môi trường vẫn chung network `ptsc_shared` và chung một container
  Postgres.** Đã hết đường vào bằng credential, nhưng chưa có biên giới mạng.
  Tách network riêng từng env, hoặc dựng container Postgres riêng cho production.
