# Propuesta de diseño · Fase 7D (tareas 7.9 y 7.10)

El plan exige el OK del propietario antes de programar estas dos tareas. Este documento solo propone; no hay código de 7.9 ni de 7.10 en ningún PR.

---

## 7.9 · Movimientos en otras monedas

### Situación actual (verificada en el código)
- `NotificationParser.kt`, `IncomeNotificationClassifier.kt` y `BankNotificationAiFallback.kt` solo reconocen importes con `€` o `EUR`.
- Las capturas se crean siempre con `currencyCode = "EUR"`.
- Un pago de Revolut en USD o GBP se descarta en el móvil y nunca llega a la IA ni a *Movimientos pendientes*.
- Las tablas ya guardan `currency_code char(3)` en cuentas, movimientos y capturas, y el servidor ya valida códigos de tres letras.

### Propuesta
1. **Detección en el móvil.** Reconocer:
   - Símbolos: `€`, `$`, `£`, `CHF`, `¥`.
   - Códigos ISO: `EUR`, `USD`, `GBP`, `CHF`, `JPY`, `MXN`, etc. Una lista cerrada de unas 20 monedas comunes.
   - Las dos formas de escribir los decimales: `12,50` y `12.50`.

   El importe se guarda en céntimos de la moneda detectada y `currencyCode` pasa a ser la moneda real. Los casos en euros siguen exactamente igual: las pruebas actuales y los ejemplos `$12.50`, `12,50 USD`, `£8` y `1.234,56 €` deben pasar.
2. **Sin conversión automática.** No se consulta ningún tipo de cambio ni se tocan saldos. La captura queda pendiente como siempre (`autoPost = false`).
3. **Revisión cuando la moneda no coincide.** Si la moneda de la captura es distinta de la de la cuenta:
   - *Movimientos pendientes* muestra un aviso: "Pago en USD (12,50 $). Tu cuenta está en EUR."
   - Para poder confirmar hay que escribir el importe en la moneda de la cuenta, que es lo que te cobró el banco. El botón Confirmar queda desactivado hasta entonces.
   - Se guarda el importe original y su moneda como nota del movimiento, por ejemplo "Original: 12,50 USD". Así no hace falta ninguna columna nueva en `transactions`.
4. **Servidor.**
   - `notification-capture-sync` deja de forzar `EUR` en los posibles ingresos y respeta la moneda que envía el móvil.
   - El importe determinista sigue mandando sobre el de la IA (7.2).
   - La comparación entre el importe de la IA y el del parser solo se hace si las dos monedas coinciden.
5. **Pruebas.**
   - Kotlin: los cuatro ejemplos de arriba más los casos en euros actuales.
   - JS: la revisión bloquea la confirmación sin importe en la moneda de la cuenta.
   - El corpus de 7.6 ya tiene casos en USD y GBP; pasarían a tener moneda esperada.

### Decisiones que necesito de ti
- **A.** ¿Te vale pedir el importe en euros a mano, o prefieres más adelante una opción que lo sugiera con un tipo de cambio? Esa segunda opción enviaría datos a un servicio externo de cambio.
- **B.** ¿Guardamos el importe original como nota (sin migración) o como columnas propias (`original_amount`, `original_currency`, con migración nueva)? Recomiendo la nota.

---

## 7.10 · Transferencias entre tus propias cuentas

### Situación actual (verificada en el código)
Hay tres políticas que se contradicen:
- `docs/fase4-deteccion-prudente-ingresos.md` dice que estas transferencias se ignoran.
- El prompt de la IA dice que no se descarten ni se emparejen.
- El móvil las captura: aparecen como un gasto en la cuenta A **y** un ingreso en la cuenta B.

Ya existen las RPC `create_account_transfer` y `cancel_account_transfer`, el emparejamiento por `pair_key` y la comparación por origen, importe y hora en `index.ts`.

### Propuesta
1. **Emparejamiento en el servidor.** Se propone una transferencia cuando se cumplen todas estas condiciones:
   - Una captura de **gasto** de la cuenta A y una de **ingreso** de la cuenta B.
   - Las dos cuentas están vinculadas a sus apps con `account_notification_sources`, y A y B son distintas.
   - Mismo importe en céntimos y misma moneda.
   - Diferencia de hora dentro de un margen: **10 minutos** por defecto, configurable en Ajustes entre 1 y 60.

   Las dos filas quedan con el mismo `pair_key` y la marca `transfer_candidate`.
2. **Ambigüedad = no emparejar.** Si hay más de un candidato posible (dos movimientos idénticos en el margen), no se empareja nada. Las capturas se quedan como hoy y la revisión muestra "¿Es una transferencia entre tus cuentas?".
3. **Revisión en un toque.**
   - *Movimientos pendientes* muestra una sola tarjeta: "Transferencia de BBVA a Revolut · 200,00 €", con un botón **Registrar transferencia**.
   - Ese botón llama a `create_account_transfer` y marca las dos capturas como `posted`.
   - **Son dos movimientos** separa el gasto y el ingreso y se revisan como ahora.
   - Nunca se registra sola: `autoPost` sigue en `false`.
4. **Cuentas no vinculadas:** no se empareja; el comportamiento es el de hoy.
5. **Migración nueva:**
   - Columna `transfer_candidate boolean default false` en `notification_capture_events` y `notification_income_candidates`.
   - Ajuste `transfer_match_window_minutes` en el perfil, con `check (between 1 and 60)`.
   - RLS sin cambios.
6. **Documentación:**
   - Se corrige `docs/fase4-deteccion-prudente-ingresos.md` con la política final.
   - El prompt de la IA mantiene "no emparejes": el emparejamiento es determinista.
7. **Pruebas de la función pura `matchOwnAccountTransfers`:** coincidencia, fuera de margen, ambigüedad, cuentas no vinculadas, misma cuenta y monedas distintas.

### Decisiones que necesito de ti
- **C.** ¿Te parece bien un margen de 10 minutos por defecto?
- **D.** Cuando no hay emparejamiento claro, ¿prefieres que te preguntemos ("¿es una transferencia?") o que se revise como hoy sin preguntar? Recomiendo preguntar.
