# Araanto Management System — Location Management API (Module 4.5)

Base URL: `/api/v1` (uses the standard Module 4.1 envelope).

## Customer Endpoints (`/api/v1/me/locations`)
- `GET /api/v1/me/locations` — active saved locations (default first, then `lastUsedAt` desc) with computed `mapUrl`.
- `POST /api/v1/me/locations` — `{ label?, addressText?, landmark?, area?, city?, state?, pincode?, latitude?, longitude?, accuracy?, source?, isDefault? }`.
  - Duplicate check: coordinates within `LOCATION_DUPLICATE_METERS` or matching normalized `addressText + pincode` return existing location (`200`).
  - Rejects `(0, 0)` and single coordinate.
  - Limit: `MAX_SAVED_LOCATIONS` (`409 LOCATION_LIMIT_REACHED`).
- `PATCH /api/v1/me/locations/:id` — updates saved location without altering old complaint snapshots.
- `PATCH /api/v1/me/locations/:id/default` — atomically sets default (unique per customer).
- `DELETE /api/v1/me/locations/:id` — soft delete (`isActive: false`, `isDefault: false`).

## Staff Endpoints (`/api/v1/customers/:customerId/locations`)
- `GET /api/v1/customers/:customerId/locations` (`customer.manage` or owning `SALES`)
- `POST /api/v1/customers/:customerId/locations` (`customer.manage` or owning `SALES`)
- `PATCH /api/v1/customers/:customerId/locations/:id` (`customer.manage`)
- `DELETE /api/v1/customers/:customerId/locations/:id` (`customer.manage`, soft delete)

## Complaint Integration (Module 4.4)
- `POST /api/v1/me/complaints` and `PATCH /api/v1/me/complaints/:id/location` now accept:
  - `type: "PREVIOUS"` with **exactly one** of `savedLocationId` or `previousComplaintId`
  - `saveLocation: true` on `CURRENT` / `MANUAL` (returns `locationSaved: true|false`; never blocks a complaint if address book is full)
- `GET /api/v1/me/complaints/locations` returns `{ saved: [...], recent: [...] }`.

## Backfill Script
```bash
node scripts/backfill-locations.js
```
Idempotently creates saved locations from existing complaints, skipping duplicates and never modifying complaints.
