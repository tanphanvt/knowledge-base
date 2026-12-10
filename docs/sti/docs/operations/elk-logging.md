# Log lên ELK — cấu hình và cách tra

## Đường đi

```
[Container backend] ──► stdout: 1 dòng JSON/log
[Docker json-file]  ──► /var/lib/docker/containers/<id>/<id>-json.log   (10m × 3)
[Filebeat/Agent]    ──► tail file, đẩy bulk, trễ ~1–3 giây              ĐÃ CHẠY SẴN
[Elasticsearch]     ──► ingest pipeline tách JSON trong `message`       ← mục 2
[Kibana]            ──► elk.ptsc.com.vn:5601, data view «STI container logs»
```

App **không** gọi Elastic trực tiếp: Elastic chậm/sập không được kéo theo request người dùng,
và Filebeat có registry nên sập rồi lên lại là gửi bù đủ, không thủng dòng nào.

## 1. Bật/tắt khuôn JSON

`uat` và `production` mặc định JSON. Ghi đè bằng biến môi trường trong
`infra/environments/<env>/backend.env`:

| Giá trị | Tác dụng |
|---|---|
| `LOG_FORMAT=text` | Tạm tắt JSON để đọc bằng `docker logs` |
| `LOG_FORMAT=json` | Bật JSON trên máy dev để thử trước khi deploy |
| (không đặt) | Theo môi trường: `uat`/`production` → JSON |

`LOG_LEVEL` mặc định `INFO`. **Đừng đặt `DEBUG` ở production** — sẽ nổ dung lượng.

## 2. Ingest pipeline (làm MỘT lần, trong Kibana, không SSH)

Backend nhả khoá ở dạng **phẳng một cấp** (`"log.origin.file.name": "server.py"`), không phải
cây lồng. Elasticsearch tự bung dấu chấm thành field lồng lúc index, nên pipeline dưới đây
không cần `dot_expander`; trên Kibana kết quả y hệt như JSON lồng. Đừng thêm processor nào
truy cập kiểu `ctx.log.origin` — trong ingest context, `log.origin.file.name` là MỘT khoá
literal có dấu chấm, phải đọc bằng `ctx['log.origin.file.name']`.

`Stack Management → Ingest Pipelines → Create pipeline → Import processors`:

```json
{
  "description": "Tách JSON do backend PTSC STI nhả ra từ trường message",
  "processors": [
    {
      "json": {
        "field": "message",
        "add_to_root": true,
        "add_to_root_conflict_strategy": "replace",
        "if": "ctx.message != null && ctx.message.trim().startsWith('{')",
        "on_failure": [
          { "set": { "field": "event.code", "value": "log.parse_failed", "override": false } }
        ]
      }
    },
    {
      "date": {
        "field": "@timestamp",
        "formats": ["ISO8601"],
        "if": "ctx['@timestamp'] != null",
        "ignore_failure": true
      }
    }
  ]
}
```

Mệnh đề `if` để **dòng không phải JSON đi qua nguyên vẹn** thay vì lỗi — vẫn còn traceback thô
và thư viện bên thứ ba in thẳng ra stdout.

Rồi gắn pipeline vào index — **HAI đường đấu nối**, tuỳ hệ thu thập log đang chạy trên
server (kiểm bằng `Fleet → Agents` trong Kibana: có agent nghĩa là Elastic Agent):

- **Filebeat cổ điển** (chưa có Fleet/Elastic Agent): sửa thẳng index template của data view,
  `Index Management → Index Templates → <template của STI> → Edit → Index settings`:

  ```json
  { "index.default_pipeline": "ptsc-sti-json" }
  ```

- **Elastic Agent** (có Fleet): template `logs-*` do hệ thống quản lý và bị GHI ĐÈ mỗi lần
  nâng cấp — sửa trực tiếp như trên sẽ mất khi Agent tự cập nhật. Cửa được hỗ trợ là
  component template `@custom`: `Index Management → Component Templates → logs@custom →
  Edit → Index settings`, đặt cùng khoá `index.default_pipeline` ở trên.

### Kiểm chứng

