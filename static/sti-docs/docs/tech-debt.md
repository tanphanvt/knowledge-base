# Sổ nợ kỹ thuật PTSC STI

**Lượt 1:** 2026-12-08 · `dev` @ `54c6f89c` · **25 món** · ≈40 ngày kỹ sư (tính trần theo
thang ở §1.8)

**Phạm vi:** BE (đồng thời và giao dịch · hiệu năng ngoài đường đọc chính) · FE (trạng thái
server, độ mượt, phiên) · lưới test và E2E · vận hành theo dấu vết trong repo. Chỉ đọc mã: không
chạy app, không `EXPLAIN`, không tái hiện race, không lên máy chủ.

> **Sổ này bắt đầu lại từ 2026-12-08** theo quyết định của chủ dự án. Sổ trước (bốn lượt, từ
> 2026-09-02 tới 2026-11-27) đã gỡ khỏi repo; cần tra thì đọc bằng git:
> `git show 54c6f89c:docs/tech-debt.md` và
> `git show 54c6f89c:docs/archive/tech-debt-luot-1-3.md`.
>
> **Từ 2026-12-09 sổ chỉ giữ đúng 25 món của lượt 1**, cũng theo quyết định của chủ dự án:
> bốn món vận hành mang sang từ sổ trước (HT-20 · HT-25 · HT-27 · PT-05) và cả `TODOS.md` đã
> gỡ. Cần tra thì `git show 1026bcef:docs/tech-debt.md` và `git show 1026bcef:TODOS.md`.
>
> **Mã món nối tiếp dãy cũ, không đánh lại từ 01.** Sổ trước dừng ở HT-28 · KT-45 · MA-73 ·
> TE-21 · PT-09 · TL-13, và các mã ấy còn nằm trong khoảng 970 chú thích mã, tên test và thông
> điệp commit. Đánh lại từ 01 thì một mã mang hai nghĩa. Mọi mã không có trong sổ này là món của
> sổ trước.
>
> **Đây là sổ sống.** Nội dung khảo sát giữ nguyên như ngày lập; cột **TT** ở §1.3 và bảng §0
> cập nhật mỗi lần trả nợ. Nợ mới phát hiện giữa hai lượt ghi vào lượt rà soát kế tiếp; món đã
> trả thì gạch ở ĐÂY, đừng chép sang chỗ khác.

**Ký hiệu:** ✅ đã trả · ◐ trả một phần (phần còn lại ghi ngay trong ô ghi chú) · — chưa đụng.

### Sổ nào ghi gì

Ba nơi cùng ghi «việc còn nợ» là ba nơi cùng thiếu. Phân vai một lần, đừng chép chéo:

| Sổ | Giữ cái gì | KHÔNG giữ cái gì |
|---|---|---|
| **`docs/tech-debt.md`** (file này) | Sổ nợ kỹ thuật DUY NHẤT: trạng thái mọi món (§0) + lượt mới nhất (§1), mỗi món có điểm ưu tiên và trạng thái trả | Việc đang làm dở; hạng mục go-live |
| [`docs/code-standards.md` §11](code-standards.md) | QUY TẮC boy-scout: đụng thì trả cái gì | Danh sách hàm/file cụ thể — nằm ở ratchet ([`test_function_size_ratchet.py`](../backend/tests/test_function_size_ratchet.py), [`large-files.lock.test.ts`](../frontend/src/test/large-files.lock.test.ts)) |
| [`docs/operations/go-live-checklist.md`](operations/go-live-checklist.md) | Mục CHẶN go-live + mục sau go-live, tick kèm bằng chứng | Nợ kỹ thuật không chặn phát hành |
| `docs/superpowers/` — CHỈ ở máy, nằm trong `.gitignore` | Nháp spec/plan/review của quy trình superpowers khi đang làm một tính năng | Không vào repo: xong việc thì gộp phần còn hiệu lực vào `features/`/ADR |

Quy tắc kiểm chứng: một món chỉ được nằm ở ĐÚNG MỘT sổ; sổ khác nhắc tới nó thì nhắc bằng
**liên kết**, không chép nội dung. Danh sách cụ thể (hàm dài, file to, form không validate)
sống trong **test**, không sống trong docs — docs không tự biết là nó đã cũ.

## 0. Trạng thái trả nợ

**Lượt 1 (2026-12-08): 25/25 món đã trả (Pha 0, 1 và 2 xong 2026-12-09).** Bảng ưu tiên ở §1.3;
cột TT ở đó là nơi gạch. Trả món nào thì thêm một hàng vào bảng dưới: ngày, đã làm gì, và phần
còn lại nếu chưa xong.

