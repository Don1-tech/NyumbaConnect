# PropertyConnect architecture separation audit and migration plan

## Stage 1: repository inventory and classification

| Existing file/folder | Responsibility | Destination | Required changes |
|---|---|---|---|
| `src/` | React homepage, router, auth features, frontend API/auth state, CSS | `frontend/src/` | Preserve feature code; use one Vite-configured API base and route through an auth page layout. |
| `index.html`, `about.html`, `browse.html`, `contact.html`, `help.html`, `privacy.html`, `property-details.html`, `terms.html` | Vite entry and existing public static pages | `frontend/` | Keep relative entry paths/build inputs; inject API configuration for classic browser scripts. |
| `auth/` | Login, registration, password reset/recovery, verification HTML pages | `frontend/auth/` | Preserve route paths and static page handlers; keep current auth provider/backend APIs. |
| `user/`, `landlord/`, `admin/` | Existing user, landlord and admin dashboard HTML interfaces | `frontend/user/`, `frontend/landlord/`, `frontend/admin/` | Update paths only where relocation changes relative file resolution; keep role and API behavior. |
| `css/`, `js/`, `shared/`, `assets/`, `public/` | Stylesheets, browser scripts, public assets and shared browser data | `frontend/` | Preserve the distinct root-source and `public/` build copies; check API URLs and asset paths for independent hosting. |
| `server/index.js` | Express API entry, CORS, routes, readiness, old static frontend hosting | `backend/server/index.js` | Remove static-site serving; keep API/health/readiness, uploads and explicit CORS. |
| `server/routes/`, `server/middleware/`, `server/services/` | API, authentication/authorization, validation and business logic | `backend/server/` | Preserve route mounting and internal relative imports. |
| `server/db/` | PostgreSQL pool, schema migration, seed, status, verification and admin bootstrap | `backend/server/db/` | Keep migration history and existing `DATABASE_URL`/`DIRECT_DATABASE_URL` behavior; never auto-run destructive operations. |
| `scripts/migrate-sqlite-to-postgres.js`, `scripts/inspect-sqlite.py`, `scripts/sqlite-to-json.py` | Offline data import/inspection tools | `backend/scripts/` | Correct paths to source and report; do not run against production during this migration. |
| `scripts/test-api.js`, `scripts/test-locations.js` | API smoke and backend location validation tools | `backend/scripts/` | Correct API origin defaults and import paths. |
| `test/auth.test.js`, `test/health.test.js`, `test/mpesa.test.js` | Backend route, readiness, integration and M-Pesa tests | `backend/tests/` | Update app/service imports. |
| `test/auth-client.test.js` | Browser API-client token/session tests | `frontend/tests/` | Update source path and keep browser-storage mocks. |
| `data/sqlite-migration-source-counts.json` | Database migration metadata | `backend/database/` | Preserve contents; no live data is modified. |
| `uploads/` | User property image storage | `backend/storage/` | Move local runtime storage under backend and update static upload serving and storage paths. |
| `backend-integration/API-CONTRACT.md` | Existing API integration reference | `backend/docs/API-CONTRACT.md` | Retain and reconcile with the actual base path and cross-origin API setup. |
| `.env.example` | Current mixed backend environment template | `backend/.env.example` | Keep private/server variables backend-only; add a separate frontend API URL example. |
| `package.json`, `package-lock.json` | Currently combined frontend/backend dependency and command set | Root orchestration manifest plus `frontend/` and `backend/` manifests/locks | Split dependency sets; root keeps dependency-free orchestration scripts only. |
| `vite.config.js` | Frontend build/dev server and API proxy | `frontend/vite.config.js` | Keep proxy for local development only; set public API URL at build time for production. |
| `render.yaml` | Current combined Node service deployment | Root | Define a separately deployable backend web service and frontend static service; retain the current database and require explicit cutover. |
| `README.md`, `reports/` | Project documentation and prior test/design reports | Root | Preserve existing reports; update root README with independent setup and safe deployment guidance. |
| `.gitignore` | Repository-wide generated/private files | Root | Ignore both application `node_modules`, frontend build output, backend uploads, and environment files. |
| `.playwright-mcp/`, screenshots and `NyumbaConnect-Migration-Review.zip` | Local browser evidence and pre-existing archive | Root, unchanged | These are not application source; retain without moving or deleting. |

### Audit findings

