# PropertyConnect Authentication and Account Access Repair Report

**Status: PARTIAL — authentication code, session handling and UI were repaired, but real user login cannot be verified because the application database is not configured in this environment. No mock user or credential bypass was introduced.**

## 1. Original login failure and root cause

Reproduced from the login form and with a direct API request:

- The local app had no `DATABASE_URL`; `npm run db:status` reported `DATABASE_URL is not configured`.
- `GET /api/ready` returned HTTP 503 with `database: unavailable`.
- A syntactically valid `POST /api/auth/login` therefore could not query the users table. Before this repair, the global error handler returned a generic HTTP 500. It now returns HTTP 503 `DATABASE_UNAVAILABLE` with a safe, actionable message.
- The same behavior was confirmed through the Vite proxy at `http://localhost:5173`.

This confirms the local environment blocker. It does **not** establish whether a production user's credentials or production database are correct. A database-backed login with a real test user could not be completed.

The local PostgreSQL 18 Windows service is running, but no database URL or local database credentials are available. An unauthenticated local connection attempt was rejected by PostgreSQL SCRAM authentication (`client password must be a string`). No database configuration was changed.

## 2. Authentication changes made

- Login validates email/password input and normalizes email before lookup; suspended accounts remain blocked.
- Registration rejects invalid/public-admin roles, validates password confirmation and terms acceptance, validates seeker/landlord fields and account types, and handles duplicate-email database conflicts explicitly.
- Registration writes the user and hashed email-verification token in the same transaction. The response distinguishes whether verification is required and whether email delivery succeeded.
- OAuth-verified registrations do not receive a redundant email-verification requirement.
- Database configuration/connectivity failures now return a sanitized 503 instead of a generic 500. Error logs no longer print raw error objects.
- `/auth/verify-phone` fails closed with `PHONE_PROVIDER_NOT_CONFIGURED` because no phone-verification provider is configured; it no longer accepts a client-supplied arbitrary code.

## 3. Database changes

Added an additive `refresh_tokens` migration table with hashed token values, expiry, revocation timestamps and a user index. It was **not applied** because neither `DATABASE_URL` nor `DIRECT_DATABASE_URL` is configured.

## 4. Registration functionality

**PARTIAL.** Seeker and landlord fields, role selector, landlord account type, business-name requirement for agents, password confirmation and terms acceptance are validated in the browser and server. New users receive an email verification token; the response and UI state whether delivery was available. Registration could not be committed to PostgreSQL in this environment.

## 5. Login functionality

**PARTIAL / BLOCKED.** The form submits to the existing `/auth/login` API and handles loading and server errors. A safe test submission confirmed the form displays the database-unavailable message. No valid user/password pair could be checked without database access.

## 6. Google OAuth implementation

**BLOCKED for real authentication.** The existing Google Identity Services popup remains in use. The backend verifies ID tokens with the configured audience, rejects unverified identities, prevents implicit linking to an existing email account, and only signs into accounts already associated with the verified Google subject. Google registration uses the role explicitly selected in the registration form. Public registration cannot create administrators. The server CSP now allows the Google Identity Services script, frame and connection origins, and its opener policy supports the GIS popup flow. Header tests pass, but no real Google token was tested.

`GET /api/auth/google/config` and `/v1` correctly report disabled when `GOOGLE_CLIENT_ID` is unset. `POST /api/auth/google/login` fails closed with `GOOGLE_NOT_CONFIGURED`. No real Google token was tested.

## 7. Session and refresh-token behaviour

- Login returns both access and refresh tokens. The browser stores them in local storage when “Remember me” is selected, otherwise in session storage.
- Refresh tokens are stored server-side as hashes and rotated transactionally; a previously used refresh token cannot be replayed.
- The API client retries one unauthorized request after refreshing, updates the cached user, and clears local session state and redirects to sign-in when refresh fails.
- Logout increments `token_version` and revokes stored refresh tokens for the user.
- Session refresh behavior was tested with isolated mocked fetch responses in the API-client unit tests. Database-backed rotation/revocation remains unverified until the migration is applied.

## 8. Role-based routing and account continuity

Frontend role redirects continue to target `/user/dashboard.html`, `/landlord/dashboard.html`, or `/admin/dashboard.html`. A user with the wrong cached role is directed to their own dashboard rather than the public homepage. Backend dashboard and account endpoints require authentication and enforce roles against the database user record, not just the token or browser cache.

Unauthenticated requests to `/users/me`, all three dashboard roles, favourites, notifications, enquiries and subscription/payment-history endpoints returned HTTP 401 on both `/api` and `/v1`. Role-isolation for authenticated users could not be tested without a database-backed account.

## 9. Seeker dashboard results

