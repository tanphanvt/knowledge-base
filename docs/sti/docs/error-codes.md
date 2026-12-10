# Danh mục mã lỗi API

Mọi lỗi trả cùng một envelope (ADR-0005, ADR-0009):

```json
{ "success": false, "data": null, "error": { "code": "TASK_STATE_ERROR", "message": "…", "details": { … } } }
```

- **Rẽ nhánh theo `error.code`.** Đây là mã ổn định. Đừng rẽ theo `message`: đó là câu tiếng Việt để hiển thị, có thể đổi.
- **HTTP status chỉ cho biết họ lỗi.** Cùng một ý «sai trạng thái» nhưng Ý tưởng trả 400 còn Nhiệm vụ KHCN và kỳ họp trả 409.
  Đây là lệch lịch sử, giữ nguyên để khỏi phá client ([ADR-0009](./adr/0009-error-contract-appexception.md#error-code-convention)).
- **Trang này được test khoá hai chiều.** `backend/tests/test_error_codes_catalog.py` quét AST của `backend/app/`: mã nào được raise mà
  thiếu dòng ở đây thì test đỏ, dòng nào trỏ tới mã không còn ai raise cũng đỏ. Thêm mã mới thì thêm một dòng
  `` | `MÃ` | HTTP | nghĩa | `` vào đúng nhóm bên dưới.

Cột «Nghĩa» trích câu `message` (trong «») khi câu đó đã đủ rõ. Dấu «…» là phần chèn lúc chạy.

## Xử lý theo họ lỗi

| HTTP | Họ | Client nên làm |
| --- | --- | --- |
| 400 · 422 | Dữ liệu gửi lên sai, hoặc sai luật nghiệp vụ | Hiện `message` cạnh form. 422 của Pydantic có `details` = `[{loc, msg, type}]` để tô đúng ô; `ValidationError` nghiệp vụ có `details.field`. |
| Thường 400 (Ý tưởng) · 409 (Nhiệm vụ, kỳ họp) | Hồ sơ không ở bước thao tác đòi | Hồ sơ thường vừa đổi bước ở phiên khác: tải lại hồ sơ rồi hiện lại nút. Mã HTTP lệch ở vài mã (vd `TASK_NOT_DRAFT` 400; `PROPOSAL_NOT_SUBMITTED`, `TASK_NOT_SUBMITTED` 403) — tra bảng từng mã bên dưới. Hai guard chung trả `details.current_state` + `details.allowed_states`. |
| 401 | Chưa đăng nhập, hoặc token hết hạn | `INVALID_TOKEN`: gọi `POST /auth/refresh` một lần rồi thử lại. Refresh cũng 401 thì về `/login`. FE đã làm sẵn ở interceptor. |
| 403 | Thiếu quyền, ngoài phạm vi, hoặc chưa tới lượt | Ẩn hoặc khoá nút. Riêng `*_NOT_YOUR_TURN` thì khoá chứ không ẩn, vì người dùng đúng vai. |
| 404 | Không có bản ghi | Bản ghi đã xoá mềm, id sai, hoặc là nháp của người khác (cố ý 404 chứ không 403). Đưa người dùng về danh sách. |
| 409 | Xung đột: trùng mã, ai đó vừa sửa trước, hết dãy số | Tải lại dữ liệu. Với `*_EXISTS` / `*_TAKEN` thì đổi giá trị. |
| 429 | Gửi quá dày | Đợi theo header `Retry-After` rồi mới thử lại. |
| 500 · 502 | Lỗi phía server hoặc kho tệp | Hiện `message`, kèm `details.request_id` nếu có (trùng header `X-Request-Id`). Báo quản trị kèm mã này để tra log ELK. |

## Chung — mọi endpoint

| Mã | HTTP | Nghĩa |
| --- | --- | --- |
| `APP_ERROR` | 400 | Mã mặc định của `AppException` khi chỗ raise quên đặt mã — client gặp mã này là bug phía server. |
| `CONFLICT` | 409 | Xung đột dữ liệu — mã mặc định của `ConflictError` khi chỗ raise không đặt mã riêng. |
| `INTERNAL_ERROR` | 500 | Lỗi không lường trước. `details.request_id` trùng header `X-Request-Id` — gửi mã này khi báo lỗi. |
| `METHOD_NOT_ALLOWED` | 405 | Sai phương thức HTTP ở đường dẫn này. |
| `NOT_FOUND` | 404 | Đường dẫn API không tồn tại, hoặc tính năng đang tắt (SSO, health chi tiết). |
| `PERMISSION_DENIED` | 403 | Thiếu ô quyền `resource:action`, hoặc có ô nhưng sai địa hạt của hồ sơ. |
| `RATE_LIMITED` | 429 | Vượt giới hạn tần suất (đăng nhập 5/phút/IP, thao tác luồng 30/phút/người…); header `Retry-After`. |
| `RECORD_NOT_FOUND` | 404 | id trên đường dẫn vượt kiểu `int4`. Handler DB không biết tên tài nguyên nên không trả `<RESOURCE>_NOT_FOUND` — xử lý như mọi `*_NOT_FOUND`. |
| `VALIDATION_ERROR` | 422 | Dữ liệu gửi lên sai: Pydantic (`details` = danh sách `{loc, msg, type}`) hoặc luật nghiệp vụ (`details.field`). |
| `WORKFLOW_ERROR` | 400 | Chuyển bước không hợp lệ — lớp nền; luồng Ý tưởng dùng mã con `PROPOSAL_STATE_ERROR`. |

## Xác thực, phiên, mật khẩu, đăng nhập hộ

| Mã | HTTP | Nghĩa |
| --- | --- | --- |
| `ACCOUNT_DISABLED` | 403 | Tài khoản đã bị khoá. |
| `ACCOUNT_PENDING_APPROVAL` | 403 | Tài khoản (thường là SSO lần đầu) đang chờ quản trị viên duyệt ở `/admin/users`. |
| `IMPERSONATION_DISABLED` | 403 | «Chức năng đăng nhập hộ đã tắt» |
| `IMPERSONATION_SELF` | 400 | «Không thể mượn danh chính mình» |
| `IMPERSONATION_SESSION_EXPIRED` | 401 | «Phiên admin đã hết hạn» |
| `IMPERSONATION_SESSION_MISMATCH` | 403 | «Phiên admin không khớp» |
| `IMPERSONATION_TARGET_ADMIN` | 403 | «Không thể mượn danh quản trị viên» |
| `IMPERSONATION_TARGET_INACTIVE` | 400 | «Tài khoản không hoạt động» |
| `IMPERSONATION_TARGET_PENDING` | 400 | «Tài khoản chưa được phê duyệt» |
| `INVALID_CREDENTIALS` | 401 | «Email hoặc mật khẩu không đúng.» |
| `INVALID_RESET_TOKEN` | 401 | Link đặt lại mật khẩu sai, đã dùng, hoặc quá 60′. |
| `INVALID_TOKEN` | 401 | Access token hoặc ticket SSE hỏng/hết hạn (access sống 15′) — gọi `POST /auth/refresh` rồi thử lại. |
| `NOT_AUTHENTICATED` | 401 | Thiếu header `Authorization: Bearer <access_token>`. |
| `NOT_IMPERSONATING` | 400 | «Không ở trạng thái mượn danh» |
| `ORIGIN_REJECTED` | 403 | Cửa dùng cookie refresh nhận request không có Origin/Referer hợp lệ (chống CSRF). |
| `PASSWORD_RESET_COOLDOWN` | 400 | «Vừa gửi một link đặt lại cách đây dưới … giây — đợi rồi thử lại.» |
| `PASSWORD_RESET_DISABLED` | 400 | «Đặt lại mật khẩu qua email chưa được bật trên hệ thống này — vui lòng liên hệ quản trị viên.» |
| `PASSWORD_RESET_INACTIVE` | 400 | «Tài khoản đang bị tạm khoá — mở khoá trước khi gửi link đặt lại.» |
| `PASSWORD_RESET_SSO_ACCOUNT` | 400 | «Tài khoản đăng nhập bằng SSO Microsoft — đổi mật khẩu ở phía Microsoft.» |
| `REFRESH_TOKEN_INVALID` | 401 | «Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.» |
| `REFRESH_TOKEN_MISSING` | 401 | «Thiếu refresh token. Vui lòng đăng nhập lại.» |
| `SESSION_NOT_FOUND` | 404 | Phiên đăng nhập cần thu hồi không còn (đã hết hạn hoặc đã bị thu hồi). |
| `UNAUTHORIZED` | 401 | Mã mặc định của `UnauthorizedError` khi chỗ raise không đặt mã riêng. |

## SSO Microsoft — trả qua redirect, không qua JSON

| Mã | HTTP | Nghĩa |
| --- | --- | --- |
| `SSO_EMAIL_CONFLICT` | 302 | Email đã gắn với một tài khoản Microsoft khác — quản trị viên phải gỡ liên kết cũ. |
| `SSO_FAILED` | 302 | Đăng nhập Microsoft thất bại (thiếu claim, sai tenant, đổi token lỗi). Trả về FE `/sso-complete?error=SSO_FAILED`, không phải JSON. |
| `SSO_STATE_EXPIRED` | 302 | Phiên đăng nhập Microsoft hết hạn hoặc state không khớp — bấm đăng nhập lại. |

## Ý tưởng

| Mã | HTTP | Nghĩa |
| --- | --- | --- |
| `FEASIBILITY_LAYER_ALREADY_DECIDED` | 409 | «Lớp này vừa được đánh giá bởi người khác» |
| `IMPLEMENTATION_PLAN_DOC_WRONG_STATUS` | 409 | «Chỉ đính kèm tài liệu Kế hoạch triển khai khi kế hoạch còn sửa được» |
| `NCPT_DEPT_NOT_FOUND` | 422 | «Không tìm thấy Ban NCPT&CĐS trong sơ đồ tổ chức» — xuất danh sách Ý tưởng chờ Ban NCPT&CĐS khi chưa có node `BAN_NCPT`. |
| `NCPT_PENDING_REPORT_EMPTY` | 422 | «Hiện không có Ý tưởng nào đang chờ người của Ban NCPT&CĐS xử lý» — xuất danh sách Ý tưởng chờ Ban NCPT&CĐS; FE hiện toast, không tải file. |
| `PROPOSAL_ACCESS_DENIED` | 403 | Ngoài phạm vi đọc/ghi hồ sơ này (hoặc endpoint phụ khi chỉ có mức `overview`). |
| `PROPOSAL_NOT_FOUND` | 404 | Không có Ý tưởng với id này — kể cả nháp của người khác (cố ý 404, không 403). |
| `PROPOSAL_NOT_OWNER` | 403 | «Chỉ người tạo ý tưởng mới có thể đính kèm tệp» |
| `PROPOSAL_NOT_SUBMITTED` | 403 | «Chỉ chỉnh sửa được tệp đính kèm khi ý tưởng chưa được tiếp nhận» |
| `PROPOSAL_NOT_YOUR_TURN` | 403 | Đúng vai trò nhưng chưa tới lượt (vd. lớp khả thi trước chưa xong) — FE khoá nút thay vì ẩn. |
| `PROPOSAL_STATE_ERROR` | 400 | Ý tưởng không ở trạng thái thao tác đòi. Guard chung trả `details.current_state` + `details.allowed_states`. |
| `REWARD_DECISION_UPLOAD_DENIED` | 403 | «Chỉ Thư ký Ban QTNL mới được upload chứng từ khen thưởng cấp Cơ sở» |
| `REWARD_DECISION_WRONG_STATUS` | 409 | «Chỉ upload chứng từ khen thưởng khi ý tưởng đã được công nhận cấp Cơ sở (kể cả sau khi đã mở đánh giá cấp TCT)» |
| `REWARD_REPORT_EMPTY` | 422 | «Không có hồ sơ đủ phiếu và đạt mức khớp bộ lọc đã chọn» — xuất Phụ lục đề xuất khen thưởng; FE hiện ngay trong hộp thoại xuất. |
| `SKCT_GENERATION_FAILED` | 409 | Hết dãy mã SKCT (đã tới 999) cho Lĩnh vực + năm. |
| `TCT_AWARD_DECISION_UPLOAD_DENIED` | 403 | «Chỉ Thư ký HĐ KHCN / admin mới được upload chứng từ trao giải thưởng cấp TCT» |
| `TCT_AWARD_DECISION_WRONG_STATUS` | 409 | Chỉ đính kèm chứng từ trao giải cấp TCT khi Ý tưởng ở `RECOGNIZED_SK_TCT` hoặc `AWARDED_TCT`. |
| `TCT_NOMINATION_UPLOAD_DENIED` | 403 | «Chỉ Thư ký HĐ SKCT của phạm vi ý tưởng (hoặc admin) mới được upload tờ trình đề cử TCT» |
| `TCT_NOMINATION_WRONG_STATUS` | 409 | «Chỉ upload tờ trình đề cử TCT khi ý tưởng ở trạng thái Công nhận SK cấp Cơ sở» |
| `TCT_REPLICATION_QUORUM_NOT_MET` | 409 | «Sáng kiến Loại B cần ít nhất 2/3 phiếu ra SK loại B đánh dấu «Tiềm năng nhân rộng đặc biệt» (hiện …/…) hoặc tờ trình đề cử của HĐ SKCT mới được xét cấp TCT» — thiếu CẢ hai lối. |

## Nhiệm vụ KHCN

| Mã | HTTP | Nghĩa |
| --- | --- | --- |
| `TASKPOSTAUDIT_NOT_FOUND` | 404 | Không có Phiếu hậu kiểm với id này (hoặc đã xoá mềm). |
| `TASKS_FLOW_DISABLED` | 403 | «Luồng Nhiệm vụ đang tạm đóng» — `TASKS_MENU_ENABLED=false`: mọi cửa ghi dưới `/tasks` bị chặn, đọc vẫn mở (KT-44). |
| `TASK_ADJUSTMENT_NOT_DRAFT` | 409 | «Không có đề nghị điều chỉnh ở trạng thái nháp» |
| `TASK_ADJUSTMENT_NOT_PENDING` | 409 | «Đề nghị không ở trạng thái chờ duyệt» |
| `TASK_ADJUSTMENT_NOT_PENDING_BPDM` | 409 | «Đề nghị không ở trạng thái chờ BPĐM duyệt» |
| `TASK_ADJUSTMENT_NOT_PENDING_NCTQ` | 409 | «Đề nghị không ở trạng thái chờ NCTQ duyệt» |
| `TASK_ADJUSTMENT_OPEN` | 409 | «Đã có một đề nghị điều chỉnh kế hoạch đang mở» |
| `TASK_ADVISORY_BAD_VERDICT` | 400 | «Kết luận soát xét không hợp lệ» |
| `TASK_ADVISORY_BODY_TOO_LONG` | 400 | «Nội dung tham mưu quá dài» |
| `TASK_ADVISORY_EMPTY_BODY` | 400 | «Nội dung tham mưu không được để trống» |
| `TASK_ADVISORY_GATE_CLOSED` | 403 | «Nhiệm vụ không ở cửa phê duyệt của người có thẩm quyền mà bạn phục vụ» |
| `TASK_APPRAISAL_INCOMPLETE` | 422 | FM07 còn thiếu tiêu chí bắt buộc — `message` nêu mục thiếu. |
| `TASK_APPRAISAL_LOCKED` | 409 | «Đang trong vòng đồng thuận — không sửa được FM07. Cần một uỷ viên từ chối để mở lại.» |
| `TASK_APPRAISAL_MISSING` | 422 | «Chưa có FM07 để mở đồng thuận» |
| `TASK_APPRAISAL_NOT_AB` | 409 | «Nhóm C không dùng vòng đồng thuận» |
| `TASK_APPRAISAL_NOT_C` | 409 | «Nhóm A/B chốt FM07 qua vòng đồng thuận» |
| `TASK_APPRAISAL_NOT_FINALIZED` | 409 | «FM07 chưa được chốt» |
| `TASK_APPRAISAL_NOT_OPEN` | 409 | «Chưa mở vòng đồng thuận» |
| `TASK_APPRAISAL_NOT_VOTER` | 403 | «Bạn không có phiếu cần quyết định cho FM07 này» |
| `TASK_APPRAISAL_NO_ATTACHMENT` | 422 | «Phải đính kèm ít nhất 1 tệp hồ sơ thẩm định trước khi nộp FM07» |
| `TASK_ASSIGNMENT_HEAD_CONFLICT` | 422 | «Trưởng Bộ phận chủ trì là người phê duyệt hồ sơ, không nhận thêm vai Thực hiện» |
| `TASK_ASSIGNMENT_LOCKED` | 409 | Phân công đã khoá theo bước hiện tại — `message` nêu lý do. |
| `TASK_ATTACHMENT_KIND_INVALID` | 422 | «Trước phân loại chỉ đính kèm hồ sơ (DOSSIER)» |
| `TASK_ATTACHMENT_KIND_ROLE` | 403 | «Vai trò của bạn không được đính kèm loại tệp này ở bước này» |
| `TASK_ATTACHMENT_NOT_LEAD_DEPT` | 403 | «Chỉ Trưởng/Thư ký Bộ phận chủ trì hoặc người Thực hiện được đính kèm ở bước này» |
| `TASK_ATTACHMENT_NOT_OWNER` | 403 | «Chỉ người tạo nhiệm vụ mới được đính kèm tệp» |
| `TASK_ATTACHMENT_WRONG_STATUS` | 403 | «Trạng thái hiện tại của nhiệm vụ không cho phép chỉnh sửa loại đính kèm này» |
| `TASK_AWARD_FORBIDDEN` | 403 | Không thuộc hội đồng chấm/kết luận Giải thưởng của Nhiệm vụ này. |
| `TASK_AWARD_INCOMPLETE` | 422 | «Thiếu nội dung / cam kết FM11» |
| `TASK_AWARD_NOT_ELIGIBLE_SCORE` | 422 | «Điểm trung bình …/100 không đủ điều kiện trao giải» |
| `TASK_AWARD_NOT_EVALUATOR` | 403 | «Bạn không có phiếu chấm» |
| `TASK_AWARD_NOT_READY` | 409 | «Chưa đủ quorum để chốt» |
| `TASK_AWARD_NO_COUNCIL` | 409 | Chưa có người chấm FM12: chưa thành lập Hội đồng Nhiệm vụ (nhóm A/B) hoặc BPĐM chưa có thành viên (nhóm C). |
| `TASK_AWARD_NO_FILE` | 422 | «Cần ≥1 minh chứng đính kèm (FM11)» |
| `TASK_AWARD_NO_ROUND` | 409 | «Chưa có vòng chấm» |
| `TASK_AWARD_NO_SCORE` | 409 | «Chưa có điểm FM12 để suy mức thưởng» |
| `TASK_AWARD_NO_TYPE` | 409 | «Chưa công nhận xếp loại giải» |
| `TASK_BPDM_NO_CHAIR` | 409 | «Bộ phận đầu mối chưa có Chủ tịch — liên hệ quản trị viên để gán ghế» |
| `TASK_CLASSIFICATION_MISSING` | 409 | «Nhiệm vụ chưa được phân loại — không xác định được cấp nghiệm thu» |
| `TASK_CLOSE_FORBIDDEN` | 403 | «Chỉ Bộ phận đầu mối được đóng Nhiệm vụ» |
| `TASK_CLOSE_WRONG_STATE` | 409 | «Chỉ đóng được Nhiệm vụ đã trao giải hoặc đã quyết định không đề xuất khen thưởng» |
| `TASK_CLOSURE_FORBIDDEN` | 403 | «Chỉ Bộ phận đầu mối hoặc Trưởng/Thư ký Bộ phận chủ trì được ghi nhận hồ sơ kết thúc» |
| `TASK_CLOSURE_INCOMPLETE` | 422 | «Chưa thể đóng Nhiệm vụ — còn thiếu: …» |
| `TASK_CODE_ALREADY_ISSUED` | 409 | «Nhiệm vụ đã có mã … — không đổi được Nhóm ngành» |
| `TASK_CODE_GENERATION_FAILED` | 409 | «Đã đạt giới hạn mã Nhiệm vụ cho …/…» |
| `TASK_COUNCIL_ADMIN_ONLY` | 403 | «Chỉ quản trị viên sửa trực tiếp hội đồng» |
| `TASK_COUNCIL_ALREADY_APPROVED` | 409 | «Hội đồng đã được Chủ tịch Bộ phận đầu mối duyệt — không trình lại được (quản trị viên sửa thành viên trực tiếp nếu cần)» |
| `TASK_COUNCIL_BAD_STATE` | 409 | «Chỉ thành lập hội đồng ở bước Thành lập Hội đồng NV» |
| `TASK_COUNCIL_CONFLICT_OF_INTEREST` | 422 | «Khóa chọn theo Điều 18 QC KHCN-ĐMST (xung đột lợi ích): …» |
| `TASK_COUNCIL_LOCKED` | 409 | «Vòng đồng thuận FM07 đã mở — chỉ admin sửa hội đồng» |
| `TASK_COUNCIL_MULTIPLE_CHAIR` | 409 | «HĐ Nhiệm vụ có nhiều hơn một Chủ tịch đang hoạt động» |
| `TASK_COUNCIL_NOT_PENDING` | 409 | «Không có danh sách hội đồng đang chờ duyệt» |
| `TASK_COUNCIL_NOT_REQUIRED` | 409 | «Nhiệm vụ nhóm C không cần Hội đồng Nhiệm vụ» |
| `TASK_COUNCIL_NO_CHAIR` | 409 | «HĐ Nhiệm vụ chưa có Chủ tịch đang hoạt động» |
| `TASK_COUNCIL_NO_MEMBER` | 409 | «HĐ Nhiệm vụ chưa có uỷ viên đang hoạt động» |
| `TASK_DOSSIER_INCOMPLETE` | 422 | «Chưa có hồ sơ để nộp» |
| `TASK_DOSSIER_NOT_ASSIGNED` | 409 | «Trưởng/Thư ký Bộ phận chủ trì cần phân công người lập hồ sơ trước» |
| `TASK_DOSSIER_STAGE_LOCKED` | 409 | «Hồ sơ đang ở bước kiểm tra/phê duyệt — không sửa được» |
| `TASK_DOSSIER_USE_REVIEW_FLOW` | 409 | «Nộp hồ sơ qua bước Phê duyệt của vòng kiểm tra (spec §2.2)» |
| `TASK_DRAFT_MISSING` | 409 | «Bản nháp điều chỉnh không tồn tại» |
| `TASK_INCOMPLETE` | 422 | «Nhiệm vụ thiếu Kinh phí/Nhóm ngành» |
| `TASK_NCTQ_UNRESOLVED` | 409 | «Chưa xác định được Người có thẩm quyền (NCTQ) đã duyệt giao Nhiệm vụ» |
| `TASK_NOT_ACCEPTANCE` | 409 | «Chỉ chuyển Hậu kiểm khi đang ở bước Nghiệm thu» |
| `TASK_NOT_APPRAISER` | 403 | «Chỉ Bộ phận đầu mối mới được lập FM07 cho nhóm C» |
| `TASK_NOT_APPROVER` | 403 | «Bạn không phải người được chọn để duyệt» |
| `TASK_NOT_ASSIGNMENT_AUTHORITY` | 403 | «Bạn không phải người được giao quyết định» |
| `TASK_NOT_BPDM` | 403 | «Nhóm C: chỉ Bộ phận đầu mối mới được chuyển Hậu kiểm» |
| `TASK_NOT_BPDM_CHAIR` | 403 | «Chỉ Chủ tịch Bộ phận đầu mối được duyệt Hội đồng Nhiệm vụ» |
| `TASK_NOT_BPDM_SECRETARY` | 403 | «Chỉ Thư ký Bộ phận đầu mối được trình danh sách Hội đồng» |
| `TASK_NOT_CLOSURE_PHASE` | 409 | «Chỉ ghi nhận thông tin từ bước Hậu kiểm trở đi» |
| `TASK_NOT_DOSSIER_CHECKER` | 403 | «Chỉ người Kiểm tra được thao tác» |
| `TASK_NOT_DOSSIER_EXECUTOR` | 403 | «Chỉ người Thực hiện được soạn hồ sơ» |
| `TASK_NOT_DRAFT` | 400 | «Nhiệm vụ này đã được nộp» |
| `TASK_NOT_FOUND` | 404 | «Không tìm thấy Nhiệm vụ» |
| `TASK_NOT_IMPLEMENTING` | 409 | «Chỉ điều chỉnh kế hoạch khi Nhiệm vụ đang triển khai» |
| `TASK_NOT_LEAD_DEPT` | 403 | «Chỉ người Thực hiện/Bộ phận chủ trì được thu hồi» |
| `TASK_NOT_LEAD_HEAD` | 403 | «Chỉ Trưởng Bộ phận chủ trì được phê duyệt hồ sơ» |
| `TASK_NOT_NCTQ` | 403 | «Chỉ Người có thẩm quyền đã duyệt giao mới được duyệt điều chỉnh» |
| `TASK_NOT_NV_SECRETARY` | 403 | «Nhóm A/B: chỉ Thư ký Hội đồng Nhiệm vụ mới được chuyển Hậu kiểm» |
| `TASK_NOT_OWNER` | 403 | «Chỉ người tạo nhiệm vụ mới có thể chỉnh sửa ảnh minh hoạ» |
| `TASK_NOT_PLAN_EXECUTOR` | 403 | «Chỉ người Thực hiện được soạn/nộp kế hoạch» |
| `TASK_NOT_POST_AUDIT` | 409 | «Chỉ điền Hậu kiểm khi đang ở bước Hậu kiểm» |
| `TASK_NOT_SUBMITTED` | 403 | «Chỉ chỉnh sửa được ảnh minh hoạ khi nhiệm vụ chưa được duyệt» |
| `TASK_NOT_VOTER` | 403 | «Bạn không nằm trong danh sách cần đồng thuận hoặc đã quyết định» |
| `TASK_NO_ADJUSTMENT` | 409 | «Không có đề nghị điều chỉnh đang mở» |
| `TASK_NO_CONTRACT` | 422 | «Cần đính kèm ít nhất 1 hợp đồng đã ký» |
| `TASK_NO_DRAFT_ADJUSTMENT` | 409 | «Đang triển khai: chỉ sửa kế hoạch qua đề nghị điều chỉnh (bản nháp)» |
| `TASK_NO_PLAN` | 409 | «Chưa có kế hoạch hiện hành để điều chỉnh» |
| `TASK_PLAN_NOT_ASSIGNED` | 409 | «Trưởng/Thư ký Bộ phận chủ trì cần phân công người lập kế hoạch trước» |
| `TASK_REPORT_INCOMPLETE` | 422 | «Báo cáo FM09 còn thiếu: …» |
| `TASK_REPORT_NOT_HEAD_PENDING` | 409 | «Báo cáo chưa ở bước chờ Trưởng Ban duyệt» |
| `TASK_STATE_ERROR` | 409 | Nhiệm vụ không ở trạng thái thao tác đòi; `details.current_state` + `details.allowed_states` (mọi chỗ raise đi qua guard chung `enforce_task_status`). |
| `TASK_TEAM_COUNCIL_CONFLICT` | 422 | Điều 18 QC: thành viên Hội đồng Nhiệm vụ không được vào đội triển khai — `message` nêu tên. |

## Hội đồng và kỳ họp

| Mã | HTTP | Nghĩa |
| --- | --- | --- |
| `COUNCILMEETING_NOT_FOUND` | 404 | Không có Kỳ họp hội đồng với id này (hoặc đã xoá mềm). |
| `COUNCIL_ALREADY_EXISTS` | 409 | «Phạm vi này đã có hội đồng đang hoạt động» |
| `COUNCIL_MEMBER_NOT_FOUND` | 404 | Không có Thành viên hội đồng với id này (hoặc đã xoá mềm). |
| `COUNCIL_NOT_FOUND` | 404 | Không có Hội đồng với id này (hoặc đã xoá mềm). |
| `MEETING_ALREADY_INVITED` | 409 | «Kỳ họp đã gửi thư mời» |
| `MEETING_CLOSED` | 409 | «Kỳ họp đã đóng, không thể sửa» |
| `MEETING_NOT_DRAFT` | 409 | «Chỉ sửa được kỳ họp ở trạng thái nháp» |
| `MEETING_NOT_INVITED` | 409 | «Cần gửi thư mời trước khi điểm danh» |
| `MEETING_NO_COUNCIL` | 409 | «Chưa cấu hình Hội đồng cho phạm vi/cấp này» |
| `MEETING_NO_INVITEES` | 409 | «Cần ít nhất 1 thành viên được mời» |
| `SCOPE_NOT_FOUND` | 404 | Không có Phạm vi với id này (hoặc đã xoá mềm). |

## Tổ chức, người dùng, phân quyền, cấu hình

| Mã | HTTP | Nghĩa |
| --- | --- | --- |
| `DEPARTMENT_CODE_EXISTS` | 409 | «Mã «…» đã được dùng cho …. Chọn mã khác.» |
| `DEPARTMENT_DEPUTY_EXISTS` | 409 | «Người này đã giữ ghế phụ đó» |
| `DEPARTMENT_DEPUTY_NOT_FOUND` | 404 | Không có Ghế phụ của Bộ phận với id này (hoặc đã xoá mềm). |
| `DEPARTMENT_LEADER_INVALID` | 422 | Người được chọn làm Trưởng/Phó Bộ phận không hợp lệ (không thuộc Bộ phận, đã khoá…). |
| `DEPARTMENT_NOT_FOUND` | 404 | Không có Bộ phận với id này (hoặc đã xoá mềm). |
| `DEPARTMENT_NOT_MUTABLE` | 400 | «Chỉ Ban chức năng và Phòng nghiệp vụ được chỉnh sửa tại màn này» |
| `DEPARTMENT_SECRETARY_INVALID` | 422 | Người được chọn làm Thư ký Bộ phận không hợp lệ. |
| `DEPARTMENT_SECRETARY_SEAT_NOT_ALLOWED` | 400 | «Chỉ Ban chức năng và Đơn vị có ghế Thư ký» |
| `DOMAIN_NOT_FOUND` | 404 | Không có Lĩnh vực với id này (hoặc đã xoá mềm). |
| `GROUP_ALREADY_MEMBER` | 409 | «Người này đã có trong nhóm» |
| `GROUP_MEMBER_NOT_FOUND` | 404 | Không có Thành viên của nhóm với id này (hoặc đã xoá mềm). |
| `GROUP_NOT_FOUND` | 404 | Không có Nhóm (node sơ đồ tổ chức) với id này (hoặc đã xoá mềm). |
| `GROUP_ROLE_TAKEN` | 409 | «Vai trò này chỉ một người giữ — gỡ người cũ trước khi xếp người mới» |
| `GUEST_HAS_ASSIGNMENTS` | 422 | Không đổi người này thành Khách được: còn giữ ghế vai trò nhóm, tư cách theo hồ sơ, phân công, đội triển khai Nhiệm vụ hoặc hồ sơ do họ tạo. |
| `GUEST_NOT_ASSIGNABLE` | 422 | Tài khoản Khách chỉ được làm đồng tác giả hoặc thành viên đội triển khai Ý tưởng — không xếp vào ghế/hồ sơ khác. |
| `GUEST_ROLE_EXCLUSIVE` | 422 | Vai trò Khách phải đứng riêng, không kiêm vai trò khác. |
| `ROLE_CODE_EXISTS` | 409 | «Mã vai trò «…» đã tồn tại. Chọn mã khác.» |
| `ROLE_IN_USE` | 409 | «Còn … người dùng đang giữ vai trò này.» |
| `ROLE_NOT_FOUND` | 404 | Không có Vai trò với id này (hoặc đã xoá mềm). |
| `SLA_FLOW_INVALID` | 422 | «Luồng không hợp lệ: …» |
| `SLA_RECIPIENTS_EMPTY` | 422 | «Bước phải có ít nhất một người nhận: …» |
| `SLA_SEAT_INVALID` | 422 | Ghế người nhận nhắc SLA không hợp lệ cho bước — `message` nêu bước và lý do. |
| `SLA_STEP_NOT_ELIGIBLE` | 422 | «Bước không có định mức SLA: …» |
| `USER_EMAIL_EXISTS` | 409 | «Email này đã được dùng cho một tài khoản khác. Dùng email khác.» |
| `USER_NOT_FOUND` | 404 | Không có Người dùng với id/email này. |
| `USER_NOT_PENDING` | 409 | «Tài khoản không ở trạng thái chờ duyệt» |
| `USER_SECRETARY_NOT_FOUND` | 404 | Không có Thư ký riêng của người dùng với id này (hoặc đã xoá mềm). |

## Tệp đính kèm và kho tệp

| Mã | HTTP | Nghĩa |
| --- | --- | --- |
| `ATTACHMENT_IMPORT_KIND_ADMIN_ONLY` | 403 | «Tệp nạp từ lịch sử — chỉ quản trị viên mới xoá được» |
| `ATTACHMENT_INSERT_FAILED` | 500 | Ghi bản ghi tệp vào DB thất bại sau khi đã tải lên kho — tải lại. |
| `ATTACHMENT_MODIFIED` | 409 | «File đã bị thay đổi sau khi xác nhận — liên hệ quản trị viên.» |
| `ATTACHMENT_NOT_FOUND` | 404 | Không có Tệp đính kèm của Ý tưởng với id này (hoặc đã xoá mềm). |
| `ATTACHMENT_PATH_RETIRED` | 409 | «Tệp này đã bị xoá — hãy tải lên lại từ đầu.» |
| `INVALID_FILE_SIZE` | 400 | Tệp vượt trần dung lượng — `message` nêu số MB. |
| `INVALID_MIME_TYPE` | 400 | «Loại tệp không được hỗ trợ» |
| `MEETINGATTACHMENT_NOT_FOUND` | 404 | Không có Tệp của kỳ họp với id này (hoặc đã xoá mềm). |
| `MEETING_ATTACHMENT_INSERT_FAILED` | 500 | Như `ATTACHMENT_INSERT_FAILED`, cho tệp của kỳ họp. |
| `STORAGE_ERROR` | 502 | Kho tệp (MinIO) trả lỗi. |
| `STORAGE_FILE_NOT_FOUND` | 404 | Object không còn trên kho tệp (tải lên dở, hoặc đã bị dọn). |
| `STORAGE_PATH_INVALID` | 400 | «Đường dẫn lưu trữ không hợp lệ» |
| `STORAGE_SIGN_FAILED` | 502 | Không tạo được URL ký để tải tệp xuống. |
| `STORAGE_TIMEOUT` | 502 | Kho tệp không trả lời kịp. |
| `SYSTEMISSUEATTACHMENT_NOT_FOUND` | 404 | Không có Tệp của phản ánh với id này (hoặc đã xoá mềm). |
| `SYSTEM_ISSUE_ATTACHMENT_INSERT_FAILED` | 500 | Như `ATTACHMENT_INSERT_FAILED`, cho tệp của phản ánh. |
| `TASKATTACHMENT_NOT_FOUND` | 404 | Không có Tệp của Nhiệm vụ với id này (hoặc đã xoá mềm). |
| `TASK_ATTACHMENT_INSERT_FAILED` | 500 | Như `ATTACHMENT_INSERT_FAILED`, cho tệp của Nhiệm vụ. |
| `TOO_MANY_ATTACHMENTS` | 400 | Đã đủ số tệp tối đa của hồ sơ — `message` nêu trần. |

## Thông báo, bình luận, phản ánh, báo lỗi client

| Mã | HTTP | Nghĩa |
| --- | --- | --- |
| `COMMENT_NOT_FOUND` | 404 | Không có Bình luận với id này (hoặc đã xoá mềm). |
| `INVALID_CURSOR` | 400 | «Cursor không hợp lệ» |
| `INVALID_JSON` | 400 | «Báo cáo lỗi không phải JSON hợp lệ.» |
| `NOTIFICATION_NOT_FOUND` | 404 | Không có Thông báo với id này (hoặc đã xoá mềm). |
| `PAYLOAD_TOO_LARGE` | 413 | «Báo cáo lỗi vượt quá … KB.» |
| `SYSTEMISSUE_NOT_FOUND` | 404 | Không có Phản ánh hệ thống với id này (hoặc đã xoá mềm). |
| `SYSTEM_ISSUE_RESOLVED` | 409 | «Phản ánh đã xử lý xong — không đính kèm thêm được» |
