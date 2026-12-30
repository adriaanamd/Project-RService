# RService Reconstruction Roadmap (150+ Commits)

This document outlines the incremental engineering plan for reconstructing RService cleanly across backend, frontend, mobile packaging, and verification.

| Phase | Scope | Target Commits |
| --- | --- | --- |
| 0. Docs & Repo Setup | PRD, research papers, `.gitignore`, README, roadmap | 1–5 |
| 1. Visual Assets & Backend | Generated imagery, Supabase schema migrations, RLS policies, RPCs, Edge Functions, seed, RLS tests | 6–35 |
| 2. Angular Core & Design System | Angular CLI scaffold, tokens, typography, logo, models, core services, demo/offline store, guards | 36–60 |
| 3. Onboarding & Auth (S1–S3) | Welcome carousel, Create Account (Google Coming Soon), Sign In, Privacy Consent | 61–75 |
| 4. Shell & Map Tracking (S4) | Floating bottom nav, location sharing service, Google Maps + OSM fallback, role-filtered markers | 76–92 |
| 5. Messaging & Alerts (S5–S6) | Messages hub, Conversation thread, 5 quick-replies, absence flagging, push alerts | 93–112 |
| 6. Rides, Feedback & Settings (S7–S10) | Transactions, On Boarding sheet, Feedback, Settings, Parent Link approval | 113–135 |
| 7. Admin Portal, Capacitor & QA | Web Admin portal, Capacitor Android config, Playwright E2E & visual verification | 136–155+ |
