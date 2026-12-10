# Runbook: soi truy vấn chậm trên Postgres máy chủ

> 1 trang. Bật `pg_stat_statements` + slow query log trên `sti-postgres`, và đo cái giá của
> `pool_pre_ping` trước khi ai đó đề nghị tắt nó. k6 nightly ([`perf/k6/`](../../perf/k6/)) chỉ đo
> stack dựng tại chỗ trong CI. Muốn biết query nào đắt với dữ liệu và tải THẬT thì phải đo ở đây.

## 1. Vì sao cần cửa sổ bảo trì

`pg_stat_statements` phải nằm trong `shared_preload_libraries`, mà tham số này chỉ có hiệu lực sau
khi **restart** server. `sti-postgres` trên `vm-data` phục vụ CẢ `ptsc_uat` lẫn `ptsc_prod`
([database-rebuild.md §2](database-rebuild.md#2-nguyên-tắc-an-toàn--hai-database-dùng-chung-một-container)),
nên restart nghĩa là cả hai môi trường mất DB vài giây. Chọn giờ vắng và báo trước.

Backend tự nối lại sau restart nhờ `pool_pre_ping=True` (`backend/app/db/session.py`). Request
đang chạy đúng lúc restart sẽ hỏng 500. Request tới sau thì không bị gì.

Nếu PITR được duyệt, gộp
`archive_mode = on` vào CÙNG cửa sổ: tham số đó cũng đòi restart.

## 2. Bật

Trên `vm-data`, `PGPASSWORD` của `sti_db_admin` nạp như [database-rebuild.md §3](database-rebuild.md#3-yêu-cầu).

```bash
q() { docker exec -i -e PGPASSWORD sti-postgres psql -U sti_db_admin -h 127.0.0.1 -v ON_ERROR_STOP=1 "$@"; }

# 0. Backup trước: restart không làm mất dữ liệu, nhưng cluster này dùng chung nên cứ backup
#    trước mọi việc (backup-restore-runbook.md §3).
/opt/ptsc/scripts/backup-db.sh production truoc-pg-stat-statements

# 1. Xem giá trị hiện có. Khác rỗng thì NỐI THÊM vào danh sách, đừng ghi đè.
q -d postgres -c "SHOW shared_preload_libraries;"

# 2. Ghi vào postgresql.auto.conf trong volume dữ liệu, nên vẫn còn sau khi tạo lại container.
q -d postgres -c "ALTER SYSTEM SET shared_preload_libraries = 'pg_stat_statements';"
# Slow log: chỉ cần reload, nhưng đặt chung một lượt cho gọn.
q -d postgres -c "ALTER SYSTEM SET log_min_duration_statement = '500ms';"
# ⚠️ BẮT BUỘC đi cùng dòng trên. asyncpg gửi mọi giá trị dưới dạng tham số bind, mà mặc định
# Postgres in tham số bind ra log («DETAIL: parameters: $1 = '…'»). Không có dòng này thì
# email, họ tên và nội dung hồ sơ đi thẳng vào log của container.
q -d postgres -c "ALTER SYSTEM SET log_parameter_max_length = 0;"

# 3. Restart trong cửa sổ đã báo.
docker restart sti-postgres
until docker exec sti-postgres pg_isready -h 127.0.0.1 -U sti_db_admin; do sleep 1; done

# 4. Tạo view ở DB `postgres`, KHÔNG tạo trong ptsc_uat/ptsc_prod. Số liệu vẫn gom chung cả
# cluster (cột dbid), và schema app không có thêm object nào mà migration không biết.
q -d postgres -c "CREATE EXTENSION IF NOT EXISTS pg_stat_statements;"
q -d postgres -c "SHOW shared_preload_libraries; SHOW log_min_duration_statement; SHOW log_parameter_max_length;"
```

Kiểm sau khi bật: mở một trang danh sách trên production, rồi chạy câu ở §3. Phải thấy dòng có
`datname = ptsc_prod`. Câu trong `pg_stat_statements` đã được chuẩn hoá (hằng số thay bằng `$1`),
nên không mang dữ liệu người dùng.

## 3. Đọc

```bash
q -d postgres -c "
SELECT d.datname, s.calls,
       round(s.total_exec_time) AS total_ms,
       round(s.mean_exec_time::numeric, 1) AS mean_ms,
       s.rows, left(regexp_replace(s.query, '\s+', ' ', 'g'), 120) AS query
FROM pg_stat_statements s JOIN pg_database d ON d.oid = s.dbid
WHERE d.datname = 'ptsc_prod'
ORDER BY s.total_exec_time DESC LIMIT 20;"
```

- Xếp theo `total_exec_time` để thấy query tốn nhiều thời gian máy nhất. Xếp theo `mean_exec_time`
  để thấy query chậm nhất mỗi lần chạy. Hai danh sách thường khác nhau.
- Muốn so trước và sau một lần deploy thì chạy `SELECT pg_stat_statements_reset();` ngay sau
  deploy, chờ một ngày làm việc rồi đọc lại.
- Đối chiếu ngược về endpoint bằng access log: Kibana gom `event.duration` theo `http.route`
  ([elk-logging.md §3b](elk-logging.md)).
- Slow log (≥ 500 ms) xem bằng `docker logs sti-postgres --since 24h | grep 'duration:'`.

## 4. Đo `pool_pre_ping` trước khi bàn chuyện tắt

`pool_pre_ping=True` gửi thêm một vòng ping từ VM ứng dụng sang `vm-data` mỗi lần mượn kết nối
từ pool, tức gần như mỗi request một lần. Đổi lại, backend tự hồi phục sau restart Postgres (§1)
hay sau khi firewall cắt kết nối nằm im lâu. Chỉ bàn chuyện tắt khi số đo cho thấy ping chiếm phần
đáng kể của thời gian request:

```bash
# Chạy trong container backend production. DSN đọc từ env bên trong container, không in ra.
docker exec -i ptsc_production_backend python - <<'EOF'
import asyncio, os, statistics, time
import asyncpg

async def main():
    conn = await asyncpg.connect(os.environ["DATABASE_URL"].replace("+asyncpg", ""))
    samples = []
    for _ in range(200):
        t = time.perf_counter()
        await conn.execute("SELECT 1")
        samples.append((time.perf_counter() - t) * 1000)
    await conn.close()
    samples.sort()
    print(f"ping p50={statistics.median(samples):.2f}ms p95={samples[189]:.2f}ms")

asyncio.run(main())
EOF
```

Đặt kết quả cạnh p50 `event.duration` của các route đọc chính trên Kibana. Ping p50 dưới khoảng 2%
thời gian request (LAN nội bộ thường dưới 1 ms) thì GIỮ nguyên. Nếu cao hơn, thay bằng
`pool_recycle` ngắn hơn timeout của firewall rồi chạy lại k6 cùng phép đo này. Đừng tắt khi chưa
đo.

## 5. Gỡ

```bash
q -d postgres -c "DROP EXTENSION IF EXISTS pg_stat_statements;"
q -d postgres -c "ALTER SYSTEM RESET shared_preload_libraries;"
q -d postgres -c "ALTER SYSTEM RESET log_min_duration_statement;"
q -d postgres -c "ALTER SYSTEM RESET log_parameter_max_length;"
docker restart sti-postgres   # trong cửa sổ bảo trì, như §1
```
