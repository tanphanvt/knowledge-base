# E2E Tests — Playwright

Happy-path E2E smoke tests cho luồng nghiệp vụ chính.

## Setup

```bash
# 1. Install deps (@playwright/test đã nằm trong package.json root) + browser (1 lần đầu)
pnpm install
pnpm exec playwright install --with-deps chromium

# 2. Postgres + MinIO
make up

# 3. DB riêng `ptsc_e2e` (migrate + seed `demo`) — KHÔNG đụng ptsc_dev
make e2e-db

# 4. Chạy — playwright TỰ dựng backend (:8100) + frontend (:5183)
pnpm run e2e                  # headless
pnpm run e2e:ui               # UI mode (debug)
```

Không cần mở 3 terminal nữa: `webServer` trong `playwright.config.ts` dựng cả
hai với đúng `ENVIRONMENT=test` (nới `LOGIN_RATE_LIMIT`), `CORS_ORIGINS` khớp, và
`DATABASE_URL` trỏ `ptsc_e2e` (đổi bằng `E2E_DATABASE_URL`, cả `make e2e-db` lẫn
playwright cùng đọc). Suite tạo hồ sơ rác và tiêu thụ seed, nên tách DB thì không
còn phải `make reset-db` (xoá trắng ptsc_dev) sau vài lượt chạy. MinIO vẫn dùng
chung bucket `ptsc-attachments` với dev — khoá object mang uuid nên không đè nhau,
còn tệp e2e quá 7 ngày sẽ bị job dọn orphan của backend dev xoá (không có dòng
trong `ptsc_dev`); vô hại vì spec tự tải tệp của nó mỗi lượt.
Cổng 8100/5183 là **cố ý tách khỏi 8000/5173** để chạy được song song với stack
dev, và để không bao giờ vô tình nói chuyện với một server nền của phiên khác.

## Test users

Đảm bảo `scripts/seed.py` đã chạy và tạo các tài khoản:

| Email | Password | Role |
|---|---|---|
| `admin@ptsc.com.vn` | `password123` | `admin` |
| `khoadn@ptsc.com.vn` | `password123` | `COUNCIL_CS/SECRETARY` (cũng là Thư ký HĐ KHCN) |
| `namht@ptsc.com.vn` | `password123` | `COUNCIL_KHCN/SECRETARY` |
| `thedo@ptsc.com.vn` | `password123` | `REWARD_DESK/HEAD` — Trưởng Ban QTNL, nhập khen thưởng cấp Cơ sở (khớp `fixtures/users.ts`) |
| `tamltt@ptsc.com.vn` | `password123` | `member` |
| `tannguyen@ptsc.com.vn` | `password123` | `member` (user thứ hai) |

Nếu seed dùng password khác, sửa `tests/e2e/fixtures/users.ts`.

## Cấu trúc

```
tests/e2e/                     # project "workflow" (+ "mobile" cho mobile-*.spec.ts)
├── playwright.config.ts       # config CANONICAL — cover cả frontend/tests/e2e
├── fixtures/users.ts          # test user credentials
├── helpers/auth.ts            # loginAs / logout
├── helpers/api.ts             # DỰNG TIỀN ĐỀ qua API (xem dưới)
├── helpers/scoring.ts         # Ủy viên chấm phiếu qua UI (chung cấp Cơ sở / TCT)
├── helpers/pending-account.ts # tài khoản SSO `pending` (gọi sso_pending_account.py, xem dưới)
└── *.spec.ts                  # 32 spec: a11y, auth, auth-session, admin-group-seats,
                               #   admin-groups-specialist-label, admin-permissions,
                               #   admin-user-approval, admin-user-lock,
                               #   comment-realtime, dashboard-smoke, email-deeplink, guest-role,
                               #   list-sort-filter, mobile-approval, mobile-layout,
                               #   nav-my-ideas-profile, proposal-co-authors, proposal-create,
                               #   proposal-cs-conclusion, proposal-cs-gate, proposal-cs-scoring-guide,
                               #   proposal-feasibility, proposal-implementation, proposal-my-scorecard,
                               #   proposal-route, proposal-tct-award, proposals-filter, proxy-scoring,
                               #   reward-cs-two-step, role-lifecycle, task-acceptance, task-dossier
frontend/tests/e2e/            # project "attachments": 5 spec upload presigned + fixtures.ts
```

