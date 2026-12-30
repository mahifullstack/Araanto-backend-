# Module 4.33 — Mobile App Functional Widgets API

## Environment Variables
| Variable | Default | Description |
|---|---|---|
| `WIDGET_TOKEN_DAYS` | `30` | Widget token lifetime in days |
| `WIDGET_REFRESH_SECONDS` | `300` | Suggested refresh interval (reused from 4.25) |
| `WIDGET_TASK_LIMIT` | `5` | Max tasks returned by `/widgets/tasks` |
| `WIDGET_REMINDER_LIMIT` | `3` | Max active reminders in `/widgets/summary` |

## Widget Token (`X-Widget-Token`)
- Separate from the app's refresh token so background widget refreshes never trigger 4.1 refresh-token reuse detection.
- **READ-ONLY**: accepted **only** on `GET /api/v1/widgets/summary` and `GET /api/v1/widgets/tasks`. Refused everywhere else (`POST clock-in`, etc.).
- Tied to `sessionFamilyId` + `tokenVersion` + user `ACTIVE` status: logout, logout-all, password change, or deactivation immediately invalidates it.
- Only SHA-256 hash is stored in MongoDB. Raw 32-byte token is shown once on `POST /me/widgets/token`.

## API Endpoints (`/api/v1`)
- `POST /me/widgets/token` — Normal JWT auth, `{ platform: 'ANDROID' | 'IOS' }`
- `DELETE /me/widgets/token` — Normal JWT auth, revokes current session's widget token
- `GET /widgets/summary` — `X-Widget-Token` or JWT; returns attendance, task counts (null for non-engineers), active reminders, unread count, `ETag`/`304`, `Cache-Control: private, no-cache`. Never marks seen/read.
- `GET /widgets/tasks?bucket=new|today|upcoming` — `X-Widget-Token` or JWT; max `WIDGET_TASK_LIMIT` tasks.
- `GET /me/widgets/attendance` — Reused unchanged from Module 4.25.

## Open Client Questions
- Target platforms (Android, iOS, or both)
- Which widget layouts/sizes are required
- Whether direct clock-in from widget is required (currently deep-links into the app for security & location checks)
