-- Fase 7, tarea 7.11: marca cuándo una captura recibió análisis de IA.
-- El servidor solo completa filas en needs_review sin análisis; nunca modifica filas revisadas.

alter table public.notification_capture_events
  add column if not exists ai_analyzed_at timestamptz;

alter table public.notification_income_candidates
  add column if not exists ai_analyzed_at timestamptz;

comment on column public.notification_capture_events.ai_analyzed_at is
  'Momento en que la captura recibió análisis de IA. Null = solo reglas deterministas; puede completarse mientras siga en needs_review.';
comment on column public.notification_income_candidates.ai_analyzed_at is
  'Momento en que el posible ingreso recibió análisis de IA. Null = solo reglas deterministas; puede completarse mientras siga en needs_review.';
