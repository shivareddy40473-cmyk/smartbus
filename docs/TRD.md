# SmartBus -- Technical Requirements Document (TRD)

**Version:** 1.0\
**Date:** 23 December 2026\
**Project type:** Full-stack web application\
**Status:** Initial technical specification

## 1. Technical Overview

SmartBus uses a React frontend, a Node.js and Express backend, Firebase
services for authentication and real-time location data, and
OpenStreetMap with Leaflet for map display.

OpenCode is used as the AI coding assistant. Kaggle MCP can help
discover and retrieve historical datasets for analysis and testing.
Kaggle is not a live GPS source; real-time tracking requires an
authorized driver's device or GPS unit.

## 2. Technology Stack

  -----------------------------------------------------------------------
  Layer                   Technology              Purpose
  ----------------------- ----------------------- -----------------------
  AI coding assistant     OpenCode                Generate, explain, and
                                                  debug code

  Dataset source          Kaggle MCP              Discover historical
                                                  datasets

  Frontend                React.js                User interface

  Styling                 Tailwind CSS            Responsive styling

  Backend runtime         Node.js                 Server-side execution

  API framework           Express.js              REST API

  Realtime database       Firebase Realtime       Live location updates
                          Database                

  Authentication          Firebase Authentication User sign-in

  Map data                OpenStreetMap           Map tiles

  Map library             Leaflet.js              Interactive map

  Version control         Git and GitHub          Source control

  Frontend hosting        Vercel or Firebase      Frontend deployment
                          Hosting                 

  Backend hosting         Render or another       API deployment
                          Node.js host            
  -----------------------------------------------------------------------

## 3. High-Level Architecture

``` text
+--------------------+       +--------------------+
| Passenger Browser  |       | Driver's Device    |
| React + Leaflet    |       | Browser GPS        |
+---------+----------+       +----------+---------+
          |                             |
          | Read live location          | Submit location
          |                             |
          v                             v
+-------------------------------------------------+
|              Firebase Services                 |
|       Authentication + Realtime Database       |
+-------------------------+-----------------------+
                          |
                          v
                +-------------------+
                | Node.js / Express |
                | APIs and business |
                | rules             |
                +---------+---------+
                          |
                          v
                +-------------------+
                | Admin Dashboard   |
                | Bus/route/driver  |
                | management        |
                +-------------------+
```

## 4. Suggested Project Structure

``` text
Live-Bus-Tracking/
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── maps/
│   │   ├── services/
│   │   ├── hooks/
│   │   └── App.jsx
│   └── package.json
├── backend/
│   ├── routes/
│   ├── controllers/
│   ├── middleware/
│   ├── services/
│   └── server.js
├── datasets/
│   ├── original/
│   └── processed/
├── docs/
│   ├── PRD.md
│   └── TRD.md
├── .env.example
├── .gitignore
└── README.md
```

## 5. Data Requirements

### 5.1 User Record

``` json
{
  "userId": "U001",
  "name": "Sample User",
  "email": "user@example.com",
  "role": "passenger"
}
```

### 5.2 Bus Record

``` json
{
  "busId": "BUS101",
  "busNumber": "APXX1234",
  "routeId": "R001",
  "status": "active"
}
```

### 5.3 Bus Location Record

``` json
{
  "busId": "BUS101",
  "latitude": 15.4786,
  "longitude": 78.4831,
  "timestamp": "2026-12-23T09:30:00Z"
}
```

These are illustrative sample records. The coordinates and identifiers
are not verified real bus data.

### 5.4 Route Record

``` json
{
  "routeId": "R001",
  "routeName": "Sample Route",
  "startStopId": "STOP001",
  "endStopId": "STOP010",
  "stopIds": ["STOP001", "STOP002", "STOP010"]
}
```

## 6. API Requirements

The following are proposed Express backend endpoints.

  Method   Endpoint                    Purpose
  -------- --------------------------- ----------------------------
  POST     `/api/auth/register`        Register a user
  POST     `/api/auth/login`           Authenticate a user
  GET      `/api/buses`                List buses
  GET      `/api/buses/:id`            Get bus details
  GET      `/api/routes`               List routes
  GET      `/api/routes/:id`           Get route details
  GET      `/api/buses/:id/location`   Get latest bus location
  POST     `/api/buses/:id/location`   Submit a location update
  POST     `/api/admin/buses`          Create a bus
  PUT      `/api/admin/buses/:id`      Update a bus
  DELETE   `/api/admin/buses/:id`      Deactivate or remove a bus

All endpoints must enforce authentication and role-based authorization
as appropriate. The location update endpoint must verify that the
authenticated driver is assigned to the bus.

## 7. GPS Tracking Workflow

1.  Driver signs in.
2.  Driver confirms the assigned bus.
3.  Driver explicitly starts tracking.
4.  Browser requests location permission.
5.  Application obtains latitude, longitude, accuracy, and timestamp.
6.  Backend validates the user, bus assignment, and coordinates.
7.  Latest location is written to Firebase.
8.  Passenger application listens for authorized location updates.
9.  Bus marker is updated on the map.
10. Driver stops tracking at the end of the trip.

Use a configurable update interval. A prototype can begin with a 5--10
second target, subject to battery use, GPS accuracy, network
availability, and operator requirements.

## 8. Firebase Data Design

Suggested logical paths:

``` text
/users/{userId}
/buses/{busId}
/routes/{routeId}
/stops/{stopId}
/busLocations/{busId}
```

Suggested location fields:

``` json
{
  "latitude": 15.4786,
  "longitude": 78.4831,
  "accuracy": 12,
  "updatedAt": 1798027800000,
  "tracking": true
}
```

Use Firebase Security Rules and server-side validation. Do not allow
passengers to write location records. Verify driver-to-bus assignment
before accepting updates.

## 9. Security and Privacy Requirements

-   Use HTTPS in deployed environments.
-   Verify Firebase Authentication tokens on protected backend
    endpoints.
-   Apply least-privilege Firebase Security Rules.
-   Do not allow passengers to write bus locations.
-   Verify driver-to-bus assignment on the server.
-   Validate coordinate ranges and timestamps.
-   Keep server secrets in environment variables.
-   Do not commit `.env` files or service-account keys to Git.
-   Collect location only with clear driver/operator authorization.
-   Provide visible tracking status and a stop-tracking control.
-   Limit access to driver identity and location history.
-   Define a retention policy for location records.

## 10. Reliability and Error Handling

The application must handle:

-   Location permission denied.
-   GPS unavailable or inaccurate.
-   Internet connection lost.
-   Firebase connection errors.
-   Invalid or out-of-range coordinates.
-   Expired authentication.
-   Bus not found or inactive.
-   Stale location updates.

When a bus has not sent an update within a configured freshness period,
show its last known location with a clear stale-data warning. Do not
present old coordinates as live.

## 11. ETA Requirements

ETA may be omitted or shown as unavailable in the first version until
reliable route, stop, and location data exist.

A later ETA implementation can consider:

-   Current bus coordinates.
-   Route geometry.
-   Distance along the route to the selected stop.
-   Recent speed and direction.
-   Traffic or road conditions, if a reliable source is available.
-   GPS accuracy and age of the last update.

Clearly label estimates as approximate. Do not guarantee arrival times.

## 12. Testing Requirements

### 12.1 Functional Testing

-   Passenger login and bus search.
-   Driver login and assigned-bus validation.
-   Start and stop tracking.
-   Location update and map marker refresh.
-   Route and stop display.
-   Admin bus and driver management.

### 12.2 Security Testing

-   Passenger cannot submit GPS updates.
-   Driver cannot update an unassigned bus.
-   Unauthenticated requests are rejected.
-   Secrets are not exposed in frontend bundles or source control.

### 12.3 Reliability Testing

-   Network interruption and reconnection.
-   GPS permission denial.
-   Stale location display.
-   Invalid coordinate rejection.
-   Multiple buses updating concurrently.

## 13. Deployment Requirements

-   Configure production environment variables.
-   Configure Firebase Authentication providers.
-   Publish and test Firebase Security Rules.
-   Deploy the React frontend.
-   Deploy the Express backend if used.
-   Configure allowed origins and HTTPS.
-   Test on desktop and mobile browsers.
-   Verify live updates in the deployed environment.

## 14. Development Roadmap

  -----------------------------------------------------------------------
  Phase                   Tasks                   Deliverable
  ----------------------- ----------------------- -----------------------
  1                       Confirm requirements    Requirements and
                          and inspect Kaggle MCP  dataset plan

  2                       Search and assess       Dataset assessment
                          historical datasets     

  3                       Create React interface  Frontend prototype

  4                       Build backend and APIs  Backend services

  5                       Configure Firebase and  Secure data layer
                          authentication          

  6                       Implement driver GPS    GPS module
                          sharing                 

  7                       Implement passenger     Tracking interface
                          live map                

  8                       Add routes, stops, and  Passenger information
                          basic ETA               features

  9                       Test security and       Tested release
                          reliability             candidate

  10                      Deploy and document     Hosted application
  -----------------------------------------------------------------------

## 15. Acceptance Criteria

The first release is complete when:

-   The application starts using documented commands.
-   Users can authenticate with appropriate roles.
-   Administrators can create and manage buses and routes.
-   Authorized drivers can share location while tracking is active.
-   Location updates are validated and stored.
-   Passengers can view the latest available bus location.
-   The interface identifies stale or unavailable locations.
-   Unauthorized users cannot write or access restricted data.
-   The README explains configuration, testing, and deployment.

## 16. OpenCode Implementation Prompt

Paste this prompt into OpenCode after saving the PRD and TRD in the
`docs` folder.

``` text
You are a senior full-stack software engineer.

Read docs/PRD.md and docs/TRD.md carefully.

Project: SmartBus – Live Bus Tracking Application.

Use the specified stack:
React, Tailwind CSS, Node.js, Express, Firebase,
OpenStreetMap and Leaflet.

Development rules:
1. Inspect the existing project before changing files.
2. Create a clear implementation plan.
3. Build one module at a time.
4. Explain commands before asking me to run them.
5. Generate complete code for each required file.
6. Use simulated data only for the initial demo.
7. Use Kaggle only for historical datasets and analysis.
8. Implement authorized real-time GPS sharing separately.
9. Apply authentication and database security rules.
10. Test each module before continuing.

Start with the project structure, React setup,
Tailwind configuration, passenger dashboard,
and a sample bus map using Leaflet.

Do not implement every module at once.
First finish the frontend prototype and explain
how to run it locally.
```
