# Thư viện tri thức & Cảnh báo trùng lặp

Tài liệu Reference cho **một engine tìm kiếm gần-trùng** (pg_trgm) và **hai bề mặt** dùng nó:
trang tra cứu độc lập `/knowledge-library` và cảnh báo trùng ngay trong wizard tạo ý tưởng (F1). Mục tiêu:
chặn trùng lặp từ gốc + tái sử dụng ý tưởng đã có, thay vì để Hội đồng phát hiện muộn.

> **Nguồn chân lý:**
> [`backend/app/api/v1/knowledge_library.py`](../../backend/app/api/v1/knowledge_library.py) (router),
> [`backend/app/services/knowledge_library_service.py`](../../backend/app/services/knowledge_library_service.py) (engine pg_trgm),
> [`backend/app/schemas/knowledge_library.py`](../../backend/app/schemas/knowledge_library.py) (schema),
> [`backend/app/services/proposal_visibility.py`](../../backend/app/services/proposal_visibility.py) (`viewable_proposal_ids_for_actor`),
> [`backend/alembic/versions/001_initial_schema.py`](../../backend/alembic/versions/001_initial_schema.py) (DDL `search_text_norm` + GIN),
> [`frontend/src/app/routes/knowledge-library/index.tsx`](../../frontend/src/app/routes/knowledge-library/index.tsx) (trang `/knowledge-library`),
> [`frontend/src/features/proposals/hooks/useDuplicateCheck.ts`](../../frontend/src/features/proposals/hooks/useDuplicateCheck.ts) + [`DuplicateWarningBanner.tsx`](../../frontend/src/features/proposals/components/DuplicateWarningBanner.tsx) (cảnh báo trùng).

---

## 1. Định danh — 1 engine, 2 bề mặt

Tên hiển thị và tên code đã hội tụ về **cùng một khái niệm**, ghi rõ ở đây:

| Lớp | Định danh |
|---|---|
| Code (BE resource / service / schema / FE feature dir / component) | **`knowledge_library`** / `knowledge-library` / `KnowledgeLibrary` |
| Tên hiển thị người dùng | **"Thư viện tri thức"** |
| URL | **`/knowledge-library`** (`/idea-search` + `/tra-cuu` redirect legacy) |

Từng có một chỗ tách tên (hiển thị "Tra cứu Ý tưởng" + URL `/idea-search`, 2026-07-06); bản đổi tên
2026-08-05 kéo hiển thị + URL về khớp tên code, giữ **cả hai** URL cũ làm redirect cho link đã phát ra.

Cùng **một endpoint** `GET /api/v1/knowledge-library/search` phục vụ cả hai bề mặt:
1. **Trang tra cứu** `/knowledge-library` — duyệt/lọc ý tưởng đã có (§4).
2. **Cảnh báo trùng (F1)** — inline trong wizard tạo ý tưởng, FE-only tái dùng endpoint, **không đổi backend** (§5).

> ⚠️ Đừng nhầm với hai khái niệm khác tên gần giống:
> - **Funnel analytics (F2)** — cùng batch ship nhưng đọc `proposal_status_history`, không liên quan engine này; xem [funnel-analytics.md](funnel-analytics.md). Cảnh báo trùng **không** phát analytics event nào.
> - **`novelty='duplicate'` ở đánh giá khả thi (FM02)** — là phán đoán **thủ công** của người chấm, không phải pg_trgm.

---

## 2. Engine tìm kiếm (backend)

### 2.1 Endpoint

`GET /api/v1/knowledge-library/search` — router prefix `/knowledge-library`.

| Thuộc tính | Giá trị |
|---|---|
| Quyền | `require_permission("knowledge_library", "read")` |
| Rate limit | `30/minute` theo user (`user_rate_key`) |
| Response | `ApiResponse[list[KnowledgeLibraryItem]]` qua `paginated(...)` (`meta.total/page/per_page`) |

Query params (đều optional trừ phân trang):

