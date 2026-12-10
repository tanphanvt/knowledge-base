---
sidebar_position: 2
sidebar_label: Frontend state ownership
---

# Frontend state ownership

## When to use this

Frontend developers need this convention when they add data, a cache, or a browser interaction state. It helps them choose one owner and avoid inconsistent copies.

Use this decision rule first: ask whether the value can go stale against the server. If it can, it is server state. If it cannot, it is client state. The source of the value, not its shape or display location, determines its owner.

## Before you start

Identify where the value comes from and what can change it. A value returned by an API can change independently of the current browser view. A value that exists only to control the current browser interaction cannot become stale against the server.

This convention uses TanStack Query as the server-cache library and Zustand as the client store. Keep the decision rule independent of these tools. The ownership boundary remains useful if the implementation tools change.

## Steps

1. Ask whether the value can go stale against the server. If yes, assign it to server state because the server can change it independently. If no, assign it to client state because the browser owns its current value.
2. Store each value with its owner. Do not copy business data into a second store, because two copies can disagree and require manual synchronization.
3. Use the server-cache library for API data and cache lifecycle. Use the client store for browser-only interaction state. For example, keep a proposals list in the server cache and a toast queue in the client store.
4. Treat authentication as a narrow exception. The current user may come from an API, but the application can keep an in-memory copy in the authentication context so shared navigation and page chrome can read it consistently. Do not persist that copy. Restore it through the authentication flow after a reload. This exception supports a cross-application UI need; it does not make business data eligible for duplication.

| Kind | Owner | Tool | Example |
| --- | --- | --- | --- |
| Server state | Server; client holds a cache | Server-cache library | Proposals list from an API |
| Client state | Current browser session | Client store | Toast queue or display density |
| Authentication context | Server remains authoritative; UI uses a temporary in-memory copy | Client store, as a narrow exception | Current user for navigation |

## Verify

Ask the decision rule again: can this value go stale against the server? If yes, it is server state. If no, it is client state. Confirm that every value has one owner and that no business data has a second copy in the client store.

Check that API data uses the server-cache library, with cache updates or invalidation handled by that owner. Check that browser-only values stay in the client store. For authentication, confirm that the exception is limited to the current user context, remains in memory, and is restored through the authentication flow after reload. The proposals-list and toast-queue example should follow the same boundary.

A successful review finds no manual cache or refetch logic in the client store for server-owned data. It also finds no persistent authentication copy. These checks show that the application has one authoritative owner for each value.

## Notes and gotchas

Do not put server data in a client store and fetch it with custom actions. That approach duplicates the server's data, allows the copy to become stale, and makes the application responsible for cache, refetch, and invalidation behavior. Those responsibilities create manual work whenever a server-side operation changes data.

The rejected alternative was to keep all state in a client store and fetch API data manually. It was rejected because the application would have to rebuild cache lifecycle behavior, including refresh and invalidation, and maintain it for every data flow. A single store may look simpler at first, but it does not remove the difference between server-owned data and browser-owned interaction state.

The boundary can be less obvious for authentication. The current user originates on the server, but shared interface elements need a synchronized in-memory context. Keep this as the only recorded exception. Do not extend it to proposals, dashboard statistics, notifications, or other business data. Those values can change on the server and therefore remain server state.

## Source

Rewritten and translated from `sti` document `docs/adr/0003-tanstack-zustand-separation.md`.
