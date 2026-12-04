-- Privacy-safe decision telemetry: no notification text, merchant text, or amounts.
create table if not exists public.notification_capture_decisions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  capture_fingerprint text not null check (length(capture_fingerprint) between 16 and 128),
  capture_kind text not null check (capture_kind in ('expense', 'income')),
  decision_source text not null default 'none'
    check (decision_source in ('deterministic', 'ai', 'none')),
  regex_direction text
    check (regex_direction is null or regex_direction in ('income', 'expense')),
  ai_direction text
    check (ai_direction is null or ai_direction in ('income', 'expense', 'unknown')),
  ai_confidence numeric(5,4)
    check (ai_confidence is null or (ai_confidence >= 0 and ai_confidence <= 1)),
  ai_disagreed boolean not null default false,
  ai_model text check (ai_model is null or length(ai_model) <= 200),
  ai_latency_ms integer check (ai_latency_ms is null or ai_latency_ms >= 0),
  ai_failed boolean not null default false,
  final_direction text
    check (final_direction is null or final_direction in ('income', 'expense', 'ignored')),
  final_category text check (final_category is null or length(final_category) <= 120),
  discarded boolean not null default false,
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  expires_at timestamptz not null default (now() + interval '90 days'),
  unique (user_id, capture_fingerprint),
  check (expires_at > created_at),
  check (not discarded or final_direction = 'ignored')
);

create index if not exists notification_capture_decisions_user_created_idx
  on public.notification_capture_decisions(user_id, created_at desc);
create index if not exists notification_capture_decisions_expiry_idx
  on public.notification_capture_decisions(expires_at);

comment on table public.notification_capture_decisions is
  'Privacy-safe AI decision telemetry. Never store notification text, merchant text, account identifiers, or transaction amounts. Rows expire after 90 days.';
comment on column public.notification_capture_decisions.capture_fingerprint is
  'Opaque per-user hash that links a review decision to its capture without retaining notification contents.';
comment on column public.notification_capture_decisions.ai_model is
  'Workers AI model ID used for this decision; no prompt, evidence text, or notification body is stored.';

alter table public.notification_capture_decisions enable row level security;
alter table public.notification_capture_decisions force row level security;

create policy notification_capture_decisions_owner_select
  on public.notification_capture_decisions
  for select to authenticated
  using ((select auth.uid()) = user_id and expires_at > now());

create policy notification_capture_decisions_owner_update
  on public.notification_capture_decisions
  for update to authenticated
  using ((select auth.uid()) = user_id and expires_at > now())
  with check ((select auth.uid()) = user_id and expires_at > now());

revoke all on public.notification_capture_decisions from anon, public, authenticated;
-- The client can resolve its own row, but cannot create telemetry or rewrite
-- model inputs/metrics. Inserts are performed by the Preview Edge Function.
grant select (id, user_id, capture_fingerprint, expires_at)
  on public.notification_capture_decisions to authenticated;
grant update (final_direction, final_category, discarded, resolved_at)
  on public.notification_capture_decisions to authenticated;
grant all on public.notification_capture_decisions to service_role;

create or replace function public.purge_expired_notification_capture_decisions()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  deleted_count bigint;
begin
  delete from public.notification_capture_decisions
  where expires_at <= now();
  get diagnostics deleted_count = row_count;
  return deleted_count;
end;
$$;

revoke all on function public.purge_expired_notification_capture_decisions() from public, anon, authenticated;
grant execute on function public.purge_expired_notification_capture_decisions() to service_role;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid)
    from cron.job
    where jobname = 'purge-expired-notification-capture-decisions';

    perform cron.schedule(
      'purge-expired-notification-capture-decisions',
      '17 3 * * *',
      'select public.purge_expired_notification_capture_decisions();'
    );
  end if;
end
$$;
