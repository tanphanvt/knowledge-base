# Lưu nháp — Ý tưởng & Nhiệm vụ KHCN (`DRAFT`)

> Ngày cập nhật: 2026-08-09
> Phạm vi: **cả hai luồng**. Ma trận chuyển trạng thái đầy đủ ở [workflow-spec.md](../workflow-spec.md) (Ý tưởng) và [khcn-task-workflow.md](khcn-task-workflow.md) (Nhiệm vụ) — file này đi sâu vào luật "ai thấy nháp", ranh giới nháp/hồ sơ thật, và neo thời gian trong báo cáo.

---

## 1. Bài toán

Trước tính năng này, tạo hồ sơ là **nộp luôn**: bấm xong ở wizard là hồ sơ vào `SUBMITTED`, fan-out thông báo, sinh mã. Một hồ sơ Ý tưởng đầy đủ cần Lĩnh vực, Bộ phận chủ trì, hiện trạng, nội dung cải tiến, vốn đầu tư, tiết kiệm/năm; một Nhiệm vụ KHCN cần thêm Nhóm ngành + kinh phí. Người dùng thực tế không ngồi một mạch điền hết — họ cần hỏi lại đồng nghiệp, chờ số liệu, đính kèm bản vẽ.

Hệ quả cũ: hoặc nộp hồ sơ dở dang rồi sửa (thông báo đã bắn, Thư ký đã thấy hồ sơ rác), hoặc soạn ngoài Word rồi chép vào.

Lối ra: **một trạng thái `DRAFT` thật trong DB**, chỉ chủ nhân thấy, không sinh mã, không thông báo, không vào bất kỳ thống kê nào.

## 2. Quyết định nền — nháp là bản ghi thật

Nháp **là một dòng `proposals` / `tasks` ở `status='DRAFT'`**, không phải bảng riêng, không phải `localStorage`.

Vì sao: nháp cần giữ **đính kèm và ảnh bìa**. Cả hai đã khoá chặt vào `proposal_id`/`task_id` (đường dẫn MinIO, trigger quota, route, phân quyền — xem [attachment-upload.md](attachment-upload.md) và [proposal-cover-image.md](proposal-cover-image.md)). Một bảng `drafts` riêng sẽ phải nhân đôi toàn bộ hạ tầng đó rồi "chuyển nhà" lúc nộp — chỗ chuyển nhà chính là chỗ mất tệp. `localStorage` thì không mang được tệp và mất khi đổi máy.

Giá phải trả — và đây là toàn bộ phần còn lại của tài liệu này: mọi query đang đọc hai bảng đó giờ phải biết loại nháp ra.

## 3. Đường đi

```text
Ý TƯỞNG
  POST /proposals/drafts ─► DRAFT ──PATCH /proposals/{id}──┐  (sửa bao nhiêu lần tuỳ ý)
        (chỉ cần tiêu đề)    │  ▲                          │
                             │  └──────────────────────────┘
                             │
        DELETE /proposals/{id} ◄── xoá mềm (chỉ khi còn DRAFT)
                             │
                             └─POST /proposals/{id}/submit─► SUBMITTED ─► …state machine như cũ
                                     ↑ chốt scope_id + intake_mode + submitted_at
                                       (đi tắt: SUBMITTED ─► IMPLEMENTING như thường)

NHIỆM VỤ KHCN
  POST /tasks/drafts ─► DRAFT ──PATCH /tasks/{id}──┐
        (chỉ cần tên)     │  ▲                     │
                          │  └─────────────────────┘
        DELETE /tasks/{id}◄── xoá mềm (chỉ khi còn DRAFT)
                          │
                          └─POST /tasks/{id}/submit─► SUBMITTED ─► …state machine như cũ
                                  ↑ sinh mã NV + submitted_at + báo roster BPĐM
```

**Lối ra duy nhất của `DRAFT` là `SUBMITTED`** (hoặc bị xoá mềm). Không có nhánh nào khác vào `DRAFT`: hồ sơ đã nộp không quay lại nháp được.

