# Thảo luận (Comments)

Tài liệu Reference cho **bình luận/thảo luận** trên Ý tưởng (Proposal) và Nhiệm vụ (Task). Hai subsystem
song sinh (task là bản mirror của proposal). Suy trực tiếp từ code.

> **Nguồn chân lý:** [`comment_service.py`](../../backend/app/services/comment_service.py) ·
> [`task_comment_service.py`](../../backend/app/services/task_comment_service.py) ·
> models [`proposal_comment.py`](../../backend/app/models/proposal_comment.py) /
> [`task_comment.py`](../../backend/app/models/task_comment.py) ·
> routers [`comments.py`](../../backend/app/api/v1/comments.py) /
> [`task_comments.py`](../../backend/app/api/v1/task_comments.py) ·
> schema [`comment.py`](../../backend/app/schemas/comment.py).

---

## 1. Data model

`ProposalComment` / `TaskComment` (cấu trúc trùng khớp, chỉ khác `proposal_id` ↔ `task_id`). Kế thừa
`TimestampMixin` + `SoftDeleteMixin`.

| Cột | Ghi chú |
|---|---|
| `proposal_id` / `task_id` | FK (CASCADE) tới thực thể cha |
| `author_id` | FK→users (RESTRICT) |
| `parent_comment_id` | FK self (CASCADE), nullable — cột reply/threading |
| `body` | Text (schema giới hạn 1..4000) |
| `mentioned_user_ids` | `ARRAY(Integer)`, default `{}` — ids parse từ token `@[id]`, **server-validated** |
| `edited_at` | nullable — đánh dấu đã sửa |
| `deleted_at` | tombstone (từ `SoftDeleteMixin`) |

Index: `(proposal_id, created_at)` / `(task_id, created_at)`. `author` relationship `lazy="raise"` → bắt buộc eager `selectinload`.

---

## 2. Cây comment + chính sách tombstone (soft-delete)

Cây **1 cấp**: parent → replies (depth=1 enforce ở service, không ở DB). Reply chỉ trỏ vào comment top-level,
**không** cho reply vào comment đã xoá.

Đây là **ngoại lệ có chủ đích** của soft-delete policy (xem [AGENTS.md](../../AGENTS.md) mục Soft-delete):
**list query KHÔNG blanket-filter `deleted_at`** — giữ tombstone để cây không "gãy".

1. **List không lọc `deleted_at`** — `list_comments` (`comment_service.py:201` / `task_comment_service.py:338`)
   chỉ `where(... == parent_id)`, lấy cả comment đã xoá về để shape.
2. **`_shape_tree` quyết định giữ/bỏ tombstone** (`comment_service.py:147` / `task_comment_service.py:284`):
   - `live_kids = [k for k in kids if k.deleted_at is None]`
   - parent đã xoá **và** không còn reply sống → **bỏ hẳn** (không render).
   - parent đã xoá **nhưng** còn ≥1 reply sống → **giữ làm tombstone**.
3. **Blank nội dung tombstone** — `_to_read` xoá trắng `author_name`/`author_badge`/`body`/`mentioned`,
   set `is_deleted=True` (`CommentRead.is_deleted`).

---

## 3. API endpoints

Prefix `/proposals/{proposal_id}/comments` và `/tasks/{task_id}/comments` (mirror hoàn toàn). Mutation rate-limit 30/min.

| Method | Path | Mục đích |
|---|---|---|
| GET | `""` | List thread + cờ `can_post` |
| POST | `""` | Tạo comment (hoặc reply nếu có `parent_comment_id`) |
| PATCH | `/{comment_id}` | Sửa comment của mình |
| DELETE | `/{comment_id}` | Soft-delete (204) |
| GET | `.../mentionable` | Autocomplete `@mention` |
| GET | `/stream` | SSE realtime (chỉ khi `enable_realtime_sse`) |

---

## 4. RBAC

**Tầng 1 — permission matrix** ([vocabulary.py](../../backend/app/core/authz/vocabulary.py)): resource `comments` có 4 action
`read` / `create` / `update_own` / `delete_own`. Router gate `require_permission("comments:<action>")`
— **một tham số, dấu hai chấm**; dạng 2 tham số của v6 đã chết. Cả 4 ô là **quyền nền**
(`BASELINE_GRANTS` ở [grants.py](../../backend/app/core/authz/grants.py)) nên mọi tài khoản active
đều qua được tầng này; `comments` cũng **nằm trong** `CUSTOM_ASSIGNABLE` (role tuỳ chỉnh được cấp cả 4).

**Tầng 2 — refinement ở service** (matrix chỉ cấp "khả năng thô"):
- **ĐỌC** = theo read-scope của proposal/task cha (`can_view_proposal` / `task_service._can_read`).
- **VIẾT** (create) = phải là **stakeholder** của chính hồ sơ/nhiệm vụ đó (`is_stakeholder`); viewer chỉ-đọc
  fail và nhận thread read-only. Stakeholder gồm: admin, người tạo, thư ký/chủ tịch/phó CT hội đồng liên quan,
  Trưởng/Thư ký BP chủ trì, NCTQ/uỷ viên HĐ NV/đội thực hiện (phía task)…
- **SỬA** (`update_own`) = **chỉ tác giả** (`allow_admin=False` → admin **không** sửa hộ).
- **XOÁ** (`delete_own`) = tác giả **hoặc admin moderate** (`allow_admin=True`).

Mỗi thao tác ghi audit (`COMMENT_*` / `TASK_COMMENT_*`) + fan-out notify owner + parent-author (nếu reply)
+ mentioned users (trừ actor).

---

## Liên quan

- [../rbac.md](../rbac.md) — read-scope proposal/task.
- [khcn-task-workflow.md](khcn-task-workflow.md) — luồng Nhiệm vụ (stakeholder phía task).
