# Araanto Management System — Module 4.9: Document & Bill Management API

Base URL: `/api/v1`

## Environment Variables
- `DOCUMENT_MAX_MB` (default `10`)
- `DOCUMENT_MAX_PER_UPLOAD` (default `5`)
- `MEDIA_URL_SECRET`, `MEDIA_URL_EXPIRY_SECONDS` (reused)

## Permissions
- `document.view` — Read documents and signed URLs.
- `document.manage` — Upload, update, toggle visibility, replace, archive, restore.
- `ACCOUNTANT` — Limited to `BILL` and `CHALLAN` categories when granted.
- `CUSTOMER` — Own `ACTIVE` documents with `visibleToCustomer: true`.

## Endpoints
### Staff
- `POST /documents` — Multipart (`files[]`, `customerId`, `category`, `title`, `referenceNo?`, `documentDate?`, `links?`, `visibleToCustomer?`, `allowDuplicate?`)
- `GET /documents` — `?customerId=&category=&status=&visible=&search=&from=&to=&page=&limit=&sort=`
- `GET /documents/:id`
- `PATCH /documents/:id`
- `PATCH /documents/:id/visibility` — `{ visibleToCustomer }`
- `POST /documents/:id/replace` — Multipart (`file`, `reason`)
- `POST /documents/:id/archive` — `{ reason }`
- `POST /documents/:id/restore`
- `GET /documents/:id/url?version=current|1|2`
- `GET /documents/stream/:id?version=&aud=&exp=&sig=` — Re-checks visibility & status on every request.

### Customer
- `GET /me/documents`, `GET /me/documents/:id`, `GET /me/documents/:id/url`

## Error Codes
- `DOCUMENT_ARCHIVED` (`409`)
- `DUPLICATE_RESOURCE` (`409`) — Same SHA-256 for same customer
- `UNSUPPORTED_FILE_TYPE` (`415`)
- `MEDIA_LINK_INVALID` (`403`)
