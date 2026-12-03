alter table public.notification_capture_events
  add column if not exists amount_source text not null default 'parser',
  add column if not exists amount_mismatch boolean not null default false;

alter table public.notification_income_candidates
  add column if not exists amount_source text not null default 'unknown',
  add column if not exists amount_mismatch boolean not null default false;

-- Existing income amounts were extracted on-device before this metadata existed.
update public.notification_income_candidates
set amount_source = case when amount is null then 'unknown' else 'parser' end
where amount_source = 'unknown';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.notification_capture_events'::regclass
      and conname = 'notification_capture_events_amount_source_check'
  ) then
    alter table public.notification_capture_events
      add constraint notification_capture_events_amount_source_check
      check (amount_source in ('parser', 'ai', 'unknown'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.notification_income_candidates'::regclass
      and conname = 'notification_income_candidates_amount_source_check'
  ) then
    alter table public.notification_income_candidates
      add constraint notification_income_candidates_amount_source_check
      check (amount_source in ('parser', 'ai', 'unknown'));
  end if;
end $$;

comment on column public.notification_capture_events.amount_source is
  'Origin of the pending amount: parser (device deterministic extraction) or ai (suggestion requiring explicit user entry).';
comment on column public.notification_capture_events.amount_mismatch is
  'True when the AI amount disagreed with the deterministic parser amount.';
comment on column public.notification_income_candidates.amount_source is
  'Origin of the pending amount: parser, ai (suggestion requiring explicit user entry), or unknown.';
comment on column public.notification_income_candidates.amount_mismatch is
  'True when the AI amount disagreed with the deterministic parser amount.';
