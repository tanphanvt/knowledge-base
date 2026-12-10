# Kênh phản ánh vướng mắc (Report Problem)

Người dùng gặp lỗi hoặc vướng mắc khi dùng PTSC STI thì báo ngay trong app; phản ánh đổ về hàng đợi
của người có quyền xử lý (mặc định là admin) kèm ngữ cảnh tự thu. Thay kênh Zalo/gọi trực tiếp —
giá trị cốt lõi là **lưu vết + thống kê + không quên**, không phải "cho user báo được".

Feature này **bổ trợ báo lỗi tự động, không thay nó**: lỗi JavaScript tự lên ELK
(`http.frontend_error`, [ADR-0019](../adr/0019-go-sentry-loi-fe-ve-elk.md)); kênh này bắt lớp vấn
đề máy không thấy — sai số liệu, vướng thao tác, thiếu quyền, góp ý cải tiến.

**Nguồn chân lý:** [`system_issue_service.py`](../../backend/app/services/system_issue_service.py) ·
[`api/v1/system_issues.py`](../../backend/app/api/v1/system_issues.py) ·
[`routes/issues/`](../../frontend/src/app/routes/issues/) ·
[`ReportProblemForm.tsx`](../../frontend/src/features/system-issues/components/ReportProblemForm.tsx)

---

## 1. Phạm vi

| | Có | Không (hoãn có chủ đích) |
|---|---|---|
| Người gửi | Mọi user đã đăng nhập, mọi persona; xem lại được phản ánh của MÌNH | Hội thoại 2 chiều, sửa/rút phản ánh đã gửi |
| Người xử lý | Ai giữ `system_issues.process`: thấy cả hàng đợi + đổi trạng thái | Tách `read`/`process`, chart thống kê |
| Nội dung | Mô tả + phân loại + tối đa 5 ảnh + context tự thu | Email cho người xử lý (v1 in-app + SSE) |

**Một cửa duy nhất `/issues`:** gửi và tra cứu ở cùng màn hình, chỉ khác **phạm vi dòng**. Người gửi
thấy phản ánh của mình; người xử lý thấy tất cả. Không có tab quản trị riêng.

## 2. Dữ liệu

`system_issues` — `reporter_id`, `category` (`BUG` | `DATA_WRONG` | `SUGGESTION` | `OTHER`),
`description`, `page_url`, `client_context` (jsonb), `status` (`NEW` | `PROCESSING` | `RESOLVED`),
`resolution_note`, `resolved_by`, `resolved_at`, soft-delete. Index `(status, created_at)` cho hàng đợi.

`system_issue_attachments` — mirror `task_attachments`, path `issues/{issue_id}/…`, quota **5 ảnh/phản
ánh** enforce bằng trigger `enforce_system_issue_attachment_count`. Đính kèm của app khoá chặt theo
entity cha nên bảng cũ không tái dùng được.

`notifications.target_issue_id` — deep-link cho người xử lý.

> **Advisory lock:** trigger quota dùng namespace RIÊNG `AdvisoryLockNs.ISSUE_ATTACHMENT_QUOTA`
> (42133024), KHÔNG dùng chung `42133018` của `task_attachments` — `issue_id` trùng `task_id` sẽ
> tranh lock chéo giữa hai luồng không liên quan. Test đếm `pg_locks` bắt buộc lọc
> `AND pid = pg_backend_pid()`.

## 3. Quyền

Resource `system_issues` với đúng 1 action `process` (gộp đọc + xử lý cho v1). Khai đủ **2 dict**:
`RESOURCES` ([vocabulary.py](../../backend/app/core/authz/vocabulary.py)) và `CUSTOM_ASSIGNABLE`
([grants.py](../../backend/app/core/authz/grants.py)). Không có dict cấp riêng cho admin — admin là
**sàn** (`admin_floor` ở [decision.py](../../backend/app/core/authz/decision.py)).

