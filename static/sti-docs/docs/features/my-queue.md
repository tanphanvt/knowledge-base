# «Chờ tôi xử lý» — hàng đợi đến lượt chính mình

> Phạm vi: **luồng Ý tưởng**. Mục con ngay dưới «Ý tưởng» ở sidebar, trỏ `/proposals/cho-toi`,
> kèm badge số việc. Nguồn dữ liệu là bộ lọc `GET /proposals?assigned_to_me=true` — cũng là nguồn
> của khối «Việc cần làm» ở Tổng quan (`ActionCenterService._review_group`).

---

## 1. Luật

Hồ sơ chỉ nằm trong hàng đợi khi **đang đến lượt chính actor** ở một trong hai loại việc:

1. **Đánh giá khả thi** — đúng lớp hiện tại của mình.
2. **Chấm điểm hội đồng** cấp Cơ sở / cấp TCT — phiếu của mình (hoặc phiếu chấm hộ lãnh đạo) chưa nộp.

Ba điều cấm (vi phạm là hỏng dù chạy được):

- Hồ sơ hiện ra mà bấm vào **không thao tác được** — badge mất niềm tin.
- Hàng đợi và cửa ghi phiếu dùng **hai luật khác nhau** để quyết «lượt của ai».
- Số trên badge khác số dòng danh sách (cùng WHERE nên khớp theo cấu trúc: badge =
  `GET /proposals?assigned_to_me=true&per_page=1` → `meta.total`, không có endpoint đếm riêng).

## 2. Bảng ghế → nhánh

`ProposalService.build_assigned_to_me_conditions` (mỗi nhánh OR; giữ nhiều ghế thì hợp lại):

| Ghế / tư cách | Nhánh |
| --- | --- |
| Đánh giá khả thi | Đúng lớp hiện tại của mình (`my_turn_clause`, cùng luật cửa ghi phiếu `_authorize_layer_key`) |
| Chấm điểm CS / TCT | `CS_`/`TCT_EVALUATING` ∧ được phân công cấp đó ∧ chưa nộp phiếu ở vòng mới nhất — phân công tự là cổng, Chủ tịch/PCT cũng vào |
| Chấm hộ lãnh đạo | Phiếu lãnh đạo chưa nộp (`_proxy_card_clause`) |
| Lãnh đạo BPCT (Trưởng/Phó Ban, Đơn vị) | `REPORT_LEAD_REVIEWING` ∧ `lead_department_id` là Bộ phận của ghế (không cây con) ∧ (ghế Trưởng, HOẶC ghế Phó KHÔNG thuộc phía tác giả — `author_side_clause`) |
| Thư ký HĐ SKCT | `REPORT_SECRETARY_REVIEWING` ∧ scope ghế (chờ mở vòng) |
| Thư ký HĐ KHCN | `RECOGNIZED_SK_CS` ∧ `recognition_type = SK_CS` (chờ đề cử lên TCT) |
| Admin | **Không có hàng đợi tổng** |

Hai dòng Thư ký là việc điều phối chờ đúng họ; vòng đang chấm là việc của người chấm nên
`CS_EVALUATING`/`TCT_EVALUATING` không còn nằm ở nhánh Thư ký. Sàn admin là quyền THAO TÁC, không
phải hàng đợi cả hệ thống: admin chỉ thấy việc theo ghế/phân công của chính mình. Nhánh chấm điểm
áp cho mọi actor, nên hàm luôn trả biểu thức (caller vẫn giữ nhánh `None`).

## 3. Nhánh khả thi và chấm hộ OR NGOÀI `read_clause`

Các nhánh còn lại AND phạm vi đọc (`read_clause`) — giữ nguyên chú thích ở code, vì
`action_center_service._review_group` không tự áp scope; gỡ là rò hồ sơ chéo đơn vị.

Riêng **nhánh khả thi và nhánh chấm hộ OR ngoài vế AND đó**: `read_clause` chỉ phủ ghế Bộ phận qua
`department_id`/`lead_department_id` (Thư ký/Trưởng Ban **phối hợp** lọt ra) và cố ý không phủ thư
ký riêng — AND vào là hàng chờ của họ rỗng một cách im lặng. Hai nhánh này tự là cổng (đúng lượt
mình mới ghi được phiếu) nên không rò. ĐỪNG nới `read_clause` để chữa việc này: nới là mọi con số
«của tôi» ở dashboard phình theo.

## 4. `my_turn_clause` — một luật cho hàng đợi và cửa ghi

`FeasibilityEvaluationService.my_turn_clause(db, actor)` (WHERE, `None` = chắc chắn rỗng) và
`is_my_turn(db, actor, proposal)` (một hồ sơ) dựng từ **cùng** helper với
`_authorize_layer_key`, không chép luật. Hình dạng:

