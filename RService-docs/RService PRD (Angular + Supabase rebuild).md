# RService: Product Requirements Document

Prepared for Adriaan M. Dimate · Draft 1 · December 30, 2026

## 1. Summary

RService is a school transport monitoring app for Regional Science High School III (RSHS III). Students, drivers and parents use it to see where the service is, message each other and record pick-ups and drop-offs. This PRD covers a rebuild with an Angular client and a dedicated Supabase project (PostgreSQL), keeping the original UI.

Sources, and what each one decides:

| Source | Used for |
| --- | --- |
| Capstone paper (June 2023) | UI, screens, role visibility, evaluation feedback |
| I3 paper (July 2023) | User problems and requested features |
| `adriaanamd/rservice-api-rest` (PHP, MySQL) | Endpoints, data model, business rules |

Where they disagree, this draft follows the capstone for what users see and the API for data rules. Items marked **Proposed** are new decisions for you to confirm.

## 2. Problem

The I3 study surveyed RSHS III students who pay for school service. The school sits on a mountain road in Subic Bay Freeport, so walking is not an option. The main problems were:

- Riders do not say when they will skip a trip, so others wait and get home late.
- Late passengers delay the whole trip. Both junior and senior high rated “all passengers board within 10 minutes of dismissal” lowest (1.77 and 1.68 of 5).
- Contact and location information is hard to get when it matters.
- Vehicle breakdowns, crowding and cost were also raised.

Students asked for location tracking, chat, push notifications, attendance or absence notices, schedules, ETA, service feedback and easy billing. One also asked for an emergency button.

## 3. Goals and non-goals

**Goals for version 1**

- Match the original screens for Student, Driver and Parent.
- Make every original feature work on real data, including those the PHP API never implemented.
- Protect the location data of minors at the database level.
- Fix the weakest evaluation areas: location freshness and notification delay.

**Not in version 1**

- Billing and payments.
- Schedules, route optimization, ETA calculation and geofence “arriving” alerts.
- Emergency button and RFID attendance.
- iOS build (**Proposed**).
- Visual redesign. The evaluators’ UI suggestions are listed for version 1.1.

## 4. Users and permissions

| Role | Can see location of | Can do |
| --- | --- | --- |
| Student | Assigned driver only | Join a service, chat, send absence notice, give feedback, leave service |
| Driver | All assigned students and self | Share location, mark pick-up and drop-off, chat, read feedback |
| Parent | Linked children only | Link a child, view child status and history |
| Admin (from the API) | Any driver | Manage users, assignments and capacity |

Admin had no screens in the original app. **Proposed:** a web-only admin area in the same visual style. Admin accounts are created by seed script or by another admin, never by sign-up.

## 5. Platform and architecture

Angular web code alone cannot be relied on to send location while the phone is locked or the app is in the background. A driver tracker must do that.

**Proposed:** Angular (latest stable at kickoff, standalone components) wrapped with Capacitor to produce an Android APK, matching the original Android app. A background geolocation plugin runs a foreground service while sharing is on. The same codebase builds a web app for admin and for viewing.

| Concern | Choice |
| --- | --- |
| Sign-in | Supabase Auth (email and password; Google login UI shown as "Coming Soon" instead of Facebook) |
| Data | Supabase PostgreSQL with Row Level Security (RLS) on every table |
| Server logic | PostgreSQL functions (RPC) for transactions; Edge Functions for admin user management and push |
| Live updates | Supabase Realtime private channels for location, chat and ride events |
| Push | Firebase Cloud Messaging, sent by an Edge Function |
| Map | Google Maps JavaScript API, matching the original map (needs a billed API key) |

The client holds only the public (anon or publishable) key. The service role key stays in Edge Functions.

## 6. UI specification

### Design tokens

Colors were sampled from the screenshots in the paper. JPEG compression means they are close, not exact.

