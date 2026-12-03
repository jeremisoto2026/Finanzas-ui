# Finanzas-ui: captura automática de notificaciones Android

## Funcionamiento actual en Preview

Finanzas captura avisos bancarios de **BBVA** y **Revolut** cuando el usuario autoriza expresamente esas aplicaciones en Android. **Google Wallet está excluida y no se inspecciona.** Cada aplicación bancaria autorizada se vincula a una cuenta de Finanzas.

El servicio nativo interpreta el aviso en el dispositivo y guarda una captura pendiente en una cola cifrada. Los movimientos nuevos **no se contabilizan automáticamente**: se mantienen para revisión y solo pasan al libro de movimientos cuando el usuario los confirma. La regla de seguridad del servidor sigue siendo `autoPost = false`.

## Aplicaciones admitidas

El listener comprueba el paquete de origen y la lista de paquetes bancarios autorizados:

- Revolut: `com.revolut.revolut`
- BBVA: `com.bbva.bbvacontigo`

Google Wallet (`com.google.android.apps.walletnfcrel`) no está permitida como fuente: no se lee ni se procesa. No se solicitan ni se almacenan datos de tarjetas.

## Clasificación y revisión

El parser local utiliza señales deterministas para extraer comercio, importe, moneda, fecha y dirección. Rechaza avisos de OTP, saldo, publicidad y operaciones rechazadas, fallidas, canceladas o sin fondos.

La clasificación de transferencias sigue la dirección literal indicada por el banco:

- Dinero recibido: posible ingreso, pendiente de revisión.
- Dinero enviado: posible gasto, pendiente de revisión.
- Finanzas **no intenta reconocer ni emparejar transferencias entre cuentas propias**. Dos avisos separados de entrada y salida se tratan como dos candidatos independientes; no se crea una transferencia interna automáticamente.

El emparejamiento local solo elimina duplicados del mismo aviso bancario cuando coinciden los datos de la captura. Si existe ambigüedad, el movimiento permanece pendiente.

## Privacidad y consentimiento de IA

- Antes de guardar la cola local, Android redacta IBAN, números de tarjeta, teléfonos, correos, secuencias largas de dígitos y líneas de saldo/límite.
- La ocultación de nombres claros de Bizum/transferencias está activada por defecto y se puede desactivar en Ajustes. Se conservan los verbos que indican si el dinero entra o sale.
- La cola local está cifrada con Android Keystore. Al leer capturas antiguas, la versión nueva vuelve a aplicar el redactor antes de utilizarlas.
- El worker Android consulta el consentimiento explícito `profiles.ai_processing_consent` usando la sesión del usuario. Si está desactivado o no puede verificarse, **omite por completo `notificationText` del payload**. Los campos interpretados necesarios para la bandeja pueden sincronizarse con Supabase bajo Auth y RLS.
- Con consentimiento activo, el worker solo incluye texto previamente redactado. La Edge Function vuelve a redactarlo antes de llamar a Cloudflare Workers AI. La llamada a IA es solo de clasificación/sugerencia; nunca autoriza contabilizar un movimiento.
- La ruta de sincronización en primer plano desde la WebView no envía el texto de la notificación; el worker nativo es la única ruta que puede incluir el campo opcional ya redactado tras verificar consentimiento.
- No se envían títulos ni cuerpos originales sin redactar, identificadores internos de Android, números/sufijos de tarjeta ni líneas de saldo.

## Contrato de sincronización

La APK invoca la Edge Function autenticada `notification-capture-sync`. El payload contiene comercio, importe en céntimos si el parser lo ha podido extraer, moneda, fecha, cuenta y app de origen. El campo `notificationText` es opcional: solo se añade con consentimiento IA confirmado y contiene texto ya redactado.

Ejemplo simplificado sin texto de notificación:

```json
{
  "captures": [
    {
      "id": "UUID-generado-en-el-teléfono",
      "merchant": "Supermercado Altet",
      "amountCents": 250,
      "currencyCode": "EUR",
      "occurredAtMillis": 1794955320000,
      "accountName": "Revolut",
      "categorySuggestion": "Alimentación",
      "sources": ["revolut"],
      "isPaired": false
    }
  ],
  "redactPersonNames": true
}
```

La Edge Function valida la sesión del usuario, utiliza su JWT con RLS y no usa la clave `service_role`. Las claves idempotentes evitan volver a crear una misma captura.

## Importe y confirmación

- Si el parser determinista obtiene el importe, ese importe prevalece sobre cualquier cifra sugerida por IA.
- Si parser e IA discrepan, se conserva el importe del parser y se muestra un aviso en la revisión.
- Si solo existe un importe sugerido por IA, la pantalla no lo trata como confirmado: el usuario debe escribir o confirmar manualmente el importe antes de registrar.
- Si no hay un importe fiable, el candidato permanece sin importe y no se puede registrar hasta introducirlo.

Las tablas de capturas y candidatos están protegidas por RLS. Las transacciones solo se crean después de la confirmación del usuario.

## Notificaciones Android

Android puede mostrar avisos locales de capturas pendientes para dirigir al usuario a la pantalla de revisión. Esos avisos no significan que el gasto ya esté registrado. La notificación de un gasto registrado solo puede corresponder a una transacción confirmada y no a una captura pendiente.
