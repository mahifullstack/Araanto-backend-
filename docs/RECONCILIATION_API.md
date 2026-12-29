# Araanto Management System — Module 4.20: Office & Engineer Challans + Reconciliation API

Base URL: `/api/v1`

## Environment Variables
- `ENGINEER_CHALLAN_PREFIX` (default `ECH`)

## Permissions
- `reconciliation.view` — View office challan reconciliations, engineer challans, and balances.
- `reconciliation.approve` — Assign material holder, approve/reject engineer challans, close with balance.
- `challan.amount` — Set/update internal amount (integer paise) on office challans.

## Endpoints
### Engineer
- `GET /engineer/office-challans?complaintId=&pending=true`
- `GET /engineer/office-challans/:id`
- `POST /engineer/challans` (header `Idempotency-Key`)
- `GET /engineer/challans`, `GET /engineer/challans/:id`, `PATCH /engineer/challans/:id`
- `POST /engineer/challans/:id/submit`
- `GET /engineer/material-balance`

### Office
- `PUT /challans/:id/material-holder`
- `GET /challans/:id/reconciliation`
- `POST /challans/:id/reconciliation/close` — `{ reason }`
- `PUT /challans/:id/amount` — `{ valuePaise, note? }`
- `GET /engineer-challans`, `GET /engineer-challans/:id`
- `POST /engineer-challans/:id/approve` — `{ additionalDecisions[], remarks? }`
- `POST /engineer-challans/:id/reject` — `{ remarks }`
- `GET /reconciliations?status=&engineerId=&page=&limit=`
- `GET /reconciliations/engineer-balances`

## Error Codes
- `QUANTITY_EXCEEDS_ISSUED` (`409`)
- `RECONCILIATION_CLOSED` (`409`)
- `SERIAL_NOT_VALID` (`409`)
