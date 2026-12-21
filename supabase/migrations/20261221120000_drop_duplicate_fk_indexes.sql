-- Producción tiene siete índices duplicados: los *_fk_idx de una migración
-- antigua aplicada solo allí repiten las mismas columnas que los *_idx de
-- 20261206150000_foreign_key_indexes.sql. Se conservan los del repositorio.
-- En una base creada desde cero estos índices no existen y no pasa nada.

drop index if exists public.account_notification_sources_account_user_fk_idx;
drop index if exists public.merchant_category_rules_category_user_fk_idx;
drop index if exists public.notification_capture_events_account_user_fk_idx;
drop index if exists public.notification_capture_events_category_user_fk_idx;
drop index if exists public.notification_capture_events_matched_transaction_user_fk_idx;
drop index if exists public.notification_income_candidates_account_user_fk_idx;
drop index if exists public.notification_income_candidates_matched_transaction_user_fk_idx;
