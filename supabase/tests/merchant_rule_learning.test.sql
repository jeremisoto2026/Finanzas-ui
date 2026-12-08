begin;

select plan(11);

insert into auth.users (id, email)
values
  ('7c000000-0000-4000-8000-00000000000a', 'fase7c-a@example.test'),
  ('7c000000-0000-4000-8000-00000000000b', 'fase7c-b@example.test');

insert into public.categories (id, user_id, name, direction)
values
  ('7c000000-0000-4000-8000-0000000000c1', '7c000000-0000-4000-8000-00000000000a', 'Prueba 7C Super', 'expense'),
  ('7c000000-0000-4000-8000-0000000000c2', '7c000000-0000-4000-8000-00000000000a', 'Prueba 7C Ocio', 'expense'),
  ('7c000000-0000-4000-8000-0000000000c3', '7c000000-0000-4000-8000-00000000000b', 'Prueba 7C B', 'expense');

set local role authenticated;
set local request.jwt.claims = '{"sub":"7c000000-0000-4000-8000-00000000000a","role":"authenticated"}';

select is(
  (select confidence from public.reinforce_merchant_category_rule('MERCADONA', 'Mercadona', '7c000000-0000-4000-8000-0000000000c1')),
  0.750::numeric(4,3),
  'La primera confirmación crea una regla sugerida con confianza 0,75'
);

select is(
  (select confidence from public.reinforce_merchant_category_rule('MERCADONA', 'Mercadona', '7c000000-0000-4000-8000-0000000000c1')),
  0.900::numeric(4,3),
  'La segunda confirmación igual sube a 0,90 y la regla ya se aplica en la siguiente captura'
);

select is(
  (select confidence from public.reinforce_merchant_category_rule('MERCADONA', 'Mercadona', '7c000000-0000-4000-8000-0000000000c1')),
  0.950::numeric(4,3),
  'La tercera confirmación igual sube a 0,95'
);

select is(
  (select confirmation_count from public.merchant_category_rules where merchant_key = 'MERCADONA'),
  3,
  'Se guardan tres confirmaciones'
);

select is(
  (select row(category_id, confidence, confirmation_count)::text
   from public.reinforce_merchant_category_rule('MERCADONA', 'Mercadona', '7c000000-0000-4000-8000-0000000000c2')),
  row('7c000000-0000-4000-8000-0000000000c2'::uuid, 0.750::numeric(4,3), 1)::text,
  'Si el usuario elige otra categoría, la regla se reemplaza y vuelve a 0,75'
);

insert into public.merchant_category_rules (user_id, merchant_key, merchant_name, category_id, source, confidence)
values ('7c000000-0000-4000-8000-00000000000a', 'CINE-CENTRO', 'Cine Centro', '7c000000-0000-4000-8000-0000000000c2', 'user', 1.000);

select is(
  (select confidence from public.reinforce_merchant_category_rule('CINE-CENTRO', 'Cine Centro', '7c000000-0000-4000-8000-0000000000c2')),
  1.000::numeric(4,3),
  'Una regla creada a mano conserva su confianza al confirmarla con la misma categoría'
);

select throws_ok(
  $$ select public.reinforce_merchant_category_rule('X', 'X', '7c000000-0000-4000-8000-0000000000c1') $$,
  '22023',
  'El comercio no es válido.',
  'Rechaza claves de comercio demasiado cortas'
);

select throws_ok(
  $$ select public.reinforce_merchant_category_rule('OTRO', 'Otro', '7c000000-0000-4000-8000-0000000000c3') $$,
  '23503',
  null,
  'No se puede usar una categoría de otro usuario'
);

set local request.jwt.claims = '{"sub":"7c000000-0000-4000-8000-00000000000b","role":"authenticated"}';

select is(
  (select count(*)::integer from public.merchant_category_rules where merchant_key = 'MERCADONA'),
  0,
  'Otro usuario no ve las reglas aprendidas'
);

select is(
  (select confidence from public.reinforce_merchant_category_rule('MERCADONA', 'Mercadona', '7c000000-0000-4000-8000-0000000000c3')),
  0.750::numeric(4,3),
  'Cada usuario aprende sus propias reglas desde cero'
);

reset role;

select ok(
  not has_function_privilege('anon', 'public.reinforce_merchant_category_rule(text, text, uuid)', 'execute'),
  'Los usuarios anónimos no pueden ejecutar la función'
);

select * from finish();
rollback;
