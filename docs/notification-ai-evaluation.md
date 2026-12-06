# Evaluación de IA para notificaciones bancarias

## Seguridad del corpus

El corpus que se ejecuta en CI debe ser sintético y no contener datos de cuentas reales. No pegues ni subas nunca el texto original de una notificación bancaria, aunque parezca inocuo.

Para convertir un caso real en un ejemplo de prueba, crea primero una versión sintética que conserve únicamente la estructura lingüística necesaria para probar el parser:

- Sustituye nombres y contrapartes por nombres ficticios genéricos.
- Elimina IBAN, números de cuenta, tarjetas, teléfonos, correos, referencias y saldos.
- Cambia importes, fechas y horas por valores ficticios.
- Sustituye identificadores de operación por valores inventados.
- Comprueba que el ejemplo no pueda vincularse con una persona, cuenta o compra real.
- Añade el resultado esperado y el motivo de la clasificación, sin adjuntar la notificación original.

No uses archivos exportados de BBVA, Revolut ni de otras entidades como corpus. No uses capturas de pantalla ni logs de producción.

## Ejecutar evaluación determinista

```sh
npm run eval:notifications
```

El runner usa el corpus compartido con las pruebas Android y ejecuta reglas deterministas del servidor. La suite Node y la prueba Kotlin se ejecutan también en CI.

## Evaluación externa de modelos

El modelo por defecto sigue siendo `@cf/meta/llama-3.1-8b-instruct-fast` (el de antes de la Fase 7). Se puede probar otro con los secretos `FINANCE_AI_MODEL` y `FINANCE_AI_MERCHANT_MODEL` de la Edge Function, pero el valor por defecto solo cambiará cuando el PR adjunte la comparación (acierto por campo, latencia y coste).

La evaluación real es manual y solo para Preview. El workflow no se ejecuta con cada push para evitar llamadas inesperadas al proveedor. La comparación preparada usa Llama 3.3 70B y Gemma 4 26B:

```sh
FINANCE_AI_EVAL_ENV=preview FINANCE_AI_ALLOW_EXTERNAL_EVAL=true npm run eval:ai
```

Requiere `CLOUDFLARE_ACCOUNT_ID` y `CLOUDFLARE_API_TOKEN` de Preview. No uses credenciales de Producción. El workflow manual de GitHub Actions debe ejecutarse solo después de confirmar que la cuota de Workers AI está disponible, configurar esos secretos de Preview y revisar el corpus. Si Cloudflare devuelve el código 4006, el runner detiene las llamadas y marca la evaluación como fallida; no se deben interpretar sus métricas como precisión del modelo.

Los resultados son orientativos: la latencia y el uso se registran por modelo; el coste es una estimación basada en uso devuelto por el proveedor o en tokens aproximados. No cambies el modelo activo basándote solo en un resultado aislado. Conserva el informe JSON/Markdown como artefacto del PR y revisa errores, categorías, importes y falsos ingresos/gastos.

Para lanzarla desde GitHub: Actions → "Preview notification AI evaluation" → Run workflow → elegir `preview`. El informe queda como artefacto del run.

## Registro de decisiones (`notification_capture_decisions`)

Cada captura deja una fila sin texto de la notificación, sin comercio y sin importes: quién decidió (`deterministic`, `ai` o `none`), la dirección según la regex y según la IA, la confianza, si discreparon, el modelo, la latencia, si la IA falló y, cuando confirmas o descartas, el resultado final. RLS por `user_id`.

Consultas de ejemplo (en el SQL Editor de Supabase Preview; como administrador ves todos los usuarios, añade `where user_id = '...'` para uno):

```sql
-- Acierto de la dirección propuesta por la IA frente a lo que confirmó el usuario
select ai_model,
       count(*) filter (where ai_direction = final_direction) as aciertos,
       count(*) filter (where final_direction in ('income', 'expense')) as revisadas,
       round(100.0 * count(*) filter (where ai_direction = final_direction)
         / nullif(count(*) filter (where final_direction in ('income', 'expense')), 0), 1) as acierto_pct
from public.notification_capture_decisions
where ai_direction in ('income', 'expense') and resolved_at is not null
group by ai_model;

-- Porcentaje de discrepancias entre regex e IA y fallos de la IA
select date_trunc('week', created_at) as semana,
       round(100.0 * avg(ai_disagreed::int), 1) as discrepancia_pct,
       round(100.0 * avg(ai_failed::int), 1) as fallo_ia_pct,
       round(avg(ai_latency_ms)) as latencia_media_ms
from public.notification_capture_decisions
group by 1 order by 1 desc;

-- Correcciones más frecuentes: la IA dijo una cosa y el usuario confirmó otra
select ai_direction, final_direction, count(*)
from public.notification_capture_decisions
where resolved_at is not null and ai_direction is distinct from final_direction
group by 1, 2 order by 3 desc;
```

**Retención:** cada fila caduca a los 90 días (`expires_at`). La función `public.purge_expired_notification_capture_decisions()` borra las caducadas y solo la puede ejecutar `service_role`. Para aplicarla, el propietario puede programarla con `pg_cron` en cada entorno (`select cron.schedule('purge-capture-decisions', '17 3 * * *', 'select public.purge_expired_notification_capture_decisions()');`) o ejecutarla a mano desde el SQL Editor.

## Limitaciones conocidas

La evaluación externa no se ejecuta en CI por defecto y no debe usar notificaciones reales. Un modelo puede devolver JSON válido y aun así equivocarse; todas las sugerencias continúan sujetas a revisión del usuario. La evidencia literal se valida contra el texto redactado, no contra el original.