| Param | Kiểu | Ràng buộc |
|---|---|---|
| `q` | `str \| None` | `max_length=200` |
| `record_type` | `str` | `all` (mặc định) \| `proposal` \| `task` — chọn nhánh của UNION (§2.5) |
| `department_id` | `int \| None` | `ge=1` |
| `domain_id` | `int \| None` | `ge=1` |
| `status` | `list[str] \| None` | repeated param — trạng thái **Ý tưởng** |
| `recognition_type` | `list[str] \| None` | repeated param — chỉ áp cho nhánh Ý tưởng |
| `task_status` | `list[str] \| None` | repeated param — trạng thái **Nhiệm vụ**, chỉ áp cho nhánh Nhiệm vụ |
| `award_type` | `list[str] \| None` | repeated param — xếp loại Nhiệm vụ, chỉ áp cho nhánh Nhiệm vụ |
| `year` | `int \| None` | `ge=2000, le=2100` (lọc theo `extract(year, created_at)`) |
| `page` | `int` | `ge=1`, default `1` |
| `per_page` | `int` | `ge=1, le=MAX_PAGE_SIZE`, default `DEFAULT_PAGE_SIZE` |

### 2.2 Response — metadata-only (có chủ đích)

```python
class MatchLabel(StrEnum):
    HIGH = "HIGH"; RELATED = "RELATED"; NONE = "NONE"

class RecordType(StrEnum):
    PROPOSAL = "proposal"; TASK = "task"

class KnowledgeLibraryItem(BaseModel):
    id: int
    record_type: RecordType   # id hai luồng trùng nhau được → hàng phải tự nói mình là gì
    title: str
    code: str | None          # mã của luồng tương ứng: SKCT hoặc mã Nhiệm vụ {PREFIX}-{YY}-{NNN}
    skct_code: str | None     # giữ riêng cho cảnh báo trùng (§5), luôn None ở hàng Nhiệm vụ
    department_name: str | None
    domain_name: str | None
    status: str
    year: int | None
    score: float
    match_label: MatchLabel
    can_view_detail: bool
```

**Không có trường nội dung** (`description`/`basis`/…). Nội dung chỉ đọc qua `GET /proposals/{id}` (đã enforce RBAC). Xem §8 — vì sao.

### 2.3 Truy vấn similarity (`strict_word_similarity` + `<<%`)

Engine so `q` (đã chuẩn hoá) với cột `Proposal.search_text_norm` (§3). Khối load-bearing
([knowledge_library_service.py](../../backend/app/services/knowledge_library_service.py)):

```python
HIGH_THRESHOLD = 0.7
RELATED_THRESHOLD = 0.45
# ...
# Cắt ngưỡng của toán tử <<% = RELATED_THRESHOLD, LOCAL cho transaction này
# (is_local=true → reset khi commit, an toàn với connection pool).
await db.execute(
    text("SELECT set_config('pg_trgm.strict_word_similarity_threshold', :thr, true)"),
    {"thr": str(RELATED_THRESHOLD)},
)
# Chuẩn hoá PARAM bằng đúng hàm PG dùng để fill cột (unaccent trên param, KHÔNG trên cột
# → GIN trigram index vẫn dùng được).
norm_q = func.unaccent(func.lower(bindparam("kbq", q_clean, type_=String)))
sim = func.strict_word_similarity(norm_q, Proposal.search_text_norm)
exact_code = func.lower(func.coalesce(Proposal.skct_code, "")) == func.lower(
    bindparam("kbcode", q_clean, type_=String)
)
score = case((exact_code, literal(1.0)), else_=sim).cast(Float)
stmt = (
    base.where(or_(norm_q.op("<<%")(Proposal.search_text_norm), exact_code))
    .add_columns(score.label("score"))
    .order_by(score.desc(), Proposal.created_at.desc(), Proposal.id.desc())
)
```

