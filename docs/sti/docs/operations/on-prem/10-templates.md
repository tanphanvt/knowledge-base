# Thư viện mẫu tham chiếu

> Phần §24 của [Kế hoạch hạ tầng on-prem](./README.md) (bản 1.4.01, 2026-08-10). Bối cảnh, trạng thái và cảnh báo Kong nằm ở [README.md](./README.md) — đọc trước khi thi hành phần này.

## 24. Reference implementation templates

All examples in this section are `TEMPLATE` unless explicitly labeled otherwise. They describe the target architecture; several target files do not exist in the current repository yet.

### 24.1 Non-secret site variables

Keep a reviewed non-secret values file or inventory for substitution. Do not mix it with credentials.

```dotenv
# TEMPLATE — non-secret example only
PROXY_IP=<assigned-private-ip>
DEVOPS_IP=192.168.23.221
STAGE_IP=192.168.23.222
PRODUCTION_IP=192.168.23.223
DATA_IP=192.168.23.224
PROXY_NODE_HOST=sti-proxy-01.infra.sti.ptsc.com.vn
DEVOPS_NODE_HOST=sti-devops-01.infra.sti.ptsc.com.vn
STAGE_NODE_HOST=sti-stage.infra.sti.ptsc.com.vn
PRODUCTION_NODE_HOST=sti-prod-01.infra.sti.ptsc.com.vn
DATA_NODE_HOST=sti-data-01.infra.sti.ptsc.com.vn
EDGE_SERVICE_HOST=edge.shared.svc.sti.ptsc.com.vn
UAT_DB_HOST=db.uat.svc.sti.ptsc.com.vn
PRODUCTION_DB_HOST=db.prod.svc.sti.ptsc.com.vn

UAT_SERVICE_HOST=sti-stage.ptsc.com.vn
PRODUCTION_SERVICE_HOST=sti.ptsc.com.vn
FILES_SERVICE_HOST=sti-files.ptsc.com.vn
UAT_S3_INTERNAL_HOST=s3.uat.svc.sti.ptsc.com.vn
PRODUCTION_S3_INTERNAL_HOST=s3.prod.svc.sti.ptsc.com.vn
GITLAB_SERVICE_HOST=sti-gitlab.ptsc.com.vn
REGISTRY_SERVICE_HOST=sti-registry.ptsc.com.vn
UAT_LEGACY_ALIAS=<none-or-confirmed-fqdn>
PRODUCTION_LEGACY_ALIAS=<none-or-confirmed-fqdn>

SERVER_ROOT=/opt/evolution-ptsc
DATA_ROOT=/opt/ptsc-data
```

Resolve every placeholder before go-live. Use DNS names in application configuration where operationally stable; use fixed private IPs in firewall rules and record their owner.

Compose interpolation needs its own **non-secret** installed file; service `env_file` entries do not provide values to Compose itself. Keep image digests out of app `compose.env` because the app wrapper reads them from the current release metadata.

```dotenv
# TEMPLATE — infra/environments/uat/compose.env.example
APP_BIND_ADDRESS=192.168.23.222
BACKEND_PORT=18002
FRONTEND_PORT=18012
BACKEND_MEM_LIMIT=512m
FRONTEND_MEM_LIMIT=256m
```

```dotenv
# TEMPLATE — infra/environments/production/compose.env.example
APP_BIND_ADDRESS=192.168.23.223
BACKEND_PORT=18003
FRONTEND_PORT=18013
BACKEND_MEM_LIMIT=512m
FRONTEND_MEM_LIMIT=256m
```

```dotenv
# TEMPLATE — infra/environments/data/compose.env.example
DATA_BIND_ADDRESS=192.168.23.224
DATA_DOCKER_SUBNET=<approved-non-overlapping-rfc1918-cidr>
DATA_DOCKER_GATEWAY=<approved-gateway-ip-inside-that-cidr>
POSTGRES_IMAGE=sti-registry.ptsc.com.vn/<group>/<project>/postgres@sha256:<digest>
MINIO_IMAGE=sti-registry.ptsc.com.vn/<group>/<project>/minio@sha256:<digest>
POSTGRES_MEM_LIMIT=1g
MINIO_MEM_LIMIT=512m
```

The memory values preserve the current repository baseline; measure actual peaks and headroom during UAT before changing them. `check-app-env.sh` must reject a port mismatch if legacy `BACKEND_PORT`/`FRONTEND_PORT` values remain in the service env files.

### 24.2 Target application-only Compose

This is the intended shape for UAT/Production after removing local PostgreSQL/MinIO. Preserve environment-specific ports and final image names from reviewed files.

```yaml
# TEMPLATE — infra/docker/<uat|production>/docker-compose.yml
name: ptsc-${PTSC_ENV}

services:
  backend:
    image: ${BACKEND_IMAGE:?Set immutable backend image}
    container_name: ptsc_${PTSC_ENV}_backend
    env_file:
      - ${SERVER_ROOT}/infra/environments/${PTSC_ENV}/backend.env
    ports:
      - "${APP_BIND_ADDRESS:?Set private VM IP}:${BACKEND_PORT:?Set port}:8000"
    healthcheck:
      test: ["CMD", "python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=5).read()"]
      interval: 10s
      timeout: 5s
      retries: 5
    restart: unless-stopped
    mem_limit: ${BACKEND_MEM_LIMIT:-512m}
    networks: [ptsc_app]
    logging:
      options: {max-size: '20m', max-file: '5'}

  frontend:
    image: ${FRONTEND_IMAGE:?Set immutable frontend image}
    container_name: ptsc_${PTSC_ENV}_frontend
    # Vite values are baked into this image. Do not add frontend.env here:
    # editing a host file cannot alter API, SSE, S3, or SSO settings after build.
    ports:
      - "${APP_BIND_ADDRESS:?Set private VM IP}:${FRONTEND_PORT:?Set port}:8080"
    healthcheck:
      test: ["CMD-SHELL", "wget -qO- http://127.0.0.1:8080/health >/dev/null || exit 1"]
      interval: 10s
      timeout: 5s
      retries: 5
    restart: unless-stopped
    mem_limit: ${FRONTEND_MEM_LIMIT:-256m}
    networks: [ptsc_app]
    logging:
      options: {max-size: '20m', max-file: '5'}

  migrate:
    profiles: [migration]
    image: ${BACKEND_IMAGE:?Set immutable backend image}
    container_name: ptsc_${PTSC_ENV}_migrate
    command: ["alembic", "upgrade", "head"]
    env_file:
      - ${SERVER_ROOT}/infra/environments/${PTSC_ENV}/migration.env
    restart: "no"
    mem_limit: ${BACKEND_MEM_LIMIT:-512m}
    networks: [ptsc_app]
    logging:
      options: {max-size: '20m', max-file: '5'}

networks:
  ptsc_app:
    name: ptsc_${PTSC_ENV}_app
```

Validation before installing it:

```bash
# READ-ONLY against a prepared UAT env; Compose may reveal resolved paths—do not paste output publicly
export PTSC_ENV=uat
export SERVER_ROOT=/opt/evolution-ptsc
export BACKEND_IMAGE='example.invalid/ptsc/backend@sha256:0000000000000000000000000000000000000000000000000000000000000000'
export FRONTEND_IMAGE='example.invalid/ptsc/frontend@sha256:0000000000000000000000000000000000000000000000000000000000000000'
docker compose \
  --env-file "$SERVER_ROOT/infra/environments/uat/compose.env" \
  -f "$SERVER_ROOT/docker/uat/docker-compose.yml" config --quiet
docker compose \
  --env-file "$SERVER_ROOT/infra/environments/uat/compose.env" \
  -f "$SERVER_ROOT/docker/uat/docker-compose.yml" config --services
# Expected normal services: backend, frontend. `migrate` is profile-gated and
# may run only through the root-owned run-migration.sh wrapper.
```

`migration.env` is root-owned `0600`, contains only the migrator connection details needed for a one-shot job, and is never mounted into the long-running backend. `run-migration.sh` must validate the app-host identity, current release digest, pre-migration backup gate, target environment, and second-person approval before executing `docker compose --profile migration run --rm migrate`. It records the result and makes the deployment fail closed on migration error.

Do not add `deploy.replicas`, `--scale`, or a second backend container; the current runtime is intentionally single-worker. Rebuild the frontend image whenever any `VITE_*` build input changes, and attach the reviewed build manifest to the release record.

### 24.3 Target Data-VM Compose

The Data VM owns one PostgreSQL instance and one STI MinIO instance. Image variables must contain the approved internal Registry path and digest.

```yaml
# TEMPLATE — infra/docker/data/docker-compose.yml
name: ptsc-data

services:
  postgres:
    image: ${POSTGRES_IMAGE:?Use approved tag@sha256 digest}
    container_name: ptsc_postgres
    env_file: [/etc/ptsc-data/postgres/postgres.env]
    command:
      - postgres
      - -c
      - config_file=/etc/postgresql/ptsc/postgresql.conf
      - -c
      - hba_file=/etc/postgresql/ptsc/pg_hba.conf
    ports:
      - '127.0.0.1:5432:5432'
      - '${DATA_BIND_ADDRESS:?Set Data VM private IP}:5432:5432'
    volumes:
      - /srv/ptsc-postgres/data:/var/lib/postgresql/data
      - /etc/ptsc-data/postgres:/etc/postgresql/ptsc:ro
    healthcheck:
      test: ['CMD-SHELL', 'pg_isready -U $${POSTGRES_USER} -d postgres']
      interval: 10s
      timeout: 5s
      retries: 10
    shm_size: 256m
    restart: unless-stopped
    mem_limit: ${POSTGRES_MEM_LIMIT:-1g}
    stop_grace_period: 60s
    networks: [ptsc_data]
    logging:
      options: {max-size: '20m', max-file: '5'}

  minio:
    image: ${MINIO_IMAGE:?Use approved tag@sha256 digest}
    container_name: ptsc_minio
    command: server /data --console-address :9001
    env_file: [/etc/ptsc-data/minio/minio.env]
    ports:
      - '${DATA_BIND_ADDRESS:?Set Data VM private IP}:9000:9000'
      - '127.0.0.1:9001:9001'
    volumes:
      - /srv/ptsc-minio/data:/data
    healthcheck:
      test: ['CMD', 'mc', 'ready', 'local']
      interval: 10s
      timeout: 5s
      retries: 10
    restart: unless-stopped
    mem_limit: ${MINIO_MEM_LIMIT:-512m}
    stop_grace_period: 60s
    networks: [ptsc_data]
    logging:
      options: {max-size: '20m', max-file: '5'}

networks:
  ptsc_data:
    name: ptsc_data
    ipam:
      config:
        - subnet: ${DATA_DOCKER_SUBNET:?Set approved non-overlapping subnet}
          gateway: ${DATA_DOCKER_GATEWAY:?Set approved gateway}
```

Mount and boot guard for the Data VM:

```bash
#!/usr/bin/env bash
# TEMPLATE — /usr/local/sbin/ptsc-verify-data-mounts; root-owned 0750
set -euo pipefail
. /etc/ptsc-data/mounts.env  # root-owned 0640, no credentials

verify_mount() {
  local path="$1" expected_uuid="$2" marker="$3"
  mountpoint -q "$path" || { echo "STOP: $path is not a mountpoint" >&2; exit 1; }
  [[ "$(findmnt -n -o UUID --target "$path")" == "$expected_uuid" ]] || {
    echo "STOP: unexpected mount UUID at $path" >&2; exit 1;
  }
  [[ -f "$path/$marker" ]] || { echo "STOP: sentinel missing at $path" >&2; exit 1; }
}

verify_mount /srv/ptsc-postgres "$POSTGRES_VOLUME_UUID" .ptsc-postgres-volume
verify_mount /srv/ptsc-minio "$MINIO_VOLUME_UUID" .ptsc-minio-volume
verify_mount /srv/ptsc-backup-staging "$BACKUP_STAGING_VOLUME_UUID" .ptsc-backup-staging-volume
```

```dotenv
# TEMPLATE — /etc/ptsc-data/mounts.env; root-owned 0640, no credentials
# For NFS/SAN without a UUID, replace this verifier with an approved source/export
# identity check and record the exact implementation in the site pack.
POSTGRES_VOLUME_UUID=<approved-uuid>
MINIO_VOLUME_UUID=<approved-uuid>
BACKUP_STAGING_VOLUME_UUID=<approved-uuid>
```

```ini
# TEMPLATE — /etc/systemd/system/docker.service.d/20-ptsc-data-mounts.conf
# STI-DATA-01 runs no unrelated Docker workload: blocking docker protects
# PostgreSQL/MinIO restart policies from starting on an empty root directory.
[Unit]
RequiresMountsFor=/srv/ptsc-postgres /srv/ptsc-minio /srv/ptsc-backup-staging
After=local-fs.target

[Service]
ExecStartPre=/usr/local/sbin/ptsc-verify-data-mounts
```

