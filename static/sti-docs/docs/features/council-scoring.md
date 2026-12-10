# Vòng chấm điểm Hội đồng — cấp Cơ sở & cấp TCT

> Ngày cập nhật: 2026-11-04 (thêm chấm hộ — §3.3, §7)
> Phạm vi: luồng **Ý tưởng**, hai bước `CS_EVALUATING` (HĐ SKCT chấm) và `TCT_EVALUATING` (HĐ KHCN chấm).
> Mô hình dữ liệu, bảng ngưỡng xếp loại và bảng tiền thưởng là của [workflow-spec.md §B.1–B.3](../workflow-spec.md) — file này không chép lại mà đi sâu vào cơ chế MỘT vòng: ai có phiếu, bao giờ chốt được, điểm chốt tính ra sao, và các bẫy khi vận hành.
> Nhiệm vụ KHCN chấm FM12 bằng engine **khác** (`task_award_service.py`, quorum 2/3) — không thuộc file này.

---

## 1. Bài toán

Báo cáo triển khai đã được Thư ký HĐ SKCT chấp nhận; giờ hội đồng phải cho điểm để quyết hồ sơ là **Cải tiến**, **Sáng kiến** hay **không đạt**, rồi ở cấp TCT quyết hạng của sáng kiến. Ba yêu cầu kéo nhau:

- Hội đồng đông và hiếm khi đủ mặt → phải chốt được khi **đa số đủ lớn** đã chấm, không đợi người cuối cùng.
- Kết luận phải là **hàm của điểm** → Thư ký bấm chốt nhưng không chọn kết quả.
- Ai chấm, chấm bao nhiêu phải truy lại được sau này, kể cả khi hội đồng đã thay người.

## 2. Hai cấp chấm, một bộ máy

CS và TCT dùng chung một lớp cha [`RubricEvaluationService`](../../backend/app/services/rubric_evaluation_service.py) (mở vòng, nộp phiếu, tính lại) và chung hàm tính ở [`evaluation_round_base.py`](../../backend/app/services/evaluation_round_base.py). Chỗ khác nhau:

| | Cấp Cơ sở | Cấp TCT |
| --- | --- | --- |
| Trạng thái vào | `REPORT_SECRETARY_REVIEWING` (Lãnh đạo BPCT đã duyệt báo cáo) | `RECOGNIZED_SK_CS` **và** `recognition_type = 'SK_CS'` |
| Hội đồng | HĐ SKCT của `proposal.scope_id` | HĐ KHCN apex (`councils.level='TCT'`, `scope_id IS NULL`) |
| Người mở vòng | Thư ký HĐ SKCT của đúng phạm vi hồ sơ — ô `proposals:start_cs_evaluation` | Thư ký HĐ KHCN — ô `proposals:start_tct_evaluation` |
| Người chấm | Ghế `COUNCIL_CS/{CHAIR, DEPUTY_CHAIR, MEMBER}` — ô `cs_evaluations:create` | Ghế `COUNCIL_KHCN/{CHAIR, DEPUTY_CHAIR, MEMBER}` — ô `tct_evaluations:create` |
| Người chốt | Thư ký HĐ SKCT của đúng phạm vi — ô `proposals:conclude_cs` | Thư ký HĐ KHCN — ô `proposals:conclude_tct` |
| Kết quả chốt | `RECOGNIZED_CT_CS` · `RECOGNIZED_SK_CS` · `REJECTED_AT_CS` — hoặc Thư ký **dừng** ý tưởng → `STOPPED` (terminal, bất kể kết quả điểm) | `RECOGNIZED_SK_TCT` · `REJECTED_AT_TCT` |
| Ngưỡng Tính mới | Có — `NOVELTY_FLOOR = 11` | Không |

- **Trừ Thư ký, mọi thành viên Hội đồng đều chấm** (từ 2026-10-29; trước đó Chủ tịch/Phó Chủ tịch chỉ đọc). Roster gom ba ghế `COUNCIL_SCORER_CODES` = `CHAIR` · `DEPUTY_CHAIR` · `MEMBER`; Thư ký điều hành và chốt vòng chứ không có phiếu. Vòng mở TRƯỚC thay đổi này giữ roster cũ (§3.2) — xếp thêm Chủ tịch/Phó vào vòng đang mở là việc vận hành riêng, không đi theo migration.
- **Phạm vi Thư ký:** ở cấp Cơ sở, ngoài ô quyền, service còn đòi người bấm là Thư ký HĐ SKCT **của phạm vi hồ sơ** (`_enforce_scope_secretary`, admin bỏ qua) — sai phạm vi thì 403 «Bạn không phải Thư ký Hội đồng của phạm vi ý tưởng này». Thư ký phạm vi HQ cũng vậy: đọc được mọi phạm vi để giám sát nhưng không thao tác (KT-31) — FE ẩn nút chốt theo cờ `viewer_is_scope_secretary`. HĐ KHCN neo `none` nên cấp TCT không có vế này. Từ khi còn [một phạm vi `HQ`](single-tenant-scopes.md), vế này hiếm khi chặn ai.

## 3. Vòng đời một vòng chấm

```
Thư ký mở vòng ─► chụp roster N người ─► N phiếu trống
                                              │
                         Ủy viên nộp phiếu ◄──┘   (mỗi phiếu → tính lại cả vòng)
                                              │
                    đủ ⌈2/3 × N⌉ phiếu ──────►│  report_ready_at + auto_outcome/auto_rank
                                              ▼
                           Thư ký chốt ─► status suy ra từ auto_outcome
```

### 3.1 Mở vòng

`start_cs_evaluation` (qua `_open_cs_round`) và `start_tct_evaluation` đi cùng một nhịp:

