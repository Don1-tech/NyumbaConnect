# NyumbaConnect — Full-Stack Property Marketplace (Kenya)

Production-oriented property listing platform with **separate landlord and house-seeker experiences**, real backend API, SQLite database, JWT authentication, viewing bookings, enquiries, notifications and subscription architecture.

**Stack:** Node.js (Express) · React + Vite homepage · SQLite (better-sqlite3) · existing HTML/CSS/JS account and dashboard pages  
**Currency:** KES · **Payments:** M-Pesa (Daraja adapter) + PayPal hooks  

---

## Quick start

```bash
# 1. Install dependencies (Node 18+)
cd property-marketplace
npm install

# 2. Configure environment
cp .env.example .env
# Edit .env. Use unique random values for JWT_SECRET and LANDLORD_ID_HMAC_KEY.

# 3. Create/update the database schema
npm run db:migrate

# 4. Create the first administrator using one-time environment variables:
#    INITIAL_ADMIN_EMAIL and INITIAL_ADMIN_PASSWORD (at least 16 characters)
npm run admin:bootstrap

# 5. Build the React homepage and start the API + frontend server
npm run build
npm start
```

Open **http://localhost:3000**

For homepage development, run the API in one terminal and Vite in another:

```bash
npm run dev:server
npm run dev
```

Vite runs at **http://localhost:5173** and proxies API requests to the Express server at **http://localhost:3000**.

---

## Implemented workflows

### Backend API (`/api/...`)
- **Auth:** renter/landlord registration, login, logout, profile, password reset and email verification endpoint. Public admin registration is rejected.
- **Locations:** shared 47-county, 350-sub-county catalog; county/sub-county selectors; additive SQLite catalog migration.
- **Users:** profile updates, admin user list/suspension, landlord review state, audit history and identity HMAC deduplication.
- **Properties:** search/filter, full details require a verified account, create/update/delete, publish/unpublish and server-side KES limits.
- **Property images:** multipart upload, delete  
- **Viewings:** customer requests are free; creation and status updates are persisted.
- **Enquiries:** customer enquiries are free; creation and status updates are persisted.
- **Favourites:** customers can save listings without a subscription.
- **Notifications:** list, unread count, mark read / read-all — created on viewing & enquiry events  
- **Subscriptions:** rental KES 3,000/month and sale KES 10,000/month; one-time verified-landlord 48-hour trial; category-specific entitlements and listing limits.
- **Payments:** M-Pesa STK initiation and idempotent callback correlation; subscriptions activate only after a confirmed, amount-matched provider callback. No simulated payment success.
- **Administration:** monthly plan price/availability/limits and listing price caps have protected, audited API settings.
- **Dashboards:** landlord / seeker / admin analytics endpoints  

### Database
SQLite schema migrations are additive and preserve existing records. New location catalog, landlord entitlements, trial claims, verification history, audit log and plan tables are created by `server/db/migrate.js`.

### Frontend
- React-powered, responsive homepage with live featured listings and search links into the existing browse flow
- Vite development server and production build served by Express
- Existing browse, property details, authentication, and role-specific dashboard pages remain available
- Public browse + filters load active published listings from the API; guest results are previews.
- Property details, favourites, enquiries and viewing requests use authenticated API routes.
- Landlord: multi-step listing drafts, category subscription page and listing management.
- Renter/buyer features are free.
- Admin overview from API  
- Backend role guards and ownership checks; JWTs are versioned so logout/password reset invalidates existing tokens.

### Security
- bcrypt password hashing, strong production JWT configuration and auth request rate limiting.
- Server-enforced role guards, landlord ownership checks and category entitlements.
- Sensitive landlord identity numbers are not stored; deduplication uses a keyed HMAC.
- Rent/sale price ceilings and inactive/expired entitlement checks run on the backend.
- Image upload size and declared-type limits.

---

## External credentials (you supply later)

| Variable | Purpose |
|----------|---------|
| `MPESA_CONSUMER_KEY` / `SECRET` / `PASSKEY` / `SHORTCODE` | Safaricom Daraja STK Push |
| `MPESA_CALLBACK_URL` and `MPESA_CALLBACK_SECRET` | Protected payment confirmation callback |
| `LANDLORD_ID_HMAC_KEY` | At least 32 random characters; required for landlord deduplication |
| `JWT_SECRET` | At least 32 random characters; required in production |
| `EMAIL_PROVIDER` / `SMS_PROVIDER` | Delivery adapters still need implementation and credentials |

Real payment processing stays unavailable until Daraja credentials, a public HTTPS callback and callback secret are configured. The application never activates paid entitlements from a browser response or development flag.

---

## Scripts

| Command | Description |
|---------|-------------|
| `npm start` | Run API + serve frontend on port 3000 |
| `npm run db:migrate` | Create/update SQLite schema |
| `npm run db:seed` | Seed demo users, subs, 12 sample listings |
| `npm run admin:bootstrap` | Create the first administrator once from environment variables |
| `npm run test:locations` | Verify all counties, sub-counties, IDs, aliases and invalid combinations |
| `npm run test:api` | Run API smoke tests (server must be up) |

---

## Project layout

```
property-marketplace/
├── server/
│   ├── index.js           # Express app
│   ├── db/migrate.js      # Schema
│   ├── db/seed.js         # Demo data
│   ├── middleware/auth.js
│   ├── services/          # properties, notifications, mpesa
│   └── routes/            # auth, properties, viewings, …
├── js/                    # Frontend modules (api.js, auth.js, …)
├── css/                   # Existing design system (unchanged)
├── auth/ landlord/ user/ admin/  # Role-specific pages
├── uploads/properties/    # Local image storage
├── shared/kenya-locations.js # Shared county and sub-county catalog
├── data/nyumbaconnect.db  # Created/updated additively by migrate
├── .env.example
└── README.md
```

---

## Testing checklist (manual)

1. `npm start` → open http://localhost:3000.
2. Verify guest browse previews and county/sub-county filters.
3. Use a configured email verification flow before testing authenticated customer actions.
4. Configure M-Pesa sandbox credentials and callback URL before testing paid entitlements.
5. Test landlord verification and trial activation through an authorized admin workflow.

---

## Limitations / remaining work

- **Email/SMS delivery and OTP issuance** are not wired; production registration cannot complete email/phone verification without adapters.
- **Landlord document collection and secure evidence review** are not implemented. The API review state is not a substitute for an evidence workflow.
- **Admin moderation UI, audit-history UI, payment-reconciliation UI, reminders and automated renewal notices** remain incomplete.
- **M-Pesa production integration** still needs provider credentials, a reachable HTTPS callback and operational testing.
- **Map pins / geospatial search** are not implemented.
- **Production launch is not yet verified**; native SQLite ABI mismatch in the current environment prevents live API startup and end-to-end testing.

---

## Licence

Proprietary / evaluation. Replace branding and secrets before production.
