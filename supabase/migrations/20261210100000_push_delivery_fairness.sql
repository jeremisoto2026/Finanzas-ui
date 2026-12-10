-- Fair push delivery and a cap on registered devices.
--
-- 1. Each person keeps at most 10 devices per channel (Android FCM tokens and web push
--    subscriptions). Registering an 11th removes the one that has gone longest without
--    refreshing, so a forgotten phone never blocks a new one, and nobody can make every
--    reminder fan out to thousands of fake devices.
-- 2. next_push_delivery_batch gives everyone with a device their own share of the hourly
--    batch before the batch is cut, so one person's backlog cannot delay everyone else.

create or replace function private.trim_fcm_push_tokens()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.fcm_push_tokens t
  where t.user_id = new.user_id
    and t.id in (
      select id from public.fcm_push_tokens
      where user_id = new.user_id
      order by updated_at desc, created_at desc, id desc
      offset 10
    );
  return null;
end;
$$;

create or replace function private.trim_push_subscriptions()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.push_subscriptions s
  where s.user_id = new.user_id
    and s.id in (
      select id from public.push_subscriptions
      where user_id = new.user_id
      order by updated_at desc, created_at desc, id desc
      offset 10
    );
  return null;
end;
$$;

revoke all on function private.trim_fcm_push_tokens() from public, anon, authenticated;
revoke all on function private.trim_push_subscriptions() from public, anon, authenticated;

drop trigger if exists fcm_push_tokens_keep_ten on public.fcm_push_tokens;
create trigger fcm_push_tokens_keep_ten
  after insert or update of user_id, updated_at on public.fcm_push_tokens
  for each row execute function private.trim_fcm_push_tokens();

drop trigger if exists push_subscriptions_keep_ten on public.push_subscriptions;
create trigger push_subscriptions_keep_ten
  after insert or update of user_id, updated_at on public.push_subscriptions
  for each row execute function private.trim_push_subscriptions();

-- Bring existing accounts under the same limit.
delete from public.fcm_push_tokens t
using (
  select id, row_number() over (partition by user_id order by updated_at desc, created_at desc, id desc) as position
  from public.fcm_push_tokens
) ranked
where ranked.id = t.id and ranked.position > 10;

delete from public.push_subscriptions s
using (
  select id, row_number() over (partition by user_id order by updated_at desc, created_at desc, id desc) as position
  from public.push_subscriptions
) ranked
where ranked.id = s.id and ranked.position > 10;

create or replace function public.next_push_delivery_batch(
  p_since timestamptz,
  p_per_user integer,
  p_limit integer
)
returns table (
  id uuid,
  user_id uuid,
  reminder_key text,
  source_type text,
  title text,
  body text,
  due_on date,
  amount numeric,
  currency_code text
)
language sql
stable
security invoker
set search_path = ''
as $$
  select ranked.id, ranked.user_id, ranked.reminder_key, ranked.source_type, ranked.title,
         ranked.body, ranked.due_on, ranked.amount, ranked.currency_code::text
  from (
    select n.*,
           row_number() over (partition by n.user_id order by n.created_at, n.id) as position
    from public.notifications n
    where n.push_status in ('pending', 'failed')
      and n.created_at >= p_since
      and (
        exists (select 1 from public.fcm_push_tokens t where t.user_id = n.user_id)
        or exists (select 1 from public.push_subscriptions s where s.user_id = n.user_id)
      )
  ) ranked
  where ranked.position <= least(greatest(coalesce(p_per_user, 1), 1), 50)
  -- Round robin: everybody's oldest pending notice goes before anybody's second one.
  order by ranked.position, ranked.created_at, ranked.id
  limit least(greatest(coalesce(p_limit, 1), 1), 500);
$$;

revoke all on function public.next_push_delivery_batch(timestamptz, integer, integer) from public, anon, authenticated;
grant execute on function public.next_push_delivery_batch(timestamptz, integer, integer) to service_role;
