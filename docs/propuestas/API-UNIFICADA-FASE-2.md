# Propuesta de arquitectura · API unificada de Finanzas

**Estado: diseño aprobado; primera migración de operaciones implementada en la Fase 2**

**Decisión aprobada por el propietario:** ampliar la Edge Function existente `finance-management-write` (no crear una función nueva) y migrar operaciones por grupos pequeños. La primera entrega unifica el transporte y las escrituras de presupuestos, pagos fijos, compras a cuotas, reposiciones, deudas, gastos e ingresos. Las rutas Vercel permanecen como adaptadores compatibles y delegan esas escrituras en la misma Edge Function.

## 1. Inventario actual

| Operación | Web / Vercel | Edge Functions | Android / cliente |
|---|---|---|---|
| Gastos e ingresos | `api/gastos.js`, `api/ingresos.js` | Operaciones de escritura atómicas en SQL; no existe un router Edge completo | `src/lib/supabase.js` crea/actualiza movimientos directamente con Supabase |
| Cuentas y saldos | `api/cuentas.js` | Lectura del dashboard en `finance-dashboard-read` | `getAndroidAccounts`, `getAndroidAccountLedger`, `createAndroidAccount`, `updateAndroidAccount` |
| Transferencias | `api/cuentas.js?resource=transfers` | RPCs SQL de creación/cancelación | `handleAndroidTransfers` en `src/lib/supabase.js` |
| Reservas | `api/compromisos.js?resource=reservations` | RPC `save_reservation` | `handleAndroidReservations` |
| Deudas | `api/deudas.js` | `finance-management-write` enruta `/api/deudas` | `forwardAndroidManagementWrite` |
| Reposiciones y compromisos | `api/compromisos.js` | `finance-management-write` | `forwardAndroidManagementWrite` |
| Presupuestos | `api/presupuestos.js` | `finance-management-write` | `forwardAndroidManagementWrite` |
| Pagos fijos | `api/pagos-fijos.js` | `finance-management-write` | `forwardAndroidManagementWrite` |
| Compras a cuotas | `api/compras-cuotas.js` | `finance-management-write` | `forwardAndroidManagementWrite` |
| Resumen del dashboard | Endpoints Vercel y consultas directas | `finance-dashboard-read` | `getAndroidDashboardSnapshot` invoca la Edge Function |
| Capturas bancarias | — | `notification-capture-sync` | Plugin Android y sincronización en segundo plano |
| Laboratorio IA | — | `finance-ai-lab` | Cliente de laboratorio y pruebas |

### Intercepción global de fetch

`installAuthenticatedApiFetch` en `src/lib/supabase.js` sustituye `window.fetch`. La función añade el token de sesión y redirige determinadas rutas `/api/*` a una Edge Function cuando se ejecuta en Android. Esto acopla llamadas HTTP no relacionadas con Finanzas al comportamiento de autenticación y hace menos evidente qué backend recibe cada petición.

## 2. Diseño recomendado

### Fuente única de verdad

Recomiendo que las **Edge Functions autenticadas sean la capa HTTP canónica** para las operaciones financieras y que PostgreSQL conserve las operaciones atómicas e invariantes que ya están implementadas mediante RPC.

- Un único router Edge, inicialmente ampliando `finance-management-write` o creando `finance-api`, recibe operaciones identificadas por recurso y acción.
- Las escrituras críticas siguen delegando en RPCs transaccionales de PostgreSQL cuando una operación afecta a varias tablas o saldos.
- Las reglas de validación, autorización, límites y traducción de errores viven en una sola capa TypeScript compartida por el router.
- Cada consulta usa el JWT del usuario y RLS. El cliente nunca recibe ni envía una clave `service_role`.
- `finance-dashboard-read`, `notification-capture-sync` y `finance-ai-lab` pueden seguir siendo funciones especializadas: no son duplicados de la lógica CRUD general.

### Cliente único `src/lib/api.js`