Install the verifier and drop-in before creating the data containers, then run `systemctl daemon-reload` and test `systemctl restart docker` in UAT. Apply the same pattern to the actual GitLab Omnibus unit on `STI-DEVOPS-01` (confirm its unit with `systemctl show -p FragmentPath gitlab-runsvdir.service`) and to backup services with their required mount roots. Keep Docker's restart policy only after this daemon-level guard is verified. The negative reboot test is mandatory: mask/unmount a non-Production test mount, reboot or restart the dependent unit, prove it fails before container/service start, then verify no root-disk data directory was created.

The host binding limits exposure to the Data VM private address. Inside the container, PostgreSQL must listen on its container interfaces so Docker can forward the approved host port. A minimal configuration shape is:

```conf
# TEMPLATE — /etc/ptsc-data/postgres/postgresql.conf
listen_addresses = '*'
port = 5432
password_encryption = 'scram-sha-256'
max_connections = 100
log_connections = on
log_disconnections = on
log_checkpoints = on
log_min_duration_statement = 1000
log_line_prefix = '%m [%p] %q%u@%d '
```

```conf
# TEMPLATE — /etc/ptsc-data/postgres/pg_hba.conf
# Local superuser access requires executing psql as the container postgres OS user.
local   all       postgres                                      peer
local   all       all                                           scram-sha-256

host    ptsc_uat  ptsc_uat_app       192.168.23.222/32          scram-sha-256
host    ptsc_uat  ptsc_uat_migrator  192.168.23.222/32          scram-sha-256
host    ptsc_prod ptsc_prod_app       192.168.23.223/32          scram-sha-256
host    ptsc_prod ptsc_prod_migrator  192.168.23.223/32          scram-sha-256

# Host clients connecting to 127.0.0.1:5432 normally appear at the container as
# the fixed ptsc_data bridge gateway. Resolve this placeholder and prove the
# observed client address before enabling the scheduled jobs.
host    ptsc_uat  ptsc_uat_backup     <approved-data-docker-gateway>/32  scram-sha-256
host    ptsc_prod ptsc_prod_backup    <approved-data-docker-gateway>/32  scram-sha-256
host    all       ptsc_inspection     <approved-data-docker-gateway>/32  scram-sha-256

# Add any other exact backup/monitoring source and role rules above this line.
host    all       all                0.0.0.0/0                   reject
host    all       all                ::/0                        reject
```

This is policy intent, not a complete Production file: first approve a Docker subnet that does not overlap PTSC/VPN/site networks. After starting PostgreSQL in UAT, connect through host loopback with the inspection role and verify `SELECT inet_client_addr();` returns the recorded bridge gateway; if it does not, stop and correct the exact source rule rather than allowing the whole bridge subnet. Add only approved backup/monitoring paths, and use `hostssl` plus verified certificates if database TLS is required. Test positive access, cross-environment denial, wrong-source denial, and IPv6 behavior. A Docker port binding is not a substitute for both host firewall and `pg_hba.conf`.

Before the first start, mount the three `/srv/ptsc-*` roots by their recorded UUID/export identity, create and verify their sentinels, and install the verifier/drop-in. The mount roots may exist only as empty mountpoints on the root filesystem; **do not create their `data` or staging children until the verifier passes.** Then use the following **root-only implementation validation** under the approved infrastructure change. These raw wrapper/Compose calls are not part of the ordinary operator interface:

```bash
# PROD-CHANGE — Data VM; requires approved storage layout/change record
sudo install -d -o root -g ptsc-ops -m 0750 /opt/ptsc-data/compose
sudo install -d -o root -g root -m 0755 /opt/ptsc-data/scripts
sudo install -d -o root -g root -m 0750 \
  /etc/ptsc-data/postgres /etc/ptsc-data/minio
sudo install -d -o root -g ptsc-backup -m 0750 /etc/ptsc-data/backup

# ROOT-ONLY / READ-ONLY — fail closed before creating a child under any mount.
sudo /usr/local/sbin/ptsc-verify-data-mounts

# Only after the mount/sentinel gate passes may these paths be created.
sudo install -d -o root -g root -m 0700 \
  /srv/ptsc-postgres/data /srv/ptsc-minio/data
sudo install -d -o ptsc-backup -g ptsc-backup -m 0700 \
  /srv/ptsc-backup-staging
sudo install -o root -g root -m 0644 /secure-staging/data-docker-compose.yml \
  /opt/ptsc-data/compose/docker-compose.yml
sudo install -o root -g root -m 0644 /secure-staging/data-compose.env \
  /opt/ptsc-data/compose/compose.env

# READ-ONLY — inspect image runtime users before assigning ownership
sudo docker run --rm --entrypoint id "${POSTGRES_IMAGE:?}"
sudo docker run --rm --entrypoint id "${MINIO_IMAGE:?}"
```

Record the numeric UID/GID printed by those exact pinned images. On a **new, confirmed-empty** Data VM, assign only the top-level paths and install configuration with those verified values:

```bash
# TEMPLATE / PROD-CHANGE — replace with numeric values from the two id commands
postgres_uid='<verified-postgres-uid>'
postgres_gid='<verified-postgres-gid>'
minio_uid='<verified-minio-uid>'
minio_gid='<verified-minio-gid>'
for value in "$postgres_uid" "$postgres_gid" "$minio_uid" "$minio_gid"; do
  [[ "$value" =~ ^[0-9]+$ ]] || { echo 'STOP: unresolved/non-numeric UID or GID' >&2; exit 1; }
done

for data_path in /srv/ptsc-postgres/data /srv/ptsc-minio/data; do
  if sudo find "$data_path" -mindepth 1 -maxdepth 1 -print -quit | grep -q .; then
    echo "STOP: $data_path is not empty; use the migration/maintenance procedure" >&2
    exit 1
  fi
done

sudo chown -- "$postgres_uid:$postgres_gid" /srv/ptsc-postgres/data
sudo chmod 0700 /srv/ptsc-postgres/data
sudo chown -- "$minio_uid:$minio_gid" /srv/ptsc-minio/data
sudo chmod 0700 /srv/ptsc-minio/data

# Compose runs as root and reads env files; containers receive values but do not
# need permission to read the host env files themselves.
sudo install -o root -g root -m 0600 /secure-staging/postgres.env \
  /etc/ptsc-data/postgres/postgres.env
sudo install -o root -g root -m 0600 /secure-staging/minio.env \
  /etc/ptsc-data/minio/minio.env
sudo install -o root -g "$postgres_gid" -m 0640 /secure-staging/postgresql.conf \
  /etc/ptsc-data/postgres/postgresql.conf
sudo install -o root -g "$postgres_gid" -m 0640 /secure-staging/pg_hba.conf \
  /etc/ptsc-data/postgres/pg_hba.conf
sudo chown root:"$postgres_gid" /etc/ptsc-data/postgres
sudo chmod 0750 /etc/ptsc-data/postgres

# READ-ONLY ownership proof; compare every value to the signed site record
sudo stat -c '%u %g %a %n' \
  /srv/ptsc-postgres/data /srv/ptsc-minio/data \
  /etc/ptsc-data/postgres /etc/ptsc-data/postgres/postgresql.conf \
  /etc/ptsc-data/postgres/pg_hba.conf \
  /etc/ptsc-data/postgres/postgres.env /etc/ptsc-data/minio/minio.env
```

Do not run a recursive `chown` on an existing populated data path until the resolved absolute path, required UID/GID, backup, migration state, and maintenance window are verified. A wrong ownership command can make both services unavailable or silently give one container access to the other service's data.

```bash
# ROOT-ONLY / READ-ONLY — after compose.env and the reviewed wrapper are installed
sudo /opt/ptsc-data/scripts/compose-data.sh config --quiet
sudo /opt/ptsc-data/scripts/compose-data.sh config --services
# Expected services: postgres, minio, and only the explicitly approved provisioning jobs
```

On the first UAT start, verify container access before accepting the service:

```bash
# ROOT-ONLY / PROD-CHANGE — shared Data VM; approved first-start window
sudo /opt/ptsc-data/scripts/compose-data.sh up -d postgres minio

# ROOT-ONLY / READ-ONLY — prove effective runtime identity and required read/write access
sudo /opt/ptsc-data/scripts/compose-data.sh exec -T postgres id
sudo /opt/ptsc-data/scripts/compose-data.sh exec -T postgres \
  sh -c 'test -r /etc/postgresql/ptsc/postgresql.conf && test -w /var/lib/postgresql/data'
sudo /opt/ptsc-data/scripts/compose-data.sh exec -T minio id
sudo /opt/ptsc-data/scripts/compose-data.sh exec -T minio \
  sh -c 'test -w /data'
```

If the frozen image does not contain `sh`, use a reviewed image-native test that proves the same access; do not add a shell or weaken permissions in the Production image merely to run this check.

### 24.4 Central Nginx proxy templates

Put shared proxy headers in one reviewed snippet:

```nginx
# TEMPLATE — /etc/nginx/snippets/sti-proxy-headers.conf
proxy_http_version 1.1;
proxy_set_header Host $host;
proxy_set_header X-Real-IP $remote_addr;
proxy_set_header X-Forwarded-For $remote_addr;
proxy_set_header X-Forwarded-Proto https;
proxy_set_header X-Request-Id $request_id;
proxy_set_header Upgrade $http_upgrade;
proxy_set_header Connection $connection_upgrade;
```

The `map` used by that snippet belongs in Nginx's `http` context:

```nginx
# TEMPLATE — loaded once inside http {}
map $http_upgrade $connection_upgrade {
    default upgrade;
    ''      close;
}
```

On a clean Proxy, do **not** install or enable any of the following `listen 443 ssl` files yet: their certificate paths do not exist until initial issuance. Install the root-owned locked helpers, use the temporary port-80-only bootstrap configuration, issue and verify the six initial lineages, and only then install the complete final candidate. Section 24.8 gives the exact order. `certbot renew` renews an existing lineage; it does not create this initial state.

Reject unknown hostnames instead of routing them to whichever virtual host loads first:

```nginx
# TEMPLATE — default catch-all; use the approved shared certificate paths
server {
    listen 80 default_server;
    server_name _;
    return 444;
}

server {
    listen 443 ssl default_server;
    server_name _;
    ssl_certificate     /etc/letsencrypt/live/sti-proxy-default/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/sti-proxy-default/privkey.pem;
    return 444;
}
```

UAT application virtual host:

```nginx
# TEMPLATE — /etc/nginx/conf.d/sti-stage.conf
server {
    # http2: every tab holds one SSE stream (two on the Discussion tab); HTTP/1.1 allows ~6
    # connections per host, so a few open tabs make every API call queue.
    listen 443 ssl http2;
    server_name sti-stage.ptsc.com.vn;

    ssl_certificate     /etc/letsencrypt/live/sti-stage/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/sti-stage/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    client_max_body_size 25m;

    # API JSON only (frontend assets arrive pre-compressed). Never text/event-stream: gzip
    # buffers SSE events.
    gzip on;
    gzip_vary on;
    gzip_min_length 1024;
    gzip_types application/json;

    # Backend root health is intentionally exposed at one exact proxy path.
    location = /health {
        proxy_pass http://sti-stage.infra.sti.ptsc.com.vn:18002/health;
        include /etc/nginx/snippets/sti-proxy-headers.conf;
        proxy_read_timeout 10s;
    }

    location /api/ {
        proxy_pass http://sti-stage.infra.sti.ptsc.com.vn:18002;
        include /etc/nginx/snippets/sti-proxy-headers.conf;
        proxy_buffering off;
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
    }

    location / {
        proxy_pass http://sti-stage.infra.sti.ptsc.com.vn:18012;
        include /etc/nginx/snippets/sti-proxy-headers.conf;
        proxy_read_timeout 60s;
    }
}
```

Production application virtual host:

```nginx
# TEMPLATE — /etc/nginx/conf.d/sti-production.conf
server {
    listen 443 ssl http2;
    server_name sti.ptsc.com.vn;

    ssl_certificate     /etc/letsencrypt/live/sti-production/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/sti-production/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    client_max_body_size 25m;

    gzip on;
    gzip_vary on;
    gzip_min_length 1024;
    gzip_types application/json;

    location = /health {
        proxy_pass http://sti-prod-01.infra.sti.ptsc.com.vn:18003/health;
        include /etc/nginx/snippets/sti-proxy-headers.conf;
        proxy_read_timeout 10s;
    }

    location /api/ {
        proxy_pass http://sti-prod-01.infra.sti.ptsc.com.vn:18003;
        include /etc/nginx/snippets/sti-proxy-headers.conf;
        proxy_buffering off;
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
    }

    location / {
        proxy_pass http://sti-prod-01.infra.sti.ptsc.com.vn:18013;
        include /etc/nginx/snippets/sti-proxy-headers.conf;
        proxy_read_timeout 60s;
    }
}
```

Compare the final UAT/Production diff explicitly; do not copy an UAT certificate path, port, CSP value, or hostname into Production.

MinIO browser and server-side routes:

```nginx
# TEMPLATE — /etc/nginx/conf.d/sti-files.conf
server {
    listen 443 ssl;
    server_name sti-files.ptsc.com.vn;

    ssl_certificate     /etc/letsencrypt/live/sti-files/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/sti-files/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    client_max_body_size 120m;

    location / {
        proxy_pass http://sti-data-01.infra.sti.ptsc.com.vn:9000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;  # required by the S3 signature
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-Proto https;
        proxy_request_buffering off;
        proxy_buffering off;
        proxy_read_timeout 300s;
        proxy_send_timeout 300s;
    }
}

server {
    listen 80;
    server_name s3.uat.svc.sti.ptsc.com.vn;
    allow 192.168.23.222;
    deny all;
    # Must match the approved 100 MB import limit with safe proxy headroom.
    client_max_body_size 120m;

    location / {
        proxy_pass http://sti-data-01.infra.sti.ptsc.com.vn:9000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_request_buffering off;
        proxy_buffering off;
        proxy_read_timeout 300s;
        proxy_send_timeout 300s;
    }
}

server {
    listen 80;
    server_name s3.prod.svc.sti.ptsc.com.vn;
    allow 192.168.23.223;
    deny all;
    # Must match the approved 100 MB import limit with safe proxy headroom.
    client_max_body_size 120m;

    location / {
        proxy_pass http://sti-data-01.infra.sti.ptsc.com.vn:9000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_request_buffering off;
        proxy_buffering off;
        proxy_read_timeout 300s;
        proxy_send_timeout 300s;
    }
}
```

HTTP redirect/ACME example for the user-facing names:

```nginx
# TEMPLATE — adapt challenge root/issuer method
server {
    listen 80;
    server_name sti-stage.ptsc.com.vn
                sti.ptsc.com.vn
                sti-files.ptsc.com.vn
                sti-gitlab.ptsc.com.vn
                sti-registry.ptsc.com.vn;

    location ^~ /.well-known/acme-challenge/ {
        root /var/www/acme;
    }

    location / {
        return 301 https://$host$request_uri;
    }
}

# The default certificate has the Proxy node SAN and needs its own HTTP-01 path.
server {
    listen 80;
    server_name sti-proxy-01.infra.sti.ptsc.com.vn;

    location ^~ /.well-known/acme-challenge/ {
        root /var/www/acme;
    }

    location / {
        return 444;
    }
}
```

Every confirmed legacy HTTPS alias gets a separate redirect-only block. It needs certificate coverage because TLS is negotiated before Nginx can return the redirect. The following is the **final post-issuance** shape; do not install its 443 block until the alias lineage exists and has been verified through the two-candidate sequence in section 24.8:

```nginx
# TEMPLATE — one reviewed block per real alias; never leave placeholders installed
server {
    listen 80;
    server_name <confirmed-legacy-uat-fqdn>;
    location ^~ /.well-known/acme-challenge/ { root /var/www/acme; }
    location / { return 308 https://sti-stage.ptsc.com.vn$request_uri; }
}

server {
    listen 443 ssl;
    server_name <confirmed-legacy-uat-fqdn>;
    ssl_certificate     /etc/letsencrypt/live/sti-legacy-uat-01/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/sti-legacy-uat-01/privkey.pem;
    return 308 https://sti-stage.ptsc.com.vn$request_uri;
}
```

Install, validate, and reload one reviewed candidate while holding the common Proxy lock. The candidate directory is the complete intended set of STI-managed `conf.d` and `snippets` files, not an incremental fragment:

```bash
# PROD-CHANGE — Proxy VM; replace ticket ID with the reviewed candidate path
sudo /usr/local/sbin/install-sti-nginx-candidate-safe \
  /var/lib/sti-nginx/candidates/<ticket-id>

# READ-ONLY — from another internal VM
curl -fsS -o /dev/null -w '%{http_code}\n' https://sti-stage.ptsc.com.vn/
curl -fsS https://sti-stage.ptsc.com.vn/health
openssl s_client -connect sti-stage.ptsc.com.vn:443 -servername sti-stage.ptsc.com.vn </dev/null 2>/dev/null \
  | openssl x509 -noout -subject -issuer -dates
```

The helper in section 24.8 owns backup, `nginx -t`, graceful reload, active-state verification, and automatic restoration of the last configuration if validation or reload fails. Do not use a bare `systemctl reload nginx` or edit a live STI-managed file: that bypasses the common lock and can race certificate renewal.

### 24.5 GitLab and Registry behind the dedicated proxy

The exact Linux-package keys must be verified against the installed GitLab version. This example keeps PTSC client-facing URLs on internal HTTPS while GitLab listens privately over HTTP:

```ruby
# TEMPLATE — selected lines for /etc/gitlab/gitlab.rb
external_url 'https://sti-gitlab.ptsc.com.vn'
nginx['listen_addresses'] = ['192.168.23.221']
nginx['listen_port'] = 8180
nginx['listen_https'] = false

registry_external_url 'https://sti-registry.ptsc.com.vn'
registry_nginx['listen_addresses'] = ['192.168.23.221']
registry_nginx['listen_port'] = 5050
registry_nginx['listen_https'] = false

gitlab_rails['trusted_proxies'] = ['<PROXY_PRIVATE_IP>']
```

Complete GitLab and Registry virtual-host shapes:

```nginx
# TEMPLATE — /etc/nginx/conf.d/sti-gitlab.conf
server {
    listen 443 ssl;
    server_name sti-gitlab.ptsc.com.vn;

    ssl_certificate     /etc/letsencrypt/live/sti-gitlab/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/sti-gitlab/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    client_max_body_size 250m;

    location / {
        proxy_pass http://sti-devops-01.infra.sti.ptsc.com.vn:8180;
        include /etc/nginx/snippets/sti-proxy-headers.conf;
        proxy_set_header X-Forwarded-Ssl on;
        proxy_read_timeout 300s;
    }
}

# TEMPLATE — /etc/nginx/conf.d/sti-registry.conf
server {
    listen 443 ssl;
    server_name sti-registry.ptsc.com.vn;

    ssl_certificate     /etc/letsencrypt/live/sti-registry/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/sti-registry/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    client_max_body_size 0;
    chunked_transfer_encoding on;

    location / {
        proxy_pass http://sti-devops-01.infra.sti.ptsc.com.vn:5050;
        include /etc/nginx/snippets/sti-proxy-headers.conf;
        proxy_request_buffering off;
        proxy_buffering off;
        proxy_read_timeout 900s;
    }
}
```

Safe change sequence:

```bash
# READ-ONLY service inspection — creates one private temporary file
set -euo pipefail
umask 077
gitlab_config_snapshot="$(mktemp /tmp/gitlab-show-config.XXXXXXXX)"
cleanup_gitlab_snapshot() { rm -f -- "$gitlab_config_snapshot"; }
trap cleanup_gitlab_snapshot EXIT

sudo gitlab-ctl status
sudo gitlab-ctl show-config >"$gitlab_config_snapshot"
chmod 0600 "$gitlab_config_snapshot"
# Review locally; never paste/copy the file into a ticket.

# PROD-CHANGE — after GitLab + /etc/gitlab backup and reviewed gitlab.rb diff
sudo gitlab-ctl reconfigure
sudo gitlab-rake gitlab:check SANITIZE=true

# Remove the sensitive snapshot immediately after the comparison.
cleanup_gitlab_snapshot
trap - EXIT
```

Treat the temporary `show-config` output as sensitive. If the session is interrupted, the trap removes it; verify removal before closing the change. Do not attach it to a ticket.

### 24.6 PostgreSQL verification and target provisioning interface

Do not teach novice operators to create Production roles with one-off SQL. Implement `scripts/data/provision-postgres.sh` as the reviewed, idempotent interface with separate `--check` and `--apply` modes.

Target interface:

```bash
# READ-ONLY — once the target script exists
sudo /opt/ptsc-data/scripts/provision-postgres.sh --env uat --check

# PROD-CHANGE — Data VM, reviewed change, backup, explicit environment
sudo /opt/ptsc-data/scripts/provision-postgres.sh --env production --apply
```

Read-only SQL verification can be performed from the Data VM without displaying passwords:

```bash
# READ-ONLY — Data VM; PGPASSFILE points to a root-restricted file
export PGPASSFILE=/etc/ptsc-data/postgres/backup.pgpass
psql -h 127.0.0.1 -U '<approved-inspection-role>' -d postgres -v ON_ERROR_STOP=1 <<'SQL'
SELECT version();
SELECT inet_client_addr() AS observed_docker_gateway;
SELECT datname FROM pg_database WHERE datname IN ('ptsc_uat', 'ptsc_prod') ORDER BY 1;
SELECT rolname, rolcanlogin, rolsuper FROM pg_roles
WHERE rolname LIKE 'ptsc_%' ORDER BY 1;
SQL
```

Within each target database, verify required extensions:

```sql
-- READ-ONLY
SELECT extname, extversion
FROM pg_extension
WHERE extname IN ('pg_trgm', 'unaccent')
ORDER BY extname;
```

Expected result: both extensions exist, runtime roles are not superusers, and UAT/Production roles cannot connect across environments.

### 24.7 MinIO least-privilege policy and provisioner

Use a policy file per environment. Review actions against the frozen MinIO/`mc` version and the real integration test.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["s3:GetBucketLocation", "s3:ListBucket", "s3:ListBucketMultipartUploads"],
      "Resource": ["arn:aws:s3:::ptsc-attachments-uat"]
    },
    {
      "Effect": "Allow",
      "Action": [
        "s3:GetObject", "s3:PutObject", "s3:DeleteObject",
        "s3:AbortMultipartUpload", "s3:ListMultipartUploadParts"
      ],
      "Resource": ["arn:aws:s3:::ptsc-attachments-uat/*"]
    }
  ]
}
```

Target provisioner contract:

```bash
#!/usr/bin/env bash
# TEMPLATE — scripts/data/provision-minio.sh; root-owned launcher only
# Every argument below is a non-secret identifier or a root-owned file path.
set -euo pipefail

exec /usr/local/libexec/ptsc-minio-provisioner \
  --environment uat \
  --endpoint-file /etc/ptsc-data/minio/endpoint \
  --root-credential-file /etc/ptsc-data/minio/provisioner-root.json \
  --service-credential-file /etc/ptsc-data/minio/uat-service-account.json \
  --bucket-file /etc/ptsc-data/minio/uat-bucket \
  --policy-name ptsc-attachments-uat \
  --policy-file /etc/ptsc-data/minio/policies/ptsc-attachments-uat.json
```

`ptsc-minio-provisioner` is a small reviewed, pinned-client or supported Admin-API implementation—not an arbitrary shell wrapper. It reads the `0600`, root-owned credential files itself; accepts **no secret values** in arguments, environment variables, or log output; and performs these idempotent operations: readiness check, bucket creation, policy create/update through an explicit reviewed mode, service-account creation/verification, policy attachment, and application-credential authentication. A credential rotation is a separate explicit mode, never an implicit `user exists` assumption.

Do not use `mc alias set ... <root-password>` or `mc admin user add ... <secret>` in a shell command: command-line arguments are visible to process inspection and can be captured in diagnostics. Before enabling the provisioner, test and retain evidence that `ps`, service logs, audit output, CI logs, and failure paths reveal no credential value. Confirm the exact policy/client behavior with the pinned archived `mc` release or chosen supported Admin API; an existing policy may require an explicit reviewed update path. Root credentials remain only on the Data VM/vault. Run cross-bucket denial and the real storage lifecycle test after provisioning.

### 24.8 Certificate renewal and safe Nginx reload

The certificate mechanism depends on the corporate DNS and certificate decision from section 3. The following example is for Certbot with an internal ACME-compatible issuer. If PTSC supplies certificates through a different client or process, keep the same controls: create each initial lineage explicitly, renew centrally, validate configuration before reload, serialize every configuration/certificate reload, alert before expiry, and test renewal quarterly.

There are two root-owned entry points and one common lock:

- `install-sti-nginx-candidate-safe` installs the complete reviewed STI configuration set, validates it, and gracefully reloads Nginx; and
- `reload-sti-nginx-safe` is the Certbot post-renew hook.

No operator, installer plugin, cron job, or deployment script may call bare `systemctl reload nginx`. The candidate helper manages only files named `sti-*.conf` or `00-sti-*.conf`; it does not replace the distribution's base `nginx.conf` or unrelated corporate configuration.

Locked candidate installer:

```bash
#!/usr/bin/env bash
# TEMPLATE — /usr/local/sbin/install-sti-nginx-candidate-safe
set -Eeuo pipefail
umask 022

