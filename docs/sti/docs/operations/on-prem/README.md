# PTSC STI On-Premises Infrastructure Implementation and Handover Plan

> **Version:** 1.4.01
>
> **Date:** 2026-08-10
>
> **Status:** Conditional handover guide — target architecture and procedures are documented, but repository implementation and acceptance evidence are still required
>
> **Audience:** The two remaining STI developers, Product Owner, management, authorized maintenance personnel, and any future infrastructure operator
>
> **Scope:** GitLab CE, GitLab Container Registry, GitLab Runner, one central Nginx proxy, PTSC STI UAT and Production, PostgreSQL 17, and a separate STI-owned MinIO Community instance designed for future S3-compatible integration
>
> **Deployment model:** On-premises virtual machines, Docker Compose, one host-installed Nginx HTTPS edge with private HTTP/native-protocol upstreams, no Nginx Proxy Manager, no Kong, no Kubernetes
>
> ⚠️ **Correction, 2026-09-03 (HT-08).** "no Kong" above describes the **target** state of this
> plan, not what the repository does today. The UAT compose
> (`infra/docker/uat/docker-compose.yml`) still runs Kong as its TLS terminator on ports
> 80/443, and the production deploy pipeline still **requires** it: `deploy-production.yml`
> fails unless preflight reports `KONG_STATUS=running/healthy`, and `KONG_IMAGE` is validated
> and threaded through `plan-production-deploy.sh`, `build-production-release.sh` and
> `run-production-release.sh`. Removing Kong per §18.1 therefore means editing the pipeline in
> the same change — otherwise every production release is blocked. Tracked as a go-live
> blocker in `docs/operations/go-live-checklist.md`.
>
> **Current lifecycle stage:** UAT/staging — users are testing functions while the two developers and Product Owner refine application, release, security, and operating processes; Production controls in this guide are target gates, not claims of current readiness
>
> **Operating assumption:** No dedicated DevSecOps officer and little routine central-IT assistance; two developers (one more experienced in operations) and the Product Owner must retain company-owned control, with any future maintenance personnel using the same provider-neutral, least-privilege handover
>
> **Maintenance horizon:** 2026-08-10 through 2029-08-10; review quarterly and replace or formally renew this plan before the horizon ends
>
> **Document owner:** STI Product Owner for approval; rotating STI technical primary for accuracy and evidence
>
> **Revision 1.4.01 focus:** retains the complete 1.4 architecture and controls, while making the selected certificate scheduler machine-readable, narrowing placeholder validation to explicit operational tokens, bounding recovery-control provisioning within the approved RTO, requiring shared reviewed validation logic for privileged dispatchers, and requiring concise incident-time runbooks derived from this implementation plan

---

## Bản đồ tài liệu

Kế hoạch này từng là MỘT file 5.168 dòng — một lần sửa vài dòng làm `git diff` không đọc
được, và người thi hành pha 3 phải cuộn qua 2.000 dòng mẫu của pha khác. Tách theo phần
(TL-04, 2026-09-04): **không cắt chữ nào**, chỉ chia chỗ ở. Số hiệu mục (§1…§32) giữ
nguyên để mọi trích dẫn cũ («§18.1», «§21») vẫn tra được.

| Phần | Mục | Nội dung | Dòng |
|---|---|---|---:|
| [Quyết định và tiêu chí nghiệm thu](./01-decision-and-criteria.md) | §1–§2 | Vì sao on-prem, kiến trúc chốt ở mức nguyên tắc, và các cổng phải qua mới được gọi là xong. | 153 |
| [Giả định, kiến trúc đích, mức tương thích của repo](./02-scope-and-architecture.md) | §3–§5 | Những gì phải xác nhận TRƯỚC khi cài, sơ đồ đích, và repo hiện đang lệch đâu. | 189 |
| [Pha 0–4: dựng hạ tầng](./03-build-phases.md) | §6–§10 | Năm pha dựng theo thứ tự: giành lại quyền · host/DNS/TLS · GitLab · VM dữ liệu · VM ứng dụng. | 780 |
| [Thay đổi bắt buộc trong repo](./04-repo-change-set.md) | §11 | Danh sách sửa trong mã nguồn để chạy được trên hạ tầng đích. | 112 |
| [Sao lưu, khôi phục, giám sát](./05-backup-and-monitoring.md) | §12–§13 | Quy trình backup/restore/DR và mức giám sát đủ cho đội hai người. | 248 |
| [Chuyển đổi UAT và Production](./06-cutover.md) | §14–§15 | Trình tự di trú UAT rồi cắt chuyển Production. | 105 |
| [Quyền sở hữu và lịch triển khai](./07-ownership-and-schedule.md) | §16–§17 | Mô hình vận hành không phụ thuộc nhà cung cấp + lịch đề xuất. | 66 |
| [Checklist nghiệm thu và sổ rủi ro](./08-acceptance-and-risk.md) | §18–§19 | Điều kiện ký nhận và các rủi ro đã nhận diện. | 90 |
| [Gói bàn giao và nền tảng vận hành](./09-handover-pack.md) | §20–§23 | Bằng chứng chống khoá nhà cung cấp, gói tài liệu theo site, máy trạm vận hành, lộ trình đào tạo người mới. | 364 |
| [Thư viện mẫu tham chiếu](./10-templates.md) | §24 | Toàn bộ file mẫu (compose, nginx, systemd, script…). Chiếm 39% kế hoạch — tách riêng để phần còn lại đọc được. | 2033 |
| [Runbook vận hành, sự cố, bảo trì định kỳ](./11-runbooks.md) | §25–§27 | Việc chạy hằng ngày, xử lý sự cố, và lịch bảo trì lặp lại. | 552 |
| [Vòng đời dịch vụ, sổ đo, cổng bàn giao cuối](./12-lifecycle-and-reporting.md) | §28–§30 | Kế hoạch 3 năm, các sổ đo/báo cáo, và cổng nghiệm thu bàn giao cuối cùng. | 401 |
| [Tham chiếu](./13-references.md) | §31–§32 | Tham chiếu trong repo và nguồn ngoài đã kiểm chứng. | 68 |

**Tổng 5161 dòng** trên 13 file, thay cho một file 5.168 dòng.
