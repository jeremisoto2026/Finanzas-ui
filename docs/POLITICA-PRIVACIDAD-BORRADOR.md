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

La aplicación debe limitar la captura a aplicaciones autorizadas por el usuario. En la configuración actual del proyecto, BBVA y Revolut son las fuentes bancarias admitidas; Google Wallet está excluida como fuente autorizada de captura.

## 3. Captura de notificaciones bancarias

En Android el usuario concede el permiso de acceso a notificaciones y elige las aplicaciones bancarias que desea autorizar. Parte de la interpretación se realiza en el dispositivo y la cola local de capturas utiliza almacenamiento cifrado con Android Keystore.

La sincronización autenticada transmite datos interpretados a Supabase. Antes de persistir la cola local, Android aplica redacción determinista: oculta IBAN, números de tarjeta, teléfonos, correos, secuencias largas de dígitos y líneas de saldo/límite. La ocultación de nombres claros de Bizum/transferencias está activada por defecto y el usuario puede modificar ese ajuste.

El worker Android consulta el consentimiento explícito `profiles.ai_processing_consent` antes de incluir `notificationText`. Si está desactivado o no puede verificarse, omite ese campo por completo. Con consentimiento activo, solo puede incluir el texto ya redactado localmente; la Edge Function vuelve a redactarlo antes de utilizarlo con Cloudflare Workers AI. La ruta de sincronización desde la app abierta no envía el texto original. El texto sin redactar no debe persistirse ni aparecer en logs.

## 4. Procesamiento mediante inteligencia artificial

El procesamiento externo está controlado por un consentimiento explícito, opcional y revocable, que aparece desactivado por defecto.

Cuando el consentimiento está activo:

- Captura bancaria: puede enviarse a Cloudflare Workers AI el texto previamente redactado en el dispositivo y vuelto a redactar en la Edge Function, junto con los nombres de las categorías disponibles. La redacción elimina IBAN, números de tarjeta, teléfonos, correos, secuencias numéricas largas y líneas de saldo/límite; los nombres claros de Bizum/transferencias se ocultan por defecto, salvo que el usuario desactive esa opción. La redacción reduce datos personales, pero no garantiza que el resto del texto no contenga ningún dato identificativo.
- Laboratorio IA: se envía la descripción que escriba el usuario (máximo actual de 180 caracteres) y los nombres de sus categorías. El usuario debe introducir ejemplos ficticios o anonimizados; este texto no se debe confundir con el aviso bancario ya redactado.
- El proveedor del Laboratorio IA puede ser Cloudflare Workers AI o Gemini, según la configuración del entorno.

Cuando el consentimiento está desactivado o no puede verificarse, las funciones deben abstenerse de llamar a proveedores de IA y utilizar únicamente reglas y clasificación determinista. Un error al consultar el consentimiento debe resolverse de forma cerrada: no autorizar la llamada.

La IA genera sugerencias. **No registra ni contabiliza automáticamente movimientos bancarios.** La confirmación corresponde al usuario.

## 5. Almacenamiento y proveedores

- **Supabase:** autenticación, base de datos PostgreSQL, funciones de servidor y políticas de seguridad por usuario (RLS). Los datos persistidos deben consultarse únicamente con la sesión del usuario y las políticas correspondientes.
- **Cloudflare Workers AI / Google Gemini:** proveedores externos que pueden recibir los datos descritos en el apartado 4 cuando el consentimiento está activo.
- **Firebase Cloud Messaging (FCM):** entrega de notificaciones push en Android. Se almacena el token técnico necesario para dirigir avisos al dispositivo.
- **Web Push:** utiliza suscripciones del navegador y claves VAPID para entregar avisos en navegadores compatibles.

Antes de publicar se deben confirmar los contratos de encargado del tratamiento, ubicación de tratamiento, transferencias internacionales, subencargados y garantías aplicables de cada proveedor.

## 6. Conservación

No existe todavía en el repositorio una política única y aprobada que establezca un plazo para todos los datos financieros, capturas, tokens, suscripciones, registros y copias de seguridad.

Plazos que el responsable debe definir y documentar:

- Cuenta y datos financieros mientras la cuenta esté activa y durante los plazos legales que resulten aplicables: **[REVISIÓN JURÍDICA]**.
- Capturas pendientes y metadatos de clasificación: **[DEFINIR]**.
- Tokens FCM y suscripciones Web Push: hasta su revocación, cierre de sesión o eliminación según el flujo efectivo: **[VERIFICAR Y DEFINIR]**.
- Logs operativos y copias de seguridad: **[DEFINIR CON LOS PROVEEDORES]**.
- Solicitudes de exportación y borrado: **[DEFINIR]**.

No debe prometerse una eliminación inmediata de todas las copias sin confirmar los ciclos de backup y retención de los proveedores.

## 7. Derechos, exportación y eliminación

La aplicación tiene exportaciones CSV parciales en algunas pantallas de movimientos, pero el análisis del repositorio no ha identificado una exportación completa de todos los datos personales en CSV/JSON ni un flujo de autoservicio que elimine íntegramente la cuenta de Auth y sus datos asociados.

La propuesta técnica está separada en `docs/propuestas/ELIMINACION-CUENTA-EXPORTACION.md`. Hasta que se apruebe e implemente, las solicitudes de acceso, portabilidad, rectificación o supresión deben gestionarse mediante un procedimiento manual que el responsable debe definir: **[COMPLETAR CONTACTO Y PROCEDIMIENTO]**.

## 8. Seguridad

Se aplican controles como autenticación, RLS en Supabase, separación entre Preview y Producción, almacenamiento cifrado de la cola nativa y secretos de servidor fuera del cliente. Ninguna medida técnica elimina por completo el riesgo. Debe existir un procedimiento de gestión de incidentes y notificación de brechas: **[REVISIÓN JURÍDICA Y OPERATIVA]**.

## 9. Menores y uso permitido

- Edad mínima y tratamiento de datos de menores: **[DETERMINAR JURÍDICAMENTE]**.
- La aplicación no debe solicitar contraseñas bancarias ni credenciales de acceso a la banca.
- El usuario debe poder retirar el permiso de lectura de notificaciones desde Android y desactivar las aplicaciones bancarias autorizadas.

## 10. Cambios de esta política

Fecha y versión de publicación: **[COMPLETAR]**. Debe definirse cómo se informa a los usuarios de cambios materiales y cuándo se requiere renovar el consentimiento.
