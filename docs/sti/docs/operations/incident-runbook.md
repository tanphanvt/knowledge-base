# Runbook: Sự cố (Incident)

> 1 trang. Mục tiêu: người trực KHÔNG cần nhớ gì — làm theo từ trên xuống.

## Mức độ

| Mức | Định nghĩa | Phản ứng |
|---|---|---|
| SEV-1 | Production sập / mất data / lộ dữ liệu | Xử ngay, gọi chủ dự án |
| SEV-2 | Chức năng chính hỏng (login, nộp hồ sơ, phê duyệt) | Trong ngày |
| SEV-3 | Lỗi lẻ, có workaround | Ghi issue, xử theo sprint |

## 5 phút đầu (mọi SEV)

```bash
ssh <deploy-user>@<server>
docker ps                                   # container nào chết?
curl -fsS http://127.0.0.1:<BACKEND_PORT>/health
docker logs --tail 200 <backend-container>  # traceback?
df -h                                       # đầy disk? (thủ phạm quen: backups/)
```

- Log có cấu trúc (JSON, tra được theo `user.id`/`trace.id`) đã lên Kibana — xem
  [elk-logging.md](./elk-logging.md); `docker logs` ở trên chỉ để đọc JSON thô lúc Kibana
  không vào được.
- Lỗi JavaScript phía trình duyệt cũng nằm trên Kibana: `event.code: "http.frontend_error"`
  (`ctx.page` cho biết trang nào, ADR-0019).
- Job `healthcheck` của scheduled pipeline đỏ trong GitLab, log ghi rõ env + endpoint nào hỏng.
  Nếu `HEALTHCHECK_DEEP_TOKEN_<ENV>` đã khai, log còn có ba dòng `deep`: `SELECT 1` thật,
  mức chiếm dụng pool, mức đầy đĩa. **Chưa khai token thì job KHÔNG chạm database** và
  Postgres chết vẫn xanh — job tự in cảnh báo nói rõ env nào đang mù.
- Hỏi thẳng backend khi cần số ngay:
  ```bash
  curl -s -H "X-Health-Token: <HEALTH_DEEP_TOKEN>" https://<env>/api/v1/health/deep
  ```

## Cây quyết định

1. **Container chết / restart loop** → `docker logs` tìm nguyên nhân → `docker compose -f /opt/evolution-ptsc/docker/<env>/docker-compose.yml up -d <svc>`.
2. **Hỏng ngay sau deploy** → mở ĐÚNG pipeline đã deploy bản hỏng, bấm job thủ công
   **`rollback_production`**. Nó mang sẵn SHA runtime trước đó (`PROD_ROLLBACK_SHA`), nên
   không phải nhớ gì; muốn lùi xa hơn thì chạy lại pipeline với biến `ROLLBACK_SHA=<sha40>`.
   Đường tay khi GitLab không vào được: `activate-release <prev-sha>` trên VM (`ls releases/<env>/`).
   ⚠️ **Rollback chỉ lùi CODE.** Migration đã chạy thì schema KHÔNG lùi theo → restore DB
   theo [backup-restore-runbook](./backup-restore-runbook.md).
3. **DB hỏng/mất data** → NGỪNG ghi (down backend), restore từ backup mới nhất — làm theo runbook backup-restore, production cần `CONFIRM_PRODUCTION_RESTORE=1`.
4. **Disk đầy** → trên VM data xoá dump cũ nhất trong `/var/backups/ptsc/<env>/` (giữ ≥3 bản mới); hạ `BACKUP_RETENTION_DAYS` trong `/etc/ptsc/backup.env` nếu tái diễn. Đáng lẽ không nên tới đây: job healthcheck đỏ từ mức 85% (`HEALTHCHECK_DISK_WARN_PCT`).
5. **Chậm bất thường, request treo rồi 500** → nghi cạn pool kết nối. Xem dòng `deep pool` trong log healthcheck hoặc gọi thẳng `/api/v1/health/deep`. Trần hiện tại 30 (`DB_POOL_SIZE` 20 + `DB_MAX_OVERFLOW` 10); chạm trần thường xuyên là việc phải sizing lại, không phải nâng số cho qua đêm.
6. **Nghi lộ secret** → rotate theo thứ tự: JWT_SECRET_KEY (revoke all phiên) → SMTP → service account MinIO (`S3_SECRET_KEY`, tạo lại bằng `mc admin user`); tham chiếu Phase-0 Task 6.

## Sau sự cố

- Ghi 5 dòng: giờ phát hiện → nguyên nhân → cách xử → thời gian gián đoạn → phòng ngừa.
- Nếu phòng ngừa = việc code: mở issue, đừng để trôi.

## Liên hệ

> 🔴 **CHƯA ĐIỀN — ô chặn go-live** ([go-live-checklist §A4](./go-live-checklist.md)).
> Ở quy mô 500 người, một sự cố SEV-1 không có chủ là sự cố kéo dài tới sáng hôm sau.
> Điền tên thật, không điền tên phòng ban: lúc 2 giờ sáng người trực gọi một NGƯỜI.

| Vai trò | Ai | Kênh chính | Ngoài giờ |
|---|---|---|---|
| Chủ dự án / quyết SEV-1 | (điền khi go-live) | (điền) | (số điện thoại) |
| Vận hành server (VM app + data) | (điền khi go-live) | (điền) | (số điện thoại) |
| IT Tổng công ty (mạng, DNS, cert) | (điền khi go-live) | (điền) | (điền) |
| Nhận mail cảnh báo tự động (`ALERT_EMAIL`) | (điền khi go-live) | mail — điền cùng giá trị vào `ALERT_EMAIL` của uat/production | (ai đọc mail ngoài giờ) |

Mail cảnh báo tự động hiện chỉ có một loại: healthcheck theo lịch của GitLab ngừng gọi quá 90
phút ([backup-restore-runbook §6.2](./backup-restore-runbook.md#62-khi-chính-healthcheck-ngừng-chạy-ht-27)).
Healthcheck ĐỎ thì GitLab báo theo cài đặt thông báo cá nhân của người đặt lịch — người trực
phải bật thông báo «Failed pipeline» cho lịch đó, không thì job đỏ ngoài giờ không ai biết.

**Không liên lạc được ai trong 15 phút?** Người phát hiện tự quyết theo thứ tự này và ghi lại:
dừng ghi (down backend) an toàn hơn để chạy tiếp khi nghi mất/hỏng dữ liệu; mọi việc khác
thì chờ, đừng restore hay rollback một mình khi chưa chắc nguyên nhân.
