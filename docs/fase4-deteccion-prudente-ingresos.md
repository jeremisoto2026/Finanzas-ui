# Fase 4 — Detección prudente de ingresos

## Funcionamiento vigente

- Android procesa avisos de las aplicaciones bancarias BBVA y Revolut autorizadas por el usuario. Google Wallet está excluida.
- El parser determinista separa posibles gastos salientes de posibles ingresos entrantes. Los casos ambiguos permanecen pendientes de revisión.
- Los candidatos se almacenan localmente en una cola cifrada y se sincronizan con Supabase mediante la sesión del usuario y RLS.
- La ruta nativa en segundo plano consulta `profiles.ai_processing_consent` antes de incluir `notificationText`. Sin consentimiento, o si no se puede verificar, omite ese campo. Con consentimiento, el texto incluido ya está redactado en el dispositivo y se vuelve a redactar en la Edge Function antes de cualquier envío a Cloudflare Workers AI.
- La sincronización desde la app abierta envía los campos interpretados, pero no el texto original de la notificación.
- La bandeja remota `notification_income_candidates` está separada de los gastos y protegida por RLS por usuario.
- La confirmación manual crea una transacción `income` idempotente; descartar solo cambia el estado del candidato.
- Todos los movimientos capturados quedan pendientes de confirmación. `autoPost = false`; ningún resultado de IA registra un movimiento por sí solo.

## Dirección de los movimientos

La detección sigue la dirección literal que indica el banco:

1. Dinero recibido: posible ingreso, pendiente de revisión.
2. Dinero enviado: posible gasto, pendiente de revisión.
3. No se intenta reconocer, emparejar ni convertir movimientos entre cuentas propias en una transferencia interna. Si una operación entre cuentas produce dos avisos bancarios, cada aviso se clasifica por su dirección y se revisa por separado.
4. OTP, saldo/límite, publicidad, avisos informativos y operaciones rechazadas, fallidas o canceladas se ignoran.

Esta política evita que el clasificador infiera una transferencia interna que el aviso no demuestra. También significa que una entrada y una salida de cuentas propias pueden aparecer como dos candidatos separados; Finanzas no los compensa automáticamente.

## Importe y categoría

- El importe extraído por el parser determinista prevalece sobre el importe estimado por IA.
- Si ambos importes discrepan, se conserva el del parser y la revisión muestra la discrepancia.
- Si solo existe una cifra sugerida por IA, se muestra como sugerencia y el usuario debe escribir o confirmar manualmente el importe antes de registrar.
- Un importe ausente o ambiguo no se contabiliza.
- La categoría propuesta por IA es una sugerencia. Todo movimiento sigue pendiente de revisión manual.

## Privacidad y seguridad

- El redactor local oculta IBAN, números de tarjeta, teléfonos, correos, secuencias largas de dígitos y líneas de saldo. Los nombres claros de Bizum/transferencias se ocultan por defecto, con un ajuste para desactivar solo esa parte.
- El texto original sin redactar no se escribe en la base de datos ni en logs.
- Las llamadas a proveedores externos solo se realizan con consentimiento explícito activo. Ante un error al verificarlo, se continúa con regex y reglas locales sin enviar texto.
- El backend usa el JWT del usuario y RLS; no utiliza `service_role`.
- Las capturas son idempotentes y no cambian los saldos hasta que el usuario confirma el movimiento.

## Despliegue y validación

Las mejoras de privacidad y precisión de las Fases 6 y 7 se entregan mediante PR y migraciones nuevas. Su validación y despliegue en Supabase Preview son pasos manuales posteriores a la revisión del código. No se debe aplicar ninguna de estas migraciones ni desplegar funciones en Producción sin autorización expresa.
