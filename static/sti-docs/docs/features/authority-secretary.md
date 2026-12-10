# Thư ký riêng của Người có thẩm quyền (NCTQ)

> Ngày cập nhật: 2026-11-04 (thêm quyền chấm hộ lãnh đạo ở Hội đồng — §5a)
> Phạm vi: luồng **Nhiệm vụ KHCN** (soát xét) và việc **chấm hộ** phiếu Hội đồng Ý tưởng (§5a). State machine + 3 cửa phê duyệt NCTQ là của [khcn-task-workflow.md](khcn-task-workflow.md) — file này đi sâu vào quan hệ thư ký, vòng đời role, và luật ghi ý kiến tham mưu.

---

## 1. Bài toán

Tổng Giám đốc và Phó Tổng Giám đốc phải ký ở 3 cửa của luồng Nhiệm vụ KHCN. Trong thực tế, người đọc hồ sơ trước và tóm tắt cho sếp là **thư ký riêng** của họ — nhưng hệ thống trước 2026-08-06 không có chỗ nào cho việc đó. Ý kiến soát xét hoặc nằm ngoài hệ thống (email, tin nhắn), hoặc bị nhét vào ô thảo luận chung.

Tính năng này đưa việc đó vào hệ thống với **một ràng buộc cứng**: soát xét **không phải** ký thay. Ý kiến tham mưu **không chặn** NCTQ ký, **không** đổi trạng thái, **không** sinh dòng lịch sử.

**Ngoại lệ duy nhất (2026-11-04):** quy chế cho phép thư ký nhập điểm thay lãnh đạo ở Hội đồng SKCT và HĐ KHCN, nên riêng việc **nộp phiếu chấm điểm** được chuyển cho thư ký (§5a). Ba cửa ký ở luồng Nhiệm vụ vẫn không ký thay được. Lý do: [ADR-0021](../adr/0021-thu-ky-cham-ho-lanh-dao.md).

## 2. Đừng nhầm với Thư ký Bộ phận

Hệ thống có **hai** khái niệm "thư ký" hoàn toàn khác nhau:

| | **Thư ký riêng của NCTQ** (file này) | **Thư ký Bộ phận** |
| --- | --- | --- |
| Lưu ở | `user_group_roles` dưới nhóm `AUTHORITY_AIDE` — **mỗi NCTQ một nhóm** | `user_group_roles` dưới chính nhóm Bộ phận |
| Gắn với | Một **con người** (TGĐ/PTGĐ), qua `groups.authority_user_id` | Một **bộ phận** |
| Vai trò | `AUTHORITY_AIDE/SECRETARY`, neo `authority` (theo **sếp**) | `FUNCTIONAL_DEPT`/`SUBSIDIARY` + `SECRETARY`, neo `dept` |
| Cửa ghi | Node **Ban TGĐ** ở `/admin/groups`, ngay trên dòng người được phục vụ | Chính node Bộ phận ở `/admin/groups` |
| Dùng ở | 3 cửa phê duyệt NCTQ, luồng Nhiệm vụ KHCN | Lớp Thư ký của vòng đánh giá khả thi, luồng Ý tưởng |
| Tài liệu | file này | [feasibility-layers.md §6.2](feasibility-layers.md) |

Một người có thể giữ cả hai; chúng không biết đến nhau.

## 3. Mô hình quan hệ

v7 KHÔNG có bảng nối riêng. Quan hệ N–N (1 sếp nhiều thư ký · 1 thư ký phục vụ nhiều sếp)
nằm ngay trong hai bảng tư cách chung:

```text
groups            group_type_code='AUTHORITY_AIDE' · authority_user_id → users   ← MỘT nhóm cho MỖI sếp
  └── user_group_roles  (user_id = thư ký, role = SECRETARY)                      ← các thư ký của sếp đó
```

- **Cặp** ở `user_group_roles`; **điều kiện** ở `groups.is_active`. Hai việc tách hai chỗ vì
  điều kiện nằm ở SẾP chứ không ở cặp.
- `groups.is_active` do [`group_member_service.refresh_authority_aides`](../../backend/app/services/group_member_service.py)
  bật/tắt theo roster Ban TGĐ. Mọi đường đọc tư cách đều lọc cờ này → nhóm tắt = vai trò
  chết ở mọi cửa, danh bạ thì vẫn hiện.
