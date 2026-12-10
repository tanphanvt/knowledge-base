# Hệ thống Thông báo (in-app · SSE · email)

Tài liệu Reference cho **một đường ống thông báo duy nhất**: workflow sinh sự kiện → ghi row
`notifications` cùng transaction nghiệp vụ → đẩy realtime qua SSE → hiện ở hộp thư `/notifications`;
nhánh phụ đưa một số loại sang email qua outbox. Đây là bề mặt "hệ thống nói với người dùng" —
mọi transition của cả hai miền (Ý tưởng + Nhiệm vụ KHCN) đều đổ về đây.

> **Nguồn chân lý:**
> [`backend/app/services/notification_service.py`](../../backend/app/services/notification_service.py) (registry + fan-out),
> [`backend/app/services/notification_bus.py`](../../backend/app/services/notification_bus.py) (pub/sub in-process),
> [`backend/app/api/v1/notifications.py`](../../backend/app/api/v1/notifications.py) (router + SSE),
> [`backend/app/models/notification.py`](../../backend/app/models/notification.py) · [`schemas/notification.py`](../../backend/app/schemas/notification.py),
> [`backend/app/services/email_outbox_service.py`](../../backend/app/services/email_outbox_service.py) + [`models/email_outbox.py`](../../backend/app/models/email_outbox.py),
> [`backend/app/jobs/`](../../backend/app/jobs/) (`send_email_outbox` · `sla_reminders` · `cleanup_notifications`),
> [`frontend/src/app/routes/notifications/notifMeta.ts`](../../frontend/src/app/routes/notifications/notifMeta.ts) (nhãn tiếng Việt),
> [`frontend/src/features/notifications/`](../../frontend/src/features/notifications/) (api/hooks + SSE stream).

---

## 1. Bức tranh tổng thể

```
Service workflow (proposal_workflow/ · task_workflow_service · …)
        │  cùng transaction với business change
        ▼
NotificationService.create_notifications() / fan_out()   (create_notification = lô 1 dòng)
        ├─► INSERT notifications             (cả lô MỘT flush, id theo thứ tự lô; KHÔNG commit)
        ├─► enqueue_emails_for_notifications (lọc EMAIL_NOTIF_TYPES → row email_outbox, một flush)
        └─► publish_on_commit ──────────────┐
                                            │  chỉ chạy khi transaction GỐC commit
                                            ▼
                                notification_bus.publish(user_id, payload)
                                            │  asyncio.Queue per subscriber
                                            ▼
                             GET /notifications/stream  (SSE, ticket 60s)
                                            │  event: notification.new
                                            ▼
                     FE useNotificationStream → invalidate 3 query key
                                            │
                                            ▼
                          Hộp thư /notifications + badge sidebar

  Nhánh email (không realtime):  email_outbox ──cron 2′──► SMTP
```

Ba bất biến:

1. **Không bao giờ bắn SSE cho transaction đã rollback** — publish đi qua `publish_on_commit`
   (`services/_publish_on_commit.py`), không gọi trực tiếp trong service. Nhả SAVEPOINT
   (`begin_nested`) không tính là commit.
2. **Email không đi SMTP inline** — chỉ ghi row outbox cùng transaction; cron drain sau.
3. **Actor không tự nhận thông báo của chính mình** — mọi hàm fan-out đều loại `actor_id`.

---

## 2. Model `notifications`

[`models/notification.py`](../../backend/app/models/notification.py) — soft-delete (`SoftDeleteMixin`).

| Cột | Kiểu | Ghi chú |
|---|---|---|
| `user_id` | FK `users` `ON DELETE CASCADE` | Người nhận; index |
| `notification_type` | `String(50)` | Khoá registry §3 |
| `message` | `Text` | Câu tiếng Việt đã render sẵn ở BE |
| `is_read` | `Boolean` default false | Dùng cho filter/query |
| `read_at` | `TIMESTAMPTZ \| None` | Lần mark-read **đầu tiên** — đo cửa sổ thời gian đọc; không ghi đè |
| `target_proposal_id` · `target_task_id` · `target_meeting_id` | FK `ON DELETE SET NULL` | Deep-link; đều index |
| `actor_id` | FK `users` `ON DELETE SET NULL` | Người gây ra sự kiện (avatar + tên ở inbox) |
| `category` | `String(20) \| None` | CHECK `('review','approval','rejection','milestone','system')` |