Gửi một request bất kỳ tới backend rồi tra trong Kibana Discover (data view «STI container
logs»), lọc theo `event.code: "http.request"` trong vài phút gần nhất — phải thấy ít nhất
một hit, và field đã được TÁCH (không phải một cục JSON nằm nguyên trong `message`): cột
`http.response.status_code` đọc được số, không phải chuỗi lồng trong `message`. Không thấy
hit hoặc field không tách nghĩa là pipeline chưa gắn đúng chỗ — sửa pipeline hỏng câm, bước
này là cách duy nhất phân biệt "hỏng" với "chạy đúng".

## 3. Danh mục mã `event.code`

Mọi dòng log có cấu trúc đều mang `event.code` — khoá tra cứu ỔN ĐỊNH qua refactor (nguồn
chân lý: `backend/app/core/log_events.py`). Bảng dưới liệt kê đủ hiện có. Từ 2026-09-30 (MA-11)
mọi `logger.warning/error/exception/critical` trong `app/` BẮT BUỘC có mã — `tests/test_log_event_usage.py` chặn.

| Mã | Nghĩa | Nơi phát |
|---|---|---|
| `http.request` | Request xử lý xong, không phải lỗi 5xx | `core/middleware.py` (`AccessLogMiddleware`) |
| `http.error` | Request lỗi 5xx (kể cả ngoại lệ chưa bắt) | `core/middleware.py` (`AccessLogMiddleware`) |
| `http.csp_violation` | Trình duyệt báo vi phạm CSP (đang Report-Only, HT-17) | `api/v1/csp_report.py` |
| `http.frontend_error` | Lỗi JavaScript FE tự gửi về (ADR-0019) — `ctx.kind`: `error`/`unhandledrejection`/`boundary`/`route`, kèm `ctx.page`, `ctx.stack` | `api/v1/client_errors.py` |
| `auth.login_ok` | Đăng nhập thành công | `api/v1/auth.py` (`login`) |
| `auth.login_failed` | Đăng nhập thất bại (sai mật khẩu/tài khoản/tài khoản chưa duyệt) | `api/v1/auth.py` (`_log_login_failed`, gọi từ `login`) |
| `auth.refresh_rotated` | Refresh token được xoay ở `/auth/refresh` | `api/v1/auth.py` (`refresh_token`) |
| `auth.refresh_reuse` | Refresh token đã xoay bị dùng lại quá cửa ân hạn → thu hồi mọi phiên của người dùng | `services/auth_session_service.py` |
| `auth.refresh_rejected` | Refresh bị từ chối (`ctx.reason`: unknown/expired/revoked) | `services/auth_session_service.py` |
| `auth.logout` | Đăng xuất — một thiết bị hay mọi thiết bị phân biệt qua `ctx.action` | `api/v1/auth.py` (`logout`, `logout_all`) |
| `auth.impersonate_start` | Admin bắt đầu mạo danh một user | `api/v1/auth_impersonation.py` (`impersonate`) |
| `auth.impersonate_end` | Thoát phiên mạo danh, về lại admin | `api/v1/auth_impersonation.py` (`stop_impersonation`) |
| `sso.callback_failed` | Callback SSO Microsoft lỗi (state/code không hợp lệ…) | `api/v1/auth_sso.py` (`microsoft_callback`) |
| `sso.exchange_failed` | Đổi authorization code lấy token với Entra lỗi | `services/sso_service.py` |
| `sso.tid_mismatch` | Tenant ID trong token Entra không khớp cấu hình | `services/sso_service.py` |
| `sso.email_drift` | Email trên Entra khác email local của tài khoản đã link `azure_oid` | `services/sso_service.py` |
| `sso.login_ok` | Đăng nhập qua SSO thành công | `api/v1/auth_sso.py` (`microsoft_callback`) |
| `sso.linked` | Tài khoản local được link với `azure_oid` (khớp theo email) | `services/sso_service.py` |
| `sso.pending_created` | SSO tạo tài khoản `pending` mới, chờ admin duyệt | `services/sso_service.py` |
| `authz.deny` | Bị chặn ở cửa RBAC (router hoặc service) | `core/authz/decision.py` (`log_denial`) |
| `authz.cache_failed` | Nạp/soi cache RBAC hỏng (`ctx.phase`: probe/cold_load → fail-closed; refresh → giữ snapshot cũ) | `core/authz/cache.py` |
| `authz.unknown_role` | Vai trò ngoài từ vựng của loại nhóm — bỏ qua thay vì 500 | `services/group_member_service.py` · `record_assignee_service.py` |
| `workflow.transition` | Chuyển bước Ý tưởng hoặc Nhiệm vụ KHCN (phân biệt qua `ctx.flow`) — mọi dòng lịch sử trừ import lịch sử | `services/_status_history.py` |
| `job.started` | Job nền (APScheduler) bắt đầu một lượt chạy | `jobs/_tracking.py` (`tracked`) |
| `job.finished` | Job nền chạy xong, không lỗi | `jobs/_tracking.py` (`tracked`) |
| `job.failed` | Job nền lỗi giữa chừng | `jobs/_tracking.py` (`tracked`) |
| `job.items_failed` | Job nền đi hết lượt nhưng có mục hỏng (`ctx.failed`/`total`/`done`) — `job_runs` ghi `ERROR` | `jobs/_tracking.py` (`tracked`) |
| `job.item_error` | Từng mục hỏng TRONG lượt job, kèm stack (`ctx.job_id` + mã hồ sơ) — `job.items_failed` là dòng tổng | `jobs/expire_supplements.py` · `sla_reminders.py` · `task_sla_reminders.py` |
| `job.tracking_failed` | Không ghi được `job_runs` (job vẫn chạy) | `jobs/_tracking.py` |
| `job.leader_acquired` / `job.leader_lost` | Process giành được / mất khoá leader chạy job nền (KT-18) | `jobs/leader.py` |
| `job.sla_recipients_empty` / `job.sla_empty_seats` | Bước đã tuỳ chỉnh người nhận SLA mà không còn ai nhận | `services/sla_recipients_service.py` |
| `job.healthcheck_silent` | Healthcheck theo lịch của GitLab ngừng gọi `/health/deep` quá ngưỡng (`ctx.silent_minutes`; rỗng = chưa từng gọi) — HT-27 | `jobs/healthcheck_watchdog.py` |
| `email.batch_done` | Một lô outbox xử lý xong (đếm sent/skipped/failed/retried) | `jobs/send_email_outbox.py` |
| `email.skipped` | Một email không gửi thật vì `EMAIL_MODE=log` (dev) | `jobs/send_email_outbox.py` |
| `email.send_failed` | Gửi SMTP lỗi (đang retry hoặc đã hết lượt) | `jobs/send_email_outbox.py` |
| `storage.upload_failed` | Upload file lên MinIO lỗi | `core/storage.py` |
| `storage.remove_failed` | Xoá file trên MinIO lỗi | `core/storage.py` |
| `db.health_failed` | `/health` hoặc `/health/deep` không kết nối được database | `main.py` · `api/v1/health.py` |
| `import.committed` | Chốt một lô import Excel (số liệu, không phải nội dung ô) | `services/_import_common.py` |
| `audit.action` | Ghi một hành động audit nghiệp vụ | `audit/logger.py` |