| Mã | TT | Ngày | Đã làm gì |
|---|:-:|---|---|
| **KT-46** | ✅ | 2026-12-09 | Client MinIO: `urllib3` timeout 5 s kết nối / 60 s đọc, thử lại 2 lần; executor riêng 8 luồng cho storage nên bcrypt không xếp hàng sau MinIO. msal đặt `timeout=15` mỗi lượt gọi. **Cố ý KHÔNG cache msal app** như «Cách trả» gợi ý: token cache của app giữ token của người vừa đăng nhập, dùng chung cho cả tiến trình là giữ token của mọi người. |
| **KT-47** | ✅ | 2026-12-09 | Vế so mã so cột trần với tham số đã `upper()` (mã SKCT/NV luôn sinh in hoa) thay vì bọc `upper()` quanh cột → planner gộp `uq_*_code` với index trigram bằng `BitmapOr` (200k hàng: 370 ms → 0,25 ms). EXPLAIN khoá ở pytest (`test_search_query_can_use_indexes_on_both_sources`), không ở script đánh giá như «Cách trả» gợi ý. |
| **KT-48** | ✅ | 2026-12-09 | `apply_sort` bỏ `NULLS LAST` cho cột NOT NULL không qua join; migration `015` thêm `ix_proposals_created_at` (`CONCURRENTLY`). Sort mặc định từ Seq Scan + Sort thành Index Scan Backward. |
| **KT-49** | ✅ | 2026-12-09 | Tầng 1 neo ở SQL: Ban TGĐ chỉ nạp hồ sơ chờ chính mình (phân loại is_current, phiếu giao PENDING), HĐ Nhiệm vụ chỉ nạp hồ sơ của ghế (`record_id`), Thư ký riêng NCTQ chỉ nạp hồ sơ ở cửa của sếp (kể cả điều chỉnh KH trong `IMPLEMENTING`). `APPROVED` rời tập của Ban TGĐ và BPĐM vì không luật nào của họ xét nó. Tầng 1 chỉ nạp ba cột; `Task` trọn chỉ nạp cho trang trả về. **Bỏ hẳn trần 300** thay vì «ghi log khi chạm trần» như «Cách trả»: trần chính là chỗ cắt việc im lặng và làm `total` đếm thiếu; sửa câu tương ứng ở ADR-0020. Test: 301 việc của BPĐM đếm đủ; hồ sơ chờ TGĐ không bị 300 hồ sơ khác đẩy rơi; tầng 2 chỉ nhận ứng viên đúng neo; thêm test cho hai cửa Thư ký NCTQ chưa ai phủ (phân công, điều chỉnh KH). Thử phá: gỡ ghế Chủ tịch/Phó khỏi neo HĐ → 2 test đỏ; neo điều chỉnh KH sai trạng thái → 1 test đỏ. **Còn lại:** BPĐM vẫn nạp mọi hồ sơ ở trạng thái thường trực (đó đúng là việc của họ); chưa đo trên dữ liệu thật. |
| **KT-50** | ✅ | 2026-12-09 | `/auth/microsoft/login` có trần riêng `SSO_START_RATE` 60/phút/IP (hằng ở `core/limiter.py`, cùng lý lẽ NAT với `/client-errors`); callback và `POST /auth/login` giữ 5/phút. Chưa xác nhận topology mạng như «Cách trả» đặt điều kiện: nới bước khởi động vô hại dù topology thế nào, vì bước này không nhận mật khẩu. **Còn lại:** nếu một Đơn vị ra chung một IP thì đăng nhập bằng MẬT KHẨU vẫn 5/phút/IP — chỉ chạm tới người không đi SSO. |
| **MA-74** | ✅ | 2026-12-09 | `_cs_reward_amount` và gợi ý tiền ở presenter đọc bảng tiền theo `auto_outcome` của vòng CS (cùng nguồn với `reward_report_service`), không theo `recognition_type` mà `conclude_tct` xoá khi trượt. Fixture test dựng đúng trạng thái luồng thật. |
| **MA-75** | ✅ | 2026-12-09 | Lần lỗi thứ n chờ min(2^n, 60) phút, 12 lần (~7 giờ SMTP ngừng) mới `FAILED`; một lượt xả lô tới khi lô không đầy; thư không gắn thông báo đi trước. Không thêm cột (mốc chờ tính từ `updated_at`). **Còn lại:** vẫn một kết nối SMTP mỗi thư (xả hết hàng đợi đã gỡ trần thông lượng); `FAILED` vẫn không có cửa gửi lại. |
| **MA-76** | ✅ | 2026-12-09 | Namespace `AdvisoryLockNs.MEETING`, khoá ở `load_for_write` — cửa chung của sửa nháp, gửi thư mời, điểm danh, đóng, tệp — trước khi đọc `status`. |
| **MA-77** | ✅ | 2026-12-09 | Ba cửa xoá tệp (Ý tưởng, Nhiệm vụ, Kỳ họp) gỡ object qua `remove_object_on_commit` — chạy sau commit gốc, rollback thì bỏ. `_cover_pipeline` giữ nguyên (đánh đổi đã ghi ở mã). **Còn lại:** tiến trình dừng giữa commit và lượt gỡ thì object sót; job mồ côi không quét object của hàng đã xoá mềm. |
| **MA-78** | ✅ | 2026-12-09 | Trang Thông báo giữ bản chụp của thông báo vừa bấm làm nguồn cuối cho ô chi tiết; đánh dấu đã đọc dùng `mutate`, hết unhandled rejection khi lỗi. |
| **MA-79** | ✅ | 2026-12-09 | `start_round` chặn mở vòng khi mọi Ủy viên chấm đều thuộc phía tác giả (`ValidationError` nói cách gỡ: bổ sung Ủy viên). Test cho cả vòng CS lẫn TCT. |
| **MA-80** | ✅ | 2026-12-09 | Khoá gốc `ACTION_CENTER_ROOT_KEY` · `DASHBOARD_ROOT_KEY` ở `lib/constants/query-roots.ts`; hai helper làm mới cả hai, tín hiệu SSE làm mới «Việc cần tôi làm». |
| **MA-81** | ✅ | 2026-12-09 | `invalidateProposal`/`invalidateTask` trả `Promise.all`; 16 mutation chuyển bước Ý tưởng và 41 mutation Nhiệm vụ sang `onSettled`, modal quyết định làm mới cả khi lỗi. Hook lưu form giữ `onSuccess`. |
| **MA-82** | ✅ | 2026-12-09 | Sáu trang danh sách (Ý tưởng, Nhiệm vụ, Kỳ họp, Thư viện, Thành viên, Tiếp nhận) gắn `aria-busy` theo `isPlaceholderData` + mờ dần. Test riêng mới có ở Ý tưởng và Nhiệm vụ. |
| **MA-83** | ✅ | 2026-12-09 | `RouteError` nhận lỗi nạp chunk (Chromium · Firefox · Safari · CSS) → tự tải lại một lần, chốt `sessionStorage` 10 s chặn vòng lặp. Route không-path mang `errorElement` giữ lỗi trang con trong AppShell. Khung cắt ảnh lazy có ErrorBoundary riêng: toast, bỏ qua ảnh, KHÔNG tải lại. **Cố ý không** gắn listener `vite:preloadError` toàn cục như «Cách trả» gợi ý: nó bắn cả cho preload khi rê chuột và cho chunk khung cắt ảnh — tải lại ở đó là mất dữ liệu wizard đang nhập. |
| **MA-84** | ✅ | 2026-12-09 | Font tự host qua `@fontsource-variable/exo-2` + `roboto-mono` (ghim 5.3.1). Plugin Vite `fontPreload` preload ba tệp Exo 2 nét thường (latin · latin-ext · vietnamese — chữ Việt cần đủ ba) theo tên đã hash. Font dự phòng Arial/Courier New chỉnh `size-adjust` theo `@capsizecss/metrics`; CSP còn `font-src 'self'`. Kiểm trên Chromium dưới đúng CSP production: 0 request ra ngoài, 0 vi phạm. |
| **MA-85** | ✅ | 2026-12-09 | Nhịp nối lại SSE = sàn 15 s + giãn ngẫu nhiên 0–15 s. |
| **MA-86** | ✅ | 2026-12-09 | `AsyncIOScheduler(job_defaults={"misfire_grace_time": 600, "coalesce": True})`. |
| **MA-87** | ✅ | 2026-12-09 | `refreshAccessToken` so `sub` của token mới với người dùng của phiên (trừ lúc mạo danh): lệch thì tải lại trang, không nhận token. Interceptor không gọi logout ở nhánh này — logout sẽ thu hồi cookie của người kia. |
| **MA-88** | ✅ | 2026-12-09 | axios `timeout` 30 s (`REQUEST_TIMEOUT_MS`; upload `fetch` và SSE không dính). `networkMode: 'always'` đặt ở `defaultOptions` của mọi mutation, không riêng luồng workflow: mất mạng thì báo lỗi ngay, không xếp hàng tự gửi lại. |
| **TE-22** | ✅ | 2026-12-09 | Helper `createMemberAuthoredProposal`: hai tài khoản chỉ mang `member`, chủ hồ sơ tự nộp và tự đặt đồng tác giả. Test 1 của `proposal-implementation` đi luồng thường: tác giả lập kế hoạch, nộp báo cáo; đồng tác giả đồng thuận; Trưởng BPCT duyệt; Thư ký HĐ SKCT mở vòng Cơ sở — bấm UI bằng đúng người, assert `created_by` là tác giả thường. `proposal-feasibility`: tác giả bấm «Nộp lại ý tưởng» thay vì gọi API. 2 lượt × 4/4 xanh. **Còn lại:** các nút ở «Vì sao quan trọng» ngoài ba việc của «Cách trả» vẫn chưa có spec (nộp lại ở `REJECTED_AT_*`, «Dừng ý tưởng», đi tắt trong wizard, Lãnh đạo trả lại/từ chối, rút đồng thuận, kết luận CS ra CT/trượt, TCT từ chối, khả thi `cross`); `createReportedProposal`/`createRecognizedProposal` vẫn dưới tên admin. |
| **TE-23** | ✅ | 2026-12-09 | `tests/test_workflow_http_roles.py`: một test đi từ tạo hồ sơ tới `AWARDED_TCT`, mỗi bước là một request của đúng người giữ ghế (qua cửa thật `plan/submit`), kiểm chuỗi `(status, changed_by)` ở `/history` — admin không xuất hiện. Bảy cửa, mỗi cửa: người sai vai 403 và hồ sơ đứng yên, rồi đúng người qua. Thử đột biến: gắn `conclude-tct` sang ô `conclude_cs` → cả hai test đỏ. **Còn lại:** biên bản họp, tệp minh chứng đi tắt và tổ chức dựng bằng fixture; nhánh khả thi `cross` (5+2N lớp) chưa đi. |
| **TE-24** | ✅ | 2026-12-09 | `tests/test_task_read_fields_complete.py` đọc AST của `build_task_read`: mọi khoá bơm phải là field `TaskRead`, mọi field phải có chỗ điền (thuộc tính ORM hoặc khoá bơm). Gõ sai thử `can_approve` → cả ba test đỏ. |
| **TE-25** | ✅ | 2026-12-09 | BE: `tests/test_task_workflow_http_roles.py` — nhóm A, B, C đi từ tạo Nhiệm vụ tới `CLOSED`, mỗi bước là một request của đúng người giữ ghế (người Thực hiện ≠ người Kiểm tra ≠ Trưởng BPCT; NCTQ đích danh; Hội đồng NV; BPĐM; tệp qua `signed-url` + `attachments`); cuối luồng so chuỗi `(trạng thái, người bấm)` ở `/history`. Bảy cửa đúng vai/sai vai kèm mã lỗi thật (`TASK_NOT_DOSSIER_CHECKER`, `TASK_NOT_LEAD_HEAD`, `TASK_NOT_APPROVER`, `TASK_NOT_ASSIGNMENT_AUTHORITY`, `TASK_ATTACHMENT_NOT_LEAD_DEPT`, `TASK_AWARD_NOT_EVALUATOR`, `PERMISSION_DENIED`). Thử phá: tắt `assert_lead_head` → Trưởng Bộ phận nêu phê duyệt được hồ sơ, test đỏ; tắt cửa người Kiểm tra → người soạn tự kiểm được, test đỏ. E2E: `task-multirole.spec.ts` (`@critical`, cổng 30 → 31) — nhóm B tới `CLOSED`, 8 người đăng nhập lần lượt; bấm thật «Phê duyệt», «Trình kiểm tra», «Kiểm tra: Đạt», «Phê duyệt & Nộp hồ sơ», «Đính kèm hợp đồng đã ký», «Xác nhận đã ký hợp đồng», «Chuyển Hậu kiểm», hai ghi nhận kết thúc và «Đóng Nhiệm vụ»; ở mỗi chỗ kiểm thêm người sai ghế không thấy nút. Không tìm thấy lỗi sản phẩm. **Còn lại:** nhánh trả về/từ chối (trả hồ sơ, Hội đồng từ chối, `NOT_APPROVED`, FM07 từ chối, `NOT_ELIGIBLE`, từ chối nhận giải), điều chỉnh KH và ý kiến Thư ký NCTQ chưa đi trên chuỗi liền; E2E chưa đi nhóm A, các bước FM07/kế hoạch/FM09/FM10–FM12 đi API bằng token đúng người chứ chưa bấm UI; `tests/e2e/` chưa có lint. |
| **TE-26** | ✅ | 2026-12-09 | `@/test/msw`: `json<T>()` / `jsonError()` dựng envelope BE, `partial<T>()` thay `as never`; `T` bắt buộc khai nên khoá sai tên hay sai kiểu đỏ ở typecheck. Chuyển `taskActions.test.ts`, `TaskActionInlineZone.test.tsx` và hai test hook Nhiệm vụ — lộ hai fixture cũ (thiếu 3 cờ `can_*`, thừa `code_prefix`), không lệch FE/BE ở mã production. Luật eslint chặn `HttpResponse.json` ở test; 114 file cũ miễn qua `msw-json-exempt.json`, lock test ghim trần và chỉ cho hạ. **Còn lại:** 114 file đó chuyển dần khi đụng. |

