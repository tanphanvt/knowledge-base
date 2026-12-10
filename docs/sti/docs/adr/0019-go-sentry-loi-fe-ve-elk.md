# ADR-0019: Gỡ Sentry — lỗi JavaScript của FE gửi về BE, ghi log ECS lên ELK

- **Status:** Accepted
- **Date:** 2026-10-04 · **Đồng bộ code:** 2026-10-04
- **Deciders:** Chủ dự án (sau lượt `/cso` 2026-10-03/04)
- **Liên quan:** [elk-logging.md](../operations/elk-logging.md) ·
  [system-architecture.md §13](../system-architecture.md) ·
  [ADR-0009](./0009-error-contract-appexception.md) (lỗi 500 tra trên log ECS theo `request_id`)

## Context

Sentry được nối ở cả hai đầu (`@sentry/react`, `sentry-sdk[fastapi]`), bật bằng DSN. Trên máy chủ
nó chưa từng chạy ở FE: image do CI dựng chỉ nhận `VITE_API_BASE_URL=/`, không nhận biến
`VITE_SENTRY_*` nào. Mẫu env của BE để trống `SENTRY_DSN`.

Lượt `/cso` 2026-10-03/04 vẫn tìm ra hai đường rò trong SDK FE, dù đã có hook lọc:

- **Token đặt lại mật khẩu.** Token nằm ở fragment URL; SDK chép nguyên `location.href` vào
  `request.url` của mọi event và vào breadcrumb điều hướng.
- **URL presigned của MinIO.** Chữ ký nằm ở query; ai cầm URL là ghi đè hoặc đọc được tệp tới khi hết
  hạn. URL theo breadcrumb fetch/XHR, theo data của span `http.client`, làm tên span `resource.*` và
  vào `lcp.url` của span pageload.

Lọc theo kiểu chặn từng kênh không bền: mỗi bản SDK có thể thêm một chỗ chép URL mới. Và dù lọc kỹ,
dữ liệu vẫn rời hạ tầng nội bộ, sang một SaaS bên thứ ba.

Trong khi đó BE đã ghi log JSON theo ECS → Filebeat → ELK tự host. Lỗi 500 có stack và `request_id`;
mọi sự kiện có `event.code`. Sentry BE chỉ nhân đôi phần này. Phía FE thì ngoài Sentry chưa có nơi
nào nhận lỗi.

## Decision

### 1. Gỡ hẳn Sentry khỏi mã nguồn, cả FE lẫn BE

Gỡ gói (`@sentry/react`, `sentry-sdk`), biến env (`SENTRY_DSN`, `SENTRY_TRACES_SAMPLE_RATE`,
`VITE_SENTRY_*`), build-arg Docker và host `*.ingest.sentry.io` khỏi CSP `connect-src`. Hai module
khởi tạo đã gỡ khỏi repo: `lib/sentry.ts` (FE) và `core/sentry.py` (BE).

**WHY gỡ cả BE:** log ECS đã đủ để tra lỗi BE. Giữ một nửa nghĩa là vẫn giữ phụ thuộc, biến env và
cửa CSP cho một kênh không ai bật.

### 2. Lỗi FE đi `POST /api/v1/client-errors`, ghi log `http.frontend_error`

Endpoint ẩn danh, cùng khuôn rào chắn với `/csp-report`
(`backend/app/api/v1/client_errors.py`, logger `app.frontend`):

- trần thân 16 KB (413 `PAYLOAD_TOO_LARGE`), rate-limit 60/phút/IP, JSON hỏng trả 400
  `INVALID_JSON`, thân lạ trả 204 và không ghi gì;
- mọi URL trong thân bị gỡ query + fragment (giữ đuôi `:dòng:cột` của stack) và mọi email bị che;
- từng trường bị cắt độ dài; `page` chỉ giữ path.

FE (`frontend/src/lib/error-reporting.ts`) nhận lỗi từ bốn nguồn:

