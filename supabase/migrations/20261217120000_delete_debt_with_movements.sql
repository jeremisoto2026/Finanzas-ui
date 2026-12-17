-- Deleting a debt also cancels the movements it created: the loan itself
-- (external_source = 'debt_creation') and every payment or collection
-- registered from the debts screen (external_source = 'debt_settlement',
-- idempotency key 'debt:<id>:<uuid>'). Movements are voided, the same way a
-- manually deleted expense or income is, so account balances stay correct.
--
-- It is an AFTER DELETE trigger so the web API and the mobile Edge Function
-- both get it without changes, and so cascaded deletes (account deletion)
-- run it only after the whole statement, when nothing else is touching rows.
create or replace function public.void_deleted_debt_movements()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  update public.transactions
    set status = 'void', updated_at = now()
    where user_id = old.user_id
      and status = 'posted'
      and (
        (external_source = 'debt_creation' and external_reference = old.id::text)
        or (external_source = 'debt_settlement'
            and idempotency_key like 'debt:' || old.id::text || ':%')
      );
  return old;
end;
$$;

revoke all on function public.void_deleted_debt_movements() from public, anon;

drop trigger if exists debts_void_movements_after_delete on public.debts;
create trigger debts_void_movements_after_delete
  after delete on public.debts
  for each row execute function public.void_deleted_debt_movements();
