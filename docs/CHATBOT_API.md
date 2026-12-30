# Module 4.14 — AI Chatbot Integration API

## Environment Variables
| Variable | Default | Description |
|---|---|---|
| `CHATBOT_ENABLED` | `false` | Master toggle (returns `403 FEATURE_DISABLED` when false) |
| `CHATBOT_PROVIDER` | `anthropic` | `anthropic` \| `mock` (production refuses `mock` when enabled) |
| `CHATBOT_API_KEY` | *(empty)* | Required when `CHATBOT_ENABLED=true` and `CHATBOT_PROVIDER=anthropic` |
| `CHATBOT_MODEL` | `claude-haiku-5-5` | Provider model name |
| `CHATBOT_MAX_OUTPUT_TOKENS` | `600` | Max tokens per reply |
| `CHATBOT_TIMEOUT_MS` | `20000` | Provider request timeout |
| `CHATBOT_HISTORY_MESSAGES` | `10` | Prior messages sent per conversation |
| `CHATBOT_USER_DAILY_LIMIT` | `30` | Per-customer IST daily limit |
| `CHATBOT_GLOBAL_DAILY_LIMIT` | `1000` | Global IST daily limit |
| `CHATBOT_CONTEXT_MAX_CHARS` | `20000` | Max chars of grounded KB + product context |
| `CHATBOT_RETENTION_DAYS` | `90` | TTL retention for messages |
| `CHATBOT_SUPPORT_PHONE` | *(empty)* | Shown when info is missing |

## Permissions
- `chatbot.manage` — granted to `ADMIN` by default (`SUPER_ADMIN` bypasses all).
- `CUSTOMER` — chat config, send messages, own conversations, feedback.

## API Endpoints (`/api/v1`)
### Customer
- `GET /chat/config`
- `POST /chat/messages` (`{ conversationId?, message }`)
- `GET /chat/conversations`
- `GET /chat/conversations/:id`
- `DELETE /chat/conversations/:id`
- `PATCH /chat/messages/:id/feedback` (`{ value: 'UP' | 'DOWN' }`)

### Admin (`chatbot.manage`)
- `GET /knowledge-articles`, `POST /knowledge-articles`, `PATCH /knowledge-articles/:id`
- `GET /chat/usage?from=&to=`
- `GET /chat/feedback` (answers marked `DOWN`, **without** customer identity)

## Open Client Questions
- Confirm AI provider (`anthropic` vs alternative)
- Confirm who pays API billing charges
- Confirm supported languages (`en` / `gu` / `hi`)
- Confirm daily limits & retention days
- Approve published knowledge base articles
