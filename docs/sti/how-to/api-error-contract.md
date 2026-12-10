---
sidebar_position: 1
sidebar_label: API error contract
---

# API error contract

## When to use this

Use this design when an API needs one predictable response shape and clients need to handle failures consistently. It defines the response envelope, HTTP status rules, stable error codes, and the server-side error path.

## Before you start

This page describes a design, not a server procedure. It uses Python and FastAPI in one example; the contract applies across languages and frameworks. Treat the envelope and error-code rules as a public API contract because clients depend on them.

## Steps

1. Return successful results in the shared envelope. Put the resource or list in `data`; include optional endpoint metadata in `meta`.

```json
{ "success": true, "data": { "id": 42, "name": "Example" } }
```

2. Return failures in the same envelope shape. Set `data` to `null`; place the stable code, human-readable message, and optional details under `error`.

```json
{ "success": false, "data": null, "error": { "code": "RECORD_NOT_FOUND", "message": "The record was not found.", "details": { "id": 42 } } }
```

3. Use the HTTP status that describes the result. Use 2xx for success: 200 for a returned result, 201 for a created resource, and 204 when there is no response body. Use 4xx for a client-side problem: 400 for an invalid request or state, 401 for missing or invalid authentication, 403 for denied access, 404 for a missing resource, 409 for a conflict, 422 for invalid content, and 429 for rate limiting. Use 5xx for a server failure. The `success` flag must agree with the status: it is `true` for 2xx and `false` otherwise. A 204 response has no body.

4. Make the error `code` stable and machine-readable. Clients branch on this code, not on message text. Keep `message` for people. Messages can change for clarity, translation, or product needs, so they must not define client behavior. Use a consistent naming pattern, such as `<RESOURCE>_NOT_FOUND` for a 404 or `VALIDATION_ERROR` for a 422.

5. Route application errors through one exception type and one central handler. Services raise `AppException` or a suitable subclass. The central handler converts it to the error envelope and uses its status, code, message, and details. Do not catch and rebuild the error in each route.

```python
raise NotFoundError("record", record_id)
# The central handler returns the matching status and error envelope.
```

Register a new application error in the shared exception definitions: choose its status and stable code there, then raise it where needed. The central handler remains the single conversion point. Framework errors can have dedicated handlers, but they must also produce the same envelope.

## Verify

Check representative success and failure responses. Confirm that each body uses the envelope, each HTTP status matches the result, and clients can branch on `error.code`. Confirm that a new application exception reaches the central handler without a route-level translation. Keep `details` optional; use `null` when no detail exists.

## Notes and gotchas

A decorator that catches domain errors and converts them to generic HTTP errors was rejected. It adds another translation layer and can discard the original code and details. That breaks client branches even when the status remains correct. Let the typed application exception pass to the central handler instead.

Returning an error object from a service or route was also rejected. In FastAPI, returning a JSON error object can use the default 200 status. Clients then treat a failure as a successful response and may cache it. Raise an exception so the handler sets both the error envelope and the correct status.

The design rejects raw, endpoint-specific response shapes because each client would need separate parsing and error handling. A custom envelope adds a small wrapper, but it gives clients one response type and keeps pagination metadata in the body. Use `meta` for pagination or other response metadata; do not place it inside the resource data.

The source records status-code inconsistencies among legacy state errors. Some state failures use 400 or 403 where the general convention uses 409. Clients should use the stable code for branching. Correct a status at the exception definition when the API can make that compatibility change; do not silently change an error code's meaning. The source also records a 422 handler that uses `detail` instead of `details`; normalize this field with a coordinated client change. The two source records differ on the current 422 field name, so verify the live implementation before relying on either claim.

## Source

Rewritten and translated from `sti` documents `docs/adr/0005-api-response-envelope.md` and `docs/adr/0009-error-contract-appexception.md`.