- Đọc danh bạ **cố ý không** dùng `membership_select` (hàm đó lọc `groups.is_active`): lọc ở
  đó thì một lần sếp rời Ban TGĐ là danh bạ tự xoá trắng — mất dữ liệu mà không lỗi.

**Quan hệ lưu cho MỌI user, nhưng vai trò chỉ hiệu lực khi sếp đang ở Ban TGĐ.** Gán thư ký cho một người không thuộc `EXEC_BOARD` là hợp lệ — chỉ là một mục danh bạ, không kèm quyền nào.

## 4. Vòng đời vai trò `AUTHORITY_AIDE/SECRETARY` — hàm của tư cách sếp, không cấp/thu

Không có role nào để cấp hay thu bằng tay. Vai trò sống đúng chừng nào nhóm `AUTHORITY_AIDE`
của sếp còn `is_active`, và cờ đó là **hàm của roster Ban TGĐ + trạng thái tài khoản sếp**
(còn giữ vai trò `EXEC_BOARD`, `is_active`, chưa xoá mềm).

```text
            assign(sếp, thư ký)          sếp còn ở Ban TGĐ, active, chưa xoá?
  admin ──────────────────────────►  ──────── có ────► groups.is_active = true → vai trò hiệu lực
                                            │
                                          không ────► chỉ lưu danh bạ, nhóm TẮT → không quyền

  unassign / sếp rời Ban TGĐ / sếp bị tắt / sếp bị xoá mềm
        └──► refresh_authority_aides tắt nhóm NGAY + _logout_secretaries_of(thư ký)
                 └── còn phục vụ NCTQ tại nhiệm khác? → GIỮ phiên
                 └── không còn ai                    → revoke_all_user_tokens
```

| Hàm | Gọi khi |
| --- | --- |
| `assign` / `unassign` | Admin thao tác ở node **Ban TGĐ** (`/admin/groups`) — xem §9 |
| `group_member_service.set_authority_aides` | Cửa ghi tư cách; nhận **trọn bản đồ** `{sếp: {thư ký}}` chứ không từng cặp, vì điều kiện nằm ở sếp nên một thay đổi ở Ban TGĐ chạm nhiều nhóm cùng lúc |
| `group_member_service.refresh_authority_aides` | Sau **MỌI** thay đổi roster Ban TGĐ, không chỉ khi đụng danh bạ |
| `sync_role_for_authority` | `user_service.update_user` — khi vai trò/`is_active` của sếp đổi. Việc còn lại chỉ là ĐĂNG XUẤT thư ký vừa mất tư cách (token cũ mang quyền cũ) |
| `revoke_roles_for_authority` | `user_service.delete_user` — sếp vừa bị **xoá mềm**. Không dùng `sync_*` được vì `_get_active_user` lọc `deleted_at IS NULL` nên sẽ ném `NotFoundError` ngay trên chính người vừa xoá |

Điều kiện `is_active` không thừa: tắt tài khoản sếp **không** đụng vai trò của sếp, mà vai trò thư ký lại mở read-scope toàn bộ Nhiệm vụ — bỏ sót là để token cũ sống thêm 15′. Vì roster không tự dọn khi khoá tài khoản (cố ý — khoá ≠ mất vai trò), vế "người" phải nằm trong `refresh_authority_aides`.

`_is_authority()` kiểm **ba** điều kiện: `is_active` **và** `deleted_at IS NULL` **và** còn ở `EXEC_BOARD` — khớp từng điều kiện của `refresh_authority_aides`. Lệch một điều kiện là service tưởng thư ký còn tư cách (không đăng xuất) trong khi nhóm đã tắt, hoặc ngược lại.

**Gán lại đúng cặp đã có là hợp lệ** (idempotent): cửa ghi nhận trạng thái mong muốn, không nhận lệnh.

## 5. Quyền của vai trò `AUTHORITY_AIDE/SECRETARY`

