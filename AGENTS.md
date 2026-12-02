# AGENTS.md

Instrucciones para agentes de código (Codex, ChatGPT, Claude Code, etc.) que trabajen en este repositorio.

## Tarea pendiente principal

Hay un plan de mejoras detallado en [`docs/PLAN-MEJORAS.md`](docs/PLAN-MEJORAS.md). Léelo entero antes de empezar y trabaja **una fase cada vez**, con una rama y un PR por fase. Si el usuario no indica otra cosa, empieza por la Fase 1.

## Proyecto en una línea

App de finanzas personales en español: React 18 + Vite 5 + Tailwind (`src/`), API de Vercel (`api/`, `server/`), Supabase con RLS (`supabase/`) y app Android con Capacitor y Kotlin (`android/`).

## Comandos

- Instalar: `npm ci` (o `npm install` mientras no exista `package-lock.json`)
- Tests: `npm test`
- Build: `npm run build`
- Desarrollo: `npm run dev` (puerto 5173)
- Tests Android: `cd android && gradle --no-daemon :app:testDebugUnitTest`

Ejecuta `npm test` y `npm run build` antes de dar nada por terminado.

## Reglas que no se negocian

- No edites migraciones existentes en `supabase/migrations/`; crea una nueva.
- No toques ni debilites las políticas RLS.
- Los importes se calculan en céntimos enteros (`src/lib/finance-core.js`); no sumes decimales con `number`.
- No pongas secretos (`service_role`, claves VAPID privadas, `CRON_SECRET`, tokens de IA) en código, en variables `VITE_*` ni en workflows.
- No cambies el comportamiento visible salvo que la tarea lo pida.
- Antes de borrar código o dependencias, comprueba con búsqueda que no se usan.
- Interfaz y mensajes de error en español.
- Si algo es ambiguo, destructivo o necesita un secreto o un paso manual, no lo inventes: documéntalo en `docs/PLAN-MEJORAS.md`, sección "Pasos manuales para el propietario".