1. **Kiểm hội đồng sẵn sàng.** Cấp Cơ sở hỏi `cs_round_readiness(scope_id)` — cũng là thứ `GET /councils/cs-readiness` trả cho FE:

   | Lý do (`reason`) | Nghĩa |
   | --- | --- |
   | «Chưa cấu hình HĐ SKCT cho phạm vi hồ sơ» | Hồ sơ không có `scope_id`, hoặc phạm vi không có HĐ SKCT đang bật |
   | «Chưa có Ủy viên HĐ SKCT nào trong hệ thống để đánh giá» | Hội đồng có nhưng không ai active giữ ghế chấm (Chủ tịch, Phó Chủ tịch, Ủy viên) |
   | «Ghế Chủ tịch HĐ SKCT, … đang bị tắt quyền cs_evaluations.create — bật lại ở Ma trận quyền trước khi mở vòng chấm» | Admin đã tắt ô chấm của (các) ghế được nêu tên ở `/admin/permissions` — người giữ ghế ấy vẫn được xếp vào vòng nên cầm phiếu mà nộp ra 403 |

   Cấp TCT kiểm tương tự trên HĐ KHCN apex («Chưa cấu hình HĐ KHCN (apex council)» · «Chưa có Ủy viên HĐ KHCN nào trong hệ thống để đánh giá» · ô `tct_evaluations:create`), cộng thêm hai cửa riêng ở §6.2. Mọi lý do trên đều là 422 `VALIDATION_ERROR`.
2. **Đổi status** sang `CS_EVALUATING` / `TCT_EVALUATING`.
3. **Chụp roster.** `auto_assign_all` đồng bộ bảng `proposal_council_assignments` = mọi tài khoản active đang giữ ghế chấm (`CHAIR` · `DEPUTY_CHAIR` · `MEMBER`) của hội đồng đó: thêm người thiếu, bỏ người không còn đủ điều kiện, gửi thông báo cho người mới được phân công, ghi audit `council_assignment.set` kèm `auto: true`.
4. **Tạo vòng.** `start_round` tạo dòng `*_evaluation_rounds` với `round_number = max + 1`, `required_evaluator_count = N` (số người vừa được phân công **trừ phía tác giả** — chủ hồ sơ ∪ đội triển khai ∪ đồng tác giả, `author_side_ids`), rồi sinh sẵn N phiếu trống. Phía tác giả vẫn giữ dòng phân công: roster `council-members` trả `is_author_side = true` và ma trận điểm ghi «Không được chấm vì có tham gia hồ sơ» thay cho «Chưa nộp phiếu».

### 3.2 Roster là ẢNH CHỤP lúc mở vòng

`sync_scorecards_for_round` chỉ được gọi từ `start_round`. Đổi người ở `/admin/groups` giữa chừng **không** chạm vào vòng đang mở:

| Tình huống giữa vòng | Kết quả |
| --- | --- |
| Xếp thêm Ủy viên mới | Không có phiếu trong vòng này → nộp bị 403 «Bạn không thuộc danh sách ủy viên của vòng chấm này» |
| Gỡ một Ủy viên chưa chấm | Phiếu trống của họ **vẫn nằm trong N** (mẫu số quorum không giảm); chính họ bị 403 ở router vì mất ô `*_evaluations:create` |
| Khoá tài khoản một Ủy viên chưa chấm | Như trên, và họ không đăng nhập được để nộp |

Hệ quả vận hành: gỡ hoặc khoá quá nhiều người chưa chấm có thể làm vòng **không bao giờ** đủ phiếu. Xem cách gỡ ở §10.

### 3.3 Nộp phiếu

`POST /proposals/{id}/cs-evaluations` (TCT: `/tct-evaluations`), body:

```json
{ "score_novelty": 25, "score_effectiveness": 30, "score_applicability": 25, "comments": "…" }
```

Khoảng điểm: Tính mới 0–30 · Hiệu quả 0–40 · Khả năng áp dụng và nhân rộng 0–30 (Pydantic chặn 422, bảng còn CHECK riêng). `comments` tuỳ chọn. Thang chấm chi tiết theo quy chế nằm ở [`rubrics.ts`](../../frontend/src/features/proposals/lib/scoring/rubrics.ts).

| Luật | Lỗi khi vi phạm |
| --- | --- |
| Hồ sơ phải đang ở đúng bước | 400 `PROPOSAL_STATE_ERROR` «Ý tưởng chưa ở bước đánh giá cấp cơ sở» / «…cấp Tổng công ty» |
| Phải có vòng hiện hành | 400 «Chưa có vòng chấm cấp cơ sở hiện hành» / «Chưa có vòng chấm cấp TCT hiện hành» |
| Người nộp phải có phiếu trong vòng | 403 `PROPOSAL_ACCESS_DENIED` «Bạn không thuộc danh sách ủy viên của vòng chấm này» |
| Người có phiếu không thuộc phía tác giả của hồ sơ (kiểm lại lúc nộp, phòng khi thành đồng tác giả giữa vòng; chấm hộ kiểm sau cặp thư ký–lãnh đạo) | 422 «Không được chấm hồ sơ mà mình có tham gia (tác giả, đồng tác giả, đội triển khai)» |
| **Nộp một lần, không sửa** | 422 «Phiếu chấm cấp cơ sở đã được nộp và không thể chỉnh sửa» / «Phiếu chấm cấp Tổng công ty đã được nộp và không thể chỉnh sửa» |
| Vòng đã chốt | 422 «Vòng chấm đã được kết luận, không thể nộp hoặc sửa phiếu» — lưới phòng thủ; thực tế chốt xong status đã đổi nên người nộp muộn gặp lỗi dòng đầu |

Mọi lần nộp đi qua `lock_proposal` (advisory lock theo hồ sơ): hai Ủy viên bấm cùng lúc, hoặc nộp đúng lúc Thư ký chốt, được xếp hàng thay vì ghi đè đếm phiếu của nhau. Sau mỗi phiếu: tính lại vòng (§4), ghi audit `proposal.cs_scorecard_submit` / `proposal.tct_scorecard_submit`, thông báo tiến độ «x/N» cho Thư ký hội đồng (cấp Cơ sở lọc theo phạm vi hồ sơ); lần đầu vòng đủ phiếu thì thêm một thông báo «đủ phiếu». Hai thông báo này **không gửi cho tác giả và đội triển khai** của hồ sơ, kể cả khi họ đang giữ ghế Thư ký hội đồng (luật công bằng §7, áp cho cả cấp, cả tự chấm lẫn chấm hộ).

