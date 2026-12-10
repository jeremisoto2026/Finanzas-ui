# Auditoría antes de pasar a producción (10 de diciembre de 2026)

Rama revisada: `mejoras/ideas` frente a `main` (lo que hay ahora en producción, versión 1.0.58).
Todo lo corregido está en la rama y probado en Preview. **Producción no se ha tocado.**

## Resumen

| Parte | Encontrado | Corregido | Pendiente |
|---|---|---|---|
| Seguridad | 5 posibles fallos | 4 (1 descartado) | 2 comprobaciones tuyas |
| Revisión del código | 8 problemas | 6 | 2 menores, sin tocar a propósito |
| Accesibilidad y diseño web | 1 fallo | 1 | — |
| Rendimiento | 0 fallos | — | — |

Comprobaciones finales: 448 tests, lint, formato, tipos y build web en verde. La APK de Preview compila en GitHub.

## 1. Seguridad

Corregido:
- **Borrar la cuenta:** solo cuentan como inicio de sesión reciente la contraseña, Google, un código o enlace por correo, SSO o web3. Un segundo factor, un enlace de recuperación o un cambio de correo hecho con una sesión robada ya no sirven.
- **Bloqueo de Android:** si sales de la app con «Desactivar el bloqueo» abierto, al volver pide huella o PIN. La miniatura de Recientes se oculta en cuanto se activa el bloqueo.
- **Cola de avisos:** la tanda se reparte por persona antes de cortarse, con un máximo de 10 avisos de vencimiento por persona y tanda.
- **Dispositivos:** como mucho 10 por persona y canal. Las llamadas a Google (FCM) tienen tiempo límite y se borran los tokens inválidos.

Descartado: cuenta con correo sin confirmar unida a Google («Confirm email» ya está activado).

## 2. Revisión del código (rama frente a producción)

Corregido:
1. **Reservas en la web:** crear, editar, liberar o borrar una reserva fallaba siempre. La causa era el endurecimiento de seguridad anterior.
2. **Dictado en la web:** la cabecera de seguridad bloqueaba el micrófono de la propia web.
3. **Android:** el consentimiento de IA se copia de la cuenta al móvil cada vez que abres la app; antes solo al entrar en Ajustes → IA.
4. **Android:** los posibles ingresos se sincronizan aunque no haya gastos pendientes.
5. **Recordatorios:** con más de 1000 dispositivos registrados, algunas personas no recibían avisos.
6. **Reglas de comercio:** las guardadas antes de la 1.0.59 se siguen encontrando; al volver a guardarlas se sustituyen sin duplicarse.

Sin tocar a propósito:
- Sentry en Estados Unidos no se puede enviar por la política de seguridad de contenido (CSP). No afecta: tu Sentry está en la UE.
- Unidades diarias de IA reservadas que no se llegan a usar. Es una mejora menor.

Decisión tuya: sin consentimiento de IA, el móvil ya no envía el texto del aviso, así que se pierde la comprobación automática de si es ingreso o gasto. Se puede enviar el texto con los datos ocultos solo para esa comprobación, sin IA.

## 3. Accesibilidad y diseño web (normas de Vercel)

- Todos los botones que solo tienen icono tienen nombre para el lector de pantalla.
- No hay zoom bloqueado, `transition: all` ni pegado bloqueado.
- Se respeta «reducir movimiento» de Android y del navegador.
- Los avisos emergentes se leen en voz alta.
- El tema oscuro está bien declarado.
- Las fechas e importes usan el formato español.
- Corregido: el buscador de bancos en «Autorizar apps» no tenía nombre ni marca de foco.

## 4. Rendimiento

- Carga inicial de la web: unos 190 KB comprimidos (aplicación, Supabase, librerías y Sentry).
- El lector de PDF (168 KB) solo se descarga al importar un extracto.
- Las 17 pantallas se cargan por separado al abrirlas.

No he podido revisar la web en el navegador con sesión iniciada; esto es revisión del código.

## 5. Lo que tienes que hacer tú antes de producción

1. Supabase (Preview y Producción) → Authentication → Providers → Email: activar **Secure password change**.
2. En el móvil, con la APK de Preview: probar el bloqueo (activarlo, pulsar «Desactivar el bloqueo» y, con el aviso abierto, pulsar Inicio; al volver debe pedir huella o PIN).
3. En la web de Preview: crear y liberar una reserva, y probar el dictado de un gasto en Chrome.

## 6. Orden para pasar a producción (solo cuando digas «pasa a producción»)

1. Aplicar en Producción las migraciones `20261209200000_transaction_tags.sql` y `20261210100000_push_delivery_fairness.sql`.
2. Desplegar las Edge Functions: `delete-account`, `send-reminders`, `notification-capture-sync`, `finance-management-write`, `finance-dashboard-read` y `finance-ai-lab`.
3. Subir la versión a 1.0.59.
4. Fusionar el PR #106 en `main`.
5. Comprobar la web y la APK de producción.
