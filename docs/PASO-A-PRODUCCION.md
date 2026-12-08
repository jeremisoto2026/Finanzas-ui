# Paso a producción: Preview 1.0.47

Plan para publicar en producción todo lo probado en Preview (PR #80 a #96).
**Nada de esto se ejecuta sin el OK expreso del propietario («pasa a producción»).**

## Qué se publica

- **Código:** 150 commits por encima de `main` (fases 7A a 7D, rediseño oscuro, limpieza, funciones nuevas, división de archivos, colores y exportación CSV).
- **Base de datos:** 9 migraciones nuevas. Todas añaden tablas, columnas, índices, funciones o políticas; ninguna borra datos al aplicarse. Los `delete` que contienen viven dentro de funciones (borrado de cuenta y purga de registros caducados).
  - `20261203210000_ai_merchant_suggestion_cache`
  - `20261203211500_delete_ai_suggestion_cache`
  - `20261203213000_notification_amount_provenance`
  - `20261203230000_notification_capture_decisions`
  - `20261206120000_merchant_rule_learning`
  - `20261206130000_capture_ai_enrichment`
  - `20261206140000_own_transfer_hint`
  - `20261206150000_foreign_key_indexes`
  - `20261207100000_fcm_tokens_rls_initplan`
- **Edge Functions:** solo `notification-capture-sync` cambia (incluye `_shared/merchant-normalizer.js`).
- **Vercel:** nueva cabecera `Content-Security-Policy` en `vercel.json`. No hace falta ninguna variable de entorno nueva.
- **APK de producción:** la genera `android-production.yml` al fusionar en `main`.

Estado en Preview (comprobado el 7 de diciembre de 2026): las 9 migraciones están aplicadas y `notification-capture-sync` está desplegada.

## Antes (propietario)

1. Usar la APK Preview 1.0.47 unos días con datos reales y confirmar que todo va bien.
2. En Supabase **Producción**:
   - activar la protección de contraseñas filtradas (Authentication → Settings);
   - descargar o confirmar una copia de seguridad reciente (Database → Backups).
3. Decidir qué hacer con los PR antiguos que apuntan a `main` y no forman parte de la cadena:
   - #91 ya está incluido (mismo cambio): cerrar.
   - #79 está sustituido por #80: cerrar.
   - #4 (logo) es antiguo y no está incluido: revisar si sigue haciendo falta.
   - #82 (documentación del Laboratorio de IA) no está incluido: fusionar aparte o cerrar.

## Durante (agente, con OK expreso)

1. Abrir un único PR `mejoras/colores-exportar-mas → main` («Release 1.0.47») con todo el contenido, y fusionarlo una sola vez. Así se evitan diez despliegues seguidos en producción.
2. Supabase Producción:
   1. Listar las migraciones aplicadas (solo lectura).
   2. Aplicar en orden únicamente las que falten.
   3. Comprobar los avisos de seguridad (advisors).
3. Desplegar `notification-capture-sync` en Producción.
4. Vercel publica la web automáticamente. Comprobar que el despliegue termina sin errores.
5. Esperar a que termine `android-production.yml` y descargar la APK firmada de producción.
6. Cerrar los PR intermedios (#80, #81, #89, #90, #92 a #96) como incluidos en la release.

## Después (propietario)

1. **Web:** iniciar sesión con Google y abrir la consola del navegador. No debe aparecer ningún aviso «Refused to…». Si aparece, añadir ese dominio a la CSP de `vercel.json`.
2. **APK de producción:** comprobar estos flujos:
   - inicio de sesión;
   - saldo de cuentas;
   - crear y anular un gasto;
   - exportar CSV;
   - captura de un aviso del banco;
   - recordatorio push con la app cerrada;
   - bloqueo biométrico.

## Cómo volver atrás si algo falla

- **Web:** en Vercel, «Instant Rollback» al despliegue anterior. Es inmediato.
- **APK:** reinstalar la APK de producción anterior. Al ser menor el `versionCode`, Android puede pedir desinstalar primero; los datos están en Supabase y no se pierden.
- **Base de datos:** las migraciones son aditivas y la versión anterior de la app las ignora, así que no hace falta revertirlas.
- **Edge Function:** volver a desplegar la versión de `notification-capture-sync` que hay en `main`.