- The existing Express service serves `dist/` and the repository root, so a separate static frontend requires explicitly removing backend page serving without removing API endpoints.
- The React API helper and classic-script `API` helper both assume same-origin `/api`. The classic-script copies under `public/js/` and `js/` are not all identical and are intentionally retained as distinct build/source inputs.
- Kenya location data is consumed by browser forms and server-side validation/migration. The browser data remains in the frontend; backend validation/migration data must move inside the backend rather than importing a frontend module.
- Upload paths currently resolve relative to the repository-level `uploads/`; the backend must retain the `/uploads` endpoint while storing files under its own storage directory.
- Existing `render.yaml` describes one combined Node service and must be replaced with two services. The current service/database must remain until both new services are separately verified.
- No local `.env` file and neither `DATABASE_URL` nor `DIRECT_DATABASE_URL` is set in the process environment. A live database connection check cannot be run without credentials; no credential values were requested or printed.
- The worktree was already extensively modified before this task. A dedicated branch `architecture/frontend-backend-separation` was created without resetting, stashing, or cleaning those changes.

## Stage 2: migration plan

1. Move browser code, HTML routes, static assets and browser-only tests into `frontend/`, preserving the existing URL/file layout.
2. Move Express source, database tooling and tests, environment example, and upload storage into `backend/`. Keep server routes and existing migration logic intact; move the location catalog needed by backend validation/migration into backend-owned code.
3. Give each application an independent manifest and lockfile. Keep the root manifest dependency-free and limited to orchestration commands.
4. Configure one frontend API base: Vite environment configuration for React modules and an HTML-injected runtime value consumed by legacy classic scripts. Keep the Vite proxy solely as a local-development convenience.
5. Make the backend API-only, explicitly configure CORS from `CORS_ORIGIN`/`PUBLIC_URL`, retain `/api` and `/v1` routes, and serve uploaded images from backend storage.
6. Configure Render as one static frontend service and one Node backend service. Do not delete, change, or redirect the existing production service during this code migration.
7. Build and test both applications independently, run backend health/API tests and location tests, and attempt database checks only if a database URL is available.
8. Document the directory tree, file classification, required environment variables, API contract, deployment sequence, rollback and deliberate production cutover procedure.

## Migration safety boundaries

- No SQL migrations, seeds, imports, bootstrap scripts, deletes, or writes to production are run as part of file restructuring.
- The pre-existing SQLite archive, migration input files, user edits, reports and screenshots are retained.
- Render cutover is not performed by this repository change. New services must be deployed and verified before changing domains/traffic or retiring the existing service.

## Migration execution status

The staged code migration is implemented on `architecture/frontend-backend-separation`:

- Frontend pages, React source, browser scripts, styles, assets, public files and browser API-client tests now live in `frontend/`.
- Express, PostgreSQL access, route handlers, backend tests, operational scripts, backend environment template and upload storage now live in `backend/`. The backend owns its location catalog instead of importing frontend files.
- Frontend and backend have independent manifests and lockfiles. The root package is dependency-free orchestration.
- React and classic-script clients share the configured backend origin. Vite injects `VITE_API_BASE_URL` into static HTML entries; its proxy remains development-only. Uploaded image paths resolve against the backend origin.
- Express is API-only, keeps `/api`, `/v1`, health/readiness and `/uploads`, and uses an explicit credentialed CORS allowlist.
- `render.yaml` describes separate Node API and static frontend services, with frontend route rewrites for existing public and account paths.
- `README.md` documents independent setup, environment boundaries and a staged, reversible production cutover.

### Verification

- Frontend production build: passed. Vite reports existing classic scripts as intentionally non-bundled; those scripts are copied into the static build and remain served at their existing paths.
- Frontend tests: 4 passed, including configured backend-origin and upload URL behavior.
- Backend tests: 44 passed, including health/readiness, API validation, CORS and API-only routing.
- Backend location validation: 47 counties and 350 sub-counties passed.
- Independent backend process startup and live `GET /api/health`: passed; `/api/ready` returned the expected 503 because no database URL is configured.
- Browser inspection of built login and registration pages verified visible sticky headers, semantic homepage logo links, auth navigation, mobile menu operation, responsive stacking and no horizontal overflow. Clicking the registration logo navigated to `/`; local Sign In and Sign Up route aliases resolved to their respective auth pages.
- Vite route check confirmed `/rent?countyCode=047&purpose=sale` redirects to `/browse.html?purpose=sale&countyCode=047`.
- The production API origin was injected into generated HTML with a non-secret test URL, then the normal build output was restored.

### Remaining external verification

- No `DATABASE_URL` or `DIRECT_DATABASE_URL` is configured in the environment. Therefore Neon connectivity, authenticated database-backed workflows and production API reads could not be verified. No database migration, import, seed, administrator bootstrap or record mutation was run.
- Google OAuth credentials and deployed service origins are not configured. OAuth, email, payments, Cloudinary and live cross-origin integration remain deployment-time checks.
- Render services have not been created or deployed, and no production DNS/domain cutover has occurred. Follow the safe cutover sequence in the root README only after the external prerequisites are confirmed.
