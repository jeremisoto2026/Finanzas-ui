
begin;

select plan(5);

select is(
  (
    select count(*)::integer
    from pg_class as relation
    join pg_namespace as namespace on namespace.oid = relation.relnamespace
    where namespace.nspname = 'public'
      and relation.relkind in ('r', 'p')
      and not relation.relrowsecurity
  ),
  0,
  'Todas las tablas y tablas particionadas de public deben tener RLS activado'
);


select ok(
  (
    select relrowsecurity
    from pg_class
    where oid = 'public.ai_merchant_suggestion_cache'::regclass
  ),
  'La caché de sugerencias IA debe tener RLS activado'
);

select is(
  (
    select count(*)::integer
    from pg_policies
    where schemaname = 'public'
      and tablename = 'ai_merchant_suggestion_cache'
  ),
  4,
  'La caché IA debe tener políticas SELECT, INSERT, UPDATE y DELETE por usuario'
);


select is(
  (
    select count(*)::integer
    from information_schema.columns
    where table_schema = 'public'
      and table_name in ('notification_capture_events', 'notification_income_candidates')
      and column_name in ('suggested_amount', 'amount_source', 'amount_mismatch')
  ),
  6,
  'Ambas bandejas deben conservar sugerencia, origen y discrepancia de importe'
);

select is(
  (
    select count(*)::integer
    from pg_constraint
    where conrelid in (
      'public.notification_capture_events'::regclass,
      'public.notification_income_candidates'::regclass
    )
      and pg_get_constraintdef(oid) like '%amount_source%'
  ),
  2,
  'El origen del importe solo puede ser parser, ai o none en ambas bandejas'
);

select * from finish();
rollback;
