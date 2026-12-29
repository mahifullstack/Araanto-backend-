# Araanto Management System — Module 4.22: Accounting & Financial Management API

Base URL: `/api/v1`

> **Database Requirement:** MongoDB replica set required for multi-document transactions (`utils/transaction.js`).
> **Money Format:** All monetary values are integer **paise** (₹1 = 100 paise).

## Environment Variables
- `INVOICE_PREFIX_PAKKA` (default `INV`)
- `INVOICE_PREFIX_KACHA` (default `KB`)
- `RECEIPT_PREFIX` (default `RCT`)
- `FINANCE_FILE_MAX_MB` (default `10`)

## Permissions
- `finance.view` — Read invoices, credit notes, payments, ledgers, financial reports.
- `finance.manage` — Create/edit/issue invoices, credit notes, payments, allocations, opening balances, adjustments, challan charges.
- `finance.cancel` — Cancel issued invoices, reverse payments.
- `CUSTOMER` — Own released invoices & balance (`/me/invoices`, `/me/balance`).

## Endpoints
- `POST/GET /invoices`, `GET/PATCH /invoices/:id`
- `POST /invoices/:id/issue`, `POST /invoices/:id/cancel`, `PATCH /invoices/:id/release`
- `POST /invoices/:id/credit-notes`, `GET /credit-notes`
- `POST/GET /payments`, `GET /payments/:id`, `POST /payments/:id/allocate`, `POST /payments/:id/reverse`
- `GET /customers/:id/ledger`, `POST /customers/:id/ledger/opening`, `POST /customers/:id/ledger/adjustments`
- `PUT /challans/:id/charge` — `{ chargeable, valuePaise }`
- `GET /financial-reports/:type` — `revenue | receivables | collections | kacha-pakka | ledger-summary`
- `GET /me/invoices`, `GET /me/invoices/:id`, `GET /me/balance`

## Error Codes
- `INVOICE_LOCKED` (`409`)
- `AMOUNT_EXCEEDS_BALANCE` (`409`)
- `OPENING_ALREADY_SET` (`409`)
- `HAS_ACTIVE_PAYMENTS` (`409`)
