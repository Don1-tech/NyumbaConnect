# PropertyConnect

PropertyConnect is a Kenyan property marketplace with a separately deployable React/Vite frontend and Express/PostgreSQL backend. The backend remains the sole authority for authentication, permissions, business rules and database access.

## Repository layout

- `frontend/` contains the public site, authentication and dashboard pages, browser scripts, React application, styles, assets and frontend tests.
- `backend/` contains the Express API, authentication and business logic, PostgreSQL access, migration/import tooling, backend tests and upload storage.
- Frontend design and authentication evidence is under `frontend/docs/`; backend and migration records are under `backend/docs/`.
- Root files are limited to repository/deployment configuration and this guide. Each application owns its dependencies and lockfile.

## Local development

Requirements: Node.js 18+ and npm. From the repository root, install each app independently from its own lockfile:

```sh
npm --prefix frontend ci
npm --prefix backend ci
```

Copy `backend/.env.example` to `backend/.env` and configure local PostgreSQL and any integrations you need. Copy `frontend/.env.example` to `frontend/.env`; leave `VITE_API_BASE_URL` empty for local development so the Vite `/api` proxy reaches `http://127.0.0.1:3000`.

Run the services in separate terminals:

```sh
npm --prefix backend run dev
npm --prefix frontend run dev
```

The frontend is available on Vite's local URL. Backend liveness is `http://localhost:3000/api/health`; readiness, including PostgreSQL connectivity, is `http://localhost:3000/api/ready`.

## Independent application commands

| Purpose | Command |
|---|---|
| Frontend production build | `npm --prefix frontend run build` |
| Frontend tests | `npm --prefix frontend test` |
| Backend tests | `npm --prefix backend test` |
| Backend location catalog validation | `npm --prefix backend run test:locations` |
| Start backend | `npm --prefix backend start` |
| Database status / verification | `npm --prefix backend run db:status` / `db:verify` |

Database migration, SQLite import, demo seeding and administrator bootstrap are deliberate, state-changing operations. They are not run by install, build, startup or tests. Do not run them against production without an independently approved backup and migration window. The SQLite import script writes to PostgreSQL; it is not a read-only connectivity check.

The legacy `backend/scripts/test-api.js` smoke script creates and updates viewing, enquiry and favourite records. Run it only against an isolated disposable test database, never against production.

## API and environment boundary

The frontend uses `VITE_API_BASE_URL` as the backend origin (without `/api`). React requests and classic-script requests use the same configured API origin; when unset, they use same-origin `/api`, which the Vite development proxy forwards locally. Production builds must set `VITE_API_BASE_URL` to the backend's deployed origin. Uploaded images under `/uploads/` are resolved against that backend origin.

The API contract is documented in `backend/docs/API-CONTRACT.md`. The backend exposes `/api` and its compatibility `/v1` routes, JSON error responses, `/api/health`, `/api/ready`, and `/uploads`. `CORS_ORIGIN` must contain the exact deployed frontend origin or comma-separated allowed origins; wildcard CORS is intentionally rejected. Set backend `PUBLIC_URL` to the frontend origin so verification and password-reset links return to the frontend. No private backend variables should be added to Vite-prefixed configuration.

The server-side environment checklist and placeholders are in `backend/.env.example`. The frontend example contains only its API URL and optional development-proxy target. Never commit actual database credentials, tokens, OAuth secrets, SMTP credentials, payment keys or storage secrets.

## Database and production data safety

The service uses `DATABASE_URL` for application queries and prefers `DIRECT_DATABASE_URL` for explicit schema migrations when available. No database URL is checked into this repository. No production database operation is performed by this separation change. The backend's migration/import/bootstrap commands remain separate and explicit; no tables, users, administrator accounts, properties or subscriptions are reset or deleted by the application startup.

Production local disk is not durable across service replacement; use the configured Cloudinary integration for persistent property images. Do not move production uploads or change database connection strings as part of a frontend/backend deployment.

## Render deployment and safe cutover

`render.yaml` describes:

- `propertyconnect-api`: Node service rooted at `backend/`, installs with `npm ci`, starts with `npm start`, and uses `/api/health` for liveness.
- `propertyconnect-frontend`: static service rooted at `frontend/`, builds with `npm ci && npm run build`, publishes `dist/`, and sets `VITE_API_BASE_URL` at build time.

Before deploying, configure backend `DATABASE_URL`, `DIRECT_DATABASE_URL` when required, `CORS_ORIGIN` (the exact frontend origin), `PUBLIC_URL` (frontend origin), JWT/HMAC secrets, and only the integrations in use. Set the frontend's `VITE_API_BASE_URL` to the new backend origin. Configure Google authorized origins and M-Pesa callback URLs for the intended deployed hosts. Use production Cloudinary credentials for durable image storage. The Render blueprint uses `sync: false` for deployment-specific values; it does not contain production secrets or select a production database.

Safe cutover sequence:

1. Keep the existing Render service and domain routing unchanged while creating the two new services.
2. Deploy the backend against the existing database only after confirming the configured database targets and making a provider-side backup. Do not run schema/import/seed commands merely to deploy.
3. Check `/api/health`, `/api/ready`, CORS preflight from the new frontend origin, and representative non-mutating API reads. Verify authentication, uploads and callbacks with approved test accounts/sandbox integrations.
4. Deploy the frontend with its backend origin configured and test login, registration, recovery/verification links, role-protected routes and property browsing on desktop and mobile.
5. Switch a staging/custom hostname or a controlled percentage of traffic first. Monitor API errors, database connections, email, payments and uploads before changing production DNS.
6. Preserve the old service and rollback path until the new pair has passed the agreed observation period. Rollback by restoring the prior routing/service; do not roll back by resetting or replacing the database.

Production migration state, records and traffic are deliberately outside this code change. Database connectivity or end-to-end production behavior must not be claimed without configured credentials and explicit safe verification.
