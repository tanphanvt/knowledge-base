# Diagrams Index

Mermaid diagrams render trên GitHub, GitLab, VSCode (với Markdown Preview Mermaid Support extension).

| File | Mục đích |
|---|---|
| [er-diagram.md](./er-diagram.md) | Entity-relationship diagram cho miền Ý tưởng core + RBAC v7 — KHÔNG phải toàn schema (phạm vi ghi ở đầu file). Chia theo domain (proposal core, evaluation, implementation, supporting, RBAC v7). |
| [sequence-skct-generation.md](./sequence-skct-generation.md) | SKCT code generation với `pg_advisory_xact_lock` (blocking — chờ holder commit, không retry). Tại sao chọn advisory lock thay vì `SELECT FOR UPDATE`. |
| [sequence-auth-refresh.md](./sequence-auth-refresh.md) | JWT lifecycle: login, auto-refresh 401, app init (`authLoader`), thundering-herd guard. |
| [sequence-pestel-scoring.md](./sequence-pestel-scoring.md) | Vòng chấm điểm 3 tiêu chí CS/TCT, auto-classify, và pattern Notification + Audit trong cùng transaction. |
| [sequence-attachment-upload.md](./sequence-attachment-upload.md) | Signed Upload URL 3-step orchestration (pre-sign → PUT thẳng lên storage → confirm) + failure modes (MIME spoof, token expiry, idempotent retry, count race). |

## Khi nào cập nhật

- **ER diagram**: mỗi lần thêm/xoá model hoặc đổi relationship trong `backend/app/models/`. Verify khớp với migration mới nhất trong `backend/alembic/versions/`.
- **Sequence diagrams**: khi đổi logic của service tương ứng. Mỗi diagram link tới file implementation — sync khi link đổi.

## Quy ước Mermaid

- ER: dùng `erDiagram` với crow's foot notation (`\|\|--o{`, `\|\|--o\|`).
- Sequence: dùng `sequenceDiagram` với `autonumber`, `actor` cho human roles, `participant` cho services/components, `Note over` cho nhãn semantic.
- Mỗi sequence kết thúc bằng bảng **Edge cases** liệt kê các tình huống không-happy-path và cách xử lý.
