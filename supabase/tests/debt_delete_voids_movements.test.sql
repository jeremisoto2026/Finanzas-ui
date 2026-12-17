begin;

select plan(4);

insert into auth.users (id, email)
values
  ('de000000-0000-4000-8000-00000000000a', 'deuda-a@example.test'),
  ('de000000-0000-4000-8000-00000000000b', 'deuda-b@example.test');

insert into public.accounts (id, user_id, name, opening_balance, opening_balance_date)
values
  ('de000000-0000-4000-8000-0000000000a1', 'de000000-0000-4000-8000-00000000000a', 'Cuenta deuda A', 100, '2026-01-01'),
  ('de000000-0000-4000-8000-0000000000b1', 'de000000-0000-4000-8000-00000000000b', 'Cuenta deuda B', 100, '2026-01-01');

set local role authenticated;
set local request.jwt.claims = '{"sub":"de000000-0000-4000-8000-00000000000a","role":"authenticated"}';

create temporary table debt_test_ids (debt_id uuid) on commit drop;
insert into debt_test_ids
  select (public.register_debt_creation(
    'receivable', 'Juan', 'Préstamo', 30, 30, null,
    'de000000-0000-4000-8000-0000000000a1', '2026-12-01', 'test-debt-create-1', null
  )->>'debtId')::uuid;

select lives_ok(
  $$ select public.register_debt_settlement(
       (select debt_id from debt_test_ids), 'de000000-0000-4000-8000-0000000000a1', 10,
       '2026-12-02', 'debt:' || (select debt_id from debt_test_ids) || ':cobro-1', null) $$,
  'Se registra un cobro parcial de la deuda'
);

-- An unrelated movement of the same user must not be touched.
insert into public.transactions (user_id, account_id, kind, amount, occurred_on, description)
values ('de000000-0000-4000-8000-00000000000a', 'de000000-0000-4000-8000-0000000000a1', 'expense', 5, '2026-12-03', 'Café');

delete from public.debts where id = (select debt_id from debt_test_ids);

select is(
  (select count(*)::int from public.transactions
    where external_source in ('debt_creation', 'debt_settlement') and status = 'posted'),
  0,
  'Al borrar la deuda se anulan el préstamo y sus cobros'
);

select is(
  (select count(*)::int from public.transactions
    where external_source in ('debt_creation', 'debt_settlement') and status = 'void'),
  2,
  'Los movimientos quedan anulados, no borrados'
);

select is(
  (select status::text from public.transactions where description = 'Café'),
  'posted',
  'Los demás movimientos no cambian'
);

select * from finish();
rollback;