| Nguồn | `ctx.kind` |
|---|---|
| sự kiện `error` của `window` | `error` |
| sự kiện `unhandledrejection` của `window` | `unhandledrejection` |
| ErrorBoundary gốc (kèm component stack) | `boundary` |
| `errorElement` của router — trước đây không báo về đâu cả | `route` |

Luật gửi ở FE:

- chỉ bản build production gửi, và chỉ gửi giá trị là `Error`;
- lỗi trùng chỉ gửi một lần, mỗi lượt nạp trang tối đa 10 báo cáo;
- bỏ qua nhiễu của extension trình duyệt;
- bỏ qua lỗi API mà BE đã trả lời (`appError` có `status`): BE đã ghi access log, FE đã toast;
  bỏ qua cả request bị huỷ chủ động. Lỗi không có phản hồi (mất mạng, lỗi ném ra lúc dựng
  request) vẫn gửi — request chưa tới BE nên không có log nào khác;
- trang chỉ gửi `location.pathname`;
- gửi bằng `fetch` keepalive với `credentials: 'omit'`, không qua `apiClient`, để interceptor
  401/toast không chen vào đường báo lỗi.

**WHY về chính BE:** lỗi FE nằm cùng chỗ với log BE, cùng bộ mã `event.code`, tra cùng một Kibana.
Không cần dựng thêm hệ nào.

## Alternatives Considered

| Phương án | Vì sao loại |
|---|---|
| **Giữ Sentry SaaS, vá thêm hook lọc** | Lọc kiểu chặn từng kênh: lượt CSO tìm ra hai đường rò dù đã có hook. Dữ liệu vẫn ra bên thứ ba. |
| **Sentry tự host** | Thêm một hệ hàng chục container chạy song song ELK đã có — trái mục tiêu «đơn giản, deploy được». |
| **GlitchTip hoặc dịch vụ tương thích Sentry, tự host** | Nhẹ hơn nhưng vẫn là hệ thứ hai cạnh ELK. SDK Sentry vẫn mang đủ các kênh chép URL kể trên. |
| **Chỉ gỡ FE, giữ Sentry BE** | Log ECS đã có stack + `request_id`; nửa còn lại chỉ là phụ thuộc thừa. |

## Consequences

**Tích cực**

- Không còn dữ liệu nào rời hạ tầng nội bộ qua đường giám sát lỗi. Hai phát hiện của lượt CSO được
  đóng tận gốc thay vì vá từng kênh.
- Một nơi tra lỗi: `event.code: "http.frontend_error"` trên Kibana.
- Lỗi của route nay được ghi lại.
- Bớt một phụ thuộc BE và bảy gói FE; bundle không còn chunk `sentry`.

**Chi phí / rủi ro**

- **Mất các tiện ích của Sentry:** gom nhóm issue, cảnh báo, theo dõi release, tracing hiệu năng.
  Cảnh báo phải dựng bằng rule trên Kibana, ví dụ số `http.frontend_error` tăng vọt sau một lượt
  deploy.
- **Stack FE trên ELK là bản đã minify.** Bản build không xuất source map; muốn đọc thì build lại
  đúng commit với source map rồi đối chiếu.
- **Endpoint ẩn danh là một cửa ghi log cho bất kỳ ai.** Kẻ xấu bơm được log rác tới trần
  60/phút/IP. Mức này được chấp nhận như `/csp-report`.
- **Có lúc mất báo cáo:**
  - tab đóng trước khi gửi xong (keepalive giảm bớt chứ không hết);
  - vượt 10 báo cáo trong một lượt nạp trang;
  - chạm rate-limit — NAT công ty gộp nhiều người vào một IP.
- **Env cũ trên máy chủ còn `SENTRY_*` / `VITE_SENTRY_*` thì vô hại.** `Settings` dùng
  `extra="ignore"`, FE không đọc các biến đó; dọn khi tiện.
