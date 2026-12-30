# Module 4.12 — Attendance Management API

## Environment Variables
| Variable | Default | Description |
|---|---|---|
| `ATTENDANCE_ROLES` | `SALES,ENGINEER` | Roles allowed to clock in/out and request regularisation |
| `ATTENDANCE_APPROVAL_ROLES` | `SALES` | Roles whose clock-in/out punches start in `PENDING` approval |
| `MAX_SESSION_HOURS` | `16` | Maximum open session duration before auto-marking `INCOMPLETE` |
| `REGULARISATION_MAX_DAYS_BACK` | `7` | Maximum days back an employee can submit regularisation |

## Permissions
- `attendance.view`: View all attendance sessions, live presence, pending approvals, summaries, regularisations, office locations, CSV export.
- `attendance.approve`: Approve/reject IN/OUT punches, decide regularisation requests, manage office locations.
- Granted to `ADMIN` by default (`SUPER_ADMIN` bypasses permission checks).

## Employee Endpoints (`SALES`, `ENGINEER`)
- `GET /api/v1/me/attendance/today` — Today's sessions & open session status
- `POST /api/v1/me/attendance/clock-in` — Clock in (supports `clientRequestId` idempotency and optional 4.11 duty link when consented)
- `POST /api/v1/me/attendance/clock-out` — Clock out (computes `workedMinutes`)
- `GET /api/v1/me/attendance` — Paginated own attendance history
- `GET /api/v1/me/attendance/summary?from=YYYY-MM-DD&to=YYYY-MM-DD` — Working hours summary
- `POST /api/v1/me/regularisations` — Submit regularisation request
- `GET /api/v1/me/regularisations` — List own regularisation requests
- `POST /api/v1/me/regularisations/:id/cancel` — Cancel pending request

## Admin Endpoints (`SUPER_ADMIN`, `ADMIN`)
- `GET /api/v1/attendance` — List attendance sessions with filters (`userId`, `role`, `state`, `presence`, `approvalStatus`, `date`, `from`, `to`)
- `GET /api/v1/attendance/presence?date=YYYY-MM-DD` — Live office/field/unknown presence summary
- `GET /api/v1/attendance/pending-approvals` — Sessions with `PENDING` IN/OUT approvals
- `GET /api/v1/attendance/export` — CSV export (formula-injection neutralised)
- `GET /api/v1/attendance/users/:userId/summary?from=&to=` — Employee working hours summary
- `GET /api/v1/attendance/:id` — Detailed session view with audit trail
- `POST /api/v1/attendance/:id/approve` — Approve or reject `IN` or `OUT` punch (self-approval blocked)
- `GET /api/v1/regularisations` — List all regularisation requests
- `POST /api/v1/regularisations/:id/decide` — Approve or reject regularisation request (audit preserves original times)
- `GET /api/v1/office-locations` — List office locations
- `POST /api/v1/office-locations` — Create office location (radius 50–2000m)
- `PATCH /api/v1/office-locations/:id` — Update office location
- `DELETE /api/v1/office-locations/:id` — Deactivate office location

## Future Integration Contract (Module 4.24)
`services/workingHours.service.js` exports `getApprovedAttendance(userId, from, to)` returning `{ userId, from, to, totalDays, totalWorkedMinutes, sessions }` for payroll/leave modules.
