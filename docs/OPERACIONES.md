# Operaciones — Finanzas-ui

Guía operativa para desarrollo y mantenimiento. No contiene valores secretos ni sustituye una revisión antes de desplegar.

## 1. Entornos y reglas

| Entorno | Uso | Identidad Android | Backend |
|---|---|---|---|
| Preview | Pruebas y validación | `com.finanzas.mobile.preview` | Proyecto Supabase Preview |
| Producción | Uso real | `com.finanzas.mobile` | Proyecto Supabase Producción |

Reglas obligatorias:

- Trabajar primero en Preview y revisar el PR antes de fusionar.
- No ejecutar migraciones ni desplegar Edge Functions en Producción como parte de una prueba.
- No intercambiar URLs, publishable keys, keystores ni secretos entre entornos.
- No incluir contraseñas, `service_role`, tokens Cloudflare/Gemini, credenciales Firebase de servidor, claves VAPID privadas ni `CRON_SECRET` en el código o en variables `VITE_*`.
- Las claves publishable de Supabase y los valores Vite de cliente son públicos por diseño; la protección de datos depende de Auth, RLS y validación de servidor.

## 2. Variables y secretos

### GitHub Actions — Variables de repositorio

Configurar en **Settings → Secrets and variables → Actions → Variables**:

| Variable | Uso |
|---|---|
| `FINANZAS_PREVIEW_SUPABASE_URL` | URL base de Supabase Preview, sin `/rest/v1/` |
| `FINANZAS_PREVIEW_SUPABASE_PUBLISHABLE_KEY` | Publishable key de Preview |
| `FINANZAS_PROD_SUPABASE_URL` | URL base de Supabase Producción |
| `FINANZAS_PROD_SUPABASE_PUBLISHABLE_KEY` | Publishable key de Producción |
| `FINANZAS_GOOGLE_WEB_CLIENT_ID` | Cliente OAuth Web compartido por los builds Android |

### GitHub Actions — Secrets de firma

Configurar en **Settings → Secrets and variables → Actions → Secrets**:

- Preview: `FINANZAS_PREVIEW_KEYSTORE_BASE64`, `FINANZAS_PREVIEW_KEYSTORE_PASSWORD`, `FINANZAS_PREVIEW_KEY_ALIAS`, `FINANZAS_PREVIEW_KEY_PASSWORD`.
- Producción: `FINANZAS_PROD_KEYSTORE_BASE64`, `FINANZAS_PROD_KEYSTORE_PASSWORD`, `FINANZAS_PROD_KEY_ALIAS`, `FINANZAS_PROD_KEY_PASSWORD`.

Nunca descargues, imprimas ni pegues keystores o contraseñas en una incidencia.

### Vercel

Configurar en Project → Settings → Environment Variables, separando Preview y Production:

- Cliente: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_WEB_PUSH_PUBLIC_KEY`; `VITE_FINANCE_AI_LAB_ENABLED` solo donde deba mostrarse el laboratorio.
- Servidor: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` y `CORS_ALLOWED_ORIGINS`.
- Las APIs que requieran otras variables deben documentarlas junto a su función. No reutilices secretos de Producción en Preview.

### Supabase — Edge Function Secrets

Configurar desde Dashboard → Edge Functions → Secrets o mediante Supabase CLI, en el proyecto seleccionado:

- Base y transporte: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `CORS_ALLOWED_ORIGINS`.
- IA: `FINANCE_AI_PROVIDER` (por defecto `cloudflare`), `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`; `GEMINI_API_KEY` solo si el proveedor Gemini está autorizado.
- Push: `FIREBASE_SERVICE_ACCOUNT_JSON`. Los ajustes de Web Push y cron se guardan en la configuración privada de notificaciones de la base de datos; no copies sus valores a este documento.

Los nombres de secretos anteriores se han contrastado con el código y la documentación actual. Antes de crear o rotar uno, comprueba los lectores en `supabase/functions/` y las variables de Vercel.

## 3. CI y builds

El workflow web `.github/workflows/ci.yml` ejecuta en cada PR hacia `main`:

```bash
npm ci
npm ls --depth=0
npm run lint
npm run format:check
npm run typecheck
npm test
npm run test:coverage
npm run build
```

Android Preview: `.github/workflows/android-companion.yml` (workflow_dispatch disponible) construye una APK Preview minificada, ejecuta tests Kotlin, verifica firma y publica un artefacto temporal de GitHub Actions.

Android Producción: `.github/workflows/android-production.yml` construye la APK de Producción firmada y minificada tras cambios relevantes en `main` o mediante ejecución manual. El artefacto no equivale a publicar en Play Store ni a instalarlo en dispositivos.

Los despliegues Vercel se disparan desde GitHub según la integración del proyecto. Un mensaje `api-deployments-free-per-day` es un límite de despliegues de Vercel, no sustituye ni invalida los resultados de GitHub Actions.

## 4. Migraciones Supabase

1. Revisa el diff de la migración y comprueba que no modifica una migración existente.
2. Confirma el proyecto de destino y enlaza únicamente Preview:
   ```bash
   supabase projects list
   supabase link --project-ref <PROJECT_REF_PREVIEW>
   supabase migration list --linked
   ```
3. Comprueba que el proyecto enlazado corresponde realmente a Preview y que el historial es coherente.
4. Aplica la migración revisada:
   ```bash
   supabase db push
   supabase migration list --linked
   ```
5. Ejecuta las comprobaciones funcionales y RLS indicadas en el PR. No enlaces Producción durante el trabajo normal.

No edites ni reescribas migraciones ya aplicadas. Corrige incidencias con una migración nueva hacia delante. Una reversión de esquema requiere un plan explícito y una migración compensatoria revisada.

## 5. Edge Functions

Después de fusionar un PR aprobado y aplicar primero sus migraciones en Preview:

```bash
supabase functions deploy <FUNCTION_NAME> --project-ref <PROJECT_REF_PREVIEW>
```

Despliega solo las funciones modificadas y confirma el proyecto en el argumento. Comprueba logs y pruebas funcionales sin incluir contenido de notificaciones, importes sensibles o tokens.

Las Edge Functions de Producción solo se despliegan en una publicación autorizada, después de validar la misma revisión en Preview y revisar secretos, CORS y migraciones.

## 6. Rotación de claves

1. Identifica el secreto exacto, su consumidor y los entornos afectados.
2. Genera un valor nuevo en el proveedor correspondiente.
3. Actualiza primero Preview y valida.
4. Cambia el secreto en el gestor correspondiente (GitHub Actions, Vercel o Supabase).
5. Despliega/actualiza servicios consumidores y verifica que usan la nueva credencial.
6. Revoca la credencial antigua cuando la nueva esté verificada.
7. Registra fecha, alcance y resultado, nunca el valor de la clave.

No rotes las publishable keys de Supabase ni la Firebase API key solo por estar en un repositorio público: son valores de cliente. La Firebase API key debe conservar las restricciones de paquete/SHA-1 y APIs. Rota credenciales privadas si se expusieron o existe sospecha de uso indebido: service role, contraseña de base de datos, tokens Cloudflare/Gemini, clave privada de cuenta de servicio Firebase, VAPID privada y secretos de cron.

## 7. Reversión

- **Vercel:** selecciona el despliegue anterior conocido como Ready y promuévelo/rehaz el despliegue según el flujo del proyecto. Verifica variables del entorno antes de promover.
- **Android:** distribuye una APK anterior conocida como estable si aún es compatible; una corrección posterior debe incrementar `versionCode`. No sustituyas la firma ni mezcles Preview con Producción.
- **Edge Functions:** vuelve a desplegar la revisión anterior del código desde un commit conocido. Conserva los secretos compatibles.
- **Base de datos:** no existe una reversión automática segura de migraciones. Utiliza una migración compensatoria hacia delante después de evaluar datos y dependencias. No borres datos para “volver atrás”.

## 8. Registro de operaciones

Anota en el PR/registro interno: commit, entorno, migraciones, funciones desplegadas, workflow de CI, APK/artefacto validado y pruebas manuales realizadas. No anotes datos bancarios, secretos ni texto original de notificaciones.
