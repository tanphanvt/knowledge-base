# Assistance request — CVE-2026-98432 (ref. VTI_2026_0709)

| Field | Value |
| --- | --- |
| Purpose | Request help from Viettel Threat Intelligence (VTI) for CVE-2026-98432 on PTSC servers. |
| Reference advisory | VTI_2026_0709, TLP:GREEN. See the [English translation](VTI-2026-0709-cve-2026-98432-en.md). |
| Operating plan | [Corrected mitigation plan](VTI-2026-0709-mitigation-plan.md). Do not use the earlier draft commands. |
| Classification | TLP:GREEN. Share with VTI and PTSC staff who need it. Do not publish openly. |
| Prepared | 2026-11-05 15:15:04 +07:00 |
| Revised after review | 2026-11-05 15:45:30 +07:00; three read-only review subagents |
| Revised after verification | 2026-11-05 15:48:45 +07:00; one read-only verification subagent |
| Document status | **Draft for PTSC owner approval. Nothing in this file has been sent to VTI or any external party.** |
| Host facts | **UNKNOWN.** No PTSC host was inspected when this draft was written. Complete the placeholders and discovery evidence before sending. |

Two parts follow. Part 1 is the English record. Part 2 is the Vietnamese outgoing text, written in
the formal Vietnamese advisory style. Keep both versions equivalent when you edit either one.

Complete every `<...>` field before sending. Do not send this file with placeholders left empty.

---

## Part 1 — English request

> **Subject: Request for assistance — CVE-2026-98432 on PTSC Ubuntu servers (ref. VTI_2026_0709)**
>
> Dear VTI team,
>
> PTSC operates the PTSC STI science and technology management system on an on-premise Docker
> Compose stack. Our repository design describes Ubuntu hosts for a UAT application VM, a production
> application VM, one data VM shared by both environments, a central ingress proxy, and a DevOps VM.
> **We have not verified this design on live servers, and we have not confirmed the Ubuntu release,
> running kernel, or kernel source package on any host.** We will send the discovery evidence as soon
> as our IT team completes the read-only checks.
>
> **What we understand already.** Ubuntu rates this CVE Critical, CVSS 3.1 score 9.8. Canonical
> states that the flaw is not specific to MPTCP and that security updates are the appropriate
> mitigation. AWS describes demonstrated unauthenticated remote code execution against a host with
> an MPTCP listener. We do not treat MPTCP disablement as a fix.
>
> We request VTI assistance with the following four items.
>
> 1. **Package mapping.** Which Ubuntu package fixes this CVE for our kernel? Please confirm the
>    source package, kernel flavour, and version. We note that Canonical lists `5.15.0-203.213` for
>    Ubuntu 22.04 (Jammy) generic `linux` and `6.8.0-149.149` for Ubuntu 24.04 (Noble) generic
>    `linux` as fixes available in the `-proposed` pocket. For Ubuntu 22.04 `linux-hwe-6.8`, Canonical
>    records version `6.8.0-149.149~22.04.1` as work in progress; we do not treat that entry as a
>    published `-proposed` fix. We understand that proposed availability, normal-channel release, and
>    approval for our production hosts are three different things. We do not select a kernel from
>    upstream stable-version tables.
> 2. **Supported distribution route.** Please confirm the vendor publication state of those packages
>    and recommend a supported way to obtain them for an on-premise Ubuntu estate. Our own IT team
>    will confirm which mirror our network may use and will test that access; we do not expect VTI to
>    confirm our internal mirror. If a fix is reachable only through `-proposed`, what rollout and
>    rollback practice does VTI recommend for a production host?
> 3. **Detection and verification.** Does VTI recommend any detection or verification method for this
>    CVE? Advisory VTI_2026_0709 carries no indicator of compromise and no detection rule. We
>    understand that firewall drop counters are not a validated exploitation detector, and that quiet
>    logs are not proof that no exploitation occurred.
> 4. **Design review.** Please review our planned packet-filter placement before we apply it: the
>    container network namespaces, the actual inbound path through the ingress proxy, and any route
>    that bypasses that proxy.
>
> **Host facts we cannot state yet.**
>
> | No. | Item | Status |
> | --- | --- | --- |
> | 1 | Ubuntu release per host | Unknown |
> | 2 | Running kernel per host | Unknown |
> | 3 | Kernel source package and flavour | Unknown |
> | 4 | Reachability from the Internet | Not verified |
> | 5 | Component that terminates TCP on port 443 | Not identified |
> | 6 | Evidence of exploitation | Not verified; no data collected |
>
> **Operational constraints, taken from the repository design and not operationally verified.**
>
> - The design gives UAT and production one shared data VM. If that holds in operation, a reboot of
>   that VM interrupts both environments at the same time.
> - The design has no high-availability option. Each host then needs its own maintenance window and a
>   tested console-recovery path.
> - Our position is to delay public Internet publication until the hosts on the assessed path run a
>   verified fixed kernel. This is a proposal that needs the PTSC owner's approval.
> - We plan to narrow reachable services first, then update the kernel and reboot. We treat those
>   restrictions as risk reduction, not as a fix.
>
> Please advise the fastest supported path, and tell us what evidence you need from us first.
>
> Contact: `<name, role, organisation, phone, email>`. Maintenance window requested: `<date, time>`.
>
> Attachments: see section 8.

