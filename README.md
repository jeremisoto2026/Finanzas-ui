# Finanzas

Aplicación de finanzas personales en español, construida con React 18, Vite, Tailwind CSS, Recharts, Supabase y Capacitor para Android.

## Arquitectura

```mermaid
flowchart TD
  U[Usuario] --> W[Frontend React + Vite]
  U --> A[Aplicación Android Capacitor]
  A --> N[Plugins nativos Kotlin]
  W --> V[API serverless de Vercel]
  A --> V
  W --> S[Supabase Auth]
  V --> S
  V --> DB[(PostgreSQL + RLS)]
  S --> DB
  N -->|cola cifrada de capturas| E[Edge Function notification-capture-sync]
  E --> DB
  DB --> R[Edge Functions de recordatorios y lectura]
```

- **Frontend:** páginas y componentes React en `src/`; Vite genera los recursos web en `dist/`.
- **API:** funciones serverless en `api/`, con utilidades compartidas en `server/`. Las peticiones autenticadas usan el JWT de Supabase.
- **Datos y autenticación:** Supabase Auth y PostgreSQL. Las políticas RLS y la comprobación de propiedad en las API protegen los datos de cada usuario.
- **Funciones Edge:** procesos específicos de Supabase en `supabase/functions/`, entre ellos sincronización de capturas Android, recordatorios y operaciones auxiliares.
- **Android:** Capacitor empaqueta el frontend y los plugins Kotlin de `android/` proporcionan las integraciones nativas, como captura de notificaciones, bloqueo y notificaciones push.

## Requisitos

- Node.js 24 y npm.
- Para Android: JDK 21, Android SDK y Gradle 8.13 (las versiones usadas por GitHub Actions).

## Configuración local

1. Instala las dependencias con `npm ci`.
2. Copia `.env.example` a `.env.local`.
3. Configura las variables públicas del proyecto Supabase de **Preview** en `.env.local`.
4. Inicia el servidor de desarrollo con `npm run dev` y abre `http://localhost:5173`.
5. Para desarrollo local con Supabase, instala la [Supabase CLI](https://supabase.com/docs/guides/cli), ejecuta `supabase start` y consulta las claves locales con `supabase status`. `supabase db reset` recrea la base local y aplica las migraciones versionadas. Para ejecutar las Edge Functions localmente, usa `supabase functions serve --env-file .env.local` después de completar las variables locales.

Variables del cliente:

| Variable | Uso |
|---|---|
| `VITE_SUPABASE_URL` | URL del proyecto Supabase del entorno |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Clave publishable del proyecto |
| `VITE_WEB_PUSH_PUBLIC_KEY` | Clave pública VAPID para notificaciones web, cuando estén habilitadas |
| `VITE_FINANCE_AI_LAB_ENABLED` | Habilitación del laboratorio IA en builds de Preview |

Variables de las API de Vercel:

| Variable | Uso |
|---|---|
| `SUPABASE_URL` | URL del proyecto Supabase del entorno |
| `SUPABASE_PUBLISHABLE_KEY` | Clave publishable usada junto al JWT del usuario |
| `CORS_ALLOWED_ORIGINS` | Lista separada por comas de orígenes permitidos; se configura tanto en Vercel como en los secretos de Edge Functions |

Configura los valores de Preview y Production en sus respectivos entornos, sin mezclarlos. Las variables `VITE_*` se incorporan al cliente y no deben contener secretos. No guardes claves `service_role`, claves privadas VAPID, tokens de IA ni secretos de cron en el repositorio o en variables `VITE_*`; los secretos de servidor y de Edge Functions deben configurarse en sus gestores de secretos correspondientes.

`CORS_ALLOWED_ORIGINS` acepta orígenes exactos separados por comas y patrones limitados con `*` para los despliegues de Preview del proyecto. Configúralo en Vercel (Preview y Production) y en los secretos de Supabase Edge Functions de cada proyecto antes de desplegar cambios de CORS. Mantén `capacitor://localhost` y `https://localhost`; añade los dominios web reales de Preview y Production. No uses `*` como origen. Para Edge Functions, configura también `FINANCE_AI_PROVIDER` como `cloudflare` o `gemini` (por defecto `cloudflare`).

## Configuración de Supabase local

- `supabase start`: inicia PostgreSQL, Auth, API y Studio en contenedores locales.
- `supabase status`: muestra las URLs y claves locales para rellenar `.env.local`.
- `supabase db reset`: recrea la base local y aplica todas las migraciones del repositorio.
- `supabase functions serve --env-file .env.local`: sirve las Edge Functions localmente con las variables configuradas.

Las migraciones nuevas se revisan y prueban primero en una base local o en Preview. No ejecutes `supabase db push` contra Production sin autorización expresa.

## Comprobaciones

Desde la raíz del repositorio:

```bash
npm ci
npm test
npm run build
```

Pruebas unitarias Android:

```bash
cd android
gradle --no-daemon :app:testDebugUnitTest
```

Compilación local de recursos web y sincronización Capacitor:

```bash
npm run build
npx cap sync android
```

## CI, Preview y Production

- **CI web:** `.github/workflows/ci.yml` ejecuta `npm ci`, `npm test` y `npm run build` con Node 24. Se ejecuta en pushes de ramas de trabajo y en Pull Requests hacia `main`.
- **APK Preview:** `.github/workflows/android-companion.yml` compila y publica el APK de pruebas con la configuración de Supabase Preview.
- **APK Production:** `.github/workflows/android-production.yml` compila, firma y verifica el APK de Producción cuando hay cambios relevantes en `main`, o mediante ejecución manual autorizada.
- **Vercel:** los Pull Requests y ramas de trabajo se validan en Preview; el despliegue de Producción corresponde a la rama configurada como producción. Comprueba siempre las variables de entorno del despliegue antes de publicar.
- Trabaja una fase por rama y PR. Revisa los checks y el diff antes de fusionar. No promociones cambios de Preview a Production ni apliques migraciones en la base de datos de Production sin autorización expresa.

## Configuración Android de Firebase

`android/app/google-services.json` se mantiene actualmente versionado como configuración de cliente Android de Firebase. No contiene una clave de servidor ni sustituye los secretos de firma de APK. Las claves de firma se suministran exclusivamente mediante GitHub Actions Secrets y no deben añadirse al repositorio.

## Estructura principal

| Ruta | Responsabilidad |
|---|---|
| `src/` | Interfaz React, contextos y lógica del cliente |
| `api/` | Endpoints serverless de Vercel |
| `server/` | Autenticación y utilidades compartidas por las API |
| `supabase/migrations/` | Migraciones nuevas de PostgreSQL |
| `supabase/functions/` | Supabase Edge Functions |
| `android/` | Proyecto Capacitor y código nativo Kotlin |
| `tests/` | Pruebas JavaScript |
| `.github/workflows/` | CI y compilaciones Android |