Hai partial index phục vụ đúng hai truy vấn nóng:

```python
Index("ix_notifications_user_unread", "user_id", "created_at",
      postgresql_where=text("is_read = false AND deleted_at IS NULL"))
Index("ix_notifications_user_active", "user_id", "created_at", "id",
      postgresql_where=text("deleted_at IS NULL"))   # keyset pagination (created_at, id) DESC
```

Quan hệ `actor` và `target_proposal` khai báo `lazy="raise"` — **bắt buộc** eager-load bằng
`selectinload` ở service, chạm mà quên load sẽ nổ ngay thay vì lazy-load ngầm trong async.

---

## 3. Registry loại thông báo

`_TYPE_TO_CATEGORY` trong [notification_catalog.py](../../backend/app/services/notification_catalog.py)
là **registry trung tâm**: **89 `notification_type`** → 1 trong 5 category (bảng `_TASK_NOTIF_MESSAGES`
đi kèm phủ 42 loại của luồng Nhiệm vụ).

| Category | Nghĩa | Ví dụ |
|---|---|---|
| `review` | Cần bạn xem/xử lý | `PROPOSAL_SUBMITTED`, `TASK_APPRAISAL_VOTE_REQUESTED`, `TASK_SLA_REMINDER` (2026-09-05 — loại Nhiệm vụ đầu tiên có email) |
| `approval` | Đã được duyệt/công nhận | `PROPOSAL_RECOGNIZED_SK_CS`, `TASK_AWARD_GRANTED` |
| `rejection` | Bị từ chối/trả lại | `PROPOSAL_NOT_FEASIBLE`, `TASK_DOSSIER_RETURNED` |
| `milestone` | Cột mốc, không cần thao tác | `PROPOSAL_IMPLEMENTING`, `TASK_CONTRACT_SIGNED` |
| `system` | Sự kiện hệ thống | `ACCOUNT_PENDING_APPROVAL`, `TASK_*_WITHDRAWN` |

```python
def category_for_type(notif_type: str) -> NotificationCategory:
    return _TYPE_TO_CATEGORY.get(notif_type, "system")   # thiếu key → rơi 'system' ÂM THẦM
```

Chính vì fallback im lặng đó nên có guard CI ở §9.

**Nội dung tiếng Việt** đến từ hai nguồn:
- Luồng Ý tưởng: câu dựng tại chỗ trong `notify_*`, dùng `PROPOSAL_STATUS_VN_LABELS`.
- Luồng Nhiệm vụ: bảng `_TASK_NOTIF_MESSAGES` + `task_event_message(type, title)` — chưa map thì
  fallback `f"Nhiệm vụ '{title}' — {notif_type}"` (lộ mã enum, nên §9 chặn).

---

## 4. Fan-out — ai nhận thông báo

### 4.1 `notify_proposal_change` (đổi trạng thái Ý tưởng)

```python
await NotificationService.notify_proposal_change(
    db, proposal_id, proposal_title, new_status, actor_id, actor_name)
```

1. **Chủ hồ sơ luôn nhận** (trừ khi chính là actor) — `notif_type = f"PROPOSAL_{new_status}"`.
2. **Theo vai trò**: tra `_ROLE_BASED_RECIPIENTS[new_status]` → danh sách role code.

