---
sidebar_position: 3
sidebar_label: Sequence diagram conventions
---

# Sequence diagram conventions

## When to use this

Use these conventions when you document or review a flow across people, clients, services, databases, or storage. They help readers identify who owns each action and what happens when a step fails.

## Before you start

List the participants and the trust boundaries. This site does not have a Mermaid or diagram plugin, so write flows as numbered messages. Do not add a Mermaid code block that readers cannot render.

## Steps

1. **Name participants consistently.** Use a short, generic role name such as `browser`, `API`, `database`, or `storage`. Use `actor` for a human role and `participant` for a software component or service. Do not use project-specific service names or endpoint labels.
2. **Show message direction.** Write each message as `sender → receiver: action`. The arrow points from the participant that sends the message to the participant that receives it. Use solid arrows (`→`) for requests and other forward actions. Use dashed arrows (`⇢`) for responses or return messages. A dashed arrow means a response; it does not mean asynchronous work.
3. **Draw both outcomes in one flow.** Keep the success and failure paths together. Mark each branch clearly, for example with `[success]` and `[failure]`. A failure path earns its place because it shows the owner of recovery, the response to the caller, and whether the flow stops or retries. A success-only flow hides these decisions.
4. **Mark trust boundaries as named boxes or groups.** Label each boundary and state the one question it must answer:
   - `[Browser boundary]` — Which input or claim from the client must the server verify?
   - `[Service boundary]` — Which participant owns the authorization and business decision?
   - `[Persistence boundary: database or storage]` — What must be true before data or a file is accepted as durable?

   Place participants inside the relevant boundary label. Show a message crossing the boundary when data or control moves between groups. Do not treat a boundary label as proof that a check exists; state the check in a message.

## Verify

Review the flow with this short checklist:

- Are all participants correct and named generically?
- Does each step have one clear owner?
- Does the same flow show both success and failure?
- Is each trust boundary drawn and tied to its question?
- Does any label contain a secret, token value, or other sensitive data?

A reviewer should be able to follow each message from sender to receiver and identify the next action on both outcomes.

## Notes and gotchas

### Worked example: refresh an expired session

`[Browser boundary: Which client state must the server verify?]` contains the browser. `[Service boundary: Which participant owns the authorization decision?]` contains the API. `[Persistence boundary: What must be true before the session is accepted as durable?]` contains the database. The API uses the database to check the refresh session.

1. `browser → API: request a protected resource with an expired access token`
2. `API ⇢ browser: reject the request as expired`
3. `browser → API: request a session refresh using its protected session cookie`
4. `API → database: validate the refresh session`
5. `[success] database ⇢ API: session is valid`
6. `[success] API ⇢ browser: issue a new short-lived access token`
7. `[failure] database ⇢ API: session is invalid or expired`
8. `[failure] API ⇢ browser: reject refresh and require sign-in`

Use placeholders for credentials and tokens. Never put a real secret or token in a participant name, message, or label. Keep the failure outcome beside the success outcome so reviewers can compare them.

For a related file-transfer pattern, see [direct browser uploads](../how-to/direct-browser-uploads.md).

## Source

Rewritten and translated from `sti` documents `docs/diagrams/sequence-auth-refresh.md` and `docs/diagrams/sequence-attachment-upload.md`. The stated sequence notation convention came from `docs/diagrams/README.md`. Project service names, routes, infrastructure names, and implementation details were omitted.
