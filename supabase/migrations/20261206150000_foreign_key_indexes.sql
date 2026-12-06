-- Auditoría de diciembre: índices para claves foráneas sin índice que las cubra
-- (aviso "unindexed_foreign_keys" de Supabase). Solo añade índices: no cambia
-- datos, columnas, políticas ni RLS.

create index if not exists account_notification_sources_account_user_idx
  on public.account_notification_sources (account_id, user_id);
create index if not exists debts_account_user_idx
  on public.debts (account_id, user_id);
create index if not exists fixed_payment_records_account_user_idx
  on public.fixed_payment_records (account_id, user_id);
create index if not exists fixed_payment_records_fixed_payment_user_idx
  on public.fixed_payment_records (fixed_payment_id, user_id);
create index if not exists fixed_payment_records_transaction_user_idx
  on public.fixed_payment_records (transaction_id, user_id);
create index if not exists fixed_payment_records_user_idx
  on public.fixed_payment_records (user_id);
create index if not exists merchant_category_rules_category_user_idx
  on public.merchant_category_rules (category_id, user_id);
create index if not exists notification_capture_events_account_user_idx
  on public.notification_capture_events (account_id, user_id);
create index if not exists notification_capture_events_category_user_idx
  on public.notification_capture_events (category_id, user_id);
create index if not exists notification_capture_events_matched_tx_user_idx
  on public.notification_capture_events (matched_transaction_id, user_id);
create index if not exists notification_income_candidates_account_user_idx
  on public.notification_income_candidates (account_id, user_id);
create index if not exists notification_income_candidates_matched_tx_user_idx
  on public.notification_income_candidates (matched_transaction_id, user_id);

-- La caché de sugerencias de la IA llega con la fase 7A; solo se indexa si existe.
do $$
begin
  if to_regclass('public.ai_merchant_suggestion_cache') is not null then
    create index if not exists ai_merchant_suggestion_cache_category_user_idx
      on public.ai_merchant_suggestion_cache (category_id, user_id);
  end if;
end
$$;