Vai trò cấp **ba** ô ([`core/authz/grants.py`](../../backend/app/core/authz/grants.py) `GROUP_ROLE_GRANT_DEFAULTS`): `tasks:advise`, và từ 2026-11-04 hai ô chấm hộ `cs_evaluations:proxy_submit` · `tct_evaluations:proxy_submit` (§5a) (+ `users:read_department` để tra người). Phần còn lại của bảng dưới đây là quyền **NỀN** (`BASELINE_GRANTS`) mà mọi tài khoản active đều có — liệt kê để thấy bộ quyền hiệu lực, KHÔNG phải ô của vai trò này:

| Resource | Actions |
| --- | --- |
| `tasks` | `read`, **`advise`** |
| `comments` | `read`, `create`, `update_own`, `delete_own` |
| `attachments` | `read` |
| `users` | `read`, `read_department` |
| `departments` | `read` |
| `notifications` | `read`, `update` |
| `dashboard` | `read` |

**Không có action quyết định ở luồng Nhiệm vụ.** Không `approve_*`, không `classify`, không `review_plan_adjustment`. Quyền nhập điểm thay lãnh đạo ở Hội đồng là ngoại lệ có phạm vi riêng, xem §5a.

Loại nhóm này nằm trong `TASK_ALL_BODIES` ([`core/read_scope.py`](../../backend/app/core/read_scope.py)) → read-scope Nhiệm vụ là toàn bộ. Thư ký phải đọc được mọi hồ sơ để soát xét trước khi sếp ký; và vai trò neo `authority` nên chỉ ghi được ý kiến ở hồ sơ mà **sếp của chính mình** đang giữ lượt (§6).

Vai trò này **không** đụng gì tới `read_clause` và phạm vi thống kê của luồng Ý tưởng; nhánh đọc của việc chấm hộ (§5a) nằm ở luật đọc chi tiết.

## 5a. Chấm hộ lãnh đạo ở Hội đồng

Thư ký nộp phiếu chấm cấp Cơ sở (HĐ SKCT) hoặc cấp TCT (HĐ KHCN) thay lãnh đạo mình phục vụ, bằng **tài khoản của chính mình**. Điểm tính là của lãnh đạo (`evaluator_id` = lãnh đạo, `submitted_by_id` = thư ký). Chi tiết endpoint và mã lỗi: [council-scoring.md §3.3](council-scoring.md).

**Cặp chấm hộ hợp lệ** `(thư ký S, lãnh đạo L)` ở cấp `C` ([`services/_proxy_scoring.py`](../../backend/app/services/_proxy_scoring.py)) khi đủ ba điều: ô `{cs,tct}_evaluations:proxy_submit` của `AUTHORITY_AIDE/SECRETARY` đang bật; `L` còn là sếp của `S` ở nhóm Thư ký riêng đang sống (tức `L` còn ở Ban TGĐ); `L` còn giữ ghế chấm của hội đồng cấp `C` và ô chấm của ghế đó đang bật. Mọi cửa dùng chung điều kiện này, nên hết hiệu lực thì tắt cùng lúc: thư ký về mức `overview`, hồ sơ rời «Chờ tôi xử lý», không nhận thông báo mở vòng.

- **Không phải Thư ký của Hội đồng.** Thư ký riêng khác Thư ký HĐ SKCT/KHCN; chấm hộ không cho thư ký chốt vòng, ký duyệt hay khen thưởng. Nếu thư ký đồng thời giữ ghế chấm thì có hai phiếu độc lập: phiếu của mình đi luồng tự chấm.
- **Admin không chấm hộ được** nếu không phải thư ký được gán, dù qua được router nhờ sàn admin.
- **Tác giả và đội triển khai:** thư ký là tác giả/đội, hoặc lãnh đạo là tác giả/đội, thì không chấm hộ được; người đó cũng không thấy phiếu.
- **Nhánh đọc:** hồ sơ đang ở `CS_EVALUATING` / `TCT_EVALUATING` và lãnh đạo có phiếu ở vòng đó thì thư ký đọc ở mức `full`, chỉ thấy phiếu của lãnh đạo mình qua `proxy_ballots`. Nhánh này ở luật đọc ([`proposal_visibility.py`](../../backend/app/services/proposal_visibility.py), `record_access.detail_access`), **không** ở `read_clause`, và `AUTHORITY_AIDE` không vào `PROPOSAL_ALL_BODIES`. Vòng chốt xong thì thư ký về `overview`. Lãnh đạo rời Ban TGĐ thì nhánh đọc đóng cùng lúc.
- **Hàng chờ:** hồ sơ có phiếu CHƯA nộp của lãnh đạo hiện ở «Chờ tôi xử lý». Bộ lọc «Phiếu chấm» (`my_score=pending|submitted`) tính cả phiếu lãnh đạo; thư ký phục vụ hai lãnh đạo, một người đã nộp, thì hồ sơ hiện ở cả hai lựa chọn.
- **Thông báo:** lãnh đạo nhận `SCORECARD_PROXY_SUBMITTED` kèm điểm (có email); thư ký nhận `SCORECARD_PROXY_ROUND_OPENED` mỗi lần mở vòng (cả hai loại đều có email, qua outbox và `EMAIL_ALLOWLIST`); Thư ký Hội đồng thấy tên «Tên lãnh đạo (Tên thư ký nhập thay)» ở tiến độ chấm. Tác giả và đội triển khai không nhận thông báo nêu tên người chấm (kể cả khi đang giữ ghế Thư ký Hội đồng).
- **Lịch sử:** audit `proposal.{cs,tct}_scorecard_proxy_submit`, Nhật ký admin (category `scoring`, nhãn «CHẤM HỘ» kèm hai tên và mã hồ sơ) và ma trận điểm. Không ghi vào timeline hồ sơ.