| Trạng thái | Role nhận thêm |
|---|---|
| `SUBMITTED` · `NOT_FEASIBLE` · `RECOGNIZED_CT_CS` · `REJECTED_AT_CS` | Thư ký HĐ Cơ sở |
| `FEASIBILITY_REVIEWING` · `IMPLEMENTING` | Trưởng bộ phận |
| `FEASIBILITY_APPROVED` | Trưởng bộ phận + Thư ký CS |
| `REPORT_LEAD_REVIEWING` | Trưởng ∪ Phó của ĐÚNG Bộ phận chủ trì (Ban/Đơn vị) — **không leo cây** (`_EXACT_DEPT_STATUSES`), trừ Phó thuộc phía tác giả (Trưởng vẫn nhận) |
| `REPORT_SECRETARY_REVIEWING` | Thư ký CS (Lãnh đạo Bộ phận vừa duyệt xong nên không báo lại) |
| `CS_EVALUATING` | Trọn 4 ghế HĐ Cơ sở (member/secretary/chair/deputy) |
| `TCT_EVALUATING` | Trọn 4 ghế HĐ TCT |
| `RECOGNIZED_SK_CS` · `RECOGNIZED_SK_TCT` | Thư ký CS + Thư ký TCT |
| `REJECTED_AT_TCT` | Thư ký TCT |
| `AWARDED_TCT` | Thư ký (CS/TCT) + Trưởng bộ phận |

RBAC v6: bảng `_SEAT_BASED_RECIPIENTS` dịch `status` → **SeatKey**, và `_resolve_seat_recipient_ids`
**neo** người nhận theo loại ghế — gom theo loại neo rồi hỏi một lượt mỗi nhóm, không phải mỗi ghế
một query:

- **Ghế Bộ phận**: lấy `STEP_COORDINATORS[status]` để biết dùng `department_id` hay
  `lead_department_id` ([`_workflow_coordinators.py`](../../backend/app/services/_workflow_coordinators.py)),
  rồi **leo cây phòng ban** — người giữ ghế ở chính bộ phận điều phối và ở từng bộ phận cha còn sống
  đều nhận (bộ phận đã xoá mềm cắt chuỗi). Không có `scoped_department_id` → **bỏ nhánh này** chứ
  không fan-out toàn TCT.
- **Ghế HĐ SKCT**: neo `scope_id` của hồ sơ; thiếu scope thì bỏ — chính `read_clause` cũng đòi
  `seat.scope_id == proposal.scope_id` nên không ai đọc được hồ sơ đó.
- **Ghế HĐ KHCN**: cấp TCT, không neo.
- **Nhóm chuyên trách toàn cục** (BPĐM · Ban TGĐ · Khen thưởng): không neo.
- **Ghế HĐ Nhiệm vụ** (`COUNCIL_TASK`) neo RECORD nên **không** đi qua đường này — fan-out của
  Nhiệm vụ nằm ở `notify_task_event`.

Email của cả lô được **batch-fetch một query** (chỉ khi loại thông báo có gửi mail) rồi truyền vào
`create_notifications`, để `enqueue_emails_for_notifications` khỏi bắn N query lẻ.

### 4.2 `notify_task_event` (Nhiệm vụ KHCN)

```python
await NotificationService.notify_task_event(
    db, task=task, notif_type="TASK_DOSSIER_CHECK_READY", actor=user,
    to_roster=False, recipient_ids={uid})
```

- `to_roster=True` → mọi ghế BPĐM còn active (`body_members` `body_type='FOCAL_POINT'`), **join `users`** lọc thêm
  `is_active` + `deleted_at IS NULL` (không có join này thì user đã nghỉ vẫn nhận).
- `recipient_ids` → gửi đích danh. Hai đường cộng dồn, rồi `discard(actor.id)`.

### 4.3 Các hàm chuyên biệt

| Hàm | Dùng khi |
|---|---|
| `notify_feasibility_layer_advanced` | Khả thi sang lớp kế tiếp trong **cùng** status — gửi đúng người chấm lớp đó, ép `category="review"` |
| `notify_council_assigned` | Gán uỷ viên vào hội đồng CS/TCT của một hồ sơ |
| `notify_cs_scorecard_progress` · `notify_tct_scorecard_progress` | Mỗi lần uỷ viên nộp/sửa phiếu → báo tiến độ `n/m` cho thư ký |
| `notify_cs_report_ready` · `notify_tct_report_ready` | Đủ phiếu, báo cáo tổng hợp vòng đã sẵn sàng |
| `resolve_status_recipient_ids` | Dùng lại đúng logic scoping cho cron (`actor_id=0` → không loại ai) |