`process` nằm trong `CUSTOM_ASSIGNABLE` có chủ đích: hôm nay admin xử lý, mai giao IT support /
Thư ký bằng role custom mà không phải sửa code. **Gửi** phản ánh thì không cần quyền gì.

**Row-scope ở endpoint đọc.** `GET /system-issues`, `GET /{id}`, `GET .../download` KHÔNG gate cứng
bằng `require_permission` nữa — chúng phục vụ chung một màn hình cho cả hai đối tượng, chỉ khác phạm
vi dòng. Router hỏi [`can_process()`](../../backend/app/services/system_issue_service.py) rồi truyền
`reporter_id=None | user.id` xuống service; service thêm `WHERE reporter_id` (kể cả query đếm chip).
`PATCH /{id}/status` thì VẪN gate cứng: đọc thì mở, xử lý thì không — nếu không ai cũng tự đóng phản
ánh của mình.

Xem phản ánh của người khác trả **404 chứ không 403**: id phản ánh không phải bí mật, nhưng 403 xác
nhận "có tồn tại phản ánh id này" cho người không có quyền đọc — không cần thiết.

## 4. Luồng gửi

1. Bấm "Phản ánh" ở sidebar (hoặc MobileMoreSheet) → điều hướng `/issues` kèm router state
   `{ from, compose: true }` → màn hình mở sẵn form.
2. `POST /system-issues` tạo bản ghi trước (rate limit `WORKFLOW_MUTATION_RATE`).
3. Mỗi ảnh: presign PUT → PUT thẳng MinIO → confirm etag.
4. Toast cảm ơn, form thu lại, bộ lọc về mặc định để dòng vừa gửi nằm trong tầm mắt.

**`page_url` giữ được nhờ chụp lúc bấm menu, không phải lúc submit.** Rời trang lỗi để tới `/issues`
là mất ngữ cảnh; nav gắn `from = pathname + search` vào router state ngay tại thời điểm click
([`reportNavState`](../../frontend/src/app/Sidebar.tsx)). Vào thẳng `/issues` (gõ URL, F5, deep-link
thông báo) thì `from` rỗng — form hiện chip "Gửi từ: …" **xoá được** để người gửi luôn thấy mình đang
khai trang nào. Đang ở sẵn `/issues` thì không kèm `from`: khai "gặp lỗi ở trang phản ánh" gần như
luôn sai.

**Ảnh hỏng giữa chừng giữ nguyên phản ánh** — toast báo "N/5 ảnh tải lên thất bại". Chữ quý hơn ảnh,
và người gửi không có đường quay lại để gõ lại.

**Giới hạn input:** `description` ≤5000 ký tự; `category` đóng theo `Literal`; `client_context` chỉ
nhận 3 key mà trình duyệt thật sự biết (`user_agent`, `viewport`, `app_version`) — **roles/phòng ban
do SERVER snapshot** từ `current_user` lúc create, client không tự khai quyền.

**Chỉ nhận ảnh** (`image/png`, `image/jpeg`) — hẹp hơn `MIME_WHITELIST` chung có chủ đích.

## 5. Máy trạng thái

`any → any` (v1, đơn giản có chủ đích). Ràng buộc riêng của `RESOLVED`:

- `resolution_note` **bắt buộc** khi đích là `RESOLVED` (422 nếu thiếu).
- Vào `RESOLVED`: ghi đè `resolved_by`/`resolved_at`, bắn notification cho người gửi — **mỗi lần**,
  kể cả re-resolve sau khi mở lại.
- Rời `RESOLVED` (mở lại): xoá `resolved_by`/`resolved_at` nhưng **GIỮ `resolution_note`** làm nháp —
  mở lại thường là làm tiếp, không phải làm lại.

Notification cho người gửi **có deep-link** (`target_issue_id`): từ khi mở row-scope `read_own`, người
gửi vào được `/issues/{id}` của mình. Người tự xử lý phản ánh của mình thì không tự nhận notification.
CTA của `SYSTEM_ISSUE_RESOLVED` là "Xem phản ánh" (trước là nhãn "Đã xử lý" — hồi đó không có nút).

