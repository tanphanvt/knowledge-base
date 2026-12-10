# Tutorial: đưa một Ý tưởng đi hết vòng đời trên máy local

> Ngày cập nhật: 2026-09-27
> Phạm vi: một Ý tưởng luồng thường (`NORMAL`) đi từ lúc nộp tới `AWARDED_TCT` qua 12 bước, gọi API bằng `curl`, kèm đường đi tương ứng trên giao diện. Không gồm các nhánh trượt, đi tắt, Ban phối hợp, Nhiệm vụ KHCN.
> Thời gian: khoảng 20 phút nếu vừa đọc vừa dán; riêng lệnh chạy hết khoảng 6 phút, phần lớn là chờ giới hạn đăng nhập 5 lần/phút.

Bài này cho bạn lần lượt đóng vai từng người trong luồng — chủ ý tưởng, năm lớp đánh giá khả thi, Thư ký hai Hội đồng, 21 Ủy viên chấm điểm, Trưởng Ban QTNL — để đưa Ý tưởng «Cảnh báo sớm rò rỉ khí tại khu vực bồn chứa» đi hết [happy path](../workflow-spec.md) qua 10 trạng thái (bỏ `IMPLEMENTATION_CONSENSUS` vì nhóm thực hiện chỉ có một người). Mọi lệnh và output bên dưới đã chạy thật trên seed `init` ngày 2026-09-27; trên máy bạn, `id`, mã SKCT, `evaluator_id` và mốc thời gian sẽ khác.

**Sau bài này bạn sẽ:**

- biết mỗi bước ai làm, gọi endpoint nào, hệ thống kiểm gì trước khi cho qua;
- thấy mã SKCT sinh lúc nào, điểm Hội đồng chốt ra sao, tiền thưởng tính thế nào;
- có sẵn bộ lệnh để dựng nhanh một hồ sơ ở bất kỳ trạng thái nào khi cần tái hiện lỗi.

## Chuẩn bị

