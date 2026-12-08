-- Metas de ahorro: una reserva puede tener un objetivo opcional (importe y fecha).
-- Solo añade columnas que admiten nulos; no cambia RLS ni las reservas existentes.
alter table public.reservations
  add column if not exists goal_amount numeric(14,2)
    check (goal_amount is null or goal_amount > 0),
  add column if not exists goal_date date;

comment on column public.reservations.goal_amount is
  'Importe objetivo opcional de la reserva (meta de ahorro).';
comment on column public.reservations.goal_date is
  'Fecha objetivo opcional para alcanzar la meta.';
