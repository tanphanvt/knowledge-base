---
sidebar_position: 1
sidebar_label: Tài liệu gốc
---

# Tài liệu gốc dự án PTSC STI

Toàn bộ tài liệu của dự án được đưa lên đây **giữ nguyên văn bản tiếng Việt**.
Không dịch, không viết lại, không sửa dấu câu. Nội dung hiển thị trên trang
này giống hệt nội dung tệp trong kho mã nguồn của dự án.

Có hai thay đổi, cả hai đều không hiện ra trên trang đã hiển thị:

1. Dẫn liên kết tới mã nguồn, thư mục, hoặc tệp nhị phân được chuyển thành
   văn bản thường, vì các đích đó không phải trang của knowledge base này.
2. Một số ký tự bị bộ biên dịch của trang từ chối, ví dụ `{id}` hay `<!--`,
   được thêm dấu gạch chéo phía trước. Ký tự gạch chéo không hiển thị; `{id}`
   vẫn hiển thị là `{id}`.

## Bắt đầu từ đây

| Tài liệu | Nội dung |
| --- | --- |
| [README](./README.md) | Giới thiệu dự án, tech stack, quick start |
| [Chỉ mục tài liệu](./docs/README.md) | Lộ trình đọc theo vai trò |
| [Quyết định kiến trúc (ADR)](./docs/adr/README.md) | Các quyết định kiến trúc, đánh số theo thứ tự |
| [Tính năng](./docs/features/README.md) | Đặc tả từng tính năng |
| [Sơ đồ](./docs/diagrams/README.md) | Sơ đồ tuần tự và ER |
| [Backend](./backend/README.md) · [Frontend](./frontend/README.md) · [E2E](./tests/e2e/README.md) | Tệp README của từng phần mã |

Thư mục vận hành nằm ở `docs/operations/`, gồm runbook backup, xử lý sự cố,
nâng cấp PostgreSQL và phân quyền vai trò.

Thư mục `docs/security/` **không** được đưa lên trang này, theo yêu cầu của
chủ sở hữu.

## Nguồn

Tệp gốc nằm trong kho `sti` của dự án, tại thư mục `docs/`, cùng các tệp
`README.md`, `AGENTS.md`, `DESIGN.md`, `CHANGELOG.md` ở thư mục gốc kho.
