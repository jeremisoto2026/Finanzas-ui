# Plan de mejoras de Finanzas-ui

Este documento es una lista de trabajo para un agente de código (ChatGPT/Codex, Claude Code u otro) o para una persona. Resume el análisis del repositorio hecho el 2026-12-03 y lo convierte en tareas concretas, con los archivos afectados y criterios de aceptación verificables.

## Cómo usar este documento

1. Lee primero las **Reglas de trabajo**.
2. Trabaja **una fase cada vez**, en este orden: 1 → 2 → 3 → 4 → 5 → 6. Las fases 1 y 2 aportan más valor por esfuerzo.
3. Cada fase va en **su propia rama y su propio PR** hacia `main` (`mejoras/fase-1-higiene`, etc.).
4. Marca las casillas `[ ]` → `[x]` en este mismo archivo dentro del PR de cada fase.
5. Al terminar cada fase, rellena la sección **Informe de la fase** del final de la misma.
6. Si un punto resulta ser distinto de lo descrito aquí (el código pudo cambiar), **verifica antes de actuar** y anota la discrepancia en el PR.

## Contexto del proyecto

- App de finanzas personales, en español, moneda por defecto EUR, zona horaria `Europe/Madrid`.
- **Frontend:** React 18 + Vite 5 + Tailwind 3.4 + Recharts 3.11 (`src/`). Rutas y páginas en `src/pages/`, carga diferida en `src/components/layout/Layout.jsx`.
- **API web:** funciones de Vercel en `api/*.js` (`gastos`, `ingresos`, `cuentas`, `deudas`, `compromisos`, `pagos-fijos`, `compras-cuotas`, `presupuestos`, `cerrar-mes`, `health`), con utilidades en `server/` (`supabase.js`, `finance.js`, `cors.js`, `merchant-capture.js`, `notion.js`).
- **Backend:** Supabase (Postgres + RLS + Auth). Migraciones en `supabase/migrations/`. Edge Functions en `supabase/functions/` (`finance-ai-lab`, `send-reminders`, `notification-capture-sync`, `finance-dashboard-read`, `finance-management-write`).
- **Android:** Capacitor 8 + código nativo Kotlin en `android/` (captura de notificaciones bancarias, bloqueo biométrico, FCM). Identificador `com.finanzas.mobile`.
- **CI:** `.github/workflows/` (`ci.yml`, `finance-ci.yml`, `android-production.yml`, `android-companion.yml`).
- **Tests:** `npm test` (= `node --test`) sobre `tests/`, `src/lib/*.test.js` y `src/lib/__tests__/`. Tests Kotlin en `android/app/src/test/`.

### Lo que ya está bien y NO debe empeorar

- RLS activado en las 23 tablas de `public`, con políticas por `auth.uid()`.
- Las APIs exigen Bearer token y además filtran por `user_id` (defensa en profundidad). Mantén ambas capas.
- El dinero se guarda como `numeric(14,2)` en base de datos y se calcula en **céntimos enteros** en `src/lib/finance-core.js` (`toCents`, `fromCents`, `sumMoney`). No uses `number` con decimales para sumar importes.
- `android:allowBackup="false"` y `usesCleartextTraffic="false"` en el manifiesto.
- Las claves publishable de Supabase son públicas por diseño; el acceso real lo restringen Auth y RLS.

## Reglas de trabajo

- Antes de empezar una fase y al terminarla ejecuta:
  - `npm ci` (o `npm install` si aún no existe lockfile)
  - `npm test`
  - `npm run build`
  - Si tocas Android: `cd android && gradle --no-daemon :app:testDebugUnitTest`
