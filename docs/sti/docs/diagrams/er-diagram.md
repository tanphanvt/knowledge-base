# ER Diagram — Miền Ý tưởng core + RBAC v7 (KHÔNG phải toàn schema)

> Source of truth: `backend/app/models/*.py` + baseline `001_initial_schema.py`.
> Diagram render được trên GitHub/VSCode (Mermaid).
>
> ⚠️ **Phạm vi: snapshot các entity core của miền Ý tưởng thời kỳ đầu (2026-05-25)** — dùng làm bản
> đồ định hướng quan hệ core (proposal · evaluation rounds · implementation plan); riêng mảng
> **RBAC v7** vẽ lại đủ bảng ngày 2026-09-25. Các bảng thêm về sau
> **KHÔNG có trong diagram**: `feasibility_evaluations` (khả thi lớp động), toàn bộ miền Nhiệm vụ KHCN
> (`task_*`), kỳ họp (`council_meetings`…), `scopes`,
> comments, auth/email (`refresh_tokens`, `password_reset_tokens`, `email_outbox`), `audit_logs`.
> Cần chính xác → đọc ORM models. (Ghi chú phạm vi: 2026-07-20.)

## Core domain — Proposal lifecycle

```mermaid
erDiagram
    USER ||--o{ PROPOSAL : "creates (created_by)"
    USER ||--o{ PROPOSAL_STATUS_HISTORY : "changes"
    USER }o--|| DEPARTMENT : "belongs to"

    DEPARTMENT ||--o{ DEPARTMENT : "parent/children (self-ref)"
    DEPARTMENT ||--o{ PROPOSAL : "source department"
    DEPARTMENT ||--o{ PROPOSAL : "lead_department (chủ trì)"

    PROPOSAL }o--|| DOMAIN : "categorized by"
    PROPOSAL ||--o{ PROPOSAL_STATUS_HISTORY : "audit trail"
    PROPOSAL ||--o{ ATTACHMENT : "has files"
    PROPOSAL ||--o| IMPLEMENTATION : "1:1 (after IMPLEMENTING)"
    PROPOSAL ||--o{ CS_EVALUATION_ROUND : "CS scoring rounds"
    PROPOSAL ||--o{ TCT_EVALUATION_ROUND : "TCT scoring rounds"

    USER {
        int id PK
        string email "lowercase, active unique"
        string hashed_password
        string full_name
        int department_id FK
        boolean is_active
        datetime created_at
        datetime updated_at
        datetime deleted_at "soft delete"
    }

    DEPARTMENT {
        int id PK, FK "= groups.id; name, org_type, deleted_at nằm ở GROUP (xem RBAC v7)"
        string code UK
        int parent_id FK "self-ref"
        int level
        int sort_order
    }

    DOMAIN {
        int id PK
        string code UK "OPR, KTKH, ..."
        string name
        boolean is_active
    }

    PROPOSAL {
        int id PK
        string title
        text description
        string status "DRAFT, SUBMITTED, ..."
        int created_by FK
        date proposed_date
        int department_id FK
        int domain_id FK
        int lead_department_id FK "BP chủ trì"
        text implementation_method "Cách thức thực hiện"
        text scope_of_application "Phạm vi áp dụng (free-text)"
        bigint investment_vnd "Đầu tư ước tính (VND)"
        bigint saving_vnd_year "Tiết kiệm ước tính / năm (VND)"
        jsonb benefit_metrics "Chỉ tiêu Trước → Sau, không quy ra tiền"
        text benefit_qualitative "Lợi ích định tính"
        string risk_level "Thấp | Trung bình | Cao"
        smallint impact_score "Tự đánh giá tác động 0-100"
        smallint feasibility_score "Tự đánh giá khả thi 0-100"
        jsonb result_quantitative
        string recognition_type "CT | SK_CS | SK_TCT"
        string skct_code "sinh tại APPROVED"
        string cover_image_path "S3/MinIO object key"
        datetime deleted_at "soft delete"
    }

    PROPOSAL_STATUS_HISTORY {
        int id PK
        int proposal_id FK
        string from_status
        string to_status
        int changed_by FK
        text note
        datetime changed_at
    }

    ATTACHMENT {
        int id PK
        int proposal_id FK
        string filename
        string storage_path
        int file_size
        string mime_type
        string attachment_kind
        int uploaded_by FK
        datetime deleted_at "soft delete"
    }
```