---

## 5. API

Router prefix `/api/v1/notifications`, mọi endpoint đọc cần `notifications.read`, ghi cần
`notifications.update`; hai endpoint mutation rate-limit `30/minute`/user.

| Method | Path | Quyền | Ghi chú |
|---|---|---|---|
| GET | `` / `/` | `read` | List cursor-paginated, `?filter=all\|unread\|review`, `?cursor=`, `?per_page=` |
| GET | `/unread-count` | `read` | `{count}` — badge sidebar (legacy, vẫn dùng) |
| GET | `/counts` | `read` | `{all, unread, review}` — badge từng tab |
| PATCH | `/{id}/read` | `update` | Không thấy row của mình → 404 |
| POST | `/read-all` | `update` | Trả `{marked_count}` |
| GET | `/stream` | ticket SSE | Chỉ đăng ký khi `ENABLE_REALTIME_SSE=true` |
| GET | `/{id}` | `read` | Deep-link `?focus=` — item có thể nằm ngoài trang đầu |

> ⚠️ **Thứ tự khai báo route**: `GET /{notification_id}` phải đứng **sau** mọi route literal
> (`/unread-count`, `/counts`, `/stream`). Đăng ký trước sẽ nuốt chúng → 422 vì parse int thất bại.

### 5.1 Cursor pagination

Cursor là base64 của `(created_at, id)`, sort `DESC` cả hai:

```python
stmt = stmt.where(tuple_(Notification.created_at, Notification.id) < (cur_ts, cur_id))
```

Service fetch `per_page + 1` row để biết `has_more` mà không cần query đếm. `per_page` bị **kẹp
1..50 ở service** (router còn giới hạn riêng theo `MAX_PAGE_SIZE`). Cursor hỏng →
`BadRequestError("INVALID_CURSOR")`.

`meta` trả `{next_cursor, has_more, filter}`.

### 5.2 Payload — nhúng sẵn thẻ hồ sơ

`NotificationListItem` mang kèm `actor: ActorSummary` và `proposal: ProposalSummary` để pane chi
tiết render thẻ hồ sơ **không cần round-trip phụ mỗi dòng**. Hai chi tiết dễ sai:

- `proposal_code` ở đây là mã nhẹ `DX-{YY}-{id:04d}` suy từ id + năm; `skct_code` mới là mã chính
  thức (chỉ sinh ở bước APPROVED).
- Hồ sơ đã soft-delete → `_build_proposal_summary` trả `None`. FK vẫn còn nên **phải chặn tường
  minh**, không thì tiêu đề hồ sơ đã xoá rò ra thẻ thông báo.

---

## 6. Realtime SSE

### 6.1 Bus in-process

[`notification_bus.py`](../../backend/app/services/notification_bus.py) — hai kênh, cùng cơ chế:

| Kênh | Hàm | Dùng cho |
|---|---|---|
| Theo user | `subscribe(user_id=…)` / `publish(user_id, event)` | "Báo cho đúng người này" |
| Theo topic | `subscribe_topic(topic=…)` / `publish_topic(topic, event)` | "Ai đang mở `proposal:{id}` thì refresh" |

Mỗi subscriber một `asyncio.Queue(maxsize=64)`; queue đầy → **bỏ event cũ nhất** để nhét event
mới. Mất event không chết ai: client `invalidateQueries` khi reconnect nên refetch bù.

Đăng ký queue xảy ra **đồng bộ ngay khi gọi `subscribe()`**, không hoãn tới `__anext__()` đầu tiên
— nhờ vậy `publish()` gọi ngay sau `subscribe()` vẫn tới được subscriber mới.

**Ràng buộc vận hành, không phải chi tiết cài đặt:** bus là **process-local**, chỉ đúng khi backend
chạy **1 worker** — [`backend/Dockerfile`](../../backend/Dockerfile) cố ý không truyền `--workers`.
Thêm worker thì sự kiện publish ở worker A không tới subscriber SSE đang nằm ở worker B → user **mất
thông báo realtime** ngẫu nhiên, không có lỗi nào được ném ra. Rate limiter và cron cũng vỡ cùng lúc
vì cùng lý do — đọc [system-architecture §13.1](../system-architecture.md) trước khi đụng số worker.
Muốn scale nhiều worker thì thay ruột bằng Postgres `LISTEN/NOTIFY`, giữ nguyên interface
`subscribe/publish`.

