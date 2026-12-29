# Araanto Management System — Module 4.11: Geo-Location & Employee Tracking API

Base URL: `/api/v1`

> **Privacy Notice:** Tracking requires explicit consent for `CONSENT_VERSION`. Points are accepted only inside an active duty session. Coordinates are never logged. Old points expire automatically after `LOCATION_RETENTION_DAYS`, and history view logs expire after 1 year. Android/iOS OS background limits may cause gaps; the server cannot force background tracking.

## Environment Variables
- `LOCATION_TRACKING_ENABLED=true`
- `LOCATION_INTERVAL_SECONDS=300`
- `LOCATION_STALE_MINUTES=15`
- `LOCATION_RETENTION_DAYS=30`
- `LOCATION_MAX_BATCH=100`
- `DUTY_MAX_HOURS=14`
- `CONSENT_VERSION=1`

## Endpoints
### Sales / Engineer
- `GET /me/tracking/status`
- `POST /me/tracking/consent` — `{ version, accepted, deviceInfo? }`
- `POST /me/tracking/duty/start`
- `POST /me/tracking/duty/stop`
- `POST /me/tracking/points` — `{ points[] }` (rejects `0,0`, future > 2m, age > 24h)
- `PUT /me/tracking/permission` — `{ permissionStatus }`
- `GET /me/tracking/history?date=YYYY-MM-DD`

### Admin
- `GET /employee-locations?role=&status=&search=` (`location.view`)
- `GET /employee-locations/:userId` (`location.view`)
- `GET /employee-locations/:userId/history?date=YYYY-MM-DD` (`location.history`, logged in `LocationViewLog`)
- `GET /complaints/:id/nearby-engineers` (`location.view`, suggests `ON_DUTY_LIVE` engineers by distance)

## Error Codes
- `CONSENT_REQUIRED` (`403`)
- `DUTY_NOT_ACTIVE` (`409`)
- `TRACKING_DISABLED` (`403`)