---

## Part 2 — Bản tiếng Việt (phong cách văn bản đề nghị phối hợp)

> **TÊN ĐƠN VỊ CHỦ QUẢN: `<tên đơn vị chủ quản>`**
> **TÊN ĐƠN VỊ BAN HÀNH: `<tên đơn vị ban hành>`**
>
> Số: `<số văn bản>`
> V/v: Đề nghị phối hợp xác định gói vá và biện pháp giảm thiểu lỗ hổng CVE-2026-98432 trên máy chủ
> Ubuntu của Hệ thống quản lý khoa học công nghệ — đổi mới sáng tạo PTSC (PTSC STI)
>
> **Kính gửi:** `<tên đơn vị đầu mối>` — Đầu mối phát hành khuyến cáo VTI_2026_0709
>
> **1. Căn cứ phối hợp**
>
> - Khuyến cáo an toàn không gian mạng VTI_2026_0709 (mức phân loại TLP:GREEN) về lỗ hổng
>   CVE-2026-98432 trong giao thức TCP/IPv4 của nhân Linux.
> - Tài liệu tình trạng lỗ hổng của Canonical (ubuntu.com/security/CVE-2026-98432), bản cập nhật
>   ngày 04/11/2026. Canonical xếp lỗ hổng ở mức **Critical**, điểm CVSS 3.1 là **9.8**; Canonical
>   khẳng định lỗ hổng **không đặc thù cho MPTCP** và bản tin cập nhật bảo mật là biện pháp phù hợp.
> - Bản thông báo của AWS (security bulletin 2026-160-AWS), bản cập nhật ngày 04/11/2026, mô tả kịch
>   bản thực thi mã từ xa, không cần xác thực, đã được chứng minh trên máy chủ có listener MPTCP.
>
> **2. Hiện trạng hệ thống của PTSC**
>
> 2.1. Mô hình triển khai theo tài liệu thiết kế trong repository: hạ tầng tự quản đặt tại nội bộ
> (on-premise), chạy bằng Docker Compose trên máy chủ Ubuntu, gồm máy chủ ứng dụng UAT, máy chủ ứng
> dụng môi trường vận hành chính thức, một máy chủ dữ liệu dùng chung cho cả hai môi trường, máy chủ
> proxy vào và máy chủ DevOps. **PTSC chưa kiểm chứng mô hình này trên hệ thống thực tế.**
>
> 2.2. Thông tin cần xác minh:
>
> | STT | Hạng mục | Hiện trạng | Ghi chú |
> | --- | --- | --- | --- |
> | 1 | Bản phát hành Ubuntu của từng máy chủ | Chưa xác định | Cần khảo sát trực tiếp trên máy chủ |
> | 2 | Phiên bản nhân đang chạy (`uname -r`) | Chưa xác định | Chưa thu thập được; cần đầu mối SSH do IT cấp |
> | 3 | Gói nguồn và dòng nhân (`linux`, `linux-hwe-6.8`, …) | Chưa xác định | Ảnh hưởng trực tiếp tới gói vá cần cài |
> | 4 | Phạm vi truy cập từ Internet | Chưa xác minh | Cần Bộ phận mạng xác nhận |
> | 5 | Thành phần kết thúc (terminate) kết nối TCP tại cổng 443 | Chưa xác định | Cần xác nhận Nginx trên máy chủ hay Kong |
> | 6 | Bằng chứng bị tấn công khai thác | Chưa xác minh; chưa thu thập dữ liệu | Chưa có khuyến cáo về chỉ báo xâm nhập (IOC) |
>
> 2.3. PTSC chưa khẳng định các máy chủ của mình đã bị ảnh hưởng hay chưa bị ảnh hưởng. Toàn bộ
> thông tin tại mục 2.2 sẽ được bổ sung bằng bằng chứng khảo sát trước khi triển khai bất kỳ thay đổi
> nào.
>
> **3. Nội dung đề nghị phối hợp**
>
> 3.1. **Xác định gói vá đúng** — Đề nghị Quý Đơn vị xác nhận gói Ubuntu (gói nguồn, dòng nhân, phiên
> bản) chứa bản vá CVE-2026-98432 phù hợp với hệ thống của PTSC. PTSC ghi nhận các thông tin sau từ
> Canonical:
>
> - Ubuntu 22.04 (Jammy), gói `linux` generic: bản vá `5.15.0-203.213` đã có trên kho `-proposed`.
> - Ubuntu 24.04 (Noble), gói `linux` generic: bản vá `6.8.0-149.149` đã có trên kho `-proposed`.
> - Đối với Ubuntu 22.04, Canonical ghi nhận `linux-hwe-6.8` phiên bản `6.8.0-149.149~22.04.1` đang
>   được xử lý; PTSC chưa xem đây là bản vá đã phát hành trên kho `-proposed`.
>
> PTSC hiểu rằng "có trên kho `-proposed`", "đã phát hành trên kênh cập nhật chuẩn" và "được phép cài
> cho máy chủ vận hành chính thức" là ba trạng thái khác nhau. PTSC không chọn phiên bản nhân theo bảng
> phiên bản nhân upstream.
>
> 3.2. **Phương án phân phối gói** — Đề nghị Quý Đơn vị xác nhận trạng thái phát hành của các gói nêu
> trên và khuyến nghị cách thức cập nhật được hỗ trợ cho cụm máy chủ Ubuntu đặt tại nội bộ. PTSC sẽ
> tự xác minh máy chủ phản chiếu (mirror) Ubuntu mà mạng của PTSC được phép truy cập và tự kiểm tra
> khả năng kết nối. Trường hợp chỉ có thể dùng kho `-proposed`, đề nghị Quý Đơn vị hướng dẫn quy trình
> cập nhật và quy trình hoàn nguyên an toàn cho máy chủ vận hành chính thức.
>
> 3.3. **Hướng dẫn phát hiện và xác minh** — Đề nghị Quý Đơn vị cung cấp hoặc xác nhận phương pháp
> phát hiện, giám sát, xác minh việc khai thác lỗ hổng, kèm quy tắc phát hiện nếu có. Khuyến cáo
> VTI_2026_0709 chưa cung cấp IOC và chưa cung cấp quy tắc phát hiện. PTSC hiểu rằng bộ đếm gói tin bị
> tường lửa loại bỏ không phải là bằng chứng xác nhận có hay không có khai thác, và nhật ký không phát
> sinh cảnh báo không chứng minh hệ thống chưa bị khai thác.
>
> 3.4. **Rà soát phương án tạm thời** — Đề nghị Quý Đơn vị rà soát phương án chặn gói tin TCP/IPv4 có
> IP options trước khi PTSC áp dụng, bao gồm: phạm vi áp dụng theo không gian tên mạng (network
> namespace) của container, đường đi thực tế của luồng tin vào qua máy chủ proxy, và các luồng tin đi
> vòng qua proxy. PTSC xác định đây là biện pháp giảm thiểu rủi ro tạm thời, không phải bản vá; việc
> tắt MPTCP không được xem là đã khắc phục lỗ hổng.
>
> **4. Điều kiện và ràng buộc vận hành (theo tài liệu thiết kế, chưa kiểm chứng trên hệ thống thực tế)**
>
> - Theo thiết kế, máy chủ dữ liệu dùng chung cho cả UAT và môi trường vận hành chính thức. Nếu đúng
>   như thiết kế, việc khởi động lại máy chủ này làm gián đoạn đồng thời cả hai môi trường.
> - Theo thiết kế, hệ thống không bảo đảm tính sẵn sàng cao (high availability). Mỗi máy chủ cần
>   một cửa sổ bảo trì riêng và một phương án khôi phục qua console đã được kiểm thử.
> - PTSC đề xuất tạm hoãn việc công khai dịch vụ trên Internet cho tới khi các máy chủ trên luồng truy
>   cập được đánh giá đều đang chạy nhân đã vá và đã được xác minh. Đề xuất này cần người có thẩm
>   quyền của PTSC phê duyệt.
> - PTSC ưu tiên thu hẹp phạm vi truy cập trước, sau đó mới cập nhật nhân và khởi động lại.
>
> **5. Đề nghị Quý Đơn vị**
>
> 5.1. Cho biết phương án xử lý nhanh nhất được hỗ trợ mà vẫn bảo đảm an toàn, phù hợp với ràng buộc
> tại mục 4.
>
> 5.2. Cho biết thông tin, bằng chứng Quý Đơn vị cần PTSC cung cấp trước (phiếu khảo sát hiện trạng,
> nhật ký, sơ đồ mạng) và thời gian PTSC cần gửi bổ sung.
>
> 5.3. Bố trí đầu mối kỹ thuật phối hợp trực tiếp trong `<khoảng thời gian đề nghị>`.
>
> **6. Tài liệu đính kèm**
>
> | STT | Tài liệu | Định dạng | Ghi chú |
> | --- | --- | --- | --- |
> | 1 | Bảng hiện trạng nhân và gói nhân từng máy chủ (`uname -r`, `/etc/os-release`, `dpkg -l 'linux-image*'`) | `.txt` / `.md` | Bổ sung sau khi khảo sát; không kèm thông tin xác thực |
> | 2 | Sơ đồ kết nối và phạm vi truy cập dịch vụ | `.md` / `.png` | Che địa chỉ và thông tin hạ tầng không cần thiết |
> | 3 | Kế hoạch giảm thiểu CVE-2026-98432 | `.md` | Bản đã rà soát nội bộ; đã kiểm tra và che thông tin nhạy cảm |
>
> **7. Đầu mối liên hệ**
>
> - Họ và tên: `<họ tên>` — `<chức vụ>`
> - Đơn vị: `<đơn vị>`
> - Điện thoại: `<điện thoại>` — Email: `<email>`
> - Khung thời gian đề nghị phối hợp: `<ngày, giờ>`
>
> PTSC trân trọng đề nghị Quý Đơn vị phối hợp hỗ trợ và rất mong nhận được phản hồi sớm.
>
> **`<CHỨC DANH NGƯỜI KÝ>`**
> `<Họ và tên>`
>
> _`<Địa danh>`, ngày `<ngày>` tháng `<tháng>` năm `<năm>`_
>
> **Nơi nhận:**
> - Như trên;
> - `<Bộ phận/đơn vị phối hợp trong PTSC>`;
> - Lưu: `<nơi lưu>`.