## 6. Fan-out notification

Người xử lý được resolve theo **PERMISSION** (query `role_permissions` WHERE
`resource='system_issues' AND action='process'` → `user_roles` → user active), hợp thêm role `admin`,
trừ chính người gửi.

Cố ý KHÔNG dùng `_resolve_role_recipient_ids`: helper đó nhận danh sách role-code cứng nên role custom
tương lai sẽ có nút bấm mà không bao giờ nhận notification — đúng footgun "role nửa quyền" mà
`rbac.py` cảnh báo. Vế `admin` cần thiết vì `permission_cache` cho admin quyền sàn **không đọc**
`role_permissions`: thiếu nó thì admin của env seed trước feature vẫn vào được hàng đợi mà không được báo.

## 7. Upload — vì sao gate là `!= RESOLVED`

Notification bắn cùng transaction lúc tạo. Người xử lý nhanh tay chuyển `PROCESSING` trong lúc người
gửi còn đang PUT ảnh; nếu gate là `== NEW` thì confirm hỏng và mất ảnh không có đường thử lại.

Authz presign/confirm: phải là **chủ phản ánh** VÀ phản ánh **chưa `RESOLVED`**.

Transport giữ presigned PUT + etag nhất quán toàn app (repo vừa hợp nhất về pattern này ở `543b19a`);
TTL import từ nguồn canonical [`core/storage.py`](../../backend/app/core/storage.py) thay vì khai bản
cục bộ thứ 6.

## 8. Giao diện

**Nav:** key `report` trong `NAV_DEFS` ([Sidebar.tsx](../../frontend/src/app/Sidebar.tsx)), icon `send`,
section `system`, đứng trước Thông báo, `to: '/issues'` + `capturesPage: true`. Là NavLink thường nên
được tô sáng khi đang ở `/issues`. Có ở cả 10 persona trong `NAV_BY_PERSONA` (ai cũng phải báo lỗi được).

Key `admin` cũng được thêm vào cả 10 persona: `visibleNavItems` lọc bằng `hasAnyAdminTab` nên chỉ ai
xem được ≥1 tab quản trị mới thấy.

**`/issues` — danh sách là mặt chính, form mở theo yêu cầu.** Đa số lượt vào là để XEM, nên form nằm
sau nút "Gửi phản ánh"; ngoại lệ là đến từ menu (`state.compose`) thì form mở sẵn — bấm menu đó nghĩa
là đang muốn báo lỗi, bắt bấm thêm lần nữa là thừa. State bị **nuốt sau khi đọc**
(`navigate(replace, state: null)`) để F5 hoặc Back về đây không tự bật lại form đã gửi xong; đọc trong
`useEffect` chứ không phải khởi tạo `useState` vì bấm menu khi đang ở `/issues` chỉ đổi state, không remount.

Mặc định lọc **Mới + Đang xử lý** (hàng đợi việc sống); chip đếm lấy từ `meta.counts`, chịu cùng
row-scope nhưng CỐ Ý bỏ qua bộ lọc status — chip chính là bộ chọn, lọc nó thì chip luôn bằng 0.
**Sắp xếp và tìm kiếm chạy ở SERVER** (`order=asc|desc`, `q` bỏ dấu qua `unaccent` trên mô tả /
`page_url` / tên người gửi): sắp hay lọc trên trang đã nhận thì phản ánh tồn lâu nhất / khớp tìm kiếm
ở trang khác không bao giờ hiện. Ô tìm chờ gõ xong 300ms; đổi `q` hoặc thứ tự là về trang 1.
Cột: trạng thái · loại · mô tả (2 dòng) · **người gửi** (chỉ khi có quyền xử lý — danh sách toàn của
mình thì lặp tên vô nghĩa) · trang (rút gọn) · thời gian tương đối · chevron. **Cả dòng** bấm được
(`onClick` trên `<tr>`, nhường click cho `a,button` bên trong) — giống list Ý tưởng/Nhiệm vụ:
`.table tbody tr` có sẵn `cursor:pointer` + hover toàn hàng, chỉ để mỗi ô mô tả dẫn được thì người
dùng bấm ô khác sẽ tưởng trang hỏng.

