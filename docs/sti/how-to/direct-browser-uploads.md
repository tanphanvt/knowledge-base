---
sidebar_position: 3
sidebar_label: Direct browser uploads
---

# Direct browser uploads

## When to use this

Use this pattern when an application must accept files without sending file bytes through its application server. It suits systems that need to protect server capacity and keep storage access under backend control.

## Before you start

The backend must authenticate the user, validate upload metadata, and connect to an S3-compatible object storage service. The browser must not receive storage credentials or a storage SDK. The backend must create short-lived, object-specific upload URLs.

The example source uses a 20 MB maximum file size. Treat that value as an example only. Set limits for your application and enforce them again when the upload is confirmed.

## Steps

1. **Ask the application for a pre-signed upload URL.** The browser sends the file name, claimed media type, and claimed size to the backend. The backend checks the user and the current resource state. It checks the claimed type, size, and remaining quota before it issues permission to upload. It creates a unique storage key and returns that key, the pre-signed URL, its expiry time, and the maximum allowed size.

2. **Upload the file directly to object storage.** The browser sends the file bytes with an HTTP `PUT` to the pre-signed URL. It does not send the bytes through the application server. The browser uses a normal `fetch` request and does not need a storage SDK or storage credential.

3. **Confirm the upload with the application.** After storage accepts the file, the browser sends the storage key and file metadata to the backend. The backend checks that the key belongs to the expected resource and that the user still has permission to make the change. It reads the stored object's actual size and type. It checks the actual size against the claimed size and configured limit. It checks the file signature, such as magic bytes, and probes supported archive formats when needed. It checks the type against the allowed types. It checks quota again before it records the attachment. Only then does it save the attachment metadata.

## Verify

The browser should receive a successful confirmation only after the backend has validated the stored object and recorded its metadata. Confirm that the application lists the attachment and can retrieve it through its normal download flow.

Check rejected cases as well. A changed resource state, an invalid file type, a size mismatch, an exceeded quota, or an invalid file signature must prevent the backend from recording the attachment. A failed confirmation must not leave a valid attachment record.

## Notes and gotchas

### Why the file bypasses the application server

A proxy upload makes the application server receive and forward every file byte. This consumes its memory, bandwidth, and request capacity. Large files or concurrent uploads can block server work and increase timeout risk. With a pre-signed URL, storage handles the file transfer. The application server handles authorization, validation, and metadata instead.

The trade-off is an extra round trip. The browser must request permission, upload to storage, and confirm with the application. The application must also validate the object again at confirmation. The file does not exist at pre-sign time, and permissions or resource state can change before confirmation.

### Keep storage credentials on the backend

Only the backend holds the storage access key and secret. The browser receives no reusable storage credential. The pre-signed URL grants a narrow write operation for one object and expires after 30 minutes in the source design. An expired URL cannot authorize a later upload. This limits the time and scope of browser write access.

Do not treat pre-sign validation as final validation. The backend must re-check the owner, current permission, actual file size, actual file type, and quota during confirmation. The backend must verify file contents, not rely only on browser-supplied names or media types.

### Handle objects that have no confirmation

A browser can upload successfully and then close, lose its network connection, or fail before it confirms. Storage then contains an object without an attachment record. The source records this as an orphaned-object risk. It also states that an automated storage cleanup job had not yet been implemented.

Do not assume that the application automatically removes these objects. Identify unreferenced objects through a reconciliation process before removal. Confirm that no attachment record references an object before deleting it. **TODO(owner): define and document the team's reconciliation and orphan-cleanup procedure.**

### Keep the design independent of the provider

The storage provider changed from a hosted service to self-hosted MinIO, but the three-step browser flow did not change. The design uses an S3-compatible storage interface behind a backend wrapper. The browser sends a `PUT` to the returned URL and does not depend on a provider SDK. This kept provider-specific behavior out of application services and avoided maintaining separate storage code paths for different environments.

The backend must still account for provider details in its storage adapter. For example, it creates signed URLs and reads object metadata through that adapter. Keep this boundary in the backend so another compatible provider can replace the current one without changing the browser flow.

## Source

Rewritten and translated from `sti` documents `docs/adr/0006-signed-upload-url-storage.md`, `docs/adr/0013-minio-self-host-storage.md`, `docs/diagrams/sequence-attachment-upload.md`, and `docs/features/attachment-upload.md`.