- **No des una fase por terminada si alguno de esos comandos falla.** Si ya fallaba antes de tus cambios, anótalo en el PR.
- **No edites migraciones existentes** en `supabase/migrations/`. Cualquier cambio de esquema es una migración nueva con marca de tiempo posterior a la última.
- No ejecutes nada contra la base de datos de producción. Valida primero en un proyecto Supabase aislado.
- **Nunca** pongas `service_role`, claves privadas VAPID, `CRON_SECRET` ni tokens de Cloudflare/Gemini en el código, en variables `VITE_*` ni en los workflows.
- No cambies el comportamiento visible para el usuario salvo que la tarea lo pida. Si un refactor altera algo visible, dilo en el PR.
- Antes de **borrar** código o dependencias, comprueba con búsqueda (`grep`/`rg`) que no se usan, incluidos `tests/`, `android/`, `supabase/functions/` y los workflows.
- Los textos de la interfaz y los mensajes de error siguen en español.
- Mantén los mensajes de commit claros y en imperativo. Un PR no debe mezclar fases.
- **Cambios grandes (fase 2, tarea 2.4):** propón el diseño por escrito en el PR o en un archivo `docs/` y espera aprobación antes de implementar.
- Si algo es ambiguo, destructivo o requiere un secreto o un paso manual, **no lo inventes**: déjalo documentado en "Pasos manuales para el propietario".

---

## Fase 1 · Higiene del repositorio

Objetivo: builds reproducibles, repo limpio y menos superficie de mantenimiento. Riesgo bajo.

- [x] **1.1 Crear `.gitignore`.** Hoy no existe. Debe cubrir como mínimo: `node_modules/`, `dist/`, `.env`, `.env.*` (excepto `.env.example`), `.vercel/`, `android/build/`, `android/app/build/`, `android/.gradle/`, `android/local.properties`, `*.jks`, `*.keystore`, `.DS_Store`, `coverage/`. Comprueba con `git status` que no deja fuera nada rastreado que deba seguir rastreado (por ejemplo `android/app/google-services.json` ya está en el repo; decide y documenta si se mantiene).
- [x] **1.2 Lockfile y `npm ci`.** No existe `package-lock.json`. Genéralo con la versión de Node que use el CI, commitealo y cambia `npm install` por `npm ci` en todos los workflows. `android-production.yml` ya lista `package-lock.json` en sus `paths`; compruébalo.
- [x] **1.3 Unificar el CI.** Hay dos workflows de pruebas: `ci.yml` (Node 24, actions v7) y `finance-ci.yml` (Node 20, actions v4, disparado en la rama obsoleta `feat/finance-core-hardening`). Deja uno solo, con una versión de Node y de actions, caché de npm y `permissions: contents: read`. Elimina el otro. En `android-production.yml` y `android-companion.yml` usa las mismas versiones.
- [x] **1.4 Eliminar dependencias sin uso.** Una búsqueda no encontró ningún `import` de: `@mui/icons-material`, `react-icons`, `framer-motion`, `tailwindcss-animate`, `class-variance-authority`, `clsx`, `tailwind-merge`. Además `server/notion.js` y `@notionhq/client` no se importan desde ningún sitio. **Verifica de nuevo** (incluido `tailwind.config.js` y `src/lib/utils.js`) y elimina lo que siga sin uso. Si `tailwindcss-animate` se usa como plugin en `tailwind.config.js`, consérvalo.
- [x] **1.5 Una sola librería de iconos.** `lucide-react` se usa en ~32 archivos y `@heroicons/react` en 5. Migra esos 5 a `lucide-react`, elimina `@heroicons/react` y quita la referencia en `manualChunks` de `vite.config.js`. Actualiza `lucide-react` (la versión `^0.309.0` es muy antigua) y comprueba que los iconos usados siguen existiendo.
- [x] **1.6 Revisar versiones desactualizadas** (Vite 5, `framer-motion` si sigue, etc.): lista en el PR qué dependencias tienen versiones mayores nuevas y cuáles actualizas. No hagas saltos de versión mayor sin tests en verde.
- [x] **1.7 Reescribir `README.md`.** Debe reflejar la realidad: arquitectura (web, API Vercel, Edge Functions, Android), variables de entorno, cómo ejecutar tests web y Android, cómo desplegar y cómo funciona el flujo Preview/Production. Quita las referencias a Notion como fuente temporal y a la rama `feat/finance-core-hardening`. Añade un diagrama de arquitectura (Mermaid está bien).

**Criterios de aceptación:** `git status` limpio tras `npm ci && npm run build`; un solo workflow de pruebas; `npm ls` sin paquetes extraños; `npm test` y `npm run build` en verde; README sin referencias obsoletas.

### Informe de la fase 1

