# RService Backend (Supabase)

PostgreSQL schema, Row Level Security (RLS), transactional RPCs, Realtime configuration, and Deno Edge Functions for RService.

## Key Security Guarantees

1. **No Public Admin Sign-Up (A1):** `complete_signup` rejects `admin`; admin accounts are created only via seed or `admin-users` Edge Function.
2. **Database-Enforced Capacity (A3/A4):** `join_service` and `admin_assign_student` acquire `FOR UPDATE` row locks on `drivers` before admitting students.
3. **Minor Location Privacy (L3/NFR):** `locations` stores only the latest coordinate (no history table). RLS restricts reads to:
   - Student → assigned driver only
   - Driver → assigned students and self
   - Parent → approved linked children only
   - Admin → all drivers
4. **Parent Link Approval (A6):** Parents request a link via the student's `user_code`; the student or an admin must approve before data becomes visible.
