# Propuesta de diseño · Fase 7D (tareas 7.9 y 7.10)

El plan exige el OK del propietario antes de programar estas dos tareas.

## Decisiones del propietario (6 de diciembre de 2026)

- **A · Monedas: nivel 1.** Las cuentas siguen en euros. Se capturan los pagos en otras monedas y en la revisión se escribe a mano el importe en euros que cobró el banco. Sin tipos de cambio ni servicios externos. Los niveles 2 (sugerir el cambio con un servicio externo) y 3 (cuentas en otras monedas con saldos propios) pasan a la Fase 8 como ideas.
- **B · Importe original como nota** del movimiento ("Original: 12,50 USD"). Sin migración en `transactions`.
- **C · Sin emparejamiento automático** de transferencias propias. Gastaría llamadas a la IA en movimientos internos y la app ya tiene la sección Transferencias.
- **D · Versión mínima de la pregunta.** Detección determinista, sin IA, de la redacción de traspaso. La revisión pregunta "¿Es un traspaso entre tus cuentas?" con *Descartar* y *Abrir Transferencias*.

Lo que se implementó está al final de este documento. Las secciones intermedias son la propuesta original y se conservan como registro.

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

---

## Implementado

### 7.9 · Nivel 1
- Móvil: `CurrencyDetection.kt` reconoce `€`, `$`, `US$`, `£` y los códigos EUR, USD, GBP, CHF, CAD, AUD, MXN, SEK, NOK, DKK y PLN, con decimales `12,50` o `12.50`. Lo usan el parser de gastos, el clasificador de ingresos y el aviso de respaldo para la IA. Los posibles ingresos guardan la moneda detectada.
- Servidor: acepta cualquier código ISO de tres letras (`capture-currency.js`) y guarda la moneda real en gastos y posibles ingresos. El importe de la IA solo se compara con el del parser si las dos monedas coinciden (`amount-resolution.js`). Una cuenta vinculada a mano a la app del banco se mantiene aunque su moneda sea distinta; la detección automática de cuenta sigue exigiendo la misma moneda.
- Revisión (`src/lib/foreign-currency-review.js`): aviso "Pago en USD (12,50 US$). Tu cuenta está en EUR.", el campo del importe no se rellena con la cifra extranjera y el botón de confirmar queda desactivado hasta escribir el importe en euros. El movimiento guarda "Original: 12,50 USD" en `notes`.
- Pruebas: Kotlin con `$12.50`, `12,50 USD`, `£8` y `1.234,56 €`; corpus con 4 casos en USD y GBP (64 en total); pruebas JS del bloqueo y de la nota.

### 7.10 · Versión mínima
- `own-transfer.js` detecta "traspaso", "entre tus cuentas", "entre cuentas", "cuentas propias", "a tu cuenta de ahorro" y equivalentes en inglés. "Transferencia a tu cuenta" a secas **no** cuenta, porque también la usa un tercero que te envía dinero.
- Esos avisos no se envían a la IA (ni de dirección ni de categoría) y la fila se guarda con `own_transfer_hint = true` (migración `20261206140000_own_transfer_hint.sql`, RLS sin cambios).
- La tarjeta de revisión pregunta "¿Es un traspaso entre tus cuentas?" con *Descartar* y *Abrir Transferencias*. Nada se registra ni se descarta solo; `autoPost` sigue en `false`.
- La pista solo existe si el texto del aviso llega al servidor, es decir, con el consentimiento de IA activo. Sin consentimiento la revisión es la de siempre.
- Una sola política en `docs/fase4-deteccion-prudente-ingresos.md` y en el prompt ("no emparejes").