### 6.2 Endpoint `/stream`

- Xác thực bằng **ticket `type="sse"` TTL 60s** (`POST /auth/sse-ticket`) — EventSource không gửi
  được header `Authorization`, và access/refresh token **không bao giờ** được đi qua query string.
- Phiên DB dùng để tra user được **mở và đóng trước** vòng lặp heartbeat → kết nối SSE dài hạn
  không ghim connection của pool.
- Heartbeat: `asyncio.wait_for(..., timeout=25)` hết giờ → gửi comment `:\n\n` giữ kết nối.
- Task `__anext__()` được **giữ nguyên qua các vòng lặp, không hủy giữa chừng** (`asyncio.shield`).
  Hủy `__anext__()` của async-generator để nó ở trạng thái closed → lần gọi sau ném
  `StopAsyncIteration` → `RuntimeError: async generator raised StopAsyncIteration`.

### 6.3 Phía frontend

[`useNotificationStream.ts`](../../frontend/src/features/notifications/hooks/useNotificationStream.ts)
mount một lần ở app shell, đi trên hook chung
[`useSseStream.ts`](../../frontend/src/hooks/useSseStream.ts). Luồng Trao đổi (`useCommentStream`,
sự kiện `comment.new`) đi cùng hook nên cùng bước 1–3, kể cả làm mới khi luồng mở lại — sự kiện
bắn lúc đang đứt không tới được tab, mà polling thì tắt (MA-39):

1. Xin ticket → mở `EventSource` tới `${VITE_API_BASE_URL}/api/v1/notifications/stream?token=…`.
   Phải prefix API base: EventSource resolve URL theo origin **trang**, deploy tách origin mà dùng
   path tương đối sẽ trúng static host và nhận về `text/html`.
2. Nhận `notification.new` (và cả `onopen`) → invalidate 3 query key: `lists`, `counts`,
   `unreadCount`. Bỏ qua lần `onopen` ĐẦU của luồng đầu tiên: query vừa GET lúc mount, làm mới
   ngay là gọi trùng. EventSource tự nối lại, hay luồng mở bằng vé mới (đổi access token, bước
   3), thì vẫn làm mới.
3. `onerror` mà `readyState === CLOSED` (ticket hết hạn) → xin ticket mới sau **15s**; giữ tần suất
   gọi `/auth/sse-ticket` dưới rate limit 30/phút kể cả khi backend chết lâu.
4. BE tắt `ENABLE_REALTIME_SSE` → `GET /api/v1/config` trả `realtime_sse_enabled: false` → không mở
   stream; `useUnreadCount` tự chuyển sang **polling 30s** (cũng polling khi cấu hình chưa về).
   Cờ đọc lúc CHẠY từ 2026-09-30 (KT-17) — không còn biến build `VITE_ENABLE_REALTIME_SSE`.

---

## 7. Nhánh email (outbox)

Xem thêm [system-architecture.md §8](../system-architecture.md). Phần riêng của thông báo:

- **Lọc theo `notification_type`, KHÔNG theo category** — `EMAIL_NOTIF_TYPES` là frozenset 24 loại
  (luồng Ý tưởng + mời họp + phân công hội đồng + duyệt tài khoản). Lý do: comment, phiếu chấm và
  sự kiện Nhiệm vụ đều mang category `review`, lọc theo category sẽ kéo cả mớ.
- Row `EmailOutbox` ghi **cùng transaction** với notification; `EMAIL_MODE=off` → không ghi gì
  (không tồn backlog để "xả" khi bật mode).
- Template generic duy nhất: subject `[PTSC STI] {message}` (cắt 200 ký tự), body = message + CTA
  deep-link `/{FRONTEND_BASE_URL}/notifications?focus={id}`.
