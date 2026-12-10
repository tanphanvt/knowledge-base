# Thẻ trực console — Cửa sổ khởi động lại Production

> **Loại:** Operational Guide — một trang, in ra hoặc mở trên điện thoại
> **Ngày tạo:** 2026-11-17
> **Máy:** `sti-prod-01` (`192.168.23.223`) — Production, hostname `sti-prod-01`
> **Cửa sổ:** `2026-11-17 21:00–21:45 +07:00`
> **Người trực console:** ...................................... (điền tên)
> **Kênh liên lạc trong cửa sổ:** ...................................... (điền số điện thoại / nhóm chat)
> **Không chứa credential.** Thẻ này không có mật khẩu, token, hay key nào.

## 1. Việc đang làm, và vì sao cần bạn

Khởi động lại Production để nạp kernel `6.8.0-149-generic`, bản vá lỗi bảo mật `CVE-2026-98432`.
Kernel đã cài sẵn; chỉ chưa được nạp. Dự kiến máy downtime 5–10 phút.

Bạn **không** gõ lệnh nào cả. Bạn chỉ nhìn màn hình console và bấm nút nguồn khi được yêu cầu.

## 2. Bạn cần làm gì

1. Mở console của VM `sti-prod-01` trong vCenter (hoặc ESXi UI) **lúc 20:55**. Giữ cửa sổ đó mở.
2. Xác nhận với người vận hành: "đang thấy màn hình console".
3. Khi có lệnh "reboot" trong kênh liên lạc: màn hình sẽ tắt rồi máy tự khởi động lại. Không cần bấm gì.
4. Chờ đến khi người vận hành báo "xong". Nếu quá **21:45** mà chưa xong, gọi điện cho người vận hành.

## 3. Màn hình bình thường trông như thế nào

1. Dòng đầu: `GRUB` với menu hiện trong **10 giây**, có 4 lựa chọn kernel:
   - `Ubuntu` (kernel `6.8.0-149-generic`) — máy sẽ tự chọn dòng này.
   - `Ubuntu, with Linux 6.8.0-147-generic` — bản an toàn, để phòng hờ.
2. Máy chạy chữ, rồi dừng ở dòng đăng nhập `sti-prod-01 login:`.
3. Thấy dòng `login:` nghĩa là máy **đã lên**. Báo ngay: "đã thấy login prompt".

Không bấm phím nào trong lúc khởi động, trừ khi người vận hành yêu cầu.

## 4. Màn hình bất thường — làm theo đúng thứ tự

| Dấu hiệu | Bạn làm gì |
| --- | --- |
| Màn hình đứng yên **quá 5 phút**, không chạy chữ | Báo "máy treo ở phút X". Chờ lệnh. Chỉ khi được yêu cầu: bấm **Reset** (hoặc power cycle) trong vCenter. Máy sẽ tự khởi động lại và menu GRUB hiện ra trong 10 giây |
| Dòng chữ `Kernel panic` | Đây là lỗi nhân. Bấm **Reset** khi được yêu cầu. Ở menu GRUB, nếu máy không tự vào, dùng phím mũi tên chọn `Ubuntu, with Linux 6.8.0-147-generic` rồi Enter |
| Màn hình `Give root password for maintenance` hoặc `(initramfs)` | Hệ thống chưa mount được đĩa. **Không gõ gì.** Chụp màn hình, gửi vào kênh liên lạc |
| Màn hình đen hoàn toàn quá 3 phút | Báo, rồi bấm **Reset** khi được yêu cầu |

Sau khi chọn kernel `147`, máy sẽ lên bình thường. Đó là đường lùi, không phải lỗi mới.

## 5. Tuyệt đối không làm

- **Không** chạy lệnh nào trên máy Production.
- **Không** đụng vào VM `sti-data-01` (`192.168.23.224`) — máy dữ liệu, cấm mọi thao tác.
- **Không** xoá file, không đổi cấu hình, không cập nhật gói.
- **Không** bấm phím trong lúc GRUB đếm ngược, trừ khi được yêu cầu.
- **Không** cung cấp mật khẩu cho bất kỳ ai qua điện thoại hay chat.

## 6. Thông tin để báo cáo khi có sự cố

Chụp màn hình và ghi lại đúng nguyên văn dòng cuối cùng thấy được. ba câu hỏi:

1. Máy dừng ở màn hình nào? (nguyên văn dòng cuối)
2. Dừng từ phút thứ mấy sau khi bấm reboot?
3. Đã bấm Reset chưa, lúc mấy giờ?

## 7. Đường lùi nếu cần (người vận hành thực hiện, bạn chỉ nhìn)

Nếu kernel `149` có vấn đề sau khi đã lên, người vận hành sẽ khởi động lại và chọn `147`.
Không cần bạn thao tác gì thêm.