## Evaluation domain — chấm điểm CS + TCT

```mermaid
erDiagram
    PROPOSAL ||--o{ CS_EVALUATION_ROUND : "vòng chấm CS"
    CS_EVALUATION_ROUND ||--o{ CS_EVALUATION_SCORECARD : "phiếu chấm"
    USER ||--o{ CS_EVALUATION_SCORECARD : "evaluator"
    USER ||--o{ CS_EVALUATION_ROUND : "conclusion_actor"

    PROPOSAL ||--o{ TCT_EVALUATION_ROUND : "vòng chấm TCT"
    TCT_EVALUATION_ROUND ||--o{ TCT_EVALUATION_SCORECARD : "phiếu chấm"
    USER ||--o{ TCT_EVALUATION_SCORECARD : "evaluator"
    USER ||--o{ TCT_EVALUATION_ROUND : "conclusion_actor"

    CS_EVALUATION_ROUND {
        int id PK
        int proposal_id FK
        int round_number
        int required_evaluator_count
        int submitted_evaluator_count
        int final_score_novelty
        int final_score_effectiveness
        int final_score_applicability
        int final_total_score
        string auto_outcome "CT | SK_CS | REJECTED"
        string auto_rank
        datetime report_ready_at "đủ phiếu → kết luận được"
        datetime concluded_at
        int concluded_by FK
        text conclusion_comment
        datetime deleted_at "soft delete"
    }

    CS_EVALUATION_SCORECARD {
        int id PK
        int round_id FK
        int evaluator_id FK
        int score_novelty
        int score_effectiveness
        int score_applicability
        int total_score
        text comments
        datetime submitted_at
        datetime deleted_at "soft delete"
    }

    TCT_EVALUATION_ROUND {
        int id PK
        int proposal_id FK
        int round_number
        int required_evaluator_count
        int submitted_evaluator_count
        int final_total_score
        string auto_outcome "SK_TCT | REJECTED"
        datetime report_ready_at
        datetime concluded_at
        int concluded_by FK
        datetime deleted_at "soft delete"
    }

    TCT_EVALUATION_SCORECARD {
        int id PK
        int round_id FK
        int evaluator_id FK
        int total_score
        text comments
        datetime submitted_at
        datetime deleted_at "soft delete"
    }
```

## Implementation domain