### Tiền đề: tự dựng qua API, KHÔNG đi tìm trong seed

`helpers/api.ts` dựng sẵn cái spec cần rồi mới mở UI. Lý do: spec đi tìm hồ sơ
theo trạng thái rồi `test.skip` nếu không thấy sẽ **tự tiêu thụ tiền đề của chính
nó** — chạy đúng một lần sau mỗi `reset-db`, lần sau skip. Mà gate CI coi
`skipped > 0` là FAIL.

| Helper | Dựng ra | Lặp lại được? |
|---|---|---|
| `createApprovedTask` | Nhiệm vụ KHCN ở `APPROVED` | ✅ vô hạn |
| `createAcceptanceTask` | Nhiệm vụ nhóm C ở `ACCEPTANCE` (15 lệnh: hồ sơ → FM07 → giao → hợp đồng → KH → FM09 → Trưởng duyệt) | ✅ vô hạn |
| `uploadTaskAttachment` | 1 tệp của Nhiệm vụ theo `kind` (mỗi `kind` chỉ mở ở vài status) | ✅ |
| `createSubmittedProposal` | Ý tưởng ở `SUBMITTED` (luồng thường hoặc đi tắt) | ✅ vô hạn |
| `signFeasibilityLayers` | Ký ĐẠT các lớp khả thi, mỗi lớp bằng đúng người phụ trách; dừng trước lớp spec tự ký qua UI | ✅ |
| `createMemberAuthoredProposal` | Ý tưởng luồng thường ở `SUBMITTED` do tác giả THƯỜNG nộp, kèm một đồng tác giả (cả hai là tài khoản mới chỉ `member`) | ✅ vô hạn |
| `createFeasibilityApprovedProposal` | Như trên, đi tiếp tới `FEASIBILITY_APPROVED` (đủ 5 lớp) | ✅ vô hạn |
| `createReportedProposal` | Ý tưởng đi tắt ở `REPORT_SECRETARY_REVIEWING` (Trưởng Ban chủ trì đã duyệt) | ✅ vô hạn |
| `approveReportAsLead` | Trưởng Ban chủ trì phê duyệt báo cáo (`REPORT_LEAD_REVIEWING` → bàn Thư ký); `leadReviewerOf` trả tài khoản của họ | ✅ một lần/lượt nộp |
| `uploadProposalEvidence` | 1 tệp minh chứng `PROPOSAL_EVIDENCE` (pre-sign → PUT MinIO → confirm, từ Node) | ✅ tới quota 5 tệp/hồ sơ |
| `submitPendingScorecards` | Phiếu Ủy viên (cấp Cơ sở hoặc TCT) tới đủ ⌈70%⌉ để Thư ký chốt | ✅ |
| `createRecognizedProposal` | Ý tưởng ở `RECOGNIZED_SK_CS`, Loại Đặc biệt (94 điểm) | ✅ vô hạn |
| `approveCsReward` | Khen thưởng cấp Cơ sở `APPROVED` (Trưởng QTNL nhập → Thư ký HĐ SKCT duyệt) | ✅ một lần/hồ sơ |
| `createActiveUser` | Tài khoản đã duyệt, chỉ `member`, 0 chức danh — để khoá/xếp ghế mà không đụng tài khoản seed | ✅ vô hạn |
| `addGroupMember` | Xếp một người vào nhóm duy nhất của một loại (vd. Thư ký HĐ SKCT) qua API; dọn bằng `restoreGroupMember` | ✅ |
| `createPendingSsoAccount` | Tài khoản `pending` như người đăng nhập Microsoft lần đầu (`helpers/pending-account.ts`) | ✅ vô hạn |
| `createGuestUser` | Tài khoản Khách (`role_codes: ["guest"]`, không Phòng/Ban) — `guest-role.spec.ts` | ✅ vô hạn |
| `setProposalCoAuthors` | Chủ hồ sơ đặt danh sách đồng tác giả (PATCH, hồ sơ còn `DRAFT`/`SUBMITTED`) — ô xếp Khách | ✅ |
| `assignSecretary` | Thư ký riêng của một lãnh đạo (lãnh đạo phải ở Ban TGĐ TRƯỚC); dọn bằng `unassignSecretary` — `proxy-scoring.spec.ts` | ✅ |
| `createTaskCast` | Dàn người cho một Nhiệm vụ nhiều vai (`TaskCast`): BPĐM · 2 NCTQ · Trưởng Ban chủ trì tra từ seed theo GHẾ; người nêu, Thực hiện, Kiểm tra, Hội đồng NV là tài khoản mới — `task-multirole.spec.ts` | ✅ vô hạn |
| `castToken` | Token API của một người trong `TaskCast`, mỗi người đăng nhập API đúng một lần | ✅ |
| `createClassifiedTask` | Nhiệm vụ nhóm B (20 tỷ) do người nêu tạo, BPĐM phân loại, chọn NCTQ đích danh → `PENDING_APPROVAL` | ✅ vô hạn |
| `draftTaskDossier` · `appraiseTaskByCouncil` · `implementTaskToAcceptance` · `submitTaskPostAudit` · `grantTaskAward` | Từng chặng của `TaskCast`, mỗi lệnh bằng token của ĐÚNG người giữ ghế (xem docstring từng hàm) | ✅ một lần/hồ sơ |

