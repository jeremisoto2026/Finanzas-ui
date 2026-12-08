-- 7.10 (versión mínima): marca determinista, sin IA, de avisos que parecen un
-- traspaso entre cuentas propias. Solo sirve para que la revisión pregunte
-- "¿Es un traspaso entre tus cuentas?". No empareja ni registra nada.
-- RLS sin cambios: las políticas existentes de ambas tablas siguen aplicando.

alter table public.notification_capture_events
  add column if not exists own_transfer_hint boolean not null default false;

alter table public.notification_income_candidates
  add column if not exists own_transfer_hint boolean not null default false;

comment on column public.notification_capture_events.own_transfer_hint is
  'Texto con redacción de traspaso entre cuentas propias (detección determinista, sin IA).';
comment on column public.notification_income_candidates.own_transfer_hint is
  'Texto con redacción de traspaso entre cuentas propias (detección determinista, sin IA).';
