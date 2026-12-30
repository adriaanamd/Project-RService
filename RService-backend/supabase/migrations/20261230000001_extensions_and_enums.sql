-- Enable required PostgreSQL extensions
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Domain enums for RService
CREATE TYPE public.user_role AS ENUM ('student', 'driver', 'parent', 'admin');
CREATE TYPE public.parent_link_status AS ENUM ('pending', 'approved', 'rejected');
CREATE TYPE public.ride_event_type AS ENUM ('pickup', 'drop', 'absent');
CREATE TYPE public.conversation_type AS ENUM ('service_group', 'direct');
CREATE TYPE public.consent_type AS ENUM ('privacy_notice', 'location_tracking', 'guardian_consent');
