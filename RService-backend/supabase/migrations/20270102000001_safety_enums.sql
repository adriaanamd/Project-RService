-- Safety incident tracking domain enums (platform-agnostic heuristic monitoring)
CREATE TYPE public.safety_severity AS ENUM ('info', 'warning', 'sos');

CREATE TYPE public.safety_incident_type AS ENUM (
  'sudden_braking',
  'harsh_turn',
  'speeding_corridor',
  'signal_dropout',
  'unusual_standstill',
  'route_deviation',
  'rear_impact_surge',
  'loss_of_control',
  'cohort_crash_correlation',
  'collision_suspected',
  'manual_sos'
);

CREATE TYPE public.safety_incident_status AS ENUM (
  'warning',
  'countdown',
  'sos_active',
  'acknowledged',
  'dispatched',
  'resolved',
  'false_alarm'
);

CREATE TYPE public.safety_event_kind AS ENUM (
  'detected',
  'score_updated',
  'braking_capped',
  'checkin_prompted',
  'checkin_confirmed_safe',
  'checkin_timeout_sos',
  'manual_sos_triggered',
  'admin_acknowledged',
  'admin_dispatched',
  'admin_escalated',
  'admin_resolved',
  'admin_false_alarm'
);

CREATE TYPE public.safety_checkin_response AS ENUM ('pending', 'safe', 'need_help', 'timeout');
