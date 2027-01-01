-- Add terms_of_service enum value and terms_version tracking on consents
ALTER TYPE public.consent_type ADD VALUE IF NOT EXISTS 'terms_of_service';

ALTER TABLE public.consents
  ADD COLUMN IF NOT EXISTS terms_version text;