## 6. Ba cửa ghi được ý kiến

`resolve_open_slot(task, secretary)` suy ra cửa từ **trạng thái Nhiệm vụ**, không tin tham số client:

| Trạng thái Nhiệm vụ | `gate` | `ref_id` neo vào | NCTQ đích danh |
| --- | --- | --- | --- |
| `PENDING_APPROVAL` | `CLASSIFICATION` | `task_classifications.id` (bản `is_current`) | `proposed_approver_id` |
| `PENDING_ASSIGNMENT` | `ASSIGNMENT` | `task_assignment_approvals.id` (`decision='PENDING'`) | `authority_user_id` |
| `IMPLEMENTING` + có `task_plan_adjustments.status='PENDING_NCTQ'` | `PLAN_ADJUSTMENT` | `task_plan_adjustments.id` | `nctq_user_id` |

Điều kiện chung: thư ký phải phục vụ **đúng** NCTQ của cửa đó (`authority_ids_for` giao với NCTQ của cửa). Không khớp → 403 `TASK_ADVISORY_GATE_CLOSED`.

> **2026-08-17 — cửa `AWARD` đã GỠ HẲN** cùng bước `AWARD_RECOGNIZING` (TGĐ công nhận xếp loại). Đó là cửa DUY NHẤT không chỉ định NCTQ đích danh (phải giao `boss_ids` với tập TGĐ active rồi tie-break `min(id)`); gỡ nó thì cả ba cửa còn lại đều có NCTQ đích danh, nhánh tie-break biến mất theo. Giá trị `'AWARD'` cũng đã rút khỏi `ck_task_advisory_notes_gate` — giữ lại trong CHECK là mời người sau ghi vào cửa đã đóng. WHY: [ADR-0015](../adr/0015-nhiem-vu-khcn-rut-gon-vong-giai-thuong.md).

`PLAN_ADJUSTMENT` **không** là một trạng thái riêng — điều chỉnh kế hoạch chạy song song trong `IMPLEMENTING`.

## 7. Ghi ý kiến

`PUT /api/v1/tasks/{id}/advisory-note` — **upsert**, mỗi thư ký một ý kiến trên mỗi cửa.

```json
{ "verdict": "AGREE | NOTE | DISAGREE", "body": "…tối đa 4000 ký tự" }
```

FE **không** gửi `gate` / `ref_id` — BE tự suy (§6).

| Khía cạnh | Chi tiết |
| --- | --- |
| Permission | `tasks.advise` |
| Unique | `(gate, ref_id, secretary_user_id)` — `uq_task_advisory_note_slot` |
| Đua 2 request cùng thư ký | INSERT bọc `begin_nested()` (savepoint); dính unique → rollback savepoint rồi **ghi đè lên bản thắng**. Kết quả y hệt 2 lần upsert tuần tự, thay vì 500 kèm toast "lỗi" dù note ĐÃ ghi |
| Hệ quả | notify NCTQ (`TASK_ADVISORY_SUBMITTED`) + audit `TASK_ADVISORY_NOTE`, **cùng transaction** |
| Không làm | Không đổi `task.status`, không ghi `task_status_history`, không chặn NCTQ |
| Rate limit | `30/minute`/user |

