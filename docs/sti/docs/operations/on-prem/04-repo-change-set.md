# Thay đổi bắt buộc trong repo

> Phần §11 của [Kế hoạch hạ tầng on-prem](./README.md) (bản 1.4.01, 2026-08-10). Bối cảnh, trạng thái và cảnh báo Kong nằm ở [README.md](./README.md) — đọc trước khi thi hành phần này.

## 11. Required repository change set

Implement the following as reviewed code before Production:

```text
.gitlab-ci.yml

infra/docker/data/docker-compose.yml
infra/environments/uat/compose.env.example
infra/environments/production/compose.env.example
infra/environments/data/compose.env.example
infra/environments/data/postgres.env.example
infra/environments/data/minio.env.example

infra/nginx/proxy/nginx.conf.example
infra/nginx/proxy/conf.d/sti-stage.conf.example
infra/nginx/proxy/conf.d/sti-production.conf.example
infra/nginx/proxy/conf.d/sti-files.conf.example
infra/nginx/proxy/conf.d/sti-gitlab.conf.example
infra/nginx/proxy/conf.d/sti-registry.conf.example
infra/nginx/proxy/snippets/proxy-headers.conf.example
infra/nginx/proxy/scripts/install-and-renew-cert.sh

scripts/data/provision-postgres.sh
scripts/data/provision-minio.sh
scripts/data/backup-recovery-set.sh
scripts/data/backup-postgres.sh
scripts/data/backup-minio.sh
scripts/data/restore-db.sh
scripts/data/restore-minio.sh
scripts/data/check-data-env.sh
scripts/data/compose-data.sh

backend/alembic/env.py
frontend/Dockerfile

scripts/deploy/check-app-env.sh
scripts/deploy/compose-app.sh
scripts/deploy/run-migration.sh
scripts/deploy/bootstrap-environment.sh
scripts/deploy/deploy-release.sh
scripts/deploy/rollback-release.sh
scripts/deploy/smoke-proxy.sh
scripts/deploy/check-ops-health.sh

scripts/ops/ptsc-deploy-dispatch
scripts/ops/ptsc-deploy-control
scripts/ops/ptsc-app-status
scripts/ops/ptsc-data-status
scripts/ops/ptsc-proxy-status
scripts/ops/ptsc-devops-status
scripts/ops/ptsc-devops-full-check
scripts/ops/ptsc-ops-change-control
scripts/ops/ptsc-recovery-control
scripts/ops/lib/ptsc-control-validation.sh
scripts/ops/validate-site-pack.sh
```

Modify:

