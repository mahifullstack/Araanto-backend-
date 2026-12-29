# Araanto Management System — Module 4.23: Billing Management & External Sync API

Base URL: `/api/v1`

## Environment Variables
- `BILLING_ADAPTER` (`file` | `mock` — `mock` is blocked in production)
- `BILLING_SYNC_DIRECTION` (`PULL` | `PUSH` | `BOTH`)
- `BILLING_SYNC_ENABLED` (`false`)
- `BILLING_SYNC_INTERVAL_MINUTES` (`30`)
- `BILLING_IMPORT_MAX_MB` (`10`)
- `BILLING_IMPORT_MAX_ROWS` (`5000`)

## Permissions
- `billing.sync.view`
- `billing.sync.manage`

## Endpoints
- `GET /billing-sync/status`
- `POST /billing-sync/test`
- `GET /billing-sync/templates/:entity` (`INVOICE` | `PAYMENT`, `?format=csv|xlsx`)
- `POST /billing-sync/import` (multipart `file`, `entity`) -> returns `PREVIEW`
- `POST /billing-sync/import/:runId/confirm`
- `GET /billing-sync/export?entity=&format=csv|xlsx`
- `GET /billing-sync/runs`
- `GET /billing-sync/runs/:id/records?action=`
- `GET /billing-sync/unmatched`
- `POST /billing-sync/unmatched/:recordId/map` — `{ customerId }`
- `POST /billing-sync/conflicts/:recordId/resolve` — `{ decision, reason }`
- `POST /billing-sync/outbox/:id/retry`

## How to Add a Real Billing Software Adapter
1. Collect the software name, version, API docs, sandbox credentials, sync direction, field mapping, and sync frequency.
2. Create `services/billing/adapters/<name>.adapter.js` extending `BaseBillingAdapter`.
3. Implement `testConnection`, `fetchInvoices`, `fetchPayments`, `pushInvoice`, and `pushPayment` using HTTPS only with timeouts and env-based credentials.
4. Register the adapter in `services/billing/adapters/index.js`.
5. Add contract tests and validate on a sandbox/copy before enabling in production.