- Se creó `.gitignore` para dependencias, builds, archivos locales, configuración de Vercel, Gradle y material de firma. `android/app/google-services.json` permanece versionado deliberadamente como configuración cliente de Firebase; no se ha ignorado ni eliminado.
- Se añadió `package-lock.json` (lockfile v3), generado con Node 24 en GitHub Actions. Los workflows usan ahora `npm ci`.
- Se consolidó el CI web en `ci.yml` (Node 24, actions v7, caché npm, permisos mínimos, árbol de dependencias, tests, build y comprobación de árbol de trabajo limpio). Se eliminó el workflow duplicado `finance-ci.yml`. Los dos workflows Android usan también Node 24 y `npm ci`, y el de Preview incluye el lockfile en sus rutas de activación.
- Se retiraron dependencias sin uso: `@mui/icons-material`, `react-icons`, `framer-motion`, `class-variance-authority`, `clsx`, `tailwind-merge`, `tailwindcss-animate`, `@heroicons/react` y `@notionhq/client`. Se verificó que `tailwindcss-animate` no estaba configurado como plugin, que `src/lib/utils.js` no dependía de `clsx`/ `tailwind-merge` y que `server/notion.js` no tenía consumidores; el módulo obsoleto también se eliminó.
- Se migraron los cinco archivos que importaban Heroicons a `lucide-react`, se actualizó Lucide a 1.86.0 y se simplificó el chunk `ui` de Vite.
- Actualizaciones compatibles aplicadas: Supabase JS 2.120.0, React/React DOM/react-is 18.3.1 y Recharts 3.11.3. La revisión de npm detectó nuevas versiones mayores de Capacitor 9 y React 19; se mantienen Capacitor 8 y React 18 para evitar saltos mayores sin una fase específica de compatibilidad.
- Se reescribió el README con la arquitectura real (React, Vercel API, Supabase, Edge Functions y Android), configuración, variables, pruebas y flujo Preview/Production; se retiraron las referencias históricas a Notion y a `feat/finance-core-hardening`.
- La validación final de GitHub Actions (run `46998450631`) pasó `npm ci`, `npm ls --depth=0`, `npm test`, `npm run build` y la comprobación de árbol de trabajo limpio. El workflow de Android Preview se ejecuta también en el Pull Request porque se actualizaron dependencias y workflows.

---

## Fase 2 · Backend y seguridad

Objetivo: corregir errores de datos, endurecer la API y reducir la duplicación de lógica. Riesgo medio.