## 1. Lượt 1 · 2026-12-08

**Ngày:** 2026-12-08 · **Nhánh:** `dev` @ `54c6f89c` · **Phạm vi:** bốn lát chỉ đọc — BE đồng
thời và giao dịch · BE hiệu năng ngoài đường đọc chính · FE độ mượt và lỗi · lưới test và E2E ·
**25 món mới** · tổng ≈40 ngày kỹ sư (trần)

Mã tiếp nối: KT-46, MA-74, TE-22. Lượt này không có món HT · PT · TL.

### 1.1 Kết luận

Mã nguồn khoẻ: mọi cửa chuyển trạng thái của Ý tưởng và Nhiệm vụ đều cầm khoá trước khi đọc,
một commit duy nhất ở `get_db`, SSE chỉ phát sau commit, cache RBAC fail-closed, refresh token
một lượt (§1.7). Nợ của lượt này nằm ở bốn chỗ:

- **Đường hiếm đi chưa ai đi hết.** Hồ sơ trượt cấp TCT không nhập được khen thưởng cấp Cơ sở
  (MA-74); vòng chấm mở với 0 người chấm thì kẹt (MA-79); kỳ họp gửi thư mời không khoá (MA-76);
  xoá tệp gỡ object trước khi commit (MA-77).
- **Lưới chịu lỗi của dịch vụ ngoài.** MinIO treo kéo sập đăng nhập (KT-46); SMTP ngừng 8 phút là
  mất thư (MA-75); tab mở từ trước lần deploy không có đường hồi phục (MA-83); font tải từ
  Google chặn render (MA-84); mọi tab nối lại SSE cùng một giây (MA-85).
- **Giao diện chậm một nhịp so với dữ liệu.** «Việc cần tôi làm» không làm mới sau thao tác
  (MA-80); toast báo xong khi dữ liệu mới chưa về (MA-81); bảng đổi trang không có tín hiệu đang
  tải (MA-82); tab «Chưa đọc» tự trống (MA-78).
- **Test chạy bằng admin và dựng trạng thái tắt.** Trong khoảng 100 commit `fix` gần nhất, lớp
  lỗi lặp nhiều nhất (ít nhất 8 commit) là nút hiện cho người bấm vào thì 403, hoặc mất nút với
  đúng người cần. Sàn admin trong E2E và fixture chèn thẳng trạng thái muộn che đúng lớp này
  (TE-22 · TE-23 · TE-24 · TE-25 · TE-26).

**Thứ tự đề xuất:**

1. **KT-46** — MinIO treo là không ai đăng nhập được · ≤1 ngày · 35 đ
2. **MA-74** — hồ sơ trượt TCT không nhập được khen thưởng cấp Cơ sở · ≤1 ngày · 35 đ
3. **MA-75** — email mất hẳn khi SMTP ngừng quá khoảng 8 phút · ≤1 ngày · 35 đ
4. **MA-81** — toast báo xong khi dữ liệu mới chưa về · ≤1 ngày · 35 đ
5. **MA-76 · TE-24 · MA-80** — ba món ≤1 ngày, mỗi món 30 đ

### 1.2 Bức tranh theo hạng mục

| Hạng mục | Số món | Làm ngay (≥30) | Điểm cao nhất | Nhận xét |
|---|---:|---:|---:|---|
| HT · Hạ tầng | 0 | 0 | — | Không có món mới |
| KT · Kiến trúc | 5 | 1 | 35 | Tài nguyên dùng chung không có trần chờ; ba câu truy vấn không dùng được index |
| MA · Mã nguồn | 15 | 5 | 35 | Sáu lỗi ở đường hiếm đi; còn lại là giao diện chậm một nhịp và lưới chịu lỗi mỏng |
| TE · Kiểm thử | 5 | 1 | 30 | Sàn admin và fixture trạng thái muộn che lớp lỗi «nút hiện khác cửa ghi» |
| PT · Phụ thuộc | 0 | 0 | — | Không có món mới |
| TL · Tài liệu | 0 | 0 | — | Không soát ở lượt này |
| **Tổng** | **25** | **7** | **35** | ≈40 ngày kỹ sư (trần) |

### 1.3 Bảng ưu tiên

Ưu tiên = (Tác động + Rủi ro) × (6 − Công sức), tối đa 50. Mức: ≥30 Làm ngay · 20–29 Sprint tới ·
<20 Theo nhịp đụng. TT: — chưa đụng · ◐ trả một phần · ✅ đã trả.

| # | Mã | TT | HM | Món nợ | TĐ | RR | CS | Điểm | Mức | Pha |
|--:|---|:-:|---|---|--:|--:|--:|--:|---|:-:|
| 1 | KT-46 | ✅ | KT | Client MinIO không timeout (mặc định chờ 5 phút, thử 5 lần) và dùng chung thread pool với bcrypt: MinIO treo là không ai đăng nhập được | 2 | 5 | 1 | **35** | Làm ngay | 0 |
| 2 | MA-74 | ✅ | MA | Hồ sơ trượt cấp TCT không nhập được khen thưởng cấp Cơ sở (422); test xanh vì dựng trạng thái luồng thật không tạo ra | 3 | 4 | 1 | **35** | Làm ngay | 0 |
| 3 | MA-75 | ✅ | MA | Outbox email thử 5 lần cách nhau 2 phút rồi `FAILED`, không có cửa gửi lại; thông lượng 25 mail/phút, mail đặt lại mật khẩu xếp sau mail nhắc SLA | 3 | 4 | 1 | **35** | Làm ngay | 0 |
| 4 | MA-81 | ✅ | MA | Helper invalidate trả `void`: mutation workflow «xong» trước khi dữ liệu mới về; lỗi lệch trạng thái không làm mới trang | 4 | 3 | 1 | **35** | Làm ngay | 0 |
| 5 | MA-76 | ✅ | MA | Kỳ họp gửi thư mời và sửa danh sách mời không có khoá: gửi trùng, thư đi cho danh sách cũ, 500 vì unique | 2 | 4 | 1 | **30** | Làm ngay | 0 |
| 6 | TE-24 | ✅ | TE | `TaskRead` không có chốt «điền đủ trường»: gõ sai một khoá cờ là nút biến mất với mọi người, không test nào đỏ | 2 | 4 | 1 | **30** | Làm ngay | 0 |
| 7 | MA-80 | ✅ | MA | «Việc cần tôi làm» và số liệu dashboard không được làm mới sau thao tác hay khi SSE báo việc mới | 4 | 2 | 1 | **30** | Làm ngay | 0 |
| 8 | TE-22 | ✅ | TE | E2E Ý tưởng luôn cho admin làm chủ hồ sơ, nửa sau chỉ đi tắt: nhiều nút chưa từng được bấm bằng vai thật | 3 | 4 | 2 | **28** | Sprint tới | 1 |
| 9 | TE-23 | ✅ | TE | Bảy cửa workflow không có test HTTP ở pytest; chưa hồ sơ nào đi trọn luồng qua HTTP với đổi vai thật | 3 | 4 | 2 | **28** | Sprint tới | 1 |
| 10 | MA-79 | ✅ | MA | Vòng chấm mở với 0 người được chấm thì hồ sơ kẹt ở `CS_EVALUATING`, không có lối ra | 1 | 4 | 1 | **25** | Sprint tới | 1 |
| 11 | MA-85 | ✅ | MA | SSE nối lại sau đúng 15 giây, không giãn ngẫu nhiên: sau restart mọi tab dội về cùng một giây | 2 | 3 | 1 | **25** | Sprint tới | 0 |
| 12 | MA-82 | ✅ | MA | Bảng danh sách giữ hàng cũ khi đổi trang, lọc, sort mà không có tín hiệu đang tải | 3 | 2 | 1 | **25** | Sprint tới | 0 |
| 13 | MA-83 | ✅ | MA | Không có đường hồi phục khi chunk tải hỏng sau deploy; modal cắt ảnh lười nằm ngoài router | 3 | 3 | 2 | **24** | Sprint tới | 1 |
| 14 | MA-77 | ✅ | MA | Ba cửa xoá tệp gỡ object MinIO trước khi commit: rollback thì hàng tệp còn mà tệp mất | 1 | 4 | 2 | **20** | Sprint tới | 1 |
| 15 | MA-86 | ✅ | MA | Scheduler dùng mặc định `misfire_grace_time` 1 giây: trễ đúng giờ chạy là bỏ lượt của ngày | 1 | 3 | 1 | **20** | Sprint tới | 0 |
| 16 | MA-87 | ✅ | MA | Hai tài khoản trên cùng trình duyệt: tab cũ lặng lẽ nhận token của người kia | 1 | 3 | 1 | **20** | Sprint tới | 1 |
| 17 | KT-49 | ✅ | KT | «Nhiệm vụ chờ tôi xử lý» nạp tới 300 hồ sơ rồi lọc bằng Python; vượt 300 thì cắt im lặng | 2 | 3 | 2 | **20** | Sprint tới | 2 |
| 18 | TE-26 | ✅ | TE | 509 payload MSW ở test FE đều là literal không ép kiểu theo `api.gen.ts` | 2 | 3 | 2 | **20** | Sprint tới | 1 |
| 19 | MA-84 | ✅ | MA | Font tải từ Google Fonts bằng stylesheet chặn render | 3 | 2 | 2 | **20** | Sprint tới | 1 |
| 20 | MA-88 | ✅ | MA | Request FE không có timeout; mutation bị treo khi offline rồi tự gửi lại khi có mạng | 2 | 2 | 1 | **20** | Sprint tới | 1 |
| 21 | KT-47 | ✅ | KT | Tìm ở Thư viện tri thức và ô cảnh báo trùng: vế so mã làm mất index trigram | 2 | 2 | 1 | **20** | Sprint tới | 1 |
| 22 | KT-48 | ✅ | KT | Sort mặc định `NULLS LAST` không dùng được index; `proposals` chưa có index `created_at` | 2 | 2 | 1 | **20** | Sprint tới | 1 |
| 23 | KT-50 | ✅ | KT | Trần 5 lượt/phút theo IP áp cả cho bước khởi động SSO | 2 | 2 | 1 | **20** | Sprint tới | 2 |
| 24 | MA-78 | ✅ | MA | Tab «Chưa đọc» của Thông báo: bấm một thông báo thì ô chi tiết tự trống | 3 | 1 | 1 | **20** | Sprint tới | 1 |
| 25 | TE-25 | ✅ | TE | Luồng Nhiệm vụ KHCN chưa từng chạy bằng hai người khác nhau ở tầng nào; nửa sau không có chuỗi liền | 2 | 4 | 3 | **18** | Theo nhịp đụng | 2 |

