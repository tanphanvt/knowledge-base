# ADR-0021: Thư ký riêng chấm hộ lãnh đạo ở Hội đồng — đảo «soát xét không phải ký thay» chỉ ở việc chấm điểm

- **Status:** Accepted
- **Date:** 2026-11-04 · **Đồng bộ code:** có (migration `006` + `007`, nhánh `feat/thu-ky-cham-ho`)
- **Deciders:** Chủ dự án (phản hồi từ thành viên Hội đồng là Tổng giám đốc / Phó Tổng giám đốc)
- **Liên quan:** [ADR-0014](./0014-rbac-v7-hybrid.md) (3 trụ cột, `authorize`) · [feature
  authority-secretary](../features/authority-secretary.md) (ràng buộc cũ «soát xét không phải ký
  thay») · [feature council-scoring](../features/council-scoring.md) (§3.3 endpoint, §7 luật công
  bằng)

## Context

Một số thành viên Hội đồng là Tổng giám đốc hoặc Phó Tổng giám đốc: họ rất bận, khó vào phần mềm
và cử thư ký riêng thao tác. Theo seed (bản mô phỏng production), HĐ SKCT có 16 ghế chấm, 4 ghế là
PTGĐ; định mức 70% của 16 ghế là 12 phiếu, nên nếu 4 PTGĐ không chấm thì 12 người còn lại phải chấm
đủ, vắng một người là vòng kẹt. HĐ KHCN có 5 ghế Chủ tịch/Phó Chủ tịch đều là PTGĐ.

Hệ thống chưa có đường đi chính thức, nên thư ký sẽ mượn tài khoản của lãnh đạo: không truy được ai
đã chấm, và lộ tài khoản Microsoft của lãnh đạo.

Ràng buộc đang hiệu lực ở [authority-secretary.md](../features/authority-secretary.md): Thư ký riêng
chỉ **soát xét**, vai trò không có action quyết định nào, ý kiến tham mưu không chặn người ký. Quy
chế không cho phép thư ký ký thay ở 3 cửa phê duyệt Nhiệm vụ KHCN. Nhưng quy chế **cho phép** thư
ký nhập điểm thay lãnh đạo ở Hội đồng (chủ dự án xác nhận ngày 2026-11-04), nên hệ thống không đòi
văn bản ủy quyền hay phiếu giấy.

## Decision

### 1. Đảo ràng buộc cũ ở đúng một chỗ

«Soát xét không phải ký thay» **giữ nguyên** ở ba cửa NCTQ luồng Nhiệm vụ, ý kiến tham mưu
`tasks:advise`, vòng đánh giá khả thi, chốt vòng, khen thưởng, kỳ họp. Chỉ việc **nộp phiếu chấm
điểm** của HĐ SKCT (cấp Cơ sở) và HĐ KHCN (cấp TCT) cho thư ký nộp thay. Hội đồng Nhiệm vụ (FM12)
nằm ngoài phạm vi.

### 2. Thư ký dùng tài khoản của mình, điểm tính cho lãnh đạo

Hai endpoint `POST /proposals/{id}/cs-evaluations/proxy` và `…/tct-evaluations/proxy`, mỗi endpoint
một ô quyền WORKFLOW mới (`cs_evaluations:proxy_submit`, `tct_evaluations:proxy_submit`) cấp cho
`AUTHORITY_AIDE/SECRETARY`. Phiếu vẫn giữ `evaluator_id` = lãnh đạo, nên số phiếu, định mức và điểm
chốt y như lãnh đạo tự nộp. Cột mới `submitted_by_id` (NULL = chủ phiếu tự nộp) ghi ai nhập thay.
Lãnh đạo vẫn tự chấm được; ai nộp trước thì chốt, nộp rồi không sửa.

### 3. Một điều kiện «cặp chấm hộ hợp lệ» cho mọi cửa

`services/_proxy_scoring.py` là nơi DUY NHẤT trả lời «thư ký S chấm hộ được lãnh đạo L ở cấp C
không»: ô `proxy_submit` đang bật ∧ L còn là sếp của S ở nhóm Thư ký riêng đang sống (tức L còn ở
Ban TGĐ) ∧ L còn giữ ghế chấm của hội đồng cấp C với ô chấm đang bật. Cửa nộp phiếu, cửa đọc,
`proxy_ballots`, hàng chờ và thông báo mở vòng đều đọc từ đây, nên hết hiệu lực là tắt hết cùng lúc;
không có trạng thái nút còn hiện mà bấm ra 403. Cố ý không dùng `has_permission(L)` (sàn admin cho
qua, cửa đọc bulk không hỏi được từng người) và không dùng `secretary_ids_for` (không lọc nhóm đang
sống).

### 4. Hai cách lỗi 403, có chủ đích

Thư ký không còn giữ ô `proxy_submit` (lãnh đạo rời Ban TGĐ mà thư ký chỉ phục vụ người đó, hoặc admin
tắt ô) bị chặn ở router: `PERMISSION_DENIED`. Thư ký còn ô nhưng cặp/hồ sơ này không hợp lệ (lãnh
đạo khác đã rời, lãnh đạo mất ghế, tác giả, đội triển khai, không có phiếu) bị chặn ở service:
`PROPOSAL_ACCESS_DENIED` kèm lý do tiếng Việt. Admin qua router nhờ sàn admin nhưng bị chặn ở service
vì không phải thư ký được gán.