`createPendingSsoAccount` là helper DUY NHẤT không đi qua API: chỉ callback SSO sinh ra
tài khoản `pending`, mà E2E không có Entra ID. Nó chạy `helpers/sso_pending_account.py`
bằng venv backend (`uv run`), gọi đúng hàm matching bậc 3 `authenticate_microsoft` — cùng
audit, cùng thông báo cho admin — trên DB mà backend của suite đang đọc
(`E2E_DATABASE_URL` ở local, `DATABASE_URL` của job ở CI).

Người ký lớp khả thi 2+ và Ủy viên hội đồng đều do server chốt lúc mở vòng, nên helper
đọc `expected_evaluator_id` / `scorecards[].evaluator_id` rồi đăng nhập bằng chính người đó
(mật khẩu chung của seed) — không hardcode email, không ký hộ bằng admin.
`submitPendingScorecards` chỉ nộp tới ĐỦ ngưỡng chốt (seed demo: 10/14 Ủy viên HĐ SKCT,
11/15 Ủy viên HĐ KHCN) vì mỗi phiếu là một lần đăng nhập, mà `LOGIN_RATE_LIMIT` ở CI là
120/phút cho cả suite.

Spec kiểm CTA của CHỦ HỒ SƠ (nộp kế hoạch, nộp báo cáo, nộp lại ý tưởng) dựng hồ sơ bằng
`createMemberAuthoredProposal`, không bằng admin: các nút đó gate «chủ hồ sơ HOẶC admin», nên
hồ sơ của admin xanh cả khi tác giả thật mất nút (TE-22).

Tương tự ở luồng Nhiệm vụ: `task-dossier`/`task-acceptance` chạy bằng admin, nên chỉ chứng minh
máy trạng thái đi được. Cổng danh tính (NCTQ đích danh, bốn mắt soạn ≠ kiểm ≠ Trưởng Ban chủ trì,
ai tải hợp đồng / ai ký, Thư ký HĐ NV nghiệm thu, ai đóng) nằm ở `task-multirole.spec.ts`: mỗi
bước đăng nhập đúng người, và ở bước trọng yếu kiểm thêm CHIỀU NGƯỢC — người sai ghế mở cùng trang
thì không thấy nút. Kiểm «không thấy» chỉ sau khi tiêu đề `<h1>` đã hiện (cờ `can_*` về cùng payload),
không thì `toHaveCount(0)` xanh vì trang còn đang tải. Thêm bước Nhiệm vụ mới: dựng tiền đề bằng
helper của `TaskCast`, đừng quay về token admin.

