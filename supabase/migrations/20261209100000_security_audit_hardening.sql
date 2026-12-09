-- Security audit (December 2026) follow-up.
-- 1. New per-user quota scopes: merchant lookups, paid AI calls during capture sync and
--    account deletion attempts. AI calls are metered per call, not per request.
-- 2. Web push subscriptions may only point at the public push services of the browsers.
-- 3. Installment plans get an upper bound on the number of installments.
-- 4. Notification tables keep only the privileges the app uses.

alter table public.user_api_rate_limits
  drop constraint if exists user_api_rate_limits_scope_check;
alter table public.user_api_rate_limits
  add constraint user_api_rate_limits_scope_check check (scope in (
    'finance-write',
    'finance-ai-lab',
    'notification-sync',
    'notification-ai',
    'merchant-lookup',
    'account-deletion'
  ));

-- Limits live in one place so both quota functions agree.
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
  else
    raise exception 'El ámbito de uso no está permitido.'
      using errcode = '22023';
  end if;
end;
$$;

revoke all on function private.user_rate_limit_for_scope(text) from public, anon, authenticated;

/**
 * Reserves up to p_units of a scope for the signed-in user and returns how many were
 * granted (0 when the minute or day allowance is spent). One atomic statement per call.
 */
create or replace function public.consume_user_rate_limit_units(p_scope text, p_units integer)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_minute timestamptz := date_trunc('minute', now());
  v_day date := (now() at time zone 'UTC')::date;
  v_limits record;
  v_minute_used integer;
  v_day_used integer;
  v_granted integer;
begin
  if v_user_id is null then
    raise exception 'Debes iniciar sesión para continuar.'
      using errcode = '42501';
  end if;
  if p_units is null or p_units < 1 or p_units > 100 then
    raise exception 'La cantidad solicitada no es válida.'
      using errcode = '22023';
  end if;

  select * into v_limits from private.user_rate_limit_for_scope(p_scope);

  insert into public.user_api_rate_limits as counters (
    user_id, scope, minute_bucket, minute_count, day_bucket, day_count, updated_at
  ) values (
    v_user_id, p_scope, v_minute, 0, v_day, 0, now()
  )
  on conflict (user_id, scope) do nothing;

  select
    case when minute_bucket = v_minute then minute_count else 0 end,
    case when day_bucket = v_day then day_count else 0 end
  into v_minute_used, v_day_used
  from public.user_api_rate_limits
  where user_id = v_user_id and scope = p_scope
  for update;

  v_granted := greatest(0, least(
    p_units,
    v_limits.minute_limit - v_minute_used,
    v_limits.day_limit - v_day_used
  ));

  update public.user_api_rate_limits set
    minute_bucket = v_minute,
    minute_count = v_minute_used + v_granted,
    day_bucket = v_day,
    day_count = v_day_used + v_granted,
    updated_at = now()
  where user_id = v_user_id and scope = p_scope;

  return v_granted;
end;
$$;

revoke all on function public.consume_user_rate_limit_units(text, integer) from public, anon;
grant execute on function public.consume_user_rate_limit_units(text, integer) to authenticated;

create or replace function public.consume_user_rate_limit(p_scope text)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  return public.consume_user_rate_limit_units(p_scope, 1) = 1;
end;
$$;

revoke all on function public.consume_user_rate_limit(text) from public, anon;
grant execute on function public.consume_user_rate_limit(text) to authenticated;

-- Browsers hand out endpoints on these push services only. Anything else would make the
-- reminder worker send signed requests to a host chosen by the user.
alter table public.push_subscriptions
  add constraint push_subscriptions_endpoint_known_service check (
    endpoint ~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com|[a-z0-9-]+\.push\.apple\.com)/'
    and length(endpoint) <= 2048
  ) not valid;

delete from public.push_subscriptions
where endpoint !~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com|[a-z0-9-]+\.push\.apple\.com)/'
   or length(endpoint) > 2048;

alter table public.push_subscriptions
  validate constraint push_subscriptions_endpoint_known_service;

alter table public.installment_plans
  add constraint installment_plans_total_upper_bound
  check (installments_total <= 600) not valid;

-- Least privilege: anonymous visitors never use these tables, and signed-in users only
-- read notifications and mark them as read.
revoke all on public.notification_preferences, public.push_subscriptions,
  public.notifications, public.fcm_push_tokens, public.fixed_payment_records,
  public.ai_merchant_suggestion_cache
  from anon;
revoke insert, delete, truncate, references, trigger on public.notifications from authenticated;
