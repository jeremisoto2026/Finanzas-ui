# Finanzas-ui: captura automática de notificaciones Android

## Funcionamiento en Preview

Finanzas reconoce avisos compatibles únicamente de Revolut y BBVA mediante el identificador del paquete de Android. El usuario concede el permiso de notificaciones del sistema y autoriza expresamente las aplicaciones bancarias que desea vincular a sus cuentas de Finanzas.

Google Wallet está excluida de la detección y no es una fuente autorizada. Las notificaciones de Wallet no deben crear capturas, gastos ni ingresos, ni emparejarse con avisos bancarios. El backend también rechaza cualquier captura que incluya Wallet como origen.

La configuración bancaria asocia cada aplicación autorizada a una cuenta de Finanzas. No se solicitan ni se guardan datos de tarjetas bancarias. El sistema interpreta localmente el aviso y sincroniza únicamente los campos normalizados necesarios para la revisión.

## Identificación de la aplicación

- Revolut: `com.revolut.revolut`
- BBVA: `com.bbva.bbvacontigo`

Google Wallet (`com.google.android.apps.walletnfcrel`) se descarta y no se procesa como fuente de movimientos. Otras aplicaciones no autorizadas tampoco deben generar capturas.

El parser comprueba señales de pago y descarta avisos que no parecen compras. Antes de capturar el importe, también excluye operaciones rechazadas, denegadas, fallidas, canceladas o con fondos/saldo insuficientes; esos avisos nunca se convierten en gastos.

## Emparejamiento y registro

Dos avisos bancarios representan la misma compra cuando coinciden el importe exacto, el comercio normalizado y la moneda, y llegan dentro de una ventana máxima de tres minutos. Si hay más de una coincidencia posible, no se elige al azar: la compra queda pendiente de revisión.

El comportamiento de asignación es:

1. Aviso autorizado de Revolut o BBVA: se asocia a la cuenta vinculada a esa aplicación.
2. Si no existe una vinculación inequívoca, el movimiento queda pendiente de revisión.
3. Los avisos de Google Wallet se descartan; nunca se emparejan con avisos bancarios.

La creación del gasto requiere una cuenta activa y una categoría válida. La clave idempotente impide que una repetición del mismo aviso cree otro gasto. Los movimientos capturados permanecen pendientes de confirmación manual; `autoPost=false`.

## Privacidad y seguridad

- El permiso de lectura de notificaciones lo concede el usuario desde los ajustes de Android.
- Solo se procesan las aplicaciones bancarias autorizadas BBVA y Revolut. Google Wallet queda excluida.
- El texto original de la notificación se interpreta localmente y no se persiste en la bandeja remota.
- Cuando el usuario ha dado consentimiento para IA, solo se envía el contenido mínimo permitido por la configuración de privacidad y por el clasificador. Sin consentimiento, no se debe enviar `notificationText`.
- Las sugerencias de IA quedan siempre pendientes de revisión y nunca provocan un registro automático.
- No se extraen, solicitan, envían ni almacenan sufijos o números de tarjetas.
- La cola local permanece cifrada con Android Keystore.
- La Edge Function valida la sesión del usuario y usa su JWT con RLS; no usa la clave `service_role`.
- Ninguna notificación bancaria debe crear, modificar ni contabilizar automáticamente una transacción.

## Contrato de sincronización

La APK invoca la Edge Function autenticada:

`notification-capture-sync`

El cuerpo contiene únicamente campos interpretados y normalizados. Las fuentes válidas son Revolut y BBVA; cualquier payload que incluya Google Wallet debe rechazarse antes de escribir en la base de datos.

No se transmite el título o cuerpo original sin consentimiento, identificadores internos de Android ni datos de tarjetas. El backend genera huellas SHA-256 por usuario, captura y aplicación, y actualiza los eventos de forma idempotente.

## Persistencia

- `account_notification_sources`: una vinculación por usuario y aplicación bancaria autorizada.
- `notification_capture_events`: bandeja y trazabilidad mínima de origen, comercio, importe y hora.
- `transactions`: solo movimientos confirmados por el usuario mediante el flujo normal de revisión.

Las tablas están protegidas mediante RLS por usuario. Las migraciones de privacidad deben validarse exclusivamente en Supabase Preview antes de cualquier despliegue.

## Aviso de movimiento pendiente

Los movimientos capturados se muestran en la bandeja de revisión. No debe mostrarse un aviso de «gasto registrado» hasta que el usuario confirme el movimiento y el backend confirme su registro. Los reintentos idempotentes no deben duplicar movimientos ni notificaciones.
