# SmartBus — Live Bus Tracking Application

SmartBus is a full-stack web application built from `docs/PRD.md` and `docs/TRD.md`.
Passengers search buses, view routes and stops on an OpenStreetMap map, and see the latest location with a stale-data warning. Assigned drivers share their browser GPS only after pressing Start tracking. Administrators manage buses, drivers, routes, stops, and assignments.

- **Frontend:** React 18, Vite 6, Tailwind CSS, Leaflet, React Leaflet, Firebase Web SDK
- **Backend:** Node.js 22+, Express 4
- **Production data layer:** Firebase Authentication, Firebase Realtime Database, Firebase Admin SDK
- **Demo data layer:** in-memory Express store or browser local storage, with simulated bus movement

## Hosted demo

The public demo is deployed with GitHub Pages in browser-only demo mode:

**https://shivareddy40473-cmyk.github.io/smartbus/**

This hosted demo uses simulated bus locations. Data stays in the browser's local storage. It does not collect real GPS or use a shared server.
The Firebase live mode and Express backend are included in the repository, but the public Pages site does not run the backend because GitHub Pages serves static files only.

## Features

- **Passenger dashboard:** search by bus number, bus ID, route name, or route ID; interactive map; bus details; last-updated time and age; route stop list; approximate ETA to stops and the end stop when tracking and speed data are available; clear stale or unavailable messages.
- **Driver dashboard:** assigned bus and route; Start/Stop tracking controls; browser GPS permission status; last successful update; visible tracking state; throttled GPS uploads (5 seconds by default); clear messages for denied, unavailable, or failed GPS.
- **Bus services and timetable:** every passenger can open the **Services** tab or the "All bus services" section on the passenger dashboard to see all 128 bus services (number, bus type, destination, departure time) and filter them. The **Timetable** tab shows the 38 college transport routes and 533 stops from the student transport timetable. The map also draws every demo route at the same time.
- **Express API:** bus, route, stop, location, tracking, auth profile, and admin endpoints with role checks and input validation. Only the driver assigned to a bus can send its location.
- **Firebase mode:** verifies Firebase ID tokens on the server, reads the role and driver assignment from trusted Realtime Database records, stores only the latest location per bus, and lets the frontend subscribe to `/busLocations` for live map updates.
- **Least-privilege rules:** `firebase/database.rules.json` allows only admins to manage data and only assigned drivers or admins to write bus locations. Passengers cannot write locations.

## Project structure

```text
Live-Bus-Tracking/
├── frontend/                     # React + Vite app
│   ├── src/
│   │   ├── components/           # StatCard, StatusBadge, ServicesExplorer
│   │   ├── data/                 # Sample demo data, services.json, timetable.json
│   │   ├── hooks/                # Data subscription/refresh hook
│   │   ├── maps/                 # Leaflet map
│   │   ├── pages/                # Passenger, Driver, Admin dashboards, Timetable, Services
│   │   ├── services/             # API, demo store, Firebase, GPS simulator
│   │   └── App.jsx
│   └── vite.config.js
├── backend/
│   ├── controllers/              # Request handlers and business rules
│   ├── middleware/               # Demo and Firebase token authentication
│   ├── routes/                   # REST API routes
│   ├── services/                 # Repository, in-memory store, Firebase, simulator
│   ├── tests/                    # API and security tests
│   └── server.js
├── e2e/                          # Browser tests (Playwright Core + installed Chrome)
├── firebase/
│   └── database.rules.json       # Realtime Database security rules
├── docs/                         # PRD and TRD
├── datasets/                     # Parsed student timetable (processed/timetable.json)
├── scripts/                      # Python parsers for the service list and timetable PDF
├── .env.example
├── firebase.json
├── render.yaml                   # Render Blueprint for the full-stack deployment
└── package.json                  # Root test/build scripts
```

## Three ways to run

| Mode | Frontend config | Backend config | Data | Use |
| --- | --- | --- | --- | --- |
| Browser-only demo | no `VITE_API_BASE_URL` | not needed | Browser local storage + JS simulator | Quick UI review, GitHub Pages |
| Backend demo | `VITE_API_BASE_URL=/api` and `VITE_DEMO_AUTH=true` | `DEMO_AUTH=true`, `NODE_ENV` not `production` | In-memory Express store + server simulator | Local full-stack demo |
| Firebase live | `VITE_API_BASE_URL` + Firebase Web config | `NODE_ENV=production` + Firebase Admin config | Firebase Auth + Realtime Database | Real deployment |

The backend refuses to start in production if `DEMO_AUTH=true` or if Firebase Admin credentials are missing.

