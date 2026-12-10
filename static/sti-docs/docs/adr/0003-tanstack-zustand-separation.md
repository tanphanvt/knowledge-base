# ADR-0003: TanStack Query (server state) + Zustand (client state) — không overlap

- **Status:** Accepted
- **Date:** 2026-04-10 · **Đồng bộ code:** 2026-09-02
- **Deciders:** Frontend lead

## Context

FE cần quản lý 2 loại state:

1. **Server state**: proposals list, dashboard stats, notifications — data từ API, có lifecycle cache + refetch + invalidate.
2. **Client state**: access token, mật độ hiển thị (density), toast queue, cờ mở picker impersonate — chỉ tồn tại trong browser, không đồng bộ với server.

Anti-pattern phổ biến: lưu server data vào Redux/Zustand store rồi viết thunk fetch + manual cache → reinvent the wheel của TanStack Query.

## Decision

- **TanStack Query v5** cho TẤT CẢ server state. Dùng `*Keys` factory pattern cho query key, `onSuccess` invalidate keys hẹp nhất.
- **Zustand** chỉ cho client state — đúng 3 store ở `frontend/src/stores/`: `authStore` (user + accessToken in-memory, hàng đợi refresh, impersonation), `uiStore` (density — persist localStorage key `ptsc-ui` — và cờ mở picker impersonate), `toastStore`.
- **CẤM duplicate server state vào Zustand.** Nếu component cần proposals list, dùng `useQuery(proposalKeys.list(filters))` chứ không `useProposalsStore()`.

## Alternatives considered

### A. Redux Toolkit + RTK Query

- ✅ Single source of truth toolkit.
- ❌ Boilerplate nhiều cho 1 app nội bộ 1 tenant (slices, reducers, middleware).
- ❌ TanStack Query đã đủ tốt + lightweight hơn.

### B. Mọi state vào Zustand (với fetch thủ công)

- ❌ Tự viết cache, refetch, invalidate, optimistic update → tốn tháng phát triển.
- ❌ Mất các feature như `staleTime`, `gcTime`, `refetchOnWindowFocus`, `prefetchQuery`.

### C. TanStack Query + Zustand strict separation (CHOSEN)

- ✅ Mỗi tool làm đúng việc của nó.
- ✅ Dễ test: mock API ở MSW handler thay vì stub store.
- ✅ DevTools của cả hai có sẵn khi cần (repo hiện chưa cài `@tanstack/react-query-devtools`).

## Consequences

### Tích cực

- Tự động: caching, dedup request, background refetch, retry on error.
- `invalidateQueries(['proposals', 'detail', id])` đủ để FE update sau workflow action — không phải emit event hoặc dispatch action.
- Không store nghiệp vụ nào; `authStore` là store lớn nhất (~250 dòng) vì gánh cả hàng đợi refresh + impersonation + logout-all.

### Tiêu cực

- Hai khái niệm phải hiểu — onboarding chậm hơn 1 hệ thống đơn nhất.
- Ranh giới mờ duy nhất là **auth context**: `user` từ `/auth/me` là server data nhưng được giữ trong `authStore` (in-memory, KHÔNG persist — `setUser()`/`setAccessToken()`) để chrome/nav đọc đồng bộ; sau reload khôi phục qua `authLoader` → `POST /auth/refresh` → `getMeApi`. Store duy nhất persist là `uiStore` (density). Quy ước: client clone server data CHỈ cho auth context, không cho data nghiệp vụ.

### Implementation pointers

- Query key factory: [`frontend/src/features/proposals/hooks/useProposals.ts`](../../frontend/src/features/proposals/hooks/useProposals.ts) (pattern: `proposalKeys = { all, lists, list, details, detail, history, feasibilityLayers, reportConsensus }`; invalidate hẹp `detail(id)` / `lists()`)
- API modules: [`frontend/src/features/*/api/`](../../frontend/src/features/) — trả nguyên envelope `ApiResponse<T>` / `PaginatedResponse<T>`, hook lấy `.data` (ADR-0005)
- Zustand stores: [`frontend/src/stores/`](../../frontend/src/stores/)
- Axios client: [`frontend/src/lib/api/`](../../frontend/src/lib/api/) — stores import từ đây, KHÔNG fetch() trực tiếp

## Rule of thumb

> **Câu hỏi**: data này có thể "stale" so với server không?
>
> - YES → TanStack Query.
> - NO (chỉ tồn tại trong browser hiện tại) → Zustand.

## Re-evaluate when

- TanStack Query bị deprecate (unlikely).
- Cần offline-first với conflict resolution phức tạp → xem xét Replicache / TinyBase.
- Team đông + bug duplicate state nhiều → có thể cần stricter pattern (xstate, etc).