| File/area | Required modification |
| --- | --- |
| `infra/docker/uat/docker-compose.yml` | Remove local data services/volumes; retain app only |
| `infra/docker/production/docker-compose.yml` | Same; remove demo storage coupling |
| App Compose port bindings | Add a private bind-address variable; allow central proxy access without binding to all interfaces |
| Compose operator interface | Add non-secret interpolation env files plus app/data wrapper scripts; raw `docker compose` commands must not depend on a previous shell's exported variables |
| deployment/rollback scripts | Stop managing data lifecycle; use the host identity guard, host-side lock, backup gate, candidate interface, and external connectivity |
| `deploy-release.sh` and `rollback-release.sh` | Write checksummed/root-finalized traceability metadata; change `current` atomically only after health and proxy smoke pass; preserve/reselect the prior healthy release if validation fails |
| CI remote deployment channel | Replace runtime `ssh-keyscan`, copied incoming scripts, and arbitrary SSH with separate UAT/Production keys, pinned host keys, a source-restricted forced command, and one exact validating sudo helper. The Production path invokes the fixed site-pack validator before deployment and records its non-secret result. |
| `scripts/deploy/check-env.sh` | Split app/data validation, remove admin-secret requirements from app hosts, and require approved STI DB/MinIO proxy endpoints rather than an unapproved external platform endpoint |
| legacy `install-ops-cron.sh`, `backup-cron.sh`, `healthcheck-cron.sh`, and `alert-mail.sh` | Quarantine and remove the legacy per-user cron entries during cutover. They are local-data/loopback-era utilities, and their local retention/pruning and success-on-mail-failure behavior is not target backup/monitoring evidence. Replace them with reviewed Data-VM systemd timers and the external monitor. |
| `scripts/deploy/backup-db.sh` / `restore-db.sh` | Replace the current local-container assumption with Data-VM-owned operations |
| Target `scripts/data/backup-postgres.sh` / `restore-db.sh` | Use one target name consistently; make Data-VM ownership, off-host verification, recovery-set manifest, and destructive controls explicit |
| `infra/postgres/init-databases.sh` | Make environment list explicit/rerunnable; separate owner/migrator/runtime/backup roles |
| `backend/alembic/env.py` and target app Compose | Add a one-shot `migrate` job that reads `MIGRATION_DATABASE_URL` only from a root-restricted `migration.env` or equivalent secret injection. The long-running backend receives only the DML-only `DATABASE_URL`; never place the migration URL in `backend.env`. |
| `scripts/deploy/bootstrap-environment.sh` / seed policy | Remove baseline seeding from the normal UAT/Production deployment path. Implement one idempotence-checked, one-time environment bootstrap for a confirmed-empty database, with two-person approval, a recorded initial-admin custody method, and immediate disabling/rotation of bootstrap flags and credentials. |
| UAT/Production env examples | Use approved STI DNS/TLS endpoints and domains; remove deployable example credentials and any future Data Platform placeholder from active runtime env |
| `backend/Dockerfile` or runtime command | Trust forwarded headers only from the dedicated proxy, not `*` |
| `frontend/nginx.conf` | Replace/parameterize fixed files CSP hostname |
| `.github` workflows | Retain during parallel migration, then mark retired after GitLab parity |
| `.gitlab-ci.yml` MinIO test setup | Port the current MinIO start command, readiness wait/fail diagnostics, bucket creation, and E2E CORS setup into a reviewed helper. A bare service alias is not enough. |
| `frontend/Dockerfile` and image build job | Treat every runtime-used `VITE_*` value, including `VITE_SSO_MICROSOFT`, as a build input and record it in the signed non-secret build manifest. Remove the obsolete `VITE_SUPABASE_URL` input/examples unless a reviewed source consumer is restored. Do not imply that a server-side `frontend.env` can change a static Vite image after build. |
| `frontend/nginx.conf` CSP | Validate the UAT CSP, then enforce `Content-Security-Policy` before Production. `Content-Security-Policy-Report-Only` is temporary only with a named exception, report destination, owner, and expiry; it is not a Production completion state. |
| `backend/pyproject.toml` / lock policy | Freeze MinIO SDK compatibility or require the real storage suite when it changes |
| backup/restore runbook | Replace live-volume MinIO tar guidance with object-level off-host backup/restore |
| `scripts/ops/restore-drill.sh` | Before create/drop, enforce inside the script a fixed isolated FQDN/IP allow-list, a deny-list of every live address, actual-host and all-resolved-address checks, a non-client-settable server-side identity function, and a drill-only credential with no access to `STI-DATA-01`. Reject `PGOPTIONS`; retain the `ptsc_drill*` name guard, print the resolved target, and add negative tests proving Data-VM and wrong-DNS targets are rejected. |
| `scripts/ops/validate-site-pack.sh` | Validate the restricted handover-pack structure and required non-secret records before any Production change or acceptance sign-off. Reject unresolved operational placeholders, missing required files, and invalid/expired recovery-control or owner/deputy records without printing sensitive field values. |
| `scripts/ops/lib/ptsc-control-validation.sh` | Provide the single reviewed implementation for strict key/value record parsing, duplicate/unknown-field rejection, identity-marker checks, UTC expiry, operator/reviewer separation, confirmation-token construction, and non-secret audit-field validation. Privileged dispatchers install the same pinned/checksummed helper and fail closed if it is absent or differs from the approved version; do not duplicate these rules independently in each controller. |
| `docs/operations/incident-runbook.md`, `backup-restore-runbook.md`, and `go-live-checklist.md` | Derive concise incident-time procedures from this plan, record the source plan version/section, remove obsolete local-data and per-host TLS instructions, and update them in the same reviewed change whenever an executable procedure changes. |
| `scripts/data/provision-minio.sh` | Do not pass root or application secrets in `mc`/shell process arguments. Implement a reviewed pinned-client or supported Admin-API provisioner that reads root-owned `0600` credential files, accepts only credential **file paths** as command arguments, redacts logs, and is tested to prove `ps`, logs, and audit output contain no secret. |
| deployment plan and go-live checklist | Record the five-VM topology, one dedicated proxy, no Kong, separate Data-VM services, internal-only access, domains, and restore gates |

Acceptance for this refactor includes the following **root-only implementation validation**. These commands are not ordinary-operator runbook commands and must not appear in an operator sudoers policy:

```bash
# ROOT-ONLY / READ-ONLY — Stage VM only
sudo /opt/evolution-ptsc/scripts/compose-app.sh uat config --quiet
sudo /opt/evolution-ptsc/scripts/compose-app.sh uat config --services

# ROOT-ONLY / READ-ONLY — Production VM only
sudo /opt/evolution-ptsc/scripts/compose-app.sh production config --quiet
sudo /opt/evolution-ptsc/scripts/compose-app.sh production config --services

# ROOT-ONLY / READ-ONLY — Data VM only
sudo /opt/ptsc-data/scripts/compose-data.sh config --quiet
sudo /opt/ptsc-data/scripts/compose-data.sh config --services
```

The normal application lifecycle must start only `backend` and `frontend`. A migration runs only as a separately invoked, one-shot, root-authorized `migrate` profile using its dedicated migration secret channel; it is never a long-running service. The Data Compose output must contain `postgres` and `minio`; it may additionally contain only reviewed, profile-gated one-shot provisioning jobs. It must contain no application frontend/backend and no Data Platform endpoint, volume, or account.