Savepoint là bắt buộc chứ không phải tối ưu: `IntegrityError` trần làm hỏng **cả** transaction, mọi ghi phía sau (notify, audit) chết theo.

**`(gate, ref_id)` neo vào đối tượng quyết định, không vào task.** Hồ sơ bị trả về rồi trình lại sẽ sinh lần ra cửa mới (`ref_id` mới) — ý kiến cũ giữ nguyên làm lịch sử, không bị ghi đè.

## 8. API

| Method | Path | Permission | Ghi chú |
| --- | --- | --- | --- |
| `GET` | `/api/v1/admin/users/{id}/secretaries` | `users.manage` | Trả `has_role` để panel biết role đã cấp chưa |
| `POST` | `/api/v1/admin/users/{id}/secretaries` | `users.manage` | Body `{ secretary_user_id }`; trả lại **cả danh sách** sau khi gán |
| `DELETE` | `/api/v1/admin/users/{id}/secretaries/{secretary_user_id}` | `users.manage` | Trả lại cả danh sách |
| `PUT` | `/api/v1/tasks/{id}/advisory-note` | `tasks.advise` | Upsert ý kiến ở cửa đang mở |

Ba endpoint đầu trả **toàn bộ danh sách** thay vì một dòng, để FE khỏi phải refetch riêng — `has_role` chỉ đúng khi đọc lại sau khi tư cách vừa đổi.

Danh sách này còn được **nhúng sẵn theo từng dòng** ở `GET /admin/groups/{id}` của node Ban TGĐ (`GroupMemberRead.secretaries`), để cây tổ chức khỏi phải hỏi lẻ mỗi dòng một lượt. Ba endpoint trên vẫn là cửa ghi.

## 9. Giao diện

| Component | Vai trò |
| --- | --- |
| [`UserSecretariesPanel`](../../frontend/src/features/admin/components/users/UserSecretariesPanel.tsx) | Panel danh sách + gán/gỡ. Dùng ở **hai** chỗ: trong node Ban TGĐ (`/admin/groups`) là cửa **GHI**; trong drawer `/admin/users` là `readOnly` — còn danh sách, hết đường ghi, kèm dòng chỉ sang cửa ghi thật. Gắn badge **"Có quyền soát xét"** cho dòng có `has_role: true` — dòng **không** có badge nghĩa là quan hệ đã lưu nhưng vai trò chưa hiệu lực (sếp chưa phải NCTQ đang tại nhiệm) |
| [`GroupMembersPanel`](../../frontend/src/app/routes/admin/GroupMembersPanel.tsx) | Node Ban TGĐ mang thêm khối «Thư ký riêng» trên TỪNG DÒNG: dãy chip tóm tắt (chip mờ = `has_role: false`) + nút «Sửa» bung `UserSecretariesPanel` ngay dưới dòng đó |
| [`AdvisoryNotePanel`](../../frontend/src/features/tasks/components/AdvisoryNotePanel.tsx) | Ô ghi ý kiến ở trang chi tiết Nhiệm vụ; chỉ hiện khi cửa đang mở cho chính người đang đăng nhập |
| [`useTaskAdvisory`](../../frontend/src/features/tasks/hooks/useTaskAdvisory.ts) | Mutation upsert |

## 10. Thao tác thường gặp (how-to)

### Gán thư ký cho một Phó Tổng Giám đốc

1. `/admin` → tab **Sơ đồ tổ chức** → khối **Cơ quan Tổng công ty** → node **Ban Tổng giám đốc**.
2. Tìm dòng của sếp → cột vai trò, khối «Thư ký riêng» → **Sửa** → chọn người → **Gán**.
3. Kiểm: dòng vừa thêm phải có badge **"Có quyền soát xét"**. Không có badge nghĩa là sếp chưa ở Ban TGĐ, hoặc tài khoản sếp đang tắt — xếp **sếp** vào Ban TGĐ trước, vai trò thư ký hiệu lực theo ngay.

