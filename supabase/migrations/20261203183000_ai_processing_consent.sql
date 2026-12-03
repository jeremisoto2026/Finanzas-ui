-- Consentimiento explícito y revocable para cualquier envío a proveedores de IA.
-- Los perfiles existentes quedan desactivados por defecto.
alter table public.profiles
  add column if not exists ai_processing_consent boolean not null default false,
  add column if not exists ai_processing_consent_at timestamptz;

comment on column public.profiles.ai_processing_consent is
  'True only after the user explicitly authorizes external AI processing; false by default and on revocation.';

comment on column public.profiles.ai_processing_consent_at is
  'Timestamp of the latest explicit consent grant; null after revocation.';
