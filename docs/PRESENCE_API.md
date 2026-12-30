# Module 4.25 — Master Clock, Attendance Widget & Presence Board API

## Interpretation of "Master Clock"
Because the exact business meaning of "Master Clock" is pending client confirmation, this module implements:
1. Authoritative server time (`GET /api/v1/clock/now`) so mobile apps never rely on the phone clock.
2. Live presence board and day/week/month worked-hour summaries built on top of Module 4.12 attendance records (read-only).

## Environment Variables
| Variable | Default | Description |
|---|---|---|
| `APP_TIMEZONE` | `Asia/Kolkata` | Reused timezone string |
| `WIDGET_REFRESH_SECONDS` | `300` | Suggested refresh interval for mobile widget |
| `WEEK_STARTS_ON` | `1` | Week start day (`0` = Sunday, `1` = Monday) |

## API Endpoints (`/api/v1`)
- `GET /clock/now` — Any signed-in user; returns `serverTimeUtc`, `timezone`, `istDate`, `epochMs`
- `GET /me/widgets/attendance` — Attendance roles (`SALES`, `ENGINEER`); supports `ETag` / `If-None-Match` (`304 Not Modified`), no coordinates or salary data
- `GET /presence/board?date=&role=&departmentId=&userId=&area=&presence=&search=&page=&limit=` — Admin (`attendance.view`); limit default 50, max 200
- `GET /presence/totals` — Same filters as board; returns totals by presence status & role
- `GET /presence/hours?period=day|week|month&date=&role=&departmentId=&userId=&area=` — Worked & approved hour summaries with role/department totals
- `GET /presence/hours/export` — CSV export (formula-injection neutralised)

## Open Client Questions
- Exact definition/purpose of "Master Clock"
- Desired mobile widget refresh frequency
- Widgets required on Android and iOS
