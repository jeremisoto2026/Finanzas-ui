-- Create the profile and default category catalogue once, at auth.users insertion.
-- Backfill is idempotent and preserves existing custom categories and metadata.

create or replace function public.handle_new_user_finance_profile()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), '')
    )
  )
  on conflict (id) do nothing;

  insert into public.categories (
    user_id, name, direction, icon_key, color_hex, is_default, is_active
  )
  select new.id, catalogue.name, catalogue.direction, catalogue.icon_key,
    catalogue.color_hex, true, true
  from (values
    ('Vivienda', 'expense', 'house', '#60a5fa'),
    ('Alimentación', 'expense', 'shopping-basket', '#34d399'),
    ('Transporte', 'expense', 'car-front', '#fbbf24'),
    ('Salud', 'expense', 'heart-pulse', '#f472b6'),
    ('Educación', 'expense', 'graduation-cap', '#a78bfa'),
    ('Ropa y calzado', 'expense', 'shirt', '#fb923c'),
    ('Restaurantes', 'expense', 'utensils', '#f59e0b'),
    ('Ocio', 'expense', 'gamepad-2', '#c084fc'),
    ('Suministros', 'expense', 'zap', '#facc15'),
    ('Telefonía e Internet', 'expense', 'smartphone', '#38bdf8'),
    ('Suscripciones', 'expense', 'repeat', '#2dd4bf'),
    ('Seguros', 'expense', 'shield-check', '#818cf8'),
    ('Finanzas y deudas', 'expense', 'wallet', '#f87171'),
    ('Cuidado personal', 'expense', 'user-round', '#a3a3a3'),
    ('Viajes', 'expense', 'plane', '#60a5fa'),
    ('Mascotas', 'expense', 'paw-print', '#d97706'),
    ('Impuestos y tasas', 'expense', 'receipt', '#94a3b8'),
    ('Otros gastos', 'expense', 'package', '#64748b'),
    ('Nómina', 'income', 'briefcase', '#22c55e'),
    ('Trabajo autónomo', 'income', 'briefcase', '#10b981'),
    ('Trabajos puntuales', 'income', 'calendar-clock', '#34d399'),
    ('Propinas', 'income', 'hand-coins', '#fbbf24'),
    ('Prestaciones y ayudas', 'income', 'hand-heart', '#60a5fa'),
    ('Alquileres recibidos', 'income', 'house', '#818cf8'),
    ('Ventas', 'income', 'tag', '#a78bfa'),
    ('Cobros de préstamos', 'income', 'hand-coins', '#fb923c'),
    ('Reembolsos y devoluciones', 'income', 'refresh-ccw', '#2dd4bf'),
    ('Regalos recibidos', 'income', 'gift', '#f472b6'),
    ('Intereses y dividendos', 'income', 'trending-up', '#38bdf8'),
    ('Otros ingresos', 'income', 'plus-circle', '#94a3b8')
  ) as catalogue(name, direction, icon_key, color_hex)
  on conflict do nothing;

  update public.categories as existing
  set direction = 'both'
  from (values
    ('Vivienda', 'expense'),
    ('Alimentación', 'expense'),
    ('Transporte', 'expense'),
    ('Salud', 'expense'),
    ('Educación', 'expense'),
    ('Ropa y calzado', 'expense'),
    ('Restaurantes', 'expense'),
    ('Ocio', 'expense'),
    ('Suministros', 'expense'),
    ('Telefonía e Internet', 'expense'),
    ('Suscripciones', 'expense'),
    ('Seguros', 'expense'),
    ('Finanzas y deudas', 'expense'),
    ('Cuidado personal', 'expense'),
    ('Viajes', 'expense'),
    ('Mascotas', 'expense'),
    ('Impuestos y tasas', 'expense'),
    ('Otros gastos', 'expense'),
    ('Nómina', 'income'),
    ('Trabajo autónomo', 'income'),
    ('Trabajos puntuales', 'income'),
    ('Propinas', 'income'),
    ('Prestaciones y ayudas', 'income'),
    ('Alquileres recibidos', 'income'),
    ('Ventas', 'income'),
    ('Cobros de préstamos', 'income'),
    ('Reembolsos y devoluciones', 'income'),
    ('Regalos recibidos', 'income'),
    ('Intereses y dividendos', 'income'),
    ('Otros ingresos', 'income')
  ) as catalogue(name, direction)
  where existing.user_id = new.id
    and lower(regexp_replace(btrim(existing.name), '[[:space:]]+', ' ', 'g'))
      = lower(regexp_replace(btrim(catalogue.name), '[[:space:]]+', ' ', 'g'))
    and existing.direction <> catalogue.direction
    and existing.direction <> 'both';

  return new;
end;
$$;

revoke all on function public.handle_new_user_finance_profile() from public, anon, authenticated;