die() { echo "STOP: $*" >&2; exit 1; }
[[ $# -eq 1 ]] || die "usage: $0 /var/lib/sti-nginx/candidates/<ticket-id>"

candidate="$(readlink -f -- "$1")"
case "$candidate" in
  /var/lib/sti-nginx/candidates/*) ;;
  *) die "candidate must be below /var/lib/sti-nginx/candidates" ;;
esac
[[ -d "$candidate/conf.d" && -d "$candidate/snippets" ]] || \
  die "candidate requires conf.d/ and snippets/"

bad_owner="$(find "$candidate" ! -user root -print -quit)"
[[ -z "$bad_owner" ]] || die "candidate content is not root-owned: $bad_owner"
bad_mode="$(find "$candidate" -perm /022 -print -quit)"
[[ -z "$bad_mode" ]] || die "candidate content is group/world writable: $bad_mode"
bad_type="$(find "$candidate" -mindepth 1 \( ! -type d -a ! -type f \) -print -quit)"
[[ -z "$bad_type" ]] || die "candidate contains a symlink or unsupported type: $bad_type"

file_count=0
while IFS= read -r -d '' file; do
  relative="${file#"$candidate"/}"
  case "$relative" in
    conf.d/sti-*.conf|conf.d/00-sti-*.conf|snippets/sti-*.conf) ;;
    *) die "unsupported managed filename: $relative" ;;
  esac
  file_count=$((file_count + 1))
done < <(find "$candidate" -type f -print0)
(( file_count > 0 )) || die "candidate contains no managed files"

exec 9>/run/lock/sti-nginx-reload.lock
flock -w 30 9 || die "another Nginx configuration/reload operation is active"

mkdir -p /etc/nginx/conf.d /etc/nginx/snippets
chown root:root /etc/nginx/conf.d /etc/nginx/snippets
chmod 0755 /etc/nginx/conf.d /etc/nginx/snippets
mkdir -p /var/lib/sti-nginx/rollback
rollback_dir="$(mktemp -d "/var/lib/sti-nginx/rollback/$(date -u +%Y%m%dT%H%M%SZ)-XXXXXX")"
mkdir -p "$rollback_dir/conf.d" "$rollback_dir/snippets"
shopt -s nullglob

for live in \
  /etc/nginx/conf.d/sti-*.conf \
  /etc/nginx/conf.d/00-sti-*.conf \
  /etc/nginx/snippets/sti-*.conf; do
  relative="${live#/etc/nginx/}"
  cp -a -- "$live" "$rollback_dir/$relative"
done

restore_previous() {
  local live saved relative
  for live in \
    /etc/nginx/conf.d/sti-*.conf \
    /etc/nginx/conf.d/00-sti-*.conf \
    /etc/nginx/snippets/sti-*.conf; do
    rm -f -- "$live"
  done
  for saved in "$rollback_dir"/conf.d/*.conf "$rollback_dir"/snippets/*.conf; do
    relative="${saved#"$rollback_dir"/}"
    install -o root -g root -m 0644 -- "$saved" "/etc/nginx/$relative"
  done
}

changed=false
on_error() {
  rc=$?
  trap - ERR
  if [[ "$changed" == true ]]; then
    restore_previous
    if /usr/sbin/nginx -t; then
      /bin/systemctl reload nginx || \
        echo "CRITICAL: could not reload the restored configuration" >&2
    else
      echo "CRITICAL: restored configuration also fails validation" >&2
    fi
  fi
  exit "$rc"
}
trap on_error ERR

changed=true
for live in \
  /etc/nginx/conf.d/sti-*.conf \
  /etc/nginx/conf.d/00-sti-*.conf \
  /etc/nginx/snippets/sti-*.conf; do
  rm -f -- "$live"
done
for source in "$candidate"/conf.d/*.conf "$candidate"/snippets/*.conf; do
  relative="${source#"$candidate"/}"
  install -o root -g root -m 0644 -- "$source" "/etc/nginx/$relative"
done

/usr/sbin/nginx -t
/bin/systemctl reload nginx
/bin/systemctl is-active --quiet nginx
changed=false
trap - ERR
/usr/bin/logger -t sti-nginx-change \
  "installed candidate=$candidate rollback=$rollback_dir"
```

The rollback directory is evidence and a short-term recovery copy, not the configuration source of truth. Apply a retention rule after successful backup. The helper deliberately replaces the complete set of STI-managed files: include every active canonical, internal, and legacy-alias vhost in each candidate, or the omitted file will be retired.

Certificate post-renew helper:

```bash
#!/usr/bin/env bash
# TEMPLATE — /usr/local/sbin/reload-sti-nginx-safe
set -euo pipefail

exec 9>/run/lock/sti-nginx-reload.lock
flock -w 30 9 || { echo 'STOP: another Nginx reload is active' >&2; exit 1; }
/usr/sbin/nginx -t
/bin/systemctl reload nginx
/bin/systemctl is-active --quiet nginx
```

#### Clean-Proxy certificate bootstrap

`certbot renew` cannot create the first certificate lineage. A new Proxy also cannot validate or start a TLS vhost that refers to a nonexistent `/etc/letsencrypt/live/...` path. Use this order exactly:

1. confirm the issuer, challenge type, ACME directory URL, account/recovery owner, DNS visibility, CAA policy, and all six exact canonical names;
2. install Nginx and Certbot, disable the distribution's example/default site through a reviewed change, and install both locked helpers;
3. install only the temporary port-80 candidate below and verify the approved issuer can reach its challenge path;
4. explicitly issue each canonical lineage in certificate-only mode;
5. verify every lineage name, SAN, issuer, dates, path, owner, and private-key mode;
6. install the complete final Nginx candidate from section 24.4 through the locked helper;
7. test every HTTPS origin, then run the renewal dry run; and
8. only after the dry run passes, enable exactly one renewal timer.

Temporary candidate file `/var/lib/sti-nginx/candidates/<ticket>-bootstrap/conf.d/00-sti-bootstrap-http.conf`:

```nginx
# TEMPLATE — initial issuance only; no listen 443 and no redirect to HTTPS
server {
    listen 80 default_server;
    server_name sti-proxy-01.infra.sti.ptsc.com.vn
                sti-stage.ptsc.com.vn
                sti.ptsc.com.vn
                sti-files.ptsc.com.vn
                sti-gitlab.ptsc.com.vn
                sti-registry.ptsc.com.vn;

    location ^~ /.well-known/acme-challenge/ {
        root /var/www/acme;
        try_files $uri =404;
    }

    location / {
        return 404;
    }
}
```

Create the empty sibling `snippets/` directory, make the entire candidate tree `root:root` and not group/world writable, then install it:

```bash
# PROD-CHANGE — clean Proxy; reviewed candidate already staged by root
sudo install -d -o root -g root -m 0755 /var/www/acme/.well-known/acme-challenge
sudo install -o root -g root -m 0750 install-sti-nginx-candidate-safe \
  /usr/local/sbin/install-sti-nginx-candidate-safe
sudo install -o root -g root -m 0750 reload-sti-nginx-safe \
  /usr/local/sbin/reload-sti-nginx-safe
sudo systemctl enable --now nginx
sudo /usr/local/sbin/install-sti-nginx-candidate-safe \
  /var/lib/sti-nginx/candidates/<ticket>-bootstrap
```

For the HTTP-01 branch, replace the two placeholders from the signed certificate inventory before running this block. The webroot authenticator obtains certificates but does not rewrite Nginx:

```bash
# PROD-CHANGE — initial issuance; one explicit lineage per canonical origin
set -euo pipefail
acme_server='<approved-corporate-acme-directory-url>'
acme_email='<approved-recovery-email>'

issue_lineage() {
  cert_name="$1"
  fqdn="$2"
  sudo certbot certonly --non-interactive --agree-tos \
    --server "$acme_server" --email "$acme_email" \
    --webroot --webroot-path /var/www/acme \
    --cert-name "$cert_name" -d "$fqdn"
}

issue_lineage sti-proxy-default sti-proxy-01.infra.sti.ptsc.com.vn
issue_lineage sti-stage sti-stage.ptsc.com.vn
issue_lineage sti-production sti.ptsc.com.vn
issue_lineage sti-files sti-files.ptsc.com.vn
issue_lineage sti-gitlab sti-gitlab.ptsc.com.vn
issue_lineage sti-registry sti-registry.ptsc.com.vn
```

The `sti-proxy-default` lineage is for the Proxy node SAN and must use the approved corporate internal issuer. If that issuer cannot validate the `infra` name through HTTP-01, use its approved automated DNS-01 method for that lineage. Do not silently substitute a public certificate, wildcard, or unmanaged self-signed certificate. If the approved issuer requires EAB or different Certbot flags, capture and peer-review the exact command in the certificate inventory first. Never paste DNS API or EAB secrets into this plan or shell history.

If HTTP-01 is unavailable for all names, replace the authenticator arguments with the exact approved DNS-01 plugin/credential-file arguments and rehearse them in UAT. Do not combine a manual DNS challenge with a claim of automatic renewal.

Verification before installing any TLS vhost:

```bash
# READ-ONLY — Proxy VM
sudo certbot certificates
for lineage in \
  sti-proxy-default sti-stage sti-production sti-files sti-gitlab sti-registry; do
  sudo openssl x509 \
    -in "/etc/letsencrypt/live/$lineage/fullchain.pem" \
    -noout -subject -issuer -dates -ext subjectAltName
  sudo namei -l "/etc/letsencrypt/live/$lineage/privkey.pem"
done
```

Compare the output to the signed lineage table; do not approve “six certificates exist” without checking that each SAN and path is exact. Then stage the complete final candidate from section 24.4 and run `install-sti-nginx-candidate-safe`. Issue each confirmed legacy alias later as its own `sti-legacy-<service>-NN` single-SAN lineage through its HTTP redirect/challenge vhost. A legacy issuance or renewal failure must never affect a canonical lineage.

Legacy-alias first issuance uses two complete candidates so Nginx never references a certificate before it exists:

1. copy the currently approved complete STI candidate to a new reviewed `<ticket>-legacy-http` candidate;
2. add only the following HTTP challenge/redirect block—do not add the alias 443 block yet;
3. install that complete candidate through `install-sti-nginx-candidate-safe`;
4. issue and verify the alias's single-SAN lineage;
5. create a second complete `<ticket>-legacy-final` candidate that retains the HTTP block and adds the final 443 redirect block from section 24.4; and
6. install it through the same helper, then test certificate selection and the `308` redirect.

HTTP-only first-issuance block:

```nginx
# TEMPLATE — first candidate only; replace the placeholder before staging
server {
    listen 80;
    server_name <confirmed-legacy-uat-fqdn>;
    location ^~ /.well-known/acme-challenge/ { root /var/www/acme; }
    location / { return 308 https://sti-stage.ptsc.com.vn$request_uri; }
}
```

Install the HTTP-only complete candidate, then issue the lineage after replacing every placeholder:

```bash
# PROD-CHANGE — first install a complete configuration without the alias 443 block
sudo /usr/local/sbin/install-sti-nginx-candidate-safe \
  /var/lib/sti-nginx/candidates/<ticket>-legacy-http

# PROD-CHANGE — one temporary lineage for one confirmed alias
sudo certbot certonly --non-interactive --agree-tos \
  --server '<approved-corporate-acme-directory-url>' \
  --email '<approved-recovery-email>' \
  --webroot --webroot-path /var/www/acme \
  --cert-name sti-legacy-uat-01 -d '<confirmed-legacy-uat-fqdn>'

# READ-ONLY — compare SAN, issuer, dates, and path to the signed inventory
sudo openssl x509 \
  -in /etc/letsencrypt/live/sti-legacy-uat-01/fullchain.pem \
  -noout -subject -issuer -dates -ext subjectAltName

# PROD-CHANGE — second complete candidate now includes HTTP + HTTPS alias blocks
sudo /usr/local/sbin/install-sti-nginx-candidate-safe \
  /var/lib/sti-nginx/candidates/<ticket>-legacy-final

# READ-ONLY — verify SNI selects the alias certificate and response redirects
openssl s_client \
  -connect '<confirmed-legacy-uat-fqdn>:443' \
  -servername '<confirmed-legacy-uat-fqdn>' </dev/null 2>/dev/null \
  | openssl x509 -noout -subject -issuer -dates -ext subjectAltName
curl --fail --silent --show-error --head \
  'https://<confirmed-legacy-uat-fqdn>/'
```

If the alias lineage is pre-issued through approved automated DNS-01, the HTTP-only candidate is unnecessary; verify the lineage first and then install the final complete candidate. Never use manual DNS issuance while claiming the alias is automatically renewable.

When retiring it, lower DNS TTL and wait the previous TTL, prove the observation period has zero legitimate use, remove DNS, retain the redirect/certificate through the final TTL plus rollback window, remove the alias vhost through `install-sti-nginx-candidate-safe`, and only then run `sudo certbot delete --cert-name sti-legacy-uat-01`. Verify `certbot certificates` and run the canonical renewal dry run afterward.

```ini
# TEMPLATE — /etc/systemd/system/sti-cert-renew.service
[Unit]
Description=Renew STI proxy certificates and reload Nginx safely
After=network-online.target
Wants=network-online.target

[Service]
Type=oneshot
ExecStart=/usr/bin/certbot renew --quiet --post-hook /usr/local/sbin/reload-sti-nginx-safe
```

```ini
# TEMPLATE — /etc/systemd/system/sti-cert-renew.timer
[Unit]
Description=Daily STI certificate renewal check

[Timer]
OnCalendar=*-*-* 03:20:00
RandomizedDelaySec=20m
Persistent=true

[Install]
WantedBy=timers.target
```

Renewal activation and validation, after initial issuance and final-vhost installation. The default reviewed implementation is the custom timer below because its safe post-hook is explicit. If the approved distribution package supplies `certbot.timer`, the site may select it only after recording how that package's renewal service invokes the same safe post-hook. In either case, prepare `/secure-staging/certificate-scheduler` with exactly one line: `sti-cert-renew.timer` or `certbot.timer`.

```bash
# PROD-CHANGE — Proxy VM; initial lineages and final vhosts already verified
sudo install -o root -g root -m 0644 sti-cert-renew.service /etc/systemd/system/sti-cert-renew.service
sudo install -o root -g root -m 0644 sti-cert-renew.timer /etc/systemd/system/sti-cert-renew.timer
sudo systemctl daemon-reload

# PROD-CHANGE — shared Proxy/issuer operation; schedule and record the result
sudo certbot renew --dry-run --post-hook /usr/local/sbin/reload-sti-nginx-safe

# Only after the dry run succeeds
sudo systemctl enable --now sti-cert-renew.timer
# If the package timer exists, this custom-timer path requires it to be disabled.
if systemctl cat certbot.timer >/dev/null 2>&1; then
  sudo systemctl disable --now certbot.timer
fi

# Record the one selected scheduler for the fixed status dispatcher. This sample
# activation path selects sti-cert-renew.timer.
sudo install -d -o root -g root -m 0755 /etc/ptsc-proxy
sudo install -o root -g root -m 0644 /secure-staging/certificate-scheduler \
  /etc/ptsc-proxy/certificate-scheduler

# READ-ONLY
systemctl list-timers sti-cert-renew.timer --all
sudo certbot certificates
openssl s_client -connect sti-stage.ptsc.com.vn:443 -servername sti-stage.ptsc.com.vn </dev/null 2>/dev/null \
  | openssl x509 -noout -subject -issuer -dates
```

Use Certbot in certificate-only mode; do not let a plugin rewrite Nginx configuration or independently reload it. Identical Certbot post-hooks are deduplicated across one multi-lineage `renew` invocation, so the safe helper runs at most once after the batch rather than once per certificate. A post-hook can run after a failed renewal attempt; that is safe here because `nginx -t` validates the still-installed files first, but monitoring must still alert on every failed lineage.

Alert at 30, 14, and 7 days before expiry. A timer shown as active is not proof that renewal works; the quarterly dry run, every registered lineage's certificate-date check, reload journal, and HTTPS probes are the required evidence. Enable exactly one renewal scheduler. If the selected Certbot package already enables `certbot.timer`, either configure and document that timer with the same safe post-hook and record `certbot.timer` in `/etc/ptsc-proxy/certificate-scheduler`, or disable it before enabling the custom timer and record `sti-cert-renew.timer`. The certificate register, machine-readable scheduler file, `systemctl` state and Proxy status result must agree. Duplicate schedulers are a failed acceptance test because they create confusing evidence, avoidable issuer traffic, and repeated reloads.

### 24.9 Backup job templates

Backups are successful only after an off-host copy and a restore test. Do not use a Docker-volume `tar` of a running PostgreSQL or MinIO service as the primary backup.

PostgreSQL logical-backup shape:

```bash
#!/usr/bin/env bash
# TEMPLATE — scripts/data/backup-postgres.sh
set -euo pipefail
umask 077

: "${PGHOST:?}"
: "${PGPORT:=5432}"
: "${PGUSER:?}"
: "${PGDATABASE:?}"
: "${PGPASSFILE:?}"
: "${BACKUP_ROOT:?}"
: "${RECOVERY_SET_ID:?}"
: "${CONSISTENCY_CUTOFF_UTC:?}"

export PGHOST PGPORT PGUSER PGDATABASE PGPASSFILE

stamp="$(date -u +%Y%m%dT%H%M%SZ)"
target_dir="${BACKUP_ROOT}/${PGDATABASE}/${stamp}"
dump_file="${target_dir}/${PGDATABASE}.dump"
globals_file="${target_dir}/cluster-globals-no-passwords.sql"

install -d -m 0700 "$target_dir"
pg_dump --format=custom --no-owner --no-acl --file="$dump_file"
pg_dumpall --globals-only --no-role-passwords >"$globals_file"
pg_restore --list "$dump_file" >"${target_dir}/restore-list.txt"
(
  cd "$target_dir"
  sha256sum "$(basename "$dump_file")" "$(basename "$globals_file")" >SHA256SUMS
)
printf '%s\n' \
  "database=${PGDATABASE}" \
  "recovery_set_id=${RECOVERY_SET_ID}" \
  "consistency_cutoff_utc=${CONSISTENCY_CUTOFF_UTC}" \
  "created_utc=${stamp}" \
  "host=${PGHOST}" \
  "format=pg_dump_custom" >"${target_dir}/manifest.txt"

# The site-specific off-host copy command belongs here and must fail the job on error.
# It writes to a different failure domain with versioned/immutable/snapshot-protected
# retention; source backup credentials cannot delete prior recovery points. Set this
# marker only after the remote destination verifies the copied checksum.
test -f "${target_dir}/OFFHOST_COPY_VERIFIED"
```

Use a separate `PGPASSFILE` entry for the least-privileged backup role. `--no-role-passwords` deliberately keeps password hashes out of the globals file; the controlled provisioner/vault must recreate credentials during recovery. Replace the marker check with a real site-specific copy-and-remote-checksum handshake—never satisfy it by manually creating an empty marker. Never put a database password on a command line, in a systemd unit, or in the manifest. If PITR is approved, monitor WAL archive age separately; a successful nightly `pg_dump` does not prove WAL archiving works.

Run PostgreSQL and MinIO copies through one reviewed `backup-recovery-set` controller (or equivalent scheduler) that creates the shared `RECOVERY_SET_ID` and `CONSISTENCY_CUTOFF_UTC`, records the approved quiesced checkpoint or tested online-consistency method, launches both component jobs, and marks the set complete only after both remote checksums and manifests pass. Separate timers that happen to run near each other do not prove a combined recovery point.

MinIO object-backup shape:

```bash
#!/usr/bin/env bash
# TEMPLATE — scripts/data/backup-minio.sh; validate flags with the pinned mc release
set -euo pipefail
umask 077

: "${SOURCE_ALIAS:?}"
: "${SOURCE_BUCKET:?}"
: "${BACKUP_ALIAS:?}"
: "${BACKUP_PREFIX:?}"
: "${MANIFEST_ROOT:?}"
: "${RECOVERY_SET_ID:?}"
: "${CONSISTENCY_CUTOFF_UTC:?}"

stamp="$(date -u +%Y%m%dT%H%M%SZ)"
manifest_dir="${MANIFEST_ROOT}/${SOURCE_BUCKET}/${stamp}"
install -d -m 0700 "$manifest_dir"
printf '%s\n' "recovery_set_id=${RECOVERY_SET_ID}" >"${manifest_dir}/recovery-set.txt"
printf '%s\n' "consistency_cutoff_utc=${CONSISTENCY_CUTOFF_UTC}" >>"${manifest_dir}/recovery-set.txt"
printf '%s\n' "started_utc=${stamp}" >>"${manifest_dir}/recovery-set.txt"

# The destination must be off-host, in a different failure domain, and versioned,
# immutable, or snapshot-protected. SOURCE_ALIAS credentials cannot delete old sets
# or shorten retention. Deliberately omit --remove: source deletion must not erase
# the recovery copy.
mc mirror --overwrite --retry \
  "${SOURCE_ALIAS}/${SOURCE_BUCKET}" \
  "${BACKUP_ALIAS}/${BACKUP_PREFIX}/${SOURCE_BUCKET}/current"

mc ls --recursive --json "${SOURCE_ALIAS}/${SOURCE_BUCKET}" >"${manifest_dir}/source-objects.jsonl"
mc ls --recursive --json "${BACKUP_ALIAS}/${BACKUP_PREFIX}/${SOURCE_BUCKET}/current" \
  >"${manifest_dir}/backup-objects.jsonl"
(
  cd "$manifest_dir"
  printf 'completed_utc=%s\n' "$(date -u +%Y%m%dT%H%M%SZ)" >>recovery-set.txt
  sha256sum source-objects.jsonl backup-objects.jsonl recovery-set.txt >SHA256SUMS
)
```

The implementation must also export or document bucket configuration, lifecycle/CORS rules, policies, and service-account recreation. Test recovery into a new bucket; listing matching object counts alone is not sufficient—download and checksum a sample including a large multipart object and a Vietnamese filename.

A mutable `current` prefix is not a recovery point by itself: the site must use one reviewed mechanism (immutable timestamped sets, destination object-version/snapshot references recorded in the manifest, or a storage snapshot) that selects the exact recovery set and consistency cutoff. The restore exercise uses that selected mechanism, not merely the newest object listing.

Recommended systemd shape for both jobs:

```ini
# TEMPLATE — example only; create one service/timer per backup type
[Service]
Type=oneshot
User=ptsc-backup
Group=ptsc-backup
UMask=0077
EnvironmentFile=/etc/ptsc-data/backup/backup.env
ExecStart=/opt/ptsc-data/scripts/backup-postgres.sh
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ReadWritePaths=/srv/ptsc-backup-staging
```

Test hardening options on UAT before Production. `ProtectSystem=strict` and `ReadWritePaths` must reflect the final mounted paths or the job will fail safely.

### 24.10 GitLab CI migration starter

This is a **pipeline skeleton, not parity-complete CI**. It shows the intended control flow. Production must remain on the existing GitHub workflow until every check in section 8.6 has a verified GitLab equivalent and two successful UAT releases have used GitLab-built images.

```yaml
# TEMPLATE — .gitlab-ci.yml starter, incomplete by design
stages: [validate, integration, build, deploy]

workflow:
  rules:
    - if: '$CI_PIPELINE_SOURCE == "merge_request_event"'
    - if: '$CI_COMMIT_BRANCH =~ /^(develop|uat|master)$/'
    - if: '$CI_PIPELINE_SOURCE == "schedule"'
    - if: '$CI_PIPELINE_SOURCE == "web"'
    - when: never

default:
  interruptible: true

backend-quality:
  stage: validate
  tags: [ptsc-ci]
  image: python:3.13-slim
  script:
    - echo "Replace with the exact Ruff, Pyright, migration and pytest commands from .github/workflows/ci.yml"
    - exit 1

frontend-quality:
  stage: validate
  tags: [ptsc-ci]
  image: node:24-bookworm-slim
  script:
    - corepack enable
    - corepack prepare pnpm@11 --activate
    - pnpm install --frozen-lockfile
    - pnpm --filter frontend lint
    - pnpm --filter frontend typecheck
    - pnpm --filter frontend build
    - pnpm --filter frontend test:coverage
    - pnpm audit --audit-level high

build-backend:
  stage: build
  tags: [ptsc-deploy]
  image:
    name: moby/buildkit:rootless
    entrypoint: [""]
  variables:
    BUILDKITD_FLAGS: --oci-worker-no-process-sandbox
  script:
    - echo "Add reviewed Registry authentication and buildctl command before enabling this job"
    - exit 1

deploy-uat:
  stage: deploy
  tags: [ptsc-deploy]
  resource_group: uat
  environment: { name: uat }
  rules:
    - if: '$CI_COMMIT_BRANCH == "uat"'
  script:
    - echo "Blocked until target deploy scripts pass the section 11 refactor"
    - exit 1

deploy-production:
  stage: deploy
  tags: [ptsc-deploy]
  resource_group: production
  environment: { name: production }
  interruptible: false
  when: manual
  allow_failure: false
  rules:
    - if: '$CI_COMMIT_BRANCH == "master"'
  script:
    - echo "Blocked until parity, UAT evidence, backup, and approval gates are complete"
    - exit 1
```

The deliberate `exit 1` lines make accidental activation fail closed. Replace them one job at a time. Preserve Ruff, formatting, Pyright, migration round-trip and drift checks, backend/frontend coverage thresholds, dependency audits, Gitleaks, generated API freshness, E2E tests, performance tests, and restore drills. Use GitLab service aliases such as `postgres:5432` and `minio:9000`; never give the Runner privileged mode or mount `/var/run/docker.sock`.

Before deleting the skeleton failures, the reviewed pipeline must contain explicit backend integration, frontend E2E, `build-backend`, and `build-frontend` jobs—not only quality checks and one backend build. Its MinIO helper must preserve the current test contract: start `minio server /data` with the pinned image, wait with a bounded readiness loop and useful failure diagnostics, create the test bucket idempotently, and configure the exact temporary CORS origin needed by browser E2E. A service alias alone does none of the latter three operations. Attach its test result to GitLab-parity evidence before Production.

Use `$CI_COMMIT_SHA` image tags for traceability, resolve and record the resulting Registry digests, and pass digest references to deployment. Store SSH host keys verified out of band in a protected file variable; do not run `ssh-keyscan` inside the deployment job. Application runtime secrets stay on the target servers, while a project deploy token limited to `read_registry` is used for persistent image pulls.

### 24.11 Filesystem ownership and secret-file template

Create directories explicitly; do not fix permission problems with recursive `chmod 777` or an unreviewed recursive `chown`.

First inspect whether the approved service identities already exist. An unexpected match is a stop condition; compare UID/GID, shell, home, and current group membership before reusing it.

```bash
# READ-ONLY
getent group ptsc-ops ptsc-runtime ptsc-ci-deploy ptsc-backup docker
getent passwd ptsc-backup ptsc-ci-deploy
```

On a new host where the names are confirmed unused, a reviewed bootstrap may create them as follows. Named human operators remain individual accounts; do not create a shared human login called `ptsc-ops`.

```bash
# TEMPLATE / PROD-CHANGE — execute only through the reviewed host bootstrap
sudo groupadd --system ptsc-ops
sudo groupadd --system ptsc-runtime
sudo groupadd --system ptsc-ci-deploy
sudo groupadd --system ptsc-backup
sudo useradd --system --no-create-home --home-dir /nonexistent \
  --shell /usr/sbin/nologin --gid ptsc-backup ptsc-backup
sudo useradd --system --create-home --home-dir /var/lib/ptsc-ci-deploy \
  --shell /bin/bash --gid ptsc-ci-deploy ptsc-ci-deploy
sudo passwd --lock ptsc-ci-deploy

# READ-ONLY verification
getent group ptsc-ops ptsc-runtime ptsc-ci-deploy ptsc-backup docker
getent passwd ptsc-backup ptsc-ci-deploy
sudo -u ptsc-backup test ! -w /etc
sudo -u ptsc-ci-deploy test ! -w /etc
if id -nG ptsc-ci-deploy | grep -Eq '(^| )(docker|ptsc-runtime)( |$)'; then
  echo 'STOP: deploy account has forbidden broad group access' >&2
  exit 1
fi
```

If any creation command says the identity already exists, stop and inspect it; do not append a random numeric suffix. Create `ptsc-ci-deploy` only on Stage and Production. It is a non-human SSH service identity with no password, no interactive command channel, no Docker/runtime group, and no general sudo. A root-owned forced-command dispatcher is its only interface. Do not reuse the account or either environment's key on the Proxy, Data, DevOps, or other application host.

```bash
# TEMPLATE — app host; adapt one environment from the approved site inventory
set -euo pipefail
umask 077
assigned_env='<uat-or-production>'
case "$assigned_env" in uat|production) ;; *) echo 'STOP: resolve assigned_env' >&2; exit 1 ;; esac

sudo install -d -o root -g root -m 0755 \
  /opt/evolution-ptsc \
  /opt/evolution-ptsc/docker \
  /opt/evolution-ptsc/scripts \
  /opt/evolution-ptsc/releases
sudo install -d -o root -g root -m 0755 \
  "/opt/evolution-ptsc/docker/$assigned_env" \
  "/opt/evolution-ptsc/releases/$assigned_env"
sudo install -d -o root -g ptsc-runtime -m 0750 \
  /opt/evolution-ptsc/infra \
  /opt/evolution-ptsc/infra/environments \
  "/opt/evolution-ptsc/infra/environments/$assigned_env"
sudo install -o root -g root -m 0644 /secure-staging/app-docker-compose.yml \
  "/opt/evolution-ptsc/docker/$assigned_env/docker-compose.yml"
sudo install -o root -g root -m 0644 /secure-staging/app-compose.env \
  "/opt/evolution-ptsc/infra/environments/$assigned_env/compose.env"

# Root-owned marker contains exactly: <uat-or-production>|<short-os-hostname>|<private-ip>
sudo install -d -o root -g root -m 0755 /etc/ptsc-app
sudo install -o root -g root -m 0644 /secure-staging/ptsc-app.identity \
  /etc/ptsc-app/identity
sudo install -o root -g root -m 0644 /secure-staging/ptsc-registry-prefix \
  /etc/ptsc-app/registry-prefix
# One absolute, root-owned path to the read-only approved site-pack checkout.
# It is non-secret and is consumed only by validating root-owned controllers.
sudo install -o root -g root -m 0644 /secure-staging/site-pack-root \
  /etc/ptsc-app/site-pack-root

# Deployment/configuration programs are installed only through a reviewed
# infrastructure change; the CI deploy identity cannot replace them.
sudo install -o root -g root -m 0750 compose-app.sh \
  /opt/evolution-ptsc/scripts/compose-app.sh
sudo install -o root -g root -m 0755 run-migration.sh \
  /opt/evolution-ptsc/scripts/run-migration.sh
sudo install -o root -g root -m 0755 deploy-release.sh \
  /opt/evolution-ptsc/scripts/deploy-release.sh
sudo install -o root -g root -m 0755 rollback-release.sh \
  /opt/evolution-ptsc/scripts/rollback-release.sh
sudo install -o root -g root -m 0755 ptsc-deploy-dispatch \
  /usr/local/sbin/ptsc-deploy-dispatch
sudo install -o root -g root -m 0755 ptsc-deploy-control \
  /usr/local/sbin/ptsc-deploy-control
sudo install -o root -g root -m 0750 ptsc-app-status \
  /usr/local/sbin/ptsc-app-status
sudo install -o root -g root -m 0750 validate-site-pack.sh \
  /usr/local/sbin/ptsc-validate-site-pack
sudo install -d -o root -g root -m 0755 /usr/local/libexec
sudo install -o root -g root -m 0600 ptsc-control-validation.sh \
  /usr/local/libexec/ptsc-control-validation.sh
sudo install -o root -g root -m 0750 ptsc-ops-change-control \
  /usr/local/sbin/ptsc-ops-change-control
sudo install -d -o root -g root -m 0700 /var/lib/ptsc-ops/approved

# PROD-CHANGE — install a separate environment-specific key. Each prepared line
# must begin exactly with the source restriction and forced command below:
# from="192.168.23.221",restrict,command="/usr/local/sbin/ptsc-deploy-dispatch"
sudo chown root:root /var/lib/ptsc-ci-deploy
sudo chmod 0755 /var/lib/ptsc-ci-deploy
sudo install -d -o root -g ptsc-ci-deploy -m 0750 \
  /var/lib/ptsc-ci-deploy/.ssh
sudo install -o root -g ptsc-ci-deploy -m 0640 \
  /secure-staging/ptsc-ci-deploy.authorized_keys \
  /var/lib/ptsc-ci-deploy/.ssh/authorized_keys

# Exact sudo command only; ptsc-deploy-control validates host marker, request,
# Registry prefix, digests, lock, backup gate, health, and Proxy smoke.
sudo install -o root -g root -m 0440 /secure-staging/ptsc-ci-deploy.sudoers \
  /etc/sudoers.d/ptsc-ci-deploy
sudo visudo -cf /etc/sudoers.d/ptsc-ci-deploy
sudo install -o root -g root -m 0440 /secure-staging/ptsc-operator-readonly.sudoers \
  /etc/sudoers.d/ptsc-operator-readonly
sudo visudo -cf /etc/sudoers.d/ptsc-operator-readonly

# PROD-CHANGE — install a prepared secret file without printing it
sudo install -o root -g ptsc-runtime -m 0640 /secure-staging/backend.env \
  "/opt/evolution-ptsc/infra/environments/$assigned_env/backend.env"
# migration.env is deliberately not readable by the runtime service account.
sudo install -o root -g root -m 0600 /secure-staging/migration.env \
  "/opt/evolution-ptsc/infra/environments/$assigned_env/migration.env"

# READ-ONLY
sudo stat -c '%U %G %a %n' \
  "/opt/evolution-ptsc/infra/environments/$assigned_env/backend.env" \
  "/opt/evolution-ptsc/infra/environments/$assigned_env/migration.env"
sudo find /opt/evolution-ptsc/infra/environments -xdev -type f \
  -printf '%u %g %m %p\n'
sudo find /opt/evolution-ptsc/scripts /opt/evolution-ptsc/docker -xdev \
  ! -user root -print
```

The installed sudoers file contains one command and no wildcarded shell/script path:

```sudoers
# TEMPLATE — /etc/sudoers.d/ptsc-ci-deploy
ptsc-ci-deploy ALL=(root) NOPASSWD: /usr/local/sbin/ptsc-deploy-control
```

The UAT and Production private keys must be different. Store each only in its matching protected GitLab file variable, verify each target host key independently, and test that an interactive command such as `ssh <target> id` is rejected rather than executed. Infrastructure script/config updates use a separate reviewed named-operator change; CI sends only a full commit SHA and immutable image digest references—no `scp`, SFTP, arbitrary script, or shell fragment.

On the Data VM, install executable files so the scheduled backup identity can actually use them without Docker-group or arbitrary sudo access:

```bash
# TEMPLATE / PROD-CHANGE — source files have already passed review
sudo install -d -o root -g root -m 0755 /opt/ptsc-data/scripts
sudo install -d -o root -g root -m 0755 /etc/ptsc-data
# Prepared marker contains exactly: data|sti-data-01|192.168.23.224
sudo install -o root -g root -m 0644 /secure-staging/ptsc-data.identity \
  /etc/ptsc-data/identity
sudo install -o root -g root -m 0750 compose-data.sh \
  /opt/ptsc-data/scripts/compose-data.sh
sudo install -o root -g root -m 0750 ptsc-data-status \
  /usr/local/sbin/ptsc-data-status
sudo install -o root -g ptsc-backup -m 0750 backup-postgres.sh \
  /opt/ptsc-data/scripts/backup-postgres.sh
sudo install -o root -g ptsc-backup -m 0750 backup-minio.sh \
  /opt/ptsc-data/scripts/backup-minio.sh
sudo install -d -o root -g ptsc-backup -m 0750 /etc/ptsc-data/backup
sudo install -o root -g ptsc-backup -m 0640 /secure-staging/backup.env \
  /etc/ptsc-data/backup/backup.env

# READ-ONLY — prove the timer user can traverse/read/execute only what it needs
sudo -u ptsc-backup test -x /opt/ptsc-data/scripts/backup-postgres.sh
sudo -u ptsc-backup test -r /etc/ptsc-data/backup/backup.env
sudo -u ptsc-backup test ! -w /opt/ptsc-data/scripts/backup-postgres.sh
```

The backup scripts use native `pg_dump`/`mc` network clients and must not require Docker-group membership. `/secure-staging` above is a placeholder for the approved secret-delivery mechanism, not a shared filesystem location to create. After installation, remove the source copy through that mechanism’s audited process. Never paste `docker compose config` output into tickets because resolved environment values can include secrets.

### 24.12 Safe Compose operator wrappers

Raw Compose commands are unreliable here because the files require interpolation values that service `env_file` entries do not supply. Install root-owned wrappers and use them in runbooks. Each wrapper verifies a root-owned host-role marker before touching Docker. The routine app wrapper reads digest-pinned image references from the verified release selected by `current`; candidate deploy/rollback uses the separate locked interface below and changes that pointer only after a successful health decision.

```bash
#!/usr/bin/env bash
# TEMPLATE — scripts/deploy/compose-app.sh
set -euo pipefail

# Root-only internal primitive. It intentionally passes approved Compose arguments
# for deploy/recovery helpers; never grant an operator sudo access to this path.
[[ "$(id -u)" -eq 0 ]] || { echo 'STOP: root-owned internal helper only' >&2; exit 1; }

if [ "$#" -lt 2 ]; then
  echo "Usage: $0 <uat|production> <docker-compose-arguments...>" >&2
  exit 2
fi

ptsc_env="$1"
shift
case "$ptsc_env" in
  uat|production) ;;
  *) echo "STOP: unsupported app environment: $ptsc_env" >&2; exit 2 ;;
esac

server_root=/opt/evolution-ptsc
identity_file=/etc/ptsc-app/identity
registry_file=/etc/ptsc-app/registry-prefix
compose_file="$server_root/docker/$ptsc_env/docker-compose.yml"
compose_env="$server_root/infra/environments/$ptsc_env/compose.env"
current_link="$server_root/releases/$ptsc_env/current"

test -r "$identity_file" || { echo "STOP: missing $identity_file" >&2; exit 1; }
IFS='|' read -r assigned_env expected_host expected_ip unexpected <"$identity_file"
test -z "${unexpected:-}" || { echo 'STOP: malformed app identity marker' >&2; exit 1; }
test "$ptsc_env" = "$assigned_env" || {
  echo "STOP: $ptsc_env is not assigned to this host" >&2; exit 1;
}
actual_host="$(hostname -s | tr '[:upper:]' '[:lower:]')"
expected_host="$(printf '%s' "$expected_host" | tr '[:upper:]' '[:lower:]')"
test "$actual_host" = "$expected_host" || {
  echo "STOP: hostname $actual_host does not match $expected_host" >&2; exit 1;
}
ip -o -4 addr show scope global | awk '{split($4,a,"/"); print a[1]}' \
  | grep -Fxq "$expected_ip" || {
    echo "STOP: assigned IP $expected_ip is absent" >&2; exit 1;
  }
exec 9>"/run/lock/ptsc-${assigned_env}-deploy.lock"
flock -n 9 || { echo 'STOP: deployment/rollback is active' >&2; exit 1; }

test -r "$compose_file" || { echo "STOP: missing $compose_file" >&2; exit 1; }
test -r "$compose_env" || { echo "STOP: missing $compose_env" >&2; exit 1; }
test -L "$current_link" || { echo "STOP: missing current release link" >&2; exit 1; }
test -r "$registry_file" || { echo "STOP: missing Registry prefix" >&2; exit 1; }

release_dir="$(readlink -f "$current_link")"
case "$release_dir" in
  "$server_root/releases/$ptsc_env/"*) ;;
  *) echo "STOP: current release resolves outside expected directory" >&2; exit 1 ;;
esac

(
  cd "$release_dir"
  sha256sum --check --status SHA256SUMS
) || { echo 'STOP: release metadata checksum failed' >&2; exit 1; }
for metadata_file in backend-image frontend-image release-manifest SHA256SUMS; do
  test "$(stat -c %U "$release_dir/$metadata_file")" = root || {
    echo "STOP: $metadata_file is not finalized as root-owned" >&2; exit 1;
  }
done

IFS= read -r backend_image <"$release_dir/backend-image"
IFS= read -r frontend_image <"$release_dir/frontend-image"
IFS= read -r registry_prefix <"$registry_file"
test -n "$registry_prefix" && [[ ! "$registry_prefix" =~ [[:space:]] ]] || {
  echo 'STOP: invalid Registry prefix file' >&2; exit 1;
}
for image_ref in "$backend_image" "$frontend_image"; do
  case "$image_ref" in
    "$registry_prefix"/*) ;;
    *) echo 'STOP: release image is outside approved Registry prefix' >&2; exit 1 ;;
  esac
  [[ "$image_ref" =~ @sha256:[0-9a-f]{64}$ ]] || {
    echo "STOP: release image is not pinned by digest" >&2
    exit 1
  }
done

export PTSC_ENV="$ptsc_env"
export SERVER_ROOT="$server_root"
export BACKEND_IMAGE="$backend_image"
export FRONTEND_IMAGE="$frontend_image"

exec docker compose --env-file "$compose_env" -f "$compose_file" "$@"
```

The SSH account never receives a shell. Its root-owned forced command passes one line to one exact sudo command:

```bash
#!/usr/bin/env bash
# TEMPLATE — /usr/local/sbin/ptsc-deploy-dispatch (runs as ptsc-ci-deploy)
set -euo pipefail
test "$#" -eq 0 || { echo 'STOP: dispatcher takes no arguments' >&2; exit 2; }
request="${SSH_ORIGINAL_COMMAND:-}"
test -n "$request" || { echo 'STOP: interactive SSH is disabled' >&2; exit 2; }
test "${#request}" -le 2048 || { echo 'STOP: request is too long' >&2; exit 2; }
logger -t ptsc-deploy-dispatch -- 'deployment request received'
printf '%s\n' "$request" | sudo -n /usr/local/sbin/ptsc-deploy-control
```

```bash
#!/usr/bin/env bash
# TEMPLATE — /usr/local/sbin/ptsc-deploy-control (runs as root via exact sudoers entry)
set -euo pipefail
test "$#" -eq 0 || { echo 'STOP: control takes input only on stdin' >&2; exit 2; }

IFS= read -r request || { echo 'STOP: empty deployment request' >&2; exit 2; }
if IFS= read -r _extra; then
  echo 'STOP: multiline deployment request rejected' >&2
  exit 2
fi
read -r -a fields <<<"$request"

identity_file=/etc/ptsc-app/identity
registry_file=/etc/ptsc-app/registry-prefix
IFS='|' read -r assigned_env expected_host expected_ip unexpected <"$identity_file"
test -z "${unexpected:-}" || { echo 'STOP: malformed app identity marker' >&2; exit 1; }
case "$assigned_env" in uat|production) ;; *) echo 'STOP: invalid assigned environment' >&2; exit 1 ;; esac
actual_host="$(hostname -s | tr '[:upper:]' '[:lower:]')"
expected_host="$(printf '%s' "$expected_host" | tr '[:upper:]' '[:lower:]')"
test "$actual_host" = "$expected_host" || { echo 'STOP: wrong host' >&2; exit 1; }
ip -o -4 addr show scope global | awk '{split($4,a,"/"); print a[1]}' \
  | grep -Fxq "$expected_ip" || { echo 'STOP: assigned IP is absent' >&2; exit 1; }
IFS= read -r registry_prefix <"$registry_file"
test -n "$registry_prefix" && [[ ! "$registry_prefix" =~ [[:space:]] ]] \
  || { echo 'STOP: invalid Registry prefix file' >&2; exit 1; }

site_pack_root_file=/etc/ptsc-app/site-pack-root
test -r "$site_pack_root_file" || { echo 'STOP: missing site-pack path record' >&2; exit 1; }
IFS= read -r site_pack_root <"$site_pack_root_file"
[[ "$site_pack_root" == /* && -n "$site_pack_root" ]] || {
  echo 'STOP: invalid site-pack path record' >&2; exit 1;
}
/usr/local/sbin/ptsc-validate-site-pack "$site_pack_root"

valid_sha() { [[ "$1" =~ ^([0-9a-f]{40}|[0-9a-f]{64})$ ]]; }
valid_image() {
  local image_ref="$1"
  case "$image_ref" in "$registry_prefix"/*) ;; *) return 1 ;; esac
  [[ "$image_ref" =~ @sha256:[0-9a-f]{64}$ ]]
}

exec 9>"/run/lock/ptsc-${assigned_env}-deploy.lock"
flock -n 9 || { echo 'STOP: another deployment/rollback is active' >&2; exit 1; }

case "${fields[0]:-}" in
  deploy)
    test "${#fields[@]}" -eq 4 || { echo 'Usage: deploy <full-sha> <backend-digest-ref> <frontend-digest-ref>' >&2; exit 2; }
    valid_sha "${fields[1]}" && valid_image "${fields[2]}" && valid_image "${fields[3]}" \
      || { echo 'STOP: invalid SHA/image reference' >&2; exit 2; }
    logger -t ptsc-deploy-control -- "deploy env=$assigned_env sha=${fields[1]}"
    /opt/evolution-ptsc/scripts/deploy-release.sh \
      "$assigned_env" "${fields[1]}" "${fields[2]}" "${fields[3]}"
    ;;
  rollback)
    test "${#fields[@]}" -eq 2 || { echo 'Usage: rollback <full-sha>' >&2; exit 2; }
    valid_sha "${fields[1]}" || { echo 'STOP: invalid rollback SHA' >&2; exit 2; }
    logger -t ptsc-deploy-control -- "rollback env=$assigned_env sha=${fields[1]}"
    /opt/evolution-ptsc/scripts/rollback-release.sh "$assigned_env" "${fields[1]}"
    ;;
  *) echo 'STOP: only deploy or rollback is permitted' >&2; exit 2 ;;
esac
```

`deploy-release.sh` is a root-owned implementation interface, not an incoming CI script. It must perform this exact state machine while the host-side lock remains held:

1. revalidate the host marker, full SHA, approved Registry prefix, and both digests;
2. create a candidate release directory without changing `current`, write `backend-image`, `frontend-image`, and a manifest containing environment, SHA, pipeline/release ID, digests, and UTC time;
3. export the **candidate** image references directly to Compose with the installed `compose.env`—do not call the routine wrapper, which intentionally reads `current`;
4. pull by digest, prove the pre-migration backup gate, run the one migration job, and start the candidate containers;
5. pass container health, private node-route checks, canonical HTTPS Proxy smoke, login/refresh/SSE/storage checks required for that release, and an observation interval;
6. from inside the release directory, generate `SHA256SUMS` over the three metadata files using basenames, then finalize the directory/files as root-owned and non-writable;
7. atomically move `current` only now; record success in the release/change evidence; and
8. on failure, leave `current` unchanged, restore the previous exact images if the candidate displaced them, prove previous health, and exit nonzero. Never restore the database automatically.

`rollback-release.sh` uses the same lock and validations: verify the selected release checksum/ownership and Registry prefix, start those exact digests, pass health plus Proxy smoke, and only then atomically move `current`. Release metadata is **checksummed and root-finalized, not cryptographically signed**. The protected GitLab artifact, immutable image digests, Registry allow-list, root ownership, forced command, and audit log are the intended controls. A compromise of a root deployment helper or Docker daemon remains a host-compromise event, not something SHA-256 metadata can prevent.

The deploy and rollback scripts need a same-filesystem, atomic release-pointer switch after—not before—the candidate passes container health and Proxy-path smoke. A target helper can use this shape:

```bash
# TEMPLATE — function inside the reviewed deploy/rollback implementation
switch_current_release() {
  local ptsc_env="$1"
  local release_dir="$2"
  local release_root="/opt/evolution-ptsc/releases/$ptsc_env"
  local current_link="$release_root/current"
  local next_link="$release_root/.current.$$.next"

  case "$ptsc_env" in uat|production) ;; *) return 2 ;; esac
  case "$(readlink -f "$release_dir")" in
    "$release_root"/*) ;;
    *) echo 'STOP: release path escaped its environment' >&2; return 1 ;;
  esac
  test -r "$release_dir/backend-image"
  test -r "$release_dir/frontend-image"

  rm -f -- "$next_link"
  ln -s -- "$release_dir" "$next_link"
  if ! mv -Tf -- "$next_link" "$current_link"; then
    rm -f -- "$next_link"
    return 1
  fi
}
```

The temporary link and `current` must be on the same filesystem for the rename to be atomic. Do not call this helper until validation succeeds. If a failed candidate was already started, restart the exact previous release first, prove its health, then switch `current` back; never point metadata at an image that is not actually running.

```bash
#!/usr/bin/env bash
# TEMPLATE — scripts/data/compose-data.sh
set -euo pipefail

# Root-only internal primitive. It is not an operator command or a sudo target.
[[ "$(id -u)" -eq 0 ]] || { echo 'STOP: root-owned internal helper only' >&2; exit 1; }

if [ "$#" -lt 1 ]; then
  echo "Usage: $0 <docker-compose-arguments...>" >&2
  exit 2
fi

data_root=/opt/ptsc-data
identity_file=/etc/ptsc-data/identity
compose_file="$data_root/compose/docker-compose.yml"
compose_env="$data_root/compose/compose.env"
test -r "$identity_file" || { echo "STOP: missing $identity_file" >&2; exit 1; }
IFS='|' read -r assigned_role expected_host expected_ip unexpected <"$identity_file"
test "$assigned_role" = data && test -z "${unexpected:-}" || {
  echo 'STOP: malformed Data-VM identity marker' >&2; exit 1;
}
actual_host="$(hostname -s | tr '[:upper:]' '[:lower:]')"
expected_host="$(printf '%s' "$expected_host" | tr '[:upper:]' '[:lower:]')"
test "$actual_host" = "$expected_host" || { echo 'STOP: wrong Data VM' >&2; exit 1; }
ip -o -4 addr show scope global | awk '{split($4,a,"/"); print a[1]}' \
  | grep -Fxq "$expected_ip" || { echo 'STOP: Data VM IP is absent' >&2; exit 1; }
exec 9>/run/lock/ptsc-data-compose.lock
flock -n 9 || { echo 'STOP: another Data-VM Compose operation is active' >&2; exit 1; }
test -r "$compose_file" || { echo "STOP: missing $compose_file" >&2; exit 1; }
test -r "$compose_env" || { echo "STOP: missing $compose_env" >&2; exit 1; }

exec docker compose --env-file "$compose_env" -f "$compose_file" "$@"
```

The two generic Compose wrappers are root-only internal primitives for reviewed deploy, recovery, and systemd helpers. They are **not** in any human operator's sudoers entry. Give a novice only no-argument, root-owned status dispatchers whose safe command list is fixed in code:

```bash
#!/usr/bin/env bash
# TEMPLATE — /usr/local/sbin/ptsc-app-status
set -euo pipefail
[[ "$#" -eq 0 ]] || { echo 'STOP: no arguments accepted' >&2; exit 2; }
IFS='|' read -r app_env _host _ip extra </etc/ptsc-app/identity
[[ -z "${extra:-}" && "$app_env" =~ ^(uat|production)$ ]] || exit 1
compose=/opt/evolution-ptsc/scripts/compose-app.sh
"$compose" "$app_env" ps
"$compose" "$app_env" images
"$compose" "$app_env" exec -T backend python -c \
  "import urllib.request; print(urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=5).read().decode())"
"$compose" "$app_env" exec -T frontend wget -qO- http://127.0.0.1:8080/health
```

```bash
#!/usr/bin/env bash
# TEMPLATE — /usr/local/sbin/ptsc-data-status
set -euo pipefail
[[ "$#" -eq 0 ]] || { echo 'STOP: no arguments accepted' >&2; exit 2; }
compose=/opt/ptsc-data/scripts/compose-data.sh
"$compose" ps
"$compose" exec -T postgres pg_isready -U postgres
"$compose" exec -T minio mc ready local
df -hT /srv/ptsc-postgres/data /srv/ptsc-minio/data /srv/ptsc-backup-staging
df -ih /srv/ptsc-postgres/data /srv/ptsc-minio/data /srv/ptsc-backup-staging
```

```bash
#!/usr/bin/env bash
# TEMPLATE — /usr/local/sbin/ptsc-proxy-status; STI-PROXY-01 only
set -euo pipefail
[[ "$#" -eq 0 ]] || { echo 'STOP: no arguments accepted' >&2; exit 2; }
IFS='|' read -r role expected_host expected_ip extra </etc/ptsc-proxy/identity
[[ "$role" == proxy && -z "${extra:-}" ]] || {
  echo 'STOP: malformed Proxy identity marker' >&2; exit 1;
}
[[ "$(hostname -s | tr '[:upper:]' '[:lower:]')" == \
   "$(printf '%s' "$expected_host" | tr '[:upper:]' '[:lower:]')" ]] || {
  echo 'STOP: wrong Proxy host' >&2; exit 1;
}
ip -o -4 addr show scope global | awk '{split($4,a,"/"); print a[1]}' \
  | grep -Fxq "$expected_ip" || { echo 'STOP: Proxy IP is absent' >&2; exit 1; }
/usr/sbin/nginx -t
systemctl is-active --quiet nginx
mapfile -t scheduler_lines </etc/ptsc-proxy/certificate-scheduler
[[ "${#scheduler_lines[@]}" -eq 1 ]] || {
  echo 'STOP: certificate scheduler selection must contain exactly one line' >&2
  exit 1
}
certificate_scheduler="${scheduler_lines[0]}"
case "$certificate_scheduler" in
  sti-cert-renew.timer) other_scheduler=certbot.timer ;;
  certbot.timer) other_scheduler=sti-cert-renew.timer ;;
  *) echo 'STOP: unapproved certificate scheduler' >&2; exit 1 ;;
esac
systemctl is-enabled --quiet "$certificate_scheduler"
systemctl is-active --quiet "$certificate_scheduler"
if systemctl is-active --quiet "$other_scheduler"; then
  echo "STOP: duplicate certificate scheduler is active: $other_scheduler" >&2
  exit 1
fi
failed_units="$(systemctl --failed --no-legend --no-pager)"
[[ -z "$failed_units" ]] || {
  printf '%s\n' "$failed_units" >&2
  echo 'STOP: Proxy host has failed systemd units' >&2
  exit 1
}
```

```bash
#!/usr/bin/env bash
# TEMPLATE — /usr/local/sbin/ptsc-devops-status; STI-DEVOPS-01 only
set -euo pipefail
[[ "$#" -eq 0 ]] || { echo 'STOP: no arguments accepted' >&2; exit 2; }
IFS='|' read -r role expected_host expected_ip extra </etc/ptsc-devops/identity
[[ "$role" == devops && -z "${extra:-}" ]] || {
  echo 'STOP: malformed DevOps identity marker' >&2; exit 1;
}
[[ "$(hostname -s | tr '[:upper:]' '[:lower:]')" == \
   "$(printf '%s' "$expected_host" | tr '[:upper:]' '[:lower:]')" ]] || {
  echo 'STOP: wrong DevOps host' >&2; exit 1;
}
ip -o -4 addr show scope global | awk '{split($4,a,"/"); print a[1]}' \
  | grep -Fxq "$expected_ip" || { echo 'STOP: DevOps IP is absent' >&2; exit 1; }
gitlab-ctl status
gitlab-runner verify
systemctl is-active --quiet ptsc-devops-full-check.timer
df -hT /var/opt/gitlab /var/lib/docker
```

```bash
#!/usr/bin/env bash
# TEMPLATE — /usr/local/sbin/ptsc-devops-full-check; STI-DEVOPS-01 only
set -euo pipefail
[[ "$#" -eq 0 ]] || { echo 'STOP: no arguments accepted' >&2; exit 2; }
/usr/local/sbin/ptsc-devops-status
gitlab-rake gitlab:check SANITIZE=true
```

Run `ptsc-devops-full-check` through a root-owned weekly systemd timer, not every daily status check and not through operator sudoers. Alert if its last successful run is stale or failed.

```ini
# TEMPLATE — /etc/systemd/system/ptsc-devops-full-check.service
[Service]
Type=oneshot
ExecStart=/usr/local/sbin/ptsc-devops-full-check

# TEMPLATE — /etc/systemd/system/ptsc-devops-full-check.timer
[Timer]
OnCalendar=weekly
Persistent=true

[Install]
WantedBy=timers.target
```

Install each status dispatcher only on its matching host role as `root:root` mode `0750`. They are health/status interfaces only: no arguments, no service restart, no configuration change, no arbitrary log path, and no shell execution. `ptsc-devops-full-check` is root/timer-only.

```bash
# TEMPLATE / PROD-CHANGE — STI-PROXY-01 only
sudo install -d -o root -g root -m 0755 /etc/ptsc-proxy
# Prepared identity contains exactly: proxy|sti-proxy-01|<proxy-private-ip>
sudo install -o root -g root -m 0644 /secure-staging/ptsc-proxy.identity \
  /etc/ptsc-proxy/identity
# Prepared file contains exactly one approved unit name: certbot.timer or
# sti-cert-renew.timer. It must agree with the certificate register.
sudo install -o root -g root -m 0644 /secure-staging/certificate-scheduler \
  /etc/ptsc-proxy/certificate-scheduler
sudo install -o root -g root -m 0750 ptsc-proxy-status \
  /usr/local/sbin/ptsc-proxy-status

# TEMPLATE / PROD-CHANGE — STI-DEVOPS-01 only
sudo install -d -o root -g root -m 0755 /etc/ptsc-devops
# Prepared identity contains exactly: devops|sti-devops-01|192.168.23.221
sudo install -o root -g root -m 0644 /secure-staging/ptsc-devops.identity \
  /etc/ptsc-devops/identity
sudo install -o root -g root -m 0750 ptsc-devops-status \
  /usr/local/sbin/ptsc-devops-status
sudo install -o root -g root -m 0750 ptsc-devops-full-check \
  /usr/local/sbin/ptsc-devops-full-check
sudo install -o root -g root -m 0644 /secure-staging/ptsc-devops-full-check.service \
  /etc/systemd/system/ptsc-devops-full-check.service
sudo install -o root -g root -m 0644 /secure-staging/ptsc-devops-full-check.timer \
  /etc/systemd/system/ptsc-devops-full-check.timer
sudo systemctl daemon-reload
sudo systemctl enable --now ptsc-devops-full-check.timer
```

```sudoers
# TEMPLATE — exactly these no-argument status paths; never generic Compose wrappers
%ptsc-ops ALL=(root) NOPASSWD: /usr/local/sbin/ptsc-app-status "", \
  /usr/local/sbin/ptsc-data-status "", \
  /usr/local/sbin/ptsc-proxy-status "", \
  /usr/local/sbin/ptsc-devops-status ""
```

`ptsc-ops-change-control` and `ptsc-recovery-control` are separate root-owned dispatchers. They install the same reviewed `ptsc-control-validation.sh` source at `/usr/local/libexec/ptsc-control-validation.sh` as `root:root` mode `0600` and verify its checksum against the signed version manifest before use. That shared helper owns strict key/value parsing, duplicate/unknown-field rejection, host/role identity checks, UTC expiry handling, caller/reviewer separation, confirmation-token construction and non-secret audit-field validation. Controllers add only their component-specific allow-list and target checks. The helper is sourced only by the root-owned controllers; it is not an operator command, is never in sudoers, cannot accept a caller-selected file/path, and cannot execute Docker, Compose, SQL, `mc`, Nginx or shell fragments. A missing, non-root-owned, group/world-writable or checksum-mismatched helper is a safe stop. This avoids subtly different security rules developing across independently copied scripts.

Each dispatcher accepts only one strict change/request ID, reads a root-finalized record from its own fixed directory, verifies host identity/change authority/second review, and invokes an allow-listed operation itself. They reject `--profile`, `run`, `exec`, `down`, `rm`, `config`, Docker options, arbitrary shell fragments, arbitrary files, and every request ID that cannot map to one root-owned record. Do not give an operator a sudo wildcard for a generic script or Docker-group membership.

For a normal application service change, the reviewed record has a deliberately narrow shape. A change ID is an identifier, **not** a caller-controlled path; the dispatcher constructs the fixed filename and rejects duplicate/missing/expired fields. The only initial actions are `restart-backend` and `restart-frontend`. The Proxy remains outside this dispatcher: configuration/certificate work uses only the locked Nginx candidate/reload helpers in section 24.8, with its own shared-impact approval. Do not add a generic `compose`, `shell`, or `proxy` action merely for convenience.

```text
# TEMPLATE — /var/lib/ptsc-ops/approved/<CHANGE-ID>.conf; root-owned 0600
change_id=<CHANGE-ID>
environment=<uat-or-production>
host=<signed-short-hostname>
action=restart-backend
reason=<ticket-summary>
operator=<individual-account>
reviewer=<different-individual-account>
change_ticket=<immutable-change-or-incident-id>
product_owner_approval_ref=<production-approval-ref|S1-S2-incident-exception|uat-not-applicable>
latest_verified_backup_id=<verified-backup-id>
rollback_decision=<approved-reversal-or-not-applicable-with-reason>
approved_utc=<UTC-timestamp>
expires_utc=<UTC-timestamp>
confirmation_token=<ticket|environment|host|action|latest-backup|change-id>
```

The dispatcher must first invoke the site-pack validator through its fixed root-owned configuration; an operator never supplies a site-pack path. It must verify and use the fixed shared validation helper, then compare every field with its host marker and the change system, require the change ticket, appropriate Product Owner/incident authority, latest verified backup, and rollback decision to be valid, require that the request has not expired, require `SUDO_USER` to equal the recorded `operator`, require the reviewer to differ from that operator, log only non-secret identifiers, perform one action, then run the fixed health/Proxy smoke checks. It must not source the request file as shell code. Its tests must prove that a request with a wrong host, wrong environment, duplicate field, extra field, invalid token, missing ticket/backup/rollback decision, expired approval, unapproved action, caller/operator mismatch, failed site-pack validation, or missing/writable/checksum-mismatched shared helper stops before Docker is touched.

The dispatcher is installed only on Stage and Production as `root:root` mode `0750`, and its request directory is `root:root` mode `0700`. There is no standing `%ptsc-ops` permission to invoke it. For one approved manual change, create one root-owned, temporary sudoers record granting one individual account only the exact controller plus the exact approved change ID; validate it with `visudo`, remove it after completion or expiry, and retain it only in the restricted change evidence system.

For a non-emergency Production change, `product_owner_approval_ref` is mandatory. For an S1/S2 incident where that approval cannot precede the change, record the incident exception and complete Product Owner review afterward. `uat-not-applicable` is allowed only for UAT. `rollback_decision` may be `not-applicable` only when the one named action does not alter release, schema, data, configuration, or credentials; the record must say why.

```sudoers
# TEMPLATE — temporary exact authorization for one named operator and one change
# File: /etc/sudoers.d/ptsc-change-<CHANGE-ID>; root:root 0440
<individual-account> ALL=(root) NOPASSWD: /usr/local/sbin/ptsc-ops-change-control <CHANGE-ID>
```

The controller itself remains the final authority: an exact sudoers argument does not replace host, approval, expiry, reviewer, site-pack, or action validation.

Install the app wrapper at `/opt/evolution-ptsc/scripts/compose-app.sh` and the data wrapper at `/opt/ptsc-data/scripts/compose-data.sh`. Examples:

```bash
# READ-ONLY — the dispatcher reads the one assigned environment itself
sudo /usr/local/sbin/ptsc-app-status
# Data VM only:
sudo /usr/local/sbin/ptsc-data-status
```

The generic wrappers prevent missing-variable and wrong-release mistakes only for root-owned automation; they do not make an arbitrary Compose subcommand safe. `up`, `restart`, `stop`, `down`, `rm`, `run`, and `exec` with a mutating command remain UAT/Production/DESTRUCTIVE work and go through their appropriate dispatcher. Never give a novice a generic “run anything” instruction merely because it passes through a wrapper.

Negative acceptance tests must show that direct `sudo compose-app.sh ...`, `sudo compose-data.sh ...`, arguments to either status dispatcher, `sudo docker`, Docker-group membership, `--profile migration`, `run`, `exec`, `down`, and `rm` are rejected for an ordinary operator. They must also show that `ptsc-ops-change-control` rejects malformed or extra arguments and every invalid request record before it reaches Docker.