### 1.4 Lộ trình trả nợ song song với feature

#### Pha 0 · Vá nhanh

_Làm xen trong sprint này · mỗi món ≤1 ngày_ · 10 món · ≈10 ngày kỹ sư theo thang (trần; đa số
là việc vài giờ) · **xong cả 10 món 2026-12-09, một MR vào `dev`**

- ✅ **KT-46** (≤1 ngày, 35 đ) — timeout cho client MinIO, executor riêng cho storage
- ✅ **MA-74** (≤1 ngày, 35 đ) — suy khung thưởng từ vòng CS đã chốt, sửa fixture test
- ✅ **MA-75** (≤1 ngày, 35 đ) — giãn cách thử lại, xả tới hết hàng đợi, ưu tiên mail không gắn
  thông báo
- ✅ **MA-81** (≤1 ngày, 35 đ) — helper trả `Promise`, luồng workflow chuyển sang `onSettled`
- ✅ **MA-76** (≤1 ngày, 30 đ) — khoá advisory theo `meeting_id`
- ✅ **TE-24** (≤1 ngày, 30 đ) — test cấu trúc cho `TaskRead` theo khuôn của `ProposalRead`
- ✅ **MA-80** (≤1 ngày, 30 đ) — root key trung lập, invalidate ở hai helper và ở tín hiệu SSE
- ✅ **MA-85** (≤1 ngày, 25 đ) — giãn ngẫu nhiên 0–15 giây khi nối lại
- ✅ **MA-82** (≤1 ngày, 25 đ) — `isPlaceholderData` thành `aria-busy` + giảm độ đậm
- ✅ **MA-86** (≤1 ngày, 20 đ) — khai `job_defaults` cho scheduler

#### Pha 1 · Lưới an toàn

_Sprint tới_ · 12 món · ≈21 ngày kỹ sư · **xong cả 12 món 2026-12-09, một MR vào `dev`**

- ✅ **TE-22** (2–3 ngày, 28 đ) — helper tạo hồ sơ dưới tên tác giả thường, đi luồng thường
- ✅ **TE-23** (2–3 ngày, 28 đ) — một test đi trọn luồng qua HTTP với đổi vai thật
- ✅ **MA-79** (≤1 ngày, 25 đ) — chặn mở vòng khi số người chấm sau khi trừ bằng 0
- ✅ **MA-83** (2–3 ngày, 24 đ) — listener `vite:preloadError`, `errorElement` trong shell
- ✅ **MA-77** (2–3 ngày, 20 đ) — dời xoá object sang sau commit
- ✅ **MA-87** (≤1 ngày, 20 đ) — so `sub` của token mới với người dùng của phiên
- ✅ **TE-26** (2–3 ngày, 20 đ) — helper `json<T>()` ép kiểu theo `api.gen.ts`
- ✅ **MA-84** (2–3 ngày, 20 đ) — tự host woff2
- ✅ **MA-88** (≤1 ngày, 20 đ) — timeout mặc định, `networkMode` cho mutation
- ✅ **KT-47** (≤1 ngày, 20 đ) — so mã bằng cột trần hoặc tách UNION
- ✅ **KT-48** (≤1 ngày, 20 đ) — bỏ `NULLS LAST` cho cột NOT NULL, migration `015`
- ✅ **MA-78** (≤1 ngày, 20 đ) — giữ bản chụp của thông báo đang chọn

#### Pha 2 · Trước khi mở rộng

_Trước khi mở cho 17 Đơn vị hoặc bật menu Nhiệm vụ ở production_ · 3 món · ≈8,5 ngày kỹ sư ·
**xong cả 3 món 2026-12-09, một MR vào `dev`**

- ✅ **KT-49** (2–3 ngày, 20 đ) — đẩy vế neo của hàng đợi Nhiệm vụ xuống SQL
- ✅ **KT-50** (≤1 ngày, 20 đ) — xác nhận topology mạng của Đơn vị rồi mới quyết nới
- ✅ **TE-25** (~1 tuần, 18 đ) — spec và test HTTP cho luồng Nhiệm vụ bằng nhiều vai

### 1.5 Chi tiết theo hạng mục

#### KT · Kiến trúc (Architecture debt)

##### KT-46 — Client MinIO không có timeout và dùng chung thread pool với bcrypt

- **Bằng chứng:** `backend/app/core/storage.py:82` dựng `Minio(...)` không truyền `http_client`.
  Bản minio cài trong `.venv` mặc định `Timeout(connect=300, read=300)` và `Retry(total=5)`
  (`minio/api.py:169-176`). `storage.py:101-104` chạy mọi lời gọi trên default executor của
  asyncio — cùng pool với bcrypt (`backend/app/core/security.py:33,38`), msal và render
  docx/xlsx. Pool này có `min(32, số CPU + 4)` luồng, máy production 8 vCPU là 12. Mỗi lần tải
  tệp gọi `stat_object` qua mạng (`attachment_service.py:496`). `sso_service.py:50-55` dựng
  `ConfidentialClientApplication` mới ở mỗi lần gọi.
- **Vì sao quan trọng:** MinIO treo thì khoảng 12 người bấm tải tệp là hết luồng. Từ đó bcrypt
  xếp hàng, không ai đăng nhập được, và mỗi request kẹt giữ một kết nối DB tới 5 phút. Một dịch
  vụ phụ kéo sập cửa chính.
- **Cách trả:** truyền `urllib3.PoolManager` với timeout vài giây và retry thấp; tách executor
  riêng cho storage để bcrypt không xếp hàng sau nó; cache msal app và đặt timeout.
- **Điểm:** Tác động 2 · Rủi ro 5 · Công sức 1 (≤1 ngày) → **35** · hạng #1 · Làm ngay · Pha 0
- **Độ chắc:** cấu hình client, mặc định của minio (đọc mã gói đã cài) và việc dùng chung
  executor đã kiểm lại. Kịch bản nghẽn chưa tái hiện. Phần msal (mỗi lần dựng là một lượt lấy
  metadata, mặc định không timeout) theo lượt đọc mã.

##### KT-47 — Tìm ở Thư viện tri thức: vế so mã làm mất index trigram

- **Bằng chứng:** `backend/app/services/knowledge_library_service.py:66-70` trả điều kiện
  `norm_q <<% search_col OR lower(coalesce(code_col,'')) = lower(q)`. Vế mã bọc cột trong
  `lower(coalesce(...))` nên không index nào khớp; planner không ghép được BitmapOr và phải
  quét cả bảng, tính `strict_word_similarity` từng dòng. Wizard tạo Ý tưởng gọi câu này sau mỗi
  nhịp gõ 600 ms (`frontend/src/features/proposals/hooks/useDuplicateCheck.ts:16`).
- **Vì sao quan trọng:** ô cảnh báo trùng chạy trong lúc người dùng đang gõ; chi phí tăng tuyến
  tính theo số hồ sơ và chiếm CPU Postgres dùng chung cho uat lẫn production.