---

## 8. Attachment rules

Review every attachment before it leaves PTSC. Remove internal details that the recipient does not
need, including internal host names, private addresses, and ports.

| Send | Do not send |
| --- | --- |
| Kernel and OS discovery output per host. | Any `.env` file, real or example with real values. |
| Network diagram with reachability, redacted where possible. | Passwords, private keys, tokens, or SSH keys. |
| The corrected mitigation plan, after a redaction review. | Full container or process inspection dumps. |
| This request. | Real business records or attachments taken from production. |

## 9. Notes before you send

1. Replace every `<...>` placeholder. An unfinished request wastes the response time you need.
2. Confirm the addressee name and the issuing organisation. This file does not state VTI's exact
   organisational unit.
3. Do not state that PTSC hosts are affected. Report the discovery facts instead.
4. Keep the two language versions equivalent. If you change a claim in one, change it in the other.
5. Mark every architecture statement as planned or as verified. Do not let a design value read as a
   live fact.
6. Get the PTSC owner's approval before sending. External contact is a communication on the
   organisation's behalf. The delay of Internet publication also needs that approval.
7. Record the date and the channel of the sent request, plus VTI's reply, in the change record.
8. Do not give VTI host access without a separate approval, a scoped account, and a change window.
   Kernel patching and reboots remain PTSC IT's work.

## Related documents

- [Corrected mitigation plan](VTI-2026-0709-mitigation-plan.md) — the plan to follow.
- [Verified source status](research-upstream-status.md) — package facts with sources and limits.
- [Mitigation evidence](research-mitigations.md) — what each temporary control can and cannot do.
- [VTI advisory, English translation](VTI-2026-0709-cve-2026-98432-en.md).
