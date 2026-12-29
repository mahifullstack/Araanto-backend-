# Araanto Management System — Module 4.7: Challan Management API

Base URL: `/api/v1`

## Environment Variables
- `CHALLAN_PREFIX` (default `CH`)
- `COMPANY_NAME` (default `Araanto International`)
- `COMPANY_ADDRESS`
- `COMPANY_PHONE`
- `CHALLAN_FILE_MAX_MB` (default `8`)

## Permissions
- `challan.view` — Read challans, download PDF, view signed copy URLs.
- `challan.manage` — Create/edit DRAFT, issue, cancel, create replacement, release to customer, upload files.
- `ACCOUNTANT` — Read-only when granted `challan.view`.
- `CUSTOMER` — Own `ISSUED` challans with `releasedToCustomer: true`.

## Endpoints

### Admin (`challan.view` / `challan.manage`)
- `POST /challans` — Create `DRAFT` (supports `Idempotency-Key` header).
- `GET /challans` — `?customerId=&status=&transactionType=&search=&from=&to=&page=&limit=&sort=-challanDate`
- `GET /challans/:id`
- `PATCH /challans/:id` — Edit `DRAFT` only.
- `POST /challans/:id/issue` — Atomically claims `DRAFT` and assigns `<PREFIX>-<FY>-<4 digits>`.
- `POST /challans/:id/cancel` — `{ reason }` (keeps number, removes release).
- `POST /challans/:id/replacement` — Creates `DRAFT` copy from a `CANCELLED` challan.
- `PATCH /challans/:id/release` — `{ releasedToCustomer }` (`ISSUED` only).
- `GET /challans/:id/pdf` — A4 Delivery Challan PDF (`DRAFT` / `CANCELLED` watermark).
- `POST /challans/:id/files` — Multipart `file` (`PDF`, `JPEG`, `PNG`, `WEBP` verified by magic bytes).
- `GET /challans/:id/files/:fileId/url` — Short-lived HMAC-signed URL.
- `GET /challans/files/:id/:fileId?exp=&sig=` — Public HMAC-verified file stream.

### Customer
- `GET /me/challans`
- `GET /me/challans/:id`
- `GET /me/challans/:id/pdf`

## Error Codes
- `CHALLAN_LOCKED` (`409`) — Editing or issuing a non-`DRAFT` challan.
- `LINK_CUSTOMER_MISMATCH` (`409`) — Linked sale/complaint/asset belongs to a different customer.