- [x] **2.1 Paginación.** `GET /api/gastos` (`api/gastos.js`) no tiene `.range()` ni `.limit()`; PostgREST devuelve como máximo 1000 filas por defecto, así que un usuario con más movimientos vería el histórico **truncado sin aviso**. `src/contexts/GastosContext.jsx` carga todo al iniciar sesión y filtra en el cliente. Comprueba los endpoints equivalentes (`ingresos`, `deudas`, reservas, etc.) y los accesos directos en `src/lib/supabase.js`. Implementa paginación por cursor o carga por mes, adapta el frontend (incluidos los selectores de mes y los totales del dashboard, que no deben calcularse con datos parciales) y añade tests con más de 1000 filas simuladas.
- [x] **2.2 Validación en las APIs (`api/*.js`).** Ejemplos en `api/gastos.js`: `payment_method: body.metodo || null` e `idempotency_key: body.idempotencyKey || null` se guardan sin comprobar tipo ni longitud; no hay longitud máxima de `concepto` ni importe máximo (la columna es `numeric(14,2)`). Valida tipos y longitudes en todos los endpoints, rechaza importes fuera de rango y devuelve **400** con mensaje en español. Mapea errores de Postgres a códigos HTTP adecuados (`23514` check → 400, `22003` desbordamiento numérico → 400, `23505` único → 409) en `sendApiError` (`server/supabase.js`) en lugar de caer en 500. Extrae los validadores a un módulo común.
- [x] **2.3 Búsqueda de categorías y cuentas en SQL.** `findOrCreateCategory` (`server/supabase.js`) descarga **todas** las categorías del usuario en cada POST/PATCH y compara en JavaScript. `findOrCreateAccount` busca por nombre exacto. Sustitúyelo por una búsqueda en base de datos (índice único sobre el nombre normalizado, que ya existe en parte según la migración `20261117020000_unique_category_names_case_insensitive.sql`, o un RPC `get_or_create_category`). Mantén el comportamiento de reconciliar `direction` a `both`.
- [x] **2.4 Unificación de escrituras y transporte API.** Se inventariaron las rutas y diferencias entre Vercel, Edge Functions y Android. Se estableció `finance-management-write` como fuente única para las mutaciones financieras de presupuestos, pagos fijos, cuotas, compromisos/reposiciones, deudas, gastos, ingresos, cuentas, transferencias y reservas. `apiFetch` añade la sesión explícitamente y sustituye el monkeypatch global de `window.fetch`. Las rutas Vercel son adaptadores compatibles y Android delega las escrituras en la misma Edge Function. Se eliminaron los antiguos manejadores Android de escritura que ya no tenían tráfico y se añadieron pruebas de contrato. Las lecturas GET conservan read models especializados y consultas RLS de solo lectura (cuentas, reservas, transferencias y categorías); no duplican operaciones que cambien saldos o historial.
- [x] **2.5 CORS coherente.** `server/cors.js` y `finance-ai-lab` usan lista blanca; `finance-dashboard-read` y `finance-management-write` responden `Access-Control-Allow-Origin: *`; `notification-capture-sync` usa `origin || "*"`. Crea un módulo común (en `server/` y una copia mínima para Deno) con orígenes permitidos leídos de variable de entorno. Quita las URLs de Vercel/Supabase fijadas en el código (`server/cors.js`, `finance-ai-lab`). Mantén `capacitor://localhost` y `https://localhost` para la app móvil. Ajusta `tests/cors.test.js`.
- [x] **2.6 Límites de uso y IA.** No hay limitación de peticiones en ningún sitio. `finance-ai-lab` llama a Cloudflare Workers AI en cada petición, así que cualquier usuario autenticado puede agotar la cuota. Añade límites por usuario (por minuto y diario), por ejemplo con una tabla en Supabase y una función SQL, en `finance-ai-lab` y en los endpoints de escritura. En `finance-ai-lab`: `forceCloudflarePreviewTest = true` está fijo en el código y deja inalcanzable la ruta de Gemini; hazlo configurable por variable de entorno y elimina el código muerto que quede. No devuelvas al usuario detalles de infraestructura (los mensajes mencionan "plan gratuito" y proveedores).
- [x] **2.7 Alta de usuario en base de datos.** `AuthenticatedFinanceApp` (`src/contexts/AuthContext.jsx`) hace en cada inicio de sesión un `upsert` en `profiles`, siembra las categorías por defecto con varias consultas y corrige direcciones, con parches para carreras (`23505`). Muévelo a un trigger sobre `auth.users` o a un RPC idempotente (migración nueva) y deja en el cliente solo una comprobación ligera. Cubre a usuarios existentes con una migración de relleno idempotente.
- [x] **2.8 `supabase/config.toml`.** No existe. Añádelo para versionar la configuración de las funciones (incluido `verify_jwt`) y permitir desarrollo local con `supabase start`. Documenta en el README cómo arrancar.
- [x] **2.9 Revisar `DELETE` con cuerpo.** `api/gastos.js` lee `req.body` en `DELETE`; algunos proxies descartan el cuerpo. Acepta también el identificador por query string manteniendo compatibilidad.

**Criterios de aceptación:** tests nuevos de paginación, validación y errores; ninguna función con `*` ni reflejo de origen arbitrario; `finance-ai-lab` rechaza con 429 al superar el límite; migraciones nuevas aplicables en una base vacía y en una existente; la app sigue funcionando en web y Android.

### Informe de la fase 2

