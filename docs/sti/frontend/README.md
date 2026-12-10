# Frontend — Hệ thống quản lý khoa học công nghệ - đổi mới sáng tạo

React 19 + Vite 8 SPA. Part of the evolution-ptsc monorepo.

---

## Setup

```bash
# from project root
make env ENV=local

pnpm install
pnpm dev
# → http://localhost:5173
```

## Commands (run from project root)

```bash
pnpm --filter frontend dev              # dev server
pnpm --filter frontend dev:local        # dev server with infra/environments/local/frontend.env
pnpm --filter frontend dev:uat          # dev server with infra/environments/uat/frontend.env
pnpm --filter frontend dev:production   # dev server with infra/environments/production/frontend.env
pnpm --filter frontend build            # production build → frontend/dist/
pnpm --filter frontend build:local      # build with infra/environments/local/frontend.env
pnpm --filter frontend build:uat        # build with infra/environments/uat/frontend.env
pnpm --filter frontend build:production # build with infra/environments/production/frontend.env
pnpm --filter frontend preview          # preview production build
pnpm --filter frontend typecheck        # type check (chạy TS7 — KHÔNG dùng `tsc --noEmit` trực tiếp, xem AGENTS.md §Stack)
pnpm --filter frontend lint             # lint
pnpm --filter frontend lint:fix         # lint + auto-fix
```

## Environment Variables

Frontend env contract stays in `frontend/.env.example`.

Only `VITE_*` variables are exposed to the browser bundle. Never put secrets in frontend env files.

Environment-specific examples live in:

```txt
infra/environments/<env>/frontend.env.example
```

`make env ENV=<env>` copies the selected preset to `infra/environments/<env>/frontend.env` without overwriting an existing real env file. Vite mode commands read the matching `infra/environments/<env>/frontend.env` file.

```bash
VITE_API_BASE_URL=http://localhost:8000   # Backend API URL
VITE_APP_NAME=Hệ thống quản lý khoa học công nghệ - đổi mới sáng tạo  # App display name
```

For deployment, CI builds `frontend/Dockerfile` with the selected environment's `VITE_*` values, pushes the image to GHCR, and Docker Compose runs it as the `frontend` service. The image serves the Vite `dist` directory through an unprivileged Nginx runtime.

Deployment notes:

- Keep `VITE_API_BASE_URL` as a full public origin such as `https://dev-skct.example.vn`.
- API routes already include `/api/v1/...`; do not include `/api` in `VITE_API_BASE_URL`.
- Deep-link SPA fallback is handled in `frontend/nginx.conf` with `try_files`.

---

## Architecture

```
src/
├── app/                     # Shell: router.tsx (React Router 7), AppShell, Sidebar, Header, MobileNav
│   └── routes/              # Route theo trang: dashboard, intake, proposals, implementations,
│                            # tasks, meetings, knowledge-library, wall-of-fame, admin, login…
├── components/              # ui/ (primitives + Icons.tsx + dialog/) · pickers/
├── features/                # 17 feature modules, import qua barrel @/features/<x>:
│                            # action-center · admin · auth · comments · councils · dashboard ·
│                            # departments · impersonation · implementations · knowledge-library ·
│                            # meetings · notifications · plan-core · proposals · scopes · tasks ·
│                            # wall-of-fame
├── hooks/                   # Custom React hooks dùng chung
├── lib/                     # api/ (Axios client + auth/error interceptors) · queryClient.ts ·
│                            # constants/ (role-view.ts persona) · utils · env · error-reporting
├── stores/                  # Zustand client-state: authStore · uiStore · toastStore
├── styles/globals.css       # Tailwind v4 @theme tokens (source of truth design system)
└── types/api.gen.ts         # Sinh từ OpenAPI (`pnpm gen:api`) — KHÔNG sửa tay
```

Bản đồ module đầy đủ + backend: [docs/codebase-summary.md](../docs/codebase-summary.md).

### State Management

| Concern | Tool | Notes |
|---------|------|-------|
| Server state | **TanStack Query v5** | Caching, background refetch |
| Client state | **Zustand** | authStore · uiStore · toastStore — token in memory, never localStorage |
| URL state | **React Router** | Filters, pagination, active tab |

> **Security rule:** JWT access token is stored in Zustand memory only. Never write to localStorage or sessionStorage.

### API Client

`src/lib/api/` (`client.ts` + interceptors) wraps Axios with:
- Base URL from `VITE_API_BASE_URL`
- Auth header injection (Bearer token from authStore)
- 401 interceptor → attempts refresh token → redirects to `/login` on failure

---

## Design System

Read [DESIGN.md](../DESIGN.md) before modifying any UI components. All colors, spacing, typography, and animation direction are defined there.

## Scripts

`package.json` scripts delegate to pnpm workspace. Always run from **project root**, not from `frontend/`.
