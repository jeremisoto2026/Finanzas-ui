-- Server-side category/account lookup avoids loading every row into JavaScript.
-- Functions run as the authenticated caller; RLS and auth.uid() remain authoritative.

create or replace function public.get_or_create_category(
  p_name text,
  p_direction text default 'both'
)
returns uuid
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_name text;
  v_normalized_name text;
  v_category_id uuid;
  v_existing_direction text;
  v_direction text := coalesce(p_direction, 'both');
begin
  if v_user_id is null then
    raise exception 'Debes iniciar sesión para gestionar categorías.'
      using errcode = '42501';
  end if;

  if v_direction not in ('income', 'expense', 'both') then
    raise exception 'La dirección de la categoría no es válida.'
      using errcode = '23514';
  end if;

  v_name := regexp_replace(btrim(coalesce(p_name, '')), '[[:space:]]+', ' ', 'g');
  if v_name = '' then
    return null;
  end if;
  if char_length(v_name) > 80 then
    raise exception 'El nombre de la categoría no puede superar 80 caracteres.'
      using errcode = '23514';
  end if;

  v_normalized_name := lower(v_name);

  insert into public.categories (user_id, name, direction)
  values (v_user_id, v_name, v_direction)
  on conflict (
    user_id,
    (lower(regexp_replace(btrim(name), '[[:space:]]+', ' ', 'g')))
  ) do nothing
  returning id into v_category_id;

  if v_category_id is not null then
    return v_category_id;
  end if;

  select id, direction
    into v_category_id, v_existing_direction
  from public.categories
  where user_id = v_user_id
    and lower(regexp_replace(btrim(name), '[[:space:]]+', ' ', 'g')) = v_normalized_name
  order by created_at asc, id asc
  limit 1
  for update;

  if v_category_id is null then
    raise exception 'No se pudo encontrar o crear la categoría.'
      using errcode = 'P0001';
  end if;

  if v_existing_direction <> v_direction and v_existing_direction <> 'both' then
    update public.categories
      set direction = 'both'
    where id = v_category_id and user_id = v_user_id;
  end if;

  return v_category_id;
end;
$$;

create index if not exists accounts_user_normalized_name_idx
  on public.accounts (
    user_id,
    lower(regexp_replace(btrim(name), '[[:space:]]+', ' ', 'g'))
  );

create or replace function public.get_or_create_account(
  p_name text,
  p_opening_balance_date date default current_date
)
returns uuid
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_name text;
  v_normalized_name text;
  v_account_id uuid;
begin
  if v_user_id is null then
    raise exception 'Debes iniciar sesión para gestionar cuentas.'
      using errcode = '42501';
  end if;

  v_name := regexp_replace(btrim(coalesce(p_name, '')), '[[:space:]]+', ' ', 'g');
  if v_name = '' then
    v_name := 'Sin asignar';
  end if;
  if char_length(v_name) > 120 then
    raise exception 'El nombre de la cuenta no puede superar 120 caracteres.'
      using errcode = '23514';
  end if;

  v_normalized_name := lower(v_name);

  -- Serialize concurrent creates for the same user/name without requiring a
  -- destructive deduplication of historical accounts with case variants.
  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text || ':' || v_normalized_name, 0));

  select id into v_account_id
  from public.accounts
  where user_id = v_user_id
    and lower(regexp_replace(btrim(name), '[[:space:]]+', ' ', 'g')) = v_normalized_name
  order by created_at asc, id asc
  limit 1;

  if v_account_id is not null then
    return v_account_id;
  end if;

  insert into public.accounts (
    user_id, name, opening_balance, opening_balance_date
  ) values (
    v_user_id, v_name, 0, coalesce(p_opening_balance_date, current_date)
  )
  returning id into v_account_id;

  return v_account_id;
end;
$$;

revoke all on function public.get_or_create_category(text, text) from public, anon;
revoke all on function public.get_or_create_account(text, date) from public, anon;
grant execute on function public.get_or_create_category(text, text) to authenticated;
grant execute on function public.get_or_create_account(text, date) to authenticated;
