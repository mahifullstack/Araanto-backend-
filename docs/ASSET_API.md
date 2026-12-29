# Araanto Management System — Module 4.28: Asset Management & Asset-Generated Tickets API

Base URL: `/api/v1`

## Environment Variables
- `ASSET_MAX_FILES` (default `10`)
- `ASSET_FILE_MAX_MB` (default `8`)

## Permissions
- `asset.view` — Read asset categories, assets, files (signed URLs), and history.
- `asset.manage` — Create/update categories, assets, status transitions, files, and link/unlink tickets.
- `ENGINEER` — Read-only access to the asset of tickets currently assigned to them.
- `CUSTOMER` — Own assets only (limited fields, only files with `visibleToCustomer: true`).

## Endpoints

### Admin (`asset.view` / `asset.manage`)
- `GET /asset-categories`, `POST /asset-categories`, `PATCH /asset-categories/:id`
- `POST /assets` — Supports `customerId` or `workTicketId` (prefills customer, location snapshot, engineers).
- `GET /assets` — `?customerId=&categoryId=&status=&search=&page=&limit=`
- `GET /assets/:id`
- `PATCH /assets/:id`
- `PATCH /assets/:id/status` — `{ status, reason, replacedByAssetId? }`
- `POST /assets/:id/files` — multipart `file` (JPEG, PNG, WEBP, PDF verified by magic bytes).
- `PATCH /assets/:id/files/:fileId` — `{ visibleToCustomer }`
- `DELETE /assets/:id/files/:fileId`
- `GET /assets/:id/files/:fileId/url` — Short-lived HMAC-signed URL.
- `GET /assets/:id/history` — `?section=tickets|activity|repairs|challans&page=&limit=`
- `PUT /tickets/:id/asset` — `{ assetId }` (atomically sets `assetId` and `adminClosureRequired: true`).
- `DELETE /tickets/:id/asset` — `{ reason }` (keeps `adminClosureRequired: true`).

### Customer
- `GET /me/assets`
- `GET /me/assets/:id`
- `GET /me/assets/:id/history`
- `GET /me/assets/:id/files/:fileId/url`
- `POST /me/complaints` — Accepts optional `assetId`; if no `location` is sent, uses the asset site snapshot.

### Engineer (assigned tickets only)
- `GET /engineer/jobs/:id/asset`
- `GET /engineer/jobs/:id/asset/history`
- `GET /engineer/jobs/:id/asset/files/:fileId/url`

## Error Codes
- `ASSET_NOT_USABLE` (`409`) — Asset is `REPLACED` or `REMOVED`.
- `ASSET_CUSTOMER_MISMATCH` (`409`) — Asset belongs to a different customer.
- `DUPLICATE_RESOURCE` (`409`) — Duplicate normalized serial number.