#### Chấm hộ: `POST /proposals/{id}/cs-evaluations/proxy` (TCT: `/tct-evaluations/proxy`)

Thư ký riêng của lãnh đạo Ban TGĐ nộp phiếu THAY lãnh đạo bằng tài khoản của mình ([authority-secretary.md §5a](authority-secretary.md), [ADR-0021](../adr/0021-thu-ky-cham-ho-lanh-dao.md)). Body = body ở trên + `on_behalf_of_user_id` (int, 1 đến 2³¹−1; thiếu hoặc ngoài miền là 422 `VALIDATION_ERROR`). Trả phiếu vừa lưu. Ô quyền `cs_evaluations:proxy_submit` / `tct_evaluations:proxy_submit`, cùng rate limit 30/phút/người.

Phiếu giữ `evaluator_id` = lãnh đạo, `submitted_by_id` = thư ký (NULL = lãnh đạo tự nộp), nên `submitted_evaluator_count`, định mức và điểm chốt y như khi lãnh đạo tự nộp cùng số điểm. Mọi kiểm tra chạy sau `lock_proposal`, cùng transaction với việc ghi, theo thứ tự: trạng thái hồ sơ, vòng, vòng đã chốt (lỗi y như tự nộp), rồi luật cặp hợp lệ, rồi phiếu của lãnh đạo.

| Luật | Lỗi khi vi phạm |
| --- | --- |
| Hồ sơ đúng bước, có vòng, vòng chưa chốt | như bảng trên (400, 400, 422) |
| **Thư ký không còn giữ ô `proxy_submit`**: không phải thư ký của ai, hoặc thư ký chỉ phục vụ đúng một lãnh đạo mà người đó đã rời Ban TGĐ (nhóm Thư ký riêng tắt theo), hoặc admin tắt ô | 403 `PERMISSION_DENIED` từ **router** |
| **Thư ký còn ô nhưng cặp/hồ sơ này không hợp lệ**: lãnh đạo không phải sếp của thư ký này; lãnh đạo đã rời Ban TGĐ khi thư ký còn phục vụ lãnh đạo khác; lãnh đạo mất ghế chấm hoặc ô chấm bị tắt; thư ký hoặc lãnh đạo là tác giả hay thuộc đội triển khai; admin không phải thư ký được gán; tự gửi cho chính mình; id không tồn tại | 403 `PROPOSAL_ACCESS_DENIED` từ **service**, kèm lý do tiếng Việt |
| Lãnh đạo không có phiếu trong vòng | 403 `PROPOSAL_ACCESS_DENIED` «Lãnh đạo không có phiếu trong vòng chấm này» |
| **Phiếu của lãnh đạo đã nộp** (lãnh đạo tự nộp trước, hoặc thư ký khác nộp trước) | 422, cùng câu «…đã được nộp và không thể chỉnh sửa» |

Hai dạng 403 khác nhau vì ô quyền là điều kiện của router còn cặp hợp lệ cần dữ liệu hồ sơ. Service kiểm cặp TRƯỚC khi nói gì về tác giả/đội của lãnh đạo, để người qua được router không dò ra người lạ có trong đội triển khai hay không. Sau khi nộp: audit `proposal.cs_scorecard_proxy_submit` / `proposal.tct_scorecard_proxy_submit` (`actor_id` = thư ký, `details.on_behalf_of` = id lãnh đạo, chỉ id), thông báo lãnh đạo `SCORECARD_PROXY_SUBMITTED` kèm điểm (có email, qua outbox), và thông báo tiến độ cho Thư ký hội đồng nêu «Tên lãnh đạo (Tên thư ký nhập thay)».

## 4. Điểm chốt tính thế nào

Hàm `recompute_three_metric_round` chạy lại **toàn bộ** vòng sau mỗi phiếu, chỉ đọc phiếu đã nộp:

1. **Quorum** = `submission_quorum(N) = -(-2N // 3)` — tức ⌈2/3 × N⌉, tính bằng số nguyên. Chung cho HĐ SKCT và HĐ KHCN; trước 2026-11-12 là ⌈70% × N⌉.

   | N (roster) | 1 | 2 | 3 | 4 | 5 | 10 | 14 | 15 | 16 | 20 |
   | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
   | Phiếu tối thiểu | 1 | 2 | 2 | 3 | 4 | 7 | 10 | 10 | 11 | 14 |

2. **Chưa đủ quorum** → mọi `final_*`, `auto_outcome`, `auto_rank` bị xoá về `NULL`. Không có «kết quả tạm» nào ở BE trước khi đủ phiếu.
3. **Đủ quorum** → lấy **trung bình từng tiêu chí** trên số phiếu đã nộp, làm tròn nửa-lên (`round_half_up`, `Decimal ROUND_HALF_UP` — 10,5 thành 11, không phải 10 như `round()` của Python), rồi **cộng ba số đã làm tròn** thành `final_total_score`.
4. Xếp loại từ tổng + điểm từng tiêu chí (`_classify_result` — bảng ngưỡng ở [workflow-spec.md §B.2](../workflow-spec.md)) → `auto_outcome` + `auto_rank`.
5. `report_ready_at` đóng dấu **lần đầu** đạt quorum rồi giữ nguyên. Phiếu nộp sau đó vẫn được nhận và vẫn làm điểm chốt thay đổi; lúc Thư ký chốt, kết quả là của **tất cả** phiếu đã có tới thời điểm đó.

Ví dụ vì sao «TB từng tiêu chí rồi cộng» khác «TB của tổng»: hai phiếu `10/20/15` (tổng 45) và `11/21/16` (tổng 48). Từng tiêu chí: 10,5 → 11 · 20,5 → 21 · 15,5 → 16 ⇒ **48**. Nếu lấy TB của tổng: 46,5 → 47. Hệ thống trả **48**.

