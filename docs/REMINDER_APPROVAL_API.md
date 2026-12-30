# Module 4.29 — Admin-to-Admin Reminders & Super Admin Approval Requests API

## Environment Variables
| Variable | Default | Description |
|---|---|---|
| `APPROVAL_EXPIRY_DAYS` | `30` | Expiry days for pending approval requests |
| `REMINDERS_ENABLED` | `true` | Reused from Module 4.16 |

## Permissions & Roles
- `reminder.send`, `approval.request` — granted to `ADMIN` by default.
- **`SUPER_ADMIN` only** (strict role check, not grantable permission) can `approve`, `reject`, or `retry` approval requests.
- Super Admin must re-enter their password to approve.
- Protected targets (`USER`, `CUSTOMER`) keep their record (`status: INACTIVE`) and revoke all sessions, widget tokens, and device tokens.

## API Endpoints (`/api/v1`)
### Reminders
- `POST /reminders/:id/cancel` (Admin / Super Admin)
- `GET /me/reminders?status=pending|completed|overdue` (Staff)
- `GET /me/reminders/counts` (Staff)
- `PATCH /me/reminders/:assignmentId/complete` (Staff)
- Existing 4.16 `GET/POST/PATCH /reminders` remain unchanged.

### Approval Requests
- `POST /approval-requests` (`approval.request`)
- `GET /approval-requests?status=&targetType=&from=&to=` (Admin sees own; Super Admin sees all)
- `GET /approval-requests/:id`
- `POST /approval-requests/:id/cancel` (Requester)
- `POST /approval-requests/:id/approve` (`SUPER_ADMIN` only, `{ password, remarks? }`)
- `POST /approval-requests/:id/reject` (`SUPER_ADMIN` only, `{ remarks }`)
- `POST /approval-requests/:id/retry` (`SUPER_ADMIN` only)

## Open Client Questions
- Exact list of actions/targets requiring Super Admin approval
- Approval request expiry window
- Who may send reminders to whom
- Whether Super Admin must re-enter password on approve