```mermaid
erDiagram
    PROPOSAL ||--o| IMPLEMENTATION : "1:1"
    IMPLEMENTATION ||--o{ IMPLEMENTATION_TEAM_MEMBER : "team"
    IMPLEMENTATION ||--o{ IMPLEMENTATION_PHASE : "phases"
    IMPLEMENTATION_PHASE ||--o{ IMPLEMENTATION_TASK : "tasks"
    IMPLEMENTATION ||--o{ IMPLEMENTATION_BUDGET_ITEM : "budget"
    IMPLEMENTATION ||--o{ IMPLEMENTATION_KPI : "kpis"
    IMPLEMENTATION ||--o{ IMPLEMENTATION_RISK : "risks"
    IMPLEMENTATION ||--o{ IMPLEMENTATION_REPORT : "báo cáo tiến độ"
    IMPLEMENTATION ||--o{ SCALING_RESULT : "effectiveness score"
    IMPLEMENTATION_PHASE ||--o{ IMPLEMENTATION_PHASE_SUPPORTER : "nhân sự hỗ trợ"
    IMPLEMENTATION_TASK ||--o{ IMPLEMENTATION_TASK_SUPPORTER : "nhân sự hỗ trợ"
    USER ||--o{ IMPLEMENTATION_TEAM_MEMBER : "member"
    USER ||--o{ IMPLEMENTATION_TASK : "owner"
    USER ||--o{ IMPLEMENTATION_PHASE_SUPPORTER : "supporter"
    USER ||--o{ IMPLEMENTATION_TASK_SUPPORTER : "supporter"

    IMPLEMENTATION {
        int id PK
        int proposal_id FK, UK
        int progress_percent
        text notes
        date target_date
        datetime started_at
        datetime completed_at
        text actual_results
        text plan_vs_actual
        text roi
        text benefit_value
        int created_by FK
        datetime deleted_at "soft delete"
    }

    IMPLEMENTATION_TEAM_MEMBER {
        int id PK
        int implementation_id FK
        int user_id FK
        string team_role
        int participation_pct "CHECK 0 < x <= 100"
        int sort_order
    }

    IMPLEMENTATION_PHASE {
        int id PK
        int implementation_id FK
        string name
        date start_date
        date end_date
        int owner_user_id FK
        text deliverables
        datetime deleted_at "soft delete"
    }

    IMPLEMENTATION_TASK {
        int id PK
        int phase_id FK
        string name
        int owner_user_id FK
        date start_date
        date end_date
        string status
        datetime deleted_at "soft delete"
    }

    IMPLEMENTATION_PHASE_SUPPORTER {
        int phase_id PK, FK
        int user_id PK, FK
    }

    IMPLEMENTATION_TASK_SUPPORTER {
        int task_id PK, FK
        int user_id PK, FK
    }

    IMPLEMENTATION_BUDGET_ITEM {
        int id PK
        int implementation_id FK
        string item
        bigint amount_vnd
        datetime deleted_at "soft delete"
    }

    IMPLEMENTATION_KPI {
        int id PK
        int implementation_id FK
        string name
        string baseline
        string target
        datetime deleted_at "soft delete"
    }

    IMPLEMENTATION_RISK {
        int id PK
        int implementation_id FK
        string risk
        string impact
        string probability
        text mitigation
        datetime deleted_at "soft delete"
    }

    IMPLEMENTATION_REPORT {
        int id PK
        int implementation_id FK
        int created_by FK
        int progress_percent
        text content
        text comment
    }

    SCALING_RESULT {
        int id PK
        int implementation_id FK
        int scored_by FK
        int score
        text notes
    }
```

## Supporting tables

```mermaid
erDiagram
    USER ||--o{ NOTIFICATION : "receives"

    NOTIFICATION {
        int id PK
        int user_id FK
        string notification_type
        text message
        boolean is_read
        datetime created_at
        datetime deleted_at "soft delete"
    }

    SKCT_SEQUENCE {
        int id PK
        string domain_code
        int year
        int sequence "AUTO-INC theo (domain,year)"
    }

    SLA_THRESHOLD {
        string flow PK
        string status PK
        int days
        int updated_by FK
        datetime updated_at
    }

    JOB_RUN {
        string job_id PK
        datetime last_started_at
        datetime last_finished_at
        string last_status
        text last_result
        text last_error
        int consecutive_errors
    }
```

## RBAC v7 — ai giữ vai trò nào

Chỉ vẽ bảng và khoá. Luật ở [rbac.md](../rbac.md): bảng theo trụ cột §1 · satellite + thứ tự ghi
§2a · hai bảng tư cách §2b · quyền nền §3 · neo §5.2 · SoD §6e.
Ở bảng con, `group_type_code` / `is_singleton` (cột **dẫn xuất**) và `permission_kind` (cột
**hằng**) tồn tại để FK ghép chạy được — chúng ép «vai trò đúng loại nhóm», «vai trò đơn nhất chỉ
một người giữ» và ranh giới System/Business ngay ở DB, đừng «chuẩn hoá» chúng đi.