## Install

Requirements: Node.js 22 or newer (tested on Node 26) and npm.

```bash
npm run install:all
npm install
```

`npm run install:all` installs `frontend` and `backend` dependencies. The root `npm install` installs `playwright-core` for browser tests.

## 1. Browser-only demo (quickest)

```bash
npm --prefix frontend run dev
```

Open http://localhost:5173. No environment file is needed.

Demo accounts are selected on the sign-in screen:

- **Passenger:** search and track buses.
- **Drivers:** Ravi Kumar (`DRV001`, assigned to `BUS101`), Sita Devi (`DRV002`, assigned to `BUS102`), and Unassigned Driver (`DRV003`).
- **Administrator:** can manage all data.

Demo sign-in does not use a password. BUS101 and BUS102 move while tracking is active. BUS201 is inactive and shows stale location data. Use **Reset demo data** on the sign-in page to clear browser-local changes.

For a production build with the same behavior:

```bash
npm run build
npm --prefix frontend run preview
```

## 2. Full-stack demo with the Express API

Create a root `.env` from `.env.example` and set:

```env
PORT=4000
CORS_ORIGIN=http://localhost:5173,http://localhost:4000
DEMO_AUTH=true
VITE_API_BASE_URL=http://localhost:4000/api
VITE_DEMO_AUTH=true
```

Then run two terminals:

```bash
# Terminal 1 — API (reads ../.env)
npm --prefix backend run dev

# Terminal 2 — React dev server
npm --prefix frontend run dev
```

Open http://localhost:5173. The header shows **Backend demo: simulated data**. The Express API runs at `http://localhost:4000` and exposes `GET /api/health`.
The backend simulator moves tracking buses every 5 seconds by default. The browser GPS watch still works; fresh browser GPS updates are not overwritten by the simulator.

Do not set `VITE_DEMO_AUTH=true` for a public production build. Demo auth trusts request headers and is only for local use.

## 3. Firebase live mode

### 3.1 Firebase console setup

1. Create a Firebase project and a Web app. Copy the Web App config values.
2. Enable **Authentication → Sign-in method → Email/Password**.
3. Create a **Realtime Database** and copy its URL (for example `https://your-project-default-rtdb.firebaseio.com`).
4. Create a service account: **Project settings → Service accounts → Generate new private key**. Save the JSON file outside Git. Do not commit it.

### 3.2 Root `.env`

```env
PORT=4000
CORS_ORIGIN=http://localhost:5173
DEMO_AUTH=false
FIREBASE_PROJECT_ID=your-project-id
FIREBASE_DATABASE_URL=https://your-project-default-rtdb.firebaseio.com
FIREBASE_SERVICE_ACCOUNT_PATH=C:/absolute/path/to/service-account.json
# Optional, for the first admin only. Remove the password after bootstrapping.
BOOTSTRAP_ADMIN_EMAIL=admin@example.com
BOOTSTRAP_ADMIN_PASSWORD=a-strong-password

VITE_API_BASE_URL=http://localhost:4000/api
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
VITE_FIREBASE_DATABASE_URL=https://your-project-default-rtdb.firebaseio.com
VITE_FIREBASE_PROJECT_ID=your-project-id
VITE_FIREBASE_APP_ID=...
```

For a single-origin deployment where Express serves the built frontend, set `VITE_API_BASE_URL=/api` at build time.

You can use `FIREBASE_SERVICE_ACCOUNT_JSON` instead of a file path if your host provides only environment variables. Keep the JSON on one line or let the host encode newlines correctly.

### 3.3 Start and seed

```bash
npm --prefix backend run dev
npm --prefix frontend run dev
```

On startup with `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD`, the backend creates or reuses that Firebase Auth user and gives it the `admin` role in `/users/{uid}`.

1. Sign in at http://localhost:5173 with the bootstrap admin email and password.
2. In **Admin → Stop management**, add stops (ID, name, latitude, longitude).
3. Add at least one route using at least two existing stop IDs.
4. Add a bus and select its route.
5. Add a driver with a unique Driver ID, email, and temporary password (6+ characters). Assign a bus. In Firebase mode the backend creates the Firebase Auth user with that Driver ID as its UID and writes `/drivers/{driverId}` and `/users/{driverId}`.
6. A new passenger can use **Create account** on the sign-in page. Registration always creates the `passenger` role.
7. The driver signs in with the driver email and password, confirms the assigned bus, grants location permission, and presses **Start tracking**.
8. A passenger on another device sees the marker move through the Realtime Database subscription.

