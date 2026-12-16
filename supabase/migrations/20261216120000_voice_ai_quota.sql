-- Dictado con IA: cupo propio por usuario («voice-ai»). La IA solo se usa cuando el
-- intérprete del móvil no entiende la frase y el usuario ha aceptado la IA. El tope
-- diario mantiene el gasto dentro del plan gratuito del proveedor.

alter table public.user_api_rate_limits
  drop constraint if exists user_api_rate_limits_scope_check;
alter table public.user_api_rate_limits
  add constraint user_api_rate_limits_scope_check check (scope in (
    'finance-write',
    'finance-ai-lab',
    'notification-sync',
    'notification-ai',
    'merchant-lookup',
    'account-deletion',
    'voice-ai'
  ));

create or replace function private.user_rate_limit_for_scope(
  p_scope text,
  out minute_limit integer,
  out day_limit integer
)
language plpgsql
immutable
set search_path = public, pg_temp
as $$
begin
  if p_scope = 'finance-ai-lab' then
    minute_limit := 10; day_limit := 100;
  elsif p_scope = 'finance-write' then
    minute_limit := 60; day_limit := 2000;
  elsif p_scope = 'notification-sync' then
    minute_limit := 30; day_limit := 600;
  elsif p_scope = 'notification-ai' then
    minute_limit := 60; day_limit := 300;
  elsif p_scope = 'merchant-lookup' then
    minute_limit := 20; day_limit := 300;
  elsif p_scope = 'account-deletion' then
    minute_limit := 3; day_limit := 10;
  elsif p_scope = 'voice-ai' then
    minute_limit := 6; day_limit := 40;
  else
    raise exception 'El ámbito de uso no está permitido.'
      using errcode = '22023';
  end if;
end;
$$;

revoke all on function private.user_rate_limit_for_scope(text) from public, anon, authenticated;
