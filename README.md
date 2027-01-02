# RService — RSHS III School Transport Service Monitoring System

Reconstruction of **RService** based on the **I3** (*Perception of RSHS III Students on School Transport Services*, July 2023) and **Capstone** (*RService: Regional Science High School III School Transport Service Monitoring System Application*, June 2023) research papers, rebuilt with **Angular**, **Capacitor**, and **Supabase**.

## Repository Structure

```text
RService/
├── RService-docs/       # PRD, Capstone paper, I3 paper, and delivery roadmap
├── RService-backend/    # Supabase PostgreSQL migrations, RLS policies, RPCs, seed & Edge Functions
└── RService-frontend/   # Angular (standalone + Signals) + Capacitor mobile & web admin client
```

## Key Features

- **Exact Capstone UI/UX Reconstruction (Screens S1–S10):**
  - **S1** Welcome 3-slide carousel with tinted bus-interior + map backdrop and yellow corner brackets
  - **S2 / S3** Role-aware Create Account & Sign In (`Student`, `Driver`, `Parent`) with **Continue with Google (Coming Soon)** replacing Facebook login, plus Data Privacy Act of 2012 consent
  - **S4** Real-time Location Tracker map (RSHS III Kalayaan Heights) with `JDC`-style initials pins, freshness/stale indicator, fullscreen toggle, and strict role-based visibility
  - **S5 / S6** Service Group Chat & Direct Messages with the 5 exact quick-replies (including absence flagging) and offline queueing
  - **S7 / S8** Transactions & Profile with live location-sharing toggle, Driver/Student/Parent info cards, History Logs, Leave/Join Service, and Driver On Boarding bottom sheet (`Pick Up` / `Drop`)
  - **S9** Ride Feedback submission & service feedback stream
  - **S10** Settings with Change Password, copyable `User Code` & `Service Code`, parent-link approval, and privacy controls
- **Web Admin Portal (`/admin`):** Full Coordinator Command Dashboard featuring:
  - **Operations Overview:** 5-metric KPI strip, interactive Leaflet live fleet dispatch canvas, occupancy gauges, pending guardian queue, and recent boarding feed
  - **Users & Roster:** Role/status filtering, instant global search, user CRUD modals (`admin-users` Edge Function), student-to-shuttle capacity enforcement, and CSV export
  - **Fleet & Capacity:** Live vehicle telemetry map, plate/body editor, per-shuttle seat cap controls, and student roster chips
  - **Ride Operations, Parent Links, & Feedback:** Full boarding log (`Pick Up` / `Drop` / `Absent`), guardian link approval queue, driver star ratings, Data Privacy Act consents, and audit logs
  - **BMSSP Route Lab:** Bounded Multi-Source Shortest Path (Duan et al., 2025) over live global OpenStreetMap road networks on Leaflet, featuring Voronoi multi-source partitioning, distance/time bounds, pivot visualization, trace playback, street-name directions, and live BMSSP vs Dijkstra parity verification (see [BMSSP_ROUTING.md](RService-docs/BMSSP_ROUTING.md))
  - **Heuristics-Based Safety Incident Tracking & SOS:** Platform-agnostic GPS kinematic & multi-occupant cohort agent that operates on any road class (expressway, national, tertiary, or unmapped local roads) independently of Apple Crash Detection, warns administrators on sudden braking (strictly warning-only, never auto-SOS), and escalates rear-end collisions / loss of control / cohort scatter or blackout to SOS with a 17-occupant manifest, cancelable check-in countdown, offline queue sync, and global admin SOS banner (see [SAFETY_INCIDENTS.md](RService-docs/SAFETY_INCIDENTS.md))
- **Pure Supabase Edge Function Backend (`VITE_API_BASE_URL`):** Zero direct database queries in the Angular frontend; all authentication, tracking, messaging, boarding, feedback, sync, BMSSP routing (`routing` Edge Function), and coordinator operations execute inside Deno Edge Functions backed by Supabase Auth, PostgreSQL RPCs, and Row Level Security (RLS).
- **Row Level Security (RLS):** Default-deny policies protecting minor location data at the PostgreSQL level.

## Getting Started

Run directly from the repository root:

```bash
npm i          # installs dependencies for both RService-frontend and RService-backend
npm run start  # starts the Angular dev server at http://localhost:4200
```

Other root scripts: `npm run build`, `npm test`, `npm run test:e2e`, and `npm run cap:sync`. See `RService-backend/` for database migrations & Edge Functions, and `RService-frontend/` for mobile/Capacitor commands.

## Netlify Deployment

The root `netlify.toml` configures the Angular site with `RService-frontend` as its base directory, `npm run build` as the build command, and `dist/RService-frontend/browser` as the publish directory. It also adds the SPA fallback needed for Angular routes and sets `VITE_API_BASE_URL` to the deployed Supabase Edge Functions endpoint.

Connect this repository to Netlify and use the settings from `netlify.toml`. If the app needs Google Maps, add `VITE_GOOGLE_MAPS_API_KEY` to the Netlify site environment before the build.

## Credits & Acknowledgements

- **Original 2023 RService App:** Created by **Loudel M. Manaloto** ([@loudelmanaloto](https://github.com/loudelmanaloto)) — professor in CSP214 (Object-Oriented Programming), CSP131 (CS Practicum 1), and CSP331 (Parallel and Distributed Computing) — together with **Sir Vlad Lagusima**, for the 2023 Regional Science High School III Senior High School I3 & Capstone project. Their original mobile application and UI/UX serve as the foundation for this Angular + Supabase rebuild.
- **2023 RSHS III Research Team:** Marc Lieancelot E. Rafanan, Gwyneth Trixie T. Concha, Tristan Jude M. Rabanes, Kiona Charlize D. Caiga, Mariah May E. Corcoran, Lauren Jane K. Remoto, Sheen Erin K. Remoto, Russel Bon V. Torio, Adriaan M. Dimate, Dasha A. Porneso, and Krizalei J. Esposo.
