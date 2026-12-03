# Requisitos manuales para desplegar la Fase 2 en Preview

Este documento registra la preparación del entorno Preview para la Fase 2. Producción permanece intacta.

## 1. Migraciones de Supabase

**Proyecto de Preview:** `brkckgaicoqkqdcwwftm`

Las tres migraciones ya se aplicaron correctamente en el proyecto Preview en este orden. Los nombres locales se alinearon con las versiones registradas por Supabase:

1. `supabase/migrations/20261203005835_rpc_category_account_lookup.sql`
   - Crea `get_or_create_category` y `get_or_create_account`.
   - Añade un índice de búsqueda normalizada para cuentas.
2. `supabase/migrations/20261203005843_user_rate_limits.sql`
   - Crea el contador privado por usuario y ámbito.
   - Publica `consume_user_rate_limit(text)` con límites fijos dentro de SQL.
3. `supabase/migrations/20261203005845_auth_user_profile_category_trigger.sql`
   - Crea el trigger de alta de usuario.
   - Rellena perfiles y catálogo universal para usuarios existentes sin borrar categorías personalizadas.

Se verificó el registro de las tres versiones en el historial de migraciones de Preview. No se ha aplicado ninguna migración en Production.

Comprobaciones sugeridas en el SQL Editor de Preview:

```sql
select proname
from pg_proc
where proname in (
  'get_or_create_category',
  'get_or_create_account',
  'consume_user_rate_limit',
  'handle_new_user_finance_profile'
)
order by proname;

select relrowsecurity
from pg_class
where oid = 'public.user_api_rate_limits'::regclass;

select tgname
from pg_trigger
where tgrelid = 'auth.users'::regclass
  and not tgisinternal
  and tgname = 'on_auth_user_created_finance';
```

Deben aparecer las cuatro funciones, `relrowsecurity = true` y el trigger `on_auth_user_created_finance`.

## 2. CORS en Vercel y Supabase

La allowlist ya no está escrita en el código. La variable `CORS_ALLOWED_ORIGINS` ya está creada en Vercel para Preview. El secreto equivalente de Supabase Preview queda pendiente únicamente si se necesita invocar Edge Functions directamente desde el navegador; la APK usa `capacitor://localhost`, ya permitido por defecto.

- **Vercel Preview (ya configurado):** `https://finanzas-ui-preview.vercel.app,https://finanzas-*-jeremis-projects-53da5f18.vercel.app,capacitor://localhost,https://localhost,http://localhost:5173,http://localhost:4173`
- **Vercel Production:** `https://finanzas-ui-seven.vercel.app,capacitor://localhost,https://localhost`
- **Supabase Preview Edge Functions (pendiente para llamadas web directas):** `https://finanzas-ui-preview.vercel.app,https://finanzas-*-jeremis-projects-53da5f18.vercel.app,capacitor://localhost,https://localhost`
- **Supabase Production Edge Functions:** `https://finanzas-ui-seven.vercel.app,capacitor://localhost,https://localhost`

La lista admite varios orígenes separados por comas. El patrón de Preview está acotado al subdominio del proyecto Vercel; no uses `*` como origen completo. Mantén las entradas móviles `capacitor://localhost` y `https://localhost`. Las listas de Production se documentan como referencia, pero no se han aplicado.

No se ha cambiado ningún valor de Production. El proveedor de IA por defecto sigue siendo Cloudflare; solo hace falta crear el secreto `FINANCE_AI_PROVIDER=gemini` si se decide cambiar a Gemini. El secreto CORS de Supabase Preview se puede configurar desde Dashboard → Edge Functions → Secrets.

## 3. Proveedor del Laboratorio IA

`FINANCE_AI_PROVIDER` selecciona el proveedor principal:

- `cloudflare`: opción predeterminada actual.
- `gemini`: usa Gemini como proveedor principal y mantiene Cloudflare como respaldo cuando esté configurado.

Si se selecciona Gemini, configura `GEMINI_API_KEY` como secreto de Edge Functions. No se muestra al usuario el nombre del proveedor ni los detalles de cuotas/infraestructura en los errores.

## 4. Orden de despliegue

1. Las tres migraciones de Preview ya están aplicadas y registradas.
2. La allowlist CORS de Vercel Preview ya está configurada. Si se prueba el Laboratorio IA desde la web, configura también `CORS_ALLOWED_ORIGINS` en Supabase Preview; Cloudflare es el proveedor por defecto.
3. La Edge Function `finance-management-write` ya está desplegada en Supabase Preview, versión 14. Fusiona el PR de Fase 2 cuando los checks estén verdes.
4. Comprueba login, creación de categoría, gasto/ingreso, cuentas, transferencias, reservas, deudas, dashboard y captura de notificaciones en la APK Preview.
5. No promociones estos cambios a Production sin autorización expresa y sin repetir la preparación de variables y migraciones en Production.