### 3.4 Test locally with the Firebase Emulator Suite

You can test the Firebase path without a cloud project. This needs Node.js, network access for `npx firebase-tools`, and Java 25 or newer.

Start the Auth and Realtime Database emulators from the repository root:

```bash
npx firebase-tools emulators:start --only auth,database --project demo-smartbus
```

Then set these values in the root `.env` (no service account is needed):

```env
PORT=4000
DEMO_AUTH=false
FIREBASE_PROJECT_ID=demo-smartbus
FIREBASE_DATABASE_URL=https://demo-smartbus-default-rtdb.firebaseio.com
FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099
FIREBASE_DATABASE_EMULATOR_HOST=127.0.0.1:9000
BOOTSTRAP_ADMIN_EMAIL=admin@smartbus.test
BOOTSTRAP_ADMIN_PASSWORD=admin123456

VITE_API_BASE_URL=http://localhost:4000/api
VITE_FIREBASE_API_KEY=demo-api-key
VITE_FIREBASE_AUTH_DOMAIN=demo-smartbus.firebaseapp.com
VITE_FIREBASE_DATABASE_URL=https://demo-smartbus-default-rtdb.firebaseio.com
VITE_FIREBASE_PROJECT_ID=demo-smartbus
VITE_FIREBASE_APP_ID=1:1:web:smartbus
VITE_FIREBASE_USE_EMULATOR=true
```

Start the backend and frontend as in section 3.3. Sign in with the bootstrap admin email and password. The emulator data is lost when the emulators stop.

The automated test `npm run test:firebase` starts the emulators, the backend, and the browser by itself.

### 3.5 Publish the database rules

Rules live in `firebase/database.rules.json`. Publish them with the Firebase CLI:

```bash
npx firebase-tools login
npx firebase-tools deploy --only database --project your-project-id
```

Or paste the file contents into **Realtime Database → Rules → Publish**. The backend Admin SDK bypasses rules, so server checks are still the main guard. The rules add defense in depth for direct client access.

### 3.6 Data paths

```text
/users/{userId}          profile and role (passenger | driver | admin)
/drivers/{driverId}      driver record and assignedBusId
/buses/{busId}           bus record
/routes/{routeId}        ordered stopIds
/stops/{stopId}          name and coordinates
/busLocations/{busId}    latest latitude, longitude, accuracy, speedKmh, heading, tracking, source, updatedAt
```

Only the latest location for each bus is stored. The application does not keep a location history. A retention policy for future history features should be defined before adding any.

## API summary

Public reads: `GET /api/buses`, `GET /api/buses/:id`, `GET /api/routes`, `GET /api/routes/:id`, `GET /api/stops`, `GET /api/buses/:id/location`, `GET /api/services`, `GET /api/timetable`.

Authentication helpers: `POST /api/auth/login` (demo only), `GET /api/auth/me` (authenticated), `POST /api/auth/register` (authenticated, passenger profile).

Driver only (assigned bus required): `POST /api/buses/:id/location`, `POST /api/buses/:id/tracking/start`, `POST /api/buses/:id/tracking/stop`.

Admin only: `GET /api/admin/overview`, `GET/POST /api/admin/drivers`, `GET/POST /api/admin/stops`, `POST /api/admin/routes`, `POST /api/admin/buses`, `PUT/DELETE /api/admin/buses/:id`, `POST /api/admin/assignments`.

Validation: coordinate ranges, non-negative accuracy, speed 0–200 km/h, heading 0–360 degrees, active bus required for tracking/location updates, server-assigned `updatedAt`, and bus/route/stop reference checks. Only the assigned driver may post location updates; passengers and admins receive `403`.

## Tests

```bash
# API/security tests + production build
npm test

# Browser tests: local demo and Express backend demo, using installed Chrome
npm run test:e2e

# Firebase live path on the local emulators (needs Java 25+ and npx firebase-tools)
npm run test:firebase

# Smoke test the deployed site (defaults to the hosted demo URL)
npm run test:deployed

# Or test another URL
SMARTBUS_URL=https://shivareddy40473-cmyk.github.io/smartbus/ npm run test:deployed
```

On Windows Git Bash, set `CHROME_PATH` if Chrome is not in a standard location.

### Automated coverage