| Token | Value | Where |
| --- | --- | --- |
| Primary button gradient | `#24A6B4` to `#7BD3DF` | Register |
| Deep blue | `#205873` | Settings, History Logs panel |
| Chat header teal | `#18707C` | Conversation |
| Dark surface | `#3A3B3D` | Transactions |
| Accent green | `#64C78E` | Transactions circle |
| Accent yellow | `#FFC30B` | Service chat, messages action button |
| Nav bar | `#E4F8FF` | Floating bottom navigation |
| Sign In link | pink (sample at build time) | Register |

The headings and forms look like Gilroy, and some lists look like Roboto. Confirm from the original project files, and check the Gilroy license.

The bottom navigation is a floating rounded bar with four icons: Map, Messages, Profile (Transactions) and Settings. The active icon is filled.

### Screens

| ID | Screen | Must reproduce |
| --- | --- | --- |
| S1 | Welcome carousel (3 slides) | Bus interior photo over a faded map with blue tint. Two text slides, then truck-R logo, “RSERVICE”, “Our Service for your Service” and an outlined yellow “GETTING STARTED” button |
| S2 | Create Account | “Create Account,” heading, “Sign up to get started!”, role dropdown, rounded fields, gradient Register, “Continue with Google (Coming Soon)”, “I’m already a member, Sign In” |
| S3 | Sign In | **No screenshot.** Proposed: same layout as S2 with email and password |
| S4 | Map | “Welcome” header with avatar, full map, initials pin (for example JDC), fullscreen button |
| S5 | Messages | “Service Chat” group entry in yellow, direct “Messages” list in teal, round yellow action button |
| S6 | Conversation | Back button, name header, message cards with sender and time, quick-reply popup, text field and send |
| S7 | Transactions | Toggle, title, Feedback button, Driver’s Info card, History Logs panel, Service Actions with red “LEAVE SERVICE” |
| S8 | On Boarding sheet | CLOSE, title, one card per student with green “Pick Up” and red “Drop” |
| S9 | Feedback | “How would you rate your ride?”, driver name, comment box, “SUBMIT FEEDBACK”, list of comments below |
| S10 | Settings | Avatar, name, role in yellow, Change Password, User Code, Service Code, LOGOUT |

Fields on S2 by role: all roles have Email, Full Name and Password. Student adds Grade & Section and Service Code. Parent adds Student ID. Driver adds nothing.

Quick replies on S6, exactly as in the original:

- 🙅 I will not be riding today.
- ⌚ ETA?
- Service whereabouts?
- 📍 Please pick me up at \_.
- 📦 Please deliver my belongings to my house.

Emoji are approximated from the screenshot; check them against the original code.

## 7. Functional requirements

P0 is required for release. P1 should be in version 1 if time allows.

### Accounts and linking

| ID | Requirement | Priority |
| --- | --- | --- |
| A1 | Sign up as Student, Driver or Parent; admin cannot be selected or injected | P0 |
| A2 | Sign in, sign out, change password, password reset | P0 |
| A3 | A new driver gets a unique Service Code and a capacity of 7 (editable by admin) | P0 |
| A4 | A student joins with a Service Code. A full service is refused, even with simultaneous requests | P0 |
| A5 | A new student gets a short, random User Code with a copy button. The parent enters it as “Student ID” | P0 |
| A6 | **Proposed:** the student (or admin) approves a parent link before the parent sees anything | P0 |
| A7 | A student can leave a service; history is kept | P0 |
| A8 | Google login button shown as “Coming Soon” (replaces Facebook sign-in from the original app) | P1 |

### Location

| ID | Requirement | Priority |
| --- | --- | --- |
| L1 | Driver shares location in foreground and background while sharing is on | P0 |
| L2 | Student shares location while on a service, with a visible indicator and off switch | P0 |
| L3 | Map shows only what the role table in section 4 allows | P0 |
| L4 | Each marker shows when it was last updated and looks stale after 60 seconds (**Proposed**) | P0 |
| L5 | Sharing stops on logout, on leaving the service or when switched off | P0 |

### Rides, messaging, feedback and alerts

