# Auditoría del proyecto · 6 de diciembre de 2026

Revisión completa de `main` y de la pila de la Fase 7 (#80 → #81 → #89 → #90). Base de datos revisada en **Preview** (`brkckgaicoqkqdcwwftm`); Producción no se ha tocado.

## Resultado general

| Área | Estado | Detalle |
|---|---|---|
| Tests JS | ✅ | 257 en `main`; 325 con la Fase 7 completa. |
| Tests Kotlin y pgTAP | ✅ | En verde en CI en los cuatro PR de la Fase 7. |
| Build, lint y tipos | ✅ | `npm run build`, `npm run lint` y `npm run typecheck` sin errores. |
| Formato | ✅ en CI | Localmente en Windows aparecen 15 avisos de Prettier por los finales de línea CRLF (`core.autocrlf=true`). En CI (Linux) pasa. No es un fallo. |
| Dependencias de producción | ✅ | `npm audit --omit=dev`: 0 vulnerabilidades. |
| Secretos en el repositorio | ✅ | Ninguna clave privada, `service_role`, token ni variable `VITE_*` secreta. La clave de `google-services.json` es pública por diseño y ya está restringida (tarea 5.4). |
| Autenticación de la API | ✅ | Las 9 rutas de `api/` (menos `health`) usan `createAuthenticatedClient`. Las Edge Functions validan la sesión; `send-reminders` exige `x-cron-secret` con comparación en tiempo constante. |
| RLS | ✅ | Todas las tablas públicas con RLS (test pgTAP `rls_public_tables`). |
| Android | ✅ | `allowBackup=false`, sin tráfico en claro; el servicio de notificaciones solo lo puede enlazar el sistema. |
| Codificación de textos | ✅ | Sin caracteres rotos (`Ã`, `â‚¬`…) en el código. |

## Corregido en esta auditoría (PR propio)

1. **Cabeceras de seguridad en la web** (`vercel.json`): `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` (evita que otra web incruste la app), `Referrer-Policy: strict-origin-when-cross-origin` y `Permissions-Policy` que bloquea cámara, micrófono, ubicación, pagos y USB. No afectan a la APK.
2. **13 índices para claves foráneas** (migración `20261206150000_foreign_key_indexes.sql`): acelera los borrados y las búsquedas por cuenta, categoría o movimiento enlazado. Solo añade índices. Ya aplicada en Preview.

## Riesgos que quedan (requieren tu decisión)

| Riesgo | Gravedad | Por qué no lo he cambiado |
|---|---|---|
| `tar` (dependencia de `@capacitor/cli`) con avisos de seguridad | Baja: solo se usa en desarrollo para descomprimir plantillas de confianza | El arreglo exige `tar` 8 y Capacitor fija la 7. Forzarlo puede romper `cap sync`. Se resolverá al actualizar Capacitor. |
| `esbuild` (de Vite 5) | Baja: solo afecta al servidor de desarrollo local (`npm run dev`) | El arreglo es pasar a Vite 6 o superior, un cambio mayor. Recomiendo hacerlo junto con el rediseño. Mientras tanto, no abras `npm run dev` y webs desconocidas a la vez. |
| 4 políticas RLS de `fcm_push_tokens` evalúan `auth.uid()` por fila | Rendimiento, no seguridad | Arreglarlo es reescribir políticas RLS, y la regla del proyecto es no tocarlas sin tu OK. Con pocos tokens por usuario no se nota. |
| `consume_user_rate_limit` es `SECURITY DEFINER` y la puede llamar un usuario | Aviso informativo | Es intencionado: el límite de uso tiene que poder escribir en una tabla sin políticas. |
| Extensión `pg_net` en el esquema `public` | Aviso informativo | Moverla afecta a los recordatorios programados. Mejor decidirlo en el panel de Supabase. |
| Protección de contraseñas filtradas desactivada | Bajo si solo usas inicio de sesión con Google | Es un ajuste de Auth en el panel de Supabase. Actívalo si permites correo y contraseña. |
| 14 índices "sin usar" en Preview | Ninguno | Preview tiene muy poco uso; no son fiables para decidir borrar índices. |
| Sin `Content-Security-Policy` | Medio-bajo | Una CSP mal ajustada rompe Supabase y el inicio de sesión con Google. Conviene añadirla probándola en Preview, en el PR del rediseño. |

## Pendiente de la Fase 7

- Fusionar en orden #80 → #81 → #89 → #90 (necesita tu OK) y cerrar #76 y #79.
- Desplegar `notification-capture-sync` en Preview: la versión desplegada aún rechaza pagos que no sean en euros.
- Pruebas en dispositivo de la APK Preview (lista en `docs/PLAN-MEJORAS.md`, "Pasos manuales").