- **`match_label`**: `score ≥ 0.7` → `HIGH`; `≥ 0.45` → `RELATED`; còn lại `NONE`.
- **Khớp chính xác mã SKCT** → boost `score = 1.0` (HIGH), đứng đầu.
- `q` rỗng → **duyệt theo độ mới** (`ORDER BY created_at DESC`), mọi row `match_label = NONE`.
- Base query **toàn công ty, KHÔNG row-scope**, chỉ loại soft-deleted (`Proposal.deleted_at IS NULL`).

### 2.4 Quyền xem chi tiết per-row

`can_view_detail` tính **theo lô**, mỗi luồng hỏi đúng luật đọc của nó:
`viewable_proposal_ids_for_actor(db, proposals, actor)` cho Ý tưởng và
`viewable_task_ids_for_actor(db, tasks, actor)` (`services/record_access.py`) cho Nhiệm vụ.
Cả hai **phản chiếu đúng cổng** chi tiết tương ứng. Danh sách là metadata toàn công ty; mở
chi tiết vẫn qua RBAC bình thường. Cờ scope đơn thuần sẽ đánh dấu mọi row "mở được" cho
`member` (SCOPE_ALL) rồi 403 ở trang chi tiết — nên phải phản chiếu cổng thật.

⚠️ Từ 2026-08-28 trang chi tiết mở cho mọi người ở mức `overview`, nên `can_view_detail`
nghĩa là **đọc được ĐẦY ĐỦ** (mức `full`), không phải "bấm vào có ra trang không".

### 2.5 UNION hai luồng (2026-08-28)

Kho gộp **cả Nhiệm vụ KHCN** vào cùng một danh sách, không phải hai tab. Engine dựng hai
`SELECT` cùng hình dạng `(record_type, record_id, score, anchor)` — một trên `Proposal`, một
trên `Task` — rồi `union_all`, sắp `score DESC, anchor DESC, record_id DESC`, phân trang trên
kết quả gộp. `_build_items` nạp lại theo id (2 query) và batch-load tên Bộ phận cho hàng
Nhiệm vụ (`Task` không có relationship `department`).

Hai điểm dễ sai:

- **Tên bindparam phải khác nhau giữa hai nhánh** (`kbq_p` / `kbq_t`): trùng tên thì hai nhánh
  của UNION đè giá trị lên nhau.
- **Bộ lọc đặc thù áp cho ĐÚNG nhánh của nó, kể cả ở `record_type=all`.** Mã trạng thái hai
  luồng không giao nhau, áp chéo là quét sạch nhánh kia; mà bỏ qua lặng lẽ cũng sai — một bộ
  lọc gửi lên rồi không có tác dụng gì là cái bẫy tệ hơn.

Cột `tasks.search_text_norm` + trigger + GIN index là bản sao y hệt phía Ý tưởng (§3), khác ở
chỗ nguồn text là `title + code` (Nhiệm vụ không có mô tả tự do đáng đánh chỉ mục).

---

## 3. Lược đồ DB (`search_text_norm` + GIN trigram)

Trong baseline [`001_initial_schema.py`](../../backend/alembic/versions/001_initial_schema.py):

```python
op.execute("CREATE EXTENSION IF NOT EXISTS unaccent")
op.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm")
op.add_column("proposals", sa.Column("search_text_norm", sa.Text(), nullable=True))

# Cột phi chuẩn hoá = unaccent(lower(title + skct_code)), duy trì bằng trigger.
# concat_ws bỏ NULL → không cần coalesce (coalesce(..,'') để lại dấu phân cách thừa khi skct_code NULL).
op.execute("""
    CREATE OR REPLACE FUNCTION proposals_set_search_text_norm()
    RETURNS TRIGGER AS $$
    BEGIN
      NEW.search_text_norm := unaccent(lower(concat_ws(' ', NEW.title, NEW.skct_code)));
      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;
""")
op.execute("""
    CREATE TRIGGER trg_proposals_search_text_norm
      BEFORE INSERT OR UPDATE OF title, skct_code ON proposals
      FOR EACH ROW EXECUTE FUNCTION proposals_set_search_text_norm();
""")
op.execute("CREATE INDEX IF NOT EXISTS ix_proposals_search_trgm "
           "ON proposals USING GIN (search_text_norm gin_trgm_ops)")
```