**BLOCKED** for real account access and navigation; no database or test account was available. Unauthenticated dashboard access is rejected.

## 10. Landlord dashboard results

**BLOCKED** for real account access and navigation; no database or test account was available. Unauthenticated dashboard access is rejected.

## 11. Admin dashboard results

**BLOCKED** for real account access and navigation; no database or administrator account was available. Public registration rejects the `admin` role, and unauthenticated dashboard access is rejected.

## 12. API endpoint test results

| Area | Result |
|---|---|
| `/api` and `/v1` login input validation | PASS |
| `/api` and `/v1` public admin-registration rejection | PASS |
| `/api` and `/v1` terms-acceptance validation | PASS |
| `/api` and `/v1` missing/invalid refresh token rejection | PASS |
| `/api` and `/v1` protected account/dashboard authorization without token | PASS — HTTP 401 |
| `/api` and `/v1` valid-shaped login request | BLOCKED — HTTP 503, database unavailable |
| Google configuration and fail-closed behavior | PASS for unconfigured state; CSP/popup headers verified; real OAuth BLOCKED |
| Registration persistence, password verification, email reset/verification and authenticated role access | BLOCKED — requires PostgreSQL |

## 13. Database test results

**BLOCKED.** No database URL, credentials or isolated test database were available. Migrations were not executed, and no existing user records were read or changed. The actual user schema, password hashes, refresh-token persistence and subscription associations remain unverified in a live database.

## 14. Playwright results

At `http://localhost:5173`:

- Login and registration rendered, including the premium split-screen brand panel.
- Landlord selection exposed landlord fields; choosing “Property agent / Agency” made business name required.
- Submitting safe test credentials displayed the sanitized database-unavailable message. This is not a successful login.
- No JavaScript exception was observed; the failed login network request was the expected HTTP 503.
- Login/register layouts were checked for horizontal overflow at 360, 390, 768, 1024, 1366, 1440 and 1920 CSS pixels. No horizontal overflow was observed.

No real seeker, landlord, admin or Google account was available for end-to-end testing.

## 15. Responsive testing and screenshots

- [Desktop login](../../../../frontend/docs/reports/images/auth-login-desktop.png)
- [Desktop registration](../../../../frontend/docs/reports/images/auth-register-desktop.png)
- [Mobile login with database-blocker feedback](../../../../frontend/docs/reports/images/auth-login-mobile-390.png)
- [Mobile registration](../../../../frontend/docs/reports/images/auth-register-mobile-390.png)

The mobile login screenshot shows the safe test submission's database error to document the blocked state. The desktop login screenshot shows the clean form state.

## 16. Automated validation

- `npm test`: **PASS — 45 tests**, including auth validation, protected-route checks, refresh-token client rotation/failure behavior, Google configuration/fail-closed behavior, security headers and existing API/phone tests.
- `npm run build`: **PASS** — Vite production build completed. Vite emitted existing warnings that classic non-module scripts in the multi-page HTML files are not bundled.
- Server and auth-client JavaScript syntax checks: **PASS**.
- `git diff --check`: **PASS**.
- `npm run db:status`: **BLOCKED** — `DATABASE_URL` is not configured.
- `GET /api/ready`: **BLOCKED** — database unavailable.

## 17. Remaining blockers

1. **Database:** provide valid application `DATABASE_URL` and migration `DIRECT_DATABASE_URL` for the intended test database. Run `npm run db:migrate` only against that database after confirming it is isolated and backed up as appropriate.
2. **Test users:** create/use safe seeker, landlord and admin accounts in the isolated database. Do not use production records for destructive tests.
3. **Refresh migration:** apply the additive migration before testing new refresh-token sessions.
4. **Email:** configure SMTP server-side (`EMAIL_PROVIDER=smtp`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`) and `EMAIL_FROM=denwters@gmail.com`. Do not place an App Password in source control.
5. **Google:** set `GOOGLE_CLIENT_ID` on the backend. In Google Cloud, enable Google Identity Services and add the exact frontend origins (local `http://localhost:5173` and `http://127.0.0.1:5173`, plus the production frontend origin) to Authorized JavaScript origins. This popup flow does not use a client secret or OAuth callback URL. Real sign-in remains untested until authorized credentials are supplied.

## 18. Exact commands used

```powershell
npm test
npm run build
Get-ChildItem server -Recurse -Filter *.js | ForEach-Object { node --check $_.FullName }
node --check js/api.js
node --check js/auth.js
npm run db:status
npm start
npm run dev
```

The local development API runs on port 3000 and Vite on port 5173. To enable actual account access, configure the database variables and apply the migration, then rerun the database-backed login, registration, role-isolation and browser scenarios above.
