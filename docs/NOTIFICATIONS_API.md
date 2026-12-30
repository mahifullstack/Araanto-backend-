# Module 4.32 — Customer Notifications, Service Updates & Google Review API

## Environment Variables
| Variable | Default | Description |
|---|---|---|
| `PUSH_ENABLED` | `false` | Enable FCM push notifications |
| `FIREBASE_SERVICE_ACCOUNT_PATH` | *(empty)* | Path to Firebase service account JSON (never commit) |
| `SMS_NOTIFY_ENABLED` | `false` | Adapter placeholder until DLT SMS provider is named |
| `WHATSAPP_NOTIFY_ENABLED` | `false` | Adapter placeholder until approved templates exist |
| `NOTIFY_MAX_ATTEMPTS` | `5` | Max retries before outbox row becomes `DEAD` |
| `NOTIFY_JOB_SECONDS` | `30` | Outbox worker interval |
| `NOTIFICATION_RETENTION_DAYS` | `180` | Customer notification retention |

## Permissions
- `notifications.manage`, `review.manage` — granted to `ADMIN` by default (`SUPER_ADMIN` bypasses all).
- `ENGINEER` — share Google review link for own completed/closed tickets only (max 2 times, 24h cooldown).
- `CUSTOMER` — own notifications, device tokens, notification preferences, mark review opened.

## API Endpoints (`/api/v1`)
### Customer / Authenticated
- `GET /me/notifications?unread=&page=&limit=`
- `GET /me/notifications/unread-count`
- `PATCH /me/notifications/:id/read`
- `POST /me/notifications/read-all`
- `POST /me/devices` (`{ token, platform }`) — moves token to latest logged-in user
- `DELETE /me/devices` (`{ token }`)
- `GET /me/notification-preferences`, `PATCH /me/notification-preferences`
- `POST /me/review-shares/:id/opened`

### Admin & Engineer
- `GET /notification-settings`, `PUT /notification-settings` (`notifications.manage`)
- `GET /notification-deliveries?status=&event=&from=&to=` (`notifications.manage`)
- `POST /notification-deliveries/:id/retry` (`notifications.manage`)
- `PUT /review-settings` (`review.manage`, https Google hosts only)
- `POST /complaints/:id/review-share` (assigned engineer or admin)
- `GET /review-shares` (`review.manage`)

## Open Client Questions
- Which channels are required (Push / SMS / WhatsApp)?
- SMS/WhatsApp provider selection & who pays per-message charges
- Firebase project/account for FCM push
- Message wording & languages (`en` / `gu` / `hi`)
- Official Google Review URL
- Retention period