- Trigger `BEFORE INSERT OR UPDATE OF title, skct_code` giữ cột luôn đồng bộ — nguồn chuẩn hoá **duy nhất**.
- **Bản sao bên `tasks`** (2026-08-28): cùng cột/trigger/index, nguồn text là `title + code`. Sửa một bên phải sửa bên kia.
- Index `GIN (search_text_norm gin_trgm_ops)` phục vụ cả toán tử `<<%` (`strict_word_similarity`).
- `downgrade()` bỏ index/trigger/function/cột nhưng **giữ** extension `pg_trgm`/`unaccent` (tính năng khác có thể dùng).

---

## 4. Bề mặt 1 — Trang `/knowledge-library`

Route [`router.tsx`](../../frontend/src/app/router.tsx): `knowledge-library` → `KnowledgeLibraryPage`; `idea-search` và `tra-cuu` → `redirect('/knowledge-library')`.
Component [`routes/knowledge-library/index.tsx`](../../frontend/src/app/routes/knowledge-library/index.tsx).

**Mở ra là có kết quả (chủ dự án chốt 2026-10-01, thay filter-first):** trang tải trang đầu ngay khi
mở. Chưa có điều kiện thì BE duyệt theo thời gian (mọi hàng điểm 0, xếp `anchor desc`) nên hồ sơ mới
nhất lên trước, vẫn phân trang. Bộ lọc nằm trong `draft` (`useReducer`); bấm **"Tìm kiếm"** mới commit
draft → URL, và URL là nguồn của query `useKnowledgeLibrarySearch`.

| Trạng thái | Hiển thị |
|---|---|
| Đang tải | `SkeletonTable` |
| 0 kết quả | `EmptyState` (phân biệt lọc-không-khớp vs chưa-có-dữ-liệu) |
| Có kết quả | `ResultsTable` + `Pagination` |

Bộ lọc: **Loại** (`record_type`: Tất cả / Ý tưởng / Nhiệm vụ KHCN) · từ khoá `q` (max 200) ·
Trạng thái · Đơn vị (`DepartmentTreePicker`) · **Lĩnh vực** (`domain_id`) · **Năm tạo** (5 năm gần nhất).
Bộ lọc theo loại chỉ hiện khi đã chọn loại đó: **Mức công nhận** (`CT`/`SK_CS`/`SK_TCT`) ở Ý tưởng,
**Xếp loại** ở Nhiệm vụ. Đổi Loại thì các bộ lọc đặc thù của loại cũ bị reset — giữ lại là gửi lên
một bộ lọc không áp cho nhánh nào.

Lọc **Lĩnh vực khớp cả Lĩnh vực chính lẫn phụ** (2026-08-07): `OR(Proposal.domain_id == id,
EXISTS proposal_secondary_domains)`. Người tìm hỏi "có gì về HSE chưa?" thì hồ sơ ghi HSE ở ô phụ
vẫn là câu trả lời đúng — bỏ sót nó làm thư viện mất giá trị chống trùng. Ngược lại, **thống kê
dashboard chỉ đếm Lĩnh vực chính**: một hồ sơ 1 chính + 3 phụ mà đếm cả 4 thì tổng theo lĩnh vực
vượt 100% số hồ sơ, biểu đồ tỉ trọng thành vô nghĩa.
Bảng kết quả: cột Độ khớp (`MatchBadge`, chỉ hiện khi có từ khoá: không từ khoá thì mọi hàng cùng
điểm 0, cột toàn ô trống) · **Loại** (`RecordTypeBadge`) · Hồ sơ (tên + mã) · Đơn vị ·
Lĩnh vực · Trạng thái (badge chọn theo luồng). Row link sang `/proposals/:id` hay `/tasks/:id` theo
`record_type`; `getKey` phải là `` `${record_type}-${id}` `` vì id hai luồng trùng nhau được.
Row **chỉ click/link khi `can_view_detail`**; nếu không → icon khoá + `aria-label="Không có quyền xem chi tiết"`.