- **2.1 Paginación — completada.** Se añadió `fetchAllSupabaseRows` con páginas PostgREST de hasta 1.000 filas, orden estable y límite de seguridad. Las APIs de colecciones, el resumen Edge del dashboard y las lecturas directas Android recuperan todas las páginas. El frontend consume el conjunto completo a través del cliente compartido para que filtros por mes, exportaciones y totales no se calculen sobre una página parcial. Test simulado de 2.505 filas.
- **2.2 Validación — completada.** Validadores comunes para importes `numeric(14,2)`, textos, fechas, enums, frecuencias e idempotencia; mapeo seguro de errores Postgres a HTTP.
- **2.3 Búsqueda SQL — completada.** Categorías y cuentas usan RPCs SQL; se mantiene la normalización y la reconciliación de direcciones.
- **2.4 API unificada — completada para escrituras.** `apiFetch` añade la sesión explícitamente y no modifica `window.fetch`. Las diez familias de operaciones financieras se delegan en `finance-management-write` desde web y Android. Transferencias y reservas conservan sus RPC atómicas; los gastos vinculados a cuotas siguen protegidos y los borrados de movimientos son lógicos. Las rutas Vercel son adaptadores compatibles. Se retiraron los manejadores Android antiguos de creación, edición y eliminación que duplicaban las mutaciones; permanecen solo read models especializados de consulta, con sesión autenticada y RLS. Pruebas de contrato verifican la delegación y la ausencia de handlers de escritura duplicados. La validación funcional final requiere probar en el dispositivo los flujos indicados en el PR.
- **2.5 CORS — completada.** Allowlist por entorno compartida entre Vercel y Edge Functions; no se refleja cualquier origen.
- **2.6 Límites e IA — completada.** Límites por usuario/minuto/día en IA, escrituras y sincronización; proveedor IA configurable por secreto y errores sin detalles de cuotas/infraestructura.
- **2.7 Alta de usuario — completada y verificada en Preview.** Trigger idempotente y relleno para usuarios existentes; el cliente hace una comprobación ligera. La migración está aplicada y el trigger activo.
- **2.8 Configuración local — completada.** Se versionó `supabase/config.toml` y se documentó Supabase CLI.
- **2.9 DELETE — completada.** Gastos e ingresos aceptan ID en cuerpo o query string.
- **Verificación:** tests y build se ejecutan en GitHub Actions; se añadieron contratos de paginación, API explícita, delegación Edge, validación, límites, CORS y catálogo de onboarding.
- **Pasos manuales:** las tres migraciones están aplicadas en Supabase Preview; `CORS_ALLOWED_ORIGINS` y `FINANCE_AI_PROVIDER=cloudflare` están configurados en Vercel Preview y las variables server-side de Supabase están asociadas a la rama del PR. Para invocar directamente las Edge Functions desde el navegador web, aún hay que añadir `CORS_ALLOWED_ORIGINS` a los secretos de Supabase Preview; la APK Android ya está permitida por `capacitor://localhost`. No se ha tocado Producción.

---

## Fase 3 · Frontend

Objetivo: menos re-renderizados, menos código muerto y archivos manejables. Riesgo medio-bajo. No cambies el aspecto salvo lo indicado.

- [x] **3.1 Capa de datos con TanStack Query.** Gastos e ingresos comparten caché entre contexto, tablas, resumen mensual y gráficos. Consultas cancelables, reintentos y actualización de caché al guardar/anular; retirado el evento global finanzas:transactions-updated.
- [x] **3.2 GastosContext.** Valor memoizado con dependencias explícitas y retirada de listas sintéticas de pagos fijos/cuotas y estadísticas placeholder que no tenían consumidores.
- [x] **3.3 Dividir archivos grandes sin cambiar su comportamiento.** Se extrajeron componentes y módulos puros de Configuración, Ingresos, Gastos y Capturas automáticas. Los cambios conservan los flujos de datos y tienen pruebas de contrato/lógica; se redujeron los cinco archivos objetivo.
- [x] **3.4 Sustituir alert().** Los avisos de Configuración usan el componente Toast accesible y reutilizable.
- [x] **3.5 ESLint y Prettier.** Configuración ESLint con plugins React/React Hooks; las reglas rules-of-hooks y exhaustive-deps son errores. Scripts lint y format:check ejecutados en CI. Prettier cubre la configuración, componentes compartidos y módulos extraídos; el resto de la base histórica se conserva sin reformateo masivo.
- [x] **3.6 Comprobación de tipos ligera.** jsconfig.json activa checkJs y tsc --noEmit verifica módulos seleccionados de lógica financiera, consultas, Supabase y utilidades nativas. No se migra JSX completo ni se altera el runtime.
- [x] **3.7 Service worker.** Se documenta y mantiene solo para notificaciones push, sin cachear información financiera. notificationclick restringe los destinos al mismo origen.
- [x] **3.8 Accesibilidad básica.** Etiquetas asociadas, foco visible, teclado y Escape en los controles propios/diálogos, semántica ARIA en selectores, diálogos y listas de movimientos, y contraste AA en los componentes revisados del tema oscuro.

