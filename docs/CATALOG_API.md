# Araanto Management System — Website & Product Display API (Module 4.2)

Base URL: `/api/v1` (uses the standard Module 4.1 success/error envelope).

## Public Catalog Endpoints

### `GET /api/v1/catalog/categories`
Returns active categories sorted by `sortOrder` and `name`.

### `GET /api/v1/catalog/products?category=slug&search=&page=1&limit=12&sort=sortOrder`
- Only `PUBLISHED` products in `ACTIVE` categories.
- `limit`: default `12`, max `50`.
- `sort`: `sortOrder | name | -createdAt`.
- `price` is returned **only** when `showPrice === true`.

### `GET /api/v1/catalog/products/:slug`
Returns a single published product in an active category, or `404 NOT_FOUND`.

### `POST /api/v1/catalog/enquiries`
Optional `Authorization: Bearer <token>` (invalid/expired token returns `401`).
- Rate limited by `ENQUIRY_MAX_PER_HOUR` per IP.
- `website` is a honeypot field (returns `201` without saving).
- Same `mobile` + `productId` within `ENQUIRY_DUPLICATE_WINDOW_MINUTES` returns the existing `enquiryNo`.
- `message` is required when `productId` is omitted.

Request:
```json
{
  "productId": "65f1...",
  "name": "Amit Patel",
  "mobile": "9876543210",
  "email": "amit@example.com",
  "city": "Ahmedabad",
  "message": "Please share quotation",
  "quantity": 2
}
```
Response `201`:
```json
{
  "success": true,
  "message": "Enquiry submitted successfully",
  "data": { "enquiryNo": "ENQ-000001" }
}
```

## Category Management (`catalog.manage`)
- `POST /api/v1/categories` — `{ name, description?, sortOrder? }`
- `GET /api/v1/categories` — all categories (active and inactive)
- `PATCH /api/v1/categories/:id` — `{ name?, description?, sortOrder?, isActive? }`

## Product Management (`catalog.manage`)
- `POST /api/v1/products` — `{ name, categoryId, shortDescription?, description?, brand?, model?, specifications?, price?, showPrice?, sortOrder? }`
- `GET /api/v1/products?status=&categoryId=&search=&page=1&limit=20`
- `GET /api/v1/products/:id`
- `PATCH /api/v1/products/:id` — slug stays unchanged after publishing
- `PATCH /api/v1/products/:id/status` — `{ status: "DRAFT" | "PUBLISHED" | "INACTIVE" }` (requires active category and >= 1 image to publish)
- `POST /api/v1/products/:id/images` — `multipart/form-data`, field `images` (JPEG/PNG/WEBP verified with `sharp`, resized to WEBP <= 1600px + 400px thumb)
- `PATCH /api/v1/products/:id/images/:imageId` — `{ alt?, sortOrder?, isPrimary? }`
- `DELETE /api/v1/products/:id/images/:imageId`

Images are served from `/uploads/products/...` with `Cross-Origin-Resource-Policy: cross-origin`.

## Enquiry Management
- `GET /api/v1/enquiries?status=&assignedTo=&search=&from=&to=&page=1&limit=20` (`enquiry.manage` sees all; `SALES` sees assigned only)
- `GET /api/v1/enquiries/:id` (`SALES` gets `404` for enquiries assigned to others)
- `PATCH /api/v1/enquiries/:id/assign` (`enquiry.manage` only) — `{ assignedTo: "<active SALES userId>" }`
- `PATCH /api/v1/enquiries/:id/status` — `{ status, note? }`
  - Allowed transitions: `NEW -> CONTACTED | CLOSED`, `CONTACTED -> CONVERTED | CLOSED` (`CONVERTED` and `CLOSED` are final)

## Module 4.2 Error Codes
- `FILE_TOO_LARGE` (`413`)
- `UNSUPPORTED_FILE_TYPE` (`415`)
- `IMAGE_LIMIT_REACHED` (`409`)
- `INVALID_STATUS_CHANGE` (`409`)