- Cron `send_email_outbox` (2′): `FOR UPDATE SKIP LOCKED` + state `SENDING`; row kẹt `SENDING` quá
  10′ được nhặt lại; row quá **48h** → `SKIPPED` (không xả backlog cũ); retry tối đa 5 lần;
  allowlist **fail-closed** (rỗng = không gửi cho ai).

> **Nhiễu đã biết, chưa xử lý:** `PROPOSAL_CS_EVALUATING` dùng chung cho cả đổi-trạng-thái lẫn
> tiến-độ-phiếu-chấm → thư ký SKCT nhận một email mỗi lần uỷ viên nộp/sửa phiếu. Ghi rõ trong
> [email_outbox_service.py](../../backend/app/services/email_outbox_service.py); cân nhắc tách type
> nếu có phản hồi.

---

## 8. Vòng đời & dọn dẹp

| Cron | Giờ VN | Việc |
|---|---|---|
| `sla_reminders` | 07:30 | Hồ sơ đứng quá ngưỡng `PROPOSAL_STEP_SLA_DAYS` → `PROPOSAL_SLA_REMINDER` cho đúng nhóm role của status đó |
| `cleanup_email_outbox` | 03:20 | Xoá row outbox terminal quá 90 ngày |
| `cleanup_notifications` | 03:30 | Xoá cứng row soft-deleted >30 ngày **và** row đã đọc >180 ngày |

**Chưa đọc thì giữ vô hạn** — hệ thống không tự xoá việc người dùng chưa xem. Retention outbox
(90 ngày) cố tình ngắn hơn retention notification (180 ngày) nên FK `ON DELETE CASCADE` không bao
giờ phải cascade thật.

`sla_reminders` chống nhắc trùng bằng **watermark, không cần bảng mới**: `EXISTS` một
`PROPOSAL_SLA_REMINDER` của hồ sơ mới hơn `status_changed_at` → coi như stint này đã nhắc. Chạy 2
lần/ngày (do restart) vẫn đúng 1 reminder mỗi hồ sơ mỗi stint.

---

## 9. Guard chống sót loại thông báo

[`backend/tests/test_notification_type_coverage.py`](../../backend/tests/test_notification_type_coverage.py)
— test **cross-repo** (đọc file TypeScript từ backend), 4 assertion:

1. Mọi `notif_type` BE có thể phát ra phải có trong `_TYPE_TO_CATEGORY`. Tập "phát ra" gồm literal
   `notif_type="..."` quét toàn `backend/app`, cộng hai nhóm dựng động (`PROPOSAL_{status}` và
   `COUNCIL_ASSIGNED_{CS,TCT}`).
2–4. Mọi key trong registry phải có mặt ở cả ba bảng FE `NOTIF_LABELS`, `NOTIF_HEADLINES`,
   `NOTIF_META` của [notifMeta.ts](../../frontend/src/app/routes/notifications/notifMeta.ts).

Test skip khi không có source FE (image backend-only).

**Thêm một loại thông báo mới = 4 chỗ**, thiếu chỗ nào CI chặn ngay:

1. `_TYPE_TO_CATEGORY` — chọn category.
2. `_TASK_NOTIF_MESSAGES` (nếu là sự kiện Nhiệm vụ) — câu tiếng Việt.
3. `notifMeta.ts` — `NOTIF_LABELS` (chip) + `NOTIF_HEADLINES` (tiêu đề, hỗ trợ `{actor}`) +
   `NOTIF_META` (icon/tone/category/cta).
4. `EMAIL_NOTIF_TYPES` — **chỉ khi** loại này đáng gửi email.

---

## 10. Hộp thư (frontend)

Route `/notifications` ([routes/notifications/](../../frontend/src/app/routes/notifications/)),
metadata thuần tách ở [notifMeta.ts](../../frontend/src/app/routes/notifications/notifMeta.ts):

- **Tab**: Tất cả / Chưa đọc (map sang `filter` server-side); badge lấy từ `/counts`.
- **Nhóm theo ngày**: Hôm nay · Hôm qua · Tuần này (≤7 ngày) · Cũ hơn.
- **Tone màu** theo loại: navy / ochre / forest / amber / rust / neutral — dùng token Tailwind
  (`bg-navy-wash`, `bg-rust-tint`…), không hard-code hex.
