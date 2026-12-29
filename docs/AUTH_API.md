# Araanto Management System — Authentication & User API (`v1`)

Base URL: `/api/v1`

## Response Envelopes

### Success
```json
{
  "success": true,
  "message": "Login successful",
  "data": {},
  "meta": {}
}
```
(`meta` is included on paginated endpoints.)

### Error
```json
{
  "success": false,
  "message": "Invalid credentials",
  "error": {
    "code": "INVALID_CREDENTIALS",
    "details": []
  },
  "requestId": "550e8400-e29b-41d4-a716-446655440000"
}
```

## Client Types (`X-Client-Type`)
- `web` (default): Refresh token is set as an `httpOnly` cookie (`refreshToken`, path `/api/v1/auth`).
- `mobile`: Refresh token is returned in `data.refreshToken`.

---

## Health

### `GET /api/v1/health`
Response `200`:
```json
{
  "success": true,
  "message": "Service is healthy",
  "data": { "status": "ok" }
}
```

---

## Public Auth Endpoints

### `POST /api/v1/auth/login`
Password login using `loginId` or `customerId`.

Request:
```json
{
  "identifier": "superadmin",
  "password": "StrongPassword1"
}
```
Response `200` (standard):
```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "user": {
      "id": "65f1...",
      "name": "Super Admin",
      "role": "SUPER_ADMIN",
      "permissions": [],
      "customerId": null,
      "email": null,
      "mustChangePassword": false
    },
    "accessToken": "<jwt>",
    "dashboard": "super_admin"
  }
}
```
Response `200` (when `CUSTOMER_LOGIN_OTP_REQUIRED=true` for a `CUSTOMER`):
```json
{
  "success": true,
  "message": "OTP verification required",
  "data": {
    "otpRequired": true,
    "challengeToken": "<5m-jwt>"
  }
}
```

### `POST /api/v1/auth/customer/verify-2fa`
Request:
```json
{
  "challengeToken": "<5m-jwt>",
  "otp": "123456"
}
```
Response `200`: Same as `POST /api/v1/auth/login`.

### `POST /api/v1/auth/otp/request`
Request OTP for `ENGINEER` or `SALES` (configured with `OTP` loginMethod). Always returns a generic success message.
```json
{ "mobile": "9876543210" }
```
Response `200`:
```json
{
  "success": true,
  "message": "If the mobile number is eligible, an OTP has been sent",
  "data": null
}
```

### `POST /api/v1/auth/otp/verify`
Request:
```json
{ "mobile": "9876543210", "otp": "123456" }
```
Response `200`: Same shape as `POST /api/v1/auth/login`.

### `POST /api/v1/auth/register/request-otp`
Request:
```json
{ "mobile": "9876543210", "email": "customer@example.com" }
```
Response `200`:
```json
{
  "success": true,
  "message": "OTP sent for registration verification",
  "data": null
}
```

### `POST /api/v1/auth/register/verify`
Verifies OTP, enforces strict **mobile + email binding** (returns `409 DUPLICATE_RESOURCE` if the mobile is bound to a different email, the email is bound to a different mobile, or both already exist), and creates a `CUSTOMER` account (`CUS-000001`).

Request:
```json
{
  "mobile": "9876543210",
  "email": "customer@example.com",
  "otp": "123456",
  "name": "Ravi Patel",
  "password": "Password1"
}
```
Response `201`: Same shape as `POST /api/v1/auth/login` with `user.customerId` and `dashboard: "customer"`.

### `POST /api/v1/auth/forgot-password/request-otp`
For `SALES`, `ACCOUNTANT`, and `CUSTOMER` (`PASSWORD` loginMethod). Always returns `200`.
```json
{ "mobile": "9876543210" }
```

### `POST /api/v1/auth/forgot-password/reset`
```json
{
  "mobile": "9876543210",
  "otp": "123456",
  "newPassword": "NewPassword1"
}
```
Response `200`: `{ "success": true, "message": "Password reset successfully", "data": null }`.

### `POST /api/v1/auth/refresh`
Rotates the refresh token (from `refreshToken` cookie on `web`, or `body.refreshToken` on `mobile`). Reuse of a rotated token revokes the entire session family and returns `401 TOKEN_INVALID`.

Request (mobile):
```json
{ "refreshToken": "<hex-token>" }
```
Response `200`:
```json
{
  "success": true,
  "message": "Token refreshed",
  "data": {
    "accessToken": "<new-jwt>",
    "refreshToken": "<new-hex-token-for-mobile-only>"
  }
}
```

---

## Authenticated Auth Endpoints
Header: `Authorization: Bearer <accessToken>`

### `GET /api/v1/auth/me`
Response `200`: `{ "success": true, "message": "Current user profile", "data": { "user": { ... } } }`.

### `POST /api/v1/auth/logout`
Revokes the current session family and clears cookie. Response `200`.

### `POST /api/v1/auth/logout-all`
Increments `tokenVersion` and revokes all active sessions for the user. Response `200`.

### `POST /api/v1/auth/change-password`
Request:
```json
{
  "currentPassword": "OldPassword1",
  "newPassword": "NewPassword2"
}
```
Revokes all sessions, resets `mustChangePassword = false`, and issues a fresh session for the current device. Response `200`.

---

## User Management Endpoints (`/api/v1/users`)
Requires `SUPER_ADMIN`, or `ADMIN` with `users.manage`. `ADMIN` receives `404` when targeting `SUPER_ADMIN` or `ADMIN` accounts.

### `POST /api/v1/users`
Request:
```json
{
  "name": "Sales User",
  "role": "SALES",
  "loginId": "sales01",
  "mobile": "9876543210",
  "email": "sales01@araanto.com",
  "password": "Password1",
  "loginMethod": "PASSWORD",
  "permissions": []
}
```
Response `201`: `{ "success": true, "message": "User created successfully", "data": { "user": { ... } } }`.

### `GET /api/v1/users?role=&status=&search=&page=1&limit=20`
Response `200`: `{ "success": true, "message": "Users fetched successfully", "data": { "users": [...] }, "meta": { "total": 1, "page": 1, "limit": 20, "totalPages": 1 } }`.

### `GET /api/v1/users/:id`
Response `200`: `{ "success": true, "message": "User fetched successfully", "data": { "user": { ... } } }`.

### `PATCH /api/v1/users/:id/status`
Request: `{ "status": "INACTIVE" }` -> Response `200`.

### `PATCH /api/v1/users/:id/permissions`
Request: `{ "permissions": ["finance.view"] }` -> Response `200`.

### `PATCH /api/v1/users/:id/login-method`
`SALES` accounts only. Request: `{ "loginMethod": "OTP" }` -> Response `200`.

### `POST /api/v1/users/:id/reset-password`
Request: `{ "temporaryPassword": "TempPassword1" }` -> Sets `mustChangePassword = true`, revokes all sessions. Response `200`.
