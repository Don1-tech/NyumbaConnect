# NyumbaConnect

NyumbaConnect is a Kenyan property marketplace built with React/Vite, Express, PostgreSQL/Neon, JWT authentication and PostgreSQL-backed business workflows.

## Requirements

- Node.js 18 or 20 LTS (Node 24 is usable for application code but native SQLite bindings are not assumed)
- A Neon PostgreSQL database or another PostgreSQL database
- Python 3 with the built-in `sqlite3` module for SQLite imports

## Local setup

```bash
npm install
cp .env.example .env
npm run build
npm start
```

Set `DATABASE_URL` before using database-backed routes. No destructive migration runs on application startup.

## PostgreSQL setup

Neon supports a pooled application connection and an optional direct migration connection:

```text
DATABASE_URL=postgresql://...-pooler.neon.tech/database?sslmode=require
DIRECT_DATABASE_URL=postgresql://...neon.tech/database?sslmode=require
```

Create or update the schema deliberately:

```bash
npm run db:migrate
npm run db:status
npm run db:verify
```

Migrations use parameterized SQL and `ON CONFLICT`/idempotent DDL where applicable.

## Existing SQLite import

A timestamped recoverable SQLite checkpoint is kept outside source control under `data/`. The live SQLite database is read-only from the importer:

```bash
npm run db:import-sqlite
```

The importer uses Python's built-in `sqlite3` module, does not modify the source database, preserves IDs, and writes `data/sqlite-to-postgres-report.json`. Destination and source counts are included in the report. Run migrations first.

## Administrator bootstrap

Set `INITIAL_ADMIN_EMAIL` and `INITIAL_ADMIN_PASSWORD`, then run:

```bash
npm run admin:bootstrap
```

The password needs at least 16 characters, including uppercase, lowercase, a number and a symbol. The command refuses to create a second admin.

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Vite development server |
| `npm run dev:server` | Express server with Node watch mode |
| `npm run build` | Production frontend build |
| `npm start` | Express API and frontend server |
| `npm run db:migrate` | Apply PostgreSQL schema |
| `npm run db:seed` | Seed demo data only when explicitly enabled |
| `npm run db:status` | PostgreSQL connection check |
| `npm run db:verify` | Verify destination table counts |
| `npm run db:import-sqlite` | Import the existing SQLite database |
| `npm run admin:bootstrap` | One-time initial admin creation |
| `npm test` | Node test suite |
| `npm run test:api` | Existing API smoke script |

## Environment variables

The complete placeholder list is in `.env.example`. Secret values must never be committed.

Required in production:

- `DATABASE_URL`
- `DIRECT_DATABASE_URL` for migrations
- `JWT_SECRET`
- `LANDLORD_ID_HMAC_KEY`
- `CORS_ORIGIN`
- `PUBLIC_URL`

M-Pesa variables:

- `MPESA_ENV`
- `MPESA_CONSUMER_KEY`
- `MPESA_CONSUMER_SECRET`
- `MPESA_PASSKEY`
- `MPESA_SHORTCODE`
- `MPESA_CALLBACK_URL`
- `MPESA_CALLBACK_SECRET`

Email:

- `EMAIL_PROVIDER=smtp`
- `SMTP_HOST`
- `SMTP_PORT`
- `SMTP_USER`
- `SMTP_PASS`
- `EMAIL_FROM`

Image storage:

- `STORAGE_PROVIDER=local` locally
- `STORAGE_PROVIDER=cloudinary` in production
- `CLOUDINARY_CLOUD_NAME`
- `CLOUDINARY_API_KEY`
- `CLOUDINARY_API_SECRET`

## Payment behavior

Subscriptions are activated only by a matching, successful Daraja callback that references a known pending payment and exact server-calculated plan amount. Callback processing is idempotent and transactional. Browser payment success claims are never trusted.

## Image storage

Local development stores uploads in `uploads/properties/`. Production should use Cloudinary; `STORAGE_PROVIDER=cloudinary` rejects incomplete credentials. Existing external/local image URLs remain represented by `property_images.url`.

## Render deployment

1. Create a Render Web Service from `render.yaml`.
2. Configure Neon `DATABASE_URL` and `DIRECT_DATABASE_URL`.
3. Configure a strong JWT secret and landlord identity HMAC secret.
4. Configure CORS and public URL.
5. Configure Cloudinary or keep local only for temporary testing.
6. Run `npm run db:migrate` once from a secure migration environment.
7. Optionally run `npm run db:import-sqlite` once.
8. Run `npm run admin:bootstrap` once.
9. Deploy with `npm run build && npm start`.

Health:

- `/api/health`: process liveness
- `/api/ready`: PostgreSQL readiness

## Rollback

Before migration, recover from `data/nyumbaconnect-pre-migration-*.db` or `data/nyumbaconnect-verified-20261214-004626.db`. Never point production back to SQLite as a competing database. Application rollback uses the previous Git/Render deployment and the PostgreSQL migration backup or snapshot.

## Security notes

- SQL uses parameterized PostgreSQL placeholders.
- Passwords use bcrypt.
- Admin endpoints require server-side role checks.
- Cross-user listing, enquiry and viewing access is checked.
- National identity values are not stored; landlord deduplication uses HMAC-SHA256.
- No payment, password, reset or database secrets are logged.
