# Política de privacidad — borrador para revisión jurídica

> **Estado:** borrador técnico, no publicado como política contractual. Debe revisarlo un profesional jurídico y completarse con la identidad del responsable, domicilios, bases jurídicas, encargados y plazos definitivos antes de entregarlo a usuarios.

## 1. Responsable y contacto

- Responsable del tratamiento: **[COMPLETAR: persona o entidad responsable]**.
- Domicilio y contacto de privacidad: **[COMPLETAR]**.
- Delegado de protección de datos, si procede: **[COMPLETAR / determinar jurídicamente]**.

No publicar este borrador mientras existan campos pendientes.

## 2. Datos que puede tratar Finanzas

Según las funciones que utilice el usuario, la aplicación puede tratar:

- Datos de cuenta y autenticación: identificador de usuario, correo y datos básicos de perfil.
- Datos financieros introducidos o gestionados por el usuario: cuentas, entidad, divisa, saldos iniciales, gastos, ingresos, categorías, presupuestos, deudas, reservas, pagos fijos, cuotas y transferencias.
- Datos técnicos: identificadores de dispositivo o instalación, tokens de notificaciones push, registros técnicos y eventos necesarios para operar.
- Capturas bancarias Android: nombre de la aplicación emisora, paquete, fecha, importe, comercio o concepto interpretado, moneda, categoría sugerida y, durante la sincronización, texto de la notificación recibido en el dispositivo.

La aplicación debe limitar la captura a aplicaciones autorizadas por el usuario. En la configuración actual del proyecto, BBVA y Revolut son las fuentes bancarias admitidas, junto con cualquier otra app financiera que el usuario autorice, incluida Google Wallet.

## 3. Captura de notificaciones bancarias

En Android el usuario concede el permiso de acceso a notificaciones y elige las aplicaciones bancarias que desea autorizar. Parte de la interpretación se realiza en el dispositivo y la cola local de capturas utiliza almacenamiento cifrado con Android Keystore.

La sincronización autenticada transmite datos interpretados a Supabase. El texto original no se persiste como texto íntegro en la bandeja remota; no obstante, la versión actual de la función de sincronización puede recibir temporalmente el texto original para clasificarlo. Por ello, no debe afirmarse que el texto nunca sale del dispositivo.

Antes de cualquier uso del texto, el servidor aplica una redacción determinista (`notification-redactor.js`) que sustituye datos sensibles, como nombres de personas, números de cuenta o tarjeta y correos, por marcadores.

## 4. Procesamiento mediante inteligencia artificial

El procesamiento externo está controlado por un consentimiento explícito, opcional y revocable, que aparece desactivado por defecto.

Cuando el consentimiento está activo:

- Captura bancaria: el texto de notificación recibido por el servidor y los nombres de las categorías disponibles pueden enviarse al proveedor configurado para clasificar el movimiento.
- Laboratorio IA: se envía la descripción escrita por el usuario (máximo actual de 180 caracteres) y los nombres de sus categorías.
- El proveedor puede ser Cloudflare Workers AI o Gemini, según la configuración del entorno.

Cuando el consentimiento está desactivado o no puede verificarse, las funciones deben abstenerse de llamar a proveedores de IA y utilizar únicamente reglas y clasificación determinista. Un error al consultar el consentimiento debe resolverse de forma cerrada: no autorizar la llamada.

La IA genera sugerencias. **No registra ni contabiliza automáticamente movimientos bancarios.** La confirmación corresponde al usuario.

## 5. Almacenamiento y proveedores

- **Supabase:** autenticación, base de datos PostgreSQL, funciones de servidor y políticas de seguridad por usuario (RLS). Los datos persistidos deben consultarse únicamente con la sesión del usuario y las políticas correspondientes.
- **Cloudflare Workers AI / Google Gemini:** proveedores externos que pueden recibir los datos descritos en el apartado 4 cuando el consentimiento está activo.
- **Firebase Cloud Messaging (FCM):** entrega de notificaciones push en Android. Se almacena el token técnico necesario para dirigir avisos al dispositivo.
- **Web Push:** utiliza suscripciones del navegador y claves VAPID para entregar avisos en navegadores compatibles.
- **Sentry (opcional, solo si el responsable lo configura):** recibe informes de errores técnicos de la app. El informe no incluye usuario, IP, correo, importes, clics ni direcciones con parámetros; estos datos se eliminan en el dispositivo antes del envío. Se recomienda la región de datos de la UE.

Antes de publicar se deben confirmar los contratos de encargado del tratamiento, ubicación de tratamiento, transferencias internacionales, subencargados y garantías aplicables de cada proveedor.

## 6. Conservación

No existe todavía en el repositorio una política única y aprobada que establezca un plazo para todos los datos financieros, capturas, tokens, suscripciones, registros y copias de seguridad.

Plazos que el responsable debe definir y documentar:

- Cuenta y datos financieros mientras la cuenta esté activa y durante los plazos legales que resulten aplicables: **[REVISIÓN JURÍDICA]**.
- Capturas pendientes y metadatos de clasificación: **[DEFINIR]**.
- Tokens FCM y suscripciones Web Push: hasta su revocación, cierre de sesión o eliminación según el flujo efectivo: **[VERIFICAR Y DEFINIR]**.
- Logs operativos y copias de seguridad: **[DEFINIR CON LOS PROVEEDORES]**. La eliminación de la cuenta borra los datos activos de la aplicación, pero no debe prometerse la desaparición inmediata de copias de seguridad retenidas por los proveedores.
- Solicitudes de exportación y borrado: **[DEFINIR]**.

No debe prometerse una eliminación inmediata de todas las copias sin confirmar los ciclos de backup y retención de los proveedores.

## 7. Derechos, exportación y eliminación

El PR #77 incorpora en Ajustes una exportación unificada en JSON y CSV UTF-8, con datos de la cuenta y tablas personales filtradas por RLS. También incorpora un flujo de eliminación de autoservicio: exige sesión reciente, correo coincidente y confirmación textual; el servidor limpia los datos asociados y elimina la identidad mediante Supabase Auth Admin API. La implementación está desplegada en Supabase Preview y pendiente de verificación manual en el dispositivo; la eliminación no debe presentarse como borrado inmediato de copias de seguridad externas.

La implementación técnica está documentada en `docs/propuestas/ELIMINACION-CUENTA-EXPORTACION.md`. El responsable debe completar el contacto y el procedimiento para otras solicitudes de derechos: **[COMPLETAR CONTACTO Y PROCEDIMIENTO]**.

## 8. Seguridad

Se aplican controles como autenticación, RLS en Supabase, separación entre Preview y Producción, almacenamiento cifrado de la cola nativa y secretos de servidor fuera del cliente. Ninguna medida técnica elimina por completo el riesgo. Debe existir un procedimiento de gestión de incidentes y notificación de brechas: **[REVISIÓN JURÍDICA Y OPERATIVA]**.

## 9. Menores y uso permitido

- Edad mínima y tratamiento de datos de menores: **[DETERMINAR JURÍDICAMENTE]** (propuesta: 18 años, por tratarse de una app de finanzas).
- La aplicación no debe solicitar contraseñas bancarias ni credenciales de acceso a la banca.
- El usuario debe poder retirar el permiso de lectura de notificaciones desde Android y desactivar las aplicaciones bancarias autorizadas.

## 10. Cambios de esta política

Fecha y versión de publicación: **[COMPLETAR]**. Debe definirse cómo se informa a los usuarios de cambios materiales y cuándo se requiere renovar el consentimiento.
