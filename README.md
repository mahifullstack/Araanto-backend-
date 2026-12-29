# Araanto Management System — Backend

CommonJS Node.js + Express.js + MongoDB (Mongoose) backend for the Araanto Management System.

## Setup

1. Copy `.env.example` to `.env` and set required values (especially `SUPER_ADMIN_*` before seeding and strong 32+ char secrets for production).
2. Install dependencies:
   ```bash
   npm install
   ```
3. Seed the initial Super Admin:
   ```bash
   npm run seed
   ```
   To reset the Super Admin password:
   ```bash
   node scripts/seed-super-admin.js --reset-password
   ```
4. Start the server:
   - Development: `npm run dev`
   - Production: `npm start`
5. Run tests:
   ```bash
   npm test
   ```

## API Documentation
- **Swagger UI**: `http://localhost:5000/api-docs`
- **OpenAPI JSON**: `http://localhost:5000/api-docs.json`
- **Markdown Reference**:
  - Module 4.1 Auth: [docs/AUTH_API.md](docs/AUTH_API.md)
  - Module 4.2 Catalog & Enquiries: [docs/CATALOG_API.md](docs/CATALOG_API.md)
  - Module 4.3 Customers: [docs/CUSTOMER_API.md](docs/CUSTOMER_API.md)
  - Module 4.10 Sales: [docs/SALES_API.md](docs/SALES_API.md)
  - Module 4.4 Complaints: [docs/COMPLAINT_API.md](docs/COMPLAINT_API.md)
  - Module 4.5 Locations: [docs/LOCATION_API.md](docs/LOCATION_API.md)
  - Module 4.6 Assignment & Service: [docs/ASSIGNMENT_API.md](docs/ASSIGNMENT_API.md)
  - Module 4.16 Tasks & Reminders: [docs/TASK_API.md](docs/TASK_API.md)

## Decisions Made
- **Mobile + Email Binding**: Both `User.mobile` (unique) and `User.email` (unique, sparse, lowercase) are indexed, and `ensureMobileEmailBinding` explicitly rejects registration or user creation with `409 DUPLICATE_RESOURCE` when a mobile number is already bound to a different email or an email is already bound to a different mobile number.
- **Customer Registration Email Requirement**: `POST /api/v1/auth/register/verify` requires `email` alongside `mobile`, `otp`, `name`, and `password` so the `(mobile, email)` binding is enforced at customer registration time.
- **Express 4 + Mongoose 8**: Used `express@^4.21.2` and `mongoose@^8.9.5` per Module 4.1 specification to ensure full compatibility with `express-mongo-sanitize` and `hpp`.
- **Request & Family IDs via `crypto.randomUUID()`**: Used Node.js built-in `crypto.randomUUID()` in `requestId` and `token.service.js` to avoid ESM-only `uuid` v11 issues in Jest CommonJS tests.
- **Anti-Enumeration on Lockout & OTP Rate Limits**: Unknown identifiers in `POST /api/v1/auth/login` track failed attempts identically to return `429 ACCOUNT_LOCKED`, and unknown/ineligible mobiles in OTP request endpoints record rate-limit entries without leaving usable OTPs so `429 OTP_LIMIT_REACHED` behaves identically.
- **`mustChangePassword` Enforcement**: Enforced directly in `authenticate` middleware so any user with `mustChangePassword: true` can only call `/api/v1/auth/me`, `/api/v1/auth/change-password`, and `/api/v1/auth/logout`.
- **Open CORS (`CLIENT_URLS=*`)**: Configured to reflect any requesting origin with `credentials: true` (and allow origin-less mobile app requests) to support 2 web panels and 3 mobile apps.
- **Category Unique Index**: Uses MongoDB collation `{ locale: 'en', strength: 2 }` on `ProductCategory.name` to enforce case-insensitive uniqueness without a redundant shadow field.
- **Product Slug Immutability**: Once a product leaves `DRAFT` (is `PUBLISHED`), changing `name` does not alter `slug` so public website URLs remain stable.
- **Product Image Storage**: Stored under `public/uploads/products/` as WEBP (`<= 1600px` main + `400px` thumb) via `services/storage/local.storage.js` so cloud storage can replace it later without changing controllers.
- **Customer Data Separation**: Login fields (`name`, `mobile`, `customerId`, `status`) live on `User`; business fields live on `CustomerProfile`. List/search/summary use a single `$lookup` aggregation across both collections.
- **Sales-Created Customer Activation**: Created without a password; activates via Module 4.1 `forgot-password` OTP flow or Admin `reset-password`.
- **Integer Paise Money Arithmetic**: All sales line totals and aggregates are stored and calculated strictly in integer paise (`Math.round(quantity * ratePaise) - discountPaise`) with up to 3 decimal places on `quantity`.
- **IST Date & Follow-up Windows**: Sale future-date checks and follow-up `today | overdue | upcoming` filters compute day boundaries in `IST (UTC+05:30)`.
- **Atomic Enquiry Conversion Revert**: When submitting a sale linked to a `CONTACTED` enquiry, if updating the enquiry to `CONVERTED` fails, the sale reverts to its previous status.
- **Private Complaint Media Storage**: Complaint photos, audios, and videos are streamed to OS temp storage, validated by magic bytes (`file-type@16`), stored under `storage/private/complaints/` (never under `public/`), and served only via short-lived HMAC-signed URLs with HTTP `Range` support.
- **FIFO Complaint Queue**: Default staff sort is `priorityRank DESC, createdAt ASC, _id ASC`, with `queuePosition` computed dynamically (never stored).
- **Saved Location vs Complaint Snapshot**: `CustomerLocation` stores reusable GeoJSON points (`[longitude, latitude]`, omitted when unknown) with a sparse `2dsphere` index and partial unique default index; `Complaint.location` stores an immutable snapshot with dynamic `mapUrl`.
- **Standalone-Safe Atomic Assignment**: Assignment data, `assignmentVersion` optimistic locking, history, service updates, and reassignment requests live inside `Complaint` so every state change is a single atomic update with no MongoDB transactions required.
- **Unified Complaint & Task Model**: `WORK` and `COMPLAINT` tasks share the `Complaint` collection; `NEW`, `TODAY`, and `UPCOMING` buckets, `isOverdue`, and `stars` (`NORMAL=3, HIGH=4, URGENT=5`) are computed dynamically in `IST (Asia/Kolkata)`.
- **Deduplicated In-App Reminder Scheduler**: `node-cron` runs every minute only when `server.js` starts directly (never in tests), claims reminders atomically with `lockedUntil`, deduplicates via `Notification.dedupeKey`, and delays delivery during quiet hours.