## 4. Ai thấy nháp — luật ở một file

[`app/services/_draft_gate.py`](../../backend/app/services/_draft_gate.py) giữ **toàn bộ** luật, model-agnostic cho cả `Proposal` lẫn `Task`:

```python
def is_draft_hidden(status, created_by, actor) -> bool   # bản bool  — detail/guard
def draft_clause(model, actor) -> ColumnElement | None   # bản SQL   — danh sách
```

Luật: **nháp chỉ hiện với chủ nhân (`created_by == actor.id`) và admin.** Mọi vai khác đều không thấy — kể cả uỷ viên/Thư ký hội đồng, Ban QTNL, và lãnh đạo R&D/NCPT vốn có quyền đọc-toàn-công-ty.

> **Hai bản phải luôn khớp nhau.** `is_draft_hidden` canh cửa đơn lẻ, `draft_clause` canh danh sách. Lệch nhau = rò dữ liệu ở đúng một mặt mà mặt kia vẫn xanh. Sửa luật thì sửa cả hai, cùng lúc, trong file đó.

### 4.1 Bốn chốt cắm gate

| Chốt | File | Tác dụng |
| --- | --- | --- |
| Read-scope Ý tưởng | [`proposal_visibility.py`](../../backend/app/services/proposal_visibility.py) | `can_view_proposal` + `AND draft_clause(...)` trong `get_list` + lọc `pending_for_me` |
| Read-scope Nhiệm vụ | [`task_service.py`](../../backend/app/services/task_service.py) | `can_read_task` + `AND draft_clause(...)` trong `list_tasks` |
| Nạp bản ghi | [`_proposal_lookup.py`](../../backend/app/services/_proposal_lookup.py) · [`_task_lookup.py`](../../backend/app/services/_task_lookup.py) | `load_*_or_raise(..., allow_draft=False)` **mặc định** → mọi endpoint workflow coi nháp như không tồn tại; chỉ các cửa phục vụ nháp (tạo/sửa/nộp/xoá/đọc-có-gate) mới truyền `allow_draft=True` |
| Dashboard | [`read_scope.apply_dashboard_scope`](../../backend/app/core/read_scope.py) | `WHERE status != 'DRAFT'` **tuyệt đối** |

`allow_draft=False` mặc định là điểm tựa quan trọng nhất: một endpoint workflow mới viết sau này **tự động** an toàn, lập trình viên không cần biết tính năng nháp tồn tại.

### 4.2 Vì sao 404 chứ không 403

Với hồ sơ đã nộp, 403 là đúng: "có hồ sơ này, bạn không được xem". Với **nháp thì chính sự tồn tại mới là thứ phải giấu** — trả 403 nghĩa là xác nhận "người này đang soạn một hồ sơ id 57".

Nên mọi cửa chạm nháp của người khác đều trả **404**, kể cả các cửa ghi:

- `assert_can_read_proposal` ([`_authz.py`](../../backend/app/services/_authz.py)) — kiểm `is_draft_hidden` **trước** `log_denial`, vì đây không phải deny phạm vi.
- `_enforce_owner_hiding_drafts` ở cả `ProposalService` và `TaskService` — dùng cho sửa/nộp/xoá.
- 4 cửa tệp: `attachment_service`, `task_attachment_service`, `proposal_cover_service`, `task_cover_service`.
- Bình luận của cả hai luồng (danh sách, đăng, sửa, xoá, `/mentionable`, luồng SSE): `CommentEngine.get_parent` nhận người xem và giấu nháp ở đúng một chỗ. Thiếu cổng này thì cửa đọc trả 403, còn cửa đăng chỉ hỏi «bên liên quan» theo ghế — Trưởng Bộ phận (cả hai luồng) và BPĐM (Nhiệm vụ) đăng được bình luận lên nháp người khác.

`tests/test_draft_attachments.py` có một test đối chứng bắt cả 4 cửa tệp trả **đúng 404** — `in (403, 404)` là không đủ chặt, nó cho lọt chính lỗi rò này. `tests/test_draft_comments.py` làm điều tương tự cho 6 cửa bình luận.

