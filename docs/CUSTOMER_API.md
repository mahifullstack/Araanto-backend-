# Araanto Management System — Customer Management API (Module 4.3)

Base URL: `/api/v1` (uses the standard Module 4.1 envelope).

## Permissions
- `customer.view` — view all customers and summary (read-only for `ACCOUNTANT` when granted).
- `customer.manage` — create/edit all customers, set `customerType`, change `mobile`, change `status`.
- `SALES` — create customers; view and edit **only** customers they created (`createdBy = self`).
- `CUSTOMER` — own profile only via `/me/customer-profile`.

## Staff Endpoints (`/api/v1/customers`)

### `POST /api/v1/customers`
Creates a `User` (`role: CUSTOMER`, no password) + `CustomerProfile` (`source: SALES | ADMIN`).
Request:
```json
{
  "name": "Apex Water Corp",
  "mobile": "9876543210",
  "companyName": "Apex Water Corp",
  "contactPerson": "Ramesh Shah",
  "alternateMobile": "9876543211",
  "email": "apex@example.com",
  "address": {
    "line1": "12 SG Highway",
    "area": "Bodakdev",
    "city": "Ahmedabad",
    "state": "Gujarat",
    "pincode": "380054"
  },
  "gstNumber": "24AAAAA0000A1Z5",
  "notes": "Internal note"
}
```
Response `201`: `{ success: true, message, data: { customer } }`.

### `GET /api/v1/customers`
Query params: `search`, `customerType` (`NEW | REGISTERED | UNCLASSIFIED`), `source` (`SALES | SELF | ADMIN`), `status` (`ACTIVE | INACTIVE`), `city`, `createdBy`, `from`, `to`, `page`, `limit` (max 100), `sort` (`name | -createdAt`).

### `GET /api/v1/customers/summary`
Returns counts by `customerType`, `source`, and `status` within the caller's scope.

### `GET /api/v1/customers/:id`
`:id` is `User._id`. Out-of-scope records return `404 NOT_FOUND`.

### `PATCH /api/v1/customers/:id`
Updates `name`, `companyName`, `contactPerson`, `alternateMobile`, `email`, `address`, `gstNumber`, `notes`.

### `PATCH /api/v1/customers/:id/type` (`customer.manage` only)
Body: `{ "customerType": "NEW" | "REGISTERED" | null }`.

### `PATCH /api/v1/customers/:id/mobile` (`customer.manage` only)
Body: `{ "mobile": "9876543299" }`. Revokes all customer sessions and logs `MOBILE_CHANGED`.

### `PATCH /api/v1/customers/:id/status` (`customer.manage` only)
Body: `{ "status": "ACTIVE" | "INACTIVE" }`. Deactivation revokes all customer sessions immediately.

### `GET /api/v1/customers/:id/history?section=registration|activity|enquiries&page=1&limit=20`
Built sections: `registration`, `activity`, `enquiries` (`available: true`).
Reserved sections: `sales`, `complaints`, `service`, `challans`, `documents`, `payments` (`available: false`, `items: []`).

## Customer Self Endpoints
- `GET /api/v1/me/customer-profile` — never includes `notes`, `customerType`, or `createdBy`.
- `PATCH /api/v1/me/customer-profile` — updates `name`, `companyName`, `contactPerson`, `alternateMobile`, `email`, `address`, `gstNumber`.

## Backfill Script
```bash
node scripts/backfill-customer-profiles.js
```
Idempotently creates missing `CustomerProfile` documents and grants new Module 4.2/4.3 permissions to existing `ADMIN` users.
