begin;

select plan(8);

insert into auth.users (id, email)
values
  ('17000000-0000-4000-8000-00000000000a', 'inv-a@example.test'),
  ('17000000-0000-4000-8000-00000000000b', 'inv-b@example.test');

insert into public.accounts (id, user_id, name, opening_balance, opening_balance_date)
values
  ('17000000-0000-4000-8000-0000000000a1', '17000000-0000-4000-8000-00000000000a', 'Cuenta inversión A', 1000, '2026-01-01'),
  ('17000000-0000-4000-8000-0000000000b1', '17000000-0000-4000-8000-00000000000b', 'Cuenta inversión B', 1000, '2026-01-01');

set local role authenticated;
set local request.jwt.claims = '{"sub":"17000000-0000-4000-8000-00000000000a","role":"authenticated"}';

insert into public.investments (id, user_id, name, kind)
values ('17000000-0000-4000-8000-0000000000f1', '17000000-0000-4000-8000-00000000000a', 'Fondo indexado', 'fund');

select public.register_investment_movement(
  '17000000-0000-4000-8000-0000000000f1', 'contribution', 200, '2026-12-01',
  '17000000-0000-4000-8000-0000000000a1', 'inv-test-0001');
-- Same key again: a retry must not post a second movement.
select public.register_investment_movement(
  '17000000-0000-4000-8000-0000000000f1', 'contribution', 200, '2026-12-01',
  '17000000-0000-4000-8000-0000000000a1', 'inv-test-0001');

select is(
  (select current_value from public.investments where id = '17000000-0000-4000-8000-0000000000f1'),
  200.00::numeric,
  'Una aportación sube el valor de la inversión una sola vez'
);

select is(
  (select count(*)::int from public.transactions
    where external_source = 'investment_movement' and status = 'posted' and kind = 'expense'),
  1,
  'La aportación desde una cuenta crea un único gasto en esa cuenta'
);

select throws_ok(
  $$ select public.register_investment_movement(
       '17000000-0000-4000-8000-0000000000f1', 'contribution', 50, '2026-12-01',
       '17000000-0000-4000-8000-0000000000b1', 'inv-test-0002') $$,
  'La cuenta seleccionada no está disponible.',
  'No se puede aportar desde la cuenta de otro usuario'
);

select public.create_resale_item('Consola', 180, '2026-12-02',
  '17000000-0000-4000-8000-0000000000a1', 250, null, 'resale-test-01');
select public.sell_resale_item((select id from public.resale_items where name = 'Consola'),
  260, '2026-12-05', '17000000-0000-4000-8000-0000000000a1');

select is(
  (select string_agg(kind::text || ':' || amount::text, ',' order by kind::text)
    from public.transactions where external_source in ('resale_purchase', 'resale_sale') and status = 'posted'),
  'expense:180.00,income:260.00',
  'Comprar y vender un artículo registra el gasto y el ingreso'
);

select public.undo_resale_sale((select id from public.resale_items where name = 'Consola'));

select is(
  (select count(*)::int from public.transactions where external_source = 'resale_sale' and status = 'posted'),
  0,
  'Deshacer la venta anula el ingreso'
);

delete from public.investments where id = '17000000-0000-4000-8000-0000000000f1';
delete from public.resale_items where name = 'Consola';

select is(
  (select count(*)::int from public.transactions
    where external_source in ('investment_movement', 'resale_purchase', 'resale_sale') and status = 'posted'),
  0,
  'Borrar la inversión o el artículo anula sus movimientos'
);

set local request.jwt.claims = '{"sub":"17000000-0000-4000-8000-00000000000b","role":"authenticated"}';

select is(
  (select count(*)::int from public.investment_movements),
  0,
  'Otro usuario no ve los movimientos de inversión ajenos'
);

select throws_ok(
  $$ insert into public.investments (user_id, name)
     values ('17000000-0000-4000-8000-00000000000a', 'Ajena') $$,
  '42501',
  null,
  'Nadie puede crear inversiones a nombre de otro usuario'
);

select * from finish();
rollback;