## 3b. Field của dòng access log

Mỗi request xử lý xong sinh đúng một dòng ở logger `app.access`:

⚠️ Dòng access log **không có `message`**. `"GET /api/v1/config 200"` chỉ là ghép lại ba field
ngay bên cạnh nên đã bỏ hẳn — khi xem Discover, đặt cột `url.path` cạnh `message` để dòng
access không hiện trống.

| Field | Có mặt khi | Ghi chú |
|---|---|---|
| `http.request.method` · `url.path` · `http.response.status_code` | luôn | `url.path` KHÔNG mang query string — endpoint SSE truyền `?token=`, chặn ngay ở nguồn |
| `http.route` | request khớp một route | MẪU route có tiền tố, vd. `/api/v1/proposals/{proposal_id}` — gom p95 theo endpoint bằng field này, không bằng `url.path` (mang id thật). Có cả khi 401/403; vắng khi 404 không khớp route |
| `event.duration` | luôn | nanô giây (ECS); Kibana tự hiển thị `87ms` |
| `client.ip` | luôn | IP người gọi, lấy từ `scope["client"]`. Sau reverse proxy thì đây là IP thật **chỉ khi** `FORWARDED_ALLOW_IPS` liệt kê đúng proxy — sai biến này thì mọi dòng đều ghi IP của proxy |
| `user.id` | đã đăng nhập | vắng khoá (không phải `null`) khi ẩn danh |
| `ctx.impersonator_id` | đang mạo danh | khi có khoá này, `user.id` là người BỊ mạo danh |
| `error.code` · `error.message` | status ≥ 400 | mã lỗi + câu báo do hệ thống soạn. **Không bao giờ** chứa thân response: payload 2xx mang tên ý tưởng, họ tên, email. Câu nào nêu tên người thì ghi bản `log_message` (chỉ `user_id`); email còn sót bị che thành `<email>` |

