create table if not exists public.capture_decisions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  capture_fingerprint text not null check (capture_fingerprint ~ '^[0-9a-f]{64}$'),
  merchant_key text,
  decision_origin text not null default 'none'
    check (decision_origin in ('saved_rule', 'explicit_regex', 'device_classifier', 'ai', 'deterministic_merchant', 'none')),
  direction_regex text
    check (direction_regex is null or direction_regex in ('income', 'expense', 'unknown')),
  direction_ai text
    check (direction_ai is null or direction_ai in ('income', 'expense', 'unknown')),
  ai_confidence numeric(4,3)
    check (ai_confidence is null or (ai_confidence >= 0 and ai_confidence <= 1)),
  category_ai text,
  disagreed boolean not null default false,
  ai_model text,
  ai_latency_ms integer check (ai_latency_ms is null or ai_latency_ms between 0 and 120000),
  ai_failed boolean not null default false,
  user_confirmed boolean not null default false,
  user_discarded boolean not null default false,
  final_direction text
    check (final_direction is null or final_direction in ('income', 'expense', 'unknown')),
  final_category text,
  direction_changed boolean not null default false,
  category_changed boolean not null default false,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  expires_at timestamptz not null default (now() + interval '90 days'),
  unique (user_id, capture_fingerprint),
  check (not (user_confirmed and user_discarded))
);

create index if not exists capture_decisions_user_created_idx
  on public.capture_decisions(user_id, created_at desc);

create index if not exists capture_decisions_expiry_idx
  on public.capture_decisions(expires_at);

alter table public.capture_decisions enable row level security;

create policy capture_decisions_owner_all
  on public.capture_decisions
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.capture_decisions from anon, public;
grant select, insert, update, delete on public.capture_decisions to authenticated;

comment on table public.capture_decisions is
  'Privacy-minimized notification classification telemetry. Never store notification body, amount, balance, account number, or raw provider response. Rows expire after 90 days.';
comment on column public.capture_decisions.capture_fingerprint is
  'SHA-256 fingerprint of user_id and capture UUID; does not contain notification text.';
comment on column public.capture_decisions.merchant_key is
  'Normalized merchant identifier only; no notification body or financial amount.';
comment on column public.capture_decisions.final_category is
  'Category label selected by the user; retained only for up to 90 days to evaluate corrections and user-confirmed examples.';
