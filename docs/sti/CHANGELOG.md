# Changelog

All notable changes to this project will be documented in this file.

Format theo [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) — Vietnamese-friendly.
Phiên bản theo [SemVer](https://semver.org/lang/vi/).

**Quy trình phát hành** (cổng CI `release_guard` kiểm, xem `scripts/ci/check-release-tag.py`):

1. Sửa `VERSION` sang `X.Y.Z`, cùng 5 chỗ ghim số phiên bản mà `backend/tests/test_version_sync.py`
   liệt kê (`uv lock` trong `backend/` cho `uv.lock`).
2. Đổi `## [Unreleased]` dưới đây thành `## [X.Y.Z] - YYYY-MM-DD`, mở mục `Unreleased` mới.
3. `git tag vX.Y.Z` rồi push tag — pipeline tag chạy cổng và gắn thêm nhãn `:vX.Y.Z` cho image.

Triển khai vẫn ghim **digest** (`...@sha256:…`), không ghim nhãn phiên bản — nhãn là để đọc.

## [Unreleased]

### Added

- **Xuất danh sách Ý tưởng đang chờ Ban NCPT&CĐS (`.docx`).** Admin có thêm nút «Xuất DS chờ Ban
  NCPT» ở Danh sách Ý tưởng. File Word liệt kê mọi Ý tưởng đang dừng ở một bước mà người giữ thuộc
  Ban NCPT&CĐS (cả Phòng R&D, Phòng CĐS), dù người đó ngồi ghế nào. Các bước gồm lớp khả thi, duyệt
  báo cáo, chấm điểm, chốt vòng, khen thưởng cấp Cơ sở và trao giải TCT. Mỗi dòng có bước đang chờ,
  người đang giữ, chờ từ ngày, số ngày chờ và đường dẫn tới hồ sơ. Định dạng theo phụ lục khen
  thưởng. Endpoint `GET /proposals/ncpt-pending-report` (ô `users:manage`, rỗng → 422
  `NCPT_PENDING_REPORT_EMPTY`). Chi tiết:
  [ncpt-pending-report.md](./docs/features/ncpt-pending-report.md).
- **«Dừng ý tưởng» ở bước chốt kết quả cấp Cơ sở.** Trong hộp thoại «Chốt kết quả · Cấp cơ sở»,
  Thư ký HĐ SKCT có thêm nút «Dừng ý tưởng» (chỉ bấm được khi vòng chấm đủ phiếu), bắt buộc nhập
  lý do. Hồ sơ sang trạng thái kết thúc mới `STOPPED` («Đã dừng»): không trình lại, không nhận
  thêm phiếu, không khen thưởng, không lên cấp TCT; tác giả nhận thông báo kèm email. Endpoint
  `POST /proposals/{id}/stop-cs` (ô `proposals:conclude_cs`), migration `014` thêm mã vào CHECK
  `ck_proposals_status` (hạ cấp quy về `REJECTED_AT_CS`). Chi tiết:
  [workflow-spec.md](./docs/workflow-spec.md).
- **Hiệu ứng chuyển động ở màn đăng nhập, dashboard và hộp thoại** (Motion,
  [ADR-0024](./docs/adr/0024-hieu-ung-chuyen-dong-motion.md)).
  - **Đăng nhập:** ảnh nền zoom chậm, tiêu đề vén lên theo dòng, cột form hiện so le; đăng nhập sai
    thì thông báo rung nhẹ.
  - **Dashboard:** ô KPI trồi lên lần lượt và đếm số; các khối hiện dần khi cuộn tới.
  - **Hộp thoại:** mở thì phóng nhẹ, đóng thì mờ dần. Lúc đang mờ, cú bấm xuyên qua tới trang.
  - **Toàn app:**
    - Đổi trang thì nội dung mờ dần vào.
    - Form-modal phóng nhẹ khi mở; sheet trên mobile trồi từ đáy.
    - Menu lọc hạ nhẹ xuống khi mở.
    - Dòng bảng trồi lên so le.
    - Toast trượt lên khi hiện, mờ đi khi đóng.
    - Dashboard Nhiệm vụ hiện khối khi cuộn tới.
  - **Đợt 3:** form-modal, menu lọc, picker chọn người, menu người dùng và chuông thông báo mờ đi
    khi đóng (mấy menu chưa có hiệu ứng mở thì nay hạ nhẹ xuống khi mở). Đổi tab thì gạch chân
    hoặc nền trượt sang tab mới, nội dung mờ dần vào.
  - Hiệu ứng chạy xong thì giao diện y hệt trước. Máy bật giảm chuyển động thì chỉ còn mờ dần.
  - Bundle tải đầu tăng khoảng 19 KB gzip (đợt 3 thêm khoảng 1,6 KB).

- **Vai trò Khách (Guest) cho đồng tác giả ngoài PTSC.** Admin tạo tài khoản ở «Thành viên» → «Thêm
  thành viên», tick «Khách (ngoài PTSC)»: không cần Phòng/Ban, không kiêm vai trò khác
  (`GUEST_ROLE_EXCLUSIVE`); người còn ghế, phân công hay hồ sơ do mình tạo thì không chuyển thành
  Khách được (`GUEST_HAS_ASSIGNMENTS`). Khách đăng nhập email + mật khẩu và chỉ có 3 mục: «Ý tưởng tôi
  tham gia» (đồng tác giả hoặc thành viên đội triển khai, chỉ đọc, tải được tệp), «Thông báo», «Hồ sơ
  cá nhân»; bỏ phiếu được trong vòng đồng thuận báo cáo. Hồ sơ khác, kể cả đã hoàn thành, trả 404.
  Chủ hồ sơ chọn Khách ở ô «Đồng tác giả» và đội triển khai Ý tưởng (nhóm «Khách ngoài PTSC»); mọi chỗ
  xếp người khác từ chối (`GUEST_NOT_ASSIGNABLE`), `/users/active` chỉ trả Khách khi có
  `?include_guests=true`. Ba lớp chặn độc lập: trần `GUEST_CELLS` trong `authorize`, hàng rào route
  fail-closed `@guest_allowed` (endpoint mới mặc định đóng với Khách) và phạm vi đọc. Email tới Khách
  chỉ đi khi địa chỉ có trong `EMAIL_ALLOWLIST` — thử relay SMTP gửi ra gmail trước khi bật. ⚠️
  **Deploy:** migration `011` (thêm vai trò `guest`, bump cache RBAC) → backend → frontend; hạ cấp từ
  chối khi còn tài khoản Khách. Chi tiết: [ADR-0023](./docs/adr/0023-vai-tro-guest-tran-quyen.md),
  [`docs/features/guest-role.md`](./docs/features/guest-role.md).

- **«Tiềm năng nhân rộng đặc biệt» trên phiếu chấm cấp Cơ sở.** Phiếu Ủy viên ra SK loại B thì
  màn chấm hiện thêm ô tick (không tick = không). Sáng kiến Loại B mở được đánh giá cấp TCT khi
  ≥ 2/3 phiếu ra SK loại B tick **hoặc** có tờ trình đề cử của HĐ SKCT (hai lối song song; Loại A
  · Đặc biệt vẫn mở thẳng). Nút «Đính tờ trình đề cử TCT» chỉ hiện khi chưa đủ phiếu (hoặc đã
  đính, để cập nhật); mã lỗi `TCT_NOMINATION_REQUIRED` đổi thành `TCT_REPLICATION_QUORUM_NOT_MET`.
  Migration `010` thêm cột `cs_evaluation_scorecards.special_replication_potential` (mặc định
  `false`).

- Cờ `TASKS_MENU_ENABLED` (BE, đọc lúc chạy qua `GET /api/v1/config` → `tasks_menu_enabled`): mở lại
  menu «Nhiệm vụ» ở stage, production vẫn ẩn. Thay dòng lọc cứng `tasks` ở `visibleNavItems`.

- **Lãnh đạo Bộ phận chủ trì duyệt báo cáo triển khai trước Thư ký HĐ SKCT.** Bước mới
  `REPORT_LEAD_REVIEWING` sau vòng đồng thuận: Trưởng hoặc một Phó của đúng Bộ phận chủ trì (Ban:
  Trưởng/Phó Ban · Đơn vị: GĐ/PGĐ) chọn Phê duyệt · Trả lại tác giả · Từ chối; một người là đủ,
  phía tác giả không duyệt. Áp cả hồ sơ đi tắt, bản nộp bổ sung và hồ sơ nạp Excel «Chờ chấm cấp
  Cơ sở». Ô mới `proposals:lead_review_report` (catalog 81 ô), SLA mặc định 3 ngày. **Migration
  `009` chuyển hồ sơ đang chờ Thư ký (có Bộ phận chủ trì) sang chờ Lãnh đạo BPCT** — chạy truy vấn
  đếm ở [ADR-0022](./docs/adr/0022-lanh-dao-bpct-duyet-bao-cao.md) trước deploy để báo người dùng.

- **Phụ lục đề xuất khen thưởng: lọc theo loại + cột điểm tiêu chí.** Hộp thoại xuất thêm ô chọn nhiều
  «Loại Sáng kiến» / «Loại Cải tiến» (vd chỉ SK loại A + Đặc biệt; bỏ trống = mọi loại) và 3 ô tick
  «Tính mới» · «Hiệu quả» · «Ứng dụng» — mỗi ô tick thêm một cột điểm của vòng chấm cấp Cơ sở ngay sau
  cột Xếp loại, bảng vẫn vừa khổ A4 ngang. Chi tiết:
  [`docs/features/reward-proposal-report.md`](./docs/features/reward-proposal-report.md).

- **Sidebar «Ý tưởng» + mục con «Ý tưởng của tôi», trang «Hồ sơ của tôi».** Mục cha đổi tên từ «Ý
  tưởng của tôi» thành «Ý tưởng» vì danh sách đã mở cho mọi người. Mục con mới «Ý tưởng của tôi»
  (`/proposals/cua-toi`, lọc `created_by` = tác giả chính hoặc đồng tác giả) đứng trên «Chờ tôi xử lý».
  Bỏ mục «Tạo ý tưởng» ở sidebar; nút trên trang danh sách vẫn giữ. Bấm tên/avatar trong menu người
  dùng mở trang chỉ đọc `/ho-so` (bộ phận, liên hệ, cách đăng nhập, chức danh). Cột Mã ở danh sách Ý
  tưởng bỏ icon ổ khoá.

- **Xuất Phụ lục đề xuất khen thưởng Sáng kiến / Cải tiến ra file Word đúng mẫu PTSC.** Nút «Xuất phụ
  lục khen thưởng» ở trang Danh sách Ý tưởng (Thư ký HĐ SKCT + admin) mở hộp thoại chọn loại, khối (Cơ
  quan TCT / một Đơn vị / tất cả), khoảng ngày nộp, số + ngày phiếu đề xuất. File gồm PL1 (Sáng kiến) và
  PL2 (Cải tiến) giữ nguyên logo, font, khổ ngang, chân trang mẫu; chỉ lấy ý tưởng có vòng chấm cấp Cơ sở
  mới nhất đủ phiếu và đạt mức, mức thưởng tự tính theo điểm, cột Xếp loại kèm điểm Hội đồng để đối chiếu.
  Hồ sơ nạp từ Excel lịch sử (không có phiếu chấm) không vào phụ lục. Backend thêm thư viện `docxtpl`.
  Chi tiết:
  [`docs/features/reward-proposal-report.md`](./docs/features/reward-proposal-report.md).

- **Import lịch sử Ý tưởng đủ 3 lớp lợi ích + gắn đồng tác giả thật.** Sheet `YTuong` nối cuối 2 cột
  `AC` «Lợi ích định tính» và `AD` «Email đồng tác giả». Cột `AD` khớp email theo vị trí với cột «Đồng
  tác giả»: người có tài khoản vào thẳng hồ sơ, vị trí trống mới tạo tài khoản tạm, nên hết phải gộp tay
  sau mỗi đợt. Sheet mới `LoiIch` (ngay sau `YTuong`) nhận chỉ tiêu làm lợi Trước → Sau, tối đa 5 chỉ
  tiêu/hồ sơ. Template cũ 28 cột không còn đọc được, phải sinh lại bằng `make import-template`. Chi tiết:
  [`docs/features/excel-history-import.md §4e`](./docs/features/excel-history-import.md).

- **Đồng tác giả Ý tưởng** (tối đa 10, chỉ xem): bảng `proposal_co_authors` (migration `008`), nhập ở
  wizard tạo/sửa, thông báo `PROPOSAL_CO_AUTHOR_ADDED`. Đồng tác giả đọc được hồ sơ (`read_clause`),
  tính vào phía tác giả khi tránh xung đột lợi ích (`author_side_ids`), vào «của tôi», Vinh danh cá
  nhân (+1 mỗi hồ sơ) và cột «Đồng tác giả» ở file xuất; đội triển khai được điền sẵn. Không áp cho
  Nhiệm vụ KHCN. Chi tiết: [`docs/features/proposal-co-authors.md`](./docs/features/proposal-co-authors.md).

- **Lọc «Giá trị làm lợi» ở danh sách Ý tưởng.** Chip mới chia `saving_vnd_year` (tiền tiết kiệm/làm
  lợi mỗi năm tự khai) theo 5 dải khớp thang chấm KTKT: Chưa khai (NULL hoặc 0) · Dưới 100 triệu ·
  100 – 500 triệu · Trên 500 triệu – 2 tỷ · Trên 2 tỷ. `GET /proposals?saving_band=…`; mốc tiền khai
  một chỗ ở `SAVING_BAND_EDGES_VND` (`core/constants.py`).

- **Sort theo cột ở 5 danh sách** (Ý tưởng, Tiếp nhận, Nhiệm vụ, Thành viên, panel thành viên Sơ đồ
  tổ chức): bấm tiêu đề cột → tăng → giảm → về mặc định. Sort chạy ở **server** (`sort` + `order`),
  ô trống luôn xếp cuối, tiêu chí phụ `id` để chuyển trang không lặp/mất dòng; «Trạng thái» xếp theo
  thứ tự luồng (trạng thái trượt xếp sau luồng chính; tuple `*_STATUS_SORT_ORDER` ở
  `core/constants.py`), tên tiếng Việt ở panel thành viên xếp theo chữ cái gốc (Đ cạnh D). Khoá
  cũ `recent`/`proposed_date`/`due_date` giữ nguyên hành vi (dashboard vẫn gọi `sort=due_date`).
  Dropdown «Sắp xếp» cũ bị bỏ; màn hẹp
  (\<900px, không còn tiêu đề cột) có chip «Sắp xếp» `SortSelectChip` dùng cùng `sort`/`order`.
  «Xóa bộ lọc» chỉ gỡ lọc, **giữ** sort ở cả 4 bảng (`resetParams({ keep })`). Helper dùng chung
  `services/_list_sort.py`; component FE `SortableTh`.

- **Ô tìm + bộ lọc cho panel thành viên ở Sơ đồ tổ chức** (`/admin/groups`): tìm họ tên/email, chip
  «Chức danh» (kèm «Chưa có chức danh»), chip «Thuộc» (node + cây con). `GET /admin/groups/{id}` nhận
  `q`/`role_code`/`member_group_id`/`sort`/`order`, trả thêm `filtered_member_count` và
  `member_role_options`. Chi tiết: [`docs/features/admin-ia.md`](./docs/features/admin-ia.md).

- **Bấm tên tệp đính kèm để mở xem ngay trên trình duyệt** (tab mới) thay vì phải tải về — áp
  cho PDF, JPG, PNG ở mọi bảng tệp của Ý tưởng, Nhiệm vụ, kỳ họp; Word/Excel/ZIP bấm tên vẫn tải về,
  nút «Tải về» giữ nguyên. `GET …/attachments/{id}/download?inline=true`; BE chỉ ký `inline` cho
  kiểu đã xác minh nằm trong `INLINE_VIEWABLE_TYPES`. Chi tiết:
  [`docs/features/attachment-upload.md §5`](./docs/features/attachment-upload.md).

- **Mục con «Chờ tôi xử lý» dưới Ý tưởng** (`/proposals/cho-toi`) kèm badge số việc: danh sách hồ
  sơ đang đến lượt chính mình (đánh giá khả thi đúng lớp, chấm điểm hội đồng, chấm hộ lãnh đạo).
  Không thêm endpoint — số đếm là `meta.total` của `GET /proposals?assigned_to_me=true`. Persona
  `admin` không có mục. Chi tiết: [`docs/features/my-queue.md`](./docs/features/my-queue.md).

- **Thư ký riêng chấm hộ lãnh đạo ở Hội đồng SKCT và HĐ KHCN.** Thư ký riêng của lãnh đạo Ban TGĐ
  nộp phiếu chấm cấp Cơ sở / cấp TCT thay lãnh đạo bằng tài khoản của mình qua
  `POST /proposals/{id}/cs-evaluations/proxy` và `…/tct-evaluations/proxy` (body thêm
  `on_behalf_of_user_id`). Điểm tính cho lãnh đạo: phiếu giữ `evaluator_id` = lãnh đạo, số phiếu,
  định mức và điểm chốt y như lãnh đạo tự nộp; lãnh đạo vẫn tự chấm được, ai nộp trước thì chốt.
  Cột mới `submitted_by_id` ở hai bảng phiếu ghi người nhập thay. Hai ô quyền mới
  `cs_evaluations:proxy_submit` / `tct_evaluations:proxy_submit` cho `AUTHORITY_AIDE/SECRETARY`
  (không vào `CUSTOM_ASSIGNABLE`); catalog 78 → 80 ô, ma trận vai trò nhóm 143 → 145 ô. Một luật
  «cặp chấm hộ hợp lệ» (`services/_proxy_scoring.py`) dùng chung cho cửa nộp, cửa đọc, `proxy_ballots`,
  hàng chờ và thông báo: lãnh đạo rời Ban TGĐ hoặc mất ghế chấm thì thư ký mất cả quyền chấm lẫn quyền
  đọc. Thư ký đọc đủ hồ sơ chỉ lúc vòng mở và chỉ thấy phiếu của lãnh đạo mình. Tác giả và đội triển
  khai không thấy ai chấm hay ai nhập thay. Màn chấm có chế độ «Chấm thay», danh sách có nhãn «Chưa
  chấm thay / Đã chấm thay», ma trận điểm ghi «Tên lãnh đạo (Tên thư ký nhập thay)». Nhật ký admin
  có category `scoring` với dòng «CHẤM HỘ» (hai tên, mã hồ sơ, không có điểm). Thông báo mới
  `SCORECARD_PROXY_SUBMITTED` (báo lãnh đạo kèm điểm) và `SCORECARD_PROXY_ROUND_OPENED` (báo thư ký
  khi mở vòng); cả hai đều gửi email cho người nhận, và email chỉ đi nếu địa chỉ nằm trong
  `EMAIL_ALLOWLIST`. ⚠️ **Deploy:** migration `006` (cột + 2 ô quyền, bump cache RBAC) và `007`
  (index CONCURRENTLY) phải đi TRƯỚC image; email tới lãnh đạo và thư ký phụ thuộc
  `EMAIL_ALLOWLIST`. Vòng đang mở lúc deploy không phát thông báo cho thư ký. Chi tiết:
  [`docs/adr/0021-thu-ky-cham-ho-lanh-dao.md`](./docs/adr/0021-thu-ky-cham-ho-lanh-dao.md),
  [`docs/features/council-scoring.md`](./docs/features/council-scoring.md) §3.3, §7.

- Bước **«Tác động & Lợi ích»** của Ý tưởng có ba lớp, khai ít nhất một: tiền (Đầu tư/Tiết
  kiệm như cũ) · **chỉ tiêu đo được** Trước → Sau (nhóm Thời gian/An toàn/Chất lượng/Năng suất/Môi
  trường/Khác, tối đa 5 dòng, FE tự tính «↓ 50%») · **mô tả định tính**. Ý tưởng không quy ra
  tiền được nay khai được lợi ích thay vì để trống. Migration `005` thêm `benefit_metrics` (JSONB)
  + `benefit_qualitative`; hiện ở bước Xem lại, form sửa và tab Tổng quan. Luật «ít nhất một lớp»
  chặn ở wizard, form sửa VÀ backend (`_require_benefit`: 422 ở `create`, `submit` nháp, và
  `PATCH` hồ sơ đã nộp; nháp lưu dở thì không chặn). Nhập liệu hàng loạt không qua luật này; hồ sơ
  cũ không có lợi ích chỉ bị chặn khi chủ nhân sửa.

- Danh sách Ý tưởng có bộ lọc **«Năm»** (`year`, năm NỘP theo lịch VN — cùng mốc
  `submit_anchor` với dashboard nên số khớp biểu đồ năm đó). Dropdown «Trạng thái» bổ sung 5 trạng
  thái còn thiếu (Chờ đồng thuận báo cáo, Yêu cầu bổ sung báo cáo, Công nhận CT cấp Cơ sở, Từ chối
  báo cáo triển khai, Trao giải thưởng); test khoá dropdown phủ đủ `ProposalStatus`.

- Danh sách Ý tưởng cho người chấm cấp Cơ sở và cấp TCT biết mình **đã chấm hồ sơ nào**: hàng
  `CS_EVALUATING` / `TCT_EVALUATING` hiện «Chưa chấm» hoặc «Đã chấm · N điểm» theo phiếu của
  CHÍNH người xem ở vòng mới nhất (người khác không thấy phiếu của mình). Thêm bộ lọc **«Phiếu
  chấm»** với «Chờ tôi chấm» / «Đã chấm» (ô `cs_evaluations:create` hoặc `tct_evaluations:create`,
  query `my_score=pending\|submitted`). Hàng đợi «Chờ tôi xử lý» của Ủy viên HĐ SKCT / HĐ KHCN thôi
  giữ hồ sơ mình đã nộp phiếu, nên số đếm trên dashboard giảm dần theo tiến độ chấm.

- Trang chi tiết Ý tưởng có nút **«Nộp lại ý tưởng»** ở `NOT_FEASIBLE` / `REJECTED_AT_CS` /
  `REJECTED_AT_TCT` (chủ hồ sơ hoặc admin, ô nền `proposals:resubmit`). Trước đây BE đã có
  `POST /proposals/{id}/resubmit` nhưng UI không có cửa nào gọi tới. Hộp xác nhận nói đúng chỗ hồ
  sơ quay về: luồng thường về Đã nộp (đi lại vòng khả thi), hồ sơ đi tắt về Đang triển khai.
- «Bộ phận nêu ý tưởng» thêm lựa chọn **«Ban dự án»**: một node chung (`BAN_DU_AN`, loại mới
  `PROJECT_BOARD`, 0 vai trò) đứng ngang Cơ quan TCT và các Đơn vị. Ai cũng chọn được; chọn thì
  hiện ô «Tên Ban dự án» (bắt buộc khi nộp, nháp được để trống, ≤200 ký tự, cột mới
  `proposals.project_board_name`). Tên hiện ở tab Tổng quan và cột danh sách dạng «Ban dự án —
  \<tên>»; được tick đi tắt; không nhận chủ trì/phối hợp; import lịch sử từ chối node này. Chi tiết:
  [`docs/features/single-tenant-scopes.md`](./docs/features/single-tenant-scopes.md) §5a.
  ⚠️ **Deploy:** cột mới FOLD thẳng vào baseline `001` (chủ dự án xác nhận prod chưa go-live;
  sha256 ghim lại ở `backend/alembic/BASELINE_FREEZE` — lần fold cuối). `upgrade head` trên DB đã ở
  `001` là no-op, nên UAT/prod phải **reset DB** (dựng lại + seed + import lịch sử) trước khi deploy
  bản này; máy dev `make reset-db`.

- Import lịch sử Ý tưởng nhận thêm Kết quả **«Chờ chấm cấp Cơ sở»**: hồ sơ giấy đã báo cáo triển
  khai nhưng chưa chấm cấp Cơ sở được nạp vào `IMPLEMENTATION_REPORTED` (đi tắt, mã SKCT do hệ thống
  cấp lúc nạp, mã cũ ghi vào lịch sử) để Thư ký HĐ SKCT mở vòng chấm ngay trong hệ thống. Ngày kết
  quả, QĐ, tiền thưởng phải để trống; `files/` chỉ nhận 4 giai đoạn trước vòng chấm. Chi tiết:
  [`docs/features/excel-history-import.md`](./docs/features/excel-history-import.md) §2.

- Ảnh bìa ở tab Tổng quan của Ý tưởng và Nhiệm vụ bấm vào là xem trọn ảnh đúng tỉ lệ trên nền tối
  (khung thu nhỏ vẫn cắt mép như cũ). Escape, nút «Đóng» hoặc bấm ra nền để đóng; trên màn cảm ứng
  nhãn gợi ý phóng to luôn hiện.

- Bảng «Thành viên» (`/admin/users`): tài khoản chờ duyệt có nút «Từ chối» ngay trên dòng, cạnh
  «Duyệt», không phải mở hộp duyệt. Dòng vừa từ chối tự rời khỏi lựa chọn hàng loạt.

- Màn chấm điểm (cấp Cơ sở + cấp TCT) hiện **ý tưởng có khả năng trùng** ngay trên TC1 Tính mới:
  ý tưởng đã nộp có TÊN gần giống hồ sơ đang chấm (cùng bộ so khớp pg_trgm với cảnh báo trùng ở
  wizard tạo, loại chính hồ sơ đó), mở hồ sơ trùng ở tab mới để không mất phiếu đang chấm. Chi
  tiết: [`docs/features/knowledge-library.md`](./docs/features/knowledge-library.md) §5.4.

- Danh sách Ý tưởng có cột **«Lĩnh vực»** và bộ lọc Lĩnh vực (`GET /proposals?domain_id=`, list
  item thêm `domain_name`). Lọc chỉ khớp **Lĩnh vực chính** — đúng cột hiển thị, khác Thư viện
  tri thức (khớp cả phụ).

### Changed

- **Trưởng Bộ phận chủ trì duyệt được báo cáo triển khai của Ý tưởng mình tham gia.** Ở bước
  «Chờ Lãnh đạo BPCT duyệt báo cáo» (`REPORT_LEAD_REVIEWING`), Trưởng BPCT thuộc phía tác giả
  (chủ hồ sơ, đồng tác giả, thành viên đội triển khai) không còn bị chặn: thấy nút duyệt, có hồ
  sơ trong «Việc của tôi», nhận thông báo và nhắc SLA. Phó BPCT và admin thuộc phía tác giả vẫn
  tránh mặt; các bước khác có luật tránh mặt giữ nguyên. Ghế miễn khai một chỗ
  `LEAD_REPORT_UNRECUSED_SEAT`. Sửa đổi [ADR-0022](./docs/adr/0022-lanh-dao-bpct-duyet-bao-cao.md).
- **Ô chọn người hiện email dưới họ tên và tìm được theo email** — hai người trùng họ tên cùng
  đơn vị (prod: hai «Nguyễn Văn Hải» ở PPS) trước đây không phân biệt được khi chọn. Áp cho
  `UserPicker` (đồng tác giả, đội ngũ, hội đồng Nhiệm vụ, phân công…), hộp «Thêm thành viên» và
  modal «Sửa chức danh»; ô đang chọn hiện email, chip người đã chọn hiện email khi rê chuột.
  `GET /users/active` và `GET /tasks/{id}/council-member-options` trả thêm `email` (Guest vẫn bị
  hàng rào chặn khỏi `/users/active`).
- **Tối ưu lớp biên và độ bền vận hành.**
  - **Nén:** container frontend nén JS/CSS/SVG/HTML: bản `.gz` dựng sẵn lúc build, phục vụ bằng
    `gzip_static`. Lượt tải đầu mỗi trang giảm khoảng 70%; riêng entry JS từ 107 KB còn 31 KB.
    Kong UAT nén JSON của API. Template Nginx ở `deployment-plan.md` và `on-prem/10-templates.md`
    cũng nén JSON. Không template nào nén `text/event-stream`.
  - **HTTP/2:** Kong UAT nghe `8443 http2 ssl`; trước đây ghi đè `KONG_PROXY_LISTEN` làm mất HTTP/2.
    Template on-prem cũng thêm `http2`. Mỗi tab giữ một luồng SSE, nên với HTTP/1.1 chỉ vài tab là
    API phải xếp hàng chờ.
  - **`index.html`:** trả `Cache-Control: no-cache`, mở lại trang thì hỏi server (304 nếu không đổi).
    Sau deploy trình duyệt không còn giữ HTML cũ trỏ tới chunk đã bị xoá.
  - **Postgres:** mọi connection của app mang `statement_timeout` 30s,
    `idle_in_transaction_session_timeout` 5 phút và `application_name=ptsc-backend-<env>`
    (`app/db/session.py`). Migrate mang `lock_timeout` 5s (`alembic/env.py`): DDL phải chờ khoá thì
    hỏng sau 5s, deploy dừng còn release cũ vẫn chạy; trước đây nó làm app đứng suốt lúc chờ.
  - **uvicorn:** thêm `--timeout-graceful-shutdown 5`, vì luồng SSE từng giữ container tới khi Docker
    SIGKILL. Thêm `--timeout-keep-alive 75`, dài hơn idle 60s của Kong, hết 502 lác đác.
  - ⚠️ **Máy chủ:** production chưa chốt Kong hay host Nginx (HT-08). Cổng nào đang chạy thì phải
    tự thêm gzip JSON và kiểm HTTP/2 bằng `curl -sI --http2 https://<host>/`.
- **Tối ưu tải trang và đường đọc.**
  - **Lượt tải đầu:** JS cần cho lượt tải đầu từ 275 KB còn 207 KB gzip (54 → 28 tệp). Chunk
    `forms` (zod + react-hook-form, 125 KB) hết bị tải ở mọi trang:
    - `manualChunks` của Rolldown từng gom cả React vào `forms`; nay dùng `codeSplitting.groups`
      có `priority` (`vite.config.ts`).
    - `zod-config` bật `jitless` qua `globalThis.__zod_globalConfig`, không import zod.
    - Hộp đổi mật khẩu (chỉ Khách) và khung cắt ảnh (`react-easy-crop`) nạp lười.
    - Màn chấm điểm có file route riêng. Trước đây route lazy-import cả barrel
      `@/features/proposals`, nên màn này rơi vào chunk tải đầu.
  - **Ô tìm danh sách Ý tưởng/Nhiệm vụ** so trên `search_text_norm` (có index trigram) thay vì
    `ILIKE` tiêu đề/mã. Gõ không dấu vẫn khớp: «danh gia» ra «Đánh giá».
  - **Thông báo bình luận** ghi một lô cho mọi người nhận (một `INSERT`), không còn mỗi người
    một câu.
  - **Access log + security headers** viết lại thành middleware ASGI thuần. `BaseHTTPMiddleware`
    dựng task group và memory stream cho mỗi request, rồi chuyển tay từng chunk SSE. Hành vi giữ
    nguyên: log ghi lúc gửi header, lỗi chưa bắt vẫn ghi 500.
- **Tối ưu đợt 2: thông báo theo lô, nạp trang sớm, quan sát vận hành.**
  - **Thông báo theo lô:** bốn chỗ trước đây ghi một câu `INSERT` cho mỗi người nhận, nay ghi
    một lô cho cả lượt:
    - phân công hội đồng chấm;
    - mở vòng chấm hộ lãnh đạo (mỗi Thư ký một dòng, liệt kê mọi lãnh đạo mình chấm hộ);
    - mời bỏ phiếu đồng thuận báo cáo của Ý tưởng và Nhiệm vụ;
    - rút báo cáo khỏi vòng đồng thuận.
  - **Nhắc SLA sớm hơn:** job Ý tưởng chạy lúc 07:30 thay vì 08:00. Job Nhiệm vụ chạy lúc 07:40
    thay vì 08:10, vẫn cách job Ý tưởng 10 phút.
  - **Nạp trang sớm:**
    - Có dấu hiệu còn phiên thì chunk của trang đích được tải song song với
      `POST /auth/refresh`, không còn chờ refresh xong mới tải.
    - Rê chuột lên link nội bộ khoảng 65 ms hoặc focus vào link thì chunk trang đó được tải trước
      (`app/routePreload.ts`).
    - Logo trắng ở sidebar và màn đăng nhập thu về đúng cỡ hiển thị: từ 42 KB còn 10 KB.
  - **Access log có `http.route`:** dòng log mang mẫu route (`/api/v1/proposals/{proposal_id}`),
    nên Kibana gom được p95 theo endpoint. Trước đây `url.path` mang id thật, mỗi hồ sơ thành
    một nhóm riêng.
  - **Image backend nhẹ khoảng 160 MB:** `COPY --chown` thay cho `chown -R` chạy sau bước COPY.
    Bước `chown -R` đó chép lại trọn `/app` (`.venv`) sang một lớp mới, nên image cũ mang hai
    bản `/app`.
  - **k6 nightly** có thêm người dùng thường (đọc theo phạm vi), trang chi tiết Ý tưởng/Nhiệm vụ
    và 200 kết nối SSE giữ suốt pha tải. Ngưỡng p95 siết lại: danh sách và dashboard 600 ms (trước
    là 800 và 1500 ms), chi tiết 800 ms. Đo tại máy: 200 kết nối SSE không làm đổi p95 của các
    request đọc.
  - **Vận hành Postgres:** runbook
    [postgres-query-observability.md](./docs/operations/postgres-query-observability.md) hướng dẫn
    bật `pg_stat_statements` và slow log (không in tham số bind ra log), và đo `pool_pre_ping`
    trước khi tính chuyện tắt. Cả hai cần cửa sổ restart `sti-postgres`. PITR ghi nợ ở
    `TODOS.md` §12 (file đã gỡ 2026-12-09).
- **Chức danh lãnh đạo Đơn vị/Chi nhánh gọi là «Giám đốc» / «Phó Giám đốc»** thay cho «Trưởng Đơn
  vị» / «Phó Đơn vị» — đổi nhãn ở `group_role_label` (modal «Sửa chức danh», cột Vai trò, bộ lọc
  Chức danh, ma trận quyền). Mã vai trò `SUBSIDIARY/HEAD\|DEPUTY` và quyền giữ nguyên; «Thư ký Đơn
  vị» (Thư ký Bộ phận, khác Thư ký HĐ SKCT) không đổi.
- **Thành viên HĐQT không tạo Ý tưởng.** HĐQT là cấp cao nhất, không đi luồng nêu ý tưởng (chủ dự
  án, 2026-11-28). Người có Bộ phận công tác (`users.department_id`) là node loại
  `BOARD_OF_DIRECTORS` bị chặn ở cả ba cửa tạo — `POST /proposals`, `POST /proposals/drafts`, nộp
  nháp — kể cả lối «Ban dự án» vốn ai cũng chọn được (422 `VALIDATION_ERROR` «Thành viên Hội đồng
  Quản trị không tạo Ý tưởng»). Vẫn làm đồng tác giả được; seed/import không bị chặn. Payload
  `/auth/me` và login mang cờ `proposing_allowed`; FE ẩn nút «Tạo ý tưởng» ở danh sách, thanh điều
  hướng mobile, thẻ chào dashboard, và đưa `/proposals/create` gõ tay về danh sách.
- **`TASKS_MENU_ENABLED=false` nay đóng hẳn luồng Nhiệm vụ, không chỉ ẩn menu (KT-44).** Trước đây
  gõ thẳng `/tasks/new` trên production vẫn tạo và nộp được Nhiệm vụ — đốt một số trong dãy mã NV
  và bắn thông báo cho luồng đang «tạm ẩn». Cờ tắt thì mọi cửa ghi của ba router Nhiệm vụ (hồ sơ,
  bình luận, ảnh minh hoạ) trả 403 `TASKS_FLOW_DISABLED`, đọc vẫn mở, job nhắc SLA Nhiệm vụ nghỉ.
  Cờ bật (local/uat) thì không đổi gì.
- **Trang đầu tải ít JS hơn ~27%: tắt `mergeCommonChunks` của Rolldown.** Mặc định Rolldown gộp
  module dùng chung vào chunk của trang lazy `proposals/detail.tsx` + `list.tsx` rồi để entry import
  tĩnh chunk đó, nên mọi màn (kể cả `/login`) tải sẵn hai trang Ý tưởng: 83 `modulepreload`, 1.068
  KB JS. Nay `build.rollupOptions.experimental.chunkOptimization.mergeCommonChunks = false` ở
  `frontend/vite.config.ts`: entry còn 47 `modulepreload`, 782 KB (gzip 341 → 247 KB); `/login`
  1.078 → 792 KB, `/dashboard` 1.134 → 858 KB, `/tasks/:id` 1.290 → 1.103 KB, không route nào nặng
  thêm (số chunk 160 → 167).
- **Tải trang không còn gọi `unread-count` hai lần.** `useSseStream` làm mới query mỗi lần luồng
  SSE mở, kể cả lần mở đầu chỉ vài chục ms sau GET lúc mount: đo trên stage, mọi lượt tải trang cần
  đăng nhập (185/185) gọi `/notifications/unread-count` 2 lần, `/dashboard` và `/notifications` còn
  gọi trùng danh sách thông báo (`/notifications` thêm cả `counts`). Nay bỏ qua lần mở đầu của luồng
  đầu tiên; EventSource tự nối lại và luồng mở bằng vé mới (đổi access token, xin lại sau 15 s) vẫn
  làm mới như cũ. Áp cho cả luồng Trao đổi. Đo A/B trên bản build local (12 lượt tải mỗi bên): mọi
  endpoint thông báo còn đúng 1 lần, luồng SSE vẫn mở. Đánh đổi: sự kiện rơi đúng vào quãng giữa GET và lúc luồng mở sẽ chờ sự kiện kế tiếp hoặc
  lần quay lại tab khi query đã cũ (`staleTime` 30 s).
- **Tab «Bên liên quan & Lịch sử» gọn lại.** Bảng bên liên quan còn 3 cột (Nhóm · Người / Đơn vị ·
  Vai trò): Ban/Phòng thành dòng phụ dưới tên, số «n đầu mối · m nhóm» lên tiêu đề thẻ, bỏ hàng
  tổng ở chân; tiêu đề thẻ đậm, bộ lọc bản gọn một dòng, bảng không kẻ sọc, vai đang giữ việc tô
  nền navy nhạt kèm nhãn «Đang tới lượt» ở cột Nhóm — áp cả tab Bên liên quan của Nhiệm vụ. Đội
  triển khai của Ý tưởng hiện vai trò thật («Chủ nhiệm nhiệm vụ»…) ở cột Vai trò. Lịch sử xử lý
  của Ý tưởng đổi từ bảng sang dòng thời gian gom theo ngày có trục dọc: mỗi mục ghi «từ → đến»,
  người · giờ, ghi chú trong ô nền xám, kèm chú giải 4 màu chấm. Hai khối đặt cạnh nhau ngay từ
  màn 1440px (cột tab từ 726px), hẹp hơn thì xếp chồng.

- **Ghế Phó Bộ phận nhận người của Phòng trực thuộc** (như Thư ký/Thư ký phụ), để Phó Ban kiêm
  Trưởng Phòng con được — `users.department_id` chỉ chứa một Bộ phận nên trước đây hai chức danh
  này không cùng tồn tại. Ghế Trưởng vẫn đòi thuộc CHÍNH Bộ phận (trigger DB không đổi). Áp ở cả
  cửa xếp người `/admin/groups`, cửa ghế phụ cũ và chốt chuyển bộ phận.

- **Tab «Kế hoạch triển khai» đọc nhanh hơn** (cả Ý tưởng lẫn Nhiệm vụ). Cảnh báo trễ lên đầu tab,
  đếm theo công việc («3 việc trễ hạn, muộn nhất 8 ngày»), kèm chữ bấm được «Chỉ xem việc trễ». Dải
  6 ô số thay bằng thẻ tóm tắt hai nửa: tiến độ công việc (thanh chia mỗi việc một đoạn, chú giải
  chỉ in trạng thái đang có việc) và thời gian kế hoạch (thanh theo phân kỳ, vạch hôm nay, dòng
  «Hôm nay 22/11 · còn/quá hạn n ngày»). Bảng Phân kỳ & công việc còn 5 cột — Phụ trách · Hạn ·
  Lịch · Trạng thái: dòng phân kỳ nền xám, công việc thụt lề bên dưới, «Lịch» là thanh đặt theo
  ngày, «Bàn giao» in ngay dưới tên phân kỳ; ô lọc trạng thái gọn một dòng. Khoảng ngày của kế
  hoạch tính từ mốc sớm nhất tới mốc muộn nhất, nên phân kỳ chạy song song không còn bị báo «quá
  hạn» oan. Đội ngũ và KPI đứng cạnh nhau khi đủ chỗ (màn 1440 trở lên); Đội ngũ bỏ hàng tổng và
  thanh % (còn con số), số đếm lên tiêu đề thẻ; KPI ghi «Hiện trạng · Hiệu quả» như trang soạn (cả
  bản nháp đề nghị điều chỉnh). Ô «Ngân sách» rời dải tóm tắt — tổng vẫn ở chân bảng Ngân sách.

- **Đổi mã trạng thái `IMPLEMENTATION_REPORTED` → `REPORT_SECRETARY_REVIEWING`** (chờ Thư ký HĐ SKCT
  xem xét báo cáo). Migration `009` đổi ở dữ liệu, lịch sử, SLA, loại thông báo; `audit_logs` và log
  ELK trước deploy vẫn mang mã cũ — tra xuyên mốc deploy phải tìm cả hai mã.
- **Bước cuối «Đính kèm & Nộp» của wizard tạo ý tưởng gọn và rõ đường đi hơn.** Bước này bày ba
  thẻ rời trên khung rộng hơn bốn bước nhập (1240px): «Tệp đính kèm» và «Sáng kiến này đang ở giai
  đoạn nào?» bên trái, «Xem lại trước khi nộp» bên phải; ô cam đoan ở thẻ riêng cuối bước. Vùng thả
  tệp còn một hàng; mỗi tệp một dòng có ô loại tệp tô màu theo nhóm · dung lượng · trạng thái (tệp
  chưa nộp ghi «sẽ tải lên khi nộp»). Ô tick «Sáng kiến đã triển khai» thành hai thẻ lựa chọn cạnh
  nhau kèm dải «Lộ trình sau khi nộp» 5 chặng dạng vạch, đổi theo lựa chọn — luật đi tắt không
  đổi. «Xem lại» chia bốn nhóm theo bốn bước, mỗi nhóm có «Sửa», trường trống có «Bổ sung».
- **Lớp 1 khả thi: Thư ký HĐ SKCT là tác giả/đồng tác giả không đánh giá** (kể cả admin kiêm tác
  giả); Thư ký khác của HĐ SKCT đánh giá. Hồ sơ không vào «Việc của tôi» và không báo cho người đó.
- **Trang soạn kế hoạch triển khai gọn hơn** (kế hoạch Ý tưởng, kế hoạch Nhiệm vụ, đề nghị điều
  chỉnh). Tiêu đề mục về một hàng, bên phải có dòng tóm tắt («2 giai đoạn · 4 việc · 09/11 →
  19/11/2026»). Đội ngũ thành bảng có thanh «Tổng tham gia». Giai đoạn thu/mở được: vào trang chỉ
  mở giai đoạn đầu tiên chưa hoàn thành, giai đoạn có lỗi tự mở khi bấm gửi; lúc thu vẫn thấy
  khoảng ngày và số việc. Dòng công việc bỏ nhãn lặp, nằm một dòng từ 1440px (hai dòng gọn dưới
  mốc đó); «Hỗ trợ» là nút tròn mở danh sách chọn người. Khối «Bước tiếp theo» (Gửi kế hoạch · Lưu
  nháp) chuyển sang đầu cột phải, cùng thẻ tóm tắt dính theo trang khi cuộn; thẻ tóm tắt vẽ dải
  giai đoạn và thanh tiến độ công việc thay cho các dòng đếm. Ngân sách · KPI · Rủi ro trình bày
  dạng bảng trong thẻ; vùng thả tài liệu còn một hàng.
- **Tiền thưởng nội suy theo điểm làm tròn tới trăm nghìn đồng thay vì tới triệu** (chủ dự án chốt
  2026-11-13): 24.450.000 ⇒ 24.500.000 (trước ⇒ 24.000.000). Đổi chung ở `award_amount_vnd` nên áp cho mức
  gợi ý khen thưởng cấp Cơ sở, trao giải cấp TCT, Giải thưởng Nhiệm vụ KHCN và Phụ lục đề xuất khen
  thưởng (cột «Mức thưởng (Triệu đồng)» ghi `24.5`). Ví dụ: Sáng kiến Loại A 80 điểm 43tr ⇒ 42,9tr. Khoản
  đã ghi nhận trước đó giữ nguyên số đã lưu. [ADR-0016](./docs/adr/0016-tien-thuong-noi-suy-theo-diem.md)
  §1 ghi sửa đổi.
- Test BE: bỏ 13 hàm test trùng lặp, thêm 2 ca ở đúng tầng. Luật nhân sự hỗ trợ của Kế hoạch (8 test
  cũ) giờ chỉ kiểm ở biên schema, chạy cho cả hai luồng, có thêm 2 ca trước đây chưa phủ (phân kỳ chưa
  có người phụ trách; hỗ trợ trùng người phụ trách ở cấp công việc). 5 test catalog và INV-1 lặp lại của
  ghế Nhiệm vụ đợt 4/5 được bỏ, vì `test_task_rbac_catalog` và `test_seat_grant_defaults` đã ghim chúng.
- **Định mức phiếu chấm Hội đồng hạ từ ⌈70%⌉ xuống ⌈2/3⌉ số người chấm** (chung HĐ SKCT và HĐ
  KHCN, `submission_quorum`): HĐ SKCT 16 ghế đủ phiếu ở 11 thay vì 12. Vòng đang mở chỉ tự tính lại
  khi có phiếu mới, nên sau deploy chạy một lần `scripts/recompute_round_quorum.py` (dry-run mặc định,
  `--apply` để ghi; audit `proposal.evaluation_round_recomputed`). Chi tiết:
  [`docs/features/council-scoring.md §4`](./docs/features/council-scoring.md).
- **MinIO local + CI chuyển sang fork cộng đồng `pgsty/minio` + `pgsty/mc`
  (`RELEASE.2026-08-04T00-00-00Z`).** Image chính thức `minio/minio`, `minio/mc` đã bị gỡ khỏi Docker
  Hub lẫn Quay nên `make up` và job CI kéo image hỏng. Cùng entrypoint/CLI, có sẵn `mc ready` cho
  healthcheck. Production KHÔNG đổi (vẫn ghim digest ở registry nội bộ). Chi tiết:
  [ADR-0013](./docs/adr/0013-minio-self-host-storage.md).
- **Thư ký Hội đồng là tác giả hoặc thuộc đội triển khai không còn nhận tiến độ chấm của hồ sơ đó.**
  Thông báo tiến độ «x/N» và «đủ phiếu» nêu tên người chấm, nên nay lọc tác giả và đội triển khai
  khỏi người nhận ở cả hai cấp, cả luồng tự chấm (trước đây trái luật công bằng đã áp từ 2026-10-29).
- **Nộp phiếu chấm lỗi nay cũng tải lại hồ sơ, cả ở luồng tự chấm.** Phiếu có hai người ghi nên lỗi
  «đã nộp» nghĩa là người kia vừa nộp trước: màn chấm nạp lại phiếu từ server thay vì giữ số đang gõ.
- **Số bước ở ma trận quyền (`/admin/permissions`) dịch theo 2 ô chấm hộ.** Bước đứng sau
  `cs_evaluations:proxy_submit` (bước 10) cộng 1, sau `tct_evaluations:proxy_submit` (bước 16) cộng
  thêm 1: ví dụ `proposals:record_tct_award` từ 16 thành 18, `proposals:conclude_cs` từ 10 thành 11.
- **Dòng `council_assignment.set` cũ trong Nhật ký admin** nay mang mã hồ sơ (chưa có mã thì
  tiêu đề) ở `target`, vì Nhật ký admin biết tra tên hồ sơ cho `resource_type = proposal`; nội dung
  câu giữ nguyên.

- **Deploy tự migrate database** (UAT tự động, production vẫn một nút `deploy_production`): job
  deploy gọi `install-release` → `migrate-release` → `activate-release`. Lệnh mới của agent trên VM
  chạy `alembic current` bằng image backend của release; chưa ở head thì `pg_dump` ra file trên VM
  app rồi `alembic upgrade head`, hỏng thì release mới chưa bật. Gỡ biến `MIGRATION_APPLIED` và job
  `stage_migration_notice`; `check-migration-gate.sh` chỉ còn BÁO để câu xác nhận nút deploy
  production nói rõ release có migration. Bản agent đang chạy trên VM nay nằm ở `infra/vm-agents/`
  (kèm `install-agents.sh`); timeout job deploy 20 → 45 phút.

- **PTSC Long Phú về lại danh sách Đơn vị** (17 Đơn vị) dưới tên «Chi nhánh PTSC Long Phú (PTSC
  Long Phu)», mã `PTSC_LP`. Chủ dự án chốt ngày 2026-11-02 rằng Long Phú là Chi nhánh ngang cấp
  Đơn vị, chứ không chỉ là một Ban dự án. Mã cũng rời `RETIRED_DEPARTMENT_CODES`, nên seed không
  còn xoá mềm nó. Ý tưởng của Ban dự án Nhiệt điện Long Phú vẫn nêu dưới node «Ban dự án».
- **Gỡ 3 Phòng con của Văn phòng Đảng - Đoàn thể** (Phòng Tổ chức - Cán bộ (Đảng), Phòng Công tác
  Đảng, Đoàn Thanh niên) khỏi seed; Trưởng VP phụ trách cả mảng. Ba Phòng này không có ai thuộc, ghế
  Trưởng do tài khoản ảo `leader+<mã>@ptsc.vn` giữ. Mã vào `RETIRED_DEPARTMENT_CODES`: env đã seed
  gỡ ghế + xoá mềm tài khoản ảo trước, lượt retire sau mới gỡ được Phòng.
- **Seed dựng lại đúng dữ liệu tổ chức của production (chụp 2026-11-02).** Seed `init` trên DB
  trống nay ra cùng cây tổ chức, tài khoản, chức danh, ma trận quyền và cấu hình SLA như production.
  - File mới `seed_data/prod_users.py` thêm 130 tài khoản ngoài danh bạ: 112 tài khoản từ đợt nạp
    lịch sử, 15 Giám đốc Đơn vị ở HĐ KHCN và 3 tài khoản POS.
  - Roster HĐ SKCT và HĐ KHCN chép theo production, HĐ KHCN theo QĐ 07/QĐ-PTSC (3 Phó Chủ tịch,
    Giám đốc 17 Đơn vị). Trước đây chạy seed lên production sẽ đổi vai người thật.
  - Thêm một tuỳ chỉnh người nhận nhắc SLA ở bước chấm cấp Cơ sở (nhắc cả Ủy viên lẫn Thư ký HĐ
    SKCT). Seed chỉ thêm, không ghi đè.
  - Thư ký demo/e2e/showcase đổi sang Nguyễn Đăng Khoa (`khoadn`, HĐ SKCT) và Hà Tiến Nam
    (`namht`, HĐ KHCN), vì `manhtran` và `thuongnguyen` nay là Ủy viên.
- Khối «Tổng điểm của bạn» ở màn chấm điểm thôi dính đáy màn hình — đứng yên ở cuối phiếu, khỏi che
  bảng mức điểm trên màn laptop thấp. Dưới 900px vẫn còn thanh mỏng ghim tổng điểm + nút gửi.

- **Chủ tịch và Phó Chủ tịch HĐ SKCT + HĐ KHCN cùng chấm điểm Ý tưởng** như Ủy viên: trừ Thư ký,
  mọi thành viên Hội đồng đều được xếp vào vòng chấm cấp Cơ sở / cấp TCT và nhận phiếu. Hai ghế
  chủ trì nhận ô `cs_evaluations:create` / `tct_evaluations:create` (ma trận 139 → 143 ô), roster
  chấm đọc `COUNCIL_SCORER_CODES`, và guard mở vòng chặn khi bất kỳ ghế chấm nào bị tắt ô (lỗi
  nêu tên ghế). Vòng đang mở giữ roster cũ — roster chụp lúc mở vòng. ⚠️ **Deploy:** migration dữ
  liệu `004` đắp 4 ô cho UAT/PROD (seeder không đắp ô cho vai trò đã có). Chi tiết:
  [`docs/features/council-scoring.md`](./docs/features/council-scoring.md) §2.

- **Tác giả và đội triển khai Ý tưởng chỉ thấy điểm bình quân** của vòng chấm cấp Cơ sở và cấp
  TCT: tổng bình quân, bình quân từng tiêu chí, kết luận, xếp loại và «x/y phiếu». Họ không còn
  thấy ai chấm bao nhiêu, nhận xét từng người hay danh sách ủy viên. Luật này đứng trên mọi vai
  trò khác, kể cả admin. Phiếu từng người nay chỉ admin và người giữ ghế trong hội đồng của đúng
  cấp xem được. Người khác ở mức `full` (Trưởng Bộ phận, người xem hồ sơ đã hoàn thành…) cũng chỉ
  thấy bình quân. Mọi response workflow mặc định không mang phiếu; `GET /proposals/{id}` thêm cờ
  `scorecards_visible` ở vòng chấm. `GET …/council-members` trả rỗng cho người không được xem.
  Ô «Tổng điểm (bq)» và 3 thanh tiêu chí nay đọc số BE chốt (`final_*`) khi vòng đủ định mức, nên
  Hội đồng và tác giả cùng thấy một con số. Chân bảng vẫn là bình quân số học của các phiếu.
  Chi tiết: [`docs/features/council-scoring.md`](./docs/features/council-scoring.md) §7, §9.

- **HĐQT và Ban Kiểm soát rời Ban chức năng**, mỗi node một loại nhóm riêng (`BOARD_OF_DIRECTORS` /
  `SUPERVISORY_BOARD`, neo `none`, 0 ô quyền): chức danh duy nhất «Chủ tịch HĐQT» / «Trưởng Ban
  Kiểm soát», người không giữ chức danh hiện «Thành viên» / «Kiểm soát viên» thay cho «Chuyên
  viên»; HĐQT không có Phó Chủ tịch, cả hai không còn Phó/Thư ký Ban. Chủ tịch HĐQT đọc toàn bộ Ý
  tưởng + Nhiệm vụ và vào persona Lãnh đạo như Ban TGĐ, nên xếp ghế HĐQT ở «Sơ đồ tổ chức» đòi
  `users:manage` như Ban TGĐ (người chỉ có `departments:manage` không thấy node này); Trưởng BKS
  về persona mặc định. Người đang giữ chức danh HĐQT/BKS phải gỡ chức danh trước khi đổi Bộ phận,
  bị khoá hoặc bị xoá tài khoản (422). BKS vẫn nêu Ý tưởng, vẫn tick được đi tắt và vẫn là đơn vị
  công tác của thành viên nhưng không còn chủ trì/phối hợp Ý tưởng, không chủ trì Nhiệm vụ.
  ⚠️ **Deploy:** migration DỮ LIỆU đầu tiên sau baseline (`002`) — đổi loại hai node, ghế Trưởng
  Ban chuyển sang chức danh mới, ghế Phó/Thư ký Ban ở hai node bị gỡ (người vẫn thuộc node). Thứ
  tự: deploy image mới TRƯỚC rồi chạy ngay `alembic upgrade head` (`002` + `003`), sau đó mới seed —
  code cũ trả 500 ở node đã đổi loại, còn code mới đọc được dữ liệu trước `002`. Cổng migration của
  prod đòi `MIGRATION_APPLIED`. Kiểm kê chỉ đọc ngày 2026-10-28: UAT và prod đều ở `001`, mỗi node
  đúng 1 ghế Trưởng và không có ghế Phó/Thư ký, nên `002` không gỡ ghế của ai.

- `PTSC_LP` (Ban dự án Nhiệt điện Long Phú) không còn là Đơn vị: rời seed (còn 16 Đơn vị) và vào
  `RETIRED_DEPARTMENT_CODES` (xoá mềm ở lượt seed kế tiếp nếu không còn gì trỏ vào).

- Import lịch sử Ý tưởng: mã SKCT của MỌI hồ sơ nạp giờ do hệ thống cấp (`{LĨNH_VỰC}-{YY}-{NNN}`, năm
  của Ngày kết quả; dòng Chờ chấm lấy năm nạp). Cột A «Mã SKCT» chỉ còn là tên thư mục `files/` và khoá
  nối sheet Kế hoạch, được chép vào lịch sử hồ sơ (`mã cũ: …`) và không còn bị so với DB. Trước đây cột
  này được lưu nguyên nên hồ sơ nạp mang mã giấy kiểu `POS-001`, lệch chuẩn mã của hệ thống. Mã NV
  của luồng Nhiệm vụ giữ nguyên cách cũ.
- CI: merge vào `dev` không còn sinh pipeline nhánh. Pipeline đó chỉ test và build lại đúng code mà MR
  `feature → dev` vừa test và MR `dev → stage` sẽ test lại, image của nó cũng không được deploy, nên
  chỉ làm dài hàng đợi trên runner duy nhất. Pipeline theo lịch và «Run pipeline» tay trên `dev` vẫn
  chạy. Badge pipeline ở README chuyển sang nhánh `stage`.
- CI: MR `stage → main` và push `main` không còn test/build lại. Production deploy đúng digest đang
  chạy trên UAT và `production_provenance` đã chặn khi cây `main` khác cây `stage` đã test, nên image
  build ở `main` chưa từng được dùng. Pipeline push `main` vào thẳng provenance → preflight → nút deploy.
- CI: tab «Tests» và widget MR hiện test đỏ (JUnit từ pytest, vitest, e2e @critical) và số coverage;
  diff MR tô dòng có/không được test (Cobertura). Job tự chạy lại một lần khi hỏng do hạ tầng
  (runner, API, scheduler), không bao giờ khi test đỏ thật; `deploy_stage` cố ý không retry.
- CI: job `shellcheck` chặn từ mức warning trên mọi script `*.sh` (deploy, backup, rollback,
  restore); `smoke_stage` kiểm UAT qua URL thật ngay sau deploy (`HEALTHCHECK_SKIP_JOBS=1` bỏ phần
  backup/diễn tập); `production_image_scan` quét CVE đúng digest sắp lên production, chỉ cảnh báo;
  `e2e_critical` không còn chờ `backend_quality` nên chạy song song với nó.
- CI: job `sast` (Semgrep `p/default`) quét phần MR đổi, chặn ở mức ERROR. MR chỉ sửa tài liệu không
  chạy test/build/e2e (`.heavy_rules` liệt kê đường dẫn mà test/build đọc); push `stage` luôn chạy đủ.
- Vá CVE-2026-114605: `dnspython` 2.8→2.9 (BE, kéo theo `email-validator`; `pip-audit` CI đỏ).
- Vá 5 CVE HIGH của nginx 1.30.6 (CVE-2026-113425, -121810, -123007, -123633, -123634): image FE
  kéo nginx + 4 module nhánh `~1.30` mới nhất từ kho nginx.org lúc build, vì image
  `nginx-unprivileged` ghim cứng bản và chưa build lại (`container_scan` CI đỏ).
- CI: cổng `e2e_critical` 22 → 27 test, thêm E2E menu Quản trị: duyệt tài khoản chờ (từng người
  và hàng loạt), xếp/gỡ ghế ở «Sơ đồ tổ chức» có hiệu lực quyền (gỡ là bị đăng xuất), chặn kiêm
  nhiệm SoD, tạm khoá/mở khoá thành viên.
- CI: job `stage_migration_notice` nhắc migration UAT. Release lên UAT mà mang file migration mới thì
  job vàng (pipeline «passed with warnings», không chặn promote) và in đủ lệnh backup →
  `alembic upgrade head` → kiểm tra trên `vm-stage`. Trước đây UAT không có cổng nào: image chứa
  002/003 đã chạy trên DB `001` mà không job nào báo. `check-migration-gate.sh` nhận thêm tham số
  `uat`; production vẫn chặn trước deploy như cũ.
- Test FE: bỏ 3 test trùng — nút trao giải cấp TCT (`proposalActions.test.ts`) và nav theo persona
  (`role-view.test.ts`). Các ca đó đã có test khác trong cùng file kiểm, nên bộ test gọn hơn mà
  không mất ca nào.
- Tab Đánh giá cấp Cơ sở / TCT: bộ lọc phiếu «Dưới ngưỡng 70» đổi thành «Chưa đạt Sáng kiến» — lọc
  phiếu mà chính nó xếp Cải tiến hoặc Không công nhận (cùng luật cột «Loại», kể cả ngưỡng Tính mới).
  Mốc 70 bắt nhầm phiếu 51–70 điểm vốn vẫn là Sáng kiến Loại B (MA-64).
- Base image backend ghim theo digest `python:3.13-slim-bookworm@sha256:f0fa…24a3` ở cả bước build
  lẫn runtime (HT-28).
- Máy dev cần uv ≥ 0.12.21 (bản CI ghim): `backend/pyproject.toml` khai `[tool.uv] required-version`,
  uv cũ hơn thì `uv run`/`uv sync` dừng ngay kèm lời nhắc `uv self update` (PT-07).
- CI: job `sast` tự chạy lại tối đa 2 lần khi semgrep thoát 2 (không tải được bộ luật từ
  semgrep.dev); có phát hiện thật thì vẫn đỏ ngay, không chạy lại (HT-23).

### Removed

- Ba script chạy một lần đã chạy xong trên production: `backend/scripts/backfill_chair_scorers.py`,
  `recompute_round_quorum.py`, `recuse_author_side_scorecards.py` cùng test của chúng (MA-71).
- Stack `infra/docker/internet-test/` và hai runbook mở app ra internet qua Cloudflare Tunnel
  (`docs/operations/deploy-internet-{macos,windows}-cloudflare-tunnel.md`) — đã ngừng dùng (HT-28).
- Biến môi trường không ai đọc: `DEPLOY_TARGET`, `ALERT_FROM` trong env mẫu uat/production; mẫu
  LiteLLM (`infra/litellm/README.md`, `litellm.env.example` ở uat/production) (HT-26).
- Runbook `docs/operations/deploy-vps-production.md`: phần còn đúng (cỡ máy theo quy mô, cấu hình
  Nginx cho SSE) đã gộp vào `deployment-plan.md` §A.4 · §C.2 (TL-11).

### Fixed

- **Sổ nợ lượt 1 · Pha 0 (10 món, [tech-debt.md §0](./docs/tech-debt.md)).**
  - **MinIO treo không còn kéo sập đăng nhập (KT-46).** Client MinIO có timeout và thử lại ít,
    chạy trên executor riêng — bcrypt không xếp hàng sau nó. Gọi Entra (SSO) có timeout 15 s.
  - **Hồ sơ trượt cấp TCT nhập được khen thưởng cấp Cơ sở (MA-74).** Bảng tiền đọc theo kết luận
    vòng CS thay vì `recognition_type` (bị xoá khi trượt TCT); gợi ý tiền không còn trống.
  - **Email không mất khi SMTP ngừng ngắn (MA-75).** Thử lại giãn cách 2 → 60 phút, 12 lần (~7
    giờ); một lượt xả hết hàng đợi; thư đặt lại mật khẩu đi trước thư thông báo.
  - **Kỳ họp không gửi thư mời trùng (MA-76).** Mọi cửa ghi kỳ họp cầm khoá theo kỳ họp.
  - **Scheduler không bỏ lượt khi trễ vài giây (MA-86).** Cho trễ 10 phút, gộp lượt lỡ.
  - **Thao tác xong mới báo xong (MA-81).** Nút giữ trạng thái đang xử lý tới khi dữ liệu mới về;
    chuyển bước lỗi vì người khác đã làm trước cũng tải lại hồ sơ, nút cũ biến mất.
  - **«Việc cần tôi làm» và dashboard tự làm mới (MA-80)** sau thao tác và khi có thông báo mới.
  - **Bảng danh sách báo đang tải khi đổi trang/lọc/sort (MA-82):** hàng cũ mờ đi, `aria-busy`.
  - **SSE nối lại có giãn ngẫu nhiên (MA-85)** — sau restart các tab không dội cùng một giây.
  - **Test chốt `TaskRead` điền đủ trường (TE-24).**

- **Sổ nợ lượt 1 · Pha 1 (12 món, [tech-debt.md §0](./docs/tech-debt.md)).**
  - **Không mở được vòng chấm không ai chấm (MA-79).** Mọi Ủy viên đều thuộc phía tác giả thì
    mở vòng báo lỗi nói cách gỡ, thay vì để hồ sơ kẹt ở `CS_EVALUATING`.
  - **Danh sách Ý tưởng sort mặc định dùng index (KT-48).** Bỏ `NULLS LAST` cho cột NOT NULL;
    migration `015` thêm `ix_proposals_created_at` (`CONCURRENTLY`).
  - **Tìm ở Thư viện tri thức dùng lại index (KT-47).** So mã với tham số in hoa thay vì bọc
    `upper()` quanh cột: 200k hàng từ 370 ms xuống 0,25 ms.
  - **Xoá tệp lỗi giữa chừng không còn mất tệp (MA-77).** Object MinIO chỉ bị gỡ sau khi xoá đã
    commit; rollback thì tệp còn nguyên.
  - **Hai tài khoản cùng trình duyệt không lẫn phiên (MA-87).** Tab cũ thấy token của người khác
    thì tải lại trang thay vì lặng lẽ dùng nó.
  - **Mạng chập chờn không làm nút quay mãi (MA-88).** Request có trần 30 s; mất mạng lúc bấm thì
    báo lỗi ngay, không tự gửi lại khi có mạng.
  - **Tab «Chưa đọc» giữ chi tiết thông báo vừa bấm (MA-78).**
  - **Deploy mới không làm kẹt tab đang mở (MA-83).** Chunk cũ đã bị xoá thì tự tải lại trang một
    lần; lỗi một trang hiện trong khung app, còn sidebar để đi trang khác; khung cắt ảnh không
    nạp được thì bỏ qua ảnh kèm thông báo, không sập app.
  - **Font tự host (MA-84).** Hết chờ Google Fonts; preload ba tệp Exo 2 cho chữ Việt, font dự
    phòng khớp số đo nên lúc đổi font không xô bố cục. CSP còn `font-src 'self'`.
  - **E2E Ý tưởng đi luồng thường bằng tác giả thường và đồng tác giả (TE-22).** Không còn sàn
    admin che nút của chủ hồ sơ; «Nộp lại ý tưởng» được bấm thật.
  - **Test HTTP đi trọn luồng Ý tưởng bằng đúng người giữ ghế (TE-23).** Từ tạo hồ sơ tới
    `AWARDED_TCT` không bước nào dùng admin; bảy cửa workflow mỗi cửa một ca đúng vai/sai vai.
  - **Payload MSW ở test FE ép kiểu theo `api.gen.ts` (TE-26).** Helper `json<T>()` của
    `@/test/msw`; eslint chặn `HttpResponse.json` ở test mới, 114 file cũ miễn và chỉ được giảm.

- **Sổ nợ lượt 1 · Pha 2 (3 món, [tech-debt.md §0](./docs/tech-debt.md)).**
  - **«Nhiệm vụ chờ tôi xử lý» không còn cắt việc ở 300 hồ sơ (KT-49).** Lọc thô ở SQL nay có
    neo: Ban TGĐ chỉ nạp hồ sơ chờ chính mình, Hội đồng Nhiệm vụ chỉ nạp hồ sơ của ghế, Thư ký
    riêng chỉ nạp hồ sơ ở cửa của sếp; chỉ nạp ba cột, `Task` trọn chỉ cho trang trả về. Bỏ trần
    300 ứng viên — trước đây việc thứ 301 biến mất và tổng đếm thiếu mà không báo lỗi.
  - **Một Đơn vị sau NAT đăng nhập SSO không bị 429 (KT-50).** Bước khởi động
    `/auth/microsoft/login` có trần riêng 60/phút/IP; đăng nhập bằng mật khẩu và callback giữ
    5/phút.
  - **Luồng Nhiệm vụ KHCN chạy bằng nhiều người khác nhau (TE-25).** Test HTTP đi nhóm A, B, C tới
    `CLOSED` bằng đúng người giữ ghế, bảy cửa đúng vai/sai vai; spec E2E `@critical`
    `task-multirole` đi nhóm B tới `CLOSED` với 8 người đăng nhập, kiểm cả người sai ghế không
    thấy nút. Cổng `e2e_critical` đòi 31 test.

- **Thẻ KPI «Ý tưởng của tôi» đếm đúng.** Thẻ dùng cho persona Tác giả, Đầu mối và HĐ Nhiệm vụ.
  Trước đây FE đếm trên một trang `per_page=100` của danh sách, nên quá 100 hồ sơ là thiếu.
  «Đang xử lý» lại tự loại vài mã, nên hồ sơ `AWARDED_TCT`, `REJECTED_AT_IMPLEMENTATION` hay nháp
  vẫn bị tính. Nay server đếm qua `GET /dashboard/stats?mine=true`: chủ ∪ đồng tác giả, không
  nháp. «Đang xử lý» dùng cùng `_ACTIVE_STATUSES` với ô của mọi persona khác.

- **Mượn danh hỏi «rời trang» TRƯỚC khi đổi phiên.** «Thoát» giữa form chưa lưu từng trả phiên
  về admin rồi mới hỏi, «Ở lại» là admin giữ nguyên nội dung người kia đang gõ (lưu nháp thì mang
  tên admin). Nay «Thoát», «Đổi người» và «Đăng nhập hộ» hỏi trước qua `confirmLeaveIfDirty`; «Ở
  lại» thì không đổi phiên. «Đổi người» về trang chủ rồi mới mở picker.

- **Sơ đồ tổ chức: cột «Thuộc» không còn bị ép hẹp.** Dòng phụ tên Đơn vị ở cột «Nhân sự» kéo cột
  này rộng ~430px, «Thuộc» còn ~95px và mỗi tên gãy 8 dòng; nay dòng phụ cắt «…» theo cột (tên
  đầy đủ ở tooltip), «Thuộc» giữ 220px. Gợi ý «Bộ phận nêu ý tưởng» nêu đủ năm loại chọn được, nhóm
  ở picker «Đăng nhập hộ» đổi tên «Ban chức năng» → «Bộ phận».

- **Chi tiết Ý tưởng: dãy avatar đồng tác giả không còn che chữ viết tắt.** Avatar sau từng kéo
  lùi 8px đè lên avatar trước, nên «MM», «HN» chỉ còn «M|», «H|» (chữ 2 ký tự chiếm ~20px của vòng
  24px — chồng bao nhiêu là che bấy nhiêu). Nay các avatar đứng sát nhau, vòng giấy 2px vẫn tách.

- **Đổi tab chi tiết hay bộ lọc không còn gọi lại `GET /auth/me`.** React Router mặc định chạy
  lại loader cha mỗi khi query string đổi, nên bấm 8 tab chi tiết Ý tưởng/Nhiệm vụ là 8 lượt hỏi
  quyền. `authLoader` không đọc URL nên route bảo vệ bỏ qua lượt chạy lại do đổi query
  (`shouldRevalidate`); `revalidate()` và submit vẫn chạy như cũ.

- **«Nộp ngày» không còn «—» với hồ sơ nộp thẳng qua API.** Trường `proposed_date` do client gửi
  (wizard luôn gửi hôm nay), gọi API không kèm ngày thì mọi màn hiện «—» và sắp xếp theo ngày nộp
  lệch. Lúc nộp (tạo-là-nộp hoặc nộp nháp) server điền ngày nộp theo giờ VN nếu còn trống; ngày
  client đã gửi giữ nguyên.

- **Dashboard Nhiệm vụ: ô «Đang triển khai» đổi tên «Đang xử lý».** Ô đếm mọi Nhiệm vụ chưa đóng
  (stage: 22) mà nằm ngay trên dòng giai đoạn «Triển khai 0», đọc như hai số mâu thuẫn. Tên mới
  đồng bộ ô cùng nghĩa ở view Ý tưởng; con số không đổi.

- **Kỳ họp: thẻ trong danh sách là link thật; nháp chưa mời ai ghi «Chưa mời ai».** Thẻ từng là
  `div role=button` nên không chuột giữa / Ctrl+click mở tab mới hay chép link được như danh sách
  Ý tưởng/Nhiệm vụ; nay cả thẻ là `<a href="/meetings/:id">`. Bước «Túc số» của kỳ họp chưa mời
  ai từng ghi «0/0 · cần thêm 0 nhân sự», đọc như đã đủ túc số.

- **Tổng quan → Phễu: thời gian ngâm in dấu phẩy thập phân** («288,2 ng» thay cho «288.2 ng»),
  cùng kiểu số với ô KPI «465,8 tỷ» trên cùng màn.

- **Sơ đồ tổ chức: «N nhân sự (gồm cấp dưới)» không còn đếm trùng người.** Số gộp từng cộng
  số của mỗi node con, nên người giữ chức danh ở Ban mà thuộc Phòng con (hay giữ ghế ở 2 Phòng)
  bị đếm 2 lần — stage hiện «Tổng công ty PTSC 431 nhân sự» khi cả hệ thống có 430 tài khoản.
  Nay `subtree_member_count` là HỢP người của cả nhánh; `member_count` và badge ⚠ không đổi.

- **Bàn xử lý phản ánh: «Cũ nhất trước» và ô tìm kiếm áp lên cả hàng đợi, không chỉ trang
  đang xem.** Trước đây server trả 20 phản ánh MỚI nhất rồi màn hình mới đảo thứ tự trong trang,
  nên phản ánh chờ lâu nhất rơi về trang cuối (stage: 3 cái cũ nhất nằm ở trang 2), và tìm kiếm
  không thấy phản ánh ở trang khác. `GET /system-issues` nhận thêm `order` (`desc` mặc định,
  `asc` cũ nhất trước) và `q` (mỗi từ khớp mô tả / đường dẫn trang / tên người gửi, bỏ dấu qua
  `unaccent`); chip đếm vẫn bỏ qua `q`. Tiêu đề «N phản ánh» nay là tổng của cả hàng đợi.

- **Tổng quan: chip «quá hạn» không còn vượt ô «Đang xử lý».** Ô đếm 5 trạng thái, chip đếm theo
  bảng định mức SLA có thêm 2 bước duyệt báo cáo (Lãnh đạo BPCT, Thư ký HĐ SKCT) → stage hiện «18
  đang xử lý · 113 quá hạn». Nay «Đang xử lý» lấy từ chính danh sách bước có định mức SLA (cộng
  `FEASIBILITY_APPROVED`), nên số ô tăng lên gồm cả hồ sơ đang chờ duyệt báo cáo.

- **Cắt ảnh minh hoạ — ảnh dài (chụp màn hình) chọn được vùng cắt.** Khung 16:9 trước đặt ảnh theo
  kiểu «vừa khung», ảnh 1920×6285 chỉ còn khung cắt ~98×55px. Nay khi khoá tỉ lệ (hoặc chọn preset)
  ảnh phủ kín vùng xem, khung cắt to gần bằng vùng xem, mở ra ở đầu ảnh và kéo lên xuống để chọn
  đoạn. Khung «Gốc» của ảnh đính kèm giữ nguyên, vẫn tải lên đúng tệp gốc; dòng gợi ý không còn
  nhắc khung «Gốc» khi khoá tỉ lệ.

- **Nộp nháp đi tắt tự mở bước triển khai như tạo-là-nộp.** Tệp minh chứng tải lên đúng lúc
  bấm Nộp rời hàng chờ trước khi danh sách tệp kịp tải lại, số minh chứng tạm về 0 và wizard tự
  bỏ tick «Sáng kiến đã triển khai» trong lúc chờ `/submit` → hồ sơ mang cờ đi tắt mà kẹt ở «Đã
  nộp». Nay cờ được chốt lúc bấm Nộp, trước khi tải tệp.

- **Chi tiết Ý tưởng trả đúng `intake_mode` — hồ sơ đi tắt hết kẹt ở «Đã nộp».** Presenter quên
  map trường này nên `GET /proposals/{id}` luôn trả `NORMAL`: FE hiện nút «Đánh giá khả thi» cho
  Thư ký (BE chặn «đi lối tắt không qua đánh giá khả thi») và giấu nút «Nhập kế hoạch triển khai»
  của tác giả, nên hồ sơ đi tắt mà wizard chưa tự mở bước triển khai thì không còn lối đi tiếp.

- **Nhiệm vụ — nút «Đính kèm hợp đồng đã ký» hiện đúng người.** Nút tải từng mở theo ô
  `tasks:sign_contract` (BPĐM), trong khi cổng BE chỉ nhận Trưởng/Thư ký Bộ phận chủ trì hoặc người
  Thực hiện: BPĐM bấm là 403 `TASK_ATTACHMENT_NOT_LEAD_DEPT`, còn BPCT không có lối vào. Nay nút
  tải theo cờ `is_lead_dept_actor`, kèm CTA «Đính kèm hợp đồng đã ký» cho BPCT; BPĐM vẫn xác nhận.

- **Bước Lãnh đạo BPCT duyệt báo cáo: sửa 7 chỗ hiển thị và ghi chú lệch.** Lãnh đạo trả lại bản
  bổ sung thì banner ghi «Lãnh đạo BPCT yêu cầu bổ sung báo cáo» (trước ghi Thư ký HĐ SKCT). Lãnh
  đạo từ chối hoặc trả lại bản bổ sung thì trục tiến trình dừng ở bước Lãnh đạo, không nhảy sang
  bước Thư ký. Thông báo «chờ Lãnh đạo BPCT duyệt» đổi nút thành «Xem báo cáo» vì chủ hồ sơ cũng
  nhận. Tab Cấu hình không còn ghi «gồm cả cấp trên» cho người nhận nhắc SLA của bước này.
  `reported_count` ở `/dashboard/implementation-summary` đếm cả hồ sơ chờ Lãnh đạo. Hạ cấp `009`
  quy hai loại thông báo mới về loại mà bản `008` biết. `rbac.md` và comment cũ («Phó 0 ô», «80 ô»)
  đã cập nhật.

- **Escape trên dropdown không còn đóng luôn cả hộp thoại.** Mở ô chọn (dropdown, chọn người, cây
  bộ phận…) bên trong một hộp thoại rồi bấm Escape trước đây đóng cả hộp thoại, mất dữ liệu đang
  điền. Giờ Escape chỉ đóng lớp trên cùng: lần đầu đóng dropdown, lần sau mới đóng hộp thoại. Hộp
  thoại bật từ một menu cũng chỉ đóng chính nó. Popover và dialog dùng chung sổ lớp
  `components/ui/escapeLayers.ts`.

- **Bộ test backend trên máy Windows chạy ~7 phút thay vì ~5 giờ.** Host Postgres mặc định đổi từ
  `localhost` sang `127.0.0.1` (`tests/conftest.py`, `scripts/rebuild_test_db.py`, `config.py`, env
  mẫu local): trên Windows + Docker Desktop, `localhost` thử IPv6 `::1` trước và treo ~21 giây mỗi
  lần connect, mà fixture mở engine mới cho từng test.
- **Phía tác giả không chấm hồ sơ mình tham gia.** Chủ hồ sơ, đội triển khai và đồng tác giả đang
  giữ ghế Hội đồng (cả cấp Cơ sở lẫn TCT) vẫn có tên trong danh sách chấm, kèm ghi chú «Không được
  chấm vì có tham gia hồ sơ», nhưng không có phiếu và không vào mẫu số định mức ⌈2/3⌉ của hồ sơ đó;
  cửa nộp phiếu từ chối 422. Vòng đang mở dọn bằng script chạy một lần
  `scripts/recuse_author_side_scorecards.py` (dry-run mặc định, `--apply` để ghi): xoá mềm phiếu của
  phía tác giả (kể cả phiếu đã nộp), trừ mẫu số, tính lại điểm chốt, ghi audit
  `proposal.scorecard_recused`.

- **Thư viện tri thức gắn «Liên quan» vô cớ khi gõ từ khoá ngắn.** Gõ `STI` thì «…Bunkering
  **St**ation…», «Golden **St**ar», «**ST**G3» cũng thành «Liên quan», vì cách chấm cũ cắt đoạn so khớp
  ngay giữa từ nên chỉ cần chung 2 chữ đầu là đủ ngưỡng. Nay chỉ so trên nguyên từ
  (`strict_word_similarity`) và nâng ngưỡng «Liên quan» 0.4 → 0.45. Đo trên 141 tiêu đề thật × 50 truy
  vấn: hàng nhiễu 533 → 91, độ phủ 100% → 99%, vẫn chịu lỗi gõ. Ô cảnh báo trùng ở wizard dùng chung
  engine nên cũng bớt nhiễu. Chi tiết: [`docs/features/knowledge-library.md §8`](./docs/features/knowledge-library.md).

- **Ngoài mạng nội bộ không xem ảnh, tải hay upload tệp được.** Presigned URL mang host máy
  data (`sti-data-01.ptsc.com.vn`), tên không có trên DNS công khai. Nay tệp đi chung domain
  app: `S3_PUBLIC_ENDPOINT` = domain app, Kong route `sti-storage` chuyển `/<bucket>/` sang
  MinIO giữ nguyên Host; CSP bỏ host storage riêng. **Việc trên máy chủ:** đổi
  `S3_PUBLIC_ENDPOINT` trong `backend.env` của uat/production rồi deploy — xem
  [ADR-0013](./docs/adr/0013-minio-self-host-storage.md).

- Hàng đợi `assigned_to_me` (và khối «Việc cần làm» ở Tổng quan) chỉ gồm hồ sơ **đúng lượt**:
  Trưởng/Phó Bộ phận không còn thấy cả cây ở mọi lớp, Thư ký Bộ phận và Thư ký HĐ SKCT (Lớp 1) có
  việc, Chủ tịch/PCT chỉ thấy hồ sơ mình được phân công và chưa chấm, admin không bị dội cả hệ
  thống vào hàng đợi. Luật khả thi dùng chung với cửa ghi phiếu (`my_turn_clause`).
- Thư ký/Trưởng Ban phối hợp mở được **đầy đủ** hồ sơ khi đến lượt đánh giá khả thi (trước đây chỉ
  mức Tổng quan nên không thấy tab chấm, `GET …/feasibility-layers` trả 403). Vế «đến lượt» nằm ở
  luật đọc `can_view_proposal`, nên tab Tệp, Lịch sử, Bình luận cũng mở theo (không còn toast 403).
- Nút «Đánh giá khả thi» ở lớp ≥2 đọc cờ mới `viewer_feasibility_turn` của `GET /proposals/{id}`
  (cùng luật với cửa ghi), không so `expected_evaluator_id` nữa: Thư ký phụ của Bộ phận và người
  vừa nhận ghế giữa vòng thấy nút; người đã rời ghế không còn thấy nút rồi bấm vào ăn 403.
- Tiêu đề trang `/proposals/cho-toi` là «Ý tưởng chờ tôi xử lý» (trước rơi về «Tổng quan»).
- Override `follow-redirects` ≥1.16.2 (qua axios) vá GHSA-mrwp-f3q8-3g9p (high) — cổng `pnpm audit
  --audit-level high` của `frontend_quality` đỏ ở mọi MR từ 2026-11-02.
- Nút «Khôi phục mặc định» (người nhận nhắc SLA đã tuỳ chỉnh, `/admin/settings`) cao đủ 44px trên
  màn cảm ứng — trước chỉ 17px; lộ ra khi seed có bước đã tuỳ chỉnh như production.
- Ủy viên, Chủ tịch, Phó Chủ tịch HĐ SKCT/HĐ KHCN được mời họp bấm «Mở kỳ họp» (thông báo) hoặc ô
  «Kỳ họp sắp tới» (Tổng quan) không còn gặp 403: sáu vai trò này nay có `meetings:read` (chỉ đọc,
  `manage` vẫn chỉ của Thư ký), và HĐ SKCT có thêm nav «Kỳ họp». Kỳ họp còn nháp chỉ Thư ký
  Hội đồng đó (và admin) thấy — người khác nhận 404, danh sách lọc cùng luật, ô lọc «Nháp» chỉ
  hiện cho Thư ký. Ma trận mặc định: 26 cặp / 139 ô.
  ⚠️ **Deploy:** seeder không đắp ô mới cho vai trò đã có (KT-12), nên migration dữ liệu `003`
  đắp 6 ô `meetings:read` trên UAT/prod (`ON CONFLICT DO NOTHING`, chạy lặp được; nối sau `002`).
  Hạ cấp `003` gỡ đúng 6 ô đó.
- Trang Kế hoạch triển khai của Ý tưởng đang **bổ sung báo cáo** (`IMPLEMENTATION_SUPPLEMENTING`) mở
  ở chế độ sửa như lúc đang triển khai: nhãn «Cập nhật kế hoạch triển khai», chỉ một nút «Lưu thay
  đổi» (`PATCH /plan`). Trước đây trang coi đó là lập mới — «Lưu nháp» + «Gửi kế hoạch · Bắt đầu
  triển khai» — và nút gửi gọi `plan/submit`, BE trả 400 `PROPOSAL_STATE_ERROR` vì chỉ nhận nộp từ
  `FEASIBILITY_APPROVED`. Luồng Nhiệm vụ dùng chung `plan-core` không có trạng thái này, không đổi.
- Khoá leader của scheduler (KT-18): process bị tắt đúng lúc đang ping kết nối giữ khoá thì
  SQLAlchemy đóng kết nối, tức nhả khoá, TRƯỚC khi scheduler kịp dừng. Process khác lên leader ngay
  trong khe đó, nên lúc deploy cuốn chiếu có vài ms hai scheduler cùng chạy (pipeline #2147 đỏ vì
  `start:b` đứng trước `stop:a`). Ping nay chạy trong task riêng sau `asyncio.shield`: scheduler
  dừng trước, rồi mới để kết nối đóng. Test mới ép cancel vào đúng lúc ping; test cũ chỉ trúng khe
  này khoảng 5 lượt trên nghìn.
- Phiên giữ khoá leader của scheduler không còn mở một transaction suốt nhiệm kỳ leader. Câu giành
  khoá từng mở transaction mà không bao giờ commit, nên `pg_stat_activity` thấy phiên «idle in
  transaction» với `xact_start` cũ hàng tuần, trông y như transaction treo: dễ bị cảnh báo, hoặc bị
  DBA kill (leader mất khoá, phải giành lại). Kết nối giữ khoá nay chạy AUTOCOMMIT, vì khoá advisory
  là khoá phiên, không cần transaction.
- Màn Chi tiết Nhiệm vụ không còn hiện «Phê duyệt»/«Từ chối», «Xem xét duyệt giao NV» và «Chuyển
  Hậu kiểm» cho người giữ ô quyền mà không tới lượt (PTGĐ không được chọn, BPĐM ở hồ sơ A/B) —
  trước đây bấm vào là 403. Ba cờ mới trên `TaskRead` (`can_approve`, `can_review_assignment`,
  `can_close_acceptance`) đọc chung vị từ danh tính với cửa ghi: `is_chosen_approver`,
  `is_assignment_authority`, `may_close_acceptance`.
- Khai Bộ phận nêu ý tưởng không hợp lệ (HĐQT, Phòng, node chứa…) nay báo đủ năm loại được chọn
  «Ban chức năng, Ban Tổng giám đốc, Ban Kiểm soát, Đơn vị hoặc Ban dự án», thay vì chỉ «Ban chức
  năng hoặc Đơn vị» như trước khi Ban TGĐ, BKS, Ban dự án được nhận. Test khoá câu với
  `PROPOSING_DEPT_TYPES`.

### Security

- **Vá 2 lỗ hổng thư viện FE do `pnpm audit` báo (job `deps_audit_frontend`).** `react-router`
  8.3.0 → 8.5.3 (GHSA-2rq8-3rm6-2w8f, GHSA-qhgm-jj2j-75wj — high); `cross-spawn` 7.0.6 → 7.1.2 qua
  override ở `pnpm-workspace.yaml` (GHSA-ghv9-86vm-4v8m — critical, chỉ dev, đi theo eslint).
- **Pentest stage 26–30/10/2026 (2 lỗi mức Khuyến nghị).** BUG-63670: không còn lộ phần mềm và
  phiên bản qua header — uvicorn chạy `--no-server-header`, nginx frontend `server_tokens off`,
  Kong `KONG_HEADERS=off` (bỏ `Via`, `Server` ở phản hồi Kong tự sinh) cùng plugin toàn cục
  `response-transformer` xoá `Server` của mọi upstream. BUG-63671: CSP chuyển từ
  `Content-Security-Policy-Report-Only` sang `Content-Security-Policy` (vẫn gửi báo cáo về
  `/api/v1/csp-report`), thêm `blob:` vào `img-src` cho khung cắt ảnh và ảnh bìa xem trước. zod
  chạy `jitless` để lần dò `new Function` không sinh báo cáo vi phạm mỗi lượt tải trang (file
  cấu hình phải nằm trong `sideEffects` của `package.json`, nếu không Rollup xoá khỏi bản build).
  `'unsafe-inline'` ở `style-src` còn giữ có chủ ý: prop `style={}` và react-easy-crop cần nó;
  `script-src` vẫn chặt. Khoá ở `test_deploy_config.py`.

## [1.0.0] - 2026-10-22

Bản phát hành đầu tiên: hệ thống vào vận hành thật (UAT + production dựng lại 2026-10-08). Mục
dưới đây gom mọi thay đổi từ khi lập dự án.

### Added

- [`docs/error-codes.md`](./docs/error-codes.md): danh mục mọi mã lỗi API (HTTP + nghĩa) kèm cách
  xử lý theo họ lỗi. `tests/test_error_codes_catalog.py` quét AST `app/` và khoá hai chiều: mã mới
  thiếu dòng hoặc dòng trỏ tới mã đã bỏ đều đỏ. Swagger, `docs/README.md`, `CONTRIBUTING.md` trỏ tới.
- `make env FORCE=1` ghi đè env đã có. Trước đây script gợi ý `--force`, mà qua `make` thì không
  truyền được cờ đó. Chỉ đúng giá trị `1` mới ghi đè (`FORCE=0`/`false` hay biến `FORCE` sót trong
  shell thì không).
- `tests/test_version_sync.py`: số phiên bản ở `pyproject.toml`, `uv.lock`, Swagger,
  `frontend/package.json` và badge README phải bằng `VERSION`.
- `make test-db` dựng lại sạch DB template `ptsc_test` của pytest (DROP … WITH (FORCE) → CREATE →
  `alembic upgrade head`). `make test`/`test-be` tự dựng khi máy chưa có, `make reset-db` và
  `make db-init` dựng kèm; chạy thẳng `pytest` mà thiếu DB thì dừng với một dòng hướng dẫn thay
  vì traceback. Trước đây chỉ CI tạo DB này nên máy mới chạy `make test` là đỏ.
- Hỏi trước khi rời trang còn dữ liệu chưa lưu ở form Ý tưởng (tạo/sửa), phiếu khả thi, màn chấm
  điểm, kế hoạch triển khai (cả hai luồng), tạo kỳ họp và cấu hình — trước đây chỉ luồng Nhiệm vụ.
- Lưới test nửa sau luồng Nhiệm vụ (TE-13): test hợp đồng khớp mọi URL `apiClient.*` với
  `api.gen.ts`; test MSW cho nghiệm thu, điều chỉnh kế hoạch, giải thưởng, hậu kiểm; luật eslint
  cấm mock hook dữ liệu (22 file miễn, chỉ được giảm); spec e2e `@critical` tới bước nghiệm thu.
- Cảnh báo lưới an toàn dữ liệu (HT-14): cron backup và diễn tập restore trên VM data ghi kết quả
  vào `job_runs`; `/health/deep` trả khối `jobs` (tuổi backup, tuổi diễn tập, job nền lỗi); job
  healthcheck 20 phút đỏ khi backup > 26 giờ, diễn tập > 8 ngày hoặc có job nền lỗi/kẹt.
- Tab «Cấu hình» (`/admin/settings`, ô `settings:manage`): định mức SLA hai luồng sửa được
  (`sla_thresholds`), người nhận nhắc SLA tuỳ chỉnh (`sla_recipients`), job nhắc SLA Nhiệm vụ và
  bảng theo dõi job nền (`job_runs`).
- Phiếu đánh giá khả thi 4 hình (2026-09-04): Lớp 1 chỉ đánh giá Tính mới, Lớp 2 giữ phiếu Kết
  luận, lớp Thư ký/Trưởng cùng hình; verdict thứ tư `reject_to_task` (kiến nghị bằng chữ, không
  sinh Nhiệm vụ).
- Log JSON theo ECS cho ELK: mã sự kiện `LogEvent`, khuôn phẳng, `client.ip` và lý do lỗi; mọi log
  WARNING+ mang `event.code`, không log PII.
- Seed theo danh bạ CBNV 15/09/2026; cờ BE ẩn «Đổi mật khẩu» và «Đăng nhập hộ»
  (`IMPERSONATION_ENABLED`, mặc định tắt).
- Scheduler chạy dưới khoá leader `pg_try_advisory_lock` — nhiều worker/replica chỉ một nơi chạy job.
- Job nền xử lý từng mục đi hết lượt rồi mới báo lỗi (`job_runs` ghi «n/N mục lỗi»).
- Nơi nhận báo cáo CSP `/api/v1/csp-report` (log `http.csp_violation`), nginx gửi qua
  `report-uri` + `report-to` — nguồn cho quyết định Report-Only → enforce.
- Lỗi JavaScript của FE về `POST /api/v1/client-errors` (ẩn danh, trần 16 KB, 60/phút/IP), log
  `http.frontend_error` lên ELK — thay Sentry. Bốn nguồn: `error`/`unhandledrejection` của `window`,
  ErrorBoundary gốc và `errorElement` của router (trước đây lỗi route không báo về đâu). URL trong
  thân bị gỡ query + fragment, email bị che.
- Hợp đồng bundle stage trong repo (`scripts/ci/stage-release-contract.sh`) + test đối chiếu.
- Cổng CI: `container_scan` (Trivy HIGH/CRITICAL), `deps_update` theo lịch tuần, ratchet độ dài
  hàm cho cả `scripts/`, ratchet khoá advisory chỉ qua `_advisory_lock.py`, lint `react-hooks`.
- Cổng CI `coverage_ratchet`: ngưỡng coverage FE/BE chỉ được đi lên, so với nhánh đích mỗi MR.
- Cổng CI `release_guard`: tag `vX.Y.Z` phải khớp `VERSION` và có mục CHANGELOG tương ứng.
- Hợp đồng tầng backend (`import-linter`) chạy trong `backend_quality`: `api → services → core`.
- Seed `--profile showcase`: 36 Ý tưởng + 8 Nhiệm vụ nội dung thật cho buổi trình bày lãnh đạo trên UAT.
- DX (devex-review 2026-10-03): `make` không tham số in `make help`; `make hooks` cài hook pre-push
  (`make lint` + `make typecheck`, tuỳ chọn); `make e2e-db` dựng DB riêng `ptsc_e2e` cho Playwright —
  suite không còn tiêu thụ seed của `ptsc_dev`; `make env` nêu tên key vừa thêm vào env đã có; cổng
  và tên container compose local đổi được qua `infra/docker/local/.env` (mặc định giữ nguyên).
- Swagger: mô tả cho mọi endpoint, `ErrorResponse` ở mọi mã 4XX/5XX, nút Authorize dán Bearer token
  và hướng dẫn đăng nhập; `test_openapi_contract.py` đỏ khi endpoint thiếu mô tả.
- `CONTRIBUTING.md`, template MR mặc định (checklist §10 + lệnh trước MR), template issue Bug/Feature.
- Job theo lịch `perf_k6` (`.gitlab/ci/nightly.yml`): ngân sách p95 đường đọc bằng k6, port từ
  workflow GitHub chưa từng chạy trên GitLab — bật bằng schedule có biến `PERF_SCHEDULE=1`.
- Màn «Sửa thành phần Hội đồng NV» cho quản trị (ô `councils:manage`) ở cột action Chi tiết Nhiệm
  vụ — FE của van `PATCH /tasks/{id}/council/members`, lối ra khi Chủ tịch bị khoá làm vòng đồng
  thuận FM07 không mở lại được. Ghế của người không còn đăng nhập được để trống sẵn, Điều 18 chỉ
  cảnh báo, hộp xác nhận liệt kê từng thay đổi; lưu xong panel đồng thuận tải lại và hiện «Mở lại
  vòng đồng thuận». Ẩn khi HĐ chưa duyệt và ở hồ sơ kết thúc.

### Changed

- Lỗi sai trạng thái nêu trạng thái CẦN có: guard chung `enforce_proposal_status` /
  `enforce_task_status` thêm «— cần: '…'» vào `message` và trả `details.current_state` +
  `details.allowed_states` (mã thô, theo thứ tự luồng). `TASK_STATE_ERROR` hiện nhãn tiếng Việt
  thay mã thô — ba guard riêng (thẩm định, lập hồ sơ, xem kế hoạch Nhiệm vụ) nay cũng đi qua
  `enforce_task_status`. HTTP giữ nguyên (Ý tưởng 400, Nhiệm vụ và kỳ họp 409); ADR-0009/0005 nay ghi đúng
  sự lệch này.
- Baseline `001` FREEZE từ 2026-10-15 (`frozen_at`, sha256 trùng bản UAT/prod dựng lại 08/10):
  thay đổi schema từ đây là migration `002+`. `test_baseline_freeze` hết đỏ (đỏ từ 16/10 vì quá
  hạn quyết định).
- `make dev`: container frontend tự khởi động lại khi corepack/`pnpm install` lỗi mạng
  (`restart: on-failure:5`), cache pnpm của corepack vào volume, có healthcheck. README
  «Troubleshooting» có mục cho trường hợp `ptsc_frontend` báo `Exited`.
- Seed chỉ in dòng chi tiết từng tài khoản (có email) khi `SEED_VERBOSE=1`, và ở local kết thúc
  bằng một dòng «Bước tiếp».
- FE ở dev: lỗi không có response báo «backend :8000 đã chạy chưa?» kèm lệnh, thay vì «Kiểm tra
  mạng của bạn». Build production giữ câu cũ.
- `make restore-drill` thiếu `DUMP` dừng với một dòng hướng dẫn thay vì usage của script bash;
  `make env ENV=stage` gợi ý env `uat`.
- Cây tổ chức có gốc **Tổng công ty** (loại nhóm mới `CORPORATION`,
  [ADR-0018](./docs/adr/0018-goc-cay-tong-cong-ty.md)): Cơ quan TCT và 17 Đơn vị đứng ngang cấp dưới
  gốc, Ban xuống cấp 3. Sơ đồ tổ chức xếp node theo thứ tự cơ cấu, số người của Cơ quan TCT thôi
  gộp người của Đơn vị; picker Bộ phận và picker chọn người chia hai khối «Cơ quan Tổng công ty» +
  «Đơn vị trực thuộc». Gốc không chọn được làm Bộ phận nêu, Bộ phận chủ trì hay đơn vị import. Dev
  chạy lại seed, UAT/prod reset; FE và BE phải lên cùng lượt.
- Rà soát giao diện (35 phát hiện, đã sửa hết): bảng hết sập cột ở 375px và hết cuộn ngang ở
  laptop 1280–1366px; chữ không dưới 11px, ngày một kiểu dd/MM/yyyy, mono chỉ cho mã/tiền/điểm;
  Thư viện tri thức mở ra là có hồ sơ mới nhất; bảng xếp hạng Vinh danh nối tiếp bục từ hạng 4
  (BE trả top 8); ma trận khả thi đếm đúng từng lớp, lớp không tới lượt ghi «Không xét».
- Seed cây tổ chức trở lại đủ 17 Đơn vị trực thuộc (thay 5 Chi nhánh; dưới gốc TCT, ngang CQTCT)
  theo danh sách đơn vị chính thức, PMA + G&S gộp thành PTSC Marine GS; chạy lại seed trên DB cũ
  thì đơn vị bản trước đã xoá mềm được hồi sinh, `retire_legacy_org` dọn 3 mã rời danh sách (PMA,
  G&S, PSB), phạm vi `SUBSIDIARY` và hội đồng pilot.
- Nhãn loại Bộ phận `SUBSIDIARY` đổi «Chi nhánh» → «Đơn vị» (vai trò «Trưởng Đơn vị», «Thư ký
  Đơn vị», câu báo lỗi, gợi ý nhập liệu, docs); mã enum giữ `SUBSIDIARY`, tên riêng của từng đơn vị
  giữ nguyên.
- Trang tổng quan tải ít hơn khoảng 377 KB JavaScript lần đầu (không còn kéo theo mã màn Nhiệm vụ).
- Bảng «Bên liên quan» của Ý tưởng và Nhiệm vụ dùng chung một bảng, cùng độ rộng cột.
- FE thôi chép luật nghiệp vụ của BE (KT-15): hình phiếu khả thi, tổng lớp, ngưỡng 70% chốt vòng
  CS/TCT, ngưỡng xếp loại FM12 51/71/86 và tập trạng thái mở tab KH triển khai / ghi nhận kết thúc
  Nhiệm vụ nay đi theo cờ trong payload; thêm `GET /proposals/feasibility-rules`.
- AGENTS.md chỉ giữ luật đang hiệu lực (TL-09): 5.650 → 4.199 từ, bỏ hết dòng mang ngày; cổng
  `docs_check` chặn vượt 4.200 từ hoặc có ngày. `workflow-spec.md` gộp 25 footer lịch sử về một dòng.
- `ENVIRONMENT` bắt buộc (thiếu thì backend không khởi động); cờ SSE đọc lúc chạy qua
  `GET /config` thay vì nướng vào bundle FE.
- Báo cáo theo năm/quý/tháng cắt theo lịch Việt Nam, không theo UTC.
- Seed RBAC hợp nhất theo khoá — chạy lại không còn gỡ admin/vai trò tuỳ chỉnh.
- Postgres của CI và local ghim `postgres:15.18-bookworm` cho khớp máy chủ (trước là 17).
- uv ghim `0.12.21` ở mọi job CI và image builder (builder về `python:3.13-slim-bookworm`
  cùng runtime, uv chép từ image ghim digest).
- Enum schema BE khai bằng `Literal` thay `pattern=` — `api.gen.ts` sinh union, FE bỏ bản chép tay
  (`OrgType`, trạng thái Ý tưởng, verdict, loại giải…); `pattern` không neo `^$` từng nhận cả
  «XXSUBMITTEDXX».
- «Thuộc Bộ phận chủ trì» tính theo GHẾ ở cả hàng chờ và FE (cờ `is_lead_dept_actor`), khớp cửa ghi.
- Tiền VND hiển thị một kiểu: đủ số «14.500.000 ₫» ở chi tiết, rút gọn «14,5 tr» / «1,5 tỷ» ở ô KPI.
- Coverage BE đo bằng lõi `sysmon` (thấy dòng sau `await`): 93% → 96%, sàn CI nâng lên 93.
- Quyền ở FE gate bằng ô (`can(perms, "resource:action")`); sàn admin thu về một hàm
  `hasAdminFloor()` chỉ bỏ qua ĐỊA HẠT, kèm luật eslint chặn suy quyền từ mã vai trò.
- Focus trap của dialog gom về một hook `useFocusTrap`; 7 hộp `aria-modal` trước đây không có
  trap/Escape/khôi-phục-focus nay bọc `ModalShell`.
- BE web stack: uvicorn 0.44→0.52, starlette 1.3→1.6, fastapi 0.139→0.141, websockets 15→17,
  asgi-correlation-id 4→5.
- Vá CVE công bố 2026-10-01: `axios` 1.18→1.20 (FE, 7 high + 6 moderate), `urllib3` 2.7→2.8 (BE, 3).
- `HEALTH_DEEP_TOKEN` còn giá trị mẫu `change-me…` thì backend uat/production từ chối khởi động;
  gitleaks quét cả `docs/` (allowlist chỉ còn regex placeholder).
- `JWT_SECRET_KEY` trùng secret mẫu của job CI (`ci-`/`e2e-`/`nightly-secret-key-…`) thì backend
  từ chối khởi động ở mọi env trừ `test` — ba chuỗi đủ 32 ký tự, không chứa `change-me` nên trước
  đây lọt validator.
- Image build FE ghim digest `node:24.14.0-alpine@sha256:…` như stage nginx; mẫu Nginx host ở docs
  deploy thêm `server_tokens off`.
- Một vòng lặp SSE dùng chung (`app/api/sse.py`) cho thông báo và bình luận.
- Trang sửa đề nghị điều chỉnh kế hoạch Nhiệm vụ dùng khung `PlanEditorBody` chung với 2 trang kế
  hoạch kia.
- Tiêu đề `/proposals` cố định «Danh sách ý tưởng» — danh sách mở cho mọi người, không còn nhãn
  «của tôi» theo persona.
- `starlette` khai trực tiếp; override `@humanfs/node` ≥0.16.8 (vá GHSA-p498-v437-472g, dev).
- **Hợp đồng lỗi API** ([ADR-0009](./docs/adr/0009-error-contract-appexception.md)) — đổi phá vỡ cho
  script gọi API: mã ngữ nghĩa thay `HTTP_401`/`HTTP_403` (`NOT_AUTHENTICATED`, `INVALID_TOKEN`,
  `ACCOUNT_DISABLED`, `ACCOUNT_PENDING_APPROVAL`, `PERMISSION_DENIED`, `INVALID_CREDENTIALS`,
  `REFRESH_TOKEN_*`, `ORIGIN_REJECTED`…); `error.detail` → `error.details` (422 là mảng
  `{loc, msg, type}`, không còn vọng lại giá trị người dùng gửi); route lạ 404, sai method 405 và lỗi
  chưa bắt 500 cũng trả envelope (`INTERNAL_ERROR` kèm `details.request_id`); câu thông báo tiếng
  Việt, body JSON hỏng nêu vị trí ký tự. FE: 403 ở cổng router nay hiện câu của BE.
- Cấu hình backend sai thì in danh sách lỗi gọn rồi thoát mã 1 thay vì traceback Pydantic (bản cũ in
  cả giá trị cấu hình, kể cả secret, ra log container); câu JWT yếu nói đúng phạm vi — mọi
  `ENVIRONMENT` trừ `test`, gồm cả `development`.
- Luật cơ cấu tổ chức chỉ còn ở BE, FE đọc cờ (giao diện không đổi): nút «Sửa/Xoá đơn vị» ·
  «Đơn vị trực thuộc» ở Sơ đồ tổ chức theo `structure_editable`/`allowed_child_types` của chi tiết
  nhóm; mặc định «Bộ phận nêu ý tưởng» theo `proposing_default_id` (cùng hàm với cửa ghi); bốn
  picker Bộ phận ở màn Thành viên theo luật `member` của `assignable_for`; `OrgType` và
  `AdminMutableOrgType` ở FE là type sinh.
- «Chi thưởng» ở dashboard Giá trị (cả file Excel xuất) và thẻ «Đóng góp của tôi» chỉ cộng khen
  thưởng cấp Cơ sở đã được Thư ký HĐ SKCT duyệt — khoản còn chờ duyệt hay bị trả lại không còn tính
  là đã chi; giải cấp TCT vẫn cộng. Hai nơi dùng chung một công thức (`_reward_payout.payout_sum`).

- Tìm không dấu ở tám ô tìm (cây tổ chức, «Sửa chức danh», chọn Trưởng đơn vị, ma trận quyền,
  «Đăng nhập hộ», tìm vai trò nhận nhắc SLA, Phản ánh hệ thống, chọn NCTQ) — gõ «ngo thi» ra «Ngô
  Thị»; luật eslint chặn `x.toLowerCase().includes()` ở mã app (MA-46).
- Picker chọn người xếp theo cùng cây với hộp «Thêm thành viên»: thứ tự cơ cấu, Ban TGĐ dưới khối
  Cơ quan TCT, Phòng gập được, tìm không dấu; người thuộc đơn vị ngoài cây (HĐQT) thành nhóm riêng
  theo tên đơn vị, đứng trước «Chưa gán đơn vị», ở cả hai picker (MA-41).
- Sơ đồ tổ chức: nút thêm node con ghi đúng loại con («Thêm Ban chức năng» / «Thêm Phòng nghiệp
  vụ») thay «Đơn vị trực thuộc»; câu 403 ở node chứa nêu đúng tên node. Đổi phá vỡ cho script gọi
  API: `GET /admin/departments/structure` đổi field `cqtct` → `nodes` (MA-45).
- Túc số điểm danh kỳ họp chỉ BE tính: `gate.quorum_required` trong cổng kỳ họp và
  `attendance_quorum_ratio` ở `/meetings/host-councils`; FE thôi tự tính 2/3 (KT-39).
- Câu báo xung đột phân nhiệm ghi «(khen thưởng)» thay «(nhập khen thưởng)» (MA-55).
- Trần số tệp đính kèm của Ý tưởng / Nhiệm vụ / Phản ánh tách hằng riêng, câu báo và nhãn lấy số từ
  hằng ở cả FE lẫn BE; bốn hàng đợi tải tệp dùng chung hook `useUploadQueue` (MA-42).
- Type FE kiểu đọc phái sinh từ `api.gen.ts` (40 bản chép + 3 bản chiếu tay), ratchet bắt cả bản
  chép theo hình field; `NotificationItem` có `read_at`, `TaskAnalytics` bỏ `source` (KT-38).
- Hiển thị một nguồn: thời lượng kế hoạch luôn bằng ngày, đếm cả hai đầu, ở cả trang soạn lẫn tab
  Kế hoạch (trước tab Kế hoạch in «3.0 tháng» khi trang soạn in «90 ngày»); nhãn xếp loại Giải
  thưởng, màu trạng thái công việc, tông loại A/B/C (chip «Loại C» ở trang thao tác Nhiệm vụ nay
  cùng tông forest-deep như mọi nơi), thang thụt lề picker và mốc «gấp ≤ 3 ngày» (MA-59).
- Mốc quorum chấm FM12 xem trước ở trang Trình danh sách Hội đồng Nhiệm vụ nhân theo tỷ lệ BE gửi
  kèm: field mới `award_quorum_ratio` trong `TaskCouncilStateRead` (`/tasks/{id}/council`); FE
  thôi tự giữ ⌈2/3⌉ (MA-60).

### Removed

- `video/` — pipeline Remotion dựng clip giới thiệu 75 giây (61 file, `package.json` + lockfile
  riêng nằm ngoài workspace nên không qua cổng audit). Clip mới dựng ở repo riêng
  `sti-intro-video`; bản cũ lấy lại được từ lịch sử git (HT-12).
- Tệp đính kèm `.doc`/`.xls` ở FE Nhiệm vụ (BE vốn từ chối — người dùng chờ tải xong mới ăn 422);
  whitelist FE một nguồn, khoá khớp BE bằng test.
- `docs/superpowers/` (spec/plan lịch sử của đợt thiết kế cũ) — nội dung còn hiệu lực đã nằm ở
  `docs/features/`.
- `CLAUDE.md` — chỉ dẫn agent nay chỉ nằm ở `AGENTS.md`; cổng parity hai file thay bằng cổng
  chặn `CLAUDE.md` quay lại (`docs_check`).
- `python-multipart` (app không nhận form/upload trực tiếp), `scripts/healthcheck.sh`, 2 override
  pnpm không còn khớp gói nào (`vite@7`, `brace-expansion@1`).
- Sentry ở cả FE lẫn BE ([ADR-0019](./docs/adr/0019-go-sentry-loi-fe-ve-elk.md)): gói `@sentry/react`
  + `sentry-sdk`, biến `SENTRY_*`/`VITE_SENTRY_*`, build-arg Docker, host `*.ingest.sentry.io` khỏi
  CSP. Lượt `/cso` tìm ra hai đường rò của SDK dù đã có hook lọc: token đặt lại mật khẩu (fragment
  URL) và chữ ký URL presigned MinIO (breadcrumb/span). Biến `SENTRY_*` còn trong env máy chủ vô hại.
- `.github/` (`ci.yml`, `nightly.yml`, action `start-minio`) — chết từ khi chuyển GitLab 2026-08-19;
  cổng của `ci.yml` đã port từ HT-03, k6 nay ở `nightly.yml`.
- Cấu hình `design-proto` ở `.claude/launch.json` (trỏ thư mục của repo cũ) và bản sao lạc
  `frontend/src/.claude/launch.json`.

- API không FE nào gọi: `GET /councils/khcn`, `/councils/tct-apex`, `/councils/{id}`; field
  `member_count` của `/admin/departments/structure` (MA-56).

### Fixed

- README: Ý tưởng có 18 trạng thái (không phải 19), Nhiệm vụ kết thúc ở `CLOSED`; `make
  typecheck-be` gồm cả import-linter; `make help` in `\<ENV>` thay vì `$(ENV)` trần. Tutorial vòng
  đời Ý tưởng đổi được tên container Postgres (`PG=`).
- Màn hình điện thoại (\<900px, đo ở 375px), lượt 1: 33/47 màn từng tràn ngang, cắt bảng hoặc dồn
  chữ thành cột dọc; nay sạch hết, trừ màn KH triển khai Ý tưởng còn chờ sửa. Cụ thể:
  - Thanh tab Quản trị cuộn ngang được và tự đưa tab đang mở vào giữa.
  - Bảng `.table-fit` dưới 640px thôi co cột về 0; bảng Phân loại Nhiệm vụ cuộn ngang được thay
    vì bị cắt.
  - Ô nhập cỡ 16px để iOS không tự phóng to khi chạm vào.
  - Header hiện đúng tên 12 trang hành động (Phân loại, Thẩm định, Hậu kiểm…); panel chuông thông
    báo nằm trọn trong màn.
  - Thanh nút dính đáy (khả thi, form, lưu ma trận quyền) thôi bị bottom nav che. Nav thật cao
    65,5px chứ không phải 56px; nay dùng chung biến `--mobile-nav-h`. Nhãn nav giữ một dòng ở
    320px. Thanh lưu ma trận quyền thôi bị các ô dính của ma trận đè lên (cả desktop).
  - BarRow xếp thành 2 hàng.

  Spec `tests/e2e/mobile-layout.spec.ts` (project `mobile`) chặn tái phát.
- Màn hình điện thoại, lượt 2: bảng dưới 900px đọc được mà không cuộn ngang.
  - Bảng đọc theo hàng (tab Tổng quan, Bên liên quan, Lịch sử xử lý, tệp, FM09/FM10, Hồ sơ kết
    thúc, Sổ khen thưởng, Phân kỳ/Đội ngũ/Ngân sách KH, Thành viên, SLA, job nền) xếp mỗi hàng
    thành một khối có nhãn, bằng lớp mới `.table-stack`. Desktop không đổi.
  - Ma trận điểm (Hội đồng chấm, FM12, đánh giá khả thi) giữ cuộn ngang nhưng cột tên và cột Tổng
    dính hai mép, nên thấy kết quả mà không phải cuộn.
  - Phân quyền sửa được trên điện thoại: chọn một vai trò rồi bật/tắt từng quyền bằng công tắc
    44px. Link «Phân quyền» từ Sơ đồ tổ chức mở đúng vai trò ấy. Dưới «Chỉ quyền đã bật», quyền
    vừa tắt ở lại tới khi lưu, kể cả trên desktop.
  - Lập Hội đồng Nhiệm vụ: mỗi ghế một khối, ô chọn người rộng hết khối, nút gỡ ghế 44px.
- Màn hình điện thoại, lượt 3: form dài và điều khiển cảm ứng.
  - Form dài 2–6 màn (tạo/sửa Ý tưởng, 2 trình soạn KH, 9 form Nhiệm vụ, Tạo Nhiệm vụ, sửa thành
    viên, Cấu hình, tạo Kỳ họp) ghim nút lưu/nộp ngay trên bottom nav (`MobileActionBar`). Thanh tự
    ẩn khi nút gốc còn trong màn, nên trang chi tiết Ý tưởng/Nhiệm vụ không còn hai CTA trùng.
    Thanh chỉ mang nút chính, «Từ chối» ở lại panel.
  - Form Nhiệm vụ bỏ khung lồng, mục lục thu thành một dải «Mục i/n» dính dưới header. FM07 chấm
    bằng pill 44px, bảng FM10 xếp theo hàng.
  - Trình soạn KH: tên giai đoạn rộng trọn hàng, thao tác giai đoạn trong menu «⋯», ô % đủ 3 chữ
    số, cặp ngày chia đôi.
  - Máy cảm ứng: dropdown, chip, checkbox, «+ Thêm…», nút × và nút thu/mở cây cao 44px. Desktop
    không đổi.
  - Nút bị khoá trên thanh kèm luôn lý do khoá. Thanh ẩn đi lúc đang giữ focus thì trả focus về
    nút gốc. Sheet mục lục và menu «⋯» tự đóng khi màn rộng qua 900px. «Tiếp tục» ở wizard tạo Ý
    tưởng đưa dải bước về màn. Ô tick dòng phản ánh rộng 44px.
- Màn hình điện thoại, lượt 4: tab, bộ lọc và mật độ bố cục.
  - Dải tab chi tiết Ý tưởng/Nhiệm vụ dính dưới header. Mép còn tab khuất thì mờ dần, tab mở từ
    `?tab=` tự cuộn vào giữa dải. Trục tiến trình chỉ còn ở tab Tổng quan, gọn một dòng «Bước
    i/n» kèm badge của bước hiện tại (hồ sơ bị trả về không còn trông như đang chạy), bấm «Xem
    toàn bộ» mở bảng trượt.
  - Thư viện, Thành viên, Nhật ký, Kỳ họp, Phản ánh gập ô lọc sau nút «Bộ lọc (n)», ô tìm luôn
    hiện. Chữ «bên trái», «Kéo thả» thành «Chọn tệp/ảnh». Ô bình luận trọn bề rộng.
  - Tổng quan: 5 hoạt động + «Xem thêm», «Thông báo mới» lên ngay sau «Việc cần tôi làm»,
    «Xuất báo cáo» vào menu «⋯». Vinh danh xếp 1-2-3 và 6 thẻ + «Xem thêm». Thẻ Kỳ họp có chip
    ngày-giờ, meta một dòng. Sơ đồ tổ chức: chạm node mở màn chi tiết toàn màn có nút «Quay lại»;
    node tải lỗi (đã xoá, không được xem, 5xx) thì báo lỗi kèm «Thử lại» thay vì màn trống. Nhật
    ký nhóm theo ngày với tiêu đề dính. Chi tiết thành viên: một nút chính + «⋯», «Tạm khoá» cuối
    menu.
  - Số mục 20px, khung rỗng gọn, bảng trượt thôi lồng thẻ, lưới chỉ số 2 cột. Desktop không đổi.
- Tạo Kỳ họp: bấm nút «Tạo kỳ họp» ở cột tóm tắt bên phải (desktop) tạo HAI kỳ họp giống nhau
  (nút nằm trong form nên vừa submit form vừa chạy `onClick`). Nay chỉ tạo một.
- SSE thông báo và `comment.new` chỉ phát khi transaction GỐC commit (`publish_on_commit`). Trước
  đây hook `after_commit` bắn cả lúc nhả SAVEPOINT: «Duyệt hàng loạt» đẩy SSE trước khi request
  commit, và phần đã rollback vẫn phát «sự kiện ma» ở lần commit kế tiếp của session. Hàng đợi
  dọn ở `after_transaction_end`, nên cả savepoint trong bị đóng theo khi rollback savepoint ngoài
  cũng không phát.
- Lưu kế hoạch triển khai Ý tưởng (`PATCH /implementations/{id}/plan`) giữ khoá
  `PROPOSAL_WORKFLOW` như bản Nhiệm vụ; trước đây không khoá nên hai lần lưu cùng lúc có thể đan
  lượt xoá-chèn 5 bảng con. `PlanEngine._lock` thôi có mặc định «không khoá». Nộp báo cáo, phiếu
  đồng thuận và job hết hạn bổ sung nay giữ `PROPOSAL_WORKFLOW` trước `CONSENSUS` (như MA-30 bên
  Nhiệm vụ): trước đây chúng chỉ khoá `CONSENSUS`, nên lưu kế hoạch chen đúng lúc nộp báo cáo có thể
  đưa hồ sơ vào vòng đồng thuận với kế hoạch dở và người bỏ phiếu lệch đội.
- «Đăng nhập hộ» bị từ chối thì hiện đúng câu của BE (đích là quản trị viên, tài khoản chờ duyệt,
  chức năng đã tắt…) thay vì «Lỗi khi mượn danh».
- `/admin/groups` từ chối xếp một người giữ cùng lúc ghế chính và ghế phụ của một Bộ phận (Trưởng
  + Phó, Thư ký + Thư ký phụ), ở cả thêm người lẫn đổi chức danh — như cửa cũ `add_deputy`. Cửa
  `set_leader`/`set_secretary` (seeder dùng) đưa Phó lên Trưởng, Thư ký phụ lên Thư ký thì gỡ
  luôn ghế phụ, không để lại đúng cặp bị cấm.
- Phiếu đồng thuận FM07 của người đã rời Hội đồng Nhiệm vụ (admin gỡ/thay giữa vòng — phiếu còn
  tới lúc mở lại vòng) hiện tên thật kèm nhãn «Đã rời HĐ», ở cả panel đồng thuận lẫn tab Thẩm định.
  Trước đây tên và ghế chỉ tra theo roster hiện tại nên ra «N/A · Ủy viên». Nay tên đọc theo chính
  lá phiếu, còn `consensus.members[].member_role` là ghế hiện tại, `null` = không còn trong roster.
- Bảng đồng thuận ở tab Thẩm định chỉ gắn «Người soạn» cho ghế Thư ký HĐ. Ghế biểu quyết chưa có
  phiếu (FM07 đã lưu mà chưa mở vòng, hoặc được xếp sau lúc mở vòng) nay ghi «Chưa có phiếu».
  Trước đây mọi ghế không có phiếu đều bị coi là người soạn: chưa mở vòng thì cả Hội đồng thành
  «Người soạn». «Hội đồng N ghế» cũng thôi đếm phiếu còn treo của người đã rời HĐ.
- Request ghi chỉ trả 2xx SAU khi COMMIT xong: `get_db` commit trong unit of work `scope="function"`
  thay vì sau khi response đã gửi (hành vi mặc định của FastAPI từ 0.118). Trước đây COMMIT bị từ
  chối — trigger DEFERRED nổ 23514, unique/FK chỉ lộ lúc commit — vẫn trả 200 «đã lưu» còn dữ liệu
  thì mất (chỉ còn một dòng log), và FE refetch ngay sau 200 có thể đọc bản cũ. Nay lỗi đó là 500
  kèm mã request. Test HTTP chạy đúng `get_db` thật — fixture chỉ thay nguồn session.
- Sự kiện SSE `comment.new` (thêm/sửa/xoá bình luận, cả Ý tưởng lẫn Nhiệm vụ) chỉ phát SAU khi
  transaction GỐC commit, qua `publish_on_commit` như thông báo. Trước đây `comment_engine` phát
  ngay giữa transaction: người đang mở tab Trao đổi refetch có thể đọc trước khi bình luận được
  commit và kẹt bản cũ (tab này không polling) tới sự kiện sau; request rollback thì vẫn phát sự
  kiện ma.
- Phó Bộ phận chủ trì (vai trò 0-ô) không còn được service coi là «BPCT»: trước đây Phó rút được
  báo cáo đang chờ đồng thuận, sửa được bản nháp điều chỉnh kế hoạch qua `PUT /implementation/plan`,
  tải/xoá được hợp đồng, thấy nút phân công (bấm thì 403) và nhận thông báo, hàng chờ, nhắc SLA cho
  những việc đó. Hệ quả có chủ đích: Phó có tên trong đội triển khai nay bỏ phiếu đồng thuận báo cáo
  như thành viên thường; admin vẫn chọn được ghế Phó làm người nhận nhắc SLA ở trang Cấu hình.
- Bình luận trên nháp của người khác: cả 6 cửa (danh sách, đăng, sửa, xoá, `/mentionable`, luồng
  SSE) của hai luồng nay trả 404 như cửa chi tiết và cửa tệp. Trước đây cửa đọc trả 403 (lộ là hồ
  sơ có tồn tại), còn Trưởng Bộ phận (cả hai luồng) và BPĐM (Nhiệm vụ) đăng được bình luận lên nháp.
- Hạn bổ sung báo cáo triển khai (Ý tưởng) không còn né được bằng vòng đồng thuận: nộp bổ sung rồi
  bị từ chối đồng thuận hoặc tự thu hồi thì hồ sơ về lại bước «Yêu cầu bổ sung báo cáo», hạn cộng
  thêm đúng số ngày nằm chờ (đồng hồ dừng, không reset). Trước đây hồ sơ về «Đang triển khai» và
  mất hạn, mà cron hết hạn chỉ quét bước bổ sung nên hồ sơ không bao giờ bị tự động từ chối.
- Đường SKCT ở biểu đồ «Diễn biến ý tưởng & SKCT» và sparkline SKCT/tiết kiệm của thẻ KPI dashboard
  đếm cả hồ sơ đi tắt (`SUBMITTED → IMPLEMENTING`); trước đây chỉ đếm cửa
  `FEASIBILITY_APPROVED → IMPLEMENTING` nên mã cấp cho hồ sơ đi tắt rơi khỏi cả hai.
- Mở vòng đồng thuận thẩm định (FM07, Nhiệm vụ KHCN) khi vòng đang mở nay trả 409
  `TASK_APPRAISAL_LOCKED`; trước đây Thư ký bấm lại là xoá sạch phiếu đã bỏ, kể cả phiếu Đồng ý.
  Trừ admin và vòng KẸT (còn phiếu chờ của người không còn bỏ phiếu được — bị khoá, gỡ ghế): nút
  «Mở lại vòng đồng thuận» (cờ `consensus.can_reopen`) xoá phiếu cũ và giao phiếu mới. HĐ không còn
  đúng một Chủ tịch đang hoạt động thì nút không hiện (mở lại chắc chắn 409): chỗ của nút hiện lý do
  (`consensus.reopen_blocked_reason`) kèm lối ra là nhờ quản trị xếp lại Chủ tịch.
- Body FM09 của `POST /tasks/{id}/implementation/report/submit` nay là BẮT BUỘC ở OpenAPI
  (`api.gen.ts`, tham số `fm09` ở FE hết `?`): hợp đồng cũ ghi «tuỳ chọn» trong khi service luôn
  đòi đủ 8 mục, nên client sinh ra cho phép một lời gọi chắc chắn 422. Thiếu hẳn body nay trả
  `VALIDATION_ERROR` ngay ở cửa; body thiếu mục vẫn là `TASK_REPORT_INCOMPLETE`.
- Báo cáo FM09 (Nhiệm vụ KHCN) bị trả về — thành viên từ chối, thu hồi, hay Trưởng/Thư ký BPCT
  từ chối — nay giữ nội dung: form nộp lại điền sẵn 8 mục thay vì bắt gõ lại từ đầu. Trước đây vòng
  bị huỷ là xoá cứng báo cáo nên code điền sẵn ở cả hai phía không bao giờ chạy; form cũng chốt
  giá trị rỗng nếu dựng trước khi state báo cáo về. Bản cũ ở lại làm vết, thôi «chờ Trưởng duyệt»
  (không lọt hàng chờ/nhắc SLA); tab Triển khai vẫn hiện khung rỗng tới khi nộp lại.
- `GET /dashboard/funnel` và `GET /dashboard/export` bỏ trống `year` nay lấy năm hiện tại theo giờ
  VN (như `/me/contribution`); trước đây lấy theo UTC nên 7 tiếng đầu năm mới vẫn trả phễu và file
  xuất của năm cũ.
- `PUT /tasks/{id}/plan-adjustment/plan` lúc Nhiệm vụ còn `IMPLEMENTATION_PLANNING` nay trả 409
  `TASK_NO_DRAFT_ADJUSTMENT`; trước đây cửa «sửa bản nháp điều chỉnh» ghi thẳng vào kế hoạch hiện
  hành (tạo luôn bản v1) dù chưa có đề nghị điều chỉnh nào.
- Tài liệu lệch code: `khcn-task-workflow.md` (ba bước Soạn → Kiểm → Duyệt hồ sơ đòi ô riêng chứ
  không phải `tasks:read`, `/submit` là `tasks:create`, `sign_contract` không tạo kế hoạch v1,
  Quyết toán/Thanh lý chỉ ghi từ Hậu kiểm, xoá mềm nhận cả `DRAFT`, van admin hội đồng là
  `councils:manage`, bảng tệp đính kèm; mã quyền nay viết `tasks:x`), `rbac.md` §7 (Thư ký Bộ phận
  không có `tasks:approve_dossier`), URL ký upload sống 30 phút chứ không 2 giờ
  (`proposal-cover-image.md`, docstring `signed-url`), luật gỡ tệp/ảnh bìa là `DRAFT`/`SUBMITTED`.
- 16 lần `GET /auth/me` ngay sau đăng nhập: effect chuyển hướng của trang `/` bám object `user`, mà
  `authLoader` mỗi lần chạy lại đều tạo object mới, nên điều hướng cùng URL → loader chạy lại → lặp
  tới khi chunk Dashboard tải xong. Nay còn 1 (2 ở dev vì StrictMode).
- Trang chi tiết Ý tưởng/Nhiệm vụ/Kỳ họp/Thành viên lỗi tải không còn bắn thêm toast trùng với khung
  lỗi trên trang; đường dẫn lạ có breadcrumb và tiêu đề tab «Không tìm thấy trang» thay vì «Tổng quan».
- Cấu hình `backend-e2e` ở `.claude/launch.json` chạy backend của repo cũ `evolution-ptsc`.
- Trang `/reset-password` đọc token xong thì gỡ `#token=…` khỏi URL — để lại thì token theo URL
  người dùng chép, chụp màn hình và theo nút Back.
- Chi tiết phản ánh: `page_url` do người gửi tự khai chỉ thành link khi là đường dẫn nội bộ;
  `https://…`, `//host`, `/\host` hiện chữ trần — trước đây là link bấm được sang trang ngoài.
- Sơ đồ tổ chức: nút «Đơn vị trực thuộc» ở node Đơn vị tạo được Phòng — trước trả 422 vì cửa kiểm
  cha chỉ nhận Ban chức năng. Đổi Bộ phận cha qua `PATCH /admin/departments/{id}` nay tính lại `level`.
- `GET /departments/{id}/subtree/` trả cây con cho mọi Bộ phận — trước chỉ node gốc (nay là `TCT`)
  ra kết quả, còn Cơ quan TCT, Ban, Phòng và Đơn vị đều trả `[]`.
- Picker Bộ phận (một và nhiều lựa chọn) không còn cuộn ngang: dòng lá vừa `w-full` vừa thụt lề nên
  rộng hơn khung đúng bằng độ thụt (Ban 20px, Phòng 40px). Nay trừ độ thụt khỏi bề rộng như `UserPicker`.
  Picker chọn được Phòng ghi nhãn khối «13 ban · 41 phòng» thay vì gộp thành «54 ban».
- Sơ đồ tổ chức: xoá được Ban/Phòng chỉ còn Trưởng — trước mọi Bộ phận đã có Trưởng đều ăn 409, vì
  trigger bắt Trưởng thuộc chính Bộ phận còn cửa điều chuyển chặn chuyển Trưởng đi. `DELETE
  /admin/departments/\{id}` nay gỡ mọi chức danh của Bộ phận, đăng xuất người bị gỡ, đưa Trưởng về
  Bộ phận cha rồi xoá mềm, cùng một transaction. Còn người khác (kể cả tài khoản đã khoá), Phòng
  con, Ý tưởng, Nhiệm vụ, phiếu phân loại giao chủ trì hay lớp khả thi trỏ tới thì một 409 nêu đủ
  lý do — cùng bộ điều kiện với seeder dọn mã đã rời seed. Panel đơn vị có nút «Xoá đơn vị» (trước
  giao diện không có cửa xoá nào), xoá xong mở node cha.
- Sơ đồ tổ chức: node Cơ quan TCT có lại nút «Đơn vị trực thuộc» để thêm Ban — trước nút bị ẩn vì
  panel tra node trong `/admin/departments/structure`, mà cây đó không có node chứa, nên giao diện
  không có cửa nào tạo Ban. Form tạo Ban nay gửi `parent_id` là Cơ quan TCT (trước gửi `null`, Ban
  mới thành gốc thứ hai cạnh Tổng công ty); `POST /admin/departments` trả 422 khi Ban không trực
  thuộc Cơ quan TCT hoặc Bộ phận không có cha.
- Sơ đồ tổ chức: tạo/sửa Ban/Phòng trùng mã trả 409 `DEPARTMENT_CODE_EXISTS` thay vì 500 «Lỗi hệ
  thống», kể cả khi mã thuộc Bộ phận đã xoá mềm (`departments_code_key` không partial nên vẫn giữ
  mã); câu báo nêu Bộ phận đang giữ mã và hiện ngay dưới ô «Mã đơn vị».
- 4 form quản trị (thêm/sửa vai trò, thêm thành viên, duyệt tài khoản SSO kể cả nút «Từ chối», sửa
  thành viên) và trang «Tạo kỳ họp» không còn biến lỗi BE thành unhandled rejection (bản production
  báo về `/client-errors` như lỗi JS); form ở lại để sửa rồi gửi lại. Lỗi chỉ đích danh ô qua
  `details.field` hiện ngay dưới ô đó, kể cả lỗi chặn tạm khoá người đang giữ chức danh ở trang sửa
  thành viên. `ROLE_CODE_EXISTS` và `USER_EMAIL_EXISTS` nay mang `details.field` + câu báo tiếng
  Việt; trùng email trước báo tiếng Anh và trả lại chính địa chỉ trong `details`.
- Người được phân công vào đội triển khai Nhiệm vụ (Người thực hiện Kế hoạch / Hồ sơ, Người kiểm
  tra) không còn bị 500 ở đăng nhập, `/auth/me`, bảng Thành viên và «Quyền hiệu lực»:
  `role_labels` ép mã `EXECUTOR`/`CHECKER` (cố ý ngoài `GroupRoleCode`) về enum. Nay vai trò hiện
  như tư cách theo hồ sơ («Người thực hiện Kế hoạch triển khai PLG-26-001»); panel «Quyền hiệu
  lực» gộp theo mã kèm dòng nguồn.
- Nút «Tình trạng cấu hình» ở Header gate theo quyền thay vì đường dẫn `/admin`: chỉ hiện (và chỉ
  gọi `GET /admin/config-health`) khi có 1 trong 4 ô BE nhận. Trước đó người chỉ giữ
  `settings:manage` thấy nút mà bấm vào luôn lỗi, mỗi trang quản trị ăn một 403; «Đăng nhập hộ» từ
  trang một thành viên cũng bắn một lượt 403 bằng token người bị mượn danh.
- Form Nhiệm vụ: rời trang khi chưa lưu không còn mở chồng hai hộp xác nhận.
- Thư ký HĐ SKCT / HĐ KHCN không phải admin tạo được kỳ họp. Trang «Tạo kỳ họp» từng đọc
  `/scopes` + `/councils/{id}` + `/councils/khcn` — cửa cấu hình chặn bằng `councils:read`, ô SYSTEM
  mà ghế Thư ký không giữ được — nên ô Phạm vi rỗng và danh sách mời không nạp. Nay đọc
  `GET /meetings/host-councils` (`meetings:manage`, cùng luật guard của `create`: admin thấy mọi
  hội đồng, Thư ký chỉ hội đồng mình); ô Phạm vi chỉ còn phạm vi mình làm Thư ký. Bấm sang cấp
  không có hội đồng mình chủ trì thì trang thôi hỏi hồ sơ đủ điều kiện (trước ăn toast lỗi 403).
- Ô chọn người/Bộ phận: đóng bằng bấm ra ngoài hoặc Escape thì mở lại không còn giữ chữ tìm cũ.
- `GET /tasks/{id}/council-member-options` trả 404 cho nháp của người khác (trước trả 200).
- Id gửi lên quá kiểu cột (≥ 2^31 ở cột `int4`) hoặc trỏ tới bản ghi không có không còn ra 500:
  id quá cỡ ở đường dẫn → 404 `RECORD_NOT_FOUND`, ở body/query → 422 `VALIDATION_ERROR`; khoá
  ngoại hỏng (23503) khi thêm/sửa → 422 «có mục đã chọn không tồn tại». Chốt chặn chung
  `db_exception_handler` ([ADR-0009](./docs/adr/0009-error-contract-appexception.md)), lỗi DB khác
  vẫn 500. Lưu Kế hoạch triển khai (cả hai luồng) kiểm trước người trong Đội ngũ, báo đúng dòng.
- Thẻ tóm tắt hồ sơ ở màn chấm điểm hiện nhãn trạng thái tiếng Việt thay mã thô (`CS_EVALUATING`).
- Import Excel thôi lách trần của cửa nhập tay: Làm lợi + Đầu tư ≤ 1.000 tỷ như form Ý tưởng, các
  cột tiền khác ≤ 2^53 − 1, Số QĐ quyết toán / Số BB thanh lý ≤ 100 ký tự — vượt thì báo lỗi dòng
  ở dry-run. Trước đây số quá int8 qua dry-run rồi nổ lúc commit, số quá 2^53 ghi được nhưng màn
  hình hiện số khác. Hai cửa ghi Hồ sơ kết thúc Nhiệm vụ chặn cùng trần, số tiền không âm (trước
  đây Số QĐ dài quá ra 500, số tiền âm vẫn lưu); form ở FE chặn ngay tại ô.
- Hàng bảng «Hồ sơ chờ thẩm định», «Việc cần tôi làm», hành trình và thông báo ở trang chủ là link thật —
  tab/Enter tới được; menu Header đóng bằng Escape và trả focus về nút mở.
- Thư ký/Trưởng giữ ghế Ban mà biên chế ở Phòng con nay thấy việc trong hàng chờ và thấy nút.
- Ban TGĐ đọc toàn bộ Ý tưởng — thẻ Ý tưởng ở trang chủ Lãnh đạo trước đây ra toàn số 0.
- Giờ kỳ họp hiện theo giờ Việt Nam (trước cắt chuỗi UTC, lệch 7 giờ); nhãn «Sản phẩm bàn giao»,
  «Cải tiến», «Trưởng Ban QTNL» thay chữ tiếng Anh/nhãn sai.
- Nhãn `:vX.Y.Z` được dán cả khi pipeline tag dùng lại image đã build (nhánh reuse).
- PII (họ tên/email) không còn lọt vào log lỗi và access log.
- `check-doc-links.py` bỏ qua file bị `.gitignore` (trước đó quét cả `graphify-out/` sinh máy).
- `check-doc-links.py` thôi coi file đã xoá mà chưa `git rm` là còn: đường dẫn code trong backtick
  trỏ tới file vừa xoá trước đây xanh ở máy dev rồi mới đỏ ở CI.
- Trưởng Đơn vị không còn chuyển Bộ phận hay khoá được qua màn Thành viên khi chưa đổi Trưởng —
  guard trước chỉ xét Trưởng Ban và Trưởng Phòng. Trigger ghế Trưởng ở DB nay soi cả Đơn vị: ghế
  được để trống, nhưng ghế đang mở phải do người còn hoạt động, thuộc chính Đơn vị giữ (baseline
  `001` sửa tại chỗ — DB dựng từ bản cũ phải dựng lại, hoặc áp riêng hàm + trigger bằng SQL). Tạo
  Ban/Phòng mà chọn Trưởng của đơn vị khác làm Trưởng nay trả 422 nêu tên đơn vị đang chặn, thay
  vì 500 lúc lưu.
- Import lịch sử Ý tưởng báo lỗi dòng khi cột Đơn vị hoặc Đơn vị chủ trì là Tổng công ty hay chính
  Cơ quan TCT — trước nhận và gắn hồ sơ vào node chứa; import Nhiệm vụ vốn đã chặn.
- Thả quá 3 tệp vào minh chứng quyết định, đề cử TCT hay kỳ họp không còn để tệp thứ 4–5 nằm
  «Đang chờ…» mãi. Trần 5 tệp ở tệp đính kèm Ý tưởng, Nhiệm vụ, Kế hoạch không còn đếm hai lần tệp
  vừa tải xong (trước chạm trần sau 3 tệp) và tính cả tệp đang chờ.
- Không xếp được tài khoản SSO còn chờ duyệt vào hội đồng, Ban TGĐ, đầu mối hay ghế Bộ phận (422) —
  trước chỉ chặn tài khoản bị khoá. Lượt chấm lớp khả thi không còn giao cho Trưởng/Thư ký chưa
  đăng nhập được hoặc ngồi ghế của Bộ phận đã gỡ; cờ ⚠ của Sơ đồ tổ chức báo đúng như Health.
- Nhiệm vụ đã phân loại A/B không còn mất nút phiếu thẩm định khi ngưỡng kinh phí đổi hoặc hồ sơ
  import mang ngưỡng cũ: FE đọc nhóm A/B/C từ phiếu phân loại (`classification` trong chi tiết Nhiệm
  vụ) thay vì tự suy lại từ kinh phí.
- HĐQT không còn được nhận làm Bộ phận nêu ý tưởng, chủ trì hay phối hợp qua API (picker vốn đã
  giấu); đầu mối khen thưởng và Ban TGĐ không còn chủ trì Nhiệm vụ được. Bộ phận chủ trì Ý tưởng
  nay phải là Ban hoặc Đơn vị (trước không kiểm gì) — cả bốn cửa ghi đọc chung luật với picker.
- Biên bản chấm Giải thưởng Nhiệm vụ (`AWARD_REVIEW_MINUTES`) nay do người chốt xét duyệt tải —
  Thư ký HĐ Nhiệm vụ của hồ sơ (A/B) hoặc BPĐM (C); trước cổng cho Thư ký HĐ KHCN, người không đọc
  hồ sơ này, còn người chốt thật bị 403.
- Người thuộc Ban TGĐ nay thấy và chọn được chính Ban TGĐ ở ô «Bộ phận nêu ý tưởng» (trước ô trống
  dù form đang giữ id). Picker Bộ phận của bốn cửa — nêu ý tưởng, chủ trì Ý tưởng, phối hợp, chủ trì
  Nhiệm vụ — đọc cờ `assignable_for` của BE thay vì tự khai loại: picker phối hợp có thêm Đơn vị,
  picker chủ trì Nhiệm vụ có thêm Đơn vị và Phòng, đúng như BE vốn nhận.
- Mã SKCT và mã Nhiệm vụ lấy năm theo lịch VN (`code_year()` ở `_sequence_codes.py`), cùng một hàm
  với guard «mã mang năm hiện tại» của import lịch sử. Trước đây bộ sinh mã lấy năm UTC: từ 00:00
  tới 06:59 ngày 1/1 giờ VN nó còn cấp số của năm cũ, trong khi import đã coi năm cũ là quá khứ và
  nhận mã của năm đó — lần cấp sau có thể ra đúng số đã nhập rồi va unique.
- Mở vòng đồng thuận báo cáo Nhiệm vụ và mở điều chỉnh kế hoạch không còn cùng commit được khi hai
  yêu cầu đến sát nhau: đường đồng thuận nay giữ thêm khoá `TASK_WORKFLOW` (lấy trước
  `TASK_CONSENSUS`, thứ tự cố định) nên bên đến sau chờ, đọc lại trạng thái rồi bị chặn. Trước đây
  hai guard đối xứng nằm dưới hai khoá khác nhau, hồ sơ có thể vừa có điều chỉnh kế hoạch mở vừa
  nằm trong vòng đồng thuận.
- ELK nay thấy đủ các bước chuyển: nộp/lưu nháp Ý tưởng và nửa sau vòng đời Nhiệm vụ (chốt kế
  hoạch, nghiệm thu, hậu kiểm, giải thưởng, đồng thuận báo cáo, đóng…) đều có dòng
  `workflow.transition`. Mọi dòng lịch sử chuyển bước của hai luồng đi qua một chốt
  (`services/_status_history.py`, test khoá); trước đây 11 chỗ tự ghi lịch sử mà bỏ qua log.

- Danh sách Nhiệm vụ cập nhật ngay sau khi duyệt/trả danh sách Hội đồng NV — trước đây đứng tới
  30 giây (MA-47). Trang Tạo kỳ họp thấy roster hội đồng mới ngay sau khi xếp người (MA-56).
- Mục lục form FM09 «09 Minh chứng kèm theo» đếm đúng số tệp đã đính kèm, trước luôn ghi «tuỳ chọn»
  (MA-52).
- Ở dev, form Nhiệm vụ và Kế hoạch thôi tải mỗi tệp hai lần; toast Phản ánh báo «x/số ảnh đã gửi»
  thay vì «x/5» (MA-42).
- Mở triển khai trên hồ sơ còn hàng `implementations` đã xoá mềm thì hồi sinh hàng cũ thay vì nổ
  trùng khoá `implementations_proposal_id_key` (MA-50).

### Security

- Tệp đính kèm (Ý tưởng · Nhiệm vụ · Kỳ họp · Phản ánh) và ảnh bìa thôi được trình duyệt render
  theo Content-Type người tải lên tự khai (CSO d9e34a5b). Trước đó MinIO trả nguyên kiểu của PUT,
  nên tệp mở đầu bằng `%PDF-` mà khai `text/html` lọt kiểm magic-byte, rồi chạy script khi người
  duyệt bấm mở (ở stack internet-test MinIO chung origin với SPA → chiếm được phiên). URL tải về
  nay ký kèm `response-content-type` = mime đã xác minh và `response-content-disposition: attachment`
  (tên gốc theo RFC 6266, cắt còn 200 ký tự kể cả khi «đuôi» dài bất thường); confirm từ chối và dọn object khi Content-Type đã lưu không thuộc họ
  mime của đuôi tệp, trừ kiểu trung tính (`application/octet-stream`, rỗng). Hệ quả: PDF/ảnh mở
  bằng nút tải giờ TẢI VỀ thay vì xem trong tab mới. Nút tải tệp ở mọi nơi tải qua iframe ẩn
  (`downloadSignedUrl`) thay vì mở một tab trắng mà Firefox/Safari có thể giữ lại hoặc chặn popup:
  form đang dở không bị hỏi «Rời trang?», link hỏng không thay mất trang (đổi lại là không báo gì);
  CSP thêm `frame-src` cho origin tệp. Ảnh của Phản ánh xem lớn trong trang (khung xem ảnh, J/K/E
  tạm ngừng khi khung đang mở) thay vì link mở tab mới.
- `build_backend`/`build_frontend` ở pipeline nhánh protected (`stage`/`main`) thôi dùng lại image
  đang nằm ở tag `:$CI_COMMIT_SHA` (CSO 51fa4326). Tag đó đổi được từ ngoài cổng review (pipeline
  MR, nhánh `dev` không protected, token cá nhân của Developer), nên một MR chưa duyệt có thể đẩy đè
  image cho SHA của HEAD `dev` và lần promote kế tiếp deploy lên UAT/production. Nay nhánh protected
  luôn tự build và lấy digest từ CHÍNH lần `docker push` (không đọc lại tag); dòng
  `*_WRITE_ONCE_POLICY=true` chỉ in ra mà không thực thi gì nên đã gỡ. Pipeline MR, nhánh thường và
  pipeline tag vẫn reuse như cũ. Đánh đổi: pipeline `stage`/`main` mất thêm một lượt build mỗi lần.
  Phía GitLab (ngoài repo) nên bật thêm luật bảo vệ container repository/tag cho `backend` và
  `frontend`, và runner build riêng cho ref protected — job MR dùng chung daemon Docker với job
  protected thì vẫn can thiệp được máy build.
- Nâng 6 gói phụ thuộc dính advisory công bố sau 2026-10-04. Không nâng thì `pip-audit` và
  `pnpm audit --audit-level high` của CI đỏ ở mọi pipeline. Backend gồm certifi 2026.2.25 → 2026.10.19
  (GHSA-6q48-6c7w-9gw2, critical: bộ CA còn root emSign có CA trung gian lộ khoá; MSAL/requests dùng
  bộ này khi gọi Entra ID lúc đăng nhập SSO) và mako 1.3.12 → 1.4.3 (path traversal chỉ trên Windows,
  qua alembic). Frontend gồm follow-redirects 1.16.0 → 1.16.1 (qua axios, chỉ adapter Node nên không
  vào bundle trình duyệt), vite 8.1.3 → 8.3.4 (lỗi dev server, mà `make dev` mở 5173 ra mọi
  interface), vitest/@vitest/mocker 5.0.0 → 5.0.5 và smol-toml 1.8.0 → 1.9.1 (qua knip). Chỉ cập
  nhật lockfile trong range đã khai, không thêm override nào; sàn `vite`/`vitest`/`@vitest/coverage-v8`
  ở `frontend/package.json` nâng theo.
- Hai cửa ghi Hồ sơ kết thúc Nhiệm vụ (`POST /tasks/{id}/closure/budget-settlement` ·
  `…/contract-liquidation`) nay xét địa hạt ở service qua `workflow_gate` bước `record_closure`,
  ngoài địa hạt 403 `TASK_CLOSURE_FORBIDDEN`. Trước đó chỉ router hỏi «có ô ở đâu đó», nên Trưởng/Thư
  ký của Ban/Phòng/Đơn vị bất kỳ ghi đè được số quyết định và số tiền quyết toán của Nhiệm vụ không
  phải của mình — đúng hai mục bước Đóng Nhiệm vụ đòi phải có. Thêm cổng danh tính
  `can_record_closure` (chung với cửa tệp Hồ sơ kết thúc): chỉ admin · BPĐM · Trưởng/Thư ký/Thư ký
  phụ của CHÍNH Bộ phận chủ trì; Bộ phận nêu hay Bộ phận cấp trên dù có ô cũng 403.
- Thư ký HĐ SKCT của phạm vi `HQ` hết thao tác được hồ sơ phạm vi khác (6 bước cấp Cơ sở: mở/chốt
  vòng chấm, yêu cầu bổ sung, từ chối báo cáo, duyệt/trả lại khen thưởng; cửa tệp tờ trình đề cử) —
  cửa ghi so đúng `scope_id`, thôi nhánh «HQ qua mọi phạm vi». Giám sát chuyển sang cửa ĐỌC: Thư ký
  phạm vi `HQ` xem đủ mọi hồ sơ (chi tiết `full`, dashboard, nhãn phạm vi «toàn bộ») nhưng hàng chờ
  «Giao cho tôi» vẫn neo phạm vi của ghế (quyết định D6 «CQTCT giám sát, không thao tác»). FE thôi
  đoán theo ghế: chi tiết Ý tưởng trả cờ `viewer_is_scope_secretary`, nút Lớp 1 khả thi, mở/chốt
  vòng chấm, xử lý báo cáo, duyệt khen thưởng và tờ trình đề cử đọc cờ này. Production chỉ có một
  phạm vi nên không đổi hành vi thật.