Liệt kê test hiện có: `pnpm exec playwright test --config tests/e2e/playwright.config.ts --list`.

## Quy ước

- **Mỗi spec phải reset state** ở `beforeEach` hoặc dùng unique title `crypto.randomUUID()` để tránh collision giữa các test run.
- **KHÔNG** delete data qua UI/API trong spec — muốn sạch thì `make e2e-db` dựng lại cả DB `ptsc_e2e`.
- **Trace** auto-save khi test fail (xem `playwright-report/`).
- Khi thêm test mới: bắt đầu từ login (qua `loginAs(page, user)` helper), không dùng `page.context().storageState()` để tránh stale auth state giữa các test.

### Đỏ hàng loạt? Kiểm MÔI TRƯỜNG trước (audit 2026-08-06)

Suite từng chạy 4 lần ra 4 kết quả (**9 đỏ → 3 đỏ → 16 đỏ → 17/17 xanh**) mà
không sửa dòng spec nào. Mọi lần đỏ đều là môi trường, và đều giả dạng lỗi thật:

| Triệu chứng | Nguyên nhân |
|---|---|
| Mọi spec chết ở `input#email` trong `loginAs` | Máy đang bật SSO Microsoft (`SSO_MICROSOFT_ENABLED=true` ở `backend.env` local) nên form email nằm sau nút «Đăng nhập bằng email & mật khẩu». CI tắt SSO; chạy local thì thêm `SSO_MICROSOFT_ENABLED=false` trước lệnh `playwright`. |
| Nhiều spec chết đúng 10s ở `waitForURL` trong `loginAs` | Có server nền của phiên khác đang giữ cổng (FE cũ bind `[::1]`, mới bind `*` — cả hai cùng LISTEN). Stack cũ chạy `ENVIRONMENT=development` → `LOGIN_RATE_LIMIT=5/minute` → 429 từ login thứ 6. |
| Log BE ghi login **200** nhưng browser ở lại `/login` | `CORS_ORIGINS` lệch origin. `curl` không phát hiện được vì curl không thực thi CORS. |
| Tab đính kèm hiện "(0)", preflight vẫn **204** | `MINIO_API_CORS_ALLOW_ORIGIN` thiếu origin — CORS chỉ thiếu header, không báo lỗi. |
| Spec chết **ngẫu nhiên** ở `waitForURL` của `loginAs`, hoặc trang kẹt skeleton / «Đang tải…» (`admin-permissions` hay dính nhất); trace có nhiều request `-1` | Windows: DB host là `localhost` → resolve IPv6 trước, **mỗi kết nối Postgres mới mất ≈21s** (đo bằng asyncpg: 21,1s so với 0,04–0,13s qua `127.0.0.1`). Pool mở kết nối theo nhu cầu nên request nào đến lúc không còn kết nối rảnh sẽ treo ≥21s. Mặc định của `E2E_DATABASE_URL` (Makefile + `playwright.config.ts`) đã là `127.0.0.1`; ca này chỉ còn xảy ra khi bạn tự đặt `E2E_DATABASE_URL` trỏ `localhost` — đổi sang `127.0.0.1` cho CẢ `make e2e-db` lẫn `playwright`. |
| Trang trắng hẳn, trace có `net::ERR_NETWORK_CHANGED` ở một module `/src/...` | Chromium huỷ request khi OS báo đổi mạng (VPN, Tailscale, vEthernet đổi IP). Vite dev phục vụ hàng trăm module rời nên một request đứt là hỏng cả cây import. Chạy lại; không phải lỗi spec. |
| `task-dossier` skip dù seed vừa chạy | (đã sửa) spec tự tiêu thụ tiền đề của chính nó. |

