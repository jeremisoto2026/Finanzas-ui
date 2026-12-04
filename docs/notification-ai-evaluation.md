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

La evaluación real es manual y solo para Preview. El workflow no se ejecuta con cada push para evitar llamadas inesperadas al proveedor. La comparación preparada usa Llama 3.3 70B y Gemma 4 26B:

```sh
FINANCE_AI_EVAL_ENV=preview FINANCE_AI_ALLOW_EXTERNAL_EVAL=true npm run eval:ai
```

Requiere `CLOUDFLARE_ACCOUNT_ID` y `CLOUDFLARE_API_TOKEN` de Preview. No uses credenciales de Producción. El workflow manual de GitHub Actions debe ejecutarse solo después de confirmar que la cuota de Workers AI está disponible, configurar esos secretos de Preview y revisar el corpus. Si Cloudflare devuelve el código 4006, el runner detiene las llamadas y marca la evaluación como fallida; no se deben interpretar sus métricas como precisión del modelo.

Los resultados son orientativos: la latencia y el uso se registran por modelo; el coste es una estimación basada en uso devuelto por el proveedor o en tokens aproximados. No cambies el modelo activo basándote solo en un resultado aislado. Conserva el informe JSON/Markdown como artefacto del PR y revisa errores, categorías, importes y falsos ingresos/gastos.

## Limitaciones conocidas

La evaluación externa no se ejecuta en CI por defecto y no debe usar notificaciones reales. Un modelo puede devolver JSON válido y aun así equivocarse; todas las sugerencias continúan sujetas a revisión del usuario. La evidencia literal se valida contra el texto redactado, no contra el original.
