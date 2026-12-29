# Araanto Management System — Module 4.18: Ticket Closure, Asset Control & Customer Feedback API

Base URL: `/api/v1`

All responses follow the standard Module 4.1 envelope (`{ success, message, data, meta?, requestId }`).

## Environment Variables
- `CUSTOMER_CLOSE_ENABLED` (default `true`): Controls whether customers may close eligible `COMPLETED` tickets.
- `CUSTOMER_REOPEN_ENABLED` (default `false`): Controls whether customers may reopen tickets within `REOPEN_WINDOW_DAYS`.
- `REOPEN_WINDOW_DAYS` (default `7`): Days from `resolvedAt` within which a customer can reopen (when enabled).

## Permissions
- `ticket.close` — Admin ticket close, reopen, closure-control flag, pending-closure list, closure history, Google Review URL setting.
- `feedback.view` — Admin feedback list and summary reports.
- `ENGINEER` never closes tickets and never views feedback in this module.

## Endpoints

### Customer
- `POST /me/complaints/:id/close` — `{ remarks? }` (only when `COMPLETED`, `adminClosureRequired=false`, no `assetId`, `CUSTOMER_CLOSE_ENABLED=true`)
- `POST /me/complaints/:id/reopen` — `{ reason }` (only when `CUSTOMER_REOPEN_ENABLED=true` and within `REOPEN_WINDOW_DAYS`)
- `POST /me/complaints/:id/feedback` — `{ rating: 1..5, remarks? }` (once per ticket cycle; returns `googleReviewUrl` regardless of rating)
- `GET /me/complaints/:id/feedback`

### Admin (`ticket.close` / `feedback.view`)
- `POST /tickets/:id/close` — `{ remarks }` (required, status must be `COMPLETED`)
- `POST /tickets/:id/reopen` — `{ reason }` (`COMPLETED` or `CLOSED`; archives cycle into `closureHistory`, increments `cycle`)
- `PATCH /tickets/:id/closure-control` — `{ adminClosureRequired }` (only before `CLOSED`)
- `GET /tickets/pending-closure` — `?page=&limit=`
- `GET /tickets/:id/closure-history`
- `GET /feedback` — `?customerId=&engineerId=&categoryId=&rating=&from=&to=&page=&limit=`
- `GET /feedback/summary` — `?from=&to=` (count, average, perRating, byEngineer, byCategory, reviewLinkSharedCount)
- `GET /settings/google-review-url`
- `PUT /settings/google-review-url` — `{ url }` (`https` only; hosts: `g.page`, `google.com`, `www.google.com`, `maps.app.goo.gl`, `search.google.com`)

### Engineer (assigned tickets only, after completion)
- `GET /engineer/jobs/:id/review-link`
- `POST /engineer/jobs/:id/review-link/shared`

## Error Codes
- `ADMIN_CLOSURE_REQUIRED` (`403`)
- `REOPEN_WINDOW_EXPIRED` (`409`)
- `REVIEW_LINK_NOT_CONFIGURED` (`409`)
- `DUPLICATE_RESOURCE` (`409`)
- `FEATURE_DISABLED` (`403`)
- `INVALID_STATUS_CHANGE` (`409`)