- **Fallback an toàn**: loại chưa khai báo → nhãn `"Thông báo hệ thống"` + icon `notifications`,
  **không** rơi về mã enum thô. Nội dung chi tiết vẫn đọc được vì `message` do BE sinh sẵn.
- Query key factory `notificationKeys` ở [useNotifications.ts](../../frontend/src/features/notifications/hooks/useNotifications.ts);
  list dùng `useInfiniteQuery` với `getNextPageParam` đọc `meta.next_cursor`.

### 10.1 Popup ở chuông header

[`NotificationBell.tsx`](../../frontend/src/app/NotificationBell.tsx) — bấm chuông mở dropdown
tại chỗ (kiểu Facebook/Twitter), **không** rời trang; `/notifications` vẫn là hộp thư đầy đủ
(link ở chân popup, sidebar và bottom nav).

- **Badge**: số chưa đọc từ `useUnreadCount()`, rút gọn `99+` — khớp badge chuông ở
  [MobileNav](../../frontend/src/app/MobileNav.tsx).
- **Dữ liệu**: `useNotificationPreview(open)` lấy 10 thông báo mới nhất, query key
  `[...notificationKeys.lists(), 'preview']` — nằm dưới `lists()` nên SSE `notification.new` và
  mọi mutation mark-read đã invalidate sẵn. `enabled: open` → chưa mở popup thì không tốn request.
- **Chống chớp nháy ở lần mở đầu**: `enabled: open` khiến lần bấm đầu tiên phải đi qua trạng thái
  tải (lần sau đã có cache, `staleTime` 30s), nên hai lớp phòng vệ:
  1. Rê chuột / focus vào chuông → `prefetchQuery(notificationPreviewQuery())`; quãng hover→click
     đủ để request về nên thường không còn trạng thái tải. Dùng chung options factory với
     `useNotificationPreview` để prefetch không ghi nhầm sang query key khác.
  2. Skeleton dựng riêng cho popup (`PopupRowSkeleton`), **cùng `min-h-[60px]` với `PopupRow`**,
     7 dòng × 60px = đúng `max-h-[420px]` của khung → lúc tải và lúc có nội dung cùng chiều cao.
     KHÔNG dùng lại `NotificationRowsSkeleton` của hộp thư: dòng đó cao ~99px, swap sang dòng
     ~60px làm popup nhảy chiều cao (bug 2026-08-05).
- **Bấm một dòng**: đánh dấu đã đọc rồi điều hướng theo `notificationHref(item)` (ưu tiên
  issue > meeting > task > proposal — **cùng thứ tự với `DetailPane`**, hai nơi đều có test guard).
  Thông báo không có trang đích → chỉ mark-read, popup giữ nguyên.
- **Đóng**: bấm ra ngoài, phím `Escape`, hoặc sau khi điều hướng.
- Dưới 900px popup tự co (`max-w-[calc(100vw-24px)]`), không đổi sang bottom sheet.

---

## 11. Kiểm thử

**Backend** ([tests/](../../backend/tests/)): `test_notification_service.py` (fan-out theo role,
scoping phòng ban/scope, loại actor) · `test_notification_type_coverage.py` (§9) ·
`test_notification_presentation.py` · `test_notification_bus_topic.py` (kênh topic) ·
`test_notifications_be_integration.py` (cursor, filter, counts, deep-link) · `test_notify_task_event.py` ·
`test_notification_nv_dot5.py` · `test_task_award_notifications.py` · `test_meeting_notification_wiring.py` ·
`test_email_outbox.py` · `test_send_email_outbox_job.py`.

**Frontend**: `useNotificationStream.test.tsx` (ticket → EventSource → invalidate; fallback polling) ·
`notifMeta.test.ts` (nhãn + `notificationHref`) · `routes/notifications/index.test.tsx` ·
`index.focus.test.tsx` (deep-link `?focus=`) · `index.mobile.test.tsx` ·
`app/NotificationBell.test.tsx` (badge, lazy-fetch khi mở, điều hướng, đóng bằng Escape/click ngoài,
prefetch khi hover + skeleton cùng chiều cao dòng thật).

