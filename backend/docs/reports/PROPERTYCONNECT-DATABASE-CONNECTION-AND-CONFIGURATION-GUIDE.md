# PropertyConnect Database Connection and Configuration Guide

## Backend environment

Copy `backend/.env.example` to `backend/.env` and set values privately. Do not put backend secrets in the frontend or commit `.env`.

Use an isolated test database for development. `DATABASE_URL` is used for application queries; `DIRECT_DATABASE_URL` is used for migrations when configured. `PUBLIC_URL` and `CORS_ORIGIN` refer to the frontend origin(s).

## Existing source files

- `backend/server/db/index.js` — authoritative `pg` pool and transaction module.
- `backend/server/db/migrate.js` — additive migrations.
- `backend/server/db/status.js` — database status command.
- `backend/server/index.js` — API entry point.
- `backend/server/routes/auth.js` — database-backed authentication.
- `backend/.env.example` — placeholder configuration template.
- `frontend/vite.config.js` — proxies `/api` to the Express server locally.

## Windows setup

1. Open the project in VS Code.
2. Copy `backend/.env.example` to `backend/.env`.
3. Configure an isolated test database connection string privately. Never paste credentials into chat or source control.
4. Start the backend: `npm --prefix backend start`.
5. Start Vite: `npm --prefix frontend run dev`.
6. Verify: `curl.exe http://127.0.0.1:3000/api/ready`.
7. Run migrations only after confirming the target database: `npm --prefix backend run db:migrate`.
8. Verify migration/data state with `npm --prefix backend run db:verify`.

## Neon

Open the existing Neon project and choose the correct project and branch. Use a pooled connection string for `DATABASE_URL` and direct/non-pooled string for `DIRECT_DATABASE_URL` only when migrations or pooler limitations require it. SSL must remain enabled.

## Render

Add required backend variables in the backend Render service environment. Set `NODE_ENV=production`, `PUBLIC_URL` and `CORS_ORIGIN` to the exact frontend origin. Add secrets only in Render. Redeploy/restart, then verify `/api/health` and `/api/ready`.

## Google

Set `GOOGLE_CLIENT_ID` in the backend only. The current implementation uses Google Identity Services ID-token verification and does not require a client secret or callback URL. Add exact frontend origins to Google Authorized JavaScript origins.

## Verification commands

```powershell
npm --prefix backend run db:status
npm --prefix backend run db:migrate
npm --prefix backend run db:verify
curl.exe http://127.0.0.1:3000/api/health
curl.exe http://127.0.0.1:3000/api/ready
npm --prefix backend test
```

## Blocker

No `.env` or live database credentials are present in this environment. Database, real login and migration tests remain BLOCKED until credentials are supplied and authorization is given.