Trang chi tiết `/admin/users/<id>` cũng hiện danh sách này nhưng **chỉ đọc** — cửa ghi ở một chỗ, không hai.

### Thư ký mất quyền sau khi sếp đổi vị trí

Đúng như thiết kế. Sếp rời Ban TGĐ là `refresh_authority_aides` tắt nhóm ngay, và `sync_role_for_authority` đăng xuất mọi thư ký của người đó — trừ thư ký còn phục vụ một NCTQ khác đang tại nhiệm.

Muốn giữ quyền cho thư ký thì phải có một NCTQ đang tại nhiệm nhận họ. Ma trận quyền KHÔNG phải cửa chữa: nó chỉnh ô của **vai trò** cho toàn hệ thống, không xếp người vào vai trò.

### Kiểm tra vì sao không ghi được ý kiến

403 `TASK_ADVISORY_GATE_CLOSED` có 3 nguyên nhân:

```sql
-- 1. Người này có phải thư ký của NCTQ nào đang tại nhiệm không?
--    `g.is_active = false` = còn trong danh bạ nhưng vai trò đã chết (sếp rời Ban TGĐ).
SELECT g.authority_user_id, g.is_active AS role_live, u.is_active, u.deleted_at
FROM groups g
JOIN user_group_roles ugr ON ugr.group_id = g.id AND ugr.is_active
JOIN users u ON u.id = g.authority_user_id
WHERE g.group_type_code = 'AUTHORITY_AIDE'
  AND g.deleted_at IS NULL
  AND ugr.user_id = :me;

-- 2. Nhiệm vụ có đang ở cửa nào không?
SELECT id, status FROM tasks WHERE id = :task_id;

-- 3. NCTQ của cửa đó có nằm trong danh sách sếp của mình không? (xem bảng §6)
```

## 11. Vì sao thiết kế như vậy (design rationale)

**Vì sao ý kiến tham mưu không chặn NCTQ ký?** Vì đó là ranh giới giữa tham mưu và uỷ quyền. Cho ý kiến thư ký chặn được nghĩa là hệ thống công nhận một cấp phê duyệt mà quy chế không có — và khi thư ký nghỉ phép thì cả luồng Nhiệm vụ dừng. Ý kiến hiển thị ngay cạnh nút ký là đủ để nó có tác dụng thật.

**Vì sao chấm hộ là ngoại lệ của «không ký thay»?** Vì quy chế cho phép thư ký nhập điểm thay lãnh đạo ở Hội đồng, còn ba cửa ký Nhiệm vụ thì không. Ngoại lệ gói trong hai ô riêng (admin tắt được) và một luật cặp hợp lệ duy nhất, không mở quyết định nào khác. Lý do đầy đủ và các phương án đã loại: [ADR-0021](../adr/0021-thu-ky-cham-ho-lanh-dao.md).

**Vì sao vai trò bám theo quan hệ thay vì để admin gán tay?** Vì vai trò này mở read-scope **toàn bộ** Nhiệm vụ. Gán tay nghĩa là sẽ có ngày một thư ký cũ vẫn đọc được mọi hồ sơ vì không ai nhớ gỡ. Buộc hiệu lực phái sinh từ quan hệ + tư cách NCTQ đang sống làm việc thu hồi trở thành hệ quả tự động của một sự kiện có thật (sếp đổi vị trí / nghỉ việc).

**Vì sao cửa ghi nằm ở node Ban TGĐ chứ không ở `/admin/users`?** Vì quan hệ này là thuộc tính của **chỗ đứng trong Ban TGĐ**, không phải của tài khoản: gán thư ký cho người ngoài Ban TGĐ chỉ tạo một mục danh bạ chết. Đặt cửa ghi ngay cạnh roster Ban TGĐ khiến hai việc «xếp sếp» và «xếp thư ký cho sếp» nhìn thấy nhau, và giữ đúng luật Admin IA v2: xếp người CHỈ ở Tab «Sơ đồ tổ chức». Nhóm `AUTHORITY_AIDE` vì thế KHÔNG có khối riêng trên cây — mỗi NCTQ một nhóm thì khối ấy dài bằng số NCTQ mà chẳng nói thêm điều gì.

