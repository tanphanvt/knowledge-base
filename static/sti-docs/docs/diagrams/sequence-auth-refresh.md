# Sequence — Auth Refresh Flow

> Backend-managed JWT. Access token (15 min, in-memory Zustand) + refresh token (7 ngày, httpOnly cookie).
> Implementation: [`backend/app/api/v1/auth.py`](../../backend/app/api/v1/auth.py) + [`frontend/src/lib/api/`](../../frontend/src/lib/api/) + [`frontend/src/features/auth/`](../../frontend/src/features/auth/).

## Tại sao không lưu access token trong localStorage?

XSS attack có thể đọc localStorage → access token bị steal → attacker gọi API thay user. In-memory token mất khi reload tab, nhưng có refresh token (httpOnly cookie, browser tự gửi, JS không đọc được) để khôi phục. Trade-off: cần `authLoader` chạy mỗi lần load app.

## Login + first load

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant FE as Frontend (React)
    participant Axios as axios client
    participant API as POST /api/v1/auth/login
    participant DB as Postgres

    User->>FE: Nhập email + password
    FE->>Axios: POST /auth/login { email, password }
    Axios->>API: HTTP POST
    API->>DB: SELECT users WHERE email = ?
    API->>API: verify password (bcrypt)
    API->>API: create access_token (15min) + refresh_token (7d)
    API-->>Axios: 200 { access_token, user } + Set-Cookie: refresh_token (httpOnly)
    Axios->>FE: response
    FE->>FE: authStore.setAuth({ user, accessToken }) — IN MEMORY
    FE-->>User: redirect dashboard
```

## Auto-refresh trên 401

```mermaid
sequenceDiagram
    autonumber
    participant FE as Component
    participant Axios as axios client + interceptor
    participant Store as authStore
    participant API as Backend
    participant Refresh as POST /auth/refresh

    FE->>Axios: GET /proposals (kèm Bearer access_token)
    Axios->>API: HTTP GET
    API-->>Axios: 401 Unauthorized (token expired)

    Note over Axios: response interceptor bắt 401

    alt Đã có request refresh đang chạy
        Axios->>Axios: enqueue request, chờ promise hiện hành
    else Là request 401 đầu tiên
        Axios->>Refresh: POST /auth/refresh (kèm cookie)
        Refresh->>Refresh: verify refresh_token từ cookie
        alt refresh OK
            Refresh-->>Axios: 200 { access_token } + Set-Cookie: refresh_token (rotate)
            Axios->>Store: authStore.setAccessToken(new_token)
            Axios->>Axios: replay tất cả request đang chờ
        else refresh failed (expired/invalid)
            Refresh-->>Axios: 401
            Axios->>Store: authStore.clear()
            Axios->>FE: redirect /login
        end
    end

    Axios->>API: GET /proposals (retry với token mới)
    API-->>Axios: 200 { data }
    Axios-->>FE: response
```

## App init / page refresh (authLoader)

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant Browser
    participant Loader as authLoader (React Router)
    participant Refresh as POST /auth/refresh
    participant Store as authStore

    User->>Browser: Reload page hoặc mở tab mới
    Browser->>Loader: Match route → run authLoader
    Note over Store: accessToken = null (mất khi reload)

    Loader->>Refresh: POST /auth/refresh (cookie auto-attached)

    alt cookie hợp lệ
        Refresh-->>Loader: 200 { access_token, user }
        Loader->>Store: setAuth({ user, accessToken })
        Loader-->>Browser: continue render (protected route)
    else không có cookie / expired
        Refresh-->>Loader: 401
        Loader-->>Browser: redirect /login
    end
```

## Thundering-herd guard

Khi 5 components mount đồng thời và 5 request 401 cùng lúc:

```mermaid
sequenceDiagram
    participant C1 as Component A
    participant C2 as Component B
    participant C3 as Component C
    participant Axios as axios interceptor
    participant Refresh as /auth/refresh

    par 3 request 401 cùng lúc
        C1->>Axios: 401 → trigger refresh
        C2->>Axios: 401 → trigger refresh
        C3->>Axios: 401 → trigger refresh
    end

    Note over Axios: SINGLE refresh promise được tạo ra

    Axios->>Refresh: POST /auth/refresh (chỉ 1 request)
    Refresh-->>Axios: 200 { access_token }

    Note over Axios: Resolve toàn bộ pending queue

    par Tất cả retry song song
        Axios->>C1: replay request
        Axios->>C2: replay request
        Axios->>C3: replay request
    end
```

Implementation: [`frontend/src/lib/api/auth-interceptor.ts`](../../frontend/src/lib/api/auth-interceptor.ts) — dùng promise singleton + subscriber pattern.

## Edge cases

| Tình huống | Xử lý |
|---|---|
| Refresh token expired (>7 ngày không hoạt động) | 401 từ `/auth/refresh` → clear store → redirect `/login`. |
| User logout từ tab khác | Cookie bị clear; tab hiện tại sẽ fail refresh lần tiếp theo → redirect login. |
| Network error trong refresh | Axios reject promise → tất cả pending request fail → user thấy error toast. |
| Token rotate fail (race với logout) | Treat as logout → clear store + redirect. |
| CORS preflight | `COOKIE_SECURE=true` + `COOKIE_SAMESITE=none` cho cross-origin (FE Vercel, BE Render). |