### 4.3 `apply_dashboard_scope` loại nháp **tuyệt đối** — đây KHÔNG phải bất nhất

Dashboard loại nháp kể cả với **chủ nhân và admin**; `draft_clause` (danh sách) thì cho chủ nhân thấy nháp mình. Hai luật khác nhau vì hai câu hỏi khác nhau:

- Danh sách trả lời "hồ sơ nào **của tôi**" → nháp của tôi phải có, không thì không mở lại được.
- Dashboard trả lời "**tổ chức** đang có bao nhiêu ý tưởng" → một bản nháp chưa nộp không phải một ý tưởng. Nếu chủ nhân thấy nháp cộng vào KPI, hai người xem cùng một dashboard sẽ ra hai con số khác nhau.

Đừng "sửa cho đều".

## 5. Cửa nhập liệu — schema riêng, không nới schema cũ

| Cửa | Schema | Bắt buộc |
| --- | --- | --- |
| `POST /proposals/` (tạo-và-nộp) | `ProposalCreate` | title, `domain_id`, … |
| `POST /proposals/drafts` | **`ProposalDraftCreate`** | **chỉ `title`** (10–200 ký tự) |
| `POST /tasks/` (tạo-và-nộp) | `TaskCreate` | title, `budget_vnd > 0`, `work_category`, `domain_id` |
| `POST /tasks/drafts` | **`TaskDraftCreate`** | **chỉ `title`** (1–500 ký tự) |

**Vì sao không tái dùng `ProposalCreate`/`TaskCreate` cho nháp:** nới chúng ra để dùng chung sẽ làm yếu chính cửa đang chặn hồ sơ thiếu trường lọt vào `SUBMITTED`. Hai cửa, hai mức chặt.

Đủ-trường được kiểm lại **lúc nộp** (`_validate_submittable` / `_validate_task_submittable`) với danh sách trường **đúng bằng** schema tạo-và-nộp — không hơn, không kém. Thiếu thì `422` liệt kê tên trường tiếng Việt: `"Chưa thể nộp — còn thiếu: Lĩnh vực, Vốn đầu tư"`.

Riêng `title` giữ **nguyên ngưỡng 10–200** ở nháp Ý tưởng dù mọi thứ khác được nới. Đó là quy tắc chất lượng hiển thị, không phải trường "điền dần" — nới ở cửa tạo rồi `PATCH` qua `ProposalUpdate` (min 10) sẽ chặn, sinh ra nháp **sửa-không-được**.

## 6. Cái gì chốt lúc nào

| Thứ | Lúc lưu nháp | Lúc nộp |
| --- | --- | --- |
| `scope_id` (Ý tưởng) | ❌ để trống | ✅ suy từ Bộ phận nêu ý tưởng |
| `intake_mode` (Ý tưởng) | giữ nguyên khai báo | ✅ `_resolve_intake_mode` chốt |
| Mã SKCT | ❌ | (như cũ — sinh ở bước APPROVED) |
| Mã NV (Nhiệm vụ) | ❌ | ✅ sinh tại `submit_task` |
| `submitted_at` | ❌ NULL | ✅ đóng dấu |
| Thông báo | ❌ không bắn | ✅ fan-out như cũ |
| Bộ phận nêu ý tưởng hợp lệ | ✅ kiểm ngay | ✅ kiểm lại |

**Vì sao `scope_id`/`intake_mode` hoãn tới lúc nộp:** cả hai suy ra từ Bộ phận nêu ý tưởng, mà người dùng còn đổi được khi hồ sơ chưa nộp. Chốt sớm rồi không tính lại là hồ sơ vào **sai scope hội đồng** — lỗi im lặng, chỉ lộ khi không ai chấm được nó.

**Vì sao nhánh Bộ phận thì KHÔNG hoãn:** nháp khai sang đơn vị khác là sai ngay lúc lưu. Báo sớm rẻ hơn báo lúc nộp.