| ID | Requirement | Priority |
| --- | --- | --- |
| R1 | Driver marks Pick Up and Drop per student; each is timestamped | P0 |
| R2 | Students and parents see their own History Logs; drivers see their service’s logs | P0 |
| M1 | One group chat per service, plus direct driver and student chats, with history | P0 |
| M2 | Quick replies; “not riding today” also flags the student on the driver’s On Boarding list | P0 |
| N1 | Push alerts for new message, pick-up, drop and absence notice; parents get their child’s ride events | P0 |
| F1 | Students submit a text comment about their driver; the service can read the list | P1 |

The flag in M2 is **Proposed**. It answers the most concrete complaint in the I3 study.

## 8. Data model

| Table | Key columns | Notes |
| --- | --- | --- |
| `profiles` | `id` (FK `auth.users`), `role`, `full_name`, `created_at` | Replaces `users`; email and password live in Auth |
| `drivers` | `user_id`, `service_code` unique, `max_students` default 7, `plate_number`, `body_number` | Plate and body number come from the paper |
| `students` | `user_id`, `driver_id` nullable, `grade_section`, `user_code` unique, `anon_id` unique | `driver_id` set null if the driver is deleted |
| `parent_links` | `student_id`, `parent_id`, `status` | Replaces `parents` and `student_parents` |
| `locations` | `user_id` PK, `lat`, `lng`, `accuracy`, `updated_at` | Latest position only |
| `ride_events` | `id`, `student_id`, `driver_id`, `type` (pickup, drop, absent), `created_at` | Append only |
| `conversations`, `conversation_members` | `id`, `driver_id`, `type`; member ids | Group and direct |
| `messages` | `id`, `conversation_id`, `sender_id`, `body`, `created_at` |  |
| `feedback` | `id`, `student_id`, `driver_id`, `comment`, `created_at` |  |
| `device_tokens` | `user_id`, `token`, `platform` | Push |
| `consents` | `user_id`, `type`, `guardian_name`, `accepted_at` | Location and privacy consent |
| `audit_logs` | `actor_id`, `action`, `target_id`, `created_at` | Replaces `logs`; no passwords or coordinates |

### RLS rules

- Default is deny. Each policy checks `auth.uid()` against assignment or an approved parent link.
- Role, `driver_id`, `max_students` and link status cannot be updated directly by the user. They change only through checked functions.
- Ride events are inserted only by the assigned driver (absences by the student).
- Chat and Realtime channels are readable only by members. Removing a student from a service removes access at once.
- Looking up a Service Code or User Code happens inside a rate-limited function, so tables cannot be listed.

## 9. API migration

| PHP endpoint | In the rebuild |
| --- | --- |
| `GET /` (`hasAccount`) | Dropped; the client checks its session |
| `POST /register`, `POST /login` | Supabase Auth plus a profile trigger or `complete_signup` RPC |
| `GET /api/admin/dashboard` | `admin_stats()` RPC |
| `GET`, `POST`, `PATCH`, `DELETE /api/admin/users` | `admin-users` Edge Function |
| `GET /api/admin/drivers/:uuid/location` | `locations` select under admin policy |
| `POST /api/admin/assignments` | `admin_assign_student()` RPC, now checks capacity |
| `PATCH /api/admin/drivers/:uuid/limit` | `admin_set_capacity()` RPC |
| `GET`, `PATCH /api/student/profile` | `profiles` and `students` select and limited update |
| `GET /api/student/driver` | `get_my_driver()` RPC; mock `chat_ws_url` dropped |
| `POST /api/student/join` | `join_service(code)` RPC with row lock |
| `POST`, `GET /api/student/parents` | Replaced by parent request and student approval (A5, A6) |
| `GET`, `PATCH /api/driver/profile` | `profiles` and `drivers` select and limited update |
| `GET /api/driver/code` | `drivers.service_code` select |
| `POST /api/driver/location` | Upsert `locations` and broadcast on the service channel |
| `GET /api/driver/students` | `students` select; returns real names (**Proposed**) |
| `GET`, `PATCH /api/parent/profile` | `profiles` select and update |
| `GET /api/parent/children` | `get_my_children()` RPC |
| `GET /api/parent/children/:uuid/location` | `locations` select through approved link |

