# Araanto Management System — Task Management & Reminders API (Module 4.16)

Base URL: `/api/v1` (uses the standard Module 4.1 envelope).

## Permissions
- `task.view` — view all tasks, counts, history, and service categories (`SUPER_ADMIN`, `ADMIN`).
- `task.manage` — create/edit `WORK` tasks, manage service categories, manage reminders.
- `ENGINEER` — view **only** assigned tasks (`new`, `today`, `upcoming`) and own history.
- Any authenticated staff — own notifications (`/notifications`).

## Engineer Endpoints (`/api/v1/engineer/tasks`)
- `GET /api/v1/engineer/tasks?bucket=new|today|upcoming&days=1..5&from=&to=&area=&categoryId=&priority=&status=&taskType=&search=&page=1&limit=20`
- `GET /api/v1/engineer/tasks/counts` → `{ new, today, upcoming, overdue, pending }`
- `GET /api/v1/engineer/tasks/history` (reassigned entries expose number, date, and category only)
- `GET /api/v1/engineer/tasks/:id` (atomically sets `seenAt` once)

## Admin Endpoints
- `GET /api/v1/tasks?bucket=new|today|upcoming` + filters
- `GET /api/v1/tasks/counts`
- `GET /api/v1/tasks/history?engineerId=`
- `GET /api/v1/tasks/:id`
- `POST /api/v1/tasks` — create `WORK` task (`customerId`, `title`, `serviceCategoryId`, `location`, `description?`)
- `PATCH /api/v1/tasks/:id` — edit open task (`409 TASK_LOCKED` if completed/closed/cancelled)
- `GET / POST / PATCH /api/v1/service-categories`
- `GET / POST / PATCH /api/v1/reminders` (`CUSTOM` or `RULE`: `OVERDUE | PENDING | AREA | CATEGORY | IDLE_ENGINEER`)

## Notifications (`/api/v1/notifications`)
- `GET /api/v1/notifications?unread=true`
- `GET /api/v1/notifications/unread-count`
- `PATCH /api/v1/notifications/:id/read`
- `PATCH /api/v1/notifications/:id/complete`

## Notes
- Task buckets (`NEW`, `TODAY`, `UPCOMING`) and `isOverdue` are calculated dynamically in **IST (`Asia/Kolkata`)**.
- Scheduler (`node-cron`) runs every minute when `server.js` runs directly (never during tests).
- Quiet hours delay alerts to `QUIET_HOURS_END`.