- **Cách trả:** so `skct_code = upper(q)` để dùng `uq_proposals_skct_code`, hoặc tách vế mã thành
  một nhánh UNION; thêm `EXPLAIN` cho câu đầy đủ vào `backend/scripts/eval_knowledge_library.py`.
- **Điểm:** Tác động 2 · Rủi ro 2 · Công sức 1 (≤1 ngày) → **20** · hạng #21 · Sprint tới · Pha 1
- **Độ chắc:** điều kiện và nhịp gọi đã kiểm lại. Kết luận quét bảng suy từ luật planner, chưa
  `EXPLAIN`.

##### KT-48 — Sort mặc định của danh sách không dùng được index

- **Bằng chứng:** `backend/app/services/_list_sort.py:52` luôn thêm `.nulls_last()`. Với
  `created_at DESC`, btree thường quét ngược cho ra `DESC NULLS FIRST`, nên
  `ix_tasks_created_at` (`backend/app/models/task.py:157`) không phục vụ được câu sort này.
  `proposals` không có index `created_at` nào ở model lẫn migration.
- **Vì sao quan trọng:** mỗi trang danh sách là quét toàn bảng, sort top-N và một lượt `COUNT`.
  Hiện còn nhỏ; chậm dần theo số hồ sơ, đúng lúc mở cho 17 Đơn vị.
- **Cách trả:** bỏ `NULLS LAST` cho cột NOT NULL; migration `015` thêm index `created_at` cho
  `proposals` bằng `CONCURRENTLY`.
- **Điểm:** Tác động 2 · Rủi ro 2 · Công sức 1 (≤1 ngày) → **20** · hạng #22 · Sprint tới · Pha 1
- **Độ chắc:** dòng sort và danh sách index đã kiểm lại. Chưa `EXPLAIN`.

##### KT-49 — «Nhiệm vụ chờ tôi xử lý» nạp tới 300 hồ sơ rồi lọc bằng Python

- **Bằng chứng:** `backend/app/services/task_pending.py:135` khai `_PENDING_FETCH_CAP = 300`.
  `:746-772` lấy ứng viên theo trạng thái, nạp trọn entity `Task`, dựng `_pending_context` rồi
  lọc `_is_pending_for` trong Python; `total` là `len(matched)`.
- **Vì sao quan trọng:** câu này chạy ở mỗi lần tải trang chủ của người giữ ghế. Vượt 300 ứng
  viên thì việc bị cắt im lặng và `total` đếm thiếu — không lỗi, không log.
- **Cách trả:** đẩy vế neo xuống SQL, chỉ chọn cột cần; ghi log khi chạm trần.
- **Điểm:** Tác động 2 · Rủi ro 3 · Công sức 2 (2–3 ngày) → **20** · hạng #17 · Sprint tới · Pha 2
- **Độ chắc:** mã đã kiểm lại; tác động chưa đo. Production đang để `TASKS_MENU_ENABLED=false`
  nên rủi ro chỉ hiện ra khi mở luồng.

##### KT-50 — Trần đăng nhập theo IP áp cả cho bước khởi động SSO

- **Bằng chứng:** `backend/app/api/v1/auth_sso.py:33-35,71` — `/microsoft/login` dùng chung
  `settings.login_rate_limit`; `backend/app/core/config.py:310-314` ép giá trị này là `5/minute`
  ngoài môi trường test. Lượt thành công cũng bị đếm.
- **Vì sao quan trọng:** nếu một Đơn vị ra chung một IP (NAT, VPN, proxy), người thứ sáu trong
  cùng phút nhận 429 ở đúng giờ cao điểm đăng nhập.
- **Cách trả:** xác nhận topology mạng của các Đơn vị trước. Bước khởi động SSO không đoán mật
  khẩu nên có thể nới riêng; trần của `/login` bằng mật khẩu là chốt bảo mật có chủ ý, giữ
  nguyên.
- **Điểm:** Tác động 2 · Rủi ro 2 · Công sức 1 (≤1 ngày) → **20** · hạng #23 · Sprint tới · Pha 2
- **Độ chắc:** mã đã kiểm lại. Topology mạng chưa biết, nên đây mới là khả năng.

#### MA · Mã nguồn (Code debt)

##### MA-74 — Hồ sơ trượt cấp TCT không nhập được khen thưởng cấp Cơ sở

- **Bằng chứng:** `backend/app/services/proposal_workflow/evaluations.py:360` — `conclude_tct`
  nhánh trượt đặt `recognition_type = None`. `completion.py:25` vẫn giữ `REJECTED_AT_TCT` trong
  `REWARD_EDITABLE_STATUSES`. `recognition.py:54` — `_cs_reward_amount` từ chối khi
  `recognition_type is None`. `start_tct_evaluation` không đòi khen thưởng cấp Cơ sở đã có.
- **Vì sao quan trọng:** hồ sơ `SK_CS` được mở vòng TCT trước khi Ban QTNL nhập khen thưởng, rồi
  TCT không công nhận. Giao diện vẫn hiện nút và `docs/features/reward-approval-flow.md` nói
  nhập được, nhưng BE trả 422 «Chưa có kết quả chấm điểm cấp Cơ sở». Nhập lại sau khi Thư ký trả
  lại cũng bị chặn. Test không bắt vì
  `backend/tests/test_proposal_workflow_record_cs_reward.py:315-334` dựng `REJECTED_AT_TCT` kèm
  `recognition_type="SK_CS"` — trạng thái luồng thật không tạo ra.
- **Cách trả:** suy khung thưởng từ vòng CS đã chốt thay vì từ `proposal.recognition_type`; sửa
  fixture cho khớp trạng thái thật.
- **Điểm:** Tác động 3 · Rủi ro 4 · Công sức 1 (≤1 ngày) → **35** · hạng #2 · Làm ngay · Pha 0
- **Độ chắc:** ba vị trí và fixture đã kiểm lại. Chưa tái hiện qua API.

##### MA-75 — Outbox email: thử lại không giãn cách, thông lượng thấp, không ưu tiên

- **Bằng chứng:** `backend/app/jobs/send_email_outbox.py:26` (`MAX_RETRIES = 5`), `:130-137` (lỗi
  thì về `PENDING` ngay, không có mốc thử lại), `:177-183` (chạy 2 phút một lượt). Hàng `FAILED`
  không có cửa nào nhặt lại. `:25,67` — mỗi lượt tối đa 50 mail, FIFO theo `id`; `:41` mở kết
  nối SMTP mới cho từng mail.
- **Vì sao quan trọng:** SMTP ngừng khoảng 8 phút là mọi thư đang chờ thành `FAILED` vĩnh viễn,
  kể cả thư đặt lại mật khẩu — trái với câu «không mất khi SMTP down» ở
  `docs/system-architecture.md:261`. Trần khoảng 25 mail/phút: sau job nhắc SLA 07:30 hoặc một
  đợt mời họp, thư đặt lại mật khẩu chờ hơn 10 phút. Người dùng bấm lần hai thì token đầu bị
  xoá (`password_reset_service.py:47-52`), thư tới trước mang link chết.
- **Cách trả:** thêm mốc thử lại với giãn cách tăng dần; xả tới khi hết hàng đợi, một kết nối
  SMTP mỗi lô; ưu tiên hàng không gắn thông báo.
- **Điểm:** Tác động 3 · Rủi ro 4 · Công sức 1 (≤1 ngày) → **35** · hạng #3 · Làm ngay · Pha 0
- **Độ chắc:** mọi vị trí đã kiểm lại. Thêm cột mốc thử lại thì cần migration.

##### MA-76 — Kỳ họp gửi thư mời và sửa danh sách mời không có khoá

- **Bằng chứng:** `backend/app/services/meeting_service.py:553-561` — `send_invitations` đọc
  `status == "DRAFT"` rồi ghi `INVITED`, không khoá và không `UPDATE ... WHERE status`. `:491`
  — `patch` cũng đọc-rồi-ghi, xoá rồi chèn lại danh sách mời. Cả file không có lời gọi advisory
  hay `with_for_update` nào.
- **Vì sao quan trọng:** hai người hoặc hai tab cùng bấm gửi thì mỗi người được mời nhận 2 thông
  báo, 2 email, sổ audit có 2 dòng. `patch` chạy đua với gửi thì kỳ họp mang danh sách mới
  nhưng thư đã đi cho danh sách cũ. Hai `patch` đồng thời đụng unique `uq_meeting_invitees` và
  trả 500.
- **Cách trả:** khoá advisory theo `meeting_id` trước khi đọc trạng thái, cùng khuôn với
  `lock_proposal`.
- **Điểm:** Tác động 2 · Rủi ro 4 · Công sức 1 (≤1 ngày) → **30** · hạng #5 · Làm ngay · Pha 0
- **Độ chắc:** mã đã kiểm lại. Race chưa tái hiện.

##### MA-77 — Ba cửa xoá tệp gỡ object MinIO trước khi commit

- **Bằng chứng:** `backend/app/services/attachment_service.py:522-525`,
  `task_attachment_service.py:439-441`, `meeting_attachment_service.py:193-195` — đặt
  `deleted_at`, gọi `storage_client.remove(...)` rồi mới ghi audit; commit nằm ở biên request.
