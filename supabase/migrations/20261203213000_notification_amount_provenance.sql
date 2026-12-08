-- Keep parser-derived amounts authoritative and store AI-only amounts as
-- unconfirmed suggestions that the user must enter/confirm in the review UI.
alter table public.notification_capture_events
  add column if not exists suggested_amount numeric(14,2)
    check (suggested_amount is null or suggested_amount > 0),
  add column if not exists amount_source text not null default 'parser'
    check (amount_source in ('parser', 'ai', 'none')),
  add column if not exists amount_mismatch boolean not null default false;

alter table public.notification_income_candidates
  add column if not exists suggested_amount numeric(14,2)
    check (suggested_amount is null or suggested_amount > 0),
  add column if not exists amount_source text not null default 'parser'
    check (amount_source in ('parser', 'ai', 'none')),
  add column if not exists amount_mismatch boolean not null default false;

update public.notification_capture_events
  set amount_source = 'none'
  where parsed_amount is null;

update public.notification_income_candidates
  set amount_source = 'none'
  where amount is null;

comment on column public.notification_capture_events.amount_source is
  'parser means deterministic bank text extraction; ai means advisory-only model suggestion; none means no amount.';
comment on column public.notification_capture_events.suggested_amount is
  'AI-only suggested amount or alternate amount when parser and AI disagree. Never used to post without user confirmation.';
comment on column public.notification_income_candidates.amount_source is
  'parser means deterministic bank text extraction; ai means advisory-only model suggestion; none means no amount.';
comment on column public.notification_income_candidates.suggested_amount is
  'AI-only suggested amount or alternate amount when parser and AI disagree. The review form requires user entry/confirmation.';

comment on column public.notification_capture_events.amount_mismatch is
  'True when the AI advisory amount differs from the deterministic parser amount; the parser amount remains authoritative.';
comment on column public.notification_income_candidates.amount_mismatch is
  'True when the AI advisory amount differs from the deterministic parser amount; the parser amount remains authoritative.';
