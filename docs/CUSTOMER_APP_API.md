# Module 4.30 — Customer Mobile App APIs

## Endpoints (`/api/v1`)
- `GET /app/config` — Public config: payment flags, partial payment flag, COD max limit, support phone, min app version.
- `GET /me/home` — Counts for logged-in customer: `openTickets`, `pendingFeedback`, `outstandingPaise`, `overdueCount`, `unreadNotifications`.
- `GET /me/payables` — Released `ISSUED` invoices with `balancePaise > 0` and `codAllowed` flag.
- Reuses existing endpoints for `/me/customer-profile`, `/me/complaints`, `/me/invoices`, `/me/documents`, `/me/challans`, `/me/repairs`, `/me/assets`, `/me/locations`.
