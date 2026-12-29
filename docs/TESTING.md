
# Estrategia de pruebas

Las pruebas de comportamiento importan y ejecutan funciones/componentes; no deben depender de nombres de clases o fragmentos JSX. Los contratos estáticos que quedan se reservan para límites que el runner Node no puede ejecutar directamente y están justificados aquí.

## Contratos estáticos permitidos

| Archivo | Por qué sigue leyendo configuración/fuente | Cobertura ejecutable complementaria |
|---|---|---|
| `android-native-integration.test.js` | Comprueba el wiring entre Gradle, manifiesto, plugins y recursos Android. Node no ejecuta el runtime Android. | El workflow Android compila el proyecto y ejecuta los tests Kotlin del parser. |
| `notification-automation-safety.test.js` | Vigila límites de seguridad entre el servicio Kotlin y Edge Functions Deno (autorización bancaria, Google Wallet solo si el usuario la autoriza, revisión manual y no auto-post). | Las funciones de clasificación JavaScript se prueban directamente; CI compila y prueba Android. |
| `edge-cors-contract.test.js` | Comprueba que las Edge Functions importan el helper CORS compartido y no reflejan cualquier origen. | El helper de CORS se mantiene centralizado; los endpoints requieren runtime Deno para pruebas HTTP completas. |
| `rate-limit-contract.test.js` | Comprueba el contrato entre límites SQL, invocaciones Deno y puntos de entrada financieros. | La migración se aplica en Postgres local; los helpers de API se prueban directamente. |
| `debt-account-ledger.test.js` | Protege la relación entre las acciones de deuda, sus RPC SQL y el registro contable atómico. | Todas las migraciones se aplican desde cero en Postgres local; el test E2E cubre el ciclo de gasto. |
| `legal-pages.test.js` | Las páginas de privacidad y de borrado de cuenta son HTML estático que Google Play enlaza: comprueba que existen, que Vercel las sirve antes del comodín de la SPA, que la app enlaza la política y que el correo de contacto coincide. | No tienen lógica que ejecutar; el build copia `public/` a `dist/`. |
| `api-client-contract.test.js` | Impide regresiones arquitectónicas como reemplazar globalmente `window.fetch` o duplicar las escrituras nativas. | Las rutas de gastos/ingresos se invocan en tests HTTP con respuestas reales 401 y Playwright recorre el flujo Preview. |
| `supabase-config.test.js` | Verifica que el proyecto CLI y la documentación local declaran explícitamente funciones y opciones. | `supabase start`, `db reset` y `test db` se ejecutan en CI sobre una base local vacía. |
| `android-account-export.test.js` | Comprueba el registro del plugin Capacitor, el contrato MediaStore y la notificación nativa de descarga; Node no puede ejecutar el ContentResolver ni NotificationManager de Android. | El workflow Android compila el plugin Kotlin, sincroniza Capacitor y genera/verifica la APK Preview; la pantalla espera la escritura real y avisa si Android bloquea la notificación. |
| `android-capacitor-plugins.test.js` | Compara los plugins de Capacitor instalados con los proyectos incluidos en Gradle: Capacitor carga todos los plugins de una vez y uno sin compilar deja la APK sin notificaciones. Node no puede cargar clases Android. | El workflow Android ejecuta `cap sync` y compila la APK Preview con esos proyectos. |
| `error-reporting.test.js` | Además de probar la limpieza de eventos (comportamiento), comprueba que Sentry se inicia sin datos personales, sin rendimiento ni repetición de sesión, y que la CSP solo abre los dominios de Sentry. Activar el SDK real en Node enviaría eventos a la red. | Sin `VITE_SENTRY_DSN` la app no carga el SDK; con DSN, el propietario provoca un error de prueba y revisa en Sentry que el evento no lleva usuario, importes ni migas. |
| `security-audit-hardening.test.js` | Comprueba que la migración, las Edge Functions (Deno) y los workflows de GitHub conservan las correcciones de la auditoría de seguridad: Node no ejecuta Deno ni GitHub Actions. Las partes ejecutables (Sentry, CSV, CORS, comercios) se prueban por comportamiento. | La auditoría de seguridad y el despliegue en Preview. |

## Pruebas de comportamiento

- `auth-screen.behavior.test.js`: renderiza el formulario React y comprueba validación, normalización, envío y errores.
- `api-security.test.js`: prueba autenticación, 401, token inválido y aislamiento de cuentas por propietario con Supabase simulado.
- `finance-mappers.test.js`: prueba los mapeadores y cálculos de libro mayor.
- Los módulos de validación, paginación, calendario, clasificación, recordatorios y analítica se importan y ejecutan directamente desde sus tests.
- `e2e/expense-lifecycle.spec.js`: Playwright contra el proyecto Supabase Preview, con usuario E2E dedicado.
- `supabase/tests/rls_public_tables.test.sql`: pgTAP comprueba RLS sobre todas las tablas públicas tras aplicar todas las migraciones.

## Umbrales

`npm run test:coverage` aplica umbrales globales sobre módulos centrales de `src/lib/` y `server/`: 90% líneas, 90% funciones y 68% ramas. Si el informe baja de cualquiera, CI falla.


`source-contract-allowlist.test.js` impide que se añadan nuevos tests que lean código de producción como texto sin justificarlo y documentarlo en esta tabla.

- `dark-theme-contrast.test.js`: mantiene un cálculo real de contraste y escanea una lista cerrada de pantallas para evitar regresar a colores de texto insuficientes.
- `no-alert-calls.test.js`: guardia de regresión deliberada que recorre `src/` para prohibir llamadas a `alert()`.
- `pagination-contract.test.js`: comprueba que cada ruta financiera y el lector Deno usan el helper de paginación; la lógica de paginación se prueba por separado con datos simulados.


The `tests/merchant-normalization-cases.test.js` test is an intentional exception to the source-contract guard: it reads only the shared JSON fixture `tests/fixtures/merchant-normalization-cases.json`, not production source. Android's `NotificationParserTest` reads the same fixture from the repository root during Gradle unit tests.

The `tests/account-privacy-contract.test.js` exception reads the exact account-deletion migration to verify that the transient AI suggestion cache is included in the server-only deletion routine; it does not inspect application source code.