---

## 12. Vì sao thiết kế như vậy (design rationale)

- **Publish sau commit GỐC (`publish_on_commit`), không publish thẳng.** Service chỉ `flush()`, commit xảy ra ở
  biên `get_db()`. Bắn SSE ngay lúc flush thì một `raise` sau đó khiến người dùng thấy badge của
  sự kiện chưa từng xảy ra. Đánh đổi: sự kiện tới trễ đúng bằng thời gian còn lại của transaction.
  Không dùng thẳng hook `after_commit` của SQLAlchemy: nó bắn cả lúc nhả SAVEPOINT, và listener
  đăng ký trong phần đã rollback sống tới lần commit kế tiếp — «Duyệt hàng loạt» bọc mỗi người
  trong một savepoint nên từng đẩy SSE trước khi request commit.
- **Bus in-process thay vì Redis/broker.** Đúng nguyên tắc modular monolith
  ([ADR-0004](../adr/0004-modular-monolith.md)) — không thêm hạ tầng khi còn deploy 1 worker. Interface
  `subscribe/publish` được giữ hẹp có chủ ý để đổi ruột sang `LISTEN/NOTIFY` mà không đụng caller.
- **Drop event cũ khi queue đầy, không chặn writer.** `publish()` không được phép làm chậm
  transaction nghiệp vụ. Client refetch khi reconnect nên "mất event" chỉ là trễ, không mất dữ liệu.
- **Ticket SSE riêng thay vì access token trong query.** Query string nằm trong access log của
  Nginx/proxy. Ticket TTL 60s, một mục đích duy nhất, giảm hẳn thiệt hại nếu log rò.
- **Nhúng `ProposalSummary` vào mỗi dòng list.** Hộp thư 20 dòng mà mỗi dòng gọi thêm
  `GET /proposals/{id}` là 20 round-trip. Đánh đổi: payload list nặng hơn và phải nhớ lọc hồ sơ đã
  soft-delete bằng tay.
- **Cursor `(created_at, id)` thay vì `OFFSET`.** Notification là bảng tăng nhanh nhất hệ thống;
  `OFFSET` sâu quét lại toàn bộ prefix, và row mới chèn vào đầu làm lệch trang.
- **Lọc email theo type, không theo category.** Category là trục **trình bày** (màu, icon, tab),
  không phải trục "đáng phiền người ta qua email". Trộn hai trục làm hộp thư đến ngập.
- **Registry + guard CI thay vì `Enum`.** `notification_type` là `String(50)` để thêm loại không
  cần migration; cái giá là mất kiểm tra tĩnh, nên trả bằng test cross-repo §9.
- **Chỉ xoá thông báo đã đọc.** Retention theo tuổi thuần tuý sẽ nuốt mất việc người dùng chưa kịp
  xem — với hồ sơ đang chờ duyệt thì đó là mất việc thật, không phải mất log.

**Ngoài phạm vi:** không có tuỳ chọn tắt/bật thông báo theo người dùng; không digest gộp email;
không push notification trình duyệt; bus không bền (restart = mất subscriber, client tự reconnect).

---

## Liên quan

- [../system-architecture.md §8–§9](../system-architecture.md) — jobs, email outbox, vị trí notification trong kiến trúc.
- [../code-standards.md](../code-standards.md) — pattern bắt buộc: history + notification + audit cùng transaction.
- [../workflow-spec.md](../workflow-spec.md) · [khcn-task-workflow.md](khcn-task-workflow.md) — nguồn phát mọi sự kiện.
- [persona-dashboard.md](persona-dashboard.md) — Action Center (hàng đợi "việc chờ tay tôi"), bề mặt anh em với hộp thư.
- [council-meetings.md](council-meetings.md) — `MEETING_INVITATION`.
- [../rbac.md](../rbac.md) — resource `notifications` (`read`/`update`/`manage`).