1. Stack local đang chạy theo [Quick Start](../../README.md#quick-start): `make dev` rồi `make db-init-docker` (hoặc `make up` + `make db-init` + `make dev-local`). Backend nghe ở `http://localhost:8000`, Postgres chạy trong container `ptsc_postgres` (checkout thứ hai đặt `PTSC_CONTAINER_PREFIX` thì đặt `PG=<prefix>_postgres` trước khi dán khối ở bước 0).
2. DB đã seed profile `init` (mặc định của `make db-init*`): đủ Bộ phận, Hội đồng và người giữ ghế, chưa có Ý tưởng nào. Tài khoản seed dùng mật khẩu demo `password123`; nếu bạn seed với `PTSC_SEED_PASSWORD`, đặt `PW=<mật khẩu đó>` trước khi dán khối ở bước 0.
3. Có `curl`, `jq`, `docker` trên PATH. Mọi khối lệnh chạy được trên cả zsh (mặc định của macOS) lẫn bash, và cố ý không có dòng chú thích `#` vì zsh tương tác mặc định không coi `#` là chú thích.
4. Bài này **ghi vào DB dev** (1 Ý tưởng, 21 phiếu chấm, kèm thông báo và audit log). Muốn giữ DB dev nguyên vẹn, chạy trên một DB riêng — xem [Tuỳ chọn: chạy trên DB riêng](#tuỳ-chọn-chạy-trên-db-riêng) ở cuối bài.

## Ai làm gì

| Bước | Vai | Ghế (loại nhóm / vai trò) | Lấy email bằng |
| --- | --- | --- | --- |
| 1, 3, 4 | Chủ ý tưởng — nhân viên Ban An toàn Chất lượng, không giữ chức danh nào | — | truy vấn ở bước 1 |
| 2 · Lớp 1 | Thư ký HĐ SKCT | `COUNCIL_CS` / `SECRETARY` | `seat COUNCIL_CS SECRETARY` |
| 2 · Lớp 2 | Trưởng phòng R&D (Phòng Nghiên cứu và Phát triển) | `TEAM` / `HEAD` của `BAN_NCPT_NCPT` | `seat TEAM HEAD BAN_NCPT_NCPT` |
| 2 · Lớp 3 | Trưởng Ban NCPT&CĐS | `FUNCTIONAL_DEPT` / `HEAD` của `BAN_NCPT` | `seat FUNCTIONAL_DEPT HEAD BAN_NCPT` |
| 2 · Lớp 4 | Thư ký Bộ phận chủ trì | `FUNCTIONAL_DEPT` / `SECRETARY` của `BAN_ATCL` | `seat FUNCTIONAL_DEPT SECRETARY BAN_ATCL` |
| 2 · Lớp 5 | Trưởng Bộ phận chủ trì | `FUNCTIONAL_DEPT` / `HEAD` của `BAN_ATCL` | `seat FUNCTIONAL_DEPT HEAD BAN_ATCL` |
| 5, 7, 8 | Thư ký HĐ SKCT | `COUNCIL_CS` / `SECRETARY` | `seat COUNCIL_CS SECRETARY` |
| 6 | Ủy viên HĐ SKCT (10 người) | `COUNCIL_CS` / `MEMBER` | roster của hồ sơ, ở bước 6 |
| 8 | Trưởng Ban QTNL | `REWARD_DESK` / `HEAD` | `seat REWARD_DESK HEAD` |
| 9, 11, 12 | Thư ký HĐ KHCN | `COUNCIL_KHCN` / `SECRETARY` | `seat COUNCIL_KHCN SECRETARY` |
| 10 | Ủy viên HĐ KHCN (11 người) | `COUNCIL_KHCN` / `MEMBER` | roster của hồ sơ, ở bước 10 |

Quyền của mỗi vai đến từ ghế đang giữ, không gán tay — xem [rbac.md](../rbac.md).

## 0. Nạp bộ công cụ

Mở một terminal, dán nguyên khối này. Nó chỉ định nghĩa biến và hàm, chưa gọi API nào.

```bash
API=${API:-http://localhost:8000/api/v1}
DB=${DB:-ptsc_dev}
PW=${PW:-password123}
PG=${PG:-ptsc_postgres}
OWNER_DEPT=BAN_ATCL
sql() { docker exec "$PG" psql -U ptsc -d "$DB" -Atc "$1"; }
seat() {
  sql "SELECT u.email FROM user_group_roles ugr
       JOIN group_roles gr ON gr.id = ugr.group_role_id
       JOIN users u ON u.id = ugr.user_id
       LEFT JOIN departments d ON d.id = ugr.group_id
       WHERE ugr.is_active AND u.is_active AND u.deleted_at IS NULL
         AND ugr.group_type_code = '$1' AND gr.code = '$2'
         AND ('${3:-}' = '' OR d.code = '${3:-}')
       ORDER BY u.id LIMIT 1"
}
token_for() {
  local body
  while :; do
    body=$(curl -s -X POST "$API/auth/login" -H 'Content-Type: application/json' \
      -d "{\"email\":\"$1\",\"password\":\"$PW\"}")
    if [ "$(jq -r '.error.code // empty' <<< "$body")" = RATE_LIMITED ]; then
      echo "(đăng nhập chạm giới hạn 5 lần/phút, đợi 20 giây...)" >&2
      sleep 20
    else
      jq -r '.data.access_token' <<< "$body"
      return
    fi
  done
}
api() {
  if [ -n "${4:-}" ]; then
    curl -s -X "$1" "$API$2" -H "Authorization: Bearer $3" -H 'Content-Type: application/json' -d "$4"
  else
    curl -s -X "$1" "$API$2" -H "Authorization: Bearer $3"
  fi
}
```

- `sql` chạy một câu SQL trong container Postgres. Bài chỉ dùng nó để **tìm** người, không ghi gì vào DB bằng SQL — mọi thay đổi đều đi qua API như khi bấm trên giao diện.
- `seat LOẠI_NHÓM MÃ_VAI_TRÒ [MÃ_BỘ_PHẬN]` in email người đầu tiên đang giữ ghế đó, đọc từ `user_group_roles` — nơi ghi ai giữ vai trò nhóm nào.
- `token_for EMAIL` đăng nhập và in access token. Đăng nhập bị giới hạn **5 lần/phút/IP**; gặp `RATE_LIMITED`, hàm in «đợi 20 giây» rồi tự thử lại, nên thấy dòng đó là bình thường.
- `api METHOD ĐƯỜNG_DẪN TOKEN [JSON]` gọi API với Bearer token.

Access token chỉ sống **15 phút** ([auth-sessions.md](../features/auth-sessions.md)), nên mỗi bước bên dưới tự đăng nhập lại đúng người nó cần thay vì dùng lại token của bước trước.

Kiểm nhanh: `seat COUNCIL_CS SECRETARY` phải in ra một email. Dòng trống nghĩa là DB chưa seed hoặc seed khác — xem [Nếu gặp lỗi](#nếu-gặp-lỗi).

## 1. Chủ ý tưởng nộp Ý tưởng → `SUBMITTED`

Chọn một nhân viên Ban An toàn Chất lượng không giữ chức danh nào, để vai chủ ý tưởng tách bạch khỏi các vai duyệt, rồi nộp Ý tưởng với Lĩnh vực chính `HSE` và Bộ phận chủ trì là chính Ban của người nộp.

```bash
OWNER=$(sql "SELECT u.email FROM users u
  JOIN departments d ON d.id = u.department_id
  WHERE d.code = '$OWNER_DEPT' AND u.is_active AND u.deleted_at IS NULL
    AND NOT EXISTS (SELECT 1 FROM user_group_roles r WHERE r.user_id = u.id AND r.is_active)
  ORDER BY u.id LIMIT 1")
T_OWNER=$(token_for "$OWNER")
ME=$(api GET /auth/me "$T_OWNER")
OWNER_ID=$(jq '.data.id' <<< "$ME")
DEPT_ID=$(jq '.data.department.id' <<< "$ME")
HSE_ID=$(api GET /domains/ "$T_OWNER" | jq '.data[] | select(.code == "HSE") | .id')
BODY=$(jq -n --argjson dom "$HSE_ID" --argjson dept "$DEPT_ID" '{
  title: "Cảnh báo sớm rò rỉ khí tại khu vực bồn chứa",
  current_situation: "Kiểm tra rò rỉ thủ công 2 lần/ca, phát hiện chậm.",
  improvement_content: "Lắp cảm biến khí + cảnh báo qua SMS cho trưởng ca.",
  domain_id: $dom,
  lead_department_id: $dept
}')
RES=$(api POST /proposals/ "$T_OWNER" "$BODY")
PID=$(jq '.data.id' <<< "$RES")
jq -c '.data | {id, status, intake_mode, skct_code}' <<< "$RES"
```

```text
{"id":2,"status":"SUBMITTED","intake_mode":"NORMAL","skct_code":null}
```

- `POST /proposals/` là cửa **tạo-là-nộp**: hồ sơ vào thẳng `SUBMITTED`, không qua `DRAFT` (nháp có endpoint riêng — [draft-mode.md](../features/draft-mode.md)).
- `intake_mode` là `NORMAL` vì không chọn đi tắt, nên hồ sơ phải qua đánh giá khả thi.
- `skct_code` còn `null`: mã SKCT chỉ sinh khi hồ sơ vào `IMPLEMENTING` (bước 3).

**Trên giao diện:** đăng nhập bằng tài khoản chủ ý tưởng → `/proposals/create`, wizard 5 bước, nút cuối «Tạo & nộp ý tưởng».

## 2. Đánh giá khả thi năm lớp → `FEASIBILITY_APPROVED`

Vòng khả thi cơ bản có 5 lớp, mỗi lớp là một người cụ thể với một hình phiếu riêng ([feasibility-layers.md](../features/feasibility-layers.md)):

| Lớp | `layer_key` | Người | Hình phiếu | Bài này gửi |
| --- | --- | --- | --- | --- |
| 1 | `hdsk` | Thư ký HĐ SKCT | Đánh giá — chỉ hạng mục Tính mới | `novelty: new` + ghi chú |
| 2 | `truong_phong_rd` | Lãnh đạo phòng R&D | **Kết luận** — `verdict` | `internal`: Ban chủ trì tự làm, không cần Ban phối hợp |
| 3 | `truong_ban_ncpt` | Lãnh đạo Ban NCPT&CĐS | Phê duyệt | `approve: true` |
| 4 | `thu_ky_bp` | Thư ký Bộ phận chủ trì | Tham mưu — chấm đủ 3 tiêu chí | `approve: true` + 3 tiêu chí + 3 ghi chú |
| 5 | `truong_bp` | Trưởng Bộ phận chủ trì | Phê duyệt | `approve: true` |

Lớp 1 vừa chấm vừa mở vòng: phiếu của Thư ký HĐ SKCT đưa hồ sơ từ `SUBMITTED` sang `FEASIBILITY_REVIEWING`.

```bash
T_SKCT=$(token_for "$(seat COUNCIL_CS SECRETARY)")
api POST "/proposals/$PID/feasibility-evaluation" "$T_SKCT" \
  '{"novelty":"new","novelty_comment":"Chưa có giải pháp tương tự trong Thư viện tri thức."}' \
  | jq -c '.data | {status, feasibility_current_layer}'
api GET "/proposals/$PID/feasibility-layers" "$T_SKCT" \
  | jq -c '.data[] | {layer_no, layer_key, decision}'
```

```text
{"status":"FEASIBILITY_REVIEWING","feasibility_current_layer":2}
{"layer_no":1,"layer_key":"hdsk","decision":"approved"}
{"layer_no":2,"layer_key":"truong_phong_rd","decision":"pending"}
{"layer_no":3,"layer_key":"truong_ban_ncpt","decision":"pending"}
{"layer_no":4,"layer_key":"thu_ky_bp","decision":"pending"}
{"layer_no":5,"layer_key":"truong_bp","decision":"pending"}
```

Bốn lớp còn lại gọi **cùng một endpoint**. Service tự biết đang ở lớp nào (`feasibility_current_layer`) và chỉ nhận phiếu của đúng người lớp đó đang chờ (`expected_evaluator_id`), nên request không mang số lớp.

```bash
feas() {
  api POST "/proposals/$PID/feasibility-evaluation" "$(token_for "$1")" "$2" \
    | jq -c '.data | {status, feasibility_current_layer}'
}
feas "$(seat TEAM HEAD BAN_NCPT_NCPT)" \
  '{"verdict":"internal","verdict_comment":"Khả thi, Ban chủ trì tự triển khai được."}'
feas "$(seat FUNCTIONAL_DEPT HEAD BAN_NCPT)" '{"approve":true}'
feas "$(seat FUNCTIONAL_DEPT SECRETARY "$OWNER_DEPT")" '{
  "approve": true,
  "novelty": "new", "novelty_comment": "Chưa áp dụng tại đơn vị.",
  "tech_level": "medium", "tech_level_comment": "Thiết bị phổ thông, tự lắp được.",
  "timeline": "fast", "timeline_comment": "Lắp đặt trong 1 tháng."
}'
feas "$(seat FUNCTIONAL_DEPT HEAD "$OWNER_DEPT")" '{"approve":true}'
```

```text
{"status":"FEASIBILITY_REVIEWING","feasibility_current_layer":3}
{"status":"FEASIBILITY_REVIEWING","feasibility_current_layer":4}
{"status":"FEASIBILITY_REVIEWING","feasibility_current_layer":5}
(đăng nhập chạm giới hạn 5 lần/phút, đợi 20 giây...)
(đăng nhập chạm giới hạn 5 lần/phút, đợi 20 giây...)
(đăng nhập chạm giới hạn 5 lần/phút, đợi 20 giây...)
{"status":"FEASIBILITY_APPROVED","feasibility_current_layer":null}
```

- Lớp 2 là lớp duy nhất ra **kết luận**. Chọn `cross` sinh thêm 2 lớp (Thư ký → Trưởng) cho mỗi Ban phối hợp; chọn `reject` hoặc `reject_to_task` trả hồ sơ về `NOT_FEASIBLE`.
- Lớp Trưởng gửi `approve: true` thì bị **cấm** kèm tiêu chí hay `reason` (422). Trong các lớp Trưởng, chỉ Trưởng Bộ phận chủ trì (Lớp 5) chọn «không» mới trả hồ sơ về; Trưởng khác chọn «không» chỉ được ghi nhận ý kiến.

**Trên giao diện:** hồ sơ còn `SUBMITTED` thì Thư ký HĐ SKCT thấy nút «Đánh giá khả thi» trên trang `/proposals/<id>`; từ Lớp 2 trở đi nút đổi thành «Đánh giá khả thi (Lớp x/5)» và chỉ hiện với đúng người lớp đang chờ. Cả hai dẫn tới `/proposals/<id>/feasibility`.

## 3. Lập kế hoạch triển khai → `IMPLEMENTING`, sinh mã SKCT

Chủ ý tưởng nộp kế hoạch: nhóm thực hiện (chỉ mình họ, 100%), một giai đoạn có một công việc, dự toán và KPI. Hàm `plan` dựng body, tham số là trạng thái của công việc.

```bash
plan() {
  jq -n --argjson uid "$OWNER_ID" --arg st "$1" '{
    team: [{user_id: $uid, team_role: "PRINCIPAL", participation_pct: 100}],
    phases: [{
      name: "Lắp đặt cảm biến", start_date: "2026-08-01", end_date: "2026-08-31",
      tasks: [{name: "Khảo sát vị trí + lắp 6 cảm biến",
               start_date: "2026-08-01", end_date: "2026-08-15", status: $st}]
    }],
    budget: [{item: "Cảm biến khí (6 bộ)", amount_vnd: 45000000}],
    kpis: [{name: "Thời gian phát hiện rò rỉ", baseline: "~4 giờ", target: "< 5 phút"}]
  }'
}
T_OWNER=$(token_for "$OWNER")
api POST "/implementations/$PID/plan/submit" "$T_OWNER" "$(plan NOT_STARTED)" \
  | jq -c '.data | {status, skct_code}'
```

```text
{"status":"IMPLEMENTING","skct_code":"HSE-26-002"}
```

- `FEASIBILITY_APPROVED → IMPLEMENTING` **chỉ** đi qua `POST /implementations/{id}/plan/submit` — không có endpoint «duyệt triển khai» riêng ([implementation-plan.md](../features/implementation-plan.md)). `{id}` ở đây là id của Ý tưởng, không phải id kế hoạch.
- Mã SKCT sinh đúng lúc này: `HSE` là mã Lĩnh vực chính, `26` là năm, ba số cuối là số thứ tự theo cặp (lĩnh vực, năm), cấp dưới advisory lock ([ADR-0002](../adr/0002-advisory-lock-skct.md)). Output trên ra `002` vì DB lúc chạy đã có một hồ sơ `HSE` năm 2026; DB vừa seed sẽ ra `001`.

**Trên giao diện:** nút «Lập kế hoạch triển khai» trên trang Ý tưởng → `/implementations/<id>/plan-edit`.

## 4. Nộp báo cáo triển khai → `REPORT_LEAD_REVIEWING`

Báo cáo chỉ nộp được khi **mọi** công việc trong kế hoạch đã `DONE`, nên chủ ý tưởng cập nhật kế hoạch trước rồi mới nộp:

```bash
api PATCH "/implementations/$PID/plan" "$T_OWNER" "$(plan DONE)" \
  | jq -c '.data | {tasks_done, tasks_total, can_submit_report}'
api POST "/proposals/$PID/submit-report" "$T_OWNER" \
  '{"first_applied_date":"2026-09-01","note":"Chạy thử 1 tuần, 2 lần cảnh báo đúng."}' \
  | jq -c '.data | {status, first_applied_date}'
```

```text
{"tasks_done":1,"tasks_total":1,"can_submit_report":true}
{"status":"REPORT_LEAD_REVIEWING","first_applied_date":"2026-09-01"}
```

- Bỏ lệnh `PATCH` thì nhận 422 «Chưa thể nộp báo cáo: còn 1/1 công việc chưa hoàn thành».
- `first_applied_date` bắt buộc và không được ở tương lai (so theo giờ Việt Nam).
- Nhóm chỉ có chủ ý tưởng nên hồ sơ đi thẳng `REPORT_LEAD_REVIEWING`. Nhóm có thêm thành viên thì dừng ở `IMPLEMENTATION_CONSENSUS` chờ từng người đồng thuận.

**Trên giao diện:** «Cập nhật kế hoạch» để chuyển công việc sang hoàn thành, rồi «Nộp báo cáo triển khai» — hộp thoại hỏi «Ngày đưa vào áp dụng lần đầu».

### Lãnh đạo Bộ phận chủ trì duyệt báo cáo → `REPORT_SECRETARY_REVIEWING`

Trưởng hoặc một Phó của **đúng** Bộ phận chủ trì duyệt là đủ; người thuộc phía tác giả không duyệt được.

```bash
api POST "/proposals/$PID/lead-review-report" "$(token_for "$(seat FUNCTIONAL_DEPT HEAD "$OWNER_DEPT")")" \n  '{"decision":"approve"}' | jq -c '.data | {status}'
```

```text
{"status":"REPORT_SECRETARY_REVIEWING"}
```

- `decision` nhận `approve` · `return` (về `IMPLEMENTING`, bản nộp bổ sung về `IMPLEMENTATION_SUPPLEMENTING`) · `reject` (kết thúc ở `REJECTED_AT_IMPLEMENTATION`); hai lựa chọn sau bắt buộc `comment`.
- Lãnh đạo thứ hai bấm sau nhận 400 `PROPOSAL_STATE_ERROR` — hồ sơ đã rời bước.

**Trên giao diện:** Trưởng/Phó Bộ phận chủ trì thấy «Phê duyệt báo cáo» · «Trả lại tác giả» · «Từ chối báo cáo» trên trang `/proposals/<id>`.

## 5. Thư ký HĐ SKCT mở vòng chấm cấp Cơ sở → `CS_EVALUATING`

```bash
T_SKCT=$(token_for "$(seat COUNCIL_CS SECRETARY)")
api POST "/proposals/$PID/start-cs-evaluation" "$T_SKCT" \
  | jq -c '.data | {status, round: (.current_cs_evaluation_round
      | {round_number, required_evaluator_count, submitted_evaluator_count})}'
```

```text
{"status":"CS_EVALUATING","round":{"round_number":1,"required_evaluator_count":14,"submitted_evaluator_count":0}}
```

- `start_cs_evaluation` là cổng **duy nhất** vào `CS_EVALUATING`, kể cả với hồ sơ đi tắt. Hồ sơ chưa đủ điều kiện thì nhận 422 nêu lý do ([council-scoring.md §3.1](../features/council-scoring.md#31-mở-vòng)).
- Lúc mở vòng, hệ thống **chụp** danh sách Ủy viên HĐ SKCT thành roster của vòng — `required_evaluator_count` là cỡ roster đó. Xếp thêm hay gỡ Ủy viên sau thời điểm này không làm đổi vòng đang chạy.

**Trên giao diện:** «Mở đánh giá cấp Cơ sở».

## 6. Hội đồng SKCT chấm điểm

Vòng đủ phiếu khi có ít nhất ⌈2/3 × roster⌉ phiếu, tính bằng số nguyên `(2N + 2) / 3`. Lệnh dưới cho đúng số Ủy viên đó (lấy từ đầu roster) chấm `25/30/25` trên thang `30/40/30`:

```bash
N=$(api GET "/proposals/$PID/council-members?level=CS" "$T_SKCT" | jq '.data | length')
Q=$(( (2 * N + 2) / 3 ))
echo "Roster $N Ủy viên, cần ít nhất $Q phiếu"
while read -r E; do
  api POST "/proposals/$PID/cs-evaluations" "$(token_for "$E")" \
    '{"score_novelty":25,"score_effectiveness":30,"score_applicability":25}' \
    | jq -c '.data | {evaluator_id, total_score}'
done < <(sql "SELECT u.email FROM proposal_council_assignments a
  JOIN users u ON u.id = a.user_id
  WHERE a.proposal_id = $PID AND a.council_level = 'CS'
  ORDER BY u.id LIMIT $Q")
api GET "/proposals/$PID" "$T_SKCT" | jq -c '.data.current_cs_evaluation_round
  | {submitted_evaluator_count, report_ready, final_total_score, auto_outcome, auto_rank}'
```

```text
Roster 14 Ủy viên, cần ít nhất 10 phiếu
{"evaluator_id":5,"total_score":80}
{"evaluator_id":10,"total_score":80}
(đăng nhập chạm giới hạn 5 lần/phút, đợi 20 giây...)
(đăng nhập chạm giới hạn 5 lần/phút, đợi 20 giây...)
(đăng nhập chạm giới hạn 5 lần/phút, đợi 20 giây...)
{"evaluator_id":69,"total_score":80}
{"evaluator_id":88,"total_score":80}
{"evaluator_id":89,"total_score":80}
{"evaluator_id":118,"total_score":80}
{"evaluator_id":137,"total_score":80}
(đăng nhập chạm giới hạn 5 lần/phút, đợi 20 giây...)
(đăng nhập chạm giới hạn 5 lần/phút, đợi 20 giây...)
(đăng nhập chạm giới hạn 5 lần/phút, đợi 20 giây...)
{"evaluator_id":139,"total_score":80}
{"evaluator_id":159,"total_score":80}
{"evaluator_id":186,"total_score":80}
{"submitted_evaluator_count":10,"report_ready":true,"final_total_score":80,"auto_outcome":"SK_CS","auto_rank":"LOAI_A"}
```

- Sau mỗi phiếu, hệ thống tính lại cả vòng: chưa đủ quorum thì mọi điểm chốt là `null`; đủ rồi thì lấy trung bình **từng tiêu chí**, làm tròn nửa-lên, rồi cộng — ở đây 25 + 30 + 25 = 80 ⇒ `SK_CS` / `LOAI_A` ([council-scoring.md §4](../features/council-scoring.md#4-điểm-chốt-tính-thế-nào)).
- `level` phải viết hoa (`CS`/`TCT`); gửi `cs` nhận 422.
- API không có «phiếu kín»: ai xem được hồ sơ ở mức `full` đều đọc được từng phiếu kèm tên người chấm.

**Trên giao diện:** mỗi Ủy viên bấm «Chấm điểm cấp Cơ sở» → `/proposals/<id>/scorecard`.

## 7. Chốt kết quả cấp Cơ sở → `RECOGNIZED_SK_CS`

```bash
T_SKCT=$(token_for "$(seat COUNCIL_CS SECRETARY)")
api POST "/proposals/$PID/conclude-cs" "$T_SKCT" \
  '{"comments":"Hội đồng thống nhất công nhận Sáng kiến cấp Cơ sở."}' \
  | jq -c '.data | {status, recognition_type, reward_suggested_amount_vnd}'
```

```text
{"status":"RECOGNIZED_SK_CS","recognition_type":"SK_CS","reward_suggested_amount_vnd":43000000}
```

- Thư ký **không chọn** kết quả: trạng thái suy ra từ `auto_outcome` của vòng (`SK_CS` ⇒ `RECOGNIZED_SK_CS`), body chỉ mang `comments`. Vòng chưa đủ phiếu thì không chốt được.
- `reward_suggested_amount_vnd` = 42.900.000đ: tiền thưởng nội suy theo điểm trong khung Loại A (71–85 điểm ⇒ 30–50 triệu), làm tròn nửa-lên tới trăm nghìn. FE chỉ đọc con số này, không giữ bảng tiền nào ([reward-approval-flow.md](../features/reward-approval-flow.md)).

**Trên giao diện:** «Chốt kết quả cấp Cơ sở».

## 8. Khen thưởng cấp Cơ sở — hai người, hai bước

Trưởng Ban QTNL nhập quyết định khen thưởng, Thư ký HĐ SKCT duyệt:

```bash
T_QTNL=$(token_for "$(seat REWARD_DESK HEAD)")
api POST "/proposals/$PID/record-cs-reward" "$T_QTNL" \
  '{"reward_decision_no":"123/QĐ-DVKT","reward_decision_date":"2026-09-15","reward_type":"LOAI_A"}' \
  | jq -c '.data | {status, reward_status, reward_amount_vnd}'
T_SKCT=$(token_for "$(seat COUNCIL_CS SECRETARY)")
api POST "/proposals/$PID/approve-cs-reward" "$T_SKCT" '{}' \
  | jq -c '.data | {status, reward_status, completed_at}'
```

```text
{"status":"RECOGNIZED_SK_CS","reward_status":"PENDING","reward_amount_vnd":43000000}
(đăng nhập chạm giới hạn 5 lần/phút, đợi 20 giây...)
(đăng nhập chạm giới hạn 5 lần/phút, đợi 20 giây...)
(đăng nhập chạm giới hạn 5 lần/phút, đợi 20 giây...)
{"status":"RECOGNIZED_SK_CS","reward_status":"APPROVED","completed_at":"2026-09-27T05:34:10.648659+00:00"}
```

- `reward_type` phải **khớp** xếp loại Hội đồng đã chốt; số tiền do hệ thống điền theo điểm, người nhập không gõ tiền.
- Trạng thái đứng yên ở `RECOGNIZED_SK_CS`: khen thưởng cấp Cơ sở là một **ghi chú** trên hồ sơ, không phải bước chuyển. Thứ thay đổi là `completed_at` — hồ sơ `RECOGNIZED_SK_CS` có khen thưởng đã duyệt được tính là đã đi hết luồng.
- Ghế nhập (`REWARD_DESK/HEAD`) và ghế duyệt (`COUNCIL_CS/SECRETARY`) bị **cấm kiêm nhiệm**: hệ thống từ chối xếp một người vào cả hai.

**Trên giao diện:** tab «Khen thưởng» của hồ sơ → «Nhập khen thưởng cấp Cơ sở» (Trưởng Ban QTNL) → «Duyệt» hoặc «Trả lại» (Thư ký HĐ SKCT).

## 9. Thư ký HĐ KHCN mở vòng chấm cấp TCT → `TCT_EVALUATING`

```bash
T_KHCN=$(token_for "$(seat COUNCIL_KHCN SECRETARY)")
api POST "/proposals/$PID/start-tct-evaluation" "$T_KHCN" \
  | jq -c '.data | {status, completed_at, round: (.current_tct_evaluation_round
      | {round_number, required_evaluator_count})}'
```

```text
{"status":"TCT_EVALUATING","completed_at":null,"round":{"round_number":1,"required_evaluator_count":15}}
```

- Chỉ hồ sơ được công nhận Sáng kiến cấp Cơ sở (`recognition_type = SK_CS`) mới lên TCT; hồ sơ Loại B còn phải có ≥ 2/3 phiếu ra SK loại B tick «Tiềm năng nhân rộng đặc biệt» hoặc tệp tờ trình đề cử, thiếu cả hai thì 409 `TCT_REPLICATION_QUORUM_NOT_MET`. Hồ sơ trong bài là Loại A nên không cần.
- `completed_at` quay về `null`: hồ sơ lại đang chạy, sẽ được đóng dấu lần nữa khi trao giải.
- Roster lần này là HĐ KHCN — Hội đồng apex dùng chung cho toàn hệ thống.

**Trên giao diện:** «Mở đánh giá cấp TCT».

## 10. Hội đồng KHCN chấm điểm

Cùng cơ chế với bước 6, khác Hội đồng và endpoint. Cấp TCT không áp ngưỡng Tính mới.

```bash
N=$(api GET "/proposals/$PID/council-members?level=TCT" "$T_KHCN" | jq '.data | length')
Q=$(( (2 * N + 2) / 3 ))
echo "Roster $N Ủy viên, cần ít nhất $Q phiếu"
while read -r E; do
  api POST "/proposals/$PID/tct-evaluations" "$(token_for "$E")" \
    '{"score_novelty":24,"score_effectiveness":32,"score_applicability":24}' \
    | jq -c '.data | {evaluator_id, total_score}'
done < <(sql "SELECT u.email FROM proposal_council_assignments a
  JOIN users u ON u.id = a.user_id
  WHERE a.proposal_id = $PID AND a.council_level = 'TCT'
  ORDER BY u.id LIMIT $Q")
api GET "/proposals/$PID" "$T_KHCN" | jq -c '.data.current_tct_evaluation_round
  | {submitted_evaluator_count, report_ready, final_total_score, auto_outcome, auto_rank}'
```

```text
Roster 15 Ủy viên, cần ít nhất 11 phiếu
{"evaluator_id":5,"total_score":80}
{"evaluator_id":9,"total_score":80}
{"evaluator_id":10,"total_score":80}
(đăng nhập chạm giới hạn 5 lần/phút, đợi 20 giây...)
(đăng nhập chạm giới hạn 5 lần/phút, đợi 20 giây...)
(đăng nhập chạm giới hạn 5 lần/phút, đợi 20 giây...)
{"evaluator_id":17,"total_score":80}
{"evaluator_id":23,"total_score":80}
{"evaluator_id":69,"total_score":80}
{"evaluator_id":89,"total_score":80}
{"evaluator_id":137,"total_score":80}
(đăng nhập chạm giới hạn 5 lần/phút, đợi 20 giây...)
(đăng nhập chạm giới hạn 5 lần/phút, đợi 20 giây...)
(đăng nhập chạm giới hạn 5 lần/phút, đợi 20 giây...)
{"evaluator_id":159,"total_score":80}
{"evaluator_id":186,"total_score":80}
{"evaluator_id":210,"total_score":80}
{"submitted_evaluator_count":11,"report_ready":true,"final_total_score":80,"auto_outcome":"SK_TCT","auto_rank":"LOAI_A"}
```

**Trên giao diện:** «Chấm điểm cấp TCT».

## 11. Chốt TCT và trao giải → `AWARDED_TCT`

```bash
T_KHCN=$(token_for "$(seat COUNCIL_KHCN SECRETARY)")
api POST "/proposals/$PID/conclude-tct" "$T_KHCN" \
  '{"comments":"Công nhận Sáng kiến cấp Tổng công ty."}' \
  | jq -c '.data | {status, recognition_type, award_suggested_amount_vnd}'
api POST "/proposals/$PID/record-tct-award" "$T_KHCN" \
  '{"award_decision_no":"456/QĐ-DVKT","award_decision_date":"2026-09-20","award_type":"LOAI_A"}' \
  | jq -c '.data | {status, award_type, award_amount_vnd, completed_at}'
```

```text
{"status":"RECOGNIZED_SK_TCT","recognition_type":"SK_TCT","award_suggested_amount_vnd":43000000}
{"status":"AWARDED_TCT","award_type":"LOAI_A","award_amount_vnd":43000000,"completed_at":"2026-09-27T05:36:14.230185+00:00"}
```

- Trao giải cấp TCT chỉ **một bước**, do Thư ký HĐ KHCN ghi nhận — khác khen thưởng cấp Cơ sở hai bước ở bước 8. Bước này bị chặn nếu khen thưởng cấp Cơ sở chưa được duyệt.
- Cấp TCT dùng chung khung tiền Sáng kiến với cấp Cơ sở, nên cùng 80 điểm Loại A ra cùng 42.900.000đ.
- `AWARDED_TCT` là điểm cuối của happy path; `completed_at` được đóng dấu lại.

**Trên giao diện:** «Chốt kết quả cấp TCT», rồi «Trao giải thưởng».

## 12. Đọc lại lịch sử

```bash
api GET "/proposals/$PID/history" "$T_KHCN" \
  | jq -r '.data[] | "\(.from_status // "∅") → \(.to_status)  \(.note)"'
```

```text
∅ → SUBMITTED  Tạo & nộp ý tưởng
SUBMITTED → FEASIBILITY_REVIEWING  Bắt đầu đánh giá khả thi (Lớp 1)
FEASIBILITY_REVIEWING → FEASIBILITY_APPROVED  Đạt khả thi (qua đủ 5 lớp)
FEASIBILITY_APPROVED → IMPLEMENTING  Nộp kế hoạch triển khai
IMPLEMENTING → REPORT_LEAD_REVIEWING  Chạy thử 1 tuần, 2 lần cảnh báo đúng.
REPORT_LEAD_REVIEWING → REPORT_SECRETARY_REVIEWING  Lãnh đạo BPCT duyệt báo cáo
REPORT_SECRETARY_REVIEWING → CS_EVALUATING  Bắt đầu đánh giá cấp cơ sở
CS_EVALUATING → RECOGNIZED_SK_CS  Hội đồng thống nhất công nhận Sáng kiến cấp Cơ sở.
RECOGNIZED_SK_CS → RECOGNIZED_SK_CS  Ban QTNL nhập khen thưởng cấp Cơ sở (QĐ 123/QĐ-DVKT) — chờ duyệt
RECOGNIZED_SK_CS → RECOGNIZED_SK_CS  Duyệt khen thưởng cấp Cơ sở (QĐ 123/QĐ-DVKT)
RECOGNIZED_SK_CS → TCT_EVALUATING  Bắt đầu đánh giá cấp TCT
TCT_EVALUATING → RECOGNIZED_SK_TCT  Công nhận Sáng kiến cấp Tổng công ty.
RECOGNIZED_SK_TCT → AWARDED_TCT  Trao Loại A (QĐ 456/QĐ-DVKT)
```

- Mỗi dòng là một bản ghi `proposal_status_history`, ghi cùng transaction với thông báo và audit log của bước đó.
- Hai dòng `RECOGNIZED_SK_CS → RECOGNIZED_SK_CS` là **ghi chú** khen thưởng (trạng thái trước = sau), không phải bước chuyển.

**Trên giao diện:** tab «Bên liên quan & Lịch sử» của hồ sơ.

## Bạn vừa làm được gì

Một Ý tưởng đã đi hết luồng thường: năm lớp khả thi, kế hoạch và báo cáo triển khai, hai vòng chấm của hai Hội đồng khác nhau, khen thưởng cấp Cơ sở hai bước và trao giải cấp TCT một bước. Mỗi bước do đúng một ghế làm, và bạn đã thấy ba việc hệ thống tự làm thay người: sinh mã SKCT (bước 3), tính điểm chốt + xếp loại (bước 6, 10), đề xuất tiền thưởng theo điểm (bước 7, 11).

Bộ hàm ở bước 0 dùng lại được cho mọi hồ sơ khác: đổi body ở một bước để thử nhánh trượt, hoặc chạy tới đúng bước cần tái hiện lỗi rồi dừng.

## Nếu gặp lỗi

| Triệu chứng | Nguyên nhân | Cách xử lý |
| --- | --- | --- |
| Lệnh chạy xong mà không in gì | Backend không chạy, hoặc `API` trỏ sai cổng | `curl -s "$API/config"` phải in JSON |
| `seat …` in ra dòng trống | DB chưa seed, hoặc ghế đó không có ai trong seed của bạn | `make db-init-docker` (hoặc `make db-init`); hoặc xếp người vào ghế ở `/admin/groups` |
| `token_for` in ra `null` | Sai mật khẩu — thường do seed với `PTSC_SEED_PASSWORD` | Đặt `PW=<mật khẩu đó>` rồi dán lại khối ở bước 0 |
| 401 `INVALID_TOKEN` «Phiên đăng nhập không hợp lệ hoặc đã hết hạn…» giữa chừng | Access token quá 15 phút | Chạy lại dòng `T_…=$(token_for …)` ở đầu bước đó |
| «đợi 20 giây» lặp lại | Giới hạn đăng nhập 5 lần/phút/IP | Bình thường — hàm tự chờ rồi thử lại |
| 422 «Chưa thể nộp báo cáo: còn 1/1 công việc chưa hoàn thành» | Công việc trong kế hoạch chưa `DONE` | Chạy lệnh `PATCH` ở đầu bước 4 |
| 422 ở `council-members?level=cs` | `level` viết thường | Dùng `CS` / `TCT` |
| 400 `PROPOSAL_STATE_ERROR` «Trạng thái hiện tại '…' không hợp lệ cho thao tác này — cần: '…'» | Chạy lại một bước đã xong, hoặc nhảy cóc (`.error.details.allowed_states` là bước thao tác này đòi) | Xem trạng thái hiện tại bằng `api GET "/proposals/$PID" "$(token_for "$OWNER")" \| jq -r .data.status` rồi đi tiếp từ bước tương ứng |

## Dọn dẹp

Hồ sơ vừa tạo nằm lại trong DB. Với DB dev thì không cần xoá; muốn làm sạch (cần deps trên host — `make install`):

```bash
make reset-db
```

Lệnh này **xoá toàn bộ dữ liệu** của `ptsc_dev` rồi migrate + seed lại — mọi hồ sơ bạn tự tạo trước đó cũng mất. Nếu chạy trên DB riêng, chỉ cần dừng backend ở cổng 8010 (Ctrl-C) rồi xoá DB đó:

```bash
docker exec "${PG:-ptsc_postgres}" dropdb -U ptsc ptsc_tutorial
```

## Tuỳ chọn: chạy trên DB riêng

Muốn giữ `ptsc_dev` nguyên vẹn: tạo một DB tạm trong cùng container Postgres rồi chạy thêm một backend ở cổng 8010 trỏ vào nó. Cần deps trên host (`make install`); từ thư mục gốc repo:

```bash
docker exec "${PG:-ptsc_postgres}" createdb -U ptsc ptsc_tutorial
cd backend
DATABASE_URL=postgresql+asyncpg://ptsc:ptsc@localhost:5432/ptsc_tutorial uv run alembic upgrade head
DATABASE_URL=postgresql+asyncpg://ptsc:ptsc@localhost:5432/ptsc_tutorial uv run python scripts/seed.py --profile init
DATABASE_URL=postgresql+asyncpg://ptsc:ptsc@localhost:5432/ptsc_tutorial DISABLE_SCHEDULER=1 uv run uvicorn app.main:app --port 8010
```

Migrate + seed mất khoảng một phút. Lệnh cuối giữ terminal cho backend; `DISABLE_SCHEDULER=1` tắt job nền để backend thứ hai không chạy trùng cron với backend dev. Mở terminal khác, đặt hai biến này **trước** khi dán khối ở bước 0:

```bash
API=http://localhost:8010/api/v1
DB=ptsc_tutorial
```

## Tiếp theo

- [workflow-spec.md](../workflow-spec.md) — toàn bộ state machine, gồm các nhánh trượt bài này bỏ qua.
- [feasibility-layers.md](../features/feasibility-layers.md) — thử cho Lớp 2 chọn `cross` để thấy vòng 7 lớp.
- [implementation-plan.md](../features/implementation-plan.md) · [council-scoring.md](../features/council-scoring.md) · [reward-approval-flow.md](../features/reward-approval-flow.md) — tra cứu chi tiết từng chặng.
- [fast-track-intake.md](../features/fast-track-intake.md) — luồng đi tắt, bỏ qua bước 2.
- [auth-sessions.md](../features/auth-sessions.md) — vì sao token sống 15 phút và đăng nhập bị giới hạn.