Ví dụ chạy thật (xem [tutorial](../tutorials/proposal-lifecycle.md)): HĐ SKCT 14 Ủy viên, 10 người chấm `25/30/25` → vòng đủ phiếu ở phiếu thứ 10, điểm chốt 80, `SK_CS` / `LOAI_A`, mức thưởng đề xuất 42.900.000đ (Loại A nội suy 71–85đ ⇒ 30–50tr, làm tròn tới trăm nghìn).

## 5. Chốt vòng

`POST /proposals/{id}/conclude-cs` (TCT: `/conclude-tct`), body `{"comments": "…"}` — body bắt buộc có mặt, `comments` thì tuỳ nhánh.

- **Cổng duy nhất là đủ phiếu:** vòng mới nhất phải có `report_ready_at` và `auto_outcome`. Thiếu → 400 «Chưa đủ phiếu chấm để kết luận cấp cơ sở» / «…cấp Tổng công ty». Kỳ họp, điểm danh 2/3, biên bản **không** được đọc ở đây — hai loại quorum khác nhau, xem [council-meetings.md §4](council-meetings.md).
- **Thư ký không chọn kết quả.** Status suy thẳng từ `auto_outcome`:

  | `auto_outcome` | Cấp Cơ sở → | Cấp TCT → |
  | --- | --- | --- |
  | `CT` | `RECOGNIZED_CT_CS`, `recognition_type='CT'` | — |
  | `SK_CS` | `RECOGNIZED_SK_CS`, `recognition_type='SK_CS'` | — |
  | `SK_TCT` | — | `RECOGNIZED_SK_TCT`, `recognition_type='SK_TCT'` |
  | `REJECTED` | `REJECTED_AT_CS`, `recognition_type=NULL` | `REJECTED_AT_TCT`, `recognition_type=NULL` |

- **Nhận xét bắt buộc khi kết quả là `REJECTED`** — 422 «Bắt buộc nhập nhận xét khi từ chối ý tưởng ở cấp cơ sở» / «…cấp Tổng công ty». Nhánh đạt thì nhận xét là tuỳ chọn; bỏ trống thì history ghi câu mặc định («Kết luận cấp cơ sở: Cải tiến», …).
- Ghi `concluded_at` / `concluded_by` / `conclusion_comment` lên vòng, gọi `refresh_completion`, ghi history + audit + thông báo cùng transaction.
- Cấp Cơ sở còn là **cửa dự phòng sinh mã SKCT**: nhánh `CT`/`SK_CS` mà hồ sơ chưa có mã thì sinh ở đây (idempotent — hồ sơ thường đã có mã từ lúc vào `IMPLEMENTING`).

## 6. Sau khi chốt

### 6.1 Cấp Cơ sở

- `RECOGNIZED_CT_CS` là điểm dừng: Cải tiến không lên TCT.
- Cả hai nhánh đạt đi tiếp **khen thưởng cấp Cơ sở 2 bước** (Trưởng Ban QTNL nhập → Thư ký HĐ SKCT duyệt) — [reward-approval-flow.md](reward-approval-flow.md). Loại giải nhập vào phải **khớp** `auto_rank` của vòng CS mới nhất; tiền do server nội suy từ `final_total_score` (`reward_suggested_amount_vnd` trong payload).
- Hồ sơ «hoàn thành» khi khen thưởng đã `APPROVED` — cờ `completed_at`, [workflow-spec.md §B.3](../workflow-spec.md).

### 6.2 Lên TCT

`start_tct_evaluation` chặn thêm hai cửa trước khi mở vòng:

- `recognition_type` phải là `SK_CS` — 400 «Chỉ sáng kiến được công nhận SK ở cấp cơ sở mới chuyển lên TCT».
- Sáng kiến **Loại A · Đặc biệt** mở thẳng. Sáng kiến **Loại B** ở vòng CS mới nhất phải qua MỘT trong hai lối: **≥ 2/3 phiếu ra SK loại B** (mẫu số chỉ là phiếu tự xếp SK loại B; phiếu ra A · Đặc biệt · Cải tiến không tính) tick **«Tiềm năng nhân rộng đặc biệt»**, HOẶC tệp `TCT_NOMINATION_CS` (tờ trình đề cử của HĐ SKCT, chưa xoá mềm) — thiếu cả hai thì 409 `TCT_REPLICATION_QUORUM_NOT_MET`. Vòng Loại B mà không có phiếu SK loại B nào (mẫu số 0) chỉ còn lối tờ trình. Ô tick chỉ hiện trên màn chấm khi chính phiếu ra SK loại B; service ép cờ về `false` cho phiếu hạng khác (cột `cs_evaluation_scorecards.special_replication_potential`, migration `010`). Luật đếm ở `replication_tally` (`cs_evaluation_service.py`) — dùng chung cho cửa ghi và payload (`tct_replication_required` / `_votes` / `_eligible` / `_met` — `met` đã gộp lối tờ trình — + `tct_nomination_present`), FE khoá nút theo cờ, không tự đếm. Nút «Đính tờ trình đề cử TCT» chỉ hiện khi chưa đủ phiếu hoặc đã đính (để cập nhật).

Mở vòng TCT **không** đòi khen thưởng cấp Cơ sở đã duyệt, nhưng tắt cờ `completed_at` (hồ sơ rời điểm dừng). Chốt TCT xong, **Trao giải** (`record_tct_award` → `AWARDED_TCT`, Thư ký HĐ KHCN) mới chặn khi khen thưởng cấp Cơ sở chưa `APPROVED`.

### 6.3 Bị từ chối và nộp lại

`REJECTED_AT_CS` / `REJECTED_AT_TCT` → chủ hồ sơ `resubmit` → về `SUBMITTED` (đi tắt: `IMPLEMENTING`) và đi lại từ đầu; `recognition_type` bị xoá. Lần sau tới bước chấm sẽ là **vòng mới** (`round_number + 1`), vòng cũ giữ nguyên làm bằng chứng. API chỉ trả **vòng mới nhất** (`get_latest_round`, theo `round_number`).

## 7. Ai thấy phiếu của ai

Phiếu từng ủy viên (tên người chấm + 3 điểm + tổng + nhận xét) **KHÔNG đi theo `access_level`** (2026-10-29, vì công bằng). `score_detail_levels` ở [`council_assignment_service.py`](../../backend/app/services/council_assignment_service.py) quyết định ai được xem phiếu của cấp nào:

