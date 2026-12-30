# Module 4.24 — HRM & Payroll Management API

## Environment Variables
| Variable | Default | Description |
|---|---|---|
| `EMPLOYEE_ID_PREFIX` | `EMP` | Prefix for employee codes (`EMP-000001`) |
| `PAYSLIP_ENABLED` | `true` | Enable/disable payslip PDF generation |
| `COMPANY_NAME` | `Araanto International` | Reused on payslip PDF |
| `COMPANY_ADDRESS` | *(empty)* | Reused on payslip PDF |

## Permissions
- `hr.view`, `hr.manage` — granted to `ADMIN` by default (`SUPER_ADMIN` bypasses all).
- `payroll.view`, `payroll.manage`, `payroll.finalize` — granted **only** explicitly by `SUPER_ADMIN` to `ADMIN` / `ACCOUNTANT`.
- Employees: read own profile & download own published payslips.
- No one can edit their own salary structure.

## Proration Bases (Pure Functions in `services/payrollCalculator.service.js`)
- `CALENDAR_DAYS`: `payable / calendarDaysInMonth`
- `WORKING_DAYS`: `payable / workingDaysInMonth` (weekly offs and holidays are not added again)
- `FIXED_30`: `min(30, payable) / 30`
- All money is integer paise; rounded once per line and rounded to `roundingPaise` at net.

## API Endpoints (`/api/v1`)
### HR Masters & Employees
- `GET/POST/PATCH /employees`, `GET /employees/:id`, `GET /employees/:id/attendance-summary?month=YYYY-MM`
- `GET/POST/PATCH /departments`, `/designations`, `/shifts`, `/holidays`
- `GET/POST /leave-records`, `POST /leave-records/:id/void`

### Payroll & Payslips
- `GET/POST /payroll/policies`
- `GET/POST /employees/:id/salary-structures`
- `GET/POST /payroll/runs`, `GET /payroll/runs/:id`
- `POST /payroll/runs/:id/calculate`, `/submit-review`, `/finalize`, `/reopen` (`SUPER_ADMIN` only when no payslip is `PAID`)
- `GET /payroll/runs/:id/payslips`
- `GET /payroll/runs/:id/export` (CSV, formula-injection neutralised)
- `POST /payslips/:id/adjustments`, `PATCH /payslips/:id/payment`, `GET /payslips/:id/pdf`

### Employee Self Endpoints
- `GET /me/employee-profile`
- `GET /me/payslips` (published only)
- `GET /me/payslips/:id/pdf` (own published only)

## Open Questions for Client Confirmation
- Salary components & structure
- Official proration basis (`CALENDAR_DAYS` / `WORKING_DAYS` / `FIXED_30`)
- Leave policy
- Overtime & late-mark deduction rules
- Statutory deductions (PF, ESI, PT, TDS — confirm with accountant)
- Approval hierarchy
- Official payslip PDF format