**Criterios de aceptación:** npm run lint sin errores; sin alert() en src/; GastosContext no recrea value si no cambian sus datos; tamaño de los archivos objetivo reducido con pruebas de lógica/contrato.

### Informe de la fase 3

- **3.1 Datos con TanStack Query — completada.** Se añadió QueryClientProvider con caché, reintentos, cancelación mediante AbortSignal y refetch al recuperar el foco/conexión. Gastos e ingresos comparten claves entre contexto, tablas, resumen y gráficos; guardar/anular actualiza la caché. Se retiraron las escuchas/emisiones del evento global de movimientos.
- **3.2 GastosContext — completada.** Se memoizó el objeto de contexto y se eliminaron transformaciones vacías de pagos/cuotas y estadísticas de relleno que no tenían consumidores. Se añadió una prueba de integración renderizando el `GastosProvider`: con los mismos datos conserva la identidad estricta de `value`; al cambiar los gastos en caché genera una referencia nueva y expone el nuevo contenido.
- **3.3 Refactor — completado.** Además de los componentes ya extraídos (Pagos fijos, Presupuestos, Compras a cuotas, filtros de Gastos/Ingresos y bandeja de revisión), se extrajeron los diálogos de contabilización de Configuración a PlanPaymentDialogs.jsx, los cálculos de planificación a planning-summary.js, las métricas y estimaciones de Ingresos a income-analytics.js, el resumen de Gastos a expense-analytics.js y el agrupado de notificaciones a capture-review-utils.js. Las reglas extraídas tienen pruebas unitarias. Tamaños finales aproximados: Configuracion.jsx 942 líneas (desde 1.363 al iniciar esta fase), TablaIngresos.jsx 601 (desde 975), TablaGastos.jsx 609 (desde 630), CapturasAutomaticas.jsx 564 (desde 593) y src/lib/supabase.js 369 (desde 990 al inicio del plan).
- **3.4 Avisos — completada.** Los avisos sustituyen a las seis llamadas a alert() de Configuración mediante Toast, con rol de alerta, anuncio accesible y cierre.
- **3.5 Calidad estática — completada en el alcance de esta fase.** ESLint analiza todo src/; las dos reglas de React Hooks se aplican como errores. format:check valida la configuración, componentes compartidos y los módulos extraídos. CI pasó lint y Prettier sin errores.
- **3.6 Tipos — completada en lógica seleccionada.** tsc --noEmit verifica 16 módulos JavaScript mediante JSDoc/checkJs, incluyendo los cuatro módulos puros añadidos en esta fase. JSX y componentes React siguen fuera del alcance de tipos porque no se está migrando el frontend completo a TypeScript.
- **3.7 Service worker — completada.** No se incorpora caché offline que pudiera guardar datos financieros; los clics externos o inválidos vuelven a la raíz de la app.
- **3.8 Accesibilidad básica — completada en los componentes revisados.** FinanceDatePicker gestiona diálogo, foco, teclado y Escape; FinanceSelect ofrece semántica ARIA y navegación por teclado; formularios y diálogos de pagos mantienen y restauran el foco; listas de movimientos exponen list/listitem; formularios revisados tienen etiquetas asociadas. El texto secundario #94a3b8 alcanza ratios de contraste de 7,87:1, 6,96:1, 6,82:1 y 5,71:1 sobre las cuatro superficies oscuras revisadas (#020617, #0f172a, #0f1a2a y #1e293b). Se añadieron tests para el contraste y la semántica de listas. No se presenta esto como una auditoría WCAG exhaustiva de todas las rutas/estados de la app.
- **Pruebas nuevas:** análisis de ingresos (3 casos), resumen de planificación (2), resumen de gastos (2), agrupado de capturas bancarias (2) y contraste del tema oscuro (2).

## Fase 4 · Pruebas

Objetivo: que los tests detecten fallos reales y no solo cambios de texto. Riesgo bajo.

