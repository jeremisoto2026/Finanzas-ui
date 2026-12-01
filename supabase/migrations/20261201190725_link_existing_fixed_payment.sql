-- Link an already-posted expense to a scheduled fixed-payment period.
-- This records the reconciliation only; it deliberately does not create another transaction.
create or replace function public.link_existing_fixed_payment(
  p_fixed_payment_id uuid,
  p_transaction_id uuid,
  p_period_key date
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_payment public.fixed_payments%rowtype;
  v_transaction public.transactions%rowtype;
  v_account public.accounts%rowtype;
  v_existing public.fixed_payment_records%rowtype;
  v_next_due date;
  v_amount_tolerance numeric(14,2);
begin
  if v_user_id is null then
    raise exception 'Debes iniciar sesión para vincular el pago fijo.';
  end if;
  if p_fixed_payment_id is null or p_transaction_id is null or p_period_key is null then
    raise exception 'Falta el pago fijo, el gasto o el periodo que se quiere vincular.';
  end if;

  select * into v_payment
  from public.fixed_payments
  where id = p_fixed_payment_id
    and user_id = v_user_id
    and status = 'active'
  for update;
  if not found then
    raise exception 'No se encontró el pago fijo activo.';
  end if;

  -- Repeated requests for the same period are idempotent.
  select * into v_existing
  from public.fixed_payment_records
  where fixed_payment_id = p_fixed_payment_id
    and user_id = v_user_id
    and period_key = p_period_key;
  if found then
    if v_existing.transaction_id = p_transaction_id then
      return jsonb_build_object(
        'success', true, 'alreadyRecorded', true,
        'transactionId', v_existing.transaction_id,
        'periodKey', v_existing.period_key, 'paidOn', v_existing.paid_on
      );
    end if;
    raise exception 'Este periodo del pago fijo ya está vinculado a otro movimiento.';
  end if;

  if v_payment.next_due_on is null or v_payment.next_due_on <> p_period_key then
    raise exception 'El periodo seleccionado ya no es el siguiente vencimiento. Actualiza la pantalla.';
  end if;

  select * into v_transaction
  from public.transactions
  where id = p_transaction_id
    and user_id = v_user_id
    and kind = 'expense'
    and status = 'posted'
  for update;
  if not found then
    raise exception 'El movimiento seleccionado no es un gasto registrado de tu cuenta.';
  end if;

  if abs(v_transaction.occurred_on - p_period_key) > 7 then
    raise exception 'La fecha del gasto está fuera de la ventana de conciliación de este pago fijo.';
  end if;

  v_amount_tolerance := greatest(0.50, round(v_payment.amount * 0.02, 2));
  if abs(v_transaction.amount - v_payment.amount) > v_amount_tolerance then
    raise exception 'El importe del gasto no coincide con el pago fijo.';
  end if;

  select * into v_account
  from public.accounts
  where id = v_transaction.account_id
    and user_id = v_user_id;
  if not found then
    raise exception 'No se encontró la cuenta del gasto.';
  end if;
  if upper(trim(v_account.currency_code::text)) <> upper(trim(v_payment.currency_code::text)) then
    raise exception 'La moneda de la cuenta no coincide con la del pago fijo.';
  end if;

  if exists (
    select 1
    from public.fixed_payment_records
    where user_id = v_user_id
      and transaction_id = p_transaction_id
  ) then
    raise exception 'Este gasto ya está vinculado a otro pago fijo.';
  end if;

  insert into public.fixed_payment_records(
    user_id, fixed_payment_id, period_key, due_on, paid_on,
    amount, account_id, transaction_id
  ) values (
    v_user_id, p_fixed_payment_id, p_period_key, p_period_key,
    v_transaction.occurred_on, v_transaction.amount,
    v_transaction.account_id, v_transaction.id
  );

  v_next_due := case v_payment.frequency
    when 'weekly' then (p_period_key + interval '7 days')::date
    when 'biweekly' then (p_period_key + interval '14 days')::date
    when 'monthly' then (p_period_key + interval '1 month')::date
    when 'quarterly' then (p_period_key + interval '3 months')::date
    when 'yearly' then (p_period_key + interval '1 year')::date
    else p_period_key
  end;

  update public.fixed_payments
  set next_due_on = v_next_due, updated_at = now()
  where id = p_fixed_payment_id and user_id = v_user_id;

  return jsonb_build_object(
    'success', true, 'alreadyRecorded', false,
    'transactionId', v_transaction.id,
    'periodKey', p_period_key, 'paidOn', v_transaction.occurred_on,
    'nextDueOn', v_next_due
  );
exception
  when unique_violation then
    select * into v_existing
    from public.fixed_payment_records
    where fixed_payment_id = p_fixed_payment_id
      and user_id = v_user_id
      and period_key = p_period_key;
    if found and v_existing.transaction_id = p_transaction_id then
      return jsonb_build_object(
        'success', true, 'alreadyRecorded', true,
        'transactionId', v_existing.transaction_id,
        'periodKey', v_existing.period_key, 'paidOn', v_existing.paid_on
      );
    end if;
    raise;
end;
$$;

revoke all on function public.link_existing_fixed_payment(uuid, uuid, date) from public, anon;
grant execute on function public.link_existing_fixed_payment(uuid, uuid, date) to authenticated;