drop trigger if exists on_auth_user_created_finance on auth.users;
create trigger on_auth_user_created_finance
  after insert on auth.users
  for each row execute function public.handle_new_user_finance_profile();

-- Existing users are prepared by the same idempotent catalogue rules.
insert into public.profiles (id, display_name)
select
  users.id,
  coalesce(
    nullif(btrim(users.raw_user_meta_data ->> 'full_name'), ''),
    nullif(btrim(users.raw_user_meta_data ->> 'name'), ''),
    nullif(split_part(coalesce(users.email, ''), '@', 1), '')
  )
from auth.users as users
on conflict (id) do nothing;

insert into public.categories (
  user_id, name, direction, icon_key, color_hex, is_default, is_active
)
select users.id, catalogue.name, catalogue.direction, catalogue.icon_key,
  catalogue.color_hex, true, true
from auth.users as users
cross join (values
    ('Vivienda', 'expense', 'house', '#60a5fa'),
    ('Alimentación', 'expense', 'shopping-basket', '#34d399'),
    ('Transporte', 'expense', 'car-front', '#fbbf24'),
    ('Salud', 'expense', 'heart-pulse', '#f472b6'),
    ('Educación', 'expense', 'graduation-cap', '#a78bfa'),
    ('Ropa y calzado', 'expense', 'shirt', '#fb923c'),
    ('Restaurantes', 'expense', 'utensils', '#f59e0b'),
    ('Ocio', 'expense', 'gamepad-2', '#c084fc'),
    ('Suministros', 'expense', 'zap', '#facc15'),
    ('Telefonía e Internet', 'expense', 'smartphone', '#38bdf8'),
    ('Suscripciones', 'expense', 'repeat', '#2dd4bf'),
    ('Seguros', 'expense', 'shield-check', '#818cf8'),
    ('Finanzas y deudas', 'expense', 'wallet', '#f87171'),
    ('Cuidado personal', 'expense', 'user-round', '#a3a3a3'),
    ('Viajes', 'expense', 'plane', '#60a5fa'),
    ('Mascotas', 'expense', 'paw-print', '#d97706'),
    ('Impuestos y tasas', 'expense', 'receipt', '#94a3b8'),
    ('Otros gastos', 'expense', 'package', '#64748b'),
    ('Nómina', 'income', 'briefcase', '#22c55e'),
    ('Trabajo autónomo', 'income', 'briefcase', '#10b981'),
    ('Trabajos puntuales', 'income', 'calendar-clock', '#34d399'),
    ('Propinas', 'income', 'hand-coins', '#fbbf24'),
    ('Prestaciones y ayudas', 'income', 'hand-heart', '#60a5fa'),
    ('Alquileres recibidos', 'income', 'house', '#818cf8'),
    ('Ventas', 'income', 'tag', '#a78bfa'),
    ('Cobros de préstamos', 'income', 'hand-coins', '#fb923c'),
    ('Reembolsos y devoluciones', 'income', 'refresh-ccw', '#2dd4bf'),
    ('Regalos recibidos', 'income', 'gift', '#f472b6'),
    ('Intereses y dividendos', 'income', 'trending-up', '#38bdf8'),
    ('Otros ingresos', 'income', 'plus-circle', '#94a3b8')
) as catalogue(name, direction, icon_key, color_hex)
on conflict do nothing;

update public.categories as existing
set direction = 'both'
from (values
  ('Vivienda', 'expense'),
  ('Alimentación', 'expense'),
  ('Transporte', 'expense'),
  ('Salud', 'expense'),
  ('Educación', 'expense'),
  ('Ropa y calzado', 'expense'),
  ('Restaurantes', 'expense'),
  ('Ocio', 'expense'),
  ('Suministros', 'expense'),
  ('Telefonía e Internet', 'expense'),
  ('Suscripciones', 'expense'),
  ('Seguros', 'expense'),
  ('Finanzas y deudas', 'expense'),
  ('Cuidado personal', 'expense'),
  ('Viajes', 'expense'),
  ('Mascotas', 'expense'),
  ('Impuestos y tasas', 'expense'),
  ('Otros gastos', 'expense'),
  ('Nómina', 'income'),
  ('Trabajo autónomo', 'income'),
  ('Trabajos puntuales', 'income'),
  ('Propinas', 'income'),
  ('Prestaciones y ayudas', 'income'),
  ('Alquileres recibidos', 'income'),
  ('Ventas', 'income'),
  ('Cobros de préstamos', 'income'),
  ('Reembolsos y devoluciones', 'income'),
  ('Regalos recibidos', 'income'),
  ('Intereses y dividendos', 'income'),
  ('Otros ingresos', 'income')
) as catalogue(name, direction)
where lower(regexp_replace(btrim(existing.name), '[[:space:]]+', ' ', 'g'))
    = lower(regexp_replace(btrim(catalogue.name), '[[:space:]]+', ' ', 'g'))
  and existing.direction <> catalogue.direction
  and existing.direction <> 'both';