Một số nhánh 4xx không đi qua exception handler (router trả thẳng `JSONResponse`) — khi đó
dòng log thiếu `error.*` chứ không sai; `http.response.status_code` vẫn đúng.

## 4. Mapping bắt buộc cho `ctx`

Trong cùng index template, phần `Mappings → Field → Add field`, hoặc sửa thẳng JSON:

```json
{ "properties": { "ctx": { "type": "flattened" } } }
```

⚠️ **Bắt buộc `flattened`.** Để `object` động thì mỗi khoá mới trong `ctx` sinh một mapping
mới — vài tháng là nổ mapping cả index. `flattened` cho một mapping duy nhất mà vẫn tra được
`ctx.job_id: "send_email_outbox"`.

## 5. Cách tra một sự cố

```
1. user.id: 137              → mọi request của người báo lỗi
2. bấm dòng lỗi, chép trace.id
3. trace.id: "9f2c1a7b..."   → ĐỦ mọi dòng log của đúng request đó, theo thứ tự thời gian
```

⚠️ **Phiên mạo danh:** khi dòng log mang `ctx.impersonator_id`, `user.id` là người BỊ mạo
danh — không phải admin đang thao tác thật. Lọc `user.id: 137` ra một dòng lạ thì tra thêm
`ctx.impersonator_id` trước khi đi hỏi nhầm người (xem Sửa 1, `deps.py` / `middleware.py`).

Cột hiển thị nên đặt: `log.level` · `log.logger` · `log.origin.file.name` ·
`log.origin.file.line` · `log.origin.function` · `url.path` · `message` — ra đúng khuôn, ví dụ một dòng
`job.started` thật của job nền:
`[INFO][app.jobs.tracking][_tracking.py:99][_run]: job send_email_outbox bắt đầu`. Hàm thấy
trên log là `_run` (hàm thật bọc mọi job trong `tracked()`), KHÔNG phải `tracked` —
`tracked()` chỉ gán lại `_run.__name__` để đặt tên thân thiện, không đổi code object nên
`record.funcName` vẫn trỏ đúng `_run`.

## 6. Truy vấn hay dùng

| Cần gì | KQL |
|---|---|
| Chỉ lỗi thật | `log.level: "error"` |
| Mọi request hỏng kèm lý do | `error.code: *` |
| Một loại lỗi nghiệp vụ | `error.code: "TASK_CLOSURE_INCOMPLETE"` |
| Mọi việc từ một địa chỉ IP | `client.ip: "192.168.215.179"` |
| Job nền hỏng | `event.code: ("job.failed" or "job.items_failed")` |
| Ai bị chặn quyền | `event.code: "authz.deny"` |
| Lỗi JavaScript phía trình duyệt | `event.code: "http.frontend_error"` |
| Request chậm > 2 giây | `event.duration > 2000000000` |
| Một người dùng | `user.id: 137` |
| Một request | `trace.id: "9f2c1a7b..."` |
| Chỉ production | `container.name: "ptsc_production_backend"` |

⚠️ **Mã trạng thái đổi ở migration `009`** ([ADR-0022](../adr/0022-lanh-dao-bpct-duyet-bao-cao.md)):
`IMPLEMENTATION_REPORTED` thành `REPORT_SECRETARY_REVIEWING`, thêm bước `REPORT_LEAD_REVIEWING`. Log và
`audit_logs` trước ngày deploy giữ mã cũ (không ghi lại lịch sử), nên truy vấn xuyên mốc deploy phải
tìm cả hai: `ctx.to_status: ("IMPLEMENTATION_REPORTED" or "REPORT_SECRETARY_REVIEWING")`.

## 7. Cái CỐ Ý không có

- **Log frontend ngoài lỗi.** FE chỉ gửi LỖI JavaScript qua `POST /api/v1/client-errors`
  (`http.frontend_error`, ADR-0019) — không có log thông tin hay hành vi người dùng từ trình duyệt.
  Stack là bản đã minify: bản build không xuất source map.
- **Log câu SQL** (`echo=True`): sẽ nổ dung lượng.
- **Distributed tracing.** `trace.id` ở đây là mã request, không phải OpenTelemetry span.
