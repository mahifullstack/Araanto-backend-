# Module 4.30 — Online Payment (Razorpay) & COD API

## Environment Variables
| Variable | Default | Description |
|---|---|---|
| `ONLINE_PAYMENT_ENABLED` | `false` | Master toggle |
| `PAYMENT_GATEWAY` | `razorpay` | `razorpay` \| `mock` (production refuses `mock`) |
| `RAZORPAY_KEY_ID` | *(empty)* | Production refuses `rzp_test_` unless `ALLOW_TEST_PAYMENT_KEYS=true` |
| `RAZORPAY_KEY_SECRET` | *(empty)* | Never exposed to clients |
| `RAZORPAY_WEBHOOK_SECRET` | *(empty)* | Raw body HMAC-SHA256 verification secret |
| `PAYMENT_ALLOW_PARTIAL` | `false` | Allow partial invoice payment |
| `COD_ENABLED` | `false` | Enable/disable Cash on Delivery requests |
| `COD_MAX_AMOUNT_PAISE` | `0` | `0` = no limit |
| `PAYMENT_RECONCILE_MINUTES` | `10` | Age threshold for reconciliation job |

## Razorpay Dashboard Setup
1. Enable **Auto-Capture** on payments.
2. Configure Webhook URL: `https://<your-domain>/api/v1/webhooks/razorpay` with events `payment.captured`, `order.paid`, `payment.authorized`, `payment.failed`, `refund.processed`, `refund.failed`.
3. Set `RAZORPAY_WEBHOOK_SECRET` to match the webhook secret.

## API Endpoints (`/api/v1`)
### Customer
- `POST /me/payments/orders` (`{ invoiceId, amountPaise? }`)
- `POST /me/payments/verify` (`{ razorpay_order_id, razorpay_payment_id, razorpay_signature }`)
- `GET /me/payments`, `GET /me/payments/:id`
- `POST /me/cod-requests` (`{ invoiceId }`)
- `GET /me/cod-requests`, `POST /me/cod-requests/:id/cancel`

### Staff
- `GET /online-payments`, `POST /online-payments/:id/recheck`, `POST /online-payments/:id/review`
- `PATCH /invoices/:id/cod` (`{ codAllowed }`)
- `GET /cod-requests`, `POST /cod-requests/:id/approve|reject|collect|confirm`

### Webhook (No JWT, Raw Body)
- `POST /webhooks/razorpay` — `X-Razorpay-Signature` verified via timing-safe HMAC-SHA256 over raw body.

## Open Client Questions
- COD eligibility & maximum amount limit
- Partial payment rules
- Discount rules (currently shows existing 4.22 invoice discount only)
- Refund & cancellation rules
- Who collects cash & confirmation workflow
- Razorpay live account, settlement setup & who bears gateway fees
