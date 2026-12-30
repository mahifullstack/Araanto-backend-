# Module 4.27 — Master Data & Category Management API

## Audit Summary (Existing Models Reused via Adapters)
- `PRODUCT_CATEGORY` → `models/ProductCategory.js` (4.2)
- `SERVICE_CATEGORY` → `models/ServiceCategory.js` (4.16)
- `REPAIR_CATEGORY` → `models/RepairCategory.js` (4.19)
- `INVENTORY_CATEGORY` → `models/InventoryCategory.js` (4.21)
- `ASSET_CATEGORY` → `models/AssetCategory.js` (4.28)
- `DEPARTMENT` → `models/Department.js` (4.24)
- `DESIGNATION` → `models/Designation.js` (4.24)

## New Types Stored in `MasterValue`
- `TASK_TYPE`, `AREA` (supports 1-level `parentId`), `UNIT`, `REMINDER_TYPE`, `PAYMENT_MODE`, `CHALLAN_TYPE`, `TICKET_STATUS_LABEL`.
- Seed script: `node scripts/seed-master-data.js --dry-run` (idempotent, seeds only system codes already defined in code).

## Permissions
- `master.view`, `master.manage` — granted to `ADMIN` by default (`SUPER_ADMIN` bypasses all).
- Staff: `GET /lookups` returns active options for all types.
- `CUSTOMER`: `GET /lookups` returns **public** types only (`PRODUCT_CATEGORY`, `SERVICE_CATEGORY`, `TICKET_STATUS_LABEL`).

## API Endpoints (`/api/v1`)
- `GET /lookups?types=A,B&areaId=&locationId=` (`ETag` / `304`)
- `GET /master-types`
- `GET /master-data/:type`, `POST /master-data/:type`
- `PATCH /master-data/:type/:id`, `PATCH /master-data/:type/:id/status`
- `DELETE /master-data/:type/:id` (protected if `isSystem`, no usage registry, or in use → `409`)
- `GET /master-data/:type/:id/usage`, `GET /master-data/:type/:id/history`
- `GET /category-mappings/:sourceType/:categoryId`, `PUT /category-mappings/:sourceType/:categoryId`

## Open Client Questions
- Final approved category & area lists
- Which types Admin may freely add/edit
- Whether category-to-area mapping should hard-block saving (currently guides selection only)
- Who may manage master data