- **Vì sao quan trọng:** ghi audit hoặc commit lỗi (timeout, rớt kết nối, trigger DEFERRED) thì
  giao dịch rollback, hàng tệp vẫn sống nhưng trỏ vào object không còn. Tệp mất hẳn. Đường ảnh
  bìa có chú thích chấp nhận đánh đổi này (`_cover_pipeline.py:220-224`); ba cửa trên thì không.
- **Cách trả:** dời việc xoá object sang sau commit, theo khuôn `publish_on_commit`.
- **Điểm:** Tác động 1 · Rủi ro 4 · Công sức 2 (2–3 ngày) → **20** · hạng #14 · Sprint tới · Pha 1
- **Độ chắc:** ba vị trí đã kiểm lại. Xác suất thấp, chưa tái hiện.

##### MA-78 — Tab «Chưa đọc» của Thông báo: bấm một thông báo thì ô chi tiết tự trống

- **Bằng chứng:** `frontend/src/app/routes/notifications/index.tsx:86-96` tìm thông báo đang chọn
  trong `items`. `frontend/src/features/notifications/hooks/useNotifications.ts:114-123`
  invalidate cả cây sau khi đánh dấu đã đọc. BE lọc `unread` chặt
  (`backend/app/services/notification_read.py:93`).
- **Vì sao quan trọng:** ở tab «Chưa đọc», ngay khi danh sách tải lại thì thông báo vừa bấm rời
  khỏi `items`, ô chi tiết về «Chọn một thông báo để xem chi tiết»; trên mobile là overlay trống.
  `await markRead.mutateAsync` ở `:95` không có `catch`.
- **Cách trả:** giữ bản chụp của thông báo đang chọn; bắt lỗi của lời gọi đánh dấu.
- **Điểm:** Tác động 3 · Rủi ro 1 · Công sức 1 (≤1 ngày) → **20** · hạng #24 · Sprint tới · Pha 1
- **Độ chắc:** ba vị trí đã kiểm lại. Chưa tái hiện trên app; không test nào phủ.

##### MA-79 — Vòng chấm mở với 0 người được chấm thì kẹt

- **Bằng chứng:** `backend/app/services/proposal_workflow/evaluations.py:50` và `:272` — chốt «0
  ủy viên» xét danh sách phân công TRƯỚC khi trừ phía tác giả.
  `rubric_evaluation_service.py:195-211` trừ phía tác giả rồi mới ghi `required_evaluator_count`.
  `evaluation_round_base.py:34-35` tin rằng «caller chặn việc mở vòng rỗng». `conclude_cs` và
  `stop_cs` (`evaluations.py:203`) đều đòi `report_ready_at`.
- **Vì sao quan trọng:** hội đồng nhỏ mà mọi ghế chấm đều là tác giả, đồng tác giả hoặc đội
  triển khai thì hồ sơ vào `CS_EVALUATING`, không ai có phiếu, và không cửa nào đưa nó ra — phải
  mổ DB.
- **Cách trả:** chặn ngay lúc mở vòng khi số người chấm sau khi trừ bằng 0, báo lý do.
- **Điểm:** Tác động 1 · Rủi ro 4 · Công sức 1 (≤1 ngày) → **25** · hạng #10 · Sprint tới · Pha 1
- **Độ chắc:** các vị trí đã kiểm lại. Xác suất thấp, chưa tái hiện.

##### MA-80 — «Việc cần tôi làm» và số liệu dashboard không được làm mới sau thao tác

- **Bằng chứng:** `frontend/src/features/action-center/hooks/useActionCenter.ts:4-14` (khoá
  `['actionCenter']`, stale 30 giây). `invalidateProposal`
  (`frontend/src/features/proposals/hooks/useProposals.ts:145-150`) và `invalidateTask`
  (`frontend/src/features/tasks/hooks/taskKeys.ts:22-25`) chỉ quét cây của mình. SSE
  (`frontend/src/features/notifications/hooks/useNotificationStream.ts:19-24`) chỉ làm mới thông
  báo và `myQueueCount`. Không nơi nào invalidate `actionCenterKeys` hay `dashboardKeys`.
- **Vì sao quan trọng:** từ dashboard bấm một việc, duyệt trong dưới 30 giây rồi quay lại: việc
  vừa xử lý vẫn nằm đó, tổng số sai, bấm vào thì không còn nút. Có việc mới qua SSE thì badge
  sidebar tăng nhưng khối dashboard đứng yên.
- **Cách trả:** thêm root key trung lập vào `frontend/src/lib/constants/query-roots.ts`,
  invalidate ở hai helper và ở tín hiệu SSE.
- **Điểm:** Tác động 4 · Rủi ro 2 · Công sức 1 (≤1 ngày) → **30** · hạng #7 · Làm ngay · Pha 0
- **Độ chắc:** đã kiểm lại bằng lệnh — cả `src` không có lời gọi invalidate nào cho hai cây này.

##### MA-81 — Mutation workflow «xong» trước khi dữ liệu mới về

- **Bằng chứng:** `invalidateProposal` và `invalidateTask` trả `void`, nên `isPending` tắt ngay
  khi POST xong. `frontend/src/features/proposals/hooks/useDecisionModalForm.ts:67` còn `await`
  một hàm trả `void`. Trong `src` (không tính test) có 5 chỗ `onSettled` so với 186 chỗ
  `onSuccess`.
- **Vì sao quan trọng:** toast «Đã phê duyệt» hiện mà nút cũ vẫn sáng và bấm được tới khi GET chi
  tiết về. Hai người cùng mở một hồ sơ, người thứ nhất duyệt trước: người thứ hai bấm thì nhận
  lỗi, nhưng trang vẫn y nguyên nút đó, phải F5.
- **Cách trả:** helper `return Promise.all([...])`; mutation của luồng workflow chuyển sang
  `onSettled` để lỗi lệch trạng thái cũng làm mới trang.
- **Điểm:** Tác động 4 · Rủi ro 3 · Công sức 1 (≤1 ngày) → **35** · hạng #4 · Làm ngay · Pha 0
- **Độ chắc:** hai helper, dòng `await` và số đếm đã kiểm lại. Chưa tái hiện trên app.

##### MA-82 — Bảng danh sách giữ hàng cũ khi đổi trang mà không có tín hiệu đang tải

- **Bằng chứng:** 12 chỗ dùng `placeholderData` (Ý tưởng, Nhiệm vụ, Kỳ họp, Thư viện, Thành
  viên). `frontend/src/app/routes/proposals/list.tsx:120,334` chỉ đọc `isLoading`. Cả `src`
  không có `isPlaceholderData` hay `useIsFetching`.
- **Vì sao quan trọng:** bấm trang 2 thì phân trang và mũi tên sort đổi ngay, hàng vẫn của trang 1
  cho tới khi response về, không mờ, không `aria-busy`. Người dùng tưởng chưa ăn, bấm lại hoặc
  mở nhầm hồ sơ của trang cũ.
- **Cách trả:** `isPlaceholderData` thành `aria-busy` + giảm `opacity` (hợp luật motion).
- **Điểm:** Tác động 3 · Rủi ro 2 · Công sức 1 (≤1 ngày) → **25** · hạng #12 · Sprint tới · Pha 0
- **Độ chắc:** đã kiểm lại bằng lệnh.

##### MA-83 — Không có đường hồi phục khi chunk tải hỏng sau deploy

- **Bằng chứng:** `frontend/nginx.conf:28-29` trả 404 cho tệp `/assets/` không còn; image chỉ
  chứa `dist` mới. Cả `src` không có listener `vite:preloadError`. `errorElement` chỉ ở tầng
  `protected` (`frontend/src/app/router.tsx:254-258`). `LazyImageEditorModal` gắn ngoài router
  (`frontend/src/App.tsx:14-25`), dưới ErrorBoundary gốc.
- **Vì sao quan trọng:** tab mở từ trước lần deploy mà vào trang chưa từng mở thì mất cả sidebar
  lẫn header. Đang ở wizard tạo Ý tưởng mà chọn ảnh: chunk cắt ảnh 404, ErrorBoundary gốc thay
  cả app, bấm «Tải lại» là mất trọn nội dung đã nhập.
- **Cách trả:** listener `vite:preloadError` tải lại một lần; `errorElement` nằm trong shell;
  boundary riêng cho modal lười.
- **Điểm:** Tác động 3 · Rủi ro 3 · Công sức 2 (2–3 ngày) → **24** · hạng #13 · Sprint tới · Pha 1
- **Độ chắc:** bốn vị trí đã kiểm lại. Chưa tái hiện bằng một lần deploy thật.

##### MA-84 — Font tải từ Google Fonts bằng stylesheet chặn render

- **Bằng chứng:** `frontend/index.html:9-14` — `<link rel="stylesheet">` tới
  `fonts.googleapis.com` cho Exo 2 (variable 200–900, cả nghiêng) và Roboto Mono,
  `display=swap`.
- **Vì sao quan trọng:** lượt tải lạnh chờ thêm DNS và TLS của bên thứ ba; chữ hiện bằng font hệ
  thống rồi nhảy sang Exo 2, xô lệch bố cục. Mạng chặn hoặc chậm Google thì trang trắng tới khi
  stylesheet hết chờ.