| Người xem | Phiếu từng ủy viên + roster | Nhận được |
| --- | --- | --- |
| Tác giả, thành viên đội triển khai | **Không bao giờ**, kể cả khi kiêm admin hay giữ ghế hội đồng | Điểm bình quân: `final_total_score` + `final_score_*` từng tiêu chí, kết luận, xếp loại, «x/y phiếu» |
| Admin | Cả hai cấp | Đủ |
| Người giữ ghế bất kỳ (Ủy viên, Thư ký, Chủ tịch, Phó) trong hội đồng của cấp đó; cấp Cơ sở phải đúng phạm vi hồ sơ | Cấp của hội đồng mình | Đủ |
| Mọi người khác ở mức `full` (Trưởng Bộ phận, người xem hồ sơ đã hoàn thành…) | Không | Như tác giả |

Các Ủy viên vẫn thấy phiếu của nhau, kể cả khi đang chấm dở — **không chấm kín** trong nội bộ hội đồng.

Cách làm, để không có đường nào lọt:

- `to_round_read_model` **mặc định giấu** (`scorecards = []`, `scorecards_visible = false`). `proposal_to_read` nuôi mọi response workflow (tác giả nộp lại, Thư ký chốt…) mà không biết người xem là ai, nên chúng không bao giờ mang phiếu.
- Chỉ `GET /proposals/{id}` biết người xem. Nó gọi `reveal_score_detail` để gắn lại phiếu cho đúng cấp.
- `GET /proposals/{id}/council-members` lọc theo cùng luật, vì roster lộ ra ai đã nộp phiếu. Tác giả nhận danh sách rỗng.
- Điểm bình quân chỉ có khi vòng đủ định mức 2/3 (§4). Vì vậy tác giả không suy ra được phiếu đầu tiên qua «bình quân của một phiếu».
- Người ở mức `overview` không nhận vòng chấm nào.

**Chấm hộ không nới luật này.** `submitted_by_id` / `submitted_by_name` (ai nhập thay) chỉ nằm trong `scorecards`, nên chỉ người đã được xem phiếu (bảng trên) mới thấy tên thư ký; tác giả và đội triển khai không thấy ở bất kỳ response nào. Cụ thể:

- Thư ký riêng KHÔNG giữ ghế thì `scorecards_visible = false` và `GET …/council-members` vẫn rỗng với họ. Họ đọc phiếu của lãnh đạo mình qua một đường riêng, `proxy_ballots` ở `GET /proposals/{id}` (§8), không thấy phiếu của ủy viên khác. Thư ký vừa phục vụ lãnh đạo vừa giữ ghế chấm thì thấy thêm phần của ghế mình như mọi ủy viên.
- `proxy_ballots` là `[]` khi người xem là tác giả hoặc đội triển khai (kể cả khi là thư ký của lãnh đạo có phiếu); phiếu của lãnh đạo là tác giả/đội thì không xuất hiện.
- Thư ký chỉ đọc đủ hồ sơ **trong lúc vòng đang mở** và chỉ khi lãnh đạo có phiếu; vòng chốt xong, hoặc lãnh đạo rời Ban TGĐ, hay mất ghế, hay ô chấm/`proxy_submit` bị tắt, thì thư ký về `overview` cùng lúc ([authority-secretary.md §5a](authority-secretary.md)).
- Thông báo nêu tên người chấm hoặc người nhập thay (tiến độ «x/N», «đủ phiếu») **lọc tác giả và đội triển khai khỏi người nhận**, ở cả hai `kind`, cả cấp Cơ sở lẫn TCT, cả luồng tự chấm. Hệ quả là Thư ký hội đồng đồng thời là tác giả hay thuộc đội triển khai thì không còn nhận tiến độ chấm của hồ sơ đó.
- Nhật ký admin có dòng «CHẤM HỘ» (category `scoring`, chip «Hội đồng»): người có `councils:manage` thấy dòng này kèm hai tên và mã hồ sơ, không có số điểm. Người có `users:manage` chỉ thấy câu chung «nộp phiếu chấm thay cấp …» ở trang của thư ký (`/admin/users/:id`), không có tên lãnh đạo hay mã hồ sơ. Hai cửa này không lọc theo người xem, kể cả ca hiếm người xem là tác giả hồ sơ: admin vốn tra được DB nên đây là đánh đổi chấp nhận.

## 8. API