**Vì sao neo `(gate, ref_id)` vào đối tượng quyết định chứ không vào `task_id`?** Vì một Nhiệm vụ có thể đi qua cùng một cửa nhiều lần (bị trả về rồi trình lại). Neo vào task nghĩa là lần trình sau ghi đè ý kiến lần trước, mất chính thứ có giá trị nhất khi hồ sơ có tranh cãi.

**Vì sao N–N chứ không phải 1 sếp - 1 thư ký?** Vì thực tế cả hai chiều đều xảy ra: một PTGĐ có thể có 2 thư ký, và một thư ký có thể phục vụ nhiều PTGĐ. Ràng buộc 1–1 sẽ buộc nghiệp vụ phải nói dối ngay ở lần cấu hình đầu tiên.

**Đánh đổi đã chấp nhận:** quan hệ lưu cho mọi user (kể cả người không phải NCTQ) làm dữ liệu có những dòng "không có tác dụng gì". Chọn thế để admin cấu hình được **trước** khi bổ nhiệm — quan hệ dựng sẵn, tới ngày sếp được xếp vào Ban TGĐ thì `refresh_authority_aides` bật nhóm và vai trò **tự có hiệu lực**, không cần nhớ quay lại panel. Giá phải trả: người ngoài Ban TGĐ không có dòng nào trên cây để đứng, nên cấu hình trước chỉ làm được qua drawer `/admin/users` — vốn đã chỉ đọc; trường hợp này hiếm tới mức không đáng dựng cửa thứ hai.

## 12. Nguồn chân lý

- Service: [`user_secretary_service.py`](../../backend/app/services/user_secretary_service.py) (danh bạ + vòng đời vai trò) · [`group_member_service.py`](../../backend/app/services/group_member_service.py) (`set_authority_aides` · `refresh_authority_aides`) · [`task_advisory_service.py`](../../backend/app/services/task_advisory_service.py) (cửa + ghi ý kiến)
- Model: [`models/group.py`](../../backend/app/models/group.py) (`authority_user_id` · `is_active`) · [`models/user_group_role.py`](../../backend/app/models/user_group_role.py) · [`models/task_advisory_note.py`](../../backend/app/models/task_advisory_note.py)
- Router: [`api/v1/admin.py`](../../backend/app/api/v1/admin.py) (`_secretaries_payload` + 3 route) · [`api/v1/tasks/advisory.py`](../../backend/app/api/v1/tasks/advisory.py)
- RBAC: [`core/authz/grants.py`](../../backend/app/core/authz/grants.py) (`GROUP_ROLE_GRANT_DEFAULTS[AUTHORITY_AIDE/SECRETARY]` — ô `tasks:advise`, neo `authority`) · [../rbac.md](../rbac.md)
- Read-scope: `TASK_ALL_BODIES` trong [`core/read_scope.py`](../../backend/app/core/read_scope.py)
- Chấm hộ: [`_proxy_scoring.py`](../../backend/app/services/_proxy_scoring.py) (luật cặp hợp lệ) · `submit_scorecard_on_behalf` ở [`rubric_evaluation_service.py`](../../backend/app/services/rubric_evaluation_service.py)
- FE: [`UserSecretariesPanel`](../../frontend/src/features/admin/components/users/UserSecretariesPanel.tsx) · [`GroupMembersPanel`](../../frontend/src/app/routes/admin/GroupMembersPanel.tsx) · [`AdvisoryNotePanel`](../../frontend/src/features/tasks/components/AdvisoryNotePanel.tsx)
- Liên quan: [khcn-task-workflow.md](khcn-task-workflow.md) (3 cửa NCTQ trong state machine) · [admin-ia.md](admin-ia.md) (màn quản trị) · [feasibility-layers.md](feasibility-layers.md) (Thư ký Bộ phận — khái niệm khác, §2)

## 13. Lưu ý deploy

- **`make reset-db`** cho dev/demo — schema v7 (`groups` + 2 bảng tư cách) và `group_role_permissions` seed lại từ `GROUP_ROLE_GRANT_DEFAULTS`.
- Sau deploy, admin gán quan hệ thư ký tại node **Ban TGĐ** (`/admin/groups`). Hệ thống **không** tự gán — nhưng cũng **không** có vai trò nào phải cấp tay: quan hệ + tư cách Ban TGĐ của sếp CHÍNH LÀ vai trò.
