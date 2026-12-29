# Araanto Management System — Complaint Management API (Module 4.4)

Base URL: `/api/v1` (uses the standard Module 4.1 envelope).

## Permissions
- `complaint.view` — list/view complaints and summary (`SUPER_ADMIN`, `ADMIN`).
- `complaint.manage` — review, change priority, add internal notes, cancel complaints.
- `CUSTOMER` — create and view **only** their own complaints via `/me/complaints`.
- `SALES`, `ENGINEER`, `ACCOUNTANT` — no access (`403 FORBIDDEN`).

## Customer Endpoints (`/api/v1/me/complaints`)
- `POST /api/v1/me/complaints` (`multipart/form-data`: `title?`, `description?`, `location` JSON string, `photos[]`, `audios[]`, `videos[]`; optional `Idempotency-Key` header)
  - Requires `description` (>= 10 chars) OR at least one `audio`/`video`.
  - Daily limit: `COMPLAINT_MAX_PER_DAY` (IST boundary).
  - Never returns `priority`, `queuePosition`, or internal notes.
- `GET /api/v1/me/complaints?status=&page=1&limit=20`
- `GET /api/v1/me/complaints/locations` — distinct recent locations for `PREVIOUS`
- `GET /api/v1/me/complaints/:id`
- `POST /api/v1/me/complaints/:id/attachments` (`NEW` status only; else `409 COMPLAINT_LOCKED`)
- `PATCH /api/v1/me/complaints/:id/location` (`NEW` status only; else `409 COMPLAINT_LOCKED`)
- `POST /api/v1/me/complaints/:id/cancel` (`{ reason? }`, `NEW` status only)

## Staff Endpoints (`/api/v1/complaints`)
- `GET /api/v1/complaints?status=&priority=&customerId=&search=&from=&to=&page=1&limit=20&sort=queue|-createdAt`
  - Default `queue` sorts `priorityRank DESC, createdAt ASC, _id ASC` (FIFO within priority) and computes `queuePosition`.
- `GET /api/v1/complaints/summary` — counts by `status` and `priority`
- `GET /api/v1/complaints/:id` — includes all activities (staff-only + customer-visible)
- `PATCH /api/v1/complaints/:id/review` (`NEW -> UNDER_REVIEW`, `complaint.manage`)
- `PATCH /api/v1/complaints/:id/priority` (`{ priority: "NORMAL"|"HIGH"|"URGENT", reason }`, `complaint.manage`)
- `POST /api/v1/complaints/:id/notes` (`{ note }`, internal only, `complaint.manage`)
- `POST /api/v1/complaints/:id/cancel` (`{ reason }`, `complaint.manage`)

## Private Media Attachments (`/api/v1/attachments`)
- `GET /api/v1/attachments/:complaintId/:attachmentId/url` — authenticated, checks ownership/staff access, returns short-lived HMAC-signed stream URL.
- `GET /api/v1/attachments/stream/:complaintId/:attachmentId?exp=&sig=` — verifies HMAC signature & expiry, supports HTTP `Range` (`206 Partial Content`), sets `nosniff` and `Cross-Origin-Resource-Policy: cross-origin`.

## Error Codes
Reuses Module 4.1/4.2 codes plus `ATTACHMENT_LIMIT_REACHED` (`409`), `COMPLAINT_LOCKED` (`409`), and `MEDIA_LINK_INVALID` (`403`).