- [x] **4.1 Reducir pruebas de presentación basadas en regex.** Se eliminan 21 archivos de comprobaciones basadas en regex/lectura de fuente que eran de presentación, redundantes o no ejecutaban el comportamiento. Se añaden pruebas de comportamiento del formulario de acceso y del adaptador HTTP local; las rutas de API también se ejercitan directamente. Se conservan únicamente los contratos de bajo nivel documentados en `docs/TESTING.md` (Android/Kotlin, Deno Edge Functions, límites de arquitectura y SQL); no se presentan como pruebas de comportamiento UI.
- [x] **4.2 Pruebas de API.** Nuevas pruebas ejercitan la autenticación real del helper con cliente Supabase inyectado, token ausente/caducado, rutas de gastos e ingresos con 401 en lectura/escritura y aislamiento de cuentas por `user_id`. Se mantienen pruebas de validación de payloads, paginación y mapeo de errores Postgres ya ejecutadas directamente contra funciones.
- [x] **4.3 E2E con Playwright.** Recorrido completo validado: iniciar sesión → crear gasto → editar → filtrar por mes → anular → comprobar que el total del dashboard vuelve al valor inicial. El workflow usa exclusivamente Supabase Preview y el usuario E2E dedicado configurado en GitHub Actions.
- [x] **4.4 Cobertura mínima.** `npm run test:coverage` pasó en GitHub Actions con los umbrales configurados: 90% de líneas, 90% de funciones y 68% de ramas sobre módulos centrales de `src/lib/` y `server/`.
- [x] **4.5 Migraciones y RLS.** Workflow aislado con Supabase CLI 3.4.0: levanta solo Postgres local, aplica todas las migraciones desde una base vacía y ejecuta pgTAP. El test falla si cualquier tabla o tabla particionada de `public` tiene RLS desactivado. No enlaza ni ejecuta comandos contra Preview o Producción.

**Criterios de aceptación:** los contratos de bajo nivel que leen fuente están justificados y documentados; el flujo E2E debe pasar tras configurar el usuario Preview; el chequeo RLS se ejecuta en cada PR que toca migraciones.

### Informe de la fase 4

Fase completada y fusionada en `main` mediante el PR #73 (commit squash `bf07e512eebc3e682ec861629fa8769f73a2da89`).
- Playwright E2E completo en Supabase Preview: crear, editar, filtrar y anular gasto; el dashboard recupera el total inicial.
- Cobertura, CI web, CI Android y migraciones/RLS locales pasaron en GitHub Actions.
- El workflow E2E usa los secretos dedicados `PREVIEW_E2E_EMAIL` y `PREVIEW_E2E_PASSWORD`; los movimientos E2E de Preview se anularon, no se borraron ni contabilizaron.
- No se ejecutaron migraciones en Producción ni se modificó su base de datos.

---

## Fase 5 · Android

Objetivo: build de release más seguro y configuración sin valores fijados. Riesgo medio: **prueba el APK de release en un dispositivo real**.

- [ ] **5.1 Activar R8.** Activado R8 y resource shrinking para Preview release-like y Production release; añadidas reglas ProGuard para Capacitor, Firebase Messaging, androidx.credentials, Google Identity y plugins nativos propios. Pendiente validar CI y probar Google Sign-In, captura bancaria, bloqueo biométrico y push en la APK Preview minificada instalada en un dispositivo real.
- [x] **5.2 Versionado único.** `finanzas.versionCode` y `finanzas.versionName` se centralizan en `android/gradle.properties`; se documenta cómo subir versión en `docs/ANDROID-SECURITY.md`.
- [ ] **5.3 Configuración sin literales.** Gradle y los workflows leen URL/Publishable Key Supabase y Google Web Client ID desde variables de GitHub Actions y `buildConfigField`. Falta que el propietario configure las variables de repositorio indicadas en `docs/ANDROID-SECURITY.md` y validar los builds.
- [ ] **5.4 Clave de Firebase.** Se eliminó la API key duplicada de `MainActivity.kt`; Firebase se inicializa mediante `google-services.json`. Los pasos para restringir la key por paquete y SHA-1 están documentados en `docs/ANDROID-SECURITY.md`. Falta aplicar la restricción en Google Cloud Console con las huellas SHA-1 de ambos keystores.
- [x] **5.5 Tests Kotlin**. `IncomeNotificationClassifierTest` y `NotificationParserTest` cubren exclusión de OTP/códigos de verificación e importes europeos, incluido `1.234,56 €`; CI Android ejecuta estos tests.
- [x] **5.6 Revisar la superficie nativa.** Verificado que `NotificationCaptureService` consulta la lista de paquetes autorizados antes de leer extras, excluye Google Wallet, `EncryptedPreferences` usa AES-256-GCM con Android Keystore y los logs revisados no escriben contenido ni importes de notificaciones.