`lsof -nP -iTCP:8100 -sTCP:LISTEN` — nhiều hơn 1 listener là đã sai. `webServer`
đặt `reuseExistingServer: false` chính để biến ca này thành lỗi dựng-server rõ
ràng thay vì đỏ giả ở tầng assertion.

### 2 bẫy khiến spec xanh/skip giả (đã cắn thật, audit 2026-08-01)

- **`isVisible()` KHÔNG chờ.** Nó trả kết quả ngay; truyền `{ timeout }` vào là **no-op**.
  Dùng nó làm precondition (`if (!await x.isVisible({timeout: 5000})) test.skip(...)`) thì
  check chạy trước khi list kịp fetch → spec **skip 100% số lần**, im lặng nhiều tháng.
  Precondition phải dùng `await x.waitFor({ state: "visible", timeout })` bọc try/catch.
  `isVisible()` KHÔNG kèm timeout, dùng cho nhánh tuỳ chọn (`if (await modal.isVisible())`)
  thì đúng — giữ nguyên.
- **Assert text có sẵn sẵn trên trang = xanh giả.** `proposal-route.spec.ts` từng bấm nút rồi
  assert text `/Đánh giá khả thi/` — chuỗi đó luôn nằm trên gate stepper nên xanh kể cả khi
  không có gì xảy ra (đã xác minh: hồ sơ vẫn `SUBMITTED`). Assert cái **chỉ đúng sau hành
  động**: URL đích, status code, hoặc phần tử mới xuất hiện. Viết xong hãy thử đổi giá trị kỳ
  vọng thành sai và chạy lại — không đỏ nghĩa là assertion vô nghĩa.

## CI

Job `e2e_critical` trong `.gitlab/ci/quality.yml` (`needs: backend_quality + frontend_quality`;
port từ workflow GitHub đã chết 2026-09-02, HT-03):

1. Image `mcr.microsoft.com/playwright:v<đúng bản @playwright/test trong lockfile>-noble`;
   Postgres + MinIO là `services:` (bucket + CORS qua `scripts/ci/minio-ready.py` và
   `MINIO_API_CORS_ALLOW_ORIGIN`), migrate + seed `--profile demo` (fatal), chạy BE (uvicorn
   :8000) + FE (`vite preview` :5173 trên `frontend/dist` lấy từ artifact của
   `frontend_quality`), chờ healthcheck. `webServer` trong config tự tắt vì GitLab set `CI`.
2. Gate: `playwright test --grep @critical` rồi `scripts/ci/assert-critical-executed.mjs`
   assert số test @critical thực chạy KHỚP số khai (không skip; so `!==` từ TE-20, nên gỡ tag
   hay xoá một test cũng đỏ) — thêm/bớt spec @critical phải chỉnh số trong `quality.yml` cùng
   MR. Test chỉ xanh nhờ `retries: 2` được in tên từng cái và có ngân sách riêng (tham số thứ
   ba, hiện 1 cho `admin-user-approval`); vượt ngân sách là đỏ.
3. Các spec KHÔNG có tag @critical chạy ở bước "informational" (`\|\| true`) — đỏ không chặn
   MR, nên spec quan trọng PHẢI gắn tag @critical trong TITLE của test (tag trong
   docstring/comment không được `--grep` nhìn thấy). Cổng đỏ vẫn chạy nhánh này xong rồi
   mới `exit` theo mã của cổng.
4. `scripts/ci/summarize-e2e.mjs` in bảng pass/fail/skip của nhánh informational ra log job
   (kèm tên spec hỏng/skip). Không phải cổng — mục đích là để suite mục ruỗng lộ ngay trên
   trang job thay vì nằm im giữa log. Artifact: 2 file JSON report + `tests/e2e/test-results/`
   (trace/screenshot/video khi fail) + `be.log`/`fe.log`.