```mermaid
erDiagram
    USER ||--o{ USER_SYSTEM_ROLE : "trụ cột 1 — vai trò hệ thống"
    SYSTEM_ROLE ||--o{ USER_SYSTEM_ROLE : "assigned to"
    SYSTEM_ROLE ||--o{ SYSTEM_ROLE_PERMISSION : "ô quyền SYSTEM"
    PERMISSION ||--o{ SYSTEM_ROLE_PERMISSION : "(code, kind)"

    GROUP_TYPE ||--o{ GROUP : "loại nhóm"
    GROUP_TYPE ||--o{ GROUP_ROLE : "vai trò của loại"
    GROUP_ROLE ||--o{ GROUP_ROLE_PERMISSION : "ô quyền BUSINESS"
    PERMISSION ||--o{ GROUP_ROLE_PERMISSION : "(code, kind)"
    GROUP_ROLE ||--o{ GROUP_ROLE_CONFLICT : "role_a (SoD)"
    GROUP_ROLE ||--o{ GROUP_ROLE_CONFLICT : "role_b (SoD)"

    GROUP ||--o| DEPARTMENT : "satellite (PK = FK)"
    GROUP ||--o| COUNCIL : "satellite (PK = FK)"
    USER |o--o| GROUP : "authority_user_id (Thư ký riêng NCTQ)"

    USER ||--o{ USER_GROUP_ROLE : "trụ cột 2 — nhóm thường trực"
    GROUP ||--o{ USER_GROUP_ROLE : "(group_id, group_type_code)"
    GROUP_ROLE ||--o{ USER_GROUP_ROLE : "(group_role_id, group_type_code, is_singleton)"

    USER ||--o{ RECORD_ASSIGNEE : "trụ cột 3 — theo hồ sơ"
    GROUP_ROLE ||--o{ RECORD_ASSIGNEE : "(group_role_id, group_type_code)"

    SYSTEM_ROLE {
        int id PK
        string code UK "admin | member | mã vai trò tuỳ chỉnh"
        string name
        text description
        boolean is_system "true = admin/member dựng sẵn"
        datetime created_at
    }

    USER_SYSTEM_ROLE {
        int user_id PK, FK
        int system_role_id PK, FK
        int assigned_by FK
        datetime created_at
    }

    SYSTEM_ROLE_PERMISSION {
        int system_role_id PK, FK
        string permission_code PK, FK
        string permission_kind FK "hằng SYSTEM (CHECK)"
        datetime created_at
    }

    PERMISSION {
        string code PK "resource:action"
        string resource "UK (resource, action)"
        string action
        string kind "SYSTEM | BUSINESS; UK (code, kind) là đích FK ghép"
        string action_class "read | utility | workflow"
        string label_vi
        boolean is_baseline "quyền NỀN, chỉ BUSINESS"
        boolean is_delegable
        smallint sort_order
    }

    GROUP_TYPE {
        string code PK "FUNCTIONAL_DEPT, COUNCIL_CS, ... (code sở hữu)"
        string name
        string anchor_kind "none | dept | scope | record | authority"
        string satellite "departments | councils | NULL"
        smallint sort_order
    }

    GROUP_ROLE {
        int id PK
        string group_type_code FK
        string code "HEAD, SECRETARY, ... UK (group_type_code, code)"
        string name
        smallint rank
        boolean is_singleton "vai trò đơn nhất, VD Trưởng"
        boolean is_system
        datetime created_at
    }

    GROUP_ROLE_PERMISSION {
        int group_role_id PK, FK
        string permission_code PK, FK
        string permission_kind FK "hằng BUSINESS (CHECK)"
        datetime created_at
    }

    GROUP_ROLE_CONFLICT {
        int id PK
        int role_a_id FK "role_a_id < role_b_id; UK cặp"
        int role_b_id FK
        text reason_vi
    }

    GROUP {
        int id PK "UK (id, group_type_code) là đích FK ghép"
        string group_type_code FK
        string name
        int scope_id FK "scopes (không vẽ)"
        int authority_user_id FK "chỉ nhóm AUTHORITY_AIDE"
        boolean is_active
        datetime created_at
        datetime updated_at
        datetime deleted_at "soft delete"
    }

    COUNCIL {
        int id PK, FK "= groups.id; satellite rỗng, level suy từ group_type_code"
    }

    USER_GROUP_ROLE {
        int id PK
        int user_id FK "UK (user_id, group_id, group_role_id)"
        int group_id FK
        int group_role_id FK
        string group_type_code FK "dẫn xuất"
        boolean is_singleton FK "dẫn xuất; partial unique 1 người / (nhóm, vai trò đơn nhất)"
        boolean is_active
        int assigned_by FK
        datetime created_at
        datetime updated_at
    }

    RECORD_ASSIGNEE {
        int id PK
        string record_type "task | proposal"
        int record_id "neo đa hình, không FK"
        int user_id FK
        int group_role_id FK
        string group_type_code FK "COUNCIL_TASK | TASK_TEAM"
        string context "COUNCIL | DOSSIER | PLAN"
        boolean is_active
        int assigned_by FK
        datetime created_at
        datetime updated_at
    }
```