**Criterios de aceptación:** APK de release firmado y minificado funcional en dispositivo; ningún valor de entorno literal en `build.gradle.kts` ni `MainActivity.kt`; documentación de restricción de la clave.

### Informe de la fase 5

En curso en el PR #74 (`mejoras/fase-5-android`). Se han implementado R8, el build type Preview minificado y aislado, versionado centralizado, variables de entorno públicas, eliminación de configuración Firebase duplicada y documentación de seguridad. Los tests Kotlin ya cubren OTP y formato europeo. Quedan pendientes la configuración manual de variables GitHub, la restricción de la API key Firebase y la validación del APK Preview minificado en un dispositivo real. No se ha fusionado el PR ni se ha tocado Producción.

---

## Fase 6 · Privacidad y documentación

Objetivo: transparencia sobre qué datos salen del dispositivo. Riesgo bajo.

- [ ] **6.1 Consentimiento para la IA.** `finance-ai-lab` envía descripciones de movimientos (hasta 180 caracteres) y la lista de categorías a proveedores externos (Cloudflare Workers AI / Gemini). Añade un consentimiento explícito y desactivable en Ajustes **antes** del primer envío, que muestre qué datos se envían y a quién, y que sea respetado por la captura de notificaciones y por el laboratorio de IA.
- [ ] **6.2 Borrador de política de privacidad** (en `docs/`) que cubra: captura de notificaciones bancarias en Android, procesamiento con IA de terceros, almacenamiento en Supabase, notificaciones push (FCM / Web Push), retención y borrado de datos. Marca claramente lo que debe revisar un profesional jurídico.
- [ ] **6.3 Borrado de cuenta y exportación.** Comprueba si existe; si no, propón el diseño (RPC que borre datos del usuario y exportación en CSV/JSON).
- [ ] **6.4 Documentación operativa.** Un `docs/OPERACIONES.md` con: entornos (Preview/Production), variables y secretos necesarios y dónde se configuran, cómo rotar claves, cómo desplegar migraciones y Edge Functions y cómo revertir.
- [ ] **6.5 Recomendaciones para el propietario (no ejecutar):** valorar si el repositorio debe ser privado (hoy es público y contiene los identificadores de los proyectos de Supabase de producción y Preview), y qué claves conviene rotar tras cualquier exposición.

### Informe de la fase 6
_(rellenar al terminar)_

---

## Pasos manuales para el propietario

Un agente no puede ni debe hacer esto: apúntalos aquí según vayan apareciendo.

- Restringir la API key de Firebase en Google Cloud Console (paquetes `com.finanzas.mobile` y `com.finanzas.mobile.preview` + SHA-1 de ambos keystores).
- Configurar las variables GitHub Actions `FINANZAS_PREVIEW_SUPABASE_URL`, `FINANZAS_PREVIEW_SUPABASE_PUBLISHABLE_KEY`, `FINANZAS_PROD_SUPABASE_URL`, `FINANZAS_PROD_SUPABASE_PUBLISHABLE_KEY` y `FINANZAS_GOOGLE_WEB_CLIENT_ID`, además de los secretos de firma existentes.
- Aplicar las migraciones nuevas en Preview, validar y después en Producción.
- Configurar `supabase/config.toml`/secretos de las Edge Functions en cada entorno.
- Decidir la visibilidad del repositorio y la rotación de claves.
- Revisión legal de la política de privacidad.

## Entregable final

Al terminar todas las fases (o las que se hayan acordado), añade al final de este archivo una tabla con cada tarea: **hecha / parcial / no hecha**, enlace al PR o commit y notas, más la lista de riesgos pendientes.