**Vì sao mã NV sinh ở `submit`:** mã đi theo sequence `(domain_code, year)`. Sinh lúc lưu nháp thì mỗi nháp bỏ dở **đốt một số thứ tự vĩnh viễn** — dãy mã của một năm sẽ thủng lỗ chỗ mà không giải thích được cho người dùng.

## 7. Đính kèm và ảnh bìa trên nháp

Bốn cửa tệp mở `DRAFT` **cùng mức với `SUBMITTED`** — cùng một câu điều kiện `status in (DRAFT, SUBMITTED)`, không thêm nhánh riêng:

| Cửa | File |
| --- | --- |
| Đính kèm Ý tưởng | [`attachment_service.py`](../../backend/app/services/attachment_service.py) |
| Đính kèm Nhiệm vụ | [`task_attachment_service.py`](../../backend/app/services/task_attachment_service.py) |
| Ảnh bìa Ý tưởng | [`proposal_cover_service.py`](../../backend/app/services/proposal_cover_service.py) |
| Ảnh bìa Nhiệm vụ | [`task_cover_service.py`](../../backend/app/services/task_cover_service.py) |

Xoá nháp **xoá mềm kèm đính kèm** (`delete_draft` set `deleted_at` cho cả `proposal.attachments`) — không để tệp mồ côi trỏ vào hồ sơ đã biến mất.

Ở FE, wizard tạo Ý tưởng vẫn **staging tệp trong bộ nhớ** cho tới lần lưu nháp đầu tiên (lúc đó chưa có id để upload vào). Sau khi có id nháp, `flushUploads()` đẩy tệp lên thật; từ đó mọi tệp mới đi thẳng vào hồ sơ nháp. Chi tiết staging: [proposal-cover-image.md](proposal-cover-image.md).

## 8. Neo thời gian báo cáo — `submitted_at`

Trước tính năng này, `created_at` vừa là "lúc tạo" vừa là "lúc nộp" vì hai việc đó là một. Giờ chúng tách ra: một hồ sơ soạn nháp từ 28/12/2026 và nộp 05/01/2027 phải nằm ở **năm 2027**.

Cột mới `proposals.submitted_at` / `tasks.submitted_at`, và **một helper duy nhất**:

```python
# app/services/_report_anchor.py
def submit_anchor(model):
    return func.coalesce(model.submitted_at, model.created_at)
```

`submitted_at IS NULL` = hồ sơ có **trước** tính năng nháp — **cố ý không backfill**, `COALESCE` lùi về `created_at`. Bỏ `COALESCE` là mọi hồ sơ cũ biến mất khỏi báo cáo.

Đã thay neo ở **9 vị trí / 7 file**:

| File | Chỗ |
| --- | --- |
| `dashboard_service.py` | `get_by_month` (year/month/cutoff), KPI `bucket_of`, `get_my_contribution` (đếm đã nộp) |
| `dashboard_funnel_service.py` | `_with_year` |
| `report_export_service.py` | lọc năm + `ORDER BY` + **cột hiển thị "Ngày nộp"** |
| `knowledge_library_service.py` | lọc năm + `year` của từng mục |
| `task_dashboard_service.py` | `with_year`, `month_counts` |
| `admin_department_service.py` | cutoff theo kỳ |

Không đổi: `_paid_in_year` (neo theo **ngày quyết định khen thưởng**, không phải ngày nộp) — đúng nguyên trạng.

> Sửa một nửa số vị trí là bẫy tệ nhất của thay đổi này: cùng một hồ sơ sẽ đếm vào 2026 ở funnel nhưng 2027 ở biểu đồ xu hướng, và không có test nào bắt được vì mỗi màn đều "tự nhất quán".

## 9. API

