# RService Backend (Supabase)

PostgreSQL schema, Row Level Security (RLS), transactional RPCs, and Deno Edge Functions for RService. All frontend API traffic routes through `VITE_API_BASE_URL` into these Edge Functions with zero direct database queries on the client.

## Edge Function Endpoints

- `auth` — Sign in, sign up, token refresh, session hydration, sign out, password update & reset
- `profile` — Hydrated profile & role details (`GET`), driver vehicle updates (`PATCH`)
- `services` — Service Code lookup, join, and leave
- `parent-links` — Guardian link request and approval/rejection
- `locations` — Live coordinate read, publish, and sharing toggle
- `chats` — Service group & direct conversations, message send, offline flush
- `rides` — Ride event history and Pick Up / Drop / Absent marking
- `feedback` — Service feedback fetch and submission
- `device-tokens` — Push notification device token registration
- `sync` — RLS-scoped live state change detection
- `admin-dashboard` — Coordinator stats, fleet map, roster, links, feedback, consents & audit logs
- `admin-users` — Admin user creation, profile updates, and deletion
- `delete-account` — Self-service account erasure (Data Privacy Act of 2012)
- `send-push` — FCM HTTP v1 push dispatch

## Key Security Guarantees

1. **No Public Admin Sign-Up (A1):** `auth/signup` and `complete_signup` reject `admin`; admin accounts are created only via seed or `admin-users` Edge Function.
2. **Database-Enforced Capacity (A3/A4):** `join_service` and `admin_assign_student` acquire `FOR UPDATE` row locks on `drivers` before admitting students.
3. **Minor Location Privacy (L3/NFR):** `locations` stores only the latest coordinate (no history table). User-scoped Edge Function clients enforce PostgreSQL RLS:
   - Student → assigned driver only
   - Driver → assigned students and self
   - Parent → approved linked children only
   - Admin → all drivers
4. **Parent Link Approval (A6):** Parents request a link via the student's `user_code`; the student or an admin must approve before data becomes visible.
