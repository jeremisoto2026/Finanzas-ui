-- Pagos fijos con importe real, importe variable y comercios recordados.
--
-- 1. Al marcar un pago fijo como pagado se puede indicar el importe real
--    (por ejemplo 298,31 € en lugar de los 300 € previstos).
-- 2. Cada periodo guarda también el importe previsto, para comparar previsto y real.
-- 3. Un pago fijo puede ser de importe variable: su importe previsto pasa a ser
--    la media de los tres últimos pagos reales.
-- 4. Al vincular un gasto detectado con un pago fijo se recuerda el comercio,
--    para reconocerlo solo la próxima vez.

alter table public.fixed_payments
  add column if not exists amount_mode text not null default 'fixed',
  add column if not exists merchant_patterns text[] not null default '{}';

alter table public.fixed_payments
  drop constraint if exists fixed_payments_amount_mode_check,
  add constraint fixed_payments_amount_mode_check
    check (amount_mode in ('fixed', 'variable')),
  drop constraint if exists fixed_payments_merchant_patterns_size,
  add constraint fixed_payments_merchant_patterns_size
    check (cardinality(merchant_patterns) <= 10);

alter table public.fixed_payment_records
  add column if not exists planned_amount numeric(14,2);

alter table public.fixed_payment_records
  drop constraint if exists fixed_payment_records_planned_amount_check,
  add constraint fixed_payment_records_planned_amount_check
    check (planned_amount is null or planned_amount > 0);

-- Forma normalizada del nombre de un comercio: minúsculas, espacios simples y
-- como mucho 80 caracteres. La aplicación usa la misma regla al comparar.
create or replace function public.normalize_fixed_payment_merchant(p_text text)
returns text
language sql
immutable
set search_path = public, pg_temp
as $$
  select nullif(left(lower(regexp_replace(btrim(coalesce(p_text, '')), '\s+', ' ', 'g')), 80), '')
$$;

revoke all on function public.normalize_fixed_payment_merchant(text) from public, anon;
grant execute on function public.normalize_fixed_payment_merchant(text) to authenticated;

-- Tras registrar un periodo: recalcula el importe previsto de los pagos variables
-- y recuerda el comercio. Solo actúa sobre pagos fijos del propio usuario.
create or replace function public.apply_fixed_payment_learning(
  p_fixed_payment_id uuid,
  p_merchant text default null
)
returns void
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_mode text;
  v_patterns text[];
  v_average numeric(14,2);
  v_merchant text := public.normalize_fixed_payment_merchant(p_merchant);
begin
  if v_user_id is null then
    return;
  end if;

  select amount_mode, merchant_patterns into v_mode, v_patterns
  from public.fixed_payments
  where id = p_fixed_payment_id and user_id = v_user_id;
  if not found then
    return;
  end if;

  if v_mode = 'variable' then
    select round(avg(recent.amount), 2) into v_average
    from (
      select amount
      from public.fixed_payment_records
      where fixed_payment_id = p_fixed_payment_id and user_id = v_user_id
      order by period_key desc
      limit 3
    ) recent;
    if v_average is not null and v_average > 0 then
      update public.fixed_payments
      set amount = v_average, updated_at = now()
      where id = p_fixed_payment_id and user_id = v_user_id;
    end if;
  end if;

  if v_merchant is not null then
    v_patterns := array_append(array_remove(coalesce(v_patterns, '{}'), v_merchant), v_merchant);
    if cardinality(v_patterns) > 10 then
      v_patterns := v_patterns[cardinality(v_patterns) - 9:cardinality(v_patterns)];
    end if;
    update public.fixed_payments
    set merchant_patterns = v_patterns, updated_at = now()
    where id = p_fixed_payment_id and user_id = v_user_id;
  end if;
end;
$$;

revoke all on function public.apply_fixed_payment_learning(uuid, text) from public, anon;
grant execute on function public.apply_fixed_payment_learning(uuid, text) to authenticated;

-- Registrar un pago fijo con su importe real. Sin p_amount se usa el importe
-- previsto, igual que antes, así que las llamadas antiguas siguen funcionando.
drop function if exists public.register_fixed_payment(uuid, uuid, date, date);

create or replace function public.register_fixed_payment(
  p_fixed_payment_id uuid,
  p_account_id uuid,
  p_paid_on date,
  p_period_key date,
  p_amount numeric default null
) returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_payment public.fixed_payments%rowtype;
  v_existing public.fixed_payment_records%rowtype;
  v_transaction_id uuid;
  v_next_due date;
  v_amount numeric(14,2);
