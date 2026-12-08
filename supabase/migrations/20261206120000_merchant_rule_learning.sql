-- Fase 7, tarea 7.4: aprender reglas de comercio a partir de las confirmaciones del usuario.
-- La función es SECURITY INVOKER: se ejecuta con los permisos del usuario y las políticas RLS
-- existentes de merchant_category_rules siguen siendo la única barrera de acceso.

alter table public.merchant_category_rules
  add column if not exists confirmation_count integer not null default 0
    check (confirmation_count >= 0),
  add column if not exists last_confirmed_at timestamptz;

comment on column public.merchant_category_rules.confirmation_count is
  'Confirmaciones consecutivas del usuario con la misma categoría. 0 = regla creada a mano o por búsqueda.';

-- Escalera de confianza: 1 confirmación = 0,75 (solo sugerencia), 2 = 0,90 (se aplica sola en la
-- siguiente captura, que sigue pendiente de confirmar), 3 o más = 0,95.
create or replace function public.merchant_rule_confidence_for(p_confirmations integer)
returns numeric
language sql
immutable
set search_path = public, pg_temp
as $$
  select case
    when p_confirmations >= 3 then 0.950
    when p_confirmations = 2 then 0.900
    when p_confirmations = 1 then 0.750
    else 0.000
  end::numeric(4,3)
$$;

create or replace function public.reinforce_merchant_category_rule(
  p_merchant_key text,
  p_merchant_name text,
  p_category_id uuid
)
returns public.merchant_category_rules
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_key text := btrim(coalesce(p_merchant_key, ''));
  v_name text := left(btrim(coalesce(nullif(btrim(p_merchant_name), ''), p_merchant_key, '')), 160);
  v_rule public.merchant_category_rules;
  v_inserted boolean := false;
  v_count integer;
begin
  if v_user_id is null then
    raise exception 'La sesión no es válida.' using errcode = '42501';
  end if;
  if length(v_key) not between 2 and 120 then
    raise exception 'El comercio no es válido.' using errcode = '22023';
  end if;
  if length(v_name) < 2 then
    v_name := v_key;
  end if;
  if p_category_id is null then
    raise exception 'Falta la categoría confirmada.' using errcode = '22023';
  end if;

  insert into public.merchant_category_rules (
    user_id, merchant_key, merchant_name, category_id, source, confidence,
    confirmation_count, last_confirmed_at, updated_at
  )
  values (
    v_user_id, v_key, v_name, p_category_id, 'user', public.merchant_rule_confidence_for(1),
    1, now(), now()
  )
  on conflict (user_id, merchant_key) do nothing
  returning * into v_rule;
  v_inserted := found;
  if v_inserted then
    return v_rule;
  end if;

  select * into v_rule
  from public.merchant_category_rules
  where user_id = v_user_id and merchant_key = v_key
  for update;

  if v_rule.category_id = p_category_id then
    v_count := v_rule.confirmation_count + 1;
    update public.merchant_category_rules
    set confirmation_count = v_count,
        -- A rule the user created by hand (count 0, source user) keeps its higher confidence.
        confidence = greatest(
          case when v_rule.source = 'user' then v_rule.confidence else 0 end,
          public.merchant_rule_confidence_for(v_count)
        ),
        source = 'user',
        last_confirmed_at = now(),
        updated_at = now()
    where id = v_rule.id
    returning * into v_rule;
  else
    -- The user chose another category: the old rule is replaced and starts again at 0,75,
    -- so it is suggested but no longer applied on its own.
    update public.merchant_category_rules
    set category_id = p_category_id,
        merchant_name = v_name,
        confirmation_count = 1,
        confidence = public.merchant_rule_confidence_for(1),
        source = 'user',
        osm_type = null,
        osm_id = null,
        last_confirmed_at = now(),
        updated_at = now()
    where id = v_rule.id
    returning * into v_rule;
  end if;
  return v_rule;
end;
$$;

revoke all on function public.reinforce_merchant_category_rule(text, text, uuid) from public, anon;
grant execute on function public.reinforce_merchant_category_rule(text, text, uuid) to authenticated;
revoke all on function public.merchant_rule_confidence_for(integer) from public, anon;
grant execute on function public.merchant_rule_confidence_for(integer) to authenticated;