| Method | Path | Quyền | Ghi chú |
| --- | --- | --- | --- |
| `POST` | `/api/v1/proposals/drafts` | `proposals.create` | Route **tĩnh** → phải khai **trước** `/{proposal_id}` |
| `POST` | `/api/v1/proposals/{id}/submit` | `proposals.create` | `DRAFT → SUBMITTED` |
| `DELETE` | `/api/v1/proposals/{id}` | `proposals.update_own` | 204; chỉ khi còn `DRAFT` |
| `PATCH` | `/api/v1/proposals/{id}` | `proposals.update_own` | (đã có) — nay nhận cả `DRAFT` |
| `GET` | `/api/v1/proposals/` | `proposals.read` | `meta.draft_count` |
| `POST` | `/api/v1/tasks/drafts` | `tasks.create` | Route **tĩnh** → trước `/{task_id}` |
| `POST` | `/api/v1/tasks/{id}/submit` | `tasks.create` | `DRAFT → SUBMITTED`, sinh mã NV |
| `DELETE` | `/api/v1/tasks/{id}` | `tasks.delete_own` | (đã có) |
| `GET` | `/api/v1/tasks/` | `tasks.read` | `meta.draft_count` |

**Không thêm permission mới.** Nháp là bước-0 của việc tạo hồ sơ — ai tạo được thì lưu nháp được.

`meta.draft_count` đi qua tham số `extra_meta` của [`api/utils.paginated`](../../backend/app/api/utils.py). Nó đếm **nháp của chính người gọi** — admin cũng chỉ thấy số của mình, vì con số này phục vụ chip "Nháp (N)" ở màn danh sách, không phải chỉ số quản trị.

## 10. Giao diện

- **Wizard tạo Ý tưởng** (`/proposals/create`): nút **"Lưu nháp"** cạnh nút nộp + dòng "Đã lưu lúc HH:MM"; mở lại bằng `?draft=<id>`; nút **"Xoá nháp"** khi đang mở một nháp.
- **Màn tạo Nhiệm vụ** (`/tasks/create`): tương tự, nút nằm ở `TaskClassifyRail`.
- **Danh sách** (`/proposals`, `/tasks`): chip **"Nháp (N)"** là phần tử đầu thanh lọc, ẩn khi `N = 0`; bấm → `?status=DRAFT`.
- **Hàng nháp mở lại wizard**, không mở trang chi tiết (`/proposals/create?draft=12`) — trang chi tiết không phục vụ hồ sơ chưa nộp.
- Badge `DRAFT` = "Nháp", token `--status-draft-bg` / `--status-draft-text` (xám trung tính, [globals.css](../../frontend/src/styles/globals.css)).

**`DRAFT` cố ý KHÔNG nằm trong `STATUS_GROUPS`/`TASK_STATUS_GROUPS`** của bộ lọc trạng thái — nó đã có chip riêng, nhét thêm vào nhóm "Khởi tạo" làm lẫn nháp với hồ sơ đã nộp thật. Danh sách vẫn nhận `?status=DRAFT` nhờ `validStatuses` cộng tay `TASK_STATUS.DRAFT`.

## 11. Vì sao thiết kế như vậy

**Vì sao nút "Lưu nháp" thủ công, không autosave?** Autosave cần chống-đè, chỉ-báo trạng thái, và xử lý xung đột nhiều tab. Với một form người dùng mở vài lần trong đời, chi phí đó không đổi lấy được gì. Nút thủ công còn cho người dùng một mốc rõ ràng: "tôi đã lưu".

**Vì sao chỉ chủ nhân + admin, không cho Thư ký thấy?** Nháp là bản thảo. Cho người khác đọc bản thảo của mình là lý do người ta quay lại soạn ngoài Word. Admin có trong danh sách vì đằng nào họ cũng đọc được DB — che ở tầng API chỉ tạo ảo giác riêng tư.

**Vì sao endpoint nháp tách riêng khỏi `POST /proposals/`?** Vì hai cửa có hai mức chặt khác nhau (§5), và vì `POST /proposals/` đang là cửa "tạo-là-nộp" có fan-out thông báo. Gộp lại nghĩa là một cờ `is_draft` trong payload rẽ nhánh giữa "bắn thông báo cho cả Ban" và "không bắn gì" — đúng loại rẽ nhánh mà một lỗi nhỏ sẽ bắn nhầm. **Đừng gộp.**

