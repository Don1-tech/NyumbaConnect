# PropertyConnect React Architecture and Branding Report

## React entry points

- `src/main.jsx` — mounts React and installs `BrowserRouter` and `AuthProvider`.
- `src/app/AppRouter.jsx` — canonical React route configuration.
- `src/app/guards/ProtectedRoute.jsx` — role-aware React routing guard.
- `src/features/auth/context/AuthContext.jsx` — shared session state.
- `src/features/auth/pages/LoginPage.jsx` — React login page.
- `src/features/auth/pages/RegisterPage.jsx` — React registration page.
- `src/features/auth/pages/AuthBrandPanel.jsx` — shared split-screen brand panel.
- `src/shared/services/api.js` — shared React API client.
- `src/HomePage.jsx` — canonical React homepage.

## Routing

The React app owns `/`, `/login`, `/register`, and dashboard guard routes. Express redirects `/login` and `/register` to canonical React routes. Legacy `.html` pages remain compatibility surfaces and dashboard redirects.

## Styling

React auth pages reuse `css/auth.css` and existing design tokens. The legacy public HTML still owns compatibility styles; the React homepage retains `src/styles.css`.

## Branding

User-facing titles, metadata, page copy, auth copy, dashboards and email templates now use PropertyConnect. The support email and API production hostname remain legacy identifiers until explicitly reconfigured.

## Technical identifiers retained

- Package name `propertyconnect-property-marketplace`
- Health service `propertyconnect`
- Legacy `propertyconnect` database filenames and migration sources
- Cloudinary folder `propertyconnect/properties`
- Legacy support/API domains `propertyconnect.co.ke`
- Existing environment, table and API compatibility names

These identifiers are documented as technical compatibility values and were not blindly renamed.