---

## 5. Bề mặt 2 — Cảnh báo trùng trong wizard tạo (F1)

### 5.1 Hook `useDuplicateCheck(title)`

> Ghim `record_type: 'proposal'` (2026-08-28). Cảnh báo trùng hỏi "đã có ý tưởng nào như thế
> này chưa" — trộn Nhiệm vụ vào là báo trùng với thứ không cùng loại.

[`useDuplicateCheck.ts`](../../frontend/src/features/proposals/hooks/useDuplicateCheck.ts) — tái dùng
`searchKnowledgeLibraryApi` + **cùng query key** với trang tra cứu (cache dùng chung, không tạo axios call mới).

```ts
export const DUPLICATE_MIN_LEN = 10;   // ký tự tối thiểu (sau trim) mới check
const DEBOUNCE_MS = 600;               // debounce trước khi gọi
const PER_PAGE = 5;                     // chỉ lấy 5 hit
// enabled khi debounced.length >= 10; staleTime 60s; retry: false (fail-open)
// return { matches (loại NONE), highCount (đếm HIGH), isChecking (gồm cả lúc chờ debounce), isError }
// tuỳ chọn { excludeId }: xin PER_PAGE + 1 hit rồi bỏ chính hồ sơ đó (§5.4)
```

- **Fail-open có chủ đích**: lỗi mạng/429 → coi như không có match (lưới ngăn ngừa UX, **không phải** cổng bảo mật).
- `retry: false` để không dồn thêm request vào rate limit `30/phút`.

### 5.2 Banner `DuplicateWarningBanner`

[`DuplicateWarningBanner.tsx`](../../frontend/src/features/proposals/components/DuplicateWarningBanner.tsx) —
`role="status" aria-live="polite"`. Tông **rust** khi có ≥1 HIGH, **amber** khi chỉ RELATED.
Mỗi dòng: badge (`HIGH`→"Rất giống", `RELATED`→"Liên quan") + tên (link `/proposals/:id` mở tab mới **chỉ khi**
`can_view_detail`) + meta `mã SKCT · đơn vị · năm`.

> Hai bộ từ vựng badge cùng tồn tại theo bề mặt: banner dùng **"Rất giống"**; bảng trang tra cứu (`MatchBadge`) dùng **"Khớp cao"**.

### 5.3 Cổng nộp (gate)

Điều phối ở [`useCreateProposalForm.ts`](../../frontend/src/features/proposals/components/create-steps/useCreateProposalForm.ts):

```ts
const duplicate = useDuplicateCheck(data.title);
const duplicateConfirmed = confirmedForTitle !== null && confirmedForTitle === data.title.trim();
const submitBlockedByDuplicate = duplicate.highCount > 0 && !duplicateConfirmed;
```

- **Chỉ match HIGH mới chặn** (`highCount > 0`); RELATED-only không bao giờ chặn.
- Là **cổng xác nhận, không hard-block**: tick checkbox bắt buộc *"Tôi đã xem các ý tưởng tương tự và khẳng định
  ý tưởng của tôi không trùng lặp"* → cho nộp.
- **Tick ghi nhớ theo tên** (`confirmedForTitle === data.title.trim()`) — đổi tên sau khi tick → mất hiệu lực, tick lại.
- **Fail-open**: đang `isChecking` hoặc API lỗi → không chặn; chỉ chặn khi đã có kết quả HIGH mà chưa tick.
- Enforce **phía client** (chấp nhận có chủ đích — công cụ ngăn ngừa nội bộ, không phải security control).

Hai chỗ render:
- **Step 0** ([StepGeneralInfo.tsx](../../frontend/src/features/proposals/components/create-steps/StepGeneralInfo.tsx)) — banner ngay dưới ô tên (chỉ thông báo).
- **Step 4 Review** ([StepReview.tsx](../../frontend/src/features/proposals/components/create-steps/StepReview.tsx)) — chỉ khi có HIGH: banner + checkbox bắt buộc; nút "Tạo & nộp" disable qua `submitBlockedByDuplicate` ([create.tsx](../../frontend/src/app/routes/proposals/create.tsx)).