- API: public reads (including the bus service list and the student timetable); unauthenticated, passenger, admin, and unassigned-driver location posts; assigned-driver updates with server timestamps; invalid coordinates and telemetry; inactive-bus rejection; malformed JSON; tracking start/stop permissions; admin authorization; bus create/update/delete; driver assignment and reassignment; driver/route/stop CRUD; passenger registration; CORS allowlist; production refusal of demo auth and missing Firebase config.
- Browser, local demo: landing page; passenger search by bus number and route; bus details; map markers and route stops; approximate ETA; stale and unavailable warnings; no-result search; driver GPS permission granted, denied, and unsupported; Start/Stop/Start tracking; persistence across reload; reset demo data; admin CRUD, duplicate rejection, invalid stop coordinates, assignment clearing; mobile width overflow check.
- Browser, backend demo: API-backed data and live movement; unassigned driver disabled controls; browser GPS upload, simulator non-overwrite, stop/resume; denied-permission message; admin changes checked through the API and after reload.
- Production guard: the server exits if started with `NODE_ENV=production` and `DEMO_AUTH=true`, or without Firebase Admin credentials.
- Firebase emulator (`npm run test:firebase`): server starts in production mode against the Auth and Realtime Database emulators; bootstrap admin is created; ID token checks and role rules work; passenger, unassigned and admin callers cannot post locations; admin creates stops, route, bus, driver and assignment; driver signs in through the browser UI, shares browser GPS, stops tracking; passenger signs in through the browser and sees a new location arrive from the Realtime Database subscription.

### Not covered by automated tests

- A real Firebase cloud project and the published database rules. The emulator test covers the same code path locally, but no cloud credentials are available in this workspace. Run the Firebase mode checklist in section 3 after adding your own project.
- Real GPS hardware. Browser tests use Chrome's simulated geolocation permission and coordinates; denied and unsupported cases are simulated too.
- Map tile availability or OpenStreetMap rate limits.
- Email/password reset, push notifications, trip history, and native background tracking (out of scope for this release).

## Deployment

### Frontend on GitHub Pages (hosted demo)

The hosted demo is a static build with `VITE_BASE_PATH=/smartbus/`, no API URL, and no Firebase config. It runs the browser-local demo. To rebuild it:

```bash
VITE_BASE_PATH=/smartbus/ npm --prefix frontend run build
```

Publish the contents of `frontend/dist` to the `gh-pages` branch. The Vite base path makes asset URLs work under `https://<user>.github.io/smartbus/`.

### Full stack on Render

`render.yaml` defines a Node web service that builds the frontend, serves it from Express, and uses Firebase in production:

```text
Build: npm ci --prefix frontend && npm run build --prefix frontend && npm ci --prefix backend --omit=dev
Start: cd backend && npm start
```

Steps:

1. Push this repository to GitHub.
2. In Render, choose **New → Blueprint** and select the repository. Render reads `render.yaml`.
3. In the service environment, set:
   - `CORS_ORIGIN` — the service URL shown by Render (for example `https://smartbus.onrender.com`)
   - `FIREBASE_PROJECT_ID`
   - `FIREBASE_DATABASE_URL`
   - `FIREBASE_SERVICE_ACCOUNT_JSON` — the service-account JSON as one line
   - `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD` — optional, for the first admin
   - `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_DATABASE_URL`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`
4. Redeploy after setting build-time `VITE_*` values, because Vite embeds them during the build.
5. Publish `firebase/database.rules.json`.
6. Open the Render URL, sign in as the bootstrap admin, add stops/routes/buses/drivers, and test live updates.

The server binds to `PORT`, uses HTTPS on the host, sets security headers through Express defaults such as disabled `x-powered-by`, limits JSON bodies to 100 kB, and returns JSON errors without stack traces. Keep service-account keys and `.env` files out of Git.

### Firebase Hosting alternative

`firebase.json` can host `frontend/dist`. Set `VITE_API_BASE_URL` to the deployed Express API URL, build with `VITE_BASE_PATH=/`, then run `npx firebase-tools deploy --only hosting --project your-project-id`. Add the Hosting origin to `CORS_ORIGIN`.

## Privacy and operational notes

- Location sharing happens only after the driver presses **Start tracking** and grants browser permission. The driver can stop at any time.
- Browser tracking stops when the page or browser closes. Background mobile tracking is a future native-app feature.
- If no update arrives for 2 minutes, the UI marks the location **Stale** and shows the last known position with a warning. It does not present old coordinates as live.
- Demo simulator movement is disabled in Firebase production mode. In demo modes, fresh browser GPS updates take priority for 30 seconds.
- The approximate ETA uses straight-line distance and the last reported speed. It is not a guaranteed arrival time and is shown as unavailable when tracking or speed data is missing.
- Historical Kaggle datasets may be placed under `datasets/` for offline analysis. They are not a live GPS source.
