-- Investments and buy-to-resell items ("Mi patrimonio").
--
-- investments: money the user has in funds, stocks, crypto, deposits...
--   current_value is set by the user (no live prices yet).
-- investment_movements: each contribution or withdrawal. When it names an
--   account it also posts one expense (contribution) or income (withdrawal) on
--   that account, so account balances and net worth never count money twice.
-- resale_items: things bought to resell. The purchase and the sale can each
--   post one movement on an account.
--
-- Every write that touches money goes through a security-invoker function, so
-- RLS still applies and the ledger row and the investment row change together.

create table public.investments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  kind text not null default 'fund'
    check (kind in ('fund', 'stock', 'etf', 'crypto', 'deposit', 'pension', 'other')),
  current_value numeric(14,2) not null default 0 check (current_value >= 0),
  value_updated_on date,
  notes text check (notes is null or char_length(notes) <= 1000),
  status text not null default 'active' check (status in ('active', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create table public.investment_movements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  investment_id uuid not null,
  kind text not null check (kind in ('contribution', 'withdrawal')),
  amount numeric(14,2) not null check (amount > 0),
  occurred_on date not null,
  account_id uuid,
  transaction_id uuid,
  idempotency_key text not null check (char_length(idempotency_key) between 8 and 128),
  created_at timestamptz not null default now(),
  foreign key (investment_id, user_id) references public.investments(id, user_id) on delete cascade,
  foreign key (account_id, user_id) references public.accounts(id, user_id) on delete restrict,
  unique (user_id, idempotency_key)
);

create table public.resale_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  purchase_price numeric(14,2) not null check (purchase_price > 0),
  purchased_on date not null,
  purchase_account_id uuid,
  purchase_transaction_id uuid,
  expected_price numeric(14,2) check (expected_price is null or expected_price > 0),
  sale_price numeric(14,2) check (sale_price is null or sale_price > 0),
  sold_on date,
  sale_account_id uuid,
  sale_transaction_id uuid,
  status text not null default 'in_stock' check (status in ('in_stock', 'sold')),
  notes text check (notes is null or char_length(notes) <= 1000),
  idempotency_key text not null check (char_length(idempotency_key) between 8 and 128),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (purchase_account_id, user_id) references public.accounts(id, user_id) on delete restrict,
  foreign key (sale_account_id, user_id) references public.accounts(id, user_id) on delete restrict,
  unique (user_id, idempotency_key),
  check (
    (status = 'sold' and sale_price is not null and sold_on is not null)
    or (status = 'in_stock' and sale_price is null and sold_on is null
        and sale_account_id is null and sale_transaction_id is null)
  )
);

alter table public.investments enable row level security;
alter table public.investment_movements enable row level security;
alter table public.resale_items enable row level security;

do $$
declare
  table_name text;
begin
  foreach table_name in array array['investments', 'investment_movements', 'resale_items']
  loop
    execute format(
      'create policy %I on public.%I for select to authenticated using ((select auth.uid()) = user_id)',
      table_name || '_select_own', table_name
    );
    execute format(
      'create policy %I on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)',
      table_name || '_insert_own', table_name
    );
    execute format(
      'create policy %I on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)',
      table_name || '_update_own', table_name
    );
    execute format(
      'create policy %I on public.%I for delete to authenticated using ((select auth.uid()) = user_id)',
      table_name || '_delete_own', table_name
    );
  end loop;
end $$;

create index investments_user_status_idx on public.investments(user_id, status);
create index investment_movements_investment_idx on public.investment_movements(investment_id, user_id);
create index investment_movements_account_idx on public.investment_movements(account_id, user_id);
create index resale_items_user_status_idx on public.resale_items(user_id, status);
create index resale_items_purchase_account_idx on public.resale_items(purchase_account_id, user_id);
create index resale_items_sale_account_idx on public.resale_items(sale_account_id, user_id);

revoke all on table public.investments, public.investment_movements, public.resale_items from anon, public;
grant select, insert, update, delete on public.investments, public.investment_movements, public.resale_items to authenticated;

-- Reads one active euro account of the current user, locked for the write.
create or replace function public.investment_ledger_account(p_account_id uuid)
returns public.accounts
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_account public.accounts%rowtype;
begin
  select * into v_account from public.accounts
    where id = p_account_id and user_id = auth.uid() and is_active = true
    for update;
  if not found then raise exception 'La cuenta seleccionada no está disponible.'; end if;
  if btrim(v_account.currency_code) <> 'EUR' then
    raise exception 'Por ahora solo se pueden usar cuentas en euros.';
  end if;
  return v_account;
