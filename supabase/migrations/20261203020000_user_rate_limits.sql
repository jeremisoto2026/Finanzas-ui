-- Per-user, per-feature counters. Limits are enforced inside the function so
-- callers cannot raise their own quota by changing RPC arguments.

create table if not exists public.user_api_rate_limits (
  user_id uuid not null references auth.users(id) on delete cascade,
  scope text not null check (scope in ('finance-write', 'finance-ai-lab', 'notification-sync')),
  minute_bucket timestamptz not null,
  minute_count integer not null default 0 check (minute_count >= 0),
  day_bucket date not null,
  day_count integer not null default 0 check (day_count >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, scope)
);

alter table public.user_api_rate_limits enable row level security;
revoke all on table public.user_api_rate_limits from anon, authenticated, public;

create or replace function public.consume_user_rate_limit(p_scope text)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_minute timestamptz := date_trunc('minute', now());
  v_day date := (now() at time zone 'UTC')::date;
  v_minute_limit integer;
  v_day_limit integer;
  v_minute_count integer;
  v_day_count integer;
begin
  if v_user_id is null then
    raise exception 'Debes iniciar sesión para continuar.'
      using errcode = '42501';
  end if;

  if p_scope = 'finance-ai-lab' then
    v_minute_limit := 10;
    v_day_limit := 100;
  elsif p_scope = 'finance-write' then
    v_minute_limit := 60;
    v_day_limit := 2000;
  elsif p_scope = 'notification-sync' then
    v_minute_limit := 30;
    v_day_limit := 600;
  else
    raise exception 'El ámbito de uso no está permitido.'
      using errcode = '22023';
  end if;

  insert into public.user_api_rate_limits as counters (
    user_id, scope, minute_bucket, minute_count, day_bucket, day_count, updated_at
  ) values (
    v_user_id, p_scope, v_minute, 1, v_day, 1, now()
  )
  on conflict (user_id, scope) do update set
    minute_bucket = case
      when counters.minute_bucket = v_minute then counters.minute_bucket
      else v_minute
    end,
    minute_count = case
      when counters.minute_bucket = v_minute then counters.minute_count + 1
      else 1
    end,
    day_bucket = case
      when counters.day_bucket = v_day then counters.day_bucket
      else v_day
    end,
    day_count = case
      when counters.day_bucket = v_day then counters.day_count + 1
      else 1
    end,
    updated_at = now()
  returning minute_count, day_count
    into v_minute_count, v_day_count;

  return v_minute_count <= v_minute_limit and v_day_count <= v_day_limit;
end;
$$;

revoke all on function public.consume_user_rate_limit(text) from public, anon;
grant execute on function public.consume_user_rate_limit(text) to authenticated;
