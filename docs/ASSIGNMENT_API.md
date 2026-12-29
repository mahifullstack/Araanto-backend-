# Araanto Management System — Engineer Assignment & Service API (Module 4.6)

Base URL: `/api/v1` (uses the standard Module 4.1 envelope).

## Permissions
- `assignment.manage` — `SUPER_ADMIN`, `ADMIN` (by default).
- `ENGINEER` — access **only** to complaints where they are currently assigned (`404` otherwise).
- `CUSTOMER` — sees `status`, `assignedEngineers` (`name`, `isLead`), and `scheduledStart` on own complaints (no `instructions` or `assignmentHistory`).

## Admin Endpoints (`assignment.manage`)
- `GET /api/v1/engineers?search=&area=&city=&skill=&sort=workload|name`
- `PUT /api/v1/engineers/:id/profile` — `{ area?, city?, skills? }`
- `GET /api/v1/engineers/:id/workload`
- `GET /api/v1/engineers/:id/calendar?from=&to=` (max 62 days, grouped by IST date)
- `GET /api/v1/assignments?engineerId=&customer=&complaintNo=&priority=&status=&assignmentStatus=UNASSIGNED|ASSIGNED&from=&to=&page=1&limit=20`
- `PUT /api/v1/complaints/:id/assignment` — `{ engineerIds[], leadId?, scheduledStart?, durationMinutes?, optionId?, instructions?, reason?, assignmentVersion }`
  - Returns `overlapWarnings[]` without blocking urgent work.
  - Stale `assignmentVersion` returns `409 ASSIGNMENT_CONFLICT`.
- `DELETE /api/v1/complaints/:id/assignment` — `{ reason, assignmentVersion }` (`ASSIGNED -> UNDER_REVIEW`)
- `GET /api/v1/complaints/:id/assignment-history`
- `GET /api/v1/reassignment-requests?status=`
- `PATCH /api/v1/reassignment-requests/:requestId` — `{ decision: "APPROVED"|"REJECTED", note? }`
- `GET / POST / PATCH /api/v1/assignment-options` (max 5 active options; none seeded)

## Engineer Endpoints (`/api/v1/engineer/jobs`)
- `GET /api/v1/engineer/jobs?status=&date=YYYY-MM-DD&page=1&limit=20`
- `GET /api/v1/engineer/jobs/:id` (includes `location` with `mapUrl`, `attachments`, `team`, `earlierComplaints`; never includes 4.3 notes, internal notes, or financial data)
- `POST /api/v1/engineer/jobs/:id/start` (`ASSIGNED -> IN_PROGRESS`)
- `POST /api/v1/engineer/jobs/:id/updates` — `{ note }`
- `POST /api/v1/engineer/jobs/:id/complete` — `{ workSummary, actualMinutes }` (lead engineer only; `IN_PROGRESS -> COMPLETED`)
- `POST /api/v1/engineer/jobs/:id/reassignment-request` — `{ reason }` (max 1 `PENDING` per engineer per complaint)

## Error Codes
Reuses earlier codes plus `ASSIGNMENT_CONFLICT` (`409`), `ENGINEER_NOT_AVAILABLE` (`409`), and `OPTION_LIMIT_REACHED` (`409`).