**Form `ReportProblemForm`** (panel inline, không phải modal) — mô tả (autofocus) → phân loại pills
(`radiogroup`) → ảnh (kéo thả / chọn / dán Ctrl+V) → chip "Gửi từ" → Huỷ/Gửi.

**`/issues/{id}`:** mô tả + ảnh trước, context kỹ thuật thu gọn, sau đó tách theo quyền — người xử lý
thấy ô ghi chú + thanh đổi trạng thái; người gửi thấy khối "Kết quả xử lý" chỉ-đọc (chưa xử lý thì nói
rõ sẽ được báo, không để trống gây hoang mang).

**Đường cũ:** `/admin/issues` và `/admin/issues/:id` redirect sang `/issues*` — thông báo cũ trong hộp
thư vẫn còn trỏ tới đó.

**Token:** chip trạng thái Mới = navy-wash · Đang xử lý = ochre-wash · Đã xử lý = forest-tint. Chip
phân loại để **neutral** có chủ đích — 4 màu riêng cho 4 loại biến bảng thành cầu vồng.

## 9. Vì sao thiết kế như vậy

- **Một màn hình gộp, thay cho modal + tab quản trị (đổi so với v1, 2026-07-30):** bản đầu chọn
  "gửi là xong" — modal bật tại chỗ, người gửi không có màn theo dõi. Đổi vì hai lý do. (a) Tách đôi
  làm người xử lý phải nhớ "gửi ở sidebar, xem ở Quản trị" cho cùng một việc. (b) Người gửi bắn xong
  là mù tịt, không tra cứu lại được — kênh phản ánh không khép được vòng phản hồi thì lần sau người ta
  quay lại Zalo. Giá phải trả là `page_url`, được bù bằng cách chụp lúc bấm menu (§4). Form vẫn giữ
  đúng độ rẻ cũ: 2 trường bắt buộc, ảnh dán Ctrl+V.
- **Vẫn giữ "gửi là xong" ở phần cốt lõi:** không hội thoại 2 chiều, không sửa/rút phản ánh đã gửi.
  Người gửi chỉ đọc trạng thái + kết quả.
- **Có ảnh ngay từ v1** (thay vì bản tối giản không đính kèm): screenshot là bằng chứng đắt nhất cho
  lỗi hiển thị/số liệu, và thời điểm wire thuận lợi khi `_attachment_pipeline` vừa refactor shared.
- **Tách permission riêng ngay từ đầu** dù hiện chỉ admin dùng: rẻ hôm nay, đắt nếu để mai.
- **Bác multipart upload:** repo vừa hợp nhất upload về presigned+etag; multipart sẽ là transport đơn
  độc đi ngược chuẩn.

## 10. Bẫy vận hành

**Baseline `001` sửa tại chỗ → env ĐÃ stamp không nhận bảng mới.** `alembic upgrade head` là no-op
trên các env đó, endpoint sẽ 500 âm thầm. Trước khi ship phải dump-reseed (hoặc apply tay 2 bảng +
cột + trigger). Dev dùng `make reset-db`; `ptsc_test` phải rebuild tay (DROP SCHEMA + upgrade) vì
trigger là raw SQL, `create_all` không sinh ra.

Downgrade của khối này dùng `IF EXISTS` — DB stamp trước ngày thêm feature thiếu đúng các object đó,
drop trần sẽ làm `make reset-db` chết ngay bước downgrade.

Quota dung lượng + lifecycle MinIO cho prefix `issues/` chưa làm (upload
presign-không-confirm ở đó cũng thành orphan y hệt).
