
begin;

select plan(1);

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

select * from finish();
rollback;
