-- Transactionally remove a user's finance data before the Auth Admin API deletes
-- the identity. Kept in the non-exposed private schema and callable only by service_role.
create or replace function private.delete_user_finance_data(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_user_id is null then
    raise exception 'El identificador de usuario es obligatorio.'
      using errcode = '22004';
  end if;

  -- Clear restrictive references before their referenced ledger rows.
  delete from public.notification_capture_events where user_id = p_user_id;
  delete from public.notification_income_candidates where user_id = p_user_id;
  delete from public.fixed_payment_records where user_id = p_user_id;
  delete from public.installments where user_id = p_user_id;
  delete from public.account_notification_sources where user_id = p_user_id;
  delete from public.merchant_category_rules where user_id = p_user_id;

  delete from public.transactions where user_id = p_user_id;
  delete from public.transfers where user_id = p_user_id;
  delete from public.fixed_payments where user_id = p_user_id;
  delete from public.installment_plans where user_id = p_user_id;

  delete from public.merchant_lookup_cache where user_id = p_user_id;
  delete from public.notifications where user_id = p_user_id;
  delete from public.notification_preferences where user_id = p_user_id;
  delete from public.push_subscriptions where user_id = p_user_id;
  delete from public.fcm_push_tokens where user_id = p_user_id;
  delete from public.financial_items where user_id = p_user_id;
  delete from public.debts where user_id = p_user_id;
  delete from public.reservations where user_id = p_user_id;
  delete from public.budgets where user_id = p_user_id;
  delete from public.monthly_closings where user_id = p_user_id;
  delete from public.import_batches where user_id = p_user_id;
  delete from public.user_api_rate_limits where user_id = p_user_id;

  delete from public.accounts where user_id = p_user_id;
  delete from public.categories where user_id = p_user_id;
end;
$$;

revoke all on function private.delete_user_finance_data(uuid)
  from public, anon, authenticated;
grant execute on function private.delete_user_finance_data(uuid)
  to service_role;

comment on function private.delete_user_finance_data(uuid) is
  'Atomically removes one user’s finance data. Server-only; Auth identity is deleted separately through the Auth Admin API.';
