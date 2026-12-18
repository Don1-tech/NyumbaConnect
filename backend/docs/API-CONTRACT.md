# PropertyConnect API Contract

Base URL: the deployed backend origin plus `/api` (the `/v1` compatibility routes are also available).
Auth: `Authorization: Bearer <access_token>`
Content-Type: `application/json`

All monetary amounts are integers in **KES** (no decimals). Dates are ISO-8601.

---

## Authentication

### POST /auth/register
```json
{
  "fullName": "string",
  "email": "string",
  "phone": "string",
  "password": "string",
  "role": "landlord|seeker",
  "accountType": "individual|owner|agent|null",
  "businessName": "string|null",
  "location": "string|null"
}
```
Response `201`: `{ user, accessToken, refreshToken }`

### POST /auth/login
```json
{ "email": "string", "password": "string" }
```
Response `200`: `{ user, accessToken, refreshToken }`

### POST /auth/refresh
### POST /auth/logout
### POST /auth/forgot-password
### POST /auth/reset-password
### POST /auth/verify-email
### POST /auth/verify-phone

---

## Users

### GET /users/me
### PATCH /users/me
### GET /users/:id (admin)
### GET /users (admin, paginated, filters)
### PATCH /users/:id/suspend (admin)
### PATCH /users/:id/role (admin)

---

## Properties

### GET /properties
Query: `purpose`, `type`, `county`, `town`, `estate`, `minPrice`, `maxPrice`, `bedrooms`, `bathrooms`, `amenities[]`, `furnished`, `verified`, `q`, `sort`, `page`, `limit`

### GET /properties/:id
### POST /properties (landlord, active subscription required)
### PATCH /properties/:id
### DELETE /properties/:id
### POST /properties/:id/publish
### POST /properties/:id/status  `{ "status": "available|occupied|sold|draft|expired" }`

### POST /properties/:id/images  (multipart)
### DELETE /properties/:id/images/:imageId
### PATCH /properties/:id/images/reorder

---

## Favourites & comparison

### GET /favourites
### POST /favourites/:propertyId
### DELETE /favourites/:propertyId
### GET /comparisons
### POST /comparisons/:propertyId
### DELETE /comparisons/:propertyId

---

## Enquiries

### POST /enquiries
```json
{
  "propertyId": "string",
  "name": "string",
  "phone": "string",
  "email": "string",
  "message": "string",
  "viewDate": "YYYY-MM-DD|null",
  "viewTime": "string|null",
  "type": "enquiry|viewing"
}
```
### GET /enquiries (role-scoped)
### PATCH /enquiries/:id/status  `{ "status": "new|read|replied|viewing_confirmed|closed" }`

---

## Subscriptions & payments

### GET /subscriptions/me
### GET /subscriptions/plans
### POST /payments/mpesa/stk-push
```json
{ "planId": "landlord_monthly|seeker_monthly", "phone": "string" }
```
Response: `{ checkoutRequestId, merchantRequestId }`

### POST /payments/mpesa/callback  (Safaricom → server, verify signature)
### POST /payments/paypal/create-order
### POST /payments/paypal/capture
### GET /payments/me
### GET /payments (admin)

**Rules:**
- Never activate a subscription from a client-side success flag.
- Verify M-Pesa callback / PayPal capture on the server.
- Handle pending, success, failed, cancelled, expired, duplicate callbacks.
- Subscription duration starts from successful payment timestamp.

---

## Admin configuration

### GET /admin/settings
### PATCH /admin/settings
```json
{
  "landlordPriceKes": 1000,
  "seekerPriceKes": 200,
  "subscriptionDays": 30,
  "gracePeriodDays": 3,
  "listingLimits": {},
  "categories": [],
  "paymentProviders": ["mpesa", "paypal"]
}
```
### GET /admin/stats
### GET /admin/reports/revenue

---

## Notifications

### GET /notifications
### PATCH /notifications/:id/read
### PATCH /notifications/read-all
### GET /notifications/preferences
### PATCH /notifications/preferences

---

## Verification

### POST /verification/advertiser
### POST /verification/property/:id
### GET /verification/queue (admin)
### PATCH /verification/:id  `{ "status": "approved|rejected", "notes": "string" }`

---

## Errors

```json
{ "error": { "code": "SUBSCRIPTION_REQUIRED", "message": "..." } }
```

Common codes: `UNAUTHORIZED`, `FORBIDDEN`, `VALIDATION_ERROR`, `NOT_FOUND`, `SUBSCRIPTION_REQUIRED`, `PAYMENT_FAILED`, `RATE_LIMITED`

## `/api` endpoints

The frontend uses `/api` as the canonical API prefix. The backend also mounts compatible `/v1` aliases for the routes listed below.

- `GET /api/health`
- `GET /api/ready`
- `POST /api/auth/register`, `/login`, `/logout`, `/forgot-password`, `/reset-password`, `/verify-email`
- `GET /api/auth/google/config`, `POST /api/auth/google/login`
- `GET/PATCH /api/users/me`
- `GET/PATCH /api/users` and `/api/users/:id/suspend`, `/api/users/:id/verification`
- `GET/POST /api/properties`, `GET/PATCH/DELETE /api/properties/:id`
- `POST /api/properties/:id/publish`, `POST /api/properties/:id/status`
- `POST/DELETE /api/properties/:id/images`, plus `/api/properties/:id/images/:imageId`
- `GET/POST/DELETE /api/favourites`
- `GET/PATCH /api/notifications`
- `POST/GET/PATCH /api/enquiries`
- `POST/GET/PATCH /api/viewings`
- `GET/PATCH /api/subscriptions/plans`, `GET /api/subscriptions/me`, `POST /api/subscriptions/checkout`
- `POST /api/subscriptions/payments/mpesa/callback`
- `GET /api/subscriptions/payments/history`
- `GET/PATCH /api/settings`, `/api/settings/admin`
- `GET /api/dashboard/landlord`, `/seeker`, `/admin`

PayPal endpoints are not implemented.
