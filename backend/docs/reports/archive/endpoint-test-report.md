# PropertyConnect Endpoint Test Report

| Endpoint | Method | Status | Notes |
|---|---|---|---|
| `/api/health` | GET | PASS | Automated Supertest check |
| `/api/ready` | GET | PASS | Automated unavailable-database check |
| `/api/auth/register` | POST | NOT IMPLEMENTED TEST DB | Implemented; Neon test database required |
| `/api/auth/login` | POST | NOT IMPLEMENTED TEST DB | Implemented; Neon test database required |
| `/api/auth/logout` | POST | NOT IMPLEMENTED TEST DB | Implemented; auth and database required |
| `/api/auth/forgot-password` | POST | NOT IMPLEMENTED TEST DB | Implemented; database required |
| `/api/auth/reset-password` | POST | NOT IMPLEMENTED TEST DB | Implemented; database required |
| `/api/auth/verify-email` | POST | NOT IMPLEMENTED TEST DB | Implemented; database required |
| `/api/users/me` | GET/PATCH | NOT IMPLEMENTED TEST DB | Implemented; auth/database required |
| `/api/properties` | GET/POST | NOT IMPLEMENTED TEST DB | Implemented; database required |
| `/api/properties/:id` | GET/PATCH/DELETE | NOT IMPLEMENTED TEST DB | Implemented; ownership/role checks present |
| `/api/favourites` | GET/POST/DELETE | NOT IMPLEMENTED TEST DB | Implemented; auth/database required |
| `/api/enquiries` | GET/POST/PATCH | NOT IMPLEMENTED TEST DB | Implemented; role/database required |
| `/api/viewings` | GET/POST/PATCH | NOT IMPLEMENTED TEST DB | Implemented; role/database required |
| `/api/subscriptions/plans` | GET/PATCH | NOT IMPLEMENTED TEST DB | Implemented; admin checks present |
| `/api/subscriptions/checkout` | POST | BLOCKED BY MISSING EXTERNAL CREDENTIALS | Safaricom credentials required for live call |
| `/api/subscriptions/payments/mpesa/callback` | POST | PASS WITH MOCK LOGIC | Callback validation and atomic update are implemented; live Daraja callback not available |
| `/api/subscriptions/payments/history` | GET | NOT IMPLEMENTED TEST DB | Implemented; auth/database required |
| `/api/notifications` | GET/PATCH | NOT IMPLEMENTED TEST DB | Implemented; auth/database required |
| `/api/dashboard/*` | GET | NOT IMPLEMENTED TEST DB | Implemented; auth/database required |
| `/api/settings/admin` | GET/PATCH | NOT IMPLEMENTED TEST DB | Implemented; admin/database required |

## Test totals

- Automated tests: 4
- Passing: 4
- Failing: 0
- Live PostgreSQL integration: blocked until `DATABASE_URL` is supplied
- Live M-Pesa: blocked until Safaricom credentials and public callback are supplied
- Live Cloudinary: blocked until Cloudinary credentials are supplied
