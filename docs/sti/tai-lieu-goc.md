---
sidebar_position: 1
sidebar_label: Tài liệu gốc
---

# Tài liệu gốc dự án PTSC STI

Toàn bộ tài liệu của dự án được đưa lên đây **giữ nguyên văn bản**. Không dịch,
không viết lại, không sửa dấu câu. Mỗi tệp trên trang này chính là tệp trong
kho mã nguồn của dự án.

Tài liệu nằm thư mục `sti-docs/` của trang, giữ đúng cây thư mục của dự án.
Đường dẫn tương đối giữa các tài liệu vẫn hoạt động.

## Bắt đầu từ đây

| Tài liệu | Nội dung |
| --- | --- |
| [README](https://tanphanvt.github.io/knowledge-base/sti-docs/README.md) | Giới thiệu dự án, tech stack, quick start |
| [Tài liệu dự án](https://tanphanvt.github.io/knowledge-base/sti-docs/docs/README.md) | Chỉ mục toàn bộ tài liệu, lộ trình theo vai trò |
| [Quyết định kiến trúc (ADR)](https://tanphanvt.github.io/knowledge-base/sti-docs/docs/adr/README.md) | 25 quyết định kiến trúc, đánh số theo thứ tự |
| [Tính năng](https://tanphanvt.github.io/knowledge-base/sti-docs/docs/features/) | Đặc tả từng tính năng |
| [Vận hành](https://tanphanvt.github.io/knowledge-base/sti-docs/docs/operations/) | Runbook backup, sự cố, nâng cấp, phân quyền |
| [Sơ đồ](https://tanphanvt.github.io/knowledge-base/sti-docs/docs/diagrams/README.md) | Sơ đồ tuần tự và ER |

Thư mục `docs/security/` **không** được đưa lên trang này, theo yêu cầu của
chủ sở hữu. Một số tài liệu còn lại có dẫn liên kết tới thư mục đó; các liên
kết này sẽ không mở được.

## Cách đọc

Trình duyệt có thể tải tệp về thay vì mở tại trang. Nếu vậy, mở tệp bằng một
trình soạn thảo mã, hoặc dùng tiện ích xem Markdown. Nội dung là Markdown thuần.

## Ghi chú về định dạng

Trang này không hiển thị Markdown như một trang tài liệu thông thường, vì bộ
biên dịch của trang không chấp nhận một số ký tự có trong tài liệu gốc, ví dụ
`{id}` hay `<!--`. Sửa các ký tự đó sẽ làm thay đổi văn bản gốc. Vì vậy tài
liệu được đưa lên dạng tệp gốc, không qua bộ biên dịch.

## Nguồn

Tệp gốc nằm trong kho `sti` của dự án, tại thư mục `docs/`, cùng các tệp
`README.md`, `AGENTS.md`, `DESIGN.md`, `CHANGELOG.md` ở thư mục gốc kho.
