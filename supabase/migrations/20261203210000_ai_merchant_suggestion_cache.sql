-- Short-lived, per-user cache for advisory AI merchant suggestions.
-- Confidence is intentionally capped below 0.9 so this can never become a confirmed rule.
create table if not exists public.ai_merchant_suggestion_cache (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  merchant_key text not null check (length(merchant_key) between 2 and 120),
  category_id uuid not null,
  confidence numeric(4,3) not null check (confidence >= 0 and confidence < 0.900),
  expires_at timestamptz not null default (now() + interval '30 days'),
  updated_at timestamptz not null default now(),
  unique (user_id, merchant_key),
  foreign key (category_id, user_id)
    references public.categories(id, user_id) on delete cascade
);

create index if not exists ai_merchant_suggestion_cache_expires_at_idx
  on public.ai_merchant_suggestion_cache (expires_at);

alter table public.ai_merchant_suggestion_cache enable row level security;

create policy "Users can read their AI merchant suggestions"
  on public.ai_merchant_suggestion_cache for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy "Users can create their AI merchant suggestions"
  on public.ai_merchant_suggestion_cache for insert
  to authenticated
  with check (user_id = (select auth.uid()));

create policy "Users can update their AI merchant suggestions"
  on public.ai_merchant_suggestion_cache for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Users can delete their AI merchant suggestions"
  on public.ai_merchant_suggestion_cache for delete
  to authenticated
  using (user_id = (select auth.uid()));

grant select, insert, update, delete on public.ai_merchant_suggestion_cache to authenticated;

comment on table public.ai_merchant_suggestion_cache is
  'Short-lived advisory AI category cache. Confidence must remain below 0.9 and rows are never treated as confirmed merchant rules.';
