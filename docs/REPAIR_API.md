# Araanto Management System — Module 4.19: Repair & Maintenance Management API

Base URL: `/api/v1`

## Environment Variables
- `REPAIR_PREFIX` (default `REP`)
- `REPAIR_MAX_PHOTOS` (default `10`)
- `REPAIR_PHOTO_MAX_MB` (default `8`)
- `REPAIR_PENDING_DAYS` (default `3`)

## Permissions
- `repair.view` — Read repairs, masters, reports.
- `repair.manage` — Create/update masters, create/edit/assign repairs, create repair challans, close/cancel repairs.
- Assigned staff (`ADMIN`/`ENGINEER`/`SALES`) — View & update progress/materials/movements/status of assigned repairs only.
- `CUSTOMER` — Own repairs (limited fields, no internal data).

## Endpoints
### Admin
- `GET/POST/PATCH /repair-categories`
- `GET/POST/PATCH /repair-locations`
- `POST /repairs`, `GET /repairs`, `GET /repairs/:id`, `PATCH /repairs/:id`
- `PUT /repairs/:id/assignment` — `{ userIds, leadId, currentLocation? }`
- `POST /repairs/:id/status` — `{ to, note?, workDone?, receivedByName?, currentLocation? }`
- `POST /repairs/:id/movements`
- `POST /repairs/:id/challans` — Creates `RETURNABLE` draft challan linked via `links.repairId`.
- `GET /repair-reports/:type` — `pending | by-category | by-location | by-responsible | turnaround | materials`

### Staff (assigned repairs only)
- `GET /staff/repairs`, `GET /staff/repairs/:id`
- `POST /staff/repairs/:id/status`
- `POST /staff/repairs/:id/progress`
- `POST /staff/repairs/:id/materials`
- `PATCH /staff/repairs/:id/materials/:materialId/void`
- `POST /staff/repairs/:id/movements`

### Shared Photos
- `POST /repairs/:id/photos` (multipart `photo`, `stage=BEFORE|AFTER`, EXIF stripped to WEBP)
- `GET /repairs/:id/photos/:photoId/url`
- `GET /repairs/photos/:id/:photoId?exp=&sig=`

### Customer
- `GET /me/repairs`, `GET /me/repairs/:id`

## Error Codes
- `REPAIR_LOCKED` (`409`) — Repair is `CLOSED` or `CANCELLED`.
- `INVALID_STATUS_CHANGE` (`409`)
- `LINK_CUSTOMER_MISMATCH` (`409`)
