# ADR-0016: Tiền thưởng nội suy theo điểm, ba cấp dùng chung một bảng dải

- **Status:** Accepted
- **Date:** 2026-08-17 · **Đồng bộ code:** 2026-09-02 · **Sửa đổi:** 2026-11-13 — bước làm tròn
  triệu → trăm nghìn (§1)
- **Deciders:** Chủ dự án (3 điều chỉnh nghiệp vụ theo quy chế PTSC-STI-RG01)
- **Liên quan:** [reward-approval-flow.md](../features/reward-approval-flow.md) (WHAT — khen thưởng 2 bước) · [workflow-spec.md](../workflow-spec.md) (ngưỡng xếp loại) · [khcn-task-workflow.md](../features/khcn-task-workflow.md) (Giải thưởng Nhiệm vụ) · [ADR-0015](./0015-nhiem-vu-khcn-rut-gon-vong-giai-thuong.md)

## Context

Hệ thống đang trả tiền thưởng theo **ba mức cố định** cho mỗi xếp loại
(`TCT_AWARD_AMOUNTS_VND` = B 40tr · A 80tr · Đặc biệt 150tr), và luồng Nhiệm vụ KHCN có một
hằng **thứ hai** sao chép đúng ba con số ấy (`NV_AWARD_AMOUNTS_VND`). Bảng thưởng trong quy
chế PTSC-STI-RG01 lại không phải ba con số — nó là **ba dải**, mỗi xếp loại một khoảng tiền
ứng với một khoảng điểm. Hai hồ sơ cùng Loại A nhưng 71đ và 85đ đang nhận y hệt nhau, trong
khi quy chế nói mức thưởng phải chạy theo điểm bên trong dải.

Cùng lúc, bước **Khen thưởng cấp Cơ sở** không có khái niệm loại giải: Ban QTNL gõ tay một
số tiền vào ô trống. Không có gì ràng số ấy với kết quả Hội đồng đã chấm — gõ nhầm một số 0
là chi sai mười lần mà không cổng nào đỏ.

Ngưỡng xếp loại Cải tiến cũng vừa đổi từ 4 bậc (Khuyến khích/Ba/Nhì/Nhất) về 3 bậc dùng
chung từ vựng `LOAI_B`/`LOAI_A`/`LOAI_DAC_BIET` với Sáng kiến (Đợt 2 cùng lô công việc này),
nên đây là thời điểm duy nhất bảng tiền có thể gom về một chỗ mà không phải bắc cầu từ vựng.

## Decision

### 1. Tiền thưởng = nội suy tuyến tính theo điểm trong dải của xếp loại

`award_amount_vnd(bands, rank, score)` ở `app/core/constants.py`: lấy dải
`(điểm_min, điểm_max, tiền_min, tiền_max)` của xếp loại, nội suy tuyến tính theo điểm, **làm
tròn nửa-lên đến trăm nghìn đồng** (`AWARD_ROUNDING_STEP_VND`), tính từ `tiền_min`. Điểm ngoài dải bị **kẹp** về biên chứ
không ngoại suy.

Tính bằng `Decimal`, **không** `float`: ca 90đ trong dải 86–100 cho tỷ lệ 4/14 vô hạn tuần
hoàn, và ca rơi đúng `.5` dưới float lệch một bước làm tròn theo hướng khó bắt bằng test.

**Sửa đổi 2026-11-13 (chủ dự án):** bước làm tròn đổi từ **triệu** sang **trăm nghìn đồng** — ví dụ
24.450.000 ⇒ 24.500.000 (trước đó ⇒ 24.000.000). Áp chung mọi nơi gọi hàm: khen thưởng cấp Cơ sở, trao
giải cấp TCT, Giải thưởng Nhiệm vụ KHCN, Phụ lục đề xuất khen thưởng. Khoản đã ghi nhận trước mốc này
giữ nguyên số đã lưu (cột tiền là dữ liệu, không tính lại).

`tiền_min == tiền_max` ⇒ mức **cố định**, không nội suy — đó là cách bảng Cải tiến (3tr/5tr/10tr)
sống chung một hàm với bảng Sáng kiến mà không cần nhánh riêng ở nơi gọi.

### 2. Hai bảng dải, ba cấp dùng chung