### 5. Tác giả và đội triển khai không biết ai chấm

Luật công bằng 2026-10-29 giữ nguyên: `submitted_by_*` chỉ đi cùng `scorecards`, vốn đã giấu với tác
giả. Thư ký hoặc lãnh đạo là tác giả/đội triển khai thì không chấm hộ được; tác giả/đội nhận
`proxy_ballots = []`. Lịch sử **không** ghi vào `proposal_status_history` (tác giả đọc được timeline)
mà ở audit + Nhật ký admin (category `scoring`, nhãn «CHẤM HỘ») + ma trận điểm.

### 6. Nhánh đọc cho thư ký nằm ở luật ĐỌC, không ở `read_clause`

Cùng khuôn nhánh «đã đi hết luồng» ([rbac.md §4.1](../rbac.md)): thư ký lên `full` chỉ lúc hồ sơ ở
trạng thái chấm và lãnh đạo có phiếu. `read_clause` nuôi dashboard nên không đổi; `AUTHORITY_AIDE`
không vào `PROPOSAL_ALL_BODIES`.

## Alternatives Considered

- **Chế độ đóng vai** (thư ký làm như thể là lãnh đạo). Loại: mọi hành động trong phiên mang danh
  lãnh đạo, không phân biệt được phiếu nào do ai nhập. Tính năng «Đăng nhập hộ» có sẵn là công cụ
  test của admin, không dùng cho việc này.
- **Mượn tài khoản lãnh đạo.** Loại: chính là thực tế hiện nay mà tính năng này sinh ra để thay thế
  (không truy được, lộ tài khoản Microsoft).
- **Đòi văn bản ủy quyền hoặc phiếu giấy đính kèm.** Loại: quy chế đã cho phép, chủ dự án chốt không
  đòi.
- **Tái dùng `tasks:advise`.** Loại: admin cần tắt riêng được việc chấm hộ, và hai ô ở hai luồng
  không nên chung một công tắc.
- **Thêm tham số vào endpoint tự nộp.** Loại: hai ô quyền khác nhau cần hai cửa router.
- **Thêm nhánh thư ký vào `read_clause`.** Loại: số liệu dashboard «của tôi» của thư ký phình theo.

## Consequences

- **2 ô mới** (`cs_evaluations:proxy_submit`, `tct_evaluations:proxy_submit`): catalog 78 → 80 ô,
  BUSINESS 68 → 70, WORKFLOW 49 → 51, ma trận vai trò nhóm 143 → 145 ô. Hai ô không vào
  `CUSTOM_ASSIGNABLE`. Số bước ở ma trận quyền dịch theo (`record_tct_award` 16 → 18).
- **Migration `006` + `007` đi trước image:** `006` thêm cột `submitted_by_id` ở cả hai bảng phiếu +
  INSERT 2 ô vào `permissions` và `group_role_permissions`; `007` thêm index cho cột (CONCURRENTLY,
  tách file để lỗi giữa chừng vẫn chạy lại được). Hạ cấp gỡ đúng các ô, cột và index này.
  ⚠️ Hạ cấp xoá `submitted_by_id` nên mất dấu «ai nhập thay»: sau khi đã có phiếu nộp thay, đường
  lùi chỉ là lùi CODE (`rollback_production`, xem `docs/deployment-plan.md`). Muốn hạ cấp vẫn phải xuất
  trước từ `audit_logs` (`actor_id`, `details.on_behalf_of`, `details.round_id`, action
  `proposal.{cs,tct}_scorecard_proxy_submit`). Thứ tự hạ cấp: xuất dữ liệu → lùi code (image mới đọc
  cột này, bỏ cột trước thì chi tiết hồ sơ lỗi 500) → chạy `alembic downgrade` bằng image có revision
  `006` (image cũ không biết revision này). Nâng cấp lại không khôi phục dấu: phiếu thay cũ đọc như tự nộp.
- **Sau khi lùi code mà chưa hạ cấp:** 2 ô mới còn trong DB nên ma trận quyền của code cũ trả 422 «Ô
  ngoài catalog» khi lưu cột `AUTHORITY_AIDE/SECRETARY`. Đọc, đăng nhập và các cột khác không ảnh hưởng.
- **Đổi hành vi có chủ đích ở luồng tự chấm:** Thư ký Hội đồng là tác giả hoặc thuộc đội triển khai
  không còn nhận thông báo tiến độ chấm của hồ sơ đó (trước đây trái luật công bằng 2026-10-29).
- **Thông báo mới:** `SCORECARD_PROXY_SUBMITTED` (báo lãnh đạo kèm điểm),
  `SCORECARD_PROXY_ROUND_OPENED` (báo thư ký khi mở vòng, mỗi lần mở kể cả vòng sau khi nộp lại).
  Cả hai nằm trong `EMAIL_NOTIF_TYPES` nên gửi email qua outbox cho người nhận (lãnh đạo; thư ký).
- **Vận hành:** email tới lãnh đạo và thư ký phụ thuộc `EMAIL_ALLOWLIST` (chưa mở thì `SKIPPED`, việc chấm hộ
  vẫn chạy). Vòng đang mở lúc deploy không phát thông báo cho thư ký, nhưng hồ sơ hiện ngay ở «Chờ
  tôi xử lý». Backfill Chủ tịch/Phó Chủ tịch vào vòng đang mở là quyết định riêng.