## Open Client Questions
### Module 4.1 (Auth)
1. **Customer login method**: Confirm whether customers log in with `Customer ID + Password`, `Mobile + OTP`, or `Password + mandatory 2FA OTP` (`CUSTOMER_LOGIN_OTP_REQUIRED`).
2. **Sales login method**: Confirm default login method for `SALES` (`PASSWORD` vs `OTP`).
3. **Accountant login method**: Confirm login method for `ACCOUNTANT` (`PASSWORD` vs `OTP`).
4. **SMS provider**: Confirm production SMS/WhatsApp gateway (currently OpenWA-OTP).

### Module 4.2 (Website & Products)
5. **Price visibility**: Confirm whether prices should be shown publicly by default or hidden (`showPrice`).
6. **Category levels**: Single-level categories or nested subcategories?
7. **Ordering flow**: Product enquiry only, or online ordering/cart/checkout in a later phase?
8. **Production image storage**: Local disk or cloud storage (e.g., S3/Cloudinary/R2)?
9. **New enquiry routing**: Who receives/gets notified of new website enquiries?

### Module 4.3 (Customers)
10. **Customer Type rule**: Confirm business rule for `NEW` vs `REGISTERED` Customer (currently set manually by Admin).
11. **Mandatory profile fields**: Confirm which customer profile fields are mandatory beyond `name` and `mobile`.
12. **Sales visibility**: Confirm whether `SALES` should see only customers they created or all customers.

### Module 4.10 (Sales)
13. **Admin review step**: Confirm whether Admin review (`SUBMITTED -> REVIEWED / RETURNED`) is needed or if submission is final.
14. **Discount limits**: Confirm whether `SALES` may give discounts and up to what maximum limit.
15. **Tax on sales entries**: Confirm whether tax/GST should be recorded on a sales entry (currently excluded).
16. **Activity definitions**: Confirm what counts as a sales activity.

### Module 4.4 (Complaints)
17. **Urgent handling with FIFO**: Confirm priority override behavior within the FIFO queue.
18. **Upload limits**: Confirm max photo/audio/video counts and file sizes.
19. **Phone-caller complaints**: Confirm whether Admin can register a complaint on behalf of a phone caller.
20. **Media storage & retention**: Confirm production private media storage (S3/R2) and retention period.

### Module 4.5 (Locations)
21. **Maximum saved locations**: Confirm `MAX_SAVED_LOCATIONS` (currently 20).
22. **Reverse geocoding**: Confirm whether address lookup from GPS (paid map API) is needed.
23. **Location retention**: Confirm how long historical location data should be retained.

### Module 4.6 (Engineer Assignment & Service)
24. **Five assignment options**: Confirm names and business rules for the five configurable assignment options (currently none seeded).
25. **Non-lead completion**: Confirm whether a non-lead assigned engineer may complete a job.
26. **Schedule overlap**: Confirm whether schedule overlaps should warn (current behavior) or block assignment.

### Module 4.16 (Tasks & Reminders)
27. **Star rating rules**: Confirm mapping for priority stars (currently `NORMAL=3, HIGH=4, URGENT=5`).
28. **1–5 day filter**: Confirm exact meaning of the 1–5 day filter (currently scheduled from today through today + N - 1 in IST).
29. **Reminder intervals & quiet hours**: Confirm default intervals, quiet hours (`21:00–08:00`), escalation rules, and future delivery channels (push/SMS/WhatsApp).
