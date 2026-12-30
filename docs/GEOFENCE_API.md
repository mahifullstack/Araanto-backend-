# Module 4.26 — Location, Geofencing & Area-Wise Monitoring API

## Environment Variables
| Variable | Default | Description |
|---|---|---|
| `GEOFENCE_ENABLED` | `true` | Master toggle for geofence event evaluation |
| `HOME_ARRIVAL_ALERT_ENABLED` | `false` | Off by default until written employee notice is approved |
| `GEOFENCE_CONFIRM_POINTS` | `2` | Consecutive points needed to confirm ENTER/EXIT |
| `GEOFENCE_EXIT_BUFFER_METERS` | `50` | Hysteresis buffer added to radius for EXIT |
| `GEOFENCE_EVENT_COOLDOWN_MINUTES` | `60` | Minimum minutes between alerts per user + fence |
| `GEOFENCE_EVENT_RETENTION_DAYS` | `30` | Retention for geofence events |

## Permissions
- `geofence.manage` — granted to `ADMIN` by default (`SUPER_ADMIN` bypasses all).
- Reuses `location.view` for reading fences, events, area monitor, and distances.

## API Endpoints (`/api/v1`)
### Admin
- `GET /geofences`, `POST /geofences`, `PATCH /geofences/:id`
- `GET /geofence-events?userId=&geofenceId=&date=&page=&limit=`
- `GET /area-monitor`, `GET /area-monitor/:geofenceId`, `GET /area-monitor/suggestions`
- `GET /complaints/:id/engineer-distances`
- `GET /employee-locations/permissions`

### Employee
- `GET /me/geofences`, `POST /me/geofences/:id/acknowledge`
- `GET /me/geofence-events?date=`
- `GET /engineer/jobs/:id/distance`, `GET /engineer/jobs/nearby`

## Open Client Questions
- Exact definition of Home/Base for Sales staff
- Approved geofence radius per site/area
- Alert recipients
- Event retention period
- Written employee notice & consent copy before enabling `HOME_ARRIVAL_ALERT_ENABLED`
