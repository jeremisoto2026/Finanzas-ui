alter table public.categories
  add column if not exists icon_key text not null default 'tag',
  add column if not exists color_hex text not null default '#64748b',
  add column if not exists is_default boolean not null default false;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'categories_icon_key_check') then
    alter table public.categories add constraint categories_icon_key_check check (icon_key ~ '^[a-z0-9-]{2,40}$');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'categories_color_hex_check') then
    alter table public.categories add constraint categories_color_hex_check check (color_hex ~ '^#[0-9A-Fa-f]{6}$');
  end if;
end
$$;

-- Solo metadatos visuales; no se renombran, eliminan ni reasignan movimientos o presupuestos.
update public.categories as category
set is_default = true, icon_key = catalogue.icon_key, color_hex = catalogue.color_hex
from (values
  ('Vivienda', 'house', '#60a5fa'), ('Alimentación', 'shopping-basket', '#34d399'),
  ('Transporte', 'car-front', '#fbbf24'), ('Salud', 'heart-pulse', '#f472b6'),
  ('Educación', 'graduation-cap', '#a78bfa'), ('Ropa y calzado', 'shirt', '#fb923c'),
  ('Restaurantes', 'utensils', '#f59e0b'), ('Ocio', 'gamepad-2', '#c084fc'),
  ('Suministros', 'zap', '#facc15'), ('Telefonía e Internet', 'smartphone', '#38bdf8'),
  ('Suscripciones', 'repeat', '#2dd4bf'), ('Seguros', 'shield-check', '#818cf8'),
  ('Finanzas y deudas', 'wallet', '#f87171'), ('Cuidado personal', 'user-round', '#a3a3a3'),
  ('Viajes', 'plane', '#60a5fa'), ('Mascotas', 'paw-print', '#d97706'),
  ('Impuestos y tasas', 'receipt', '#94a3b8'), ('Otros gastos', 'package', '#64748b'),
  ('Nómina', 'briefcase', '#22c55e'), ('Trabajo autónomo', 'briefcase', '#10b981'),
  ('Trabajos puntuales', 'calendar-clock', '#34d399'), ('Propinas', 'hand-coins', '#fbbf24'),
  ('Prestaciones y ayudas', 'hand-heart', '#60a5fa'), ('Alquileres recibidos', 'house', '#818cf8'),
  ('Ventas', 'tag', '#a78bfa'), ('Cobros de préstamos', 'hand-coins', '#fb923c'),
  ('Reembolsos y devoluciones', 'refresh-ccw', '#2dd4bf'), ('Regalos recibidos', 'gift', '#f472b6'),
  ('Intereses y dividendos', 'trending-up', '#38bdf8'), ('Otros ingresos', 'plus-circle', '#94a3b8')
) as catalogue(name, icon_key, color_hex)
where category.name = catalogue.name;
