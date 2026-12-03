
begin;

select plan(3);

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

select * from finish();
rollback;
