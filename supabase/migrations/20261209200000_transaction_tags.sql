-- Etiquetas libres en los movimientos («viaje-madrid», «navidad») para agrupar
-- gastos de distintas categorías y ver cuánto se lleva en cada una.
-- No cambia las políticas RLS: la columna vive en `transactions`, que ya solo
-- deja ver y escribir sus filas al propietario.

create or replace function public.transaction_tags_are_valid(tags text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select cardinality(tags) <= 10
    and coalesce(
      (
        select bool_and(tag ~ '^[a-z0-9ñáéíóúü][a-z0-9ñáéíóúü_-]{0,39}$')
        from unnest(tags) as tag
      ),
      true
    )
$$;

comment on function public.transaction_tags_are_valid(text[]) is
  'Hasta 10 etiquetas en minúsculas, de 1 a 40 caracteres (letras, números, guion y guion bajo).';

alter table public.transactions
  add column if not exists tags text[] not null default '{}';

alter table public.transactions
  drop constraint if exists transactions_tags_valid;

alter table public.transactions
  add constraint transactions_tags_valid
  check (public.transaction_tags_are_valid(tags));

create index if not exists transactions_tags_gin
  on public.transactions using gin (tags);