| Method | Path | Ô quyền | Ghi chú |
| --- | --- | --- | --- |
| `POST` | `/api/v1/proposals/{id}/start-cs-evaluation` | `proposals:start_cs_evaluation` | + đúng Thư ký phạm vi |
| `POST` | `/api/v1/proposals/{id}/cs-evaluations` | `cs_evaluations:create` | trả phiếu vừa nộp |
| `POST` | `/api/v1/proposals/{id}/conclude-cs` | `proposals:conclude_cs` | + đúng Thư ký phạm vi |
| `POST` | `/api/v1/proposals/{id}/stop-cs` | `proposals:conclude_cs` | + đúng Thư ký phạm vi; vòng đủ phiếu (thiếu → 400 `PROPOSAL_STATE_ERROR`); bắt buộc `reason` → `STOPPED` |
| `POST` | `/api/v1/proposals/{id}/start-tct-evaluation` | `proposals:start_tct_evaluation` | |
| `POST` | `/api/v1/proposals/{id}/tct-evaluations` | `tct_evaluations:create` | trả phiếu vừa nộp |
| `POST` | `/api/v1/proposals/{id}/cs-evaluations/proxy` | `cs_evaluations:proxy_submit` | chấm hộ lãnh đạo, body thêm `on_behalf_of_user_id` (§3.3) |
| `POST` | `/api/v1/proposals/{id}/tct-evaluations/proxy` | `tct_evaluations:proxy_submit` | như trên, cấp TCT |
| `POST` | `/api/v1/proposals/{id}/conclude-tct` | `proposals:conclude_tct` | |
| `GET` | `/api/v1/proposals/{id}/council-members?level=CS\|TCT` | `council_assignments:read` (nền) | roster + `has_submitted`, chỉ cấp người gọi được xem phiếu (§7); `level` phải **viết hoa** |
| `GET` | `/api/v1/councils/cs-readiness?department_id=` | `proposals:read` | `{ready, reason}` — cảnh báo sớm cho người nộp và Thư ký |
| `GET` | `/api/v1/proposals/{id}` | `proposals:read` | `current_cs_evaluation_round` · `current_tct_evaluation_round`; `scorecards` chỉ có khi `scorecards_visible` (§7); `proxy_ballots` = phiếu người xem chấm hộ được ở vòng hiện hành (cấp, lãnh đạo, 3 điểm, tổng, nhận xét, `submitted_at`, `submitted_by_*`), chỉ ở mức `full` và `[]` với tác giả/đội. Không nằm trong `_OVERVIEW_FIELDS` |
| `GET` | `/api/v1/proposals` | `proposals:read` | mỗi dòng có `my_scorecard` (`pending`/`submitted`/`null`) + `my_total_score` = phiếu của **chính người gọi** ở vòng mới nhất của cấp đang chấm (CS hoặc TCT theo status); `my_score=pending` / `submitted` lọc hồ sơ đang chấm mà mình chưa / đã nộp, cả hai cấp. Với Thư ký riêng, các lọc này tính cả phiếu của lãnh đạo mình; thư ký phục vụ hai lãnh đạo, một người đã nộp, thì hồ sơ hiện ở cả `pending` và `submitted`. Mỗi dòng thêm `proxy_scorecard` (`pending`/`submitted`/`null`), độc lập với `my_scorecard` |

Tám endpoint `POST` là workflow mutation → rate limit **30/phút/người** (`WORKFLOW_MUTATION_RATE`). Các `POST` mở/chốt trả nguyên `ProposalRead`.

## 9. Giao diện

| Nơi | Ai thấy | Làm gì |
| --- | --- | --- |
| Thanh hành động `/proposals/:id`, `REPORT_SECRETARY_REVIEWING` | Thư ký HĐ SKCT | «Mở đánh giá cấp Cơ sở» |
| Danh sách `/proposals`, hàng `CS_EVALUATING` / `TCT_EVALUATING` | Người có phiếu ở vòng mới nhất của cấp đó | Nhãn dưới trạng thái: «Chưa chấm» hoặc «Đã chấm · N điểm» — phiếu của riêng mình, người khác không thấy. Bộ lọc «Phiếu chấm» (người có ô `cs_evaluations:create` hoặc `tct_evaluations:create`): «Chờ tôi chấm» / «Đã chấm» lọc hồ sơ đang chấm mà mình chưa / đã nộp, cả hai cấp — vòng đã chốt thì hồ sơ rời trạng thái chấm nên không còn trong hai lựa chọn này. Nộp phiếu rồi thì hồ sơ rời hàng đợi «Chờ tôi xử lý» của Ủy viên HĐ SKCT / HĐ KHCN. Với Thư ký riêng (người có ô `*:proxy_submit`), bộ lọc cũng hiện và dòng có nhãn «Chưa chấm thay» / «Đã chấm thay» theo `proxy_scorecard`; hồ sơ có phiếu chưa nộp của lãnh đạo nằm ở «Chờ tôi xử lý» |
| Thanh hành động, `CS_EVALUATING` / `TCT_EVALUATING` | Ủy viên còn phiếu trống | «Chấm điểm cấp Cơ sở» / «Chấm điểm cấp TCT» → `/proposals/:id/scorecard` ([`ScoringScreen`](../../frontend/src/features/proposals/components/scoring/ScoringScreen.tsx)) |
| Thanh hành động, `CS_EVALUATING` / `TCT_EVALUATING` | Thư ký riêng có phiếu chưa nộp của lãnh đạo mình (`proxy_ballots`) | «Chấm thay <tên lãnh đạo>» → `/proposals/:id/scorecard?on_behalf_of=<id lãnh đạo>`. `ScoringScreen` ở chế độ chấm thay đọc phiếu từ `proxy_ballots`, có dải nêu rõ đang chấm thay ai, bấm nộp qua `dialog.confirm()` («Bạn đang chấm thay …. Phiếu nộp rồi không sửa được.»); id không khớp `proxy_ballots` thì báo không có quyền và không cho nhập. Luồng tự chấm giữ nguyên |
| Thanh hành động, cùng hai bước trên | Thư ký hội đồng tương ứng | «Chốt kết quả cấp Cơ sở» / «Chốt kết quả cấp TCT» → [`ConcludeDialog`](../../frontend/src/app/routes/proposals/ConcludeDialog.tsx): hiện kết quả BE đã tính, khoá khi chưa đủ phiếu, bắt nhận xét khi không đạt. Cấp Cơ sở có thêm nút «Dừng ý tưởng» (cũng khoá khi chưa đủ phiếu) → chế độ nhập «Lý do dừng ý tưởng *» → «Xác nhận dừng» |
| Thanh hành động, `RECOGNIZED_SK_CS` | Thư ký HĐ KHCN | «Mở đánh giá cấp TCT» — khoá kèm chú thích khi sáng kiến Loại B chưa có tờ trình |
| Tab «Đánh giá sáng kiến» (mục «Cấp Cơ sở» / «Cấp TCT») | Người được xem phiếu cấp đó (§7) | Ma trận điểm đủ roster (cả người chưa nộp), điểm chốt, kết luận. Phiếu nộp thay hiện «Tên lãnh đạo (Tên thư ký nhập thay)» kèm thời gian nộp; hộp `ConcludeDialog` (mục phiếu) hiện cùng nhãn |
| Tab «Đánh giá sáng kiến», như trên | Người đọc ở mức `full` còn lại (tác giả, đội triển khai…) | Tổng bình quân, bình quân từng tiêu chí, kết luận, «x/y phiếu». Không có ma trận, thấp/cao/phân tán hay nhận xét từng người |