Phạm vi: **chỉ** `/proposals/create`. Form sửa/resubmit ngoài phạm vi.

### 5.4 Màn chấm điểm — «ý tưởng có khả năng trùng»

[`SimilarProposalsCard.tsx`](../../frontend/src/features/proposals/components/scoring/SimilarProposalsCard.tsx)
nằm ngay trên TC1 Tính mới ở màn chấm (dùng chung cấp Cơ sở + cấp TCT), chỉ để Ủy viên **đối chiếu**
— không chặn gửi phiếu. Gọi `useDuplicateCheck(proposal.title, { excludeId: proposal.id })`: hồ sơ
đang chấm đã nằm trong DB nên luôn khớp chính nó (điểm 1.0) → phải loại ra. Có hit thì render lại
`DuplicateWarningBanner` (link mở tab mới — phiếu chấm không lưu nháp). **Chỉ hiện match `HIGH`**
(khác wizard): tên hồ sơ kỹ thuật hay chung cụm từ nghề nên `RELATED` ở đây là nhiễu. Khác wizard ở chỗ **không
fail-open thầm lặng**: đang dò / API lỗi / dò xong rỗng là ba câu khác nhau, vì Ủy viên đọc «không
thấy» như một kết luận. Câu rỗng nói «tên rất giống» chứ không nói «không trùng» — engine chỉ so TÊN.

---

## 6. Phân quyền

- Resource `knowledge_library` chỉ có action `read` ([vocabulary.py](../../backend/app/core/authz/vocabulary.py)); là **quyền nền** (`BASELINE_GRANTS` ở [grants.py](../../backend/app/core/authz/grants.py)) nên mọi tài khoản active đều có (kể cả `member`).
- Danh sách = metadata toàn công ty (không row-scope), **cả hai luồng**. **Row-scope chỉ áp ở chi tiết** (`can_view_detail` per-row + cổng `GET /proposals/{id}` · `GET /tasks/{id}`).

---

## 7. Kiểm thử & eval

**Backend** ([tests/](../../backend/tests/)): `test_knowledge_library_service.py` (khớp không dấu; recall từ-khoá-ngắn giữa tiêu đề; từ khoá ngắn KHÔNG ăn điểm nhờ tiền tố từ khác (`STI` ↛ `Station`, `bơm` ↛ `bỏ`) nhưng vẫn chịu lỗi gõ; q rỗng → duyệt theo mới; loại soft-delete; mã SKCT boost HIGH; lọc `recognition_type`; `can_view_detail` theo scope; **parity guard** helper ≡ `can_view_proposal`), `test_knowledge_library_api.py` (envelope + đúng bộ khoá metadata-only, `"description" not in row`), `test_knowledge_library_security.py`, `test_knowledge_library_rbac.py`.

**Eval offline** [`scripts/eval_knowledge_library.py`](../../backend/scripts/eval_knowledge_library.py): recall@10 **≥ 0.8** trên [`kb_eval_pairs.json`](../../backend/tests/fixtures/kb_eval_pairs.json) + `EXPLAIN` xác nhận GIN dùng được cho `<<%`.

**Frontend**: `useDuplicateCheck.test.tsx` (debounce/min-len/fail-open), `DuplicateWarningBanner.test.tsx`, `create-steps/duplicateGate.test.tsx` (HIGH → checkbox), `routes/knowledge-library/index.test.tsx` (không auto-load, bộ lọc theo Loại, hàng Nhiệm vụ điều hướng `/tasks/:id`, row khoá).

---

## 8. Vì sao thiết kế như vậy (design rationale)

