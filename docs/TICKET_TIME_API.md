# Araanto Management System — Module 4.17: Ticket Duration, Time Tracking & Aging API

Base URL: `/api/v1`

All responses follow the standard Module 4.1 envelope (`{ success, message, data, meta?, requestId }`).

## Environment Variables
- `ENABLE_ENGINEER_ACCEPT` (default `false`): Enables `POST /engineer/jobs/:id/accept`. When `false`, returns `403 FEATURE_DISABLED`.
- `AGE_FILTER_PRESETS` (default `0-1,1-5,6-10,11-30,31+`): Comma-separated whole-day buckets used by `agePreset` and `/tickets/aging/summary`.

## Time Info Object (`timeInfo`)
Attached to complaint, task, and engineer job list/detail responses:
- `createdAt`, `isOpen`, `ageMs`, `ageDays`, `ageLabel` (e.g. `"3d 4h"`)
- `firstAssignedAt`, `acceptedAt`, `visitedAt`, `startedAt`, `resolvedAt`, `closedAt`, `cancelledAt`
- `responseMs` (`firstAssignedAt - createdAt`)
- `serviceMs` (`resolvedAt - startedAt`)
- `resolutionMs` (`resolvedAt - createdAt`, `null` for cancelled tickets)
- `closureMs` (`closedAt - createdAt`)

All durations use calendar time (24x7). Missing inputs or negative results yield `null` (never zero).

## Endpoints

### Admin / Staff (`task.view`)
- `GET /tickets/aging` — Query: `ageFrom`, `ageTo`, `agePreset`, `ageState=open|resolved`, `sort=oldest|newest`, `status`, `priority`, `taskType`, `categoryId`, `engineerId`, `page`, `limit`
- `GET /tickets/aging/summary` — Query: `ageState=open|resolved`, `priority`, `taskType`, `categoryId`
- `GET /tickets/time-report` — Query: `from=YYYY-MM-DD`, `to=YYYY-MM-DD` (max 366 days, IST by `resolvedAt`), `engineerId`, `categoryId`
- `GET /tickets/:id/timeline` — Full chronological timeline with elapsed times.

Also supported on `GET /tasks` and `GET /tasks/counts`: `ageFrom`, `ageTo`, `agePreset`, `ageState`, `sort`.

### Engineer (assigned tickets only)
- `POST /engineer/jobs/:id/accept` — `ASSIGNED` only, requires `ENABLE_ENGINEER_ACCEPT=true` (else `403 FEATURE_DISABLED`). Idempotent.
- `POST /engineer/jobs/:id/visit` — `ASSIGNED` or `IN_PROGRESS`. Records first arrival only (idempotent).
- `GET /engineer/jobs/:id/timeline` — Full timeline for assigned ticket.

### Customer (own tickets only)
- `GET /me/complaints/:id/timeline` — Simplified timeline (`CREATED`, `ASSIGNED`, `VISITED`, `STARTED`, `COMPLETED`, `CANCELLED`, `CLOSED`). Internal notes, priority, reassignment reasons, and removed engineer names are excluded.

## Backfill Script
```bash
node scripts/backfill-ticket-times.js --dry-run
node scripts/backfill-ticket-times.js
```
Idempotent; never overwrites existing values and never guesses missing timestamps.