### Behavior that changes from the API

| In the current code | Rebuild |
| --- | --- |
| Public `/register` accepts `role: admin`, so anyone can become an admin | Blocked (A1) |
| JWT secret falls back to a default string | Removed with Supabase Auth |
| Errors return database exception text | Generic message to the client, detail in server logs |
| CORS allows any origin | Edge Functions allow only the app’s origins |
| Admin assignment ignores capacity; join can race past it | Both enforced in the database |
| Parent location is the driver’s position | Child’s own position, as in the paper. **Proposed:** fall back to the driver’s, clearly labeled |
| Driver sees “Student” plus an anonymous ID | Assigned driver sees names, as in the original UI |
| Profile updates return “Not implemented” | Implemented |

If the PHP API is still hosted anywhere, fix or take down the admin sign-up now.

## 10. Non-functional requirements

The numbers here are **Proposed** targets, to be tested on real phones on the Kalayaan route.

- Location is sent every 10 seconds while moving and appears to viewers within 5 seconds on mobile data.
- Chat and ride-event notifications arrive within 10 seconds for 95% of sends.
- With no signal, pick-up and drop marks and messages queue and send on reconnect, keeping their original time.
- App opens to the map within 3 seconds on a mid-range Android phone.
- Text is readable against its background wherever this does not change the original design.

**Privacy.** Most users are minors, so plan for the Data Privacy Act of 2012 from the start: a privacy notice, guardian consent for users under 18, location only while sharing is on, no location history in version 1, and account deletion. **Proposed:** delete messages and ride events after one school year. Get the school’s approval before using real students.

## 11. Success measures

- Re-run the original 1 to 5 evaluation instrument with the same categories.
- Raise the four 3.33 items (navigation clarity, location update frequency, seamless experience, notification delay) to at least 4.00.
- Keep every category average at or above its 2023 score: technical performance 4.13, aesthetic 3.67, user interaction 4.13, location accuracy 3.73, utility 3.73, alerts 3.67.
- Zero cross-role data reads in automated RLS tests.

## 12. Delivery phases

| Phase | Scope | Done when |
| --- | --- | --- |
| 0. Spike | Background location in Capacitor; map | A locked phone keeps sending for a full trip |
| 1. Foundation | Schema, RLS, Auth, S1 to S3, S10, linking | RLS tests pass for all four roles |
| 2. Tracking | S4, location sharing, Realtime | Role visibility verified on devices |
| 3. Rides and chat | S5 to S8, push | Events and messages meet targets |
| 4. Finish | S9, admin web, Google (Coming Soon) UI, visual comparison | Each screen checked against its original |
| 5. Pilot | One service, with consent | Evaluation re-run |

## 13. Open questions

1. Do you still have the source, APK, Canva or Figma files? They would settle the logo, photo, fonts and missing screens (Sign In, student and parent variants).
2. What does the toggle on Transactions do? **Resolved:** Toggles live location sharing on/off (matches L2).
3. What does the yellow button on Messages do? **Resolved:** Opens a quick-compose modal to start or jump to a direct chat within the service.
4. Is this for real use at RSHS III, or a portfolio rebuild? It changes how much of the consent and pilot work is needed.
5. Keep Facebook sign-in? **Resolved:** Replaced with a “Continue with Google (Coming Soon)” button per project owner instruction.
6. Do you agree with parent approval (A6) and real names for drivers?

## Appendix: version 1.1 UI backlog

From the 2023 evaluators, held back so version 1 matches the original:

- Add icons or graphics that explain each screen.
- Improve text contrast on rounded gray cards.
- Make button colors consistent between the welcome screen and sign-in.
- Add page dots to the welcome carousel.
- Add a first-time tutorial.
- Improve the parent view.