end;
$$;

revoke all on function public.investment_ledger_account(uuid) from public, anon;
grant execute on function public.investment_ledger_account(uuid) to authenticated;

create or replace function public.register_investment_movement(
  p_investment_id uuid,
  p_kind text,
  p_amount numeric,
  p_occurred_on date,
  p_account_id uuid,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_investment public.investments%rowtype;
  v_account public.accounts%rowtype;
  v_movement public.investment_movements%rowtype;
  v_transaction_id uuid;
  v_category_id uuid;
begin
  if v_user_id is null then raise exception 'Debes iniciar sesión.'; end if;
  if p_kind is null or p_kind not in ('contribution', 'withdrawal') then
    raise exception 'Indica si metes o sacas dinero.';
  end if;
  if p_amount is null or p_amount <= 0 or p_amount > 999999999999.99 or p_amount <> round(p_amount, 2) then
    raise exception 'El importe debe ser mayor que cero y válido.';
  end if;
  if p_occurred_on is null then raise exception 'Indica la fecha del movimiento.'; end if;
  if p_idempotency_key is null or char_length(btrim(p_idempotency_key)) < 8 then
    raise exception 'No se pudo validar la operación. Vuelve a intentarlo.';
  end if;

  select * into v_movement from public.investment_movements
    where user_id = v_user_id and idempotency_key = p_idempotency_key;
  if found then
    if v_movement.investment_id <> p_investment_id or v_movement.kind <> p_kind
       or v_movement.amount <> round(p_amount, 2) then
      raise exception 'La clave de esta operación ya se utilizó con otros datos.';
    end if;
    return jsonb_build_object('success', true, 'alreadyRecorded', true,
      'movementId', v_movement.id, 'transactionId', v_movement.transaction_id);
  end if;

  select * into v_investment from public.investments
    where id = p_investment_id and user_id = v_user_id
    for update;
  if not found then raise exception 'No se encontró la inversión.'; end if;

  if p_account_id is not null then
    v_account := public.investment_ledger_account(p_account_id);
    v_category_id := public.get_or_create_category(
      case when p_kind = 'contribution' then 'Inversiones' else 'Retiradas de inversiones' end,
      case when p_kind = 'contribution' then 'expense' else 'income' end
    );
  end if;

  insert into public.investment_movements (
    user_id, investment_id, kind, amount, occurred_on, account_id, idempotency_key
  ) values (
    v_user_id, v_investment.id, p_kind, round(p_amount, 2), p_occurred_on, p_account_id, p_idempotency_key
  ) returning * into v_movement;

  if p_account_id is not null then
    insert into public.transactions (
      user_id, account_id, category_id, kind, status, amount, occurred_on,
      description, external_source, external_reference
    ) values (
      v_user_id, v_account.id, v_category_id,
      case when p_kind = 'contribution' then 'expense'::public.transaction_kind
        else 'income'::public.transaction_kind end,
      'posted', round(p_amount, 2), p_occurred_on,
      case when p_kind = 'contribution' then 'Aportación a ' else 'Retirada de ' end || v_investment.name,
      'investment_movement', v_movement.id::text
    ) returning id into v_transaction_id;

    update public.investment_movements set transaction_id = v_transaction_id
      where id = v_movement.id;
  end if;

  -- Putting money in raises the value by that amount; taking it out lowers it.
  update public.investments
    set current_value = case when p_kind = 'contribution'
          then current_value + round(p_amount, 2)
          else greatest(current_value - round(p_amount, 2), 0) end,
        value_updated_on = greatest(coalesce(value_updated_on, p_occurred_on), p_occurred_on),
        updated_at = now()
    where id = v_investment.id;

  return jsonb_build_object('success', true, 'alreadyRecorded', false,
    'movementId', v_movement.id, 'transactionId', v_transaction_id);
end;
$$;

revoke all on function public.register_investment_movement(uuid, text, numeric, date, uuid, text) from public, anon;
grant execute on function public.register_investment_movement(uuid, text, numeric, date, uuid, text) to authenticated;

create or replace function public.delete_investment_movement(p_movement_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_movement public.investment_movements%rowtype;
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión.'; end if;
  select * into v_movement from public.investment_movements
    where id = p_movement_id and user_id = auth.uid()
    for update;
  if not found then raise exception 'No se encontró el movimiento.'; end if;

  update public.investments
    set current_value = case when v_movement.kind = 'contribution'
          then greatest(current_value - v_movement.amount, 0)
          else current_value + v_movement.amount end,
        updated_at = now()
    where id = v_movement.investment_id and user_id = auth.uid();

  -- The trigger below voids the account movement.
  delete from public.investment_movements where id = v_movement.id;
  return jsonb_build_object('success', true, 'id', v_movement.id);
end;
$$;

revoke all on function public.delete_investment_movement(uuid) from public, anon;
grant execute on function public.delete_investment_movement(uuid) to authenticated;

create or replace function public.create_resale_item(
  p_name text,
  p_purchase_price numeric,
  p_purchased_on date,
  p_account_id uuid,
  p_expected_price numeric,
  p_notes text,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_item public.resale_items%rowtype;
  v_account public.accounts%rowtype;
  v_transaction_id uuid;
  v_category_id uuid;
begin
  if v_user_id is null then raise exception 'Debes iniciar sesión.'; end if;
  if p_name is null or char_length(btrim(p_name)) = 0 or char_length(btrim(p_name)) > 120 then
    raise exception 'Escribe qué compraste.';
  end if;
  if p_purchase_price is null or p_purchase_price <= 0 or p_purchase_price > 999999999999.99
     or p_purchase_price <> round(p_purchase_price, 2) then
    raise exception 'El precio de compra debe ser mayor que cero y válido.';
  end if;
  if p_expected_price is not null and (p_expected_price <= 0 or p_expected_price > 999999999999.99
     or p_expected_price <> round(p_expected_price, 2)) then
    raise exception 'El precio al que quieres venderlo no es válido.';
  end if;
  if p_purchased_on is null then raise exception 'Indica la fecha de compra.'; end if;
  if p_idempotency_key is null or char_length(btrim(p_idempotency_key)) < 8 then
    raise exception 'No se pudo validar la operación. Vuelve a intentarlo.';
  end if;

  select * into v_item from public.resale_items
    where user_id = v_user_id and idempotency_key = p_idempotency_key;
  if found then
    return jsonb_build_object('success', true, 'alreadyRecorded', true, 'itemId', v_item.id);
  end if;

  if p_account_id is not null then
    v_account := public.investment_ledger_account(p_account_id);
    v_category_id := public.get_or_create_category('Compras para revender', 'expense');
  end if;

  insert into public.resale_items (
    user_id, name, purchase_price, purchased_on, purchase_account_id,
    expected_price, notes, idempotency_key
  ) values (
    v_user_id, btrim(p_name), round(p_purchase_price, 2), p_purchased_on, p_account_id,
    round(p_expected_price, 2), nullif(btrim(coalesce(p_notes, '')), ''), p_idempotency_key
  ) returning * into v_item;

  if p_account_id is not null then
    insert into public.transactions (
      user_id, account_id, category_id, kind, status, amount, occurred_on,
      description, external_source, external_reference
    ) values (
      v_user_id, v_account.id, v_category_id, 'expense', 'posted',
      v_item.purchase_price, p_purchased_on, 'Compra para revender: ' || v_item.name,
      'resale_purchase', v_item.id::text
    ) returning id into v_transaction_id;
    update public.resale_items set purchase_transaction_id = v_transaction_id where id = v_item.id;
  end if;

  return jsonb_build_object('success', true, 'alreadyRecorded', false,
    'itemId', v_item.id, 'transactionId', v_transaction_id);
end;
$$;

revoke all on function public.create_resale_item(text, numeric, date, uuid, numeric, text, text) from public, anon;
grant execute on function public.create_resale_item(text, numeric, date, uuid, numeric, text, text) to authenticated;

create or replace function public.sell_resale_item(
  p_item_id uuid,
  p_sale_price numeric,
  p_sold_on date,
  p_account_id uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_item public.resale_items%rowtype;
  v_account public.accounts%rowtype;
  v_transaction_id uuid;
  v_category_id uuid;
begin
  if v_user_id is null then raise exception 'Debes iniciar sesión.'; end if;
  if p_sale_price is null or p_sale_price <= 0 or p_sale_price > 999999999999.99
     or p_sale_price <> round(p_sale_price, 2) then
    raise exception 'El precio de venta debe ser mayor que cero y válido.';
  end if;
  if p_sold_on is null then raise exception 'Indica la fecha de venta.'; end if;

  select * into v_item from public.resale_items
    where id = p_item_id and user_id = v_user_id
    for update;
  if not found then raise exception 'No se encontró el artículo.'; end if;
  if v_item.status = 'sold' then
    if v_item.sale_price = round(p_sale_price, 2) and v_item.sold_on = p_sold_on then
      return jsonb_build_object('success', true, 'alreadyRecorded', true,
        'itemId', v_item.id, 'transactionId', v_item.sale_transaction_id);
    end if;
    raise exception 'Este artículo ya está vendido. Deshaz la venta si quieres cambiarla.';
  end if;
  if p_sold_on < v_item.purchased_on then
    raise exception 'La fecha de venta no puede ser anterior a la de compra.';
  end if;

  if p_account_id is not null then
    v_account := public.investment_ledger_account(p_account_id);
    v_category_id := public.get_or_create_category('Ventas de compraventa', 'income');
    insert into public.transactions (
      user_id, account_id, category_id, kind, status, amount, occurred_on,
      description, external_source, external_reference
    ) values (
      v_user_id, v_account.id, v_category_id, 'income', 'posted',
      round(p_sale_price, 2), p_sold_on, 'Venta: ' || v_item.name,
      'resale_sale', v_item.id::text
    ) returning id into v_transaction_id;
  end if;

  update public.resale_items
    set status = 'sold', sale_price = round(p_sale_price, 2), sold_on = p_sold_on,
        sale_account_id = p_account_id, sale_transaction_id = v_transaction_id,
        updated_at = now()
    where id = v_item.id;

  return jsonb_build_object('success', true, 'alreadyRecorded', false,
    'itemId', v_item.id, 'transactionId', v_transaction_id);
end;
$$;

revoke all on function public.sell_resale_item(uuid, numeric, date, uuid) from public, anon;
grant execute on function public.sell_resale_item(uuid, numeric, date, uuid) to authenticated;

create or replace function public.undo_resale_sale(p_item_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_item public.resale_items%rowtype;
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión.'; end if;
  select * into v_item from public.resale_items
    where id = p_item_id and user_id = auth.uid()
    for update;
  if not found then raise exception 'No se encontró el artículo.'; end if;
  if v_item.status <> 'sold' then raise exception 'Este artículo no está vendido.'; end if;

  if v_item.sale_transaction_id is not null then
    update public.transactions set status = 'void', updated_at = now()
      where id = v_item.sale_transaction_id and user_id = auth.uid() and status = 'posted';
  end if;

  update public.resale_items
    set status = 'in_stock', sale_price = null, sold_on = null,
        sale_account_id = null, sale_transaction_id = null, updated_at = now()
    where id = v_item.id;
  return jsonb_build_object('success', true, 'itemId', v_item.id);
end;
$$;

revoke all on function public.undo_resale_sale(uuid) from public, anon;
grant execute on function public.undo_resale_sale(uuid) to authenticated;

-- Deleting an investment movement or a resale item voids the account movements
-- it created, the same way a deleted expense is voided. AFTER DELETE triggers so
-- cascaded deletes (an investment with its movements) are covered too.
create or replace function public.void_deleted_investment_movement()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  if old.transaction_id is not null then
    update public.transactions set status = 'void', updated_at = now()
      where id = old.transaction_id and user_id = old.user_id and status = 'posted';
  end if;
  return old;
end;
$$;

revoke all on function public.void_deleted_investment_movement() from public, anon;

create trigger investment_movements_void_after_delete
  after delete on public.investment_movements
  for each row execute function public.void_deleted_investment_movement();

create or replace function public.void_deleted_resale_item()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  update public.transactions set status = 'void', updated_at = now()
    where user_id = old.user_id and status = 'posted'
      and id in (old.purchase_transaction_id, old.sale_transaction_id);
  return old;
end;
$$;

revoke all on function public.void_deleted_resale_item() from public, anon;

create trigger resale_items_void_after_delete
  after delete on public.resale_items
  for each row execute function public.void_deleted_resale_item();
