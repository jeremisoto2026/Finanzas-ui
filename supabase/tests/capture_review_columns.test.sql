begin;

select plan(6);

select has_column('public', 'notification_capture_events', 'ai_analyzed_at', 'gastos: columna ai_analyzed_at');
select has_column('public', 'notification_income_candidates', 'ai_analyzed_at', 'ingresos: columna ai_analyzed_at');
select col_not_null('public', 'notification_capture_events', 'own_transfer_hint', 'gastos: own_transfer_hint no admite null');
select col_default_is('public', 'notification_capture_events', 'own_transfer_hint', 'false', 'gastos: own_transfer_hint es false por defecto');
select col_not_null('public', 'notification_income_candidates', 'own_transfer_hint', 'ingresos: own_transfer_hint no admite null');
select col_default_is('public', 'notification_income_candidates', 'own_transfer_hint', 'false', 'ingresos: own_transfer_hint es false por defecto');

select * from finish();
rollback;
