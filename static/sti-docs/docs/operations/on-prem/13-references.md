# Tham chiếu

> Phần §31–§32 của [Kế hoạch hạ tầng on-prem](README.md) (bản 1.4.01, 2026-08-10). Bối cảnh, trạng thái và cảnh báo Kong nằm ở [README.md](README.md) — đọc trước khi thi hành phần này.

## 31. Local repository references

The compatibility conclusions in this plan were checked against:

- [Current deployment plan](../../deployment-plan.md)
- [System architecture and single-worker constraint](../../system-architecture.md)
- [UAT Compose](../../../infra/docker/uat/docker-compose.yml)
- [Production Compose](../../../infra/docker/production/docker-compose.yml)
- `Deployment script`
- `Application rollback script`
- `Current loopback smoke script`
- `Environment validator`
- `Database backup script`
- `Database restore script`
- [Isolated database restore-drill script](../../../scripts/ops/restore-drill.sh)
- [Current backup/restore runbook](../backup-restore-runbook.md)
- [Root operational command interface](../../../Makefile)
- [PostgreSQL provisioning script](../../../infra/postgres/init-databases.sh)
- [Backend settings](../../../backend/app/core/config.py)
- [Alembic migration environment](../../../backend/alembic/env.py)
- [Storage adapter](../../../backend/app/core/storage.py)
- [Real MinIO integration test](../../../backend/tests/integration/test_storage_minio_real.py)
- [Backend container runtime](../../../backend/Dockerfile)
- [Frontend Nginx/CSP](../../../frontend/nginx.conf)
- [Frontend image build](../../../frontend/Dockerfile)
- [GitLab CI](../../../.gitlab-ci.yml) (MinIO + Postgres as job `services:`)
- [GitLab quality gates](../../../.gitlab/ci/quality.yml)
- `GitHub deployment workflow`
- [Nightly k6 budget](../../../.gitlab/ci/nightly.yml) (replaced the GitHub nightly workflow; `.github/` removed 2026-10-04)

## 32. External references verified for this plan

These primary references were rechecked on 2026-08-10. Product tiers, versions, support status, and upgrade paths can change; recheck them during every quarterly lifecycle review and immediately before implementation or upgrade.

- [MinIO archived Community repository](https://github.com/minio/minio) — archived 2026-04-25 and marked no longer maintained.
- [GitLab Linux package installation](https://docs.gitlab.com/install/package/)
- [GitLab installation requirements](https://docs.gitlab.com/install/requirements/)
- [GitLab Container Registry administration](https://docs.gitlab.com/administration/packages/container_registry/)
- [GitLab Runner security](https://docs.gitlab.com/runner/security/)
- [GitLab merge request approvals and Free-tier limitation](https://docs.gitlab.com/user/project/merge_requests/approvals/)
- [GitLab protected environments and tier availability](https://docs.gitlab.com/ci/environments/protected_environments/)
- [GitLab backup](https://docs.gitlab.com/administration/backup_restore/backup_gitlab/)
- [GitLab restore](https://docs.gitlab.com/administration/backup_restore/restore_gitlab/)
- [GitLab upgrade paths](https://docs.gitlab.com/update/upgrade_paths/)
- [PostgreSQL 17 backup and restore](https://www.postgresql.org/docs/17/backup.html)
- [PostgreSQL 17 continuous archiving/PITR](https://www.postgresql.org/docs/17/continuous-archiving.html)
- [PostgreSQL 17 data checksums](https://www.postgresql.org/docs/17/checksums.html)
- [PostgreSQL routine vacuuming and autovacuum](https://www.postgresql.org/docs/17/routine-vacuuming.html)
- [PostgreSQL client authentication](https://www.postgresql.org/docs/17/client-authentication.html)
- [Docker Engine installation for Ubuntu](https://docs.docker.com/engine/install/ubuntu/)
- [Docker packet filtering and firewalls](https://docs.docker.com/engine/network/packet-filtering-firewalls/)
- [Docker logging configuration](https://docs.docker.com/engine/logging/configure/)
- [Nginx proxy module](https://nginx.org/en/docs/http/ngx_http_proxy_module.html)
- [Nginx configuration reload and graceful worker replacement](https://nginx.org/en/docs/control.html)
- [Certbot renewal and hook behavior](https://eff-certbot.readthedocs.io/en/stable/using.html#renewing-certificates)
- [Nginx Proxy Manager official setup and persistent-state model](https://nginxproxymanager.com/setup/)
- [Nginx Proxy Manager advanced-configuration model](https://nginxproxymanager.com/advanced-config/)
- [Nginx Proxy Manager security-support policy](https://github.com/NginxProxyManager/nginx-proxy-manager/security)
- [RFC 1034 — Domain Names: Concepts and Facilities](https://www.rfc-editor.org/rfc/rfc1034)
- [RFC 1035 — Domain Names: Implementation and Specification](https://www.rfc-editor.org/rfc/rfc1035)
- [RFC 1123 — Internet host naming requirements](https://www.rfc-editor.org/rfc/rfc1123)

---

**Plan authority:** This file describes the target implementation. It does not claim the repository changes in section 11 already exist. Code remains the source of truth for current behavior; Production remains blocked until the implementation and acceptance evidence are complete.
