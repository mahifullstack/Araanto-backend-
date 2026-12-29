# Araanto Management System — Module 4.21: Inventory & Stock Management API

Base URL: `/api/v1`

> **Database Requirement:** MongoDB multi-document transactions are used by `stock.service.js` via `utils/transaction.js`. MongoDB must run as a replica set (single-node replica set is sufficient; MongoDB Atlas supports transactions natively).

## Environment Variables
- `ALLOW_NEGATIVE_STOCK` (default `false`)
- `ITEM_FILE_MAX_MB` (default `5`)

## Permissions
- `inventory.view` — Read masters, items, balances, movements, alerts, reports.
- `inventory.manage` — Create/update masters, items, opening, inward, outward, transfers.
- `inventory.adjust` — Stock adjustments and movement reversals.
- `ENGINEER` — Own stock balance only (`GET /engineer/stock`), without purchase rates.

## Endpoints
- `GET/POST/PATCH /inventory-categories`, `/godowns`, `/suppliers`, `/items`
- `POST /stock/opening` (header `Idempotency-Key`)
- `POST /stock/inward` (header `Idempotency-Key`)
- `POST /stock/outward` (header `Idempotency-Key`)
- `POST /stock/transfers` (header `Idempotency-Key`)
- `POST /stock/adjustments` (header `Idempotency-Key`, `inventory.adjust`)
- `POST /stock/movements/:id/reverse` (`{ reason }`, `inventory.adjust`)
- `GET /stock/balances`, `GET /stock/movements`, `GET /stock/alerts`
- `GET /inventory-reports/:type` (`current-stock | stock-value | inward | outward | engineer-balance | history`)
- `GET /engineer/stock`

## Ledger Integrity Check
```bash
node scripts/check-stock-ledger.js
```

## Error Codes
- `INSUFFICIENT_STOCK` (`409`)
- `STOCK_EXISTS` (`409`)
- `OPENING_ALREADY_SET` (`409`)