## Ghi chú

- **Soft delete**: các bảng thuộc ma trận DB-M1 user-facing / evaluation / implementation children dùng `deleted_at`. Mọi query trên các bảng user-facing PHẢI kèm `.where(Model.deleted_at.is_(None))`. Riêng satellite `departments`/`councils` không có cột này — xoá mềm nằm ở hàng `groups` của chúng (`Department.deleted_at` vẫn query được qua hybrid property).
- **Bảng không có model ORM**: baseline 001 có đúng một — `rbac_cache_version` (hàng singleton `id = 1`; `permission_service` bump mỗi lần ghi ma trận quyền để mọi worker nạp lại cache ở `core/authz/cache.py`).
- **JSONB**: `proposals.result_quantitative` dùng JSONB vì cấu trúc "giá trị làm lợi" khác nhau theo từng hồ sơ — giữ free-form thay vì mô hình hoá thành cột. `scope_of_application` đã được chuyển sang `text` (free-form) từ baseline migration consolidated 001.
- **Self-reference**: `departments.parent_id` → `departments.id` cho hierarchy 3 cấp (TCT → BAN → PHONG).
- **RBAC v7**: không còn bảng `roles`/`user_roles` kiểu cũ. Vai trò hệ thống: `users ↔ system_roles` qua `user_system_roles` (`admin`/`member` + vai trò tuỳ chỉnh); tư cách theo chức trách đọc từ ĐÚNG 2 bảng `user_group_roles` (nhóm thường trực) + `record_assignees` (theo hồ sơ). Satellite PK = FK: `departments.id === groups.id === councils.id`. Sơ đồ ở mục «RBAC v7 — ai giữ vai trò nào», luật ở [rbac.md](../rbac.md).
- **Audit trail**: `proposal_status_history` ghi mọi transition state machine; `notifications` được tạo cùng transaction (xem [sequence-pestel-scoring.md](./sequence-pestel-scoring.md)). (Bảng `approvals` cũ đã drop ở migration 005 — thay bằng `feasibility_evaluations` + `implementation_report_approvals`.)
- **Phạm vi sơ đồ**: ngoài mảng RBAC v7 (dùng chung cả 2 luồng), chỉ vẽ luồng **Ý tưởng (SKCT)**. Luồng **Nhiệm vụ KHCN** có bộ KH triển khai song sinh tiền tố `task_` (`task_implementation_phases/_tasks/_phase_supporters/_task_supporters`, cùng cột `participation_pct`) KHÔNG vẽ ở đây — xem `backend/app/models/task_implementation_plan.py`.
- **Nhân sự hỗ trợ (2026-08-17)**: `implementation_{phase,task}_supporters` là bảng nối PK kép, ghi qua `app/services/_plan_supporters.replace_supporters` — relationship phía cha là `viewonly`, ĐỪNG ghi qua ORM collection.