
begin;

select plan(12);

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


select ok(
  (
    select count(*) = 1
    from pg_constraint
    where conrelid = 'public.ai_merchant_suggestion_cache'::regclass
      and pg_get_constraintdef(oid) like '%confidence < 0.900%'
  ),
  'La caché nunca debe almacenar sugerencias con confianza suficiente para convertirse en regla confirmada'
);


select ok(
  (
    select relrowsecurity and relforcerowsecurity
    from pg_class
    where oid = 'public.notification_capture_decisions'::regclass
  ),
  'Las decisiones de captura fuerzan RLS'
);

select is(
  (
    select count(*)::integer
    from pg_policies
    where schemaname = 'public'
      and tablename = 'notification_capture_decisions'
  ),
  3,
  'Las decisiones solo exponen SELECT, INSERT y UPDATE por propietario; no hay DELETE del cliente'
);

select ok(
  not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'notification_capture_decisions'
      and column_name in ('notification_text', 'raw_text', 'amount', 'parsed_amount', 'merchant_text', 'evidence')
  ),
  'La telemetría no conserva texto de notificación, evidencia ni importes'
);

select is(
  (
    select count(*)::integer
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'notification_capture_decisions'
      and column_name in ('final_direction', 'final_category', 'resolved_at')
  ),
  3,
  'La auditoría permite registrar dirección final, categoría y fecha de revisión'
);

select ok(
  has_column_privilege('authenticated', 'public.notification_capture_decisions', 'id', 'SELECT')
  and has_column_privilege('authenticated', 'public.notification_capture_decisions', 'user_id', 'SELECT')
  and has_column_privilege('authenticated', 'public.notification_capture_decisions', 'capture_fingerprint', 'SELECT')
  and has_column_privilege('authenticated', 'public.notification_capture_decisions', 'final_direction', 'UPDATE')
  and has_column_privilege('authenticated', 'public.notification_capture_decisions', 'final_category', 'UPDATE')
  and has_column_privilege('authenticated', 'public.notification_capture_decisions', 'discarded', 'UPDATE')
  and not has_column_privilege('authenticated', 'public.notification_capture_decisions', 'ai_model', 'UPDATE')
  and has_column_privilege('authenticated', 'public.notification_capture_decisions', 'ai_direction', 'INSERT')
  and not has_column_privilege('authenticated', 'public.notification_capture_decisions', 'final_direction', 'INSERT')
  and not has_column_privilege('authenticated', 'public.notification_capture_decisions', 'ai_model', 'SELECT')
  and not has_table_privilege('authenticated', 'public.notification_capture_decisions', 'DELETE'),
  'El cliente solo inserta su telemetría, consulta su clave opaca y actualiza el resultado de revisión'
);

select ok(
  has_function_privilege(
    'service_role',
    'public.purge_expired_notification_capture_decisions()',
    'EXECUTE'
  )
  and not has_function_privilege(
    'authenticated',
    'public.purge_expired_notification_capture_decisions()',
    'EXECUTE'
  ),
  'Solo service_role puede ejecutar la purga de retención'
);

select * from finish();
rollback;
