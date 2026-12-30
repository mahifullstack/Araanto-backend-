# Module 4.13 — KRA & Employee Performance Management API

## Environment Variables
| Variable | Default | Description |
|---|---|---|
| `EMPLOYEE_CAN_VIEW_OWN_PERFORMANCE` | `false` | Allows `SALES` / `ENGINEER` to view own performance & published reviews |
| `PERFORMANCE_MAX_RANGE_DAYS` | `366` | Maximum period span (days) for performance queries and reviews |

## Permissions
- `performance.view`: View metrics, employee performance list/detail/activity, KRA templates, assignments, and reviews.
- `performance.manage`: Create/update KRA templates, assign targets, create/update/publish/revise performance reviews.
- Granted to `ADMIN` by default (`SUPER_ADMIN` bypasses permission checks).
- Nobody may create, edit, publish, or revise their own review or assign targets to themselves (`403 SELF_APPROVAL_DENIED`).

## Source Modules Read (Read-Only)
- **4.1** Auth (`User`) — deactivated employees remain in past reports
- **4.6** Engineer Assignment (`Complaint.assignment`, `assignmentHistory`)
- **4.10** Sales (`Sale`, `SalesActivity`, `CustomerProfile`)
- **4.12** Attendance (`AttendanceSession`, `RegularisationRequest`)
- **4.16** Tasks (`Complaint.taskType`, `status`, `times.resolvedAt`, `closureHistory`)
- **4.17** Ticket Time (`createdAt`, `times.firstAssignedAt`, `service.startedAt/completedAt`)
- **4.18** Feedback & Closure (`Feedback`, `closureHistory`)

## Metric Keys
| Key | Roles | Unit | Better | Notes |
|---|---|---|---|---|
| `completedTasks` | `ENGINEER` | tasks | HIGHER | Completions in period (reopen cycles counted once) |
| `pendingTasks` | `ENGINEER` | tasks | LOWER | Open jobs as of now (`current`) |
| `overdueTasks` | `ENGINEER` | tasks | LOWER | Open jobs past `scheduledStart` (`current`) |
| `reassignedAway` | `ENGINEER` | events | LOWER | Removed from a job in period |
| `avgResponseHours` | `ENGINEER` | hours | LOWER | Team context: creation to first assignment (`sampleSize` included) |
| `avgServiceHours` | `ENGINEER` | hours | LOWER | Service start to completion (`sampleSize` included) |
| `avgFeedbackRating` | `ENGINEER` | rating | HIGHER | Customer ratings 1–5 (`sampleSize` = rating count) |
| `presentDays` | `SALES`, `ENGINEER` | days | HIGHER | Distinct IST dates with approved attendance |
| `workedHours` | `SALES`, `ENGINEER` | hours | HIGHER | Total approved worked hours |
| `regularisations` | `SALES`, `ENGINEER` | requests | LOWER | Approved regularisation requests |
| `salesCount` | `SALES` | sales | HIGHER | Submitted/reviewed sales by `saleDate` |
| `salesValuePaise` | `SALES` | paise | HIGHER | Total value in paise |
| `newCustomers` | `SALES` | customers | HIGHER | Customers created |
| `salesActivities` | `SALES` | activities | HIGHER | Non-deleted activities logged |

## API Endpoints (`/api/v1`)
### Admin
- `GET /performance/metrics`
- `GET /performance/employees?role=&search=&from=&to=&page=&limit=`
- `GET /performance/employees/:id?from=&to=`
- `GET /performance/employees/:id/activity?from=&to=&type=tasks|feedback|attendance|regularisations|sales|salesActivities|customers&page=&limit=`
- `GET /kra-templates`, `POST /kra-templates`, `PATCH /kra-templates/:id`
- `GET /kra-assignments`, `POST /kra-assignments`
- `GET /performance-reviews`, `POST /performance-reviews`
- `GET /performance-reviews/:id`, `PATCH /performance-reviews/:id`
- `POST /performance-reviews/:id/publish`
- `POST /performance-reviews/:id/revise`

### Employee (`SALES`, `ENGINEER` — only when `EMPLOYEE_CAN_VIEW_OWN_PERFORMANCE=true`)
- `GET /me/performance?from=&to=`
- `GET /me/performance-reviews` (published reviews only)

## Open Client Questions (Pending Approval)
- Exact KRA items per role
- Monthly/quarterly/yearly targets
- Overall scoring/weighting method (weights are stored but **not** combined into a score)
- Official review cycle period
- Whether employees should see their own reviews (`EMPLOYEE_CAN_VIEW_OWN_PERFORMANCE` defaults to `false`)