El cliente debe obtener la sesión de Supabase y añadir explícitamente las cabeceras a cada llamada:

- `Authorization: Bearer <access_token>`
- `apikey: <publishable_key>`
- `Content-Type: application/json` cuando exista cuerpo.

Debe exponer métodos pequeños y tipados por recurso, conservar las formas de respuesta que consume la interfaz y traducir errores HTTP a mensajes españoles. El transporte será explícito; no se modificará `window.fetch` ni se interceptarán peticiones globales.

### Papel de las rutas Vercel existentes

Durante la transición, las rutas `api/*.js` se mantienen como adaptadores compatibles para no romper pantallas antiguas. Cada adaptador delega en la nueva lógica canónica y no contiene una segunda implementación de reglas. Se eliminan únicamente cuando la búsqueda de referencias y los tests de contrato demuestren que ningún cliente las utiliza.

## 3. Migración gradual propuesta

1. **Infraestructura:** crear el cliente explícito `src/lib/api.js`, un contrato común de petición/respuesta y tests de autenticación, errores y expiración de sesión.
2. **Operaciones simples:** migrar presupuestos y pagos fijos, comparando las respuestas del endpoint antiguo y el nuevo.
3. **Operaciones con historial:** migrar cuotas, compromisos, reposiciones y deudas, preservando estados y registros existentes.
4. **Cuentas y transferencias:** migrar con pruebas de saldos, cuentas desactivadas, cancelaciones e idempotencia.
5. **Gastos e ingresos:** migrar con pruebas de categorías, fechas, movimientos pendientes y claves de idempotencia.
6. **Android:** sustituir los manejadores duplicados y el reenvío especial por el mismo cliente explícito.
7. **Retirada:** eliminar `installAuthenticatedApiFetch` y el monkeypatch global solo después de comprobar que ninguna pantalla o plugin depende de él.
8. **Limpieza:** convertir las rutas Vercel restantes en adaptadores mínimos o retirarlas tras confirmar que no tienen consumidores.

Cada paso se entregaría en un PR independiente o en una serie pequeña de commits revisables, con tests de contrato que comparen el comportamiento anterior y el nuevo. No se cambia el modelo de datos ni se alteran movimientos históricos como parte de esta migración.

## 4. Riesgos y salvaguardas

- **Compatibilidad web/Android:** mantener las rutas antiguas hasta completar la migración de todos los consumidores.
- **Saldos e idempotencia:** conservar RPCs transaccionales y probar reintentos, cancelaciones y movimientos duplicados.
- **Autorización:** usar siempre el JWT del usuario, RLS y comprobación de propiedad; nunca trasladar secretos al cliente.
- **CORS y cuotas:** reutilizar el allowlist de orígenes y el rate limit central que se preparan en la Fase 2.
- **Despliegue:** desplegar primero en Preview y comparar respuestas antes de promover nada a Producción.

## 5. Decisión e implementación de la primera entrega

- Fuente canónica para las escrituras de gestión: Edge Function autenticada `finance-management-write`, con PostgreSQL/RPC para las operaciones atómicas.
- Se amplía la función existente; no se crea otra Edge Function.
- `src/lib/api.js` expone el transporte autenticado explícito. Se eliminó el reemplazo global de `window.fetch`.
- Web, Android y las rutas Vercel antiguas delegan en la misma Edge Function para presupuestos, pagos fijos, compras a cuotas, reposiciones y deudas.
- Las rutas Vercel siguen disponibles para compatibilidad; las operaciones migradas ya no mantienen una segunda implementación activa para esos clientes.
- Las escrituras de cuentas, transferencias y reservas ya se han incorporado a la misma función; transferencias y reservas conservan sus RPC atómicas. Las lecturas GET siguen usando sus read models/endpoints actuales y se limpiarán por separado después de validar la paridad. No se debe retirar su lógica existente hasta migrar cada grupo con pruebas de contrato.