Ô «Tổng điểm (bq)» và 3 thanh tiêu chí đầu tab đọc **số BE chốt** (`final_total_score`,
`final_score_*`) ngay khi vòng đủ định mức, nên Hội đồng và tác giả thấy cùng một con số. Chưa đủ
định mức thì Hội đồng thấy bình quân tạm tính từ phiếu, còn tác giả thấy «—». Chân bảng «Bình quân
N phiếu», cột «So với bq» và đếm trên/dưới vẫn là **bình quân số học** của các phiếu trong bảng.
Hai số có thể lệch vài phần mười (VD 73,2 với 74,0) vì BE làm tròn từng tiêu chí trước khi cộng (§4).

Màn phiếu chấm chỉ **tạm tính phiếu của chính người chấm**, không tự tính điểm TB của Hội đồng:

- Khung tạm tính ([`autoGrade.ts`](../../frontend/src/features/proposals/lib/scoring/autoGrade.ts)) chạy cùng luật với `_classify_result` của BE, kể cả ngưỡng Tính mới ở cấp Cơ sở: tổng > 50 mà Tính mới < 11 thì hiện «Cải tiến cấp Cơ sở», phần tổng vượt 50 rơi vào Loại Đặc biệt như BE. Khung «Phân loại tự động» trên màn này và khung luật ở tab «Đánh giá sáng kiến» nêu ngưỡng bằng cùng hằng `NOVELTY_FLOOR` của FE. Kết luận thật vẫn là `auto_outcome` của BE — `ConcludeDialog` đọc thẳng số đó.
- Khi vòng đủ phiếu, người có ô chốt thấy nút «Chốt kết quả ở trang hồ sơ». Nút chỉ dẫn về `/proposals/:id`, nơi «Chốt kết quả cấp Cơ sở» / «Chốt kết quả cấp TCT» mở `ConcludeDialog`. Thư ký không có phiếu nên chỉ thấy màn này khi kiêm Ủy viên. Chốt vòng không đi qua trang Kỳ họp (§5).

> Đã sửa 2026-09-28: trước đó khung tạm tính bỏ qua ngưỡng Tính mới, nút chốt dẫn sang `/meetings` (trang không có nút chốt) kèm chú thích đòi 2/3 + biên bản, và màn còn một hộp `FinalizeModal` tự tính điểm TB ở FE nhưng không bao giờ mở được — hộp này đã gỡ.

## 10. Thao tác thường gặp (how-to)

### Vì sao Thư ký chưa chốt được?

`ConcludeDialog` hiện «Chưa đủ phiếu chấm (x/N)». Soi thẳng vòng mới nhất:

```sql
SELECT round_number, required_evaluator_count AS n, submitted_evaluator_count AS da_nop,
       (7 * required_evaluator_count + 9) / 10 AS can_it_nhat,
       report_ready_at, auto_outcome, auto_rank, final_total_score, concluded_at
FROM cs_evaluation_rounds          -- cấp TCT: tct_evaluation_rounds
WHERE proposal_id = :id AND deleted_at IS NULL
ORDER BY round_number DESC;
```

`da_nop < can_it_nhat` → còn thiếu phiếu. Danh sách người chưa chấm: `GET /api/v1/proposals/{id}/council-members?level=CS`, lọc `has_submitted = false`.

### Một Ủy viên nghỉ giữa vòng, vòng không bao giờ đủ phiếu

Phiếu trống của họ vẫn nằm trong vòng (§3.2). Cách ít rủi ro nhất: xếp **lại** người đó vào ghế `MEMBER` của hội đồng ở `/admin/groups` để họ nộp nốt — quyền trở lại ngay, phiếu cũ vẫn chờ. Không có API huỷ hay mở lại vòng; nếu tài khoản đã nghỉ hẳn thì mọi cách khác đều là sửa dữ liệu vòng chấm — mở việc riêng, đừng tự `UPDATE`.

### Không mở được vòng chấm

Đọc `reason` từ `GET /api/v1/councils/cs-readiness?department_id=<Bộ phận của hồ sơ>` (bảng ở §3.1). Hai nguyên nhân thường gặp: chưa ai giữ ghế chấm của HĐ SKCT (xếp ở `/admin/groups`), hoặc ô `cs_evaluations:create` của một ghế chấm bị tắt ở ma trận quyền.

### Xem điểm các vòng cũ

API chỉ trả vòng mới nhất. Vòng trước query thẳng:

```sql
SELECT r.round_number, s.evaluator_id, s.score_novelty, s.score_effectiveness,
       s.score_applicability, s.total_score, s.submitted_at
FROM cs_evaluation_rounds r
JOIN cs_evaluation_scorecards s ON s.round_id = r.id AND s.deleted_at IS NULL
WHERE r.proposal_id = :id AND r.deleted_at IS NULL
ORDER BY r.round_number, s.evaluator_id;
```

### Đổi ngưỡng xếp loại hoặc mức tiền

Sửa **một chỗ**: `PROPOSAL_AWARD_SCORE_THRESHOLDS` + `NOVELTY_FLOOR` + `CT_/SK_AWARD_BANDS` ở `core/constants.py`; `tests/test_award_thresholds.py` khoá ngưỡng với bảng tiền. Nhớ sửa luôn bản sao ở FE: `autoGrade.ts` (luật tạm tính + hằng `NOVELTY_FLOOR`), `rubrics.ts` (dải xếp loại), và chữ ngưỡng viết tay ở khung luật của `ScoringScreen.tsx`, `CsEvaluationReadOnlyTab.tsx`, `TctEvaluationReadOnlyTab.tsx`.

## 11. Vì sao thiết kế như vậy (design rationale)

**Vì sao quorum 2/3 mà không đợi đủ N?** Hội đồng đông và không bao giờ đủ mặt; đợi người cuối cùng thì một người vắng giữ cả hồ sơ. Định mức hạ từ 70% xuống 2/3 ngày 2026-11-12 (chủ dự án chốt): HĐ SKCT 16 ghế cần 11 phiếu thay vì 12, cùng tỷ lệ với túc số điểm danh kỳ họp và phiếu FM12 của Nhiệm vụ. Công thức nguyên `-(-2N // 3)` là để khỏi phụ thuộc số thực (docstring của `submission_quorum`): hội đồng 3 người cần 2, 4 người cần 3. Vòng mở trước ngày đổi được tính lại một lần bằng script `recompute_round_quorum.py` (đã chạy trên production rồi gỡ khỏi repo — MA-71).

