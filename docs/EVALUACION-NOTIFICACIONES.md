# Evaluación de detección de notificaciones bancarias

## Corpus compartido

El corpus sintético está en \`tests/fixtures/notifications/bank-notification-evaluation.json\` y contiene al menos 60 casos ficticios. No se deben incluir nombres, IBAN, importes, textos ni capturas reales de usuarios.

Cada caso incluye un identificador ficticio, banco/emisor, título, texto generado para pruebas y el resultado esperado (dirección, importe en céntimos, moneda, comercio, categoría y si debe ignorarse).

Para añadir un caso inspirado en un aviso real:
1. Reescribe el texto desde cero o sustituye totalmente nombres, números de cuenta, tarjetas, correos, teléfonos, fechas y cualquier combinación que identifique a una persona.
2. Cambia también los importes y comercios; no conserves patrones exactos del original.
3. Comprueba manualmente que el JSON no contiene datos identificativos.
4. Usa un ID sintético y añade la salida esperada.
5. No subas nunca capturas, notificaciones originales o ejemplos sin anonimizar.

## Ejecutar evaluación determinista

\`\`\`bash
npm ci
npm run eval:notifications
cd android
gradle --no-daemon :app:testDebugUnitTest
\`\`\`

El runner JS y el runner Kotlin usan el mismo JSON. Los resultados se comparan campo a campo. El test no utiliza proveedores externos y se ejecuta en CI.

El corpus no es una muestra estadística de todos los bancos ni sustituye las pruebas manuales de Preview. Las métricas se usan para localizar fallos y prevenir regresiones, no para afirmar una tasa de acierto universal.

## Evaluación manual de modelos reales

El script \`scripts/evaluate-bank-notification-ai.js\` permite evaluar el corpus contra los modelos Workers AI seleccionados. Requiere:

- \`CLOUDFLARE_ACCOUNT_ID\`
- \`CLOUDFLARE_API_TOKEN\`
- \`FINANCE_AI_EVAL_MODELS\`: al menos dos IDs de modelos mayores que el modelo base actual, separados por comas. Selecciónalos de la documentación/catálogo vigente de Workers AI.
- Opcional: \`FINANCE_AI_MODEL_COSTS\`, JSON con coste por millón de tokens de entrada/salida por modelo, para estimar coste.

\`\`\`bash
npm run eval:ai
\`\`\`

El informe registra por modelo el acierto de dirección, importe, moneda y categoría, matriz de confusión, latencia y coste cuando el proveedor devuelve uso y se ha facilitado el precio. No escribe el texto del corpus ni respuestas en archivos persistentes.

El workflow manual \`.github/workflows/ai-evaluation.yml\` usa únicamente secretos del entorno Preview. No se ejecuta en cada PR. No cambies \`FINANCE_AI_MODEL\` ni el modelo por defecto hasta adjuntar una comparación reproducible y revisada; una evaluación sintética favorable no basta para activar un modelo en Producción.
