# Runbook — Xoá & tạo lại Database

> ⚠️ **Thao tác PHÁ HUỶ, KHÔNG hoàn tác.** Toàn bộ dữ liệu trong schema `public` của database đích sẽ bị xoá.
> Đọc hết trước khi chạy. **Production giữ data thật từ 2026-09-24** (316 tài khoản, mật khẩu và mốc đăng nhập thật) — reset production
> là quyết định của chủ dự án, không phải bước sửa lỗi thường ngày.

Đây là quy trình **DUY NHẤT** dựng database trên máy chủ; tài liệu khác ([deployment-plan.md](../deployment-plan.md),
[backend/README.md](../../backend/README.md), [backup-restore-runbook.md](backup-restore-runbook.md)) chỉ liên kết về đây. Hai ca:

- **Ca A — Dựng lại DB rỗng** ([§6](#6-ca-a--dựng-lại-db-rỗng)): xoá schema → `alembic upgrade head` → seed. Dùng cho bootstrap lần đầu và reset.
- **Ca B — Khôi phục từ dump** ([§9](#9-ca-b--khôi-phục-từ-dump)): KHÔNG migrate, KHÔNG seed — dump đã có đủ schema lẫn data.

Máy dev (Docker local) đi đường khác, đơn giản hơn nhiều: [§8](#8-reset-db-local-docker).

> ⛔ **Không bao giờ chạy `scripts/seed.py --profile …` trên DB đang có data.** Phần RBAC đã hợp nhất theo
> khoá từ KT-12 ([sổ nợ](../tech-debt.md)) nên không còn gỡ tư cách admin hay ô của vai trò tuỳ chỉnh, nhưng
> các seeder nghiệp vụ đi kèm profile chưa ai kiểm cho DB có người dùng. Seed chỉ chạy ngay sau
> [§6.2](#62-bước-2--chạy-migration), trên schema vừa dựng. Riêng `--reset-rbac-defaults` là lệnh độc lập,
> dùng được trên DB đang chạy ([deployment-plan §F.3.1](../deployment-plan.md#f31-seed-rbac-hợp-nhất-không-revoke--gỡ-quyền-phải-đi-đường-riêng)).

---

## 1. Khi nào dùng

- Schema **drift** so với code (bảng/cột thừa từ refactor cũ).
- Cần một **slate sạch** trên UAT để test lại từ đầu với seed mới.
- Seed cũ hỏng / dữ liệu demo lộn xộn không gỡ thủ công được.

**KHÔNG dùng** khi chỉ cần sửa lệch nhỏ — viết một Alembic migration mới thay vì wipe toàn bộ.

**Baseline `001` đã FREEZE từ 2026-10-15** (mốc + sha256 ở
[`BASELINE_FREEZE`](../../backend/alembic/BASELINE_FREEZE)): mọi thay đổi schema từ đó đi bằng migration
`002+`, và `alembic upgrade head` đưa DB đang chạy lên mà không cần reset. Trước mốc đó thay đổi schema được
fold thẳng vào `001`. DB đã ở revision `001` không tự nhận bản fold, vì alembic không chạy lại `001`, nên
UAT/prod nhận bằng reset theo runbook này (lần cuối 2026-10-08) hoặc SQL áp riêng. Mục dưới đây giữ lại
làm mẫu cho trường hợp phải vá DDL ngoài migration.

**Chốt cho SQL áp riêng hai fold ghế Trưởng (KT-23 + KT-26).** Mẫu đã chạy cho KT-23 chỉ soi ghế Đơn vị và
không xét `account_status` — đừng chép nguyên. Hàm mới siết cả Luật 1: Ban/Phòng có Trưởng đang chờ duyệt
hay bị khoá sẽ làm MỌI lần ghi chạm Bộ phận đó nổ `23514` lúc COMMIT. Vì thế:

1. **Deploy code mới TRƯỚC, rồi mới áp SQL.** Code mới chặn sẵn ở service (422) những lần ghi làm lệch hai
   luật: chuyển đơn vị hay khoá tài khoản một Trưởng, seed gỡ ghế Trưởng Đơn vị của người đã rời đi. Code
   cũ chạy trên trigger mới thì chính những lần ghi đó lọt qua service, tới COMMIT mới nổ `23514`.

2. Trước giờ áp (chỉ đọc), chạy đúng mệnh đề của hàm mới trên MỌI Bộ phận (không lọc theo dòng vừa đổi).
   Phải ra 0 dòng; ra dòng nào thì sửa dữ liệu (xếp lại Trưởng hợp lệ hoặc duyệt tài khoản) rồi mới áp.

   ```sql
   SELECT d.code, g.group_type_code, h.open_seats, h.valid_seats
     FROM departments d
     JOIN groups g ON g.id = d.id
    CROSS JOIN LATERAL (
           SELECT count(*) AS open_seats,
                  count(*) FILTER (
                      WHERE u.deleted_at IS NULL AND u.is_active
                        AND u.account_status = 'active' AND u.department_id = d.id
                  ) AS valid_seats
             FROM user_group_roles s
             JOIN group_roles gr ON gr.id = s.group_role_id
             JOIN users u ON u.id = s.user_id
            WHERE s.group_id = d.id AND gr.code = 'HEAD' AND s.is_active
          ) h
    WHERE g.deleted_at IS NULL
      AND ((g.group_type_code IN ('FUNCTIONAL_DEPT', 'TEAM') AND h.valid_seats <> 1)
        OR (g.group_type_code = 'SUBSIDIARY' AND h.valid_seats <> h.open_seats));
   ```

3. Áp trong MỘT transaction. Mở đầu bằng chính chốt ở bước 2 dưới dạng khối `DO … RAISE`: dữ liệu có thể
   đã đổi từ lúc kiểm, lệch thì cả transaction lùi chứ không áp nửa vời. Sau đó
   `CREATE OR REPLACE FUNCTION validate_department_seat_integrity()` chép nguyên văn từ `001`, rồi DROP/CREATE
   `ck_department_seat_integrity_users` (thêm `account_status` vào `UPDATE OF`) TRƯỚC
   `ck_department_seat_integrity_groups` (WHEN có `SUBSIDIARY`) — cùng thứ tự app đọc bảng. Hai trigger tạo
   lại phải giữ `DEFERRABLE INITIALLY DEFERRED` như `001`: thiếu thì trigger bắn ngay giữa transaction của
   app, trước khi app kịp ghi đủ các bảng.

   ```sql
   BEGIN;
   SET LOCAL lock_timeout = '5s';  -- vướng khoá thì hỏng và lùi, không treo
   DO $$
   DECLARE lech text;
   BEGIN
     SELECT string_agg(d.code, ', ' ORDER BY d.code) INTO lech
       FROM departments d
       JOIN groups g ON g.id = d.id
      CROSS JOIN LATERAL (
             SELECT count(*) AS open_seats,
                    count(*) FILTER (
                        WHERE u.deleted_at IS NULL AND u.is_active
                          AND u.account_status = 'active' AND u.department_id = d.id
                    ) AS valid_seats
               FROM user_group_roles s
               JOIN group_roles gr ON gr.id = s.group_role_id
               JOIN users u ON u.id = s.user_id
              WHERE s.group_id = d.id AND gr.code = 'HEAD' AND s.is_active
            ) h
      WHERE g.deleted_at IS NULL
        AND ((g.group_type_code IN ('FUNCTIONAL_DEPT', 'TEAM') AND h.valid_seats <> 1)
          OR (g.group_type_code = 'SUBSIDIARY' AND h.valid_seats <> h.open_seats));
     IF lech IS NOT NULL THEN
       RAISE EXCEPTION 'Ghế Trưởng lệch luật mới, chưa áp: %', lech;
     END IF;
   END $$;
   -- CREATE OR REPLACE FUNCTION validate_department_seat_integrity() … nguyên văn từ 001
   -- DROP TRIGGER ck_department_seat_integrity_users ON users;   CREATE CONSTRAINT TRIGGER … từ 001
   -- DROP TRIGGER ck_department_seat_integrity_groups ON groups; CREATE CONSTRAINT TRIGGER … từ 001
   COMMIT;
   ```

4. Sau khi áp, câu kiểm luôn ra ĐÚNG MỘT dòng — trigger nào thiếu thì cột của nó ra `false` chứ không làm mất
   dòng — và cả năm cột phải `true`. Cột cuối đếm đủ bốn trigger ghế Trưởng và cả bốn còn hoãn tới COMMIT.

   ```sql
   SELECT position('SUBSIDIARY' IN f.def) > 0     AS ham_kt23,
          position('account_status' IN f.def) > 0 AS ham_kt26,
          coalesce((SELECT position('account_status' IN pg_get_triggerdef(t.oid)) > 0
                      FROM pg_trigger t
                     WHERE t.tgname = 'ck_department_seat_integrity_users'
                       AND t.tgrelid = 'users'::regclass), false) AS trigger_users,
          coalesce((SELECT position('SUBSIDIARY' IN pg_get_triggerdef(t.oid)) > 0
                      FROM pg_trigger t
                     WHERE t.tgname = 'ck_department_seat_integrity_groups'
                       AND t.tgrelid = 'groups'::regclass), false) AS trigger_groups,
          (SELECT count(*) = 4 AND bool_and(t.tgdeferrable AND t.tginitdeferred)
             FROM pg_trigger t
            WHERE t.tgname LIKE 'ck\_department\_seat\_integrity\_%') AS bon_trigger_hoan
     FROM (SELECT pg_get_functiondef('validate_department_seat_integrity()'::regprocedure) AS def) f;
   ```

---

## 2. Nguyên tắc an toàn — hai database dùng CHUNG một container

Rủi ro lớn nhất của runbook này: **một container `sti-postgres` trên `vm-data` phục vụ cả UAT lẫn production**.
Gõ nhầm tên database là xoá nhầm môi trường.

| Database | Role app (owner) | Backend chạy ở | Container backend |
|---|---|---|---|
| `ptsc_uat` | `sti_uat_app` | `vm-stage` (192.168.23.222) | `ptsc_uat_backend` |
| `ptsc_prod` | `sti_prod_app` | `vm-prod` (192.168.23.223) | `ptsc_production_backend` |

Postgres: container `sti-postgres` (image `postgres:15.18-bookworm`) trên `vm-data` (192.168.23.224). Superuser là
**`sti_db_admin`** (gạch DƯỚI — khác tài khoản SSH `sti-admin-01`). Host không có `psql`: mọi lệnh đi qua `docker exec`,
và luôn kèm `-h 127.0.0.1` — qua unix socket thì `sti_db_admin` rơi vào peer auth và bị từ chối.

⚠️ **Khoá `CONNECT` chéo KHÔNG cứu bạn ở đây.** [Role separation](postgres-role-separation.md) chặn `sti_uat_app` mở
`ptsc_prod`, nhưng lệnh xoá trong runbook chạy bằng **superuser** — superuser vào được mọi DB. Lớp bảo vệ duy nhất là
[§4 pre-flight](#4-pre-flight-read-only--bắt-buộc).

**Đính kèm không nằm trong Postgres.** File thật ở object storage (AIStor, [ADR-0013](../adr/0013-minio-self-host-storage.md));
runbook này không đụng tới. Sau Ca A, bảng `attachments` rỗng nhưng object trong bucket vẫn còn (rác mồ côi) — dọn riêng nếu cần.

---

## 3. Yêu cầu

- SSH vào `vm-data` và VM ứng dụng của env đích (`vm-stage` / `vm-prod`) — alias ở
  [migrate-github-sang-gitlab-FINAL.md](migrate-github-sang-gitlab-FINAL.md) Phụ lục E.
- Mật khẩu `sti_db_admin`: nạp vào biến `PGPASSWORD` của shell trên `vm-data` — từ `/etc/ptsc/backup.env` nếu đã cài
  cron backup, không thì `read -rs PGPASSWORD; export PGPASSWORD` (không ghi ra file, không gõ vào dòng lệnh).
- Backend của env đích **đang chạy** image của commit muốn dựng: migrate và seed chạy bằng `docker exec` vào chính
  container đó (image đã chứa `alembic/`, `scripts/` và `DATABASE_URL` qua `env_file`). Deploy KHÔNG tự chạy migration.

---

## 4. Pre-flight (read-only) — BẮT BUỘC

Trên `vm-data`. Đặt biến rồi kiểm tra — đừng gõ tên DB trực tiếp vào lệnh xoá:

```bash
export TARGET_DB=ptsc_uat        # ptsc_uat | ptsc_prod
export APP_ROLE=sti_uat_app      # sti_uat_app | sti_prod_app  ← PHẢI khớp TARGET_DB
q() { docker exec -i -e PGPASSWORD sti-postgres psql -U sti_db_admin -h 127.0.0.1 -v ON_ERROR_STOP=1 "$@"; }
```

```bash
# 1) Đúng version, đang ở revision nào
q -d "$TARGET_DB" -tAc "select version();"
q -d "$TARGET_DB" -tAc "select version_num from alembic_version;"

# 2) XÁC NHẬN ĐANG Ở ĐÚNG DB — đọc to kết quả trước khi đi tiếp
q -d "$TARGET_DB" -tAc "select current_database();"

# 3) Sắp xoá bao nhiêu thứ — số tài khoản là con số đáng nhìn nhất
q -d "$TARGET_DB" -tAc "select count(*) from pg_tables where schemaname='public';"
q -d "$TARGET_DB" -tAc "select count(*) from users where deleted_at is null;"

# 4) Owner của database (kỳ vọng đúng APP_ROLE)
q -d postgres -tAc "select datname, pg_get_userbyid(datdba) from pg_database where datname like 'ptsc%' order by 1;"
```

> ⚠️ Nếu bước 2 in ra **`ptsc_prod`** mà bạn định reset UAT → **DỪNG LẠI**, sửa `TARGET_DB`.

---

## 5. Backup trước khi xoá

**Bắt buộc**, kể cả UAT. Trên `vm-data` chưa có `backup-db.sh` (cron backup chưa cài — HT-14 ở [sổ nợ](../tech-debt.md)),
nên dump thẳng:

```bash
install -d -m 700 /var/tmp/ptsc-backups
DUMP="/var/tmp/ptsc-backups/${TARGET_DB}-truoc-reset-$(date +%Y%m%d-%H%M).dump"
docker exec -e PGPASSWORD sti-postgres pg_dump -U sti_db_admin -h 127.0.0.1 -Fc -d "$TARGET_DB" > "$DUMP"
chmod 600 "$DUMP"
docker exec -i sti-postgres pg_restore -l < "$DUMP" | head -5   # đọc được mục lục = dump dùng được
```

Dump `-Fc` lấy bằng superuser, KHÔNG `--no-owner` — đúng khuôn mà [Ca B](#9-ca-b--khôi-phục-từ-dump) khôi phục được.

---

## 6. Ca A — Dựng lại DB rỗng

### 6.1 Bước 1 — Báo người dùng, cắt kết nối, xoá schema `public`

Backend giữ connection pool → `DROP SCHEMA` sẽ treo nếu còn kết nối. Cắt hết kết nối vào DB đích rồi xoá **trong cùng
một phiên** (trên `vm-data`):

```bash
q -d "$TARGET_DB" -v app="$APP_ROLE" <<'SQL'
SELECT pg_terminate_backend(pid) FROM pg_stat_activity
 WHERE datname = current_database() AND pid <> pg_backend_pid();
BEGIN;
DROP SCHEMA public CASCADE;
CREATE SCHEMA public;
GRANT ALL ON SCHEMA public TO :"app";
COMMIT;
SQL

q -d "$TARGET_DB" -tAc "select count(*) from pg_tables where schemaname='public';"   # kỳ vọng 0
```

`GRANT ALL … TO <role app>` là bắt buộc: schema vừa tạo thuộc superuser, thiếu quyền `CREATE` thì alembic (chạy bằng role
app) báo `permission denied for schema public`. Dùng `DROP SCHEMA` chứ không `DROP DATABASE` — cái sau xoá luôn owner và
khoá `CONNECT` chéo của database. Ca A **không** cần chạy [`init-databases.sh`](../../infra/postgres/init-databases.sh):
`GRANT` ở trên đã đủ và mọi bảng alembic tạo ra đều thuộc role app.

### 6.2 Bước 2 — Chạy migration

Trên VM ứng dụng của env đích:

```bash
ssh vm-stage 'docker exec ptsc_uat_backend alembic upgrade head'            # UAT
ssh vm-prod  'docker exec ptsc_production_backend alembic upgrade head'     # production
```

Kỳ vọng `Running upgrade  -> 001, …` rồi các `002+` (nếu có) và exit 0.

### 6.3 Bước 3 — Seed (chỉ trên schema VỪA dựng ở bước 2)

Profile **`init`** là profile duy nhất dựng được DB rỗng: dữ liệu nền + 316 tài khoản theo danh bạ + cây tổ chức + hội
đồng, **0 hồ sơ nghiệp vụ**.

> **Vì sao không `baseline`:** baseline commit toàn bộ Bộ phận mà không có user nào, trigger
> `ck_department_seat_integrity_*` (mỗi Ban/Phòng còn sống phải có đúng MỘT ghế Trưởng do người thuộc chính nó giữ)
> nổ `23514 Invalid department leader integrity` ([orchestrator.py](../../backend/scripts/seeders/orchestrator.py)).
> `--profile demo` bơm hồ sơ giả — chỉ dùng cho QA, và bị cấm tuyệt đối trên production.
> `--profile showcase` (hồ sơ trình diễn cho buổi trình bày lãnh đạo) chạy CHỒNG lên UAT đã `init`, đi qua
> service, không đụng RBAC, không tự hoàn tác. Mốc thời gian tính lùi từ ngày chạy, nên chạy trước buổi họp
> một ngày. Không chạy trên production.

**UAT** — mọi tài khoản dùng mật khẩu demo `password123`:

```bash
ssh vm-stage 'docker exec ptsc_uat_backend python -u scripts/seed.py --profile init'
```

**Production** — guard từ chối `init` vì mật khẩu demo dùng chung; mở đúng một cửa bằng **ba** biến. Chạy `ssh -t` rồi gõ
lệnh trong phiên đó, để mật khẩu không nằm trong lịch sử shell của máy trạm:

```bash
ssh -t vm-prod
read -rs PTSC_SEED_PASSWORD; export PTSC_SEED_PASSWORD           # ≥ 12 ký tự, dùng chung cho 316 tài khoản
read -rs INITIAL_ADMIN_PASSWORD; export INITIAL_ADMIN_PASSWORD   # ≥ 12 ký tự, RIÊNG cho admin
docker exec -e PTSC_ALLOW_INIT_SEED_PROD=1 -e PTSC_SEED_PASSWORD -e INITIAL_ADMIN_PASSWORD \
  ptsc_production_backend python -u scripts/seed.py --profile init
```

Admin lấy email từ `INITIAL_ADMIN_EMAIL` trong `backend.env` (mặc định `admin@ptsc.com.vn`). Không đặt
`INITIAL_ADMIN_PASSWORD` thì admin dùng chung mật khẩu với mọi người — ai biết mật khẩu chung cũng có toàn quyền hệ thống.

> ⚠️ `PTSC_SEED_PASSWORD` là mật khẩu **dùng chung** của 316 tài khoản tới khi từng người tự đổi, mà menu «Đổi mật khẩu»
> đã ẩn và «Quên mật khẩu» cần `EMAIL_MODE≠off`. Thứ tự bắt buộc: bật email → bắt đổi mật khẩu → mới mở cho người dùng
> thật. Muốn reset production mà **giữ mật khẩu cũ** thì phải xuất `email → hashed_password, last_login_at` TRƯỚC bước 1
> và chép lại theo email trong một transaction sau bước 3 — không có script sẵn, lên kế hoạch riêng.

### 6.4 Bước 4 — Verify & khởi động lại backend

Trên `vm-data`:

```bash
q -d "$TARGET_DB" -tAc "select 'alembic=' || version_num from alembic_version;"
q -d "$TARGET_DB" -A -F $'\t' -c "
select 'departments' t, count(*) n from departments where deleted_at is null
union all select 'domains', count(*) from domains where deleted_at is null
union all select 'users(active)', count(*) from users where deleted_at is null
union all select 'proposals', count(*) from proposals where deleted_at is null
order by t;"

# Có admin không? (RBAC v7: vai trò hệ thống nằm ở bảng nối, không phải cột trên users)
q -d "$TARGET_DB" -tAc "select u.email from users u
   join user_system_roles usr on usr.user_id = u.id
   join system_roles sr on sr.id = usr.system_role_id
  where sr.code = 'admin' and u.deleted_at is null;"
```

Rồi khởi động lại backend để scheduler và cache chạy trên schema mới (`/health` phải trả `200`; `503` = không nối được DB):

```bash
ssh vm-stage 'docker restart ptsc_uat_backend && sleep 5 && curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:18000/health'
```

> Con số kỳ vọng đổi theo seed từng đợt — **đừng chốt số tuyệt đối vào runbook**. Cách chắc ăn: chạy
> `make reset-db ENV=local` trên máy dev cùng commit rồi so số.

---

## 7. An toàn theo môi trường & gotchas

### 7.1 Chọn nhầm database là mất môi trường khác

Hai DB nằm chung container và lệnh xoá chạy bằng superuser ([§2](#2-nguyên-tắc-an-toàn--hai-database-dùng-chung-một-container)).
`TARGET_DB` phải khớp `APP_ROLE` và VM ứng dụng; [§4](#4-pre-flight-read-only--bắt-buộc) bước 2 là chốt chặn cuối. Với
**production**, thêm một người thứ hai đọc lại lệnh trước khi Enter.

### 7.2 Owner schema `public` sau khi tạo lại

`CREATE SCHEMA public` bằng superuser → schema thuộc superuser → alembic (role app) báo `permission denied for schema public`
nếu quên `GRANT` ở [§6.1](#61-bước-1--báo-người-dùng-cắt-kết-nối-xoá-schema-public). Chi tiết mô hình role:
[postgres-role-separation.md](postgres-role-separation.md).

### 7.3 `JWT_SECRET_KEY` bị validator chặn

[app/core/config.py](../../backend/app/core/config.py) từ chối secret yếu/placeholder ở **mọi env trừ `test`** → import
`settings` crash trước khi migrate/seed kịp chạy. Chạy qua `docker exec` thì biến này đã có sẵn trong container nên không
vướng; chỉ gặp khi chạy alembic/seed **ngoài container** — khi đó truyền `JWT_SECRET_KEY="$(openssl rand -hex 32)"`
throwaway qua OS env, đừng sửa file env.

### 7.4 Seed & môi trường

Guard ở [orchestrator.py](../../backend/scripts/seeders/orchestrator.py) khi `ENVIRONMENT=production`: `init` chỉ mở
với `PTSC_ALLOW_INIT_SEED_PROD=1` + `PTSC_SEED_PASSWORD` thật; `baseline` cần `PTSC_ALLOW_BASELINE_SEED_PROD=1` và KHÔNG
dựng được DB rỗng; `demo` cấm tuyệt đối. Đừng đặt `ENVIRONMENT=development` để "lách" trên DB thật.

### 7.5 OS env override > file env

Pydantic-settings ưu tiên **OS env > `.env` file**. Vì vậy `-e VAR=…` ở `docker exec` đủ để override `backend.env` —
**không cần sửa file**, tránh lỡ commit nhầm.

---

## 8. Reset DB local (Docker)

Trên máy dev — đơn giản hơn nhiều, dùng Makefile từ repo root:

```bash
make reset-db ENV=local                      # downgrade base → upgrade head → seed (profile init)
make reset-db ENV=local SEED_PROFILE=demo    # như trên + hồ sơ Ý tưởng/Nhiệm vụ dummy cho QA/e2e
```

Hard recreate khi schema drift nặng / cần sạch tuyệt đối:

```bash
make up
docker exec ptsc_postgres psql -U ptsc -d postgres -v ON_ERROR_STOP=1 \
  -c "DROP DATABASE IF EXISTS ptsc_dev WITH (FORCE);" \
  -c "CREATE DATABASE ptsc_dev OWNER ptsc;"
make db-init ENV=local       # migrate + seed
```

Chi tiết & checklist squash: [backend/README.md](../../backend/README.md).

---

## 9. Ca B — Khôi phục từ dump

Quy trình đầy đủ (chọn file, `restore-db.sh`, biến xác nhận production, kiểm chứng) ở
[backup-restore-runbook.md §4](backup-restore-runbook.md). Ba điều khác hẳn Ca A:

- **Không** `alembic upgrade head`, **không** seed — dump đã mang schema lẫn data (seed đè lên là KT-12).
- Dump phải lấy bằng superuser, KHÔNG `--no-owner` (khuôn ở [§5](#5-backup-trước-khi-xoá)); khi đó `pg_restore` giữ owner
  `sti_*_app` và **không** cần chạy [`init-databases.sh`](../../infra/postgres/init-databases.sh).
- Restore để lùi một bản deploy hỏng thì phải lùi cả image, không thì code mới chạy trên schema cũ.

Diễn tập định kỳ: [`scripts/ops/restore-drill.sh`](../../scripts/ops/restore-drill.sh).

---

## Phụ lục — Ghi chú: env file vs DB thật

`infra/environments/<env>/backend.env` trên **máy dev** (gitignored — `make env` sinh ra) ghi `DATABASE_URL=…@localhost:5432/ptsc_dev`,
đúng cho local Docker. Trên **máy chủ**, file thật nằm ở `/opt/evolution-ptsc/infra/environments/<env>/backend.env` của VM ứng
dụng và trỏ tới `sti_<env>_app@192.168.23.224:5432/ptsc_<env>` (mẫu: `infra/environments/{uat,production}/backend.env.example`).
Hai file trùng tên nhưng khác nội dung — đừng copy file từ máy dev lên.
