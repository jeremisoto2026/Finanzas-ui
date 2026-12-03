create table if not exists public.merchant_ai_suggestions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  merchant_key text not null check (length(merchant_key) between 1 and 120),
  merchant_name text not null check (length(merchant_name) between 2 and 160),
  category_id uuid not null,
  confidence numeric(4,3) not null check (confidence >= 0.65 and confidence < 0.9),
  source text not null default 'cloudflare-workers-ai'
    check (source = 'cloudflare-workers-ai'),
  expires_at timestamptz not null default (now() + interval '30 days'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, merchant_key),
  foreign key (category_id, user_id)
    references public.categories(id, user_id) on delete cascade
);

create index if not exists merchant_ai_suggestions_user_expiry_idx
  on public.merchant_ai_suggestions(user_id, expires_at);

alter table public.merchant_ai_suggestions enable row level security;

create policy merchant_ai_suggestions_owner_all
  on public.merchant_ai_suggestions for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.merchant_ai_suggestions from anon, public;
grant select, insert, update, delete on public.merchant_ai_suggestions to authenticated;

comment on table public.merchant_ai_suggestions is
  'Unconfirmed AI merchant-category suggestions. This table is never used as a confirmed merchant rule; confidence remains below 0.90 and entries expire after 30 days.';

comment on column public.merchant_ai_suggestions.merchant_key is
  'Normalized merchant key used for per-user suggestion cache lookups.';
comment on column public.merchant_ai_suggestions.confidence is
  'AI suggestion confidence below 0.90; it must not become an automatically confirmed merchant rule.';
comment on column public.merchant_ai_suggestions.expires_at is
  'Suggestions past this timestamp are ignored and may be refreshed by a later AI result.';