- **Lớp 1** (`hdsk`): `SUBMITTED` ∧ không `FAST_TRACK_CS` ∧ `scope_id` thuộc các ghế Thư ký HĐ SKCT
  của actor. Hồ sơ chưa có Bộ phận chủ trì vẫn tính (chọn Bộ phận chủ trì là một phần việc Lớp 1).
- **Lớp ≥2**: `FEASIBILITY_REVIEWING` ∧ tồn tại phiếu `pending` ở **vòng mới nhất** tại
  `feasibility_current_layer`, khớp lớp hub (Trưởng Bộ phận hub), lớp Trưởng (Trưởng Bộ phận của
  `department_id`) hoặc lớp Thư ký (ghế Thư ký thuộc cây Bộ phận, hoặc Trưởng khi chưa có Thư ký —
  fallback «Trưởng chấm thay»).
- Không dùng `expected_evaluator_id` (ảnh chụp lúc sinh lớp; luật thật resolve runtime).

Chốt chặn chống hai luật trôi nhau: `backend/tests/test_feasibility_my_turn.py::
test_clause_matches_write_gate` — mọi cặp (user, hồ sơ): trong hàng đợi **khi và chỉ khi** cửa ghi
cho qua (loại admin, vì admin floor qua mọi cửa nhưng cố ý không có hàng đợi tổng).

## 5. Mở được hồ sơ khi đến lượt

Vế «đang đến lượt» (`is_my_turn`) là một grant ĐỌC, nằm ở **luật đọc**
`proposal_visibility.can_view_proposal` (sau nhánh chấm hộ, cùng khuôn) và twin SQL
`visibility_condition`. Nhờ vậy các endpoint phụ gác bằng luật đọc — tệp, lịch sử, bình luận — mở
cùng lúc với trang chi tiết; `record_access.detail_access` giữ một vế y hệt để trả
`access_level = full` (nó gọi `can_view`, không gọi `can_view_proposal`). Trước đây Thư ký/Trưởng
Ban phối hợp chỉ nhận `overview` rồi, khi đã có `full`, vẫn 403 ở các tab phụ. Hết lượt thì đóng lại
như cũ. Không đụng `read_clause`. `can_view_proposal_bulk` (chỉ nuôi gợi ý autocomplete @mention,
số query cố định) cố ý không có vế này; kiểm mention lúc gửi đi per-user nên vẫn đúng.

**Cờ CTA cho FE:** `GET /proposals/{id}` (mức `full`) trả `viewer_feasibility_turn = is_my_turn`.
`canEvaluateLayer` dùng cờ này cho lớp ≥2 thay vì so `expected_evaluator_id` — ảnh chụp một người lúc
sinh lớp, sai khi Bộ phận có Thư ký phụ hoặc đổi người giữa vòng. Lớp 1 vẫn đọc
`viewer_is_scope_secretary`; sàn admin FE tự cộng.

**Giới hạn đã biết:** hàng đợi không xét ô `proposals:submit_feasibility_evaluation`. Nếu admin gỡ ô
đó khỏi một vai trò nhóm, hồ sơ vẫn nằm trong hàng đợi nhưng nộp phiếu 403 (FE ẩn nút vì đọc ô).

## 6. Frontend

- Route `/proposals/cho-toi` = `ProposalListPage mode="my-queue"` (`assigned_to_me` cố định; route
  riêng để `NavLink` tô đúng mục con). Mục cha «Ý tưởng» không sáng khi đang ở route này.
- `useMyQueueCount()` đọc `meta.total` ở trên; key `proposalKeys.myQueueCount()` nằm **dưới
  `lists()`** nên mọi mutation workflow vốn invalidate danh sách làm mới luôn; thêm SSE thông báo và
  focus cửa sổ. Đường dẫn gom ở `MY_QUEUE_PATH`.
- Sidebar và `MobileMoreSheet` (cùng nguồn `visibleNavItems`) hiện mục con kèm badge khi > 0.
  **Persona `admin` không có mục** (và không gọi query đếm); route vẫn mở nếu gõ tay.

## 7. Ngoài phạm vi

Việc khen thưởng, việc của chủ hồ sơ (bổ sung báo cáo, nộp KH, đồng thuận), Nhiệm vụ KHCN, kỳ
họp; cột «việc gì đang chờ» trên từng dòng; trang `/intake` («Chờ thẩm định») giữ nguyên.

## 8. Nguồn chân lý

- [`proposal_service.py`](../../backend/app/services/proposal_service.py) — `build_assigned_to_me_conditions`
- [`feasibility_evaluation_service.py`](../../backend/app/services/feasibility_evaluation_service.py) — `my_turn_clause`, `is_my_turn`
- [`record_access.py`](../../backend/app/services/record_access.py) — `detail_access`
- [`proposal_visibility.py`](../../backend/app/services/proposal_visibility.py) — `can_view_proposal`, `visibility_condition`
- Test: `test_feasibility_my_turn.py` · `test_proposals_list_filters.py`
- Liên quan: [feasibility-layers.md](feasibility-layers.md) · [persona-dashboard.md](persona-dashboard.md)
