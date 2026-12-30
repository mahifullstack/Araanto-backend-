# Module 4.15 — Live Demo & Video Call Integration (Popin) API

## Environment Variables
| Variable | Default | Description |
|---|---|---|
| `VIDEO_CALL_ENABLED` | `false` | Master toggle |
| `VIDEO_PROVIDER` | `popin` | `popin` \| `mock` (production refuses `mock` when enabled) |
| `POPIN_BASE_URL` | `https://widget01.popin.to/api/v1/external` | Popin external API base URL |
| `POPIN_API_KEY` | *(empty)* | Required when enabled with `popin` |
| `POPIN_SELLER_TOKEN` | *(empty)* | Required when enabled with `popin` |
| `POPIN_GROUP` | *(empty)* | Required when enabled with `popin` |
| `POPIN_WEBHOOK_KEY` | *(empty)* | Timing-safe `X-API-KEY` secret for `/api/v1/webhooks/popin` |
| `POPIN_TIMEOUT_MS` | `10000` | Provider HTTP timeout |
| `VIDEO_DAILY_LIMIT_PER_CUSTOMER` | `5` | Daily IST limit per customer |
| `VIDEO_INSTANT_EXPIRY_HOURS` | `2` | Auto-expiry threshold for `READY` instant/invite sessions |
| `VIDEO_WEBHOOK_RETENTION_DAYS` | `90` | Webhook event TTL retention |

## Permissions
- `video.view`, `video.invite`, `video.manage` — granted to `ADMIN` by default (`SUPER_ADMIN` bypasses all).
- `CUSTOMER` — request instant, schedule, view, and cancel own sessions only.

## API Endpoints (`/api/v1`)
### Customer
- `GET /video/config`
- `GET /video/slots` (cached 60s)
- `POST /video/sessions/instant` (`Idempotency-Key` supported)
- `POST /video/sessions/schedule` (`Idempotency-Key` supported)
- `GET /video/sessions/mine`
- `GET /video/sessions/:id`
- `POST /video/sessions/:id/cancel`

### Staff
- `GET /video/sessions` (`video.view`)
- `GET /video/sessions/:id` (`video.view`)
- `POST /video/sessions/invite` (`video.invite`, notifies customer in-app without `joinUrl`)
- `PATCH /video/sessions/:id/status` (`video.manage`)
- `POST /video/sessions/:id/provider-cancel-confirmed` (`video.manage`)
- `GET /video/webhook-events` (`video.manage`, unmatched queue)
- `POST /video/webhook-events/:id/link` (`video.manage`)

### Webhook (No JWT)
- `POST /webhooks/popin` — requires `X-API-KEY` matching `POPIN_WEBHOOK_KEY` (timing-safe compare).

## Open Client Questions
1. Is "Popinz" the same as Popin (`popin.to`)?
2. Who holds the Popin account/plan and does it include API access?
3. API key, seller token, and `group` value.
4. Is a public HTTPS server URL ready for webhooks?
5. Which staff answer calls, and working hours?
6. How are customers without email or PIN code handled?
7. Consent & privacy terms for sharing customer details with Popin.