**Vì sao không giới hạn số nháp mỗi người và không tự dọn nháp bỏ quên?** Ước lượng ~500 người dùng, mỗi người vài nháp — không có vấn đề dung lượng. Tự xoá dữ liệu người dùng viết ra là hành vi phải rất chắc mới làm; chưa có nhu cầu thật thì không làm.

**Vì sao đảo quyết định 2026-07-04 (SP3 remove-draft)?** SP3 gỡ `DRAFT` vì lúc đó nó là trạng thái **chết**: không cửa nào tạo ra nó, không UI nào dùng. Quyết định đó đúng với hiện trạng khi ấy. Nửa còn lại của SP3 — "tạo-là-nộp cho đường `POST /proposals/`" — **vẫn nguyên giá trị** và vẫn được `tests/test_remove_draft_proposal.py` canh.

## 12. Ngoài phạm vi

- Nháp cho các thực thể khác (kế hoạch triển khai, báo cáo, phiếu chấm) — chúng có cơ chế lưu tạm riêng.
- Đồng-soạn thảo / chia sẻ nháp cho người khác.
- Khôi phục nháp đã xoá (xoá mềm, có thể khôi phục bằng SQL nếu thật sự cần).
- Backfill `submitted_at` cho hồ sơ cũ.

## 13. Nguồn chân lý

- Gate: [`_draft_gate.py`](../../backend/app/services/_draft_gate.py) · [`_report_anchor.py`](../../backend/app/services/_report_anchor.py) · [`read_scope.apply_dashboard_scope`](../../backend/app/core/read_scope.py)
- Service: [`proposal_service.py`](../../backend/app/services/proposal_service.py) (`create_draft`, `submit`, `delete_draft`, `count_own_drafts`) · [`task_service.py`](../../backend/app/services/task_service.py) (`create_task_draft`, `submit_task`, `count_own_drafts`)
- Router: [`api/v1/proposals/crud.py`](../../backend/app/api/v1/proposals/crud.py) · [`api/v1/tasks/crud.py`](../../backend/app/api/v1/tasks/crud.py)
- Schema: [`schemas/proposal.py`](../../backend/app/schemas/proposal.py) (`ProposalDraftCreate`) · [`schemas/task.py`](../../backend/app/schemas/task.py) (`TaskDraftCreate`)
- Test BE: `test_draft_gate.py` · `test_draft_schema.py` · `test_proposal_draft_api.py` · `test_task_draft_api.py` · `test_draft_visibility_sweep.py` · `test_task_draft_visibility.py` · `test_draft_workflow_blocked.py` · `test_draft_attachments.py` · `test_submitted_at_anchor.py`
- FE: [`useCreateProposalForm.ts`](../../frontend/src/features/proposals/components/create-steps/useCreateProposalForm.ts) · [`routes/proposals/create.tsx`](../../frontend/src/app/routes/proposals/create.tsx) · [`routes/tasks/create.tsx`](../../frontend/src/app/routes/tasks/create.tsx) · [`TaskClassifyRail.tsx`](../../frontend/src/features/tasks/components/TaskClassifyRail.tsx) · 2 màn danh sách
- Liên quan: [../workflow-spec.md](../workflow-spec.md) · [khcn-task-workflow.md](khcn-task-workflow.md) · [attachment-upload.md](attachment-upload.md) · [proposal-cover-image.md](proposal-cover-image.md) · [fast-track-intake.md](fast-track-intake.md)

## 14. Lưu ý deploy

- Baseline `001` bị sửa (`ck_proposals_status` + `ck_tasks_status` nhận lại `'DRAFT'`; thêm `proposals.submitted_at` + `tasks.submitted_at`) → **`make reset-db`** cho dev/demo, và rebuild schema `ptsc_test` thủ công.
- **KHÔNG** cần seed lại RBAC — không có permission mới.
- `submitted_at` của hồ sơ cũ để NULL. Không chạy backfill: `submit_anchor` đã xử lý.