**Vì sao lấy trung bình từng tiêu chí rồi mới cộng?** Hai luật xếp loại đọc điểm của TỪNG tiêu chí (Tính mới < 11 ép về Cải tiến; Khả năng áp dụng = 0 là loại), nên vòng buộc phải có điểm chốt riêng cho từng tiêu chí. Lấy tổng chốt bằng đúng tổng ba số ấy thì con số trên màn hình cộng tay ra khớp; đổi lại, tổng chốt có thể lệch ±1 so với trung bình của các tổng (§4).

**Vì sao Thư ký không chọn kết quả?** Kết luận là hàm của điểm đã có; người chốt chỉ xác nhận thời điểm và để lại nhận xét. Cùng lập luận với luồng Nhiệm vụ ở [ADR-0015](../adr/0015-nhiem-vu-khcn-rut-gon-vong-giai-thuong.md): xếp loại theo ngưỡng cố định không phải là phán quyết.

**Vì sao nhận xét chỉ bắt buộc khi từ chối?** Đó là nhánh duy nhất hồ sơ quay về tay người nộp (`resubmit`), và điểm số một mình không nói họ phải sửa gì.

**Vì sao khoá hồ sơ bằng advisory lock khi nộp phiếu?** Để `submitted_evaluator_count` và điểm chốt không bị ghi đè khi nhiều Ủy viên nộp cùng lúc trong buổi họp, và để nộp-phiếu không đua với chốt-vòng (comment tại `submit_scorecard`).

**Đánh đổi đã chấp nhận — roster chụp lúc mở vòng.** Mẫu số quorum cố định suốt vòng và phiếu đã nộp không bao giờ bị rơi (`sync_scorecards_for_round` từ chối bỏ người đã nộp, «callers must surface this to the user instead of silently dropping evidence»). Cái giá: đổi người giữa vòng không có hiệu lực, và Ủy viên nghỉ giữa vòng có thể làm vòng không đủ phiếu (§10). Vòng khả thi chọn ngược lại — resolve người phụ trách lúc chạy ([feasibility-layers.md §14](feasibility-layers.md)) — vì ở đó một lớp chỉ có một người và kẹt là kẹt hẳn.

## 12. Nguồn chân lý

- Lõi dùng chung: [`rubric_evaluation_service.py`](../../backend/app/services/rubric_evaluation_service.py) (`start_round`, `submit_scorecard`, `submit_scorecard_on_behalf`)
- Chấm hộ: [`_proxy_scoring.py`](../../backend/app/services/_proxy_scoring.py) (luật cặp hợp lệ dùng chung mọi cửa) · migration `006_thu_ky_cham_ho.py` · [ADR-0021](../adr/0021-thu-ky-cham-ho-lanh-dao.md) · [`evaluation_round_base.py`](../../backend/app/services/evaluation_round_base.py) (`submission_quorum`, `recompute_three_metric_round`, `sync_scorecards_for_round`)
- Xếp loại + câu lỗi từng cấp: [`cs_evaluation_service.py`](../../backend/app/services/cs_evaluation_service.py) · [`tct_evaluation_service.py`](../../backend/app/services/tct_evaluation_service.py)
- Mở/chốt vòng: [`proposal_workflow/evaluations.py`](../../backend/app/services/proposal_workflow/evaluations.py)
- Roster + readiness: [`council_assignment_service.py`](../../backend/app/services/council_assignment_service.py)
- Router: [`cs_evaluations.py`](../../backend/app/api/v1/cs_evaluations.py) · [`tct_evaluations.py`](../../backend/app/api/v1/tct_evaluations.py) · [`proposals/evaluation.py`](../../backend/app/api/v1/proposals/evaluation.py) · `start-cs-evaluation` ở [`proposals/reporting.py`](../../backend/app/api/v1/proposals/reporting.py) · [`council_assignments.py`](../../backend/app/api/v1/council_assignments.py) · [`councils.py`](../../backend/app/api/v1/councils.py)
- Model: `cs_evaluation_round.py` · `cs_evaluation_scorecard.py` · `tct_evaluation_round.py` · `tct_evaluation_scorecard.py` · `council_assignment.py` trong [`backend/app/models/`](../../backend/app/models/)
- Ngưỡng + tiền: `PROPOSAL_AWARD_SCORE_THRESHOLDS` · `NOVELTY_FLOOR` · `award_amount_vnd` ở [`core/constants.py`](../../backend/app/core/constants.py)
- Test: `test_evaluation_round_base.py` · `test_rubric_evaluation_base.py` · `test_council_assignment_flow.py` · `test_cs_evaluation_novelty_threshold.py` · `test_award_thresholds.py` · `test_proxy_scorecard_submit.py` · `test_proxy_scoring.py` · `test_proxy_read_access.py` · `test_proxy_ballots.py` · `test_proxy_queue.py` · `test_proxy_notifications.py` · `test_conclude_cs_skct_generation.py` · `test_cs_special_replication_potential.py` · `test_proposal_workflow_start_tct_nomination.py`

## Liên quan

- [workflow-spec.md §B.1–B.3](../workflow-spec.md) — mô hình vòng, ngưỡng, mức thưởng, cờ hoàn thành
- [council-meetings.md](council-meetings.md) — kỳ họp và hai loại quorum
- [reward-approval-flow.md](reward-approval-flow.md) — bước ngay sau chốt cấp Cơ sở
- [sequence-pestel-scoring.md](../diagrams/sequence-pestel-scoring.md) — sơ đồ tuần tự một vòng chấm
- [Tutorial vòng đời Ý tưởng](../tutorials/proposal-lifecycle.md) — chạy thật hai vòng chấm bằng API
- [rbac.md](../rbac.md) — ghế hội đồng, ô quyền, neo `scope`/`none`
