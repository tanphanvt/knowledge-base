# PTSC STI

Hệ thống quản lý vòng đời Ý tưởng sáng kiến và Nhiệm vụ KHCN tại PTSC. File này chỉ giữ từ vựng
nghiệp vụ; luật đang hiệu lực ở `AGENTS.md`, lý do ở `docs/adr/`.

## Ai làm bước nào

**Hồ sơ**:
Một Ý tưởng hoặc một Nhiệm vụ KHCN đang đi qua luồng của nó.
_Avoid_: bản ghi, record

**Bước**:
Một việc mà luồng mở ra cho Hồ sơ trong một Cửa sổ — Phê duyệt, Chấm FM12, Đồng thuận báo cáo.
Một Cửa sổ có thể mở nhiều Bước cùng lúc.
_Avoid_: thao tác, hành động

**Cửa sổ**:
Trạng thái Hồ sơ cùng trạng thái con (vòng đồng thuận đang mở, danh sách Hội đồng chờ Chủ tịch,
phiếu còn chờ) mà trong đó một Bước mở ra.

**Điều kiện dữ liệu**:
Thứ Hồ sơ phải có thì Bước mới hoàn tất được — Biên bản đã đính, Hội đồng đã có Chủ tịch, đủ hai
mục Hồ sơ kết thúc. Không quyết ai giữ lượt: thiếu thì Bước vẫn mở và hệ thống nói rõ thiếu gì.

**Ô quyền**:
Một mã `resource:action` mà vai trò cấp cho người dùng. Có Ô quyền là điều kiện cần để làm một
Bước, không phải điều kiện đủ.
_Avoid_: quyền thao tác

**Lượt xử lý**:
Câu trả lời cho «ai làm được Bước này trên Hồ sơ này, ngay lúc này». Nhiều người có thể cùng giữ
lượt, như trong vòng đồng thuận hay vòng chấm.
_Avoid_: quyền thao tác, khả năng

**Người giữ lượt**:
Người làm được một Bước ngay lúc này, kể cả admin nhờ sàn admin.

**Người được chờ**:
Người giữ lượt mà luồng đang đợi; admin không bao giờ là người được chờ. «Việc cần tôi làm» và
thông báo «tới lượt bạn» chỉ hướng tới người được chờ.
_Avoid_: người được giao (khi chưa xét Bước)

**Chỉ định đích danh**:
Lượt gắn với một người cụ thể được chọn lúc chuyển bước — NCTQ mà BPĐM chọn để phê duyệt hay duyệt
giao Nhiệm vụ. Lượt không chuyển sang người mới ngồi ghế; người được chọn rời ghế thì lượt treo tới
khi chọn lại.
_Avoid_: người kỳ vọng

**Chỉ định theo ghế**:
Lượt gắn với một ghế, nên thuộc về người đang ngồi ghế đó lúc này — như Trưởng Bộ phận chủ trì phê
duyệt hồ sơ đề xuất, hay các lớp Trưởng và Thư ký của đánh giá khả thi. Ghế đổi người giữa vòng thì
người mới giữ lượt.

**Bước tuỳ chọn**:
Bước mà người giữ lượt làm được nhưng luồng không đợi — Thu hồi, Sửa hay Xoá nháp, sửa ý kiến tham
mưu đã viết. Bước tuỳ chọn không có người được chờ.

**Tập thể phụ trách**:
Danh sách ghế nhận nhắc khi Hồ sơ đứng quá hạn ở một Bước, do admin cấu hình. Rộng hơn Người được
chờ có chủ ý và không đổi theo Lượt xử lý.
_Avoid_: người được chờ (khi nói về nhắc SLA)
