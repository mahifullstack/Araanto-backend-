# Araanto Management System — Sales Management API (Module 4.10)

Base URL: `/api/v1` (uses the standard Module 4.1 envelope).

## Permissions
- `sales.view` — view all non-draft sales and summary reports (`ACCOUNTANT` sees `SUBMITTED` and `REVIEWED` only).
- `sales.manage` — review, return, cancel submitted/reviewed sales, create sales for any customer.
- `SALES` — create, edit, submit, cancel draft/returned, and view only their own sales & activities.

## Sales Entries (`/api/v1/sales`)
- `POST /api/v1/sales` (optional header `Idempotency-Key`)
  - Body: `{ customerId, salesPersonId?, enquiryId?, saleDate?, items: [{ productId?, itemName?, description?, quantity, ratePaise, discountPaise? }], remarks? }`
  - All totals are server-computed in integer **paise** (`lineTotalPaise = round(quantity * ratePaise) - discountPaise`).
- `GET /api/v1/sales?status=&customerId=&salesPersonId=&search=&from=&to=&page=1&limit=20&sort=-saleDate`
- `GET /api/v1/sales/:id`
- `PATCH /api/v1/sales/:id` (`DRAFT` and `RETURNED` only; else `409 SALE_LOCKED`)
- `POST /api/v1/sales/:id/submit` (owner; converts linked `CONTACTED` enquiry to `CONVERTED`)
- `POST /api/v1/sales/:id/review` (`sales.manage`)
- `POST /api/v1/sales/:id/return` (`sales.manage`, `{ reason }`)
- `POST /api/v1/sales/:id/cancel` (`{ reason? }`; reason required for `SUBMITTED`/`REVIEWED`)

## Sales Activities & Follow-ups (`/api/v1/sales-activities`)
- `POST /api/v1/sales-activities` — `{ customerId?, enquiryId?, saleId?, type, notes, activityAt?, nextFollowUpAt? }`
- `GET /api/v1/sales-activities?customerId=&enquiryId=&type=&salesPersonId=&from=&to=&page=1&limit=20`
- `GET /api/v1/sales-activities/follow-ups?due=today|overdue|upcoming` (IST day bounds)
- `PATCH /api/v1/sales-activities/:id` (owner within 24 hours)
- `PATCH /api/v1/sales-activities/:id/follow-up-done`
- `DELETE /api/v1/sales-activities/:id` (soft delete, owner within 24 hours)

## Reports (`/api/v1/sales-reports`)
- `GET /api/v1/sales-reports/summary?from=&to=&salesPersonId=`
  - Value totals count **only** `SUBMITTED` and `REVIEWED` sales.

## Error Codes
Reuses Module 4.1/4.2 codes plus `SALE_LOCKED` (`409`).
