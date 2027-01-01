# RService Frontend (Angular + Capacitor)

Mobile-first Angular client reconstructing **RService** from the June 2023 Capstone paper and July 2023 I3 study, communicating exclusively with Supabase Edge Functions via `VITE_API_BASE_URL` (with an offline-capable local demo store when running under `jsdom` unit tests or without `VITE_API_BASE_URL`).

## Environment Configuration

Copy `.env.example` to `.env` and set `VITE_API_BASE_URL` to your Supabase Edge Functions base URL (e.g. `https://<project-ref>.supabase.co/functions/v1` or `http://127.0.0.1:54321/functions/v1`). `scripts/sync-env.mjs` syncs `VITE_API_BASE_URL` automatically before `start`, `build`, and `test`.

## Scripts

- `npm start` — Run dev server at `http://localhost:4200`
- `npm run build` — Production Angular build
- `npm test` — Run Vitest unit tests
- `npm run test:e2e` — Run Playwright E2E suite

## Demo Credentials (password: `RService2026!`)

- **Student:** `john.king@rservice.rshs3.edu.ph` (Service Code: `2023-LPt6u-d`, User Code: `LPt6uzEFCAW`)
- **Driver:** `juan.delacruz@rservice.rshs3.edu.ph`
- **Parent:** `parent.king@rservice.rshs3.edu.ph`
- **Admin:** `admin@rservice.rshs3.edu.ph`
