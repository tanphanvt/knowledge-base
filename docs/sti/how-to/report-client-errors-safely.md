---
sidebar_position: 10
sidebar_label: Report client errors safely
---

# Report client errors safely

## When to use this

Use this design when a browser sends diagnostic errors to a service your team operates. Apply it when error reports can contain personal data, credentials, or private resource links.

## Before you start

Treat every client report as untrusted input. A browser-side filter can reduce exposure, but it cannot enforce privacy: clients can omit it, bypass it, or send a different payload. The receiving service must sanitize data before it reaches logs, queues, traces, or persistent storage.

Define which diagnostic fields the service needs. Use a strict schema, bounded field lengths, request-size limits, and rate limits. Keep server-side request and application logs under your control. See the [API error contract](../how-to/api-error-contract.md) and [structured log design](../how-to/structured-logs-elasticsearch.mdx) for related patterns.

## Steps

1. Decide which browser events merit a report. Include uncaught errors, unhandled promise rejections, and errors caught by the application boundary or route handler. Send only actual error objects. Deduplicate repeats and cap reports per page load. Ignore browser-extension noise, intentional cancellations, and API failures that received a server response. The server already records those failures, and the browser can show the response to the user.

2. Send only the minimum context needed to diagnose a client failure. Include an error type, message, stack, source category, and the current page path. Do not send the full page URL. Do not send request or response bodies, authentication data, tokens, cookies, or arbitrary application state. Keep server-only details, such as authenticated identity, request identifiers, and server stack traces, in server-side logs. Do not make the browser report a substitute for server-side observability.

3. Receive reports through a service you control. Enforce a small maximum payload size before parsing or logging; the source design used 16 KB. Reject oversized payloads and validate the payload shape. The source design limited reports to 60 per minute per IP. Without a size cap, a public receiver can accept arbitrarily large bodies, increase storage and processing costs, and ingest more sensitive data than intended. Truncate each accepted field to a defined maximum.

4. Sanitize at the receiving boundary, before any storage or forwarding. Remove query values and fragments from every URL, including URLs embedded in stack or diagnostic fields. Remove or redact request bodies, tokens, and other secrets even when the browser should not have sent them. Strip email addresses or other personal data that your retention policy does not require. Do not rely on a browser hook to find every copy of a URL: SDKs and instrumentation can copy it into different event fields.

5. Treat signed URLs as credentials. A valid signature can grant access to a private file until it expires. If an error report stores that URL, the log store becomes another copy of a working credential. Remove the complete query string before storage, and do not retain the signed URL in breadcrumbs, network spans, resource names, or page-load metadata.

6. Keep the report path independent from normal API response handling. Send without user credentials and without interceptors that can trigger authentication redirects or user-facing notifications. Return a controlled response for malformed input. Ignore unknown or irrelevant payloads without logging them. Make sure the receiver does not echo submitted values into its response or its own error logs.

## Verify

Test reports that contain a query string, a URL fragment, a signed URL, a token, an email address, and a request body. Inspect the first stored event and every downstream copy. Confirm that sensitive values are absent, allowed fields are bounded, and oversized reports are rejected. Confirm that repeated reports hit the rate and per-page limits. Confirm that API errors with server responses and intentional cancellations do not create duplicate client reports.

## Notes and gotchas

A real review found two leaks despite an existing browser-side filter. A password-reset token appeared in the URL fragment, and the client instrumentation copied the full page URL into event data and navigation breadcrumbs. A signed object-storage URL exposed a working file credential through network breadcrumbs, span data, resource names, and page-load metadata. The corrective design removed third-party error reporting and moved client reports to a receiving service under the team's control. That service strips URL query strings and fragments and masks email addresses before logging. This fixed the trust boundary instead of adding fragile filters for each client-side copy.

A report receiver must still resist abuse. Anonymous clients can submit junk, and shared network addresses can cause legitimate users to share a rate limit. Keep the payload small, set a measured limit, and monitor the receiver. Client stacks may also be minified, so a report can need a matching build's source map for useful diagnosis. Never publish source maps or reports if they expose secrets.

## Source

Rewritten and translated from `sti` document `docs/adr/0019-go-sentry-loi-fe-ve-elk.md`.