begin
  if v_user_id is null then raise exception 'Sesión no válida.' using errcode = '28000'; end if;
  if p_paid_on is null or p_period_key is null or p_account_id is null then
    raise exception 'Selecciona la cuenta y la fecha real del pago.';
  end if;
  select * into v_payment from public.fixed_payments
    where id = p_fixed_payment_id and user_id = v_user_id and status = 'active'
    for update;
  if not found then raise exception 'No se encontró el pago fijo activo.' using errcode = 'P0002'; end if;

  v_amount := round(coalesce(p_amount, v_payment.amount), 2);
  if v_amount is null or v_amount <= 0 or v_amount > 999999999 then
    raise exception 'Indica un importe pagado mayor que cero.';
  end if;

  select * into v_existing from public.fixed_payment_records
    where fixed_payment_id = p_fixed_payment_id and period_key = p_period_key;
  if found then
    return jsonb_build_object('alreadyRecorded', true, 'transactionId', v_existing.transaction_id,
      'periodKey', v_existing.period_key, 'paidOn', v_existing.paid_on);
  end if;

  if v_payment.next_due_on is null or v_payment.next_due_on <> p_period_key then
    raise exception 'El periodo seleccionado ya no es el siguiente vencimiento. Actualiza la pantalla.';
  end if;

  -- Una vez registrado un pago, el periodo siguiente no se puede pagar antes de su vencimiento.
  if p_period_key > current_date and exists (
    select 1 from public.fixed_payment_records
    where fixed_payment_id = p_fixed_payment_id and user_id = v_user_id
  ) then
    raise exception 'Este periodo todavía no está disponible. Ya registraste el pago anterior; podrás marcar el siguiente cuando llegue su fecha de vencimiento.';
  end if;

  if not exists (select 1 from public.accounts where id = p_account_id and user_id = v_user_id and is_active) then
    raise exception 'La cuenta seleccionada no existe o está inactiva.';
  end if;

  insert into public.transactions(user_id, account_id, category_id, kind, status, amount,
    occurred_on, description, counterparty, notes, payment_method, idempotency_key)
  values (v_user_id, p_account_id, v_payment.category_id, 'expense', 'posted', v_amount,
    p_paid_on, v_payment.name, v_payment.name, 'Pago fijo · periodo ' || p_period_key::text,
    v_payment.payment_method, 'fixed-payment:' || p_fixed_payment_id::text || ':' || p_period_key::text)
  returning id into v_transaction_id;

  insert into public.fixed_payment_records(user_id, fixed_payment_id, period_key, due_on,
    paid_on, amount, planned_amount, account_id, transaction_id)
  values (v_user_id, p_fixed_payment_id, p_period_key, p_period_key, p_paid_on,
    v_amount, v_payment.amount, p_account_id, v_transaction_id);

  v_next_due := case v_payment.frequency
    when 'weekly' then (p_period_key + interval '7 days')::date
    when 'biweekly' then (p_period_key + interval '14 days')::date
    when 'monthly' then (p_period_key + interval '1 month')::date
    when 'quarterly' then (p_period_key + interval '3 months')::date
    when 'yearly' then (p_period_key + interval '1 year')::date
    else p_period_key
  end;
  update public.fixed_payments set next_due_on = v_next_due, updated_at = now()
    where id = p_fixed_payment_id and user_id = v_user_id;

  perform public.apply_fixed_payment_learning(p_fixed_payment_id, null);

  return jsonb_build_object('alreadyRecorded', false, 'transactionId', v_transaction_id,
    'periodKey', p_period_key, 'paidOn', p_paid_on, 'nextDueOn', v_next_due,
    'amount', v_amount, 'plannedAmount', v_payment.amount);
exception
  when unique_violation then
    select * into v_existing from public.fixed_payment_records
      where fixed_payment_id = p_fixed_payment_id and period_key = p_period_key;
    if found then return jsonb_build_object('alreadyRecorded', true,
      'transactionId', v_existing.transaction_id, 'periodKey', v_existing.period_key,
      'paidOn', v_existing.paid_on); end if;
    raise;
end;
$$;

revoke all on function public.register_fixed_payment(uuid, uuid, date, date, numeric) from public, anon;
grant execute on function public.register_fixed_payment(uuid, uuid, date, date, numeric) to authenticated;

-- Vincular un gasto ya registrado con un periodo de un pago fijo.
-- p_match_mode decide cuánta diferencia de importe se acepta:
--   strict  → 2 % (mínimo 0,50 €); 25 % si el pago fijo es de importe variable
--   learned → 25 % (mínimo 5 €): el comercio ya se vinculó antes con este pago fijo
--   manual  → 50 % (mínimo 10 €): lo eligió la persona usuaria
-- p_merchant es el comercio del gasto detectado; se recuerda para la próxima vez.
-- Sigue sin crear otro gasto: solo registra la conciliación.
drop function if exists public.link_existing_fixed_payment(uuid, uuid, date);

create or replace function public.link_existing_fixed_payment(
  p_fixed_payment_id uuid,
  p_transaction_id uuid,
  p_period_key date,
  p_match_mode text default 'strict',
  p_merchant text default null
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
  v_mode text := coalesce(p_match_mode, 'strict');
begin
  if v_user_id is null then
    raise exception 'Debes iniciar sesión para vincular el pago fijo.';
  end if;
  if p_fixed_payment_id is null or p_transaction_id is null or p_period_key is null then
    raise exception 'Falta el pago fijo, el gasto o el periodo que se quiere vincular.';
  end if;
  if v_mode not in ('strict', 'learned', 'manual') then
    raise exception 'El modo de vinculación no es válido.';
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

  v_amount_tolerance := case
    when v_mode = 'manual' then greatest(10, round(v_payment.amount * 0.50, 2))
    when v_mode = 'learned' or v_payment.amount_mode = 'variable'
      then greatest(5, round(v_payment.amount * 0.25, 2))
    else greatest(0.50, round(v_payment.amount * 0.02, 2))
  end;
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
    amount, planned_amount, account_id, transaction_id
  ) values (
    v_user_id, p_fixed_payment_id, p_period_key, p_period_key,
    v_transaction.occurred_on, v_transaction.amount, v_payment.amount,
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

  perform public.apply_fixed_payment_learning(p_fixed_payment_id, p_merchant);

  return jsonb_build_object(
    'success', true, 'alreadyRecorded', false,
    'transactionId', v_transaction.id,
    'periodKey', p_period_key, 'paidOn', v_transaction.occurred_on,
    'nextDueOn', v_next_due,
    'amount', v_transaction.amount, 'plannedAmount', v_payment.amount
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

revoke all on function public.link_existing_fixed_payment(uuid, uuid, date, text, text) from public, anon;
grant execute on function public.link_existing_fixed_payment(uuid, uuid, date, text, text) to authenticated;