- `CT_AWARD_BANDS` — Cải tiến cấp Cơ sở: B 3tr · A 5tr · Đặc biệt 10tr (mức cố định).
- `SK_AWARD_BANDS` — dùng **CHUNG** cho Sáng kiến cấp Cơ sở, Sáng kiến cấp TCT và Giải thưởng
  Nhiệm vụ KHCN: B 51–70đ ⇒ 10–20tr · A 71–85đ ⇒ 30–50tr · Đặc biệt 86–100đ ⇒ 70–100tr.

`bands_for_recognition(recognition_type)` chọn bảng theo cấp công nhận và **ném `KeyError`
với mã lạ** — cố ý không có mặc định im lặng: chọn nhầm bảng là sai tiền gấp nhiều lần, sai
kiểu ấy phải nổ ngay chứ không được trôi ra người dùng.

Hai hằng `TCT_AWARD_AMOUNTS_VND` và `NV_AWARD_AMOUNTS_VND` **xoá hẳn**.

### 3. Bước Khen thưởng cấp Cơ sở chọn LOẠI GIẢI, không nhập tiền

`record_cs_reward(..., reward_type=...)` thay `amount_vnd=...`; cột mới `proposals.reward_type`
(CHECK cùng từ vựng với `award_type`). Server tự suy số tiền, và **chặn** khi loại giải khai
vào khác xếp loại Hội đồng cấp Cơ sở đã chốt.

Xếp loại và điểm phải đọc từ **CÙNG một vòng chấm** (`latest_cs_round`, song sinh với
`latest_tct_round` bên TCT; Nhiệm vụ: `_task_award_round.current_award_round`) — lấy rời hai
nguồn thì một hồ sơ chấm lại vòng 2 sẽ có xếp loại của vòng này nhưng mức tiền của vòng kia.

### 4. Backend đính sẵn số tiền vào payload, FE không tra bảng

`ProposalRead.reward_suggested_amount_vnd` / `.award_suggested_amount_vnd` và
`TaskRead.award_suggested_amount_vnd`. Bảng dải **không tồn tại ở frontend nữa** — cả
`TCT_AWARD_AMOUNTS_VND` lẫn `NV_AWARD_AMOUNTS_VND` phía FE đều đã gỡ.

**WHY:** công thức nội suy cần điểm của vòng chấm hiện hành; để FE tự tính là bắt FE dựng lại
cách-chọn-vòng của backend, và hai bản cài đặt song song thì sớm muộn hiện một số rồi ghi một
số khác. Presenter tính an toàn — mọi nhánh thiếu dữ liệu trả `None`, không raise: nó chạy cho
MỌI hồ sơ ở MỌI trạng thái, một hồ sơ import thiếu vòng chấm mà làm nổ presenter là trắng màn
chi tiết chứ không phải lỗi nghiệp vụ.

## Consequences

**R1 — Mức thưởng cấp TCT GIẢM.** Trần mới thấp hơn mức cố định cũ ở cả ba bậc:

| Xếp loại | Mức cũ (cố định) | Mức mới (dải) |
|---|---:|---:|
| Loại B | 40tr | 10–20tr |
| Loại A | 80tr | 30–50tr |
| Loại Đặc biệt | 150tr | 70–100tr |

Đây là quyết định của chủ dự án theo bảng thưởng trong quy chế, **không phải lỗi tính toán** —
đừng "sửa lại cho bằng mức cũ" khi thấy con số tụt. Giải thưởng Nhiệm vụ KHCN giảm y hệt vì
nay dùng chung bảng.

**R2 — Hồ sơ import lịch sử không nội suy được.** Không có vòng chấm trong hệ thống nên
`proposal_import_service` / `task_import_service` lấy **SÀN của dải** khi file không ghi số
tiền. Đoán cao lên là ghi khống; sàn là con số duy nhất phòng thủ được.

**R3 — Ghi khen thưởng cấp Cơ sở nay ĐÒI vòng chấm đã chốt.** Hồ sơ chưa qua vòng chấm (hoặc
vòng chưa có điểm) bị từ chối kèm câu nói rõ lý do, thay vì im lặng ghi một số. Fixture/seed
dựng hồ sơ ở trạng thái công nhận mà quên vòng chấm sẽ đỏ — đó là hành vi đúng, thêm vòng chấm
vào fixture chứ đừng nới guard.

**R4 — Kẹp biên là CÓ CHỦ ĐÍCH.** Ngưỡng Tính mới có thể đẩy một hồ sơ 80đ về nhánh Cải tiến;
dải Cải tiến chỉ tới 50đ nên 80đ bị kẹp về trần dải (10tr) chứ không ngoại suy lên. Bỏ kẹp thì
đúng ca ấy trả ra số tiền vô nghĩa.
