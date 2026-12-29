# Finanzas-ui: captura automática de notificaciones Android

## Funcionamiento en Preview

Finanzas reconoce avisos compatibles de BBVA y Revolut, además de otras aplicaciones bancarias que el usuario autorice expresamente. Google Wallet también puede usarse si el usuario la autoriza: sirve para tarjetas cuyo banco no avisa de las compras (por ejemplo, CaixaBank). El usuario concede el permiso de notificaciones del sistema y después vincula cada aplicación bancaria con una cuenta de Finanzas.

La configuración es directa: **una aplicación bancaria → una cuenta de Finanzas por defecto**. No se solicitan ni se guardan datos de tarjetas bancarias. El sistema interpreta localmente el aviso y sincroniza únicamente el comercio, importe, moneda, fecha, aplicación de origen y categoría sugerida. El texto se redacta en el dispositivo antes de guardarse: se eliminan líneas de saldo, identificadores de cuenta/tarjeta, teléfonos, correos, secuencias largas de dígitos y nombres detectados en transferencias (opción activada por defecto y configurable en Ajustes).

## Identificación de la aplicación

El servicio Android comprueba el paquete de origen antes de leer el aviso:

- Revolut: `com.revolut.revolut`
- BBVA: `com.bbva.bbvacontigo`

Otras aplicaciones bancarias pueden detectarse como candidatas, pero solo se procesan después de que el usuario las autorice expresamente. El parser comprueba señales de pago y descarta avisos que no parecen compras. Antes de capturar el importe, también excluye operaciones rechazadas, denegadas, fallidas, canceladas o con fondos/saldo insuficientes; esos avisos nunca se convierten en gastos. Si Google Wallet está autorizada, sus avisos de pago («3,40 € con Caixabank Visa ••9081») se leen igual: el comercio sale del título, el banco emisor del texto y los últimos dígitos de la tarjeta se eliminan antes de guardar nada.

## Emparejamiento y registro

Dos avisos representan la misma compra cuando coinciden el importe exacto, el comercio normalizado y la moneda, y llegan dentro de una ventana máxima de tres minutos. Si hay más de una coincidencia posible, no se elige al azar: la compra queda pendiente de revisión.

El comportamiento de asignación es:

1. Aviso bancario de Revolut o BBVA: se registra directamente en la cuenta vinculada a esa aplicación.
2. Aviso de banco y Google Wallet: se agrupan como una compra y se usa la cuenta de la aplicación bancaria.
3. Solo aviso de Google Wallet: se propone la cuenta cuyo nombre o entidad coincide con el banco que nombra el aviso (por ejemplo, «Caixabank» → cuenta CaixaBank). Si no hay una coincidencia única, la cuenta queda vacía para que el usuario la elija.

La captura se mantiene pendiente de revisión y nunca se contabiliza automáticamente. La clave idempotente impide que una repetición del mismo aviso cree otra captura.

## Privacidad y seguridad

- El permiso de lectura de notificaciones lo concede el usuario desde los ajustes de Android.
- Se procesan únicamente BBVA, Revolut y aplicaciones bancarias autorizadas expresamente; Google Wallet solo si el usuario la autoriza.
- El texto se interpreta localmente y se conserva solo en forma redactada. La APK sincroniza el texto redactado únicamente cuando el consentimiento externo de IA está activado tanto en el perfil como en el almacenamiento cifrado local. La Edge Function vuelve a redactarlo antes de cualquier uso y solo lo envía a Cloudflare Workers AI con consentimiento verificado. Sin consentimiento, Android no envía texto de notificación y se usan reglas deterministas. Nunca se envían a IA importes extraídos, fechas, cuentas ni datos de tarjeta. La sugerencia de IA queda siempre pendiente de revisión y nunca provoca un registro automático.
- No se extraen, solicitan, envían ni almacenan sufijos o números de tarjetas.
- La cola local permanece cifrada con Android Keystore. Al leer capturas guardadas por versiones anteriores, la APK nueva reescribe la cola sin el campo retirado.
- La Edge Function valida la sesión del usuario y usa su JWT con RLS; no usa la clave `service_role`.
- Las capturas permanecen pendientes de revisión; no se contabilizan automáticamente. Las capturas ambiguas permanecen en la bandeja de revisión.

## Contrato de sincronización

La APK invoca la Edge Function autenticada:

`notification-capture-sync`

El cuerpo contiene campos interpretados y, solo con consentimiento externo de IA activo, el texto de notificación previamente redactado:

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
      "sources": ["revolut", "google_wallet"],
      "isPaired": true
    }
  ]
}
```

No se transmite el texto original ni datos de tarjetas; `notificationText` contiene exclusivamente texto redactado y se omite cuando no existe consentimiento local. El backend genera huellas SHA-256 por usuario, captura y aplicación, y actualiza los eventos de forma idempotente.

## Persistencia

- `account_notification_sources`: una vinculación por usuario y aplicación bancaria.
- `notification_capture_events`: bandeja y trazabilidad mínima de origen, comercio, importe y hora.
- `transactions`: gastos contabilizados cuando la cuenta y categoría se resuelven automáticamente o tras revisión del usuario.

Las tablas están protegidas mediante RLS por usuario. La migración de retirada de datos antiguos elimina los campos heredados de sufijos y limpia el texto completo que pudiera haberse almacenado en capturas históricas.


## Aviso de gasto registrado

Cuando la Edge Function confirma que acaba de insertar un gasto automático nuevo, devuelve a la APK un resumen normalizado del movimiento. Android muestra una notificación nativa del canal **Gastos registrados** con este formato:

- Título: **Gasto registrado**.
- Texto principal: comercio e importe, por ejemplo **SUPERMERCADO ALTET · 2,30 €**.
- Detalle ampliado: categoría y cuenta de Finanzas.

El aviso se genera en el trabajador de sincronización nativo, por lo que no hace falta mantener la pantalla abierta. No se envía por capturas pendientes ni por reintentos que encuentran un gasto ya existente. Se utiliza un identificador estable para evitar repetir el mismo aviso. El contenido se mantiene privado en la pantalla de bloqueo; Android permite ajustar el sonido y la visualización del canal desde los ajustes de notificaciones de Finanzas. Si el permiso de notificaciones está desactivado, el gasto se registra igualmente, pero Android no muestra el aviso.
