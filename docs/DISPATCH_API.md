# Araanto Management System — Module 4.8: Product Dispatch Management API

Base URL: `/api/v1`

## Environment Variables
- `DISPATCH_PREFIX` (default `DSP`)
- `DISPATCH_FILE_MAX_MB` (default `8`)

## Permissions
- `dispatch.view` — Read dispatches, challan dispatch summary, delivery proof URLs.
- `dispatch.manage` — Plan/edit dispatch, execute dispatch, mark delivered/returned/cancelled, upload proof files.
- `ACCOUNTANT` — Read-only when granted `dispatch.view`.

## Endpoints
- `GET /challans/:id/dispatch-summary` — Ordered, dispatched, and pending quantities per item + `dispatchState`.
- `POST /dispatches` — Plan dispatch (`PLANNED`; header `Idempotency-Key`). Warns if planned > pending.
- `GET /dispatches` — `?customerId=&challanId=&status=&mode=&search=&from=&to=&page=&limit=&sort=-createdAt`
- `GET /dispatches/:id`
- `PATCH /dispatches/:id` — Edit `PLANNED` only.
- `POST /dispatches/:id/dispatch` — Atomically reserves quantity in `Challan.dispatchLedger` (optimistic retry up to 3 times).
- `POST /dispatches/:id/deliver` — `{ receivedByName, receivedByMobile? }`
- `POST /dispatches/:id/return` — `{ reason }` (releases quantity back to pending).
- `POST /dispatches/:id/cancel` — `{ reason }` (`PLANNED` only).
- `POST /dispatches/:id/files` — Multipart `file` (`JPEG`, `PNG`, `WEBP`, `PDF`, while `DISPATCHED` or `DELIVERED`).
- `GET /dispatches/:id/files/:fileId/url` — Short-lived HMAC-signed URL.
- `GET /dispatches/files/:id/:fileId?exp=&sig=` — Public HMAC-verified stream.

## Error Codes
- `CHALLAN_NOT_ISSUED` (`409`)
- `QUANTITY_EXCEEDS_PENDING` (`409`)
- `DISPATCH_LOCKED` (`409`)
- `DISPATCH_EXISTS` (`409`)