- **Cách trả:** tự host woff2, preload, font dự phòng có `size-adjust`; gỡ nguồn Google khỏi CSP.
- **Điểm:** Tác động 3 · Rủi ro 2 · Công sức 2 (2–3 ngày) → **20** · hạng #19 · Sprint tới · Pha 1
- **Độ chắc:** thẻ `link` đã kiểm lại. Mức ảnh hưởng trên mạng nội bộ chưa đo.

##### MA-85 — SSE nối lại sau đúng 15 giây, không giãn ngẫu nhiên

- **Bằng chứng:** `frontend/src/hooks/useSseStream.ts:13` (`RECONNECT_DELAY_MS = 15_000`), `:68-71`
  — mở lại luồng là phát tín hiệu. `useNotificationStream.ts:19-24` invalidate 4 query mỗi tín
  hiệu, trong đó có `myQueueCount`.
- **Vì sao quan trọng:** sau mỗi lần restart backend, mọi tab cùng xin vé, mở stream và gọi lại 4
  query ở đúng giây thứ 15 — dồn vào một event loop vừa khởi động. App ì sau mỗi lần deploy
  trong giờ làm.
- **Cách trả:** cộng giãn ngẫu nhiên 0–15 giây vào nhịp nối lại.
- **Điểm:** Tác động 2 · Rủi ro 3 · Công sức 1 (≤1 ngày) → **25** · hạng #11 · Sprint tới · Pha 0
- **Độ chắc:** mã đã kiểm lại. Độ ì sau deploy là ước lượng, chưa đo.

##### MA-86 — Scheduler dùng mặc định `misfire_grace_time` 1 giây

- **Bằng chứng:** `backend/app/main.py:107` — `AsyncIOScheduler()` không khai `job_defaults`; bản
  APScheduler đang cài lấy mặc định 1 (`apscheduler/schedulers/base.py:911`). Không job nào tự
  khai `misfire_grace_time`.
- **Vì sao quan trọng:** event loop nghẽn hơn 1 giây đúng 07:30, hoặc đang deploy nên chưa có
  leader, thì lượt cron của ngày đó bị bỏ, chỉ để lại một dòng warning. Mức hại thấp: nhắc SLA,
  hết hạn bổ sung và các job dọn đều tự bù ở lượt sau.
- **Cách trả:** khai `job_defaults` với `misfire_grace_time` vài phút và `coalesce=True`.
- **Điểm:** Tác động 1 · Rủi ro 3 · Công sức 1 (≤1 ngày) → **20** · hạng #15 · Sprint tới · Pha 0
- **Độ chắc:** cấu hình và mặc định của gói đã kiểm lại.

##### MA-87 — Hai tài khoản trên cùng trình duyệt: tab cũ nhận token của người kia

- **Bằng chứng:** `frontend/src/stores/authStore.ts:202-210` — refresh chỉ
  `set({ accessToken })`, không so danh tính; `authLoader` không chạy lại khi chuyển trang con.
- **Vì sao quan trọng:** tab A là người X; tab B đăng xuất rồi đăng nhập người Y. Sau tối đa 15
  phút, tab A vẫn hiện tên và quyền của X nhưng mọi thao tác ghi dưới tên Y. Hay gặp ở UAT và
  máy dùng chung.
- **Cách trả:** so `sub` của token mới với người dùng của phiên; lệch thì tải lại trang.
- **Điểm:** Tác động 1 · Rủi ro 3 · Công sức 1 (≤1 ngày) → **20** · hạng #16 · Sprint tới · Pha 1
- **Độ chắc:** đoạn refresh đã kiểm lại. Kịch bản chưa tái hiện.

##### MA-88 — Request FE không có timeout; mutation treo khi offline rồi tự gửi lại

- **Bằng chứng:** `frontend/src/lib/api/client.ts:41` — `axios.create` không khai `timeout`.
  `frontend/src/lib/queryClient.ts` để `networkMode` mặc định.
- **Vì sao quan trọng:** VPN rớt thì nút quay mãi, không báo lỗi. Mất mạng đúng lúc bấm «Phê
  duyệt» thì mutation tạm dừng, tự gửi khi có mạng lại, kể cả khi người dùng đã bỏ đi.
- **Cách trả:** timeout mặc định cho client (trừ upload); mutation workflow dùng `networkMode`
  báo lỗi ngay thay vì xếp hàng.
- **Điểm:** Tác động 2 · Rủi ro 2 · Công sức 1 (≤1 ngày) → **20** · hạng #20 · Sprint tới · Pha 1
- **Độ chắc:** cấu hình đã kiểm lại. Hành vi offline suy từ mặc định của thư viện, chưa tái
  hiện.

#### TE · Kiểm thử (Test debt)

##### TE-22 — E2E Ý tưởng luôn cho admin làm chủ hồ sơ, nửa sau chỉ đi tắt

- **Bằng chứng:** `tests/e2e/proposal-implementation.spec.ts:20-21` ghi rõ chủ hồ sơ là admin vì
  helper tạo hồ sơ dưới tên admin. `tests/e2e/helpers/api.ts:393-441` — mọi hồ sơ giai đoạn sau
  là `FAST_TRACK_CS`, đội chỉ có chủ hồ sơ; `:607-617` — helper chấm Loại Đặc biệt nên né luôn
  quorum «nhân rộng» của Loại B. `tests/e2e/proposal-feasibility.spec.ts:137-141` vẫn nộp lại
  qua API theo một chú thích đã cũ (nút «Nộp lại ý tưởng» nay đã có ở `proposalActions.ts`).
- **Vì sao quan trọng:** sàn admin che mọi lệch giữa cổng FE và cổng BE của chủ hồ sơ thường.
  Chưa từng được bấm trong trình duyệt: «Nộp lại ý tưởng» ở 3 trạng thái, «Dừng ý tưởng», lựa
  chọn đi tắt trong wizard, Lãnh đạo «Trả lại»/«Từ chối», từ chối hoặc thu hồi đồng thuận, kết
  luận CS ra CT hoặc `REJECTED_AT_CS`, TCT từ chối, kết luận `cross` (5+2N lớp). Đổi
  `isOwnerOrAdmin` làm tác giả thường mất nút «Nộp báo cáo» thì 30 test `@critical` vẫn xanh.
- **Cách trả:** helper tạo hồ sơ dưới tên một tác giả thường; một spec đi luồng thường (không
  đi tắt) có đồng tác giả; đổi bước nộp lại sang bấm nút.
- **Điểm:** Tác động 3 · Rủi ro 4 · Công sức 2 (2–3 ngày) → **28** · hạng #8 · Sprint tới · Pha 1
- **Độ chắc:** bốn vị trí đã kiểm lại. Danh sách nút chưa được bấm theo lượt đọc mã.

##### TE-23 — Bảy cửa workflow không có test HTTP ở pytest

- **Bằng chứng:** không file nào trong `backend/tests` gọi `conclude-cs`, `start-cs-evaluation`,
  `start-tct-evaluation`, `conclude-tct`, `approve-cs-reward`, `return-cs-reward`,
  `start-implementation` (đếm bằng lệnh: 0 file mỗi cửa; `stop-cs` có 1). Chúng chỉ được phủ ở
  tầng service và ở Playwright bằng token admin. Chuỗi dài nhất ở BE là service-level
  (`backend/tests/test_workflow.py:268-437`), gọi thẳng `approve_implementation` thay vì cửa
  `plan/submit` và dừng ở `RECOGNIZED_SK_TCT`.
- **Vì sao quan trọng:** gắn nhầm ô ở `require_permission` của `conclude-tct` thì Thư ký HĐ KHCN
  nhận 403 trong khi admin của E2E vẫn qua. Chưa hồ sơ nào đi trọn từ tạo tới `AWARDED_TCT` qua
  HTTP với đổi vai thật.
- **Cách trả:** một test đi trọn luồng qua HTTP, mỗi bước bằng đúng người giữ ghế; bảy cửa trên
  mỗi cửa một ca «đúng vai qua, sai vai 403».
- **Điểm:** Tác động 3 · Rủi ro 4 · Công sức 2 (2–3 ngày) → **28** · hạng #9 · Sprint tới · Pha 1
- **Độ chắc:** số đếm đã kiểm lại bằng lệnh. Mô tả chuỗi service-level theo lượt đọc mã.

##### TE-24 — `TaskRead` không có chốt «điền đủ trường»

- **Bằng chứng:** `backend/app/presenters/task_presenter.py:154-176` bơm cờ vào dict bằng khoá
  chuỗi. `backend/app/schemas/task.py:211-241` khai các cờ gating mặc định `False`.
  `backend/tests/test_proposal_read_fields_complete.py` chỉ khoá `ProposalRead`; không test nào
  làm việc đó cho `TaskRead`.
- **Vì sao quan trọng:** gõ sai hoặc quên một khoá thì `response_model` lặng lẽ trả `False`, nút
  biến mất với mọi người. Pyright không báo và không test nào đỏ. Cùng lớp với lỗi production
  đã khiến `ProposalRead` có chốt này.
