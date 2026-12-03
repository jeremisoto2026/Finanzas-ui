# Diseño propuesto: exportación completa y eliminación de cuenta

**Estado: diseño aprobado por el propietario el 03/12/2026. Implementación en PR #77; desplegado en Supabase Preview; queda la verificación manual de exportación en el dispositivo.**

## 1. Estado encontrado

- Hay exportaciones CSV parciales en las pantallas de gastos e ingresos.
- No se ha identificado una exportación unificada en JSON ni una exportación que reúna todas las tablas personales.
- No se ha identificado un flujo de autoservicio que elimine la cuenta de Supabase Auth y todos sus datos asociados.
- Hay datos financieros con referencias cruzadas y restricciones entre cuentas, movimientos y transferencias. El borrado no debe resolverse con una cascada improvisada.

## 2. Exportación propuesta

Crear un endpoint autenticado de solo lectura (preferiblemente Edge Function) que:

1. Obtenga el usuario exclusivamente del JWT validado; nunca acepte un `user_id` arbitrario del cliente.
2. Consulte todas las tablas personales filtrando por ese usuario y respetando RLS.
3. Pag ine con orden estable y límite de seguridad; no dependa de la limitación por defecto de PostgREST.
4. Genere dos descargas independientes:
   - JSON versionado con metadatos de exportación, versión de esquema y conjuntos de datos.
   - CSV UTF-8 consolidado, una fila por registro, con columnas comunes y una columna JSON que conserva el registro completo de cada tabla exportable (cuentas, gastos, ingresos, transferencias, categorías, presupuestos, deudas, reservas, pagos fijos, cuotas y capturas pendientes cuando corresponda).
5. No incluya credenciales, tokens de sesión, secretos, claves privadas, ni datos de otros usuarios.
6. Entregue el archivo como descarga directa temporal; no lo guarde de forma permanente en Storage salvo que se diseñe una expiración y borrado verificable.

Añadir pruebas con usuario A y usuario B para demostrar aislamiento, más de 1.000 filas, caracteres españoles, importes europeos y datos relacionados.

## 3. Eliminación propuesta

No ejecutar una RPC que borre directamente `auth.users` desde el cliente. La opción preferida es un endpoint de servidor con una credencial administrativa solo de servidor, aislada de variables Vite:

1. Exigir sesión válida, reautenticación reciente y confirmación explícita de una acción irreversible.
2. Derivar el usuario del JWT y volver a comprobarlo en el servidor.
3. Crear un plan de eliminación que enumere tablas, relaciones y referencias restrictivas. Las tablas con `on delete cascade` deben verificarse; las relaciones `restrict` requieren orden y tratamiento explícito.
4. Eliminar primero tokens FCM, suscripciones Web Push, capturas, métricas y datos auxiliares según el mapa de dependencias.
5. Resolver las referencias a cuentas, transferencias y transacciones en un procedimiento probado y transaccional cuando sea posible.
6. Eliminar finalmente el usuario en Supabase Auth mediante Admin API. Si no puede garantizarse atomicidad entre todos los pasos, usar estados de trabajo idempotentes, registro mínimo de progreso y reintentos seguros.
7. Confirmar al usuario únicamente después de verificar el resultado y explicar cualquier plazo de backup o retención externa.

Implementación aprobada: la Edge Function valida el JWT y la autenticación reciente, deriva el usuario de la sesión, exige correo coincidente y la frase `ELIMINAR MI CUENTA`. Una función SQL `SECURITY INVOKER`, con `EXECUTE` concedido únicamente a `service_role`, limpia los registros dependientes en una única transacción; después, la Edge Function elimina la identidad mediante Auth Admin API. El cliente nunca recibe la clave administrativa. La función no se ejecuta en pruebas.

## 4. Pruebas y seguridad

- El borrado debe ser imposible para usuarios distintos del dueño de la sesión.
- Simular fallo parcial y demostrar que un reintento no borra cuentas ajenas ni duplicados.
- Comprobar todas las FK, triggers, Storage, suscripciones y tokens asociados.
- Probar en una base local aislada y en Preview con cuenta de prueba desechable.
- No ejecutar pruebas destructivas sobre la cuenta real del propietario ni sobre Producción.
- Mantener un periodo/flujo de confirmación claro y no eliminar movimientos históricos de otros usuarios.

## 5. Decisiones que debe aprobar el propietario

- Alcance exacto de la exportación (incluidas capturas pendientes, adjuntos y datos de configuración).
- Formato de entrega: JSON y CSV separados o ZIP.
- Reautenticación requerida y texto final de confirmación.
- Si el borrado es inmediato o incluye una solicitud y periodo de gracia.
- Política de conservación legal, copias de seguridad y datos que deban mantenerse por obligación.

**Aprobado por el propietario el 03/12/2026.** Decisiones aplicadas: descargas JSON y CSV separadas; autenticación reciente de 15 minutos; correo exacto y frase explícita; borrado inmediato tras la última confirmación. No se aplica periodo de gracia. Los plazos de retención de copias de seguridad quedan sujetos a la política del proveedor y a revisión jurídica. La implementación está en PR #77 y pendiente de activación en Preview.


## 6. Estado de implementación

- La exportación JSON y CSV está implementada en Ajustes mediante consultas autenticadas filtradas por `user_id`, RLS y paginación estable de todas las tablas personales. Las credenciales, sesiones y tokens push quedan excluidos.
- La eliminación está implementada en una Edge Function y un RPC transaccional restringido a `service_role`. La prueba de CI no ejecuta borrados reales.
- La migración `account_data_deletion` está aplicada en Supabase Preview y la Edge Function `delete-account` está activa en versión 1. La exportación aún debe comprobarse manualmente en la APK; no se ejecutará un borrado real sobre la cuenta del propietario. Producción no se modifica.