- **`word_similarity`/`<%` thay vì `similarity`/`%`.** `similarity()` so cả chuỗi → từ khoá ngắn vs tiêu đề dài loãng điểm (`'bơm'` vs `'...bơm ly tâm'` ≈ 0.11) → rỗng "đúng kiểu người ta gõ". `word_similarity` chấm theo **đoạn con khớp tốt nhất**.
- **`strict_word_similarity`/`<<%` thay vì `word_similarity`/`<%`** (2026-11-12). `word_similarity` cắt đoạn con GIỮA từ, nên từ khoá 3 ký tự (4 trigram) chỉ cần trùng tiền tố 2 ký tự của một từ bất kỳ là được 0.5: gõ `STI` thì «…Bunkering **St**ation…», «Golden **St**ar», «**ST**G3» đều thành «Liên quan». Bản strict bắt đoạn con phải gồm **nguyên từ** (`sti` ↔ `station` = 0.2). Truy vấn dài gần như không đổi điểm (đoạn con trùng ranh giới từ sẵn).
- **pg_trgm thay vì full-text search.** Cần fuzzy tiếng Việt (chịu lỗi gõ + dấu) — trigram hợp hơn tsvector; không có FTS trong migration.
- **Metadata-only.** Danh sách toàn công ty nhưng không rò nội dung; chi tiết vẫn qua RBAC. Đánh đổi: engine chỉ so **tên + mã SKCT**, có thể bỏ sót trùng-ý-khác-tên (đã chấp nhận).
- **Chuẩn hoá param, không chuẩn hoá cột.** Nguồn chuẩn hoá duy nhất = trigger; `unaccent` trên param → GIN index còn dùng được.
- **Ngưỡng 0.7 / 0.45** (miền enum cố định, cutoff chỉnh được). RELATED nâng 0.4 → 0.45 ngày 2026-11-12, đo trên 141 tiêu đề thật (`import-data/ho-so-*`) × 50 truy vấn (từ viết tắt, cụm vừa, gõ sai, diễn đạt lại): `word_similarity`@0.4 có 533 hàng nhiễu / recall 100%; `strict`@0.45 còn 91 / recall 99% (mất 1 câu diễn đạt lại điểm 0.40). 0.45 cắt đúng dải 0.40 của cặp từ ngắn chung tiền tố (`bom` ↔ `bo`). Nhiễu còn lại chủ yếu do `unaccent` gộp âm tiết (`giàn`/`gian`, `giáo`/`giao`) — ngưỡng không gỡ được, đã chấp nhận. *Ghi chú lịch sử:* plan gốc 2026-06-29 dùng `similarity`/`0.45`/`0.18` — **code đã ship thay thế toàn bộ**; coi service + migration `001` là chân lý.
- **Cảnh báo, không phải tường.** Enforce client-only + fail-open + debounce 600ms + min 10 ký tự + `per_page=5` để tôn trọng rate limit 30/phút.
- **Mở ra là có kết quả** (chủ dự án chốt 2026-10-01, bỏ filter-first): trang trắng chờ bấm nút làm
  người dùng tưởng thư viện rỗng. Truy vấn rỗng đi thẳng nhánh duyệt theo thời gian (không chạy
  trigram) và chỉ lấy một trang 20 hàng nên không nặng.

**Ngoài phạm vi:** không match theo mô tả/nội dung; không áp cho form sửa/resubmit; không enforce tick ở BE.
Chi tiết design: spec `2026-07-08-quality-batch-dup-warning-funnel-mobile-design.md` §F1 (đã dọn — xem git history).

---

## Liên quan

- [funnel-analytics.md](funnel-analytics.md) — F2 cùng batch (khác feature hoàn toàn).
- [../rbac.md](../rbac.md) — ma trận quyền, row-scope, `can_view_proposal`.
- [../workflow-spec.md](../workflow-spec.md) — state machine Ý tưởng (nguồn của `status`/`recognition_type`).
- [../adr/0006-signed-upload-url-storage.md](../adr/0006-signed-upload-url-storage.md) — pattern tương tự "BE không rò dữ liệu nhạy cảm".
