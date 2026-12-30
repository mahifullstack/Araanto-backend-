# Module 4.31 — Reports & Management Analytics API

## Environment Variables
| Variable | Default | Description |
|---|---|---|
| `REPORT_MAX_RANGE_DAYS` | `366` | Max IST date range span |
| `REPORT_MAX_EXPORT_ROWS` | `10000` | Max rows per CSV/XLSX export |
| `REPORT_QUERY_TIMEOUT_MS` | `20000` | Query timeout |

## Permissions
- `reports.view`, `reports.export` — granted to `ADMIN` by default (`SUPER_ADMIN` bypasses all).
- Each report **also requires** its source module's permission (e.g. `finance.view` for revenue/collections, `payroll.view` for payroll). `ENGINEER` and `CUSTOMER` have no access.

## Report Catalogue
| Key | Category | Required Source Perm | Date Basis |
|---|---|---|---|
| `customers-summary` | CUSTOMERS | `customer.view` | `User.createdAt` (IST) |
| `tasks-summary` | TASKS | `complaint.view` | `Complaint.createdAt` (IST) |
| `feedback-summary` | TASKS | `feedback.view` | `Feedback.createdAt` (IST) |
| `employee-attendance` | EMPLOYEES | `attendance.view` | `AttendanceSession.workDate` (IST) |
| `payroll-summary` | EMPLOYEES | `payroll.view` | `Payslip.month` |
| `stock-balance` | INVENTORY | `inventory.view` | Current live ledger |
| `repairs-summary` | REPAIRS | `repair.view` | `Repair.createdAt` (IST) |
| `revenue-invoices` | ACCOUNTS | `finance.view` | `Invoice.invoiceDate` (IST) |
| `collections-by-mode` | ACCOUNTS | `finance.view` | `Payment.paymentDate` (IST) |

## API Endpoints (`/api/v1`)
- `GET /reports` — Lists only reports accessible to the caller
- `GET /reports/:key?from=&to=&employeeId=&customerId=&categoryId=&area=&godownId=&status=&includeCancelled=&page=&limit=`
- `GET /reports/:key/export?format=csv|xlsx` (UTF-8 BOM CSV & XLSX, formula-injection neutralised, logged in `ReportExportLog`)
- `GET /dashboard/summary` — Permission-scoped dashboard cards (`safeCard` error isolation)
- `GET /report-exports` (`SUPER_ADMIN` only)

## Open Client Questions
- Whether PDF export is required and official layout
- Priority of additional custom reports
- Which roles should see revenue & payroll figures