- **Cách trả:** test cấu trúc cho `TaskRead` theo đúng khuôn của `ProposalRead`.
- **Điểm:** Tác động 2 · Rủi ro 4 · Công sức 1 (≤1 ngày) → **30** · hạng #6 · Làm ngay · Pha 0
- **Độ chắc:** đã kiểm lại bằng lệnh.

##### TE-25 — Luồng Nhiệm vụ KHCN chưa từng chạy bằng hai người khác nhau

- **Bằng chứng:** chỉ có 2 spec, cả hai đăng nhập admin (`tests/e2e/task-dossier.spec.ts:64-67`,
  `tests/e2e/task-acceptance.spec.ts:17-20`). Helper tiền đề gọi mọi lệnh bằng một token; soạn,
  kiểm và duyệt hồ sơ là cùng một người (`tests/e2e/helpers/api.ts:186-188`). Spec dừng ở
  `POST_AUDIT`. Phía BE, test dựng `Task` thẳng ở trạng thái muộn
  (`backend/tests/conftest.py:713-740`).
- **Vì sao quan trọng:** luật bốn mắt và các cổng `assert_lead_head`, NCTQ, Hội đồng Nhiệm vụ
  chưa bao giờ chạy với hai người khác nhau qua HTTP hay trình duyệt. Đoạn từ `POST_AUDIT` tới
  `CLOSED` và hai luồng A/B chưa từng chạy trên một hồ sơ đã đi qua các bước trước. Lịch sử đã
  có hai lỗi cùng lớp: nút «Đính kèm hợp đồng đã ký» và nút «Phê duyệt» hiện sai người.
- **Cách trả:** làm trước khi bật `TASKS_MENU_ENABLED` ở production — một spec nhiều vai cho
  nhóm A/B tới `CLOSED`, và một test HTTP đi trọn chuỗi.
- **Điểm:** Tác động 2 · Rủi ro 4 · Công sức 3 (~1 tuần) → **18** · hạng #25 · Theo nhịp đụng · Pha 2
- **Độ chắc:** bốn vị trí đã kiểm lại. Con số «82 file dựng `Task` trần» của lượt đọc mã chưa
  kiểm.

##### TE-26 — Payload MSW ở test FE không ép kiểu theo `api.gen.ts`

- **Bằng chứng:** 509 lời gọi `HttpResponse.json(` trong `frontend/src`, không lời gọi nào dùng
  `HttpResponse.json<T>`. Ép kiểu trong test: 54 `as never`, 42 `as unknown as`; nặng nhất là
  `frontend/src/features/tasks/lib/taskActions.test.ts` và `TaskActionInlineZone.test.tsx`.
- **Vì sao quan trọng:** BE đổi tên một cờ `can_*` hoặc một khoá `meta` thì test vẫn xanh vì cờ
  được đặt tay, còn giao diện mất nút hoặc mất phân trang. Mức lệch hiện tại nhỏ (theo lượt đọc
  mã: khoảng 20 khoá vắng khỏi `api.gen.ts`, hai mã lỗi BE không phát).
- **Cách trả:** helper `json<T>()` nhận kiểu từ `api.gen.ts`; chuyển dần hai bảng CTA trước; luật
  eslint chặn literal mới.
- **Điểm:** Tác động 2 · Rủi ro 3 · Công sức 2 (2–3 ngày) → **20** · hạng #18 · Sprint tới · Pha 1
- **Độ chắc:** ba số đếm đã kiểm lại bằng lệnh.

### 1.6 Đã xét và bác, hoặc không lập món

- **Lưu kế hoạch tốn khoảng 3 round-trip mỗi phân kỳ/công việc — không lập món.** Không có
  autosave nên chi phí chỉ trả một lần khi bấm lưu.
- **Mất leader giữa chừng làm gửi trùng thư — không phải nợ.** Đúng mức at-least-once đã ghi
  trong tài liệu.
- **Không autosave và không quay lại trang cũ khi hết phiên — không lập món.** Là quyết định đã
  ghi; `useLeaveGuard` phủ 17 form và có test khoá.
- **Ca kẹt ở bước Lãnh đạo BPCT duyệt báo cáo — không lập món.** Đã ghi trong
  [ADR-0022](adr/0022-lanh-dao-bpct-duyet-bao-cao.md).
- **Ràng buộc một worker — không lập món.** Đã ghi ở
  [ADR-0004](adr/0004-modular-monolith.md) và có điều kiện gỡ ở sổ go-live Phần B.
- **Hai ghi chú nhỏ, theo lượt đọc mã, chưa kiểm:** khối «của tôi» ở dashboard tải 100 hồ sơ để
  hiện 4; tải trước theo ý định mới nạp chunk, chưa nạp trước dữ liệu chi tiết.

### 1.7 Những gì đang khoẻ, đừng động vào

Theo bốn lát đọc mã; trừ khi ghi khác, các mục này chưa được kiểm lại bằng lệnh.

- **Chuyển trạng thái Ý tưởng:** mọi cửa lấy `lock_proposal` trước khi đọc status và nạp lại bằng
  `populate_existing`. Vòng khả thi dùng `UPDATE ... WHERE decision='pending'` kèm kiểm rowcount.
  Đồng thuận báo cáo khoá theo thứ tự cố định. Chấm điểm, chốt, khen thưởng hai bước và trao
  giải TCT đều nằm dưới khoá.
- **Nhiệm vụ KHCN:** mọi service khoá trước khi nạp; thẩm định và ý kiến tham mưu có unique kèm
  savepoint.
- **Giao dịch:** một commit duy nhất ở `get_db`; SSE chỉ phát sau commit và bị bỏ khi rollback;
  outbox ghi cùng giao dịch.
- **Job nền:** khoá leader, outbox `SKIP LOCKED` + `SENDING`, nhắc SLA khử trùng bằng watermark,
  dọn orphan giữ 7 ngày.
- **Chặn event loop:** bcrypt, msal, openpyxl, docxtpl và minio đều qua thread (món KT-46 là
  chuyện dùng chung pool, không phải chuyện chặn loop).
- **SSE, pool, cache:** SSE không giữ kết nối DB; pool 20+10 trên `max_connections` 100,
  `statement_timeout` 30 giây; cache RBAC soi version, fail-closed.
- **Đường đọc:** thông báo dùng keyset + partial index; dashboard gộp trong SQL; export render
  trong thread.
- **Phiên ở FE:** refresh một lượt và cổng teardown 401 có test; `useSseStream` xin vé mới mỗi
  lần nối lại và dọn khi unmount; lỗi nghiệp vụ tới người dùng bằng tiếng Việt; 4xx không thử
  lại.
- **Chống bấm đúp:** cờ pending đủ ở `ProposalActionPanel`; wizard đặt `isSubmitting` đồng bộ.
- **Lưới test:** mỗi worker xdist một DB, mỗi test một savepoint; pytest và vitest không retry;
  cổng `@critical` đòi đúng 30 test và fail khi có skip; migration có up/down/up và
  `alembic check`; RBAC có snapshot grant và khoá hai chiều catalog ↔ điểm chặn.
- **Tính năng mới:** duyệt báo cáo của Lãnh đạo BPCT, Guest và chấm hộ đều có spec `@critical`;
  lô thông báo giữ nguyên ngữ nghĩa người nhận.

### 1.8 Phương pháp và giới hạn

Chạy trên `dev` @ `54c6f89c` ngày 2026-12-08, máy Windows. Không sửa mã.

Bốn lát chỉ đọc do agent thực hiện (BE đồng thời và giao dịch · BE hiệu năng · FE · lưới test).
Mỗi agent được yêu cầu đối chiếu sổ trước, `TODOS.md` và `CHANGELOG.md` để chỉ báo điểm mới. Sau
đó mọi vị trí dẫn trong 25 món được mở lại bằng lệnh; phần nào chưa kiểm ghi rõ ở dòng «Độ
chắc». Mặc định của minio và APScheduler đọc từ gói đã cài trong `backend/.venv`. Lớp lỗi lặp
lại lấy từ `git log` các commit `fix` từ 2026-10-20.

Không làm: chạy app, chạy bộ test, `EXPLAIN`, tái hiện race, build FE, đo thời gian, lên máy
chủ, gọi GitLab. Không soát: tài liệu (TL), phụ thuộc tồn (PT), độ dài hàm và cỡ file (đã có ratchet),
các món ◐ của sổ trước.

Thang điểm: **Ưu tiên = (Tác động + Rủi ro) × (6 − Công sức)**, tối đa 50. Tác động = người
dùng hoặc đội bị ảnh hưởng bao nhiêu (1–5). Rủi ro = chuyện gì xảy ra nếu không sửa (1–5). Công
sức 1 = ≤1 ngày · 2 = 2–3 ngày · 3 = ~1 tuần; quy ra ngày kỹ sư: 1 = 1 · 2 = 2,5 · 3 = 5. Ngưỡng
đọc: ≥30 «Làm ngay» · 20–29 «Sprint tới» · <20 «Theo nhịp đụng». Tổng ngày kỹ sư là trần: phần
lớn món cỡ 1 thực tế là việc vài giờ.
